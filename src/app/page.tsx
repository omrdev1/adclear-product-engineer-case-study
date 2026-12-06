"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { ClientSideSuspense } from "@liveblocks/react";
import { RoomProvider } from "@liveblocks/react/suspense";
import { ErrorBoundary } from "react-error-boundary";
import { CommentsCanvas } from "../components/CommentsCanvas";
import { ErrorFallback } from "../components/ErrorFallback";
import { Loading } from "../components/Loading";

const DEFAULT_ROOM_ID = "adclear:promo-review:meridian-edition-04";

export default function Page() {
  const roomId = useReviewRoomId(DEFAULT_ROOM_ID);

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <RoomProvider id={roomId}>
        <ClientSideSuspense fallback={<Loading />}>
          <CommentsCanvas />
        </ClientSideSuspense>
      </RoomProvider>
    </ErrorBoundary>
  );
}

function useReviewRoomId(baseRoomId: string) {
  const params = useSearchParams();
  const customRoom = params?.get("room") ?? params?.get("exampleId");

  return useMemo(() => {
    return customRoom ? `${baseRoomId}-${customRoom}` : baseRoomId;
  }, [baseRoomId, customRoom]);
}
