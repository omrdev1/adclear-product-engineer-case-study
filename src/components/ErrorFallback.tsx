"use client";

import { AlertTriangle, KeyRound, RefreshCw } from "lucide-react";

interface ErrorFallbackProps {
  error: unknown;
  resetErrorBoundary: () => void;
}

export function ErrorFallback({
  error,
  resetErrorBoundary,
}: ErrorFallbackProps) {
  const rawMessage =
    error instanceof Error ? error.message : String(error ?? "Unknown error");
  const isMissingKey =
    rawMessage.includes("503") ||
    rawMessage.includes("403") ||
    rawMessage.toLowerCase().includes("liveblocks_secret_key") ||
    rawMessage.toLowerCase().includes("unauthorized") ||
    rawMessage.toLowerCase().includes("auth");

  return (
    <div className="state-screen" role="alert">
      <div className="state-card">
        <div className="state-icon state-icon-warn" aria-hidden="true">
          {isMissingKey ? <KeyRound size={20} /> : <AlertTriangle size={20} />}
        </div>

        <h1 className="state-title">
          {isMissingKey
            ? "Liveblocks API key required"
            : "Unable to load review canvas"}
        </h1>

        <p className="state-description">
          {isMissingKey
            ? "Add your development LIVEBLOCKS_SECRET_KEY (starts with sk_dev_) to .env.local in the project root, then restart the dev server."
            : "We ran into an unexpected error while connecting to the collaboration room. Check your network connection and try again."}
        </p>

        {isMissingKey ? (
          <pre className="state-code">
            <code>LIVEBLOCKS_SECRET_KEY=sk_dev_your_key_here</code>
          </pre>
        ) : (
          <p className="state-detail">{rawMessage}</p>
        )}

        <button
          type="button"
          className="btn-primary"
          onClick={resetErrorBoundary}
        >
          <RefreshCw size={14} />
          Retry connection
        </button>
      </div>
    </div>
  );
}
