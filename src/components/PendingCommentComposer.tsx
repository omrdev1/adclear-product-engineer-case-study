"use client";

import React from "react";
import { FloatingComposer } from "@liveblocks/react-ui";
import { Plus } from "lucide-react";
import {
  CameraState,
  Point,
  Size,
  getThreadSide,
  normalizedImageToStagePoint,
} from "../lib/canvasMath";

interface PendingCommentComposerProps {
  normPoint: Point;
  camera: CameraState;
  imageSize: Size;
  viewportWidth: number;
  nextZIndex: number;
  onSubmitted: () => void;
  onCancel: () => void;
}

export function PendingCommentComposer({
  normPoint,
  camera,
  imageSize,
  viewportWidth,
  nextZIndex,
  onSubmitted,
  onCancel,
}: PendingCommentComposerProps) {
  const stagePos = normalizedImageToStagePoint(normPoint, camera, imageSize);
  const side = getThreadSide({
    normX: normPoint.x,
    normY: normPoint.y,
    pinStageX: stagePos.x,
    camera,
    imageSize,
    viewportWidth,
  });
  const align = side === "top" || side === "bottom" ? "center" : "start";

  return (
    <FloatingComposer
      open={true}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
      side={side}
      sideOffset={14}
      align={align}
      metadata={{
        x: normPoint.x,
        y: normPoint.y,
        zIndex: nextZIndex,
      }}
      onComposerSubmit={() => {
        onSubmitted();
      }}
    >
      <button
        type="button"
        className="review-pin is-pending"
        style={{
          transform: `translate3d(${stagePos.x}px, ${stagePos.y}px, 0) translate(-50%, -100%)`,
          zIndex: nextZIndex + 30,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        aria-label="New comment anchor"
        data-pin-side={side}
      >
        <span className="review-pin-inner">
          <Plus size={14} strokeWidth={2.6} />
        </span>
      </button>
    </FloatingComposer>
  );
}
