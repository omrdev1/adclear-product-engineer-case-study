"use client";

import React, { useCallback, useRef, useState } from "react";
import { ThreadData } from "@liveblocks/client";
import { FloatingThread } from "@liveblocks/react-ui";
import { Check } from "lucide-react";
import {
  CameraState,
  Point,
  Size,
  clamp,
  getThreadSide,
  normalizedImageToStagePoint,
  sanitizeThreadCoords,
} from "../lib/canvasMath";

interface AnchoredThreadPinProps {
  thread: ThreadData;
  pinNumber: number;
  camera: CameraState;
  imageSize: Size;
  viewportWidth: number;
  isOpen: boolean;
  maxZIndex: number;
  onOpenChange: (threadId: string, open: boolean) => void;
  onReposition: (threadId: string, nextCoords: Point) => void;
}

const DRAG_THRESHOLD_PX = 4;

export const AnchoredThreadPin = React.memo(function AnchoredThreadPin({
  thread,
  pinNumber,
  camera,
  imageSize,
  viewportWidth,
  isOpen,
  maxZIndex,
  onOpenChange,
  onReposition,
}: AnchoredThreadPinProps) {
  const [dragOffset, setDragOffset] = useState<Point | null>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const normCoords = sanitizeThreadCoords(
    thread.metadata.x,
    thread.metadata.y,
    imageSize
  );

  // During an active pin drag, shift the normalized coordinate proportionally
  // to the current zoom level so the pin tracks the pointer 1:1.
  const activeNorm: Point = dragOffset
    ? {
        x: clamp(
          normCoords.x + dragOffset.x / Math.max(1, imageSize.width * camera.zoom),
          0,
          1
        ),
        y: clamp(
          normCoords.y + dragOffset.y / Math.max(1, imageSize.height * camera.zoom),
          0,
          1
        ),
      }
    : normCoords;

  const stagePos = normalizedImageToStagePoint(activeNorm, camera, imageSize);

  const side = getThreadSide({
    normX: activeNorm.x,
    normY: activeNorm.y,
    pinStageX: stagePos.x,
    camera,
    imageSize,
    viewportWidth,
  });
  const align = side === "top" || side === "bottom" ? "center" : "start";

  const isDragging = dragOffset !== null;
  const zIndex =
    isOpen || isDragging ? maxZIndex + 20 : (thread.metadata.zIndex || 1);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      moved: false,
    };
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    const dx = e.clientX - start.clientX;
    const dy = e.clientY - start.clientY;

    if (!start.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      start.moved = true;
    }

    if (start.moved) {
      setDragOffset({ x: dx, y: dy });
    }
  }, []);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const start = dragStartRef.current;
      if (!start || start.pointerId !== e.pointerId) return;

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const dx = e.clientX - start.clientX;
      const dy = e.clientY - start.clientY;
      const didMove = start.moved;
      dragStartRef.current = null;
      setDragOffset(null);

      if (didMove) {
        suppressNextClickRef.current = true;
        const nextNorm: Point = {
          x:
            Math.round(
              clamp(
                normCoords.x + dx / Math.max(1, imageSize.width * camera.zoom),
                0,
                1
              ) * 10000
            ) / 10000,
          y:
            Math.round(
              clamp(
                normCoords.y + dy / Math.max(1, imageSize.height * camera.zoom),
                0,
                1
              ) * 10000
            ) / 10000,
        };
        onReposition(thread.id, nextNorm);
      }
    },
    [camera.zoom, imageSize.height, imageSize.width, normCoords.x, normCoords.y, onReposition, thread.id]
  );

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const start = dragStartRef.current;
      if (!start || start.pointerId !== e.pointerId) return;

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      dragStartRef.current = null;
      setDragOffset(null);
    },
    []
  );

  const handleClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      e.preventDefault();
    }
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      onOpenChange(thread.id, nextOpen);
    },
    [onOpenChange, thread.id]
  );

  return (
    <FloatingThread
      thread={thread}
      open={isOpen}
      onOpenChange={handleOpenChange}
      side={side}
      sideOffset={14}
      align={align}
      showActions="hover"
      style={{ pointerEvents: isDragging ? "none" : "auto" }}
    >
      <button
        type="button"
        className={`review-pin ${isOpen ? "is-open" : ""} ${thread.resolved ? "is-resolved" : ""} ${isDragging ? "is-dragging" : ""}`}
        style={{
          transform: `translate3d(${stagePos.x}px, ${stagePos.y}px, 0) translate(-50%, -100%)`,
          zIndex,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClick={handleClick}
        aria-label={`Comment pin ${pinNumber}${thread.resolved ? " (resolved)" : ""}, ${thread.comments.length} message${thread.comments.length === 1 ? "" : "s"}`}
        data-pin-side={side}
      >
        <span className="review-pin-inner">
          {thread.resolved ? <Check size={13} strokeWidth={2.75} /> : pinNumber}
        </span>
      </button>
    </FloatingThread>
  );
});
