"use client";

import React from "react";
import { Hand, Maximize2, MessageSquarePlus, Minus, Plus } from "lucide-react";
import { MAX_ZOOM, MIN_ZOOM } from "../lib/canvasMath";

export type InteractionMode = "comment" | "pan";

interface CanvasDockProps {
  mode: InteractionMode;
  zoom: number;
  onModeChange: (mode: InteractionMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToScreen: () => void;
}

export const CanvasDock = React.memo(function CanvasDock({
  mode,
  zoom,
  onModeChange,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToScreen,
}: CanvasDockProps) {
  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="dock-container">
      <div className="dock-hint" aria-live="polite">
        {mode === "comment"
          ? "CLICK ASSET TO PIN  /  DRAG TO PAN  /  SCROLL TO ZOOM"
          : "DRAG TO PAN  /  SCROLL TO ZOOM  /  PRESS C TO COMMENT"}
      </div>

      <nav className="hud-dock" aria-label="Canvas controls">
        <div className="dock-group" role="group" aria-label="Interaction tool">
          <button
            type="button"
            className={`dock-btn ${mode === "comment" ? "is-selected" : ""}`}
            onClick={() => onModeChange("comment")}
            aria-pressed={mode === "comment"}
            title="Comment tool (C)"
          >
            <MessageSquarePlus size={15} />
            <span className="dock-btn-text">Comment</span>
            <kbd className="dock-kbd">C</kbd>
          </button>

          <button
            type="button"
            className={`dock-btn ${mode === "pan" ? "is-selected" : ""}`}
            onClick={() => onModeChange("pan")}
            aria-pressed={mode === "pan"}
            title="Pan tool (V)"
          >
            <Hand size={15} />
            <span className="dock-btn-text">Pan</span>
            <kbd className="dock-kbd">V</kbd>
          </button>
        </div>

        <span className="dock-divider" aria-hidden="true" />

        <div className="dock-group" role="group" aria-label="Zoom controls">
          <button
            type="button"
            className="dock-icon-btn"
            onClick={onZoomOut}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            title="Zoom out (-)"
          >
            <Minus size={14} />
          </button>

          <button
            type="button"
            className="dock-zoom-readout"
            onClick={onResetZoom}
            aria-label={`Current zoom ${zoomPercent} percent. Click to reset to 100 percent`}
            title="Reset to 100%"
          >
            {zoomPercent}%
          </button>

          <button
            type="button"
            className="dock-icon-btn"
            onClick={onZoomIn}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            title="Zoom in (+)"
          >
            <Plus size={14} />
          </button>

          <button
            type="button"
            className="dock-icon-btn"
            onClick={onFitToScreen}
            aria-label="Fit image to screen"
            title="Fit to screen (0)"
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </nav>
    </div>
  );
});
