"use client";

import { LiveblocksProvider } from "@liveblocks/react";
import { PropsWithChildren, Suspense, useCallback, useState } from "react";
import { ErrorFallback } from "../components/ErrorFallback";

export function Providers({ children }: PropsWithChildren) {
  const [authError, setAuthError] = useState<Error | null>(null);

  const handleReset = useCallback(() => {
    setAuthError(null);
  }, []);

  if (authError) {
    return (
      <ErrorFallback error={authError} resetErrorBoundary={handleReset} />
    );
  }

  return (
    <LiveblocksProvider
      authEndpoint={async (room) => {
        const response = await fetch("/api/liveblocks-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room }),
        });

        if (!response.ok) {
          let message = `Authentication failed (${response.status})`;
          try {
            const payload = await response.json();
            if (payload?.message) {
              message = `${payload.message} (${response.status})`;
            }
          } catch {
            // Fall back to HTTP status message
          }
          const err = new Error(message);
          // Surface missing-key or auth errors immediately instead of waiting
          // through Liveblocks' 35-second retry backoff loop.
          if (response.status === 503 || response.status === 401 || response.status === 403) {
            setAuthError(err);
          }
          throw err;
        }

        return await response.json();
      }}
      resolveUsers={async ({ userIds }) => {
        const searchParams = new URLSearchParams(
          userIds.map((userId) => ["userIds", userId])
        );
        const response = await fetch(`/api/users?${searchParams}`);

        if (!response.ok) {
          throw new Error("Problem resolving users");
        }

        return await response.json();
      }}
      resolveMentionSuggestions={async ({ text }) => {
        const response = await fetch(
          `/api/users/search?text=${encodeURIComponent(text)}`
        );

        if (!response.ok) {
          throw new Error("Problem resolving mention suggestions");
        }

        return await response.json();
      }}
    >
      <Suspense>{children}</Suspense>
    </LiveblocksProvider>
  );
}
