"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ThreadData } from "@liveblocks/client";
import {
  useEditThreadMetadata,
  useThreads,
} from "@liveblocks/react/suspense";
import { AlertCircle, RefreshCw } from "lucide-react";
import {
  CameraState,
  Point,
  Size,
  ZOOM_STEP,
  fitImageToViewport,
  sanitizeThreadCoords,
  stagePointToNormalizedImage,
  zoomAroundPoint,
} from "../lib/canvasMath";
import { AnchoredThreadPin } from "./AnchoredThreadPin";
import { CanvasDock, InteractionMode } from "./CanvasDock";
import { CanvasHeader } from "./CanvasHeader";
import { CommentsDrawer } from "./CommentsDrawer";
import { PendingCommentComposer } from "./PendingCommentComposer";

const DEFAULT_IMAGE_SRC = "/campaign-asset.jpg";
const DEFAULT_ASSET_NAME = "Meridian · Edition 04";
const DEFAULT_IMAGE_SIZE: Size = { width: 896, height: 1200 };
const PAN_THRESHOLD_PX = 5;

function isInteractiveOrTypingElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    tag === "button" ||
    tag === "a" ||
    target.isContentEditable
  ) {
    return true;
  }
  return Boolean(
    target.closest(
      "[contenteditable='true'], button, a[href], [role='tab'], [role='menuitem'], [role='menuitemradio']"
    )
  );
}

export function CommentsCanvas() {
  // 1. Shared Liveblocks state
  const { threads } = useThreads({ scrollOnLoad: false });
  const editThreadMetadata = useEditThreadMetadata();

  // 2. Local camera state (each user has their own pan & zoom)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<Size>({
    width: 1280,
    height: 800,
  });
  const [imageSize, setImageSize] = useState<Size>(DEFAULT_IMAGE_SIZE);
  const [camera, setCamera] = useState<CameraState>(() =>
    fitImageToViewport(DEFAULT_IMAGE_SIZE, { width: 1280, height: 800 })
  );
  const hasFittedRef = useRef(false);

  // 3. Local UI interaction state
  const [imageSrc, setImageSrc] = useState(DEFAULT_IMAGE_SRC);
  const [assetName, setAssetName] = useState(DEFAULT_ASSET_NAME);
  const [isCustomImage, setIsCustomImage] = useState(false);
  const customUrlRef = useRef<string | null>(null);
  const [mode, setMode] = useState<InteractionMode>("comment");
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isGliding, setIsGliding] = useState(false);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [pendingPoint, setPendingPoint] = useState<Point | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [imageStatus, setImageStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [imageAttempt, setImageAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const coordReadoutRef = useRef<HTMLDivElement | null>(null);
  const glideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ignoreNextOutsideDismissRef = useRef(false);

  const triggerGlide = useCallback(() => {
    setIsGliding(true);
    if (glideTimerRef.current) clearTimeout(glideTimerRef.current);
    glideTimerRef.current = setTimeout(() => {
      setIsGliding(false);
    }, 230);
  }, []);

  const cancelGlide = useCallback(() => {
    if (glideTimerRef.current) {
      clearTimeout(glideTimerRef.current);
      glideTimerRef.current = null;
    }
    setIsGliding(false);
  }, []);

  const panGestureRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);

  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (glideTimerRef.current) clearTimeout(glideTimerRef.current);
      if (customUrlRef.current) URL.revokeObjectURL(customUrlRef.current);
    };
  }, []);

  // Track stage size responsively and fit the promotion image on first measure
  // or when crossing between desktop and mobile breakpoints.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    let wasMobile: boolean | null = null;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nextViewport = { width: rect.width, height: rect.height };
      const isMobileNow = rect.width < 640;
      setViewportSize(nextViewport);

      if (!hasFittedRef.current || (wasMobile !== null && wasMobile !== isMobileNow)) {
        hasFittedRef.current = true;
        setCamera(fitImageToViewport(imageSize, nextViewport));
      }
      wasMobile = isMobileNow;
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [imageSize]);

  // Derived values cached with useMemo (avoids recomputing during rapid pan/zoom)
  const sortedThreads = useMemo(() => {
    return [...threads].sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [threads]);

  const maxZIndex = useMemo(() => {
    let max = 1;
    for (const thread of threads) {
      const z = thread.metadata.zIndex ?? 0;
      if (z > max) max = z;
    }
    return max;
  }, [threads]);

  const openThreadCount = useMemo(
    () => sortedThreads.filter((t) => !t.resolved).length,
    [sortedThreads]
  );

  // Camera controls
  const handleZoomIn = useCallback(() => {
    setCamera((prev) =>
      zoomAroundPoint(prev, prev.zoom + ZOOM_STEP, {
        x: viewportSize.width / 2,
        y: viewportSize.height / 2,
      })
    );
  }, [viewportSize.height, viewportSize.width]);

  const handleZoomOut = useCallback(() => {
    setCamera((prev) =>
      zoomAroundPoint(prev, prev.zoom - ZOOM_STEP, {
        x: viewportSize.width / 2,
        y: viewportSize.height / 2,
      })
    );
  }, [viewportSize.height, viewportSize.width]);

  const handleResetZoom = useCallback(() => {
    triggerGlide();
    setCamera((prev) =>
      zoomAroundPoint(prev, 1, {
        x: viewportSize.width / 2,
        y: viewportSize.height / 2,
      })
    );
  }, [triggerGlide, viewportSize.height, viewportSize.width]);

  const handleFitToScreen = useCallback(() => {
    triggerGlide();
    setCamera(fitImageToViewport(imageSize, viewportSize));
  }, [imageSize, triggerGlide, viewportSize]);

  // Mouse wheel / trackpad zoom toward cursor
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow scrolling inside Liveblocks popovers or the comments drawer
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(".lb-portal") ||
        target?.closest(".comments-drawer")
      ) {
        return;
      }

      e.preventDefault();
      cancelGlide();
      const rect = el.getBoundingClientRect();
      const focal = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };

      const intensity = e.ctrlKey ? 0.008 : 0.0018;
      const factor = Math.exp(-e.deltaY * intensity);

      setCamera((prev) => zoomAroundPoint(prev, prev.zoom * factor, focal));
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [cancelGlide]);

  // Keyboard shortcuts + Figma-style Space-to-pan (ignored while typing)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Let Radix handle Escape first for nested @mention menus, emoji pickers, or open popovers
        const target = e.target as HTMLElement | null;
        if (e.defaultPrevented || target?.closest(".lb-portal")) {
          return;
        }
        setPendingPoint(null);
        setOpenThreadId(null);
        return;
      }

      if (
        isInteractiveOrTypingElement(e.target) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) setIsSpacePressed(true);
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "c") {
        setMode("comment");
      } else if (key === "v") {
        setMode("pan");
      } else if (key === "+" || key === "=") {
        e.preventDefault();
        handleZoomIn();
      } else if (key === "-") {
        e.preventDefault();
        handleZoomOut();
      } else if (key === "0") {
        e.preventDefault();
        handleFitToScreen();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsSpacePressed(false);
      }
    };

    const handleWindowBlur = () => {
      setIsSpacePressed(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [handleFitToScreen, handleZoomIn, handleZoomOut]);

  // Pointer drag-to-pan + click-to-comment on the image
  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;

      const target = e.target as HTMLElement;
      if (
        target.closest(".review-pin") ||
        target.closest(".image-error-card") ||
        target.closest(".lb-portal")
      ) {
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      panGestureRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
        moved: false,
      };
    },
    [camera.panX, camera.panY]
  );

  const effectiveMode: InteractionMode = isSpacePressed ? "pan" : mode;

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const gesture = panGestureRef.current;
      if (gesture && gesture.pointerId === e.pointerId) {
        const dx = e.clientX - gesture.startClientX;
        const dy = e.clientY - gesture.startClientY;

        if (!gesture.moved && Math.hypot(dx, dy) >= PAN_THRESHOLD_PX) {
          gesture.moved = true;
          cancelGlide();
          setIsPanning(true);
        }

        if (gesture.moved) {
          setCamera((prev) => ({
            ...prev,
            panX: gesture.startPanX + dx,
            panY: gesture.startPanY + dy,
          }));
        }
        return;
      }

      // Update live normalized coordinate readout directly via ref (zero React re-renders)
      const readoutEl = coordReadoutRef.current;
      const stageEl = stageRef.current;
      if (!readoutEl || !stageEl || imageStatus === "error") return;

      const rect = stageEl.getBoundingClientRect();
      const norm = stagePointToNormalizedImage(
        { x: e.clientX - rect.left, y: e.clientY - rect.top },
        camera,
        imageSize
      );

      if (norm) {
        readoutEl.textContent = `X ${Math.round(norm.x * 100)}% · Y ${Math.round(norm.y * 100)}%`;
        readoutEl.dataset.visible = "true";
      } else {
        readoutEl.dataset.visible = "false";
      }
    },
    [camera, cancelGlide, imageSize, imageStatus]
  );

  const handleStagePointerLeave = useCallback(() => {
    if (coordReadoutRef.current) {
      coordReadoutRef.current.dataset.visible = "false";
    }
  }, []);

  const handleStagePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const gesture = panGestureRef.current;
      if (!gesture || gesture.pointerId !== e.pointerId) return;

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const wasDrag = gesture.moved;
      panGestureRef.current = null;
      setIsPanning(false);

      if (wasDrag) {
        // Prevent the trailing browser click after a pan drag from dismissing
        // an open comment thread or unsaved composer draft.
        ignoreNextOutsideDismissRef.current = true;
        requestAnimationFrame(() => {
          ignoreNextOutsideDismissRef.current = false;
        });
        return;
      }

      if (imageStatus === "error") {
        return;
      }

      // Click on canvas without dragging
      if (openThreadId) {
        setOpenThreadId(null);
        return;
      }

      if (pendingPoint) {
        setPendingPoint(null);
        return;
      }

      if (effectiveMode !== "comment") {
        return;
      }

      const stageEl = stageRef.current;
      if (!stageEl) return;

      const rect = stageEl.getBoundingClientRect();
      const stagePoint: Point = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };

      const norm = stagePointToNormalizedImage(stagePoint, camera, imageSize);
      if (!norm) {
        showNotice("Click directly on the promotion image to drop a comment pin");
        return;
      }

      setPendingPoint(norm);
    },
    [
      camera,
      effectiveMode,
      imageSize,
      imageStatus,
      openThreadId,
      pendingPoint,
      showNotice,
    ]
  );

  // Thread handlers (stable via useCallback so memoized pins skip re-renders)
  const handleThreadOpenChange = useCallback(
    (threadId: string, open: boolean) => {
      if (open) {
        setPendingPoint(null);
        setOpenThreadId(threadId);
      } else {
        if (ignoreNextOutsideDismissRef.current) {
          return;
        }
        setOpenThreadId((current) => (current === threadId ? null : current));
      }
    },
    []
  );

  const handleRepositionThread = useCallback(
    (threadId: string, nextCoords: Point) => {
      editThreadMetadata({
        threadId,
        metadata: {
          x: nextCoords.x,
          y: nextCoords.y,
          zIndex: maxZIndex + 1,
        },
      });
    },
    [editThreadMetadata, maxZIndex]
  );

  const handleSelectThreadFromDrawer = useCallback(
    (thread: ThreadData) => {
      const coords = sanitizeThreadCoords(
        thread.metadata.x,
        thread.metadata.y,
        imageSize
      );

      // Center the selected pin nicely inside the visible area
      const drawerOffset = isDrawerOpen && viewportSize.width >= 768 ? 160 : 0;
      const targetCenterX = (viewportSize.width - drawerOffset) / 2;
      const targetCenterY = viewportSize.height / 2;

      triggerGlide();
      ignoreNextOutsideDismissRef.current = true;
      requestAnimationFrame(() => {
        ignoreNextOutsideDismissRef.current = false;
      });
      setCamera((prev) => ({
        ...prev,
        panX: targetCenterX - coords.x * imageSize.width * prev.zoom,
        panY: targetCenterY - coords.y * imageSize.height * prev.zoom,
      }));
      setPendingPoint(null);
      setOpenThreadId(thread.id);
    },
    [imageSize, isDrawerOpen, triggerGlide, viewportSize.height, viewportSize.width]
  );

  const handleToggleDrawer = useCallback(() => {
    setIsDrawerOpen((prev) => !prev);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setIsDrawerOpen(false);
  }, []);

  const handleComposerSubmitted = useCallback(() => {
    setPendingPoint(null);
  }, []);

  const handleComposerCancel = useCallback(() => {
    if (ignoreNextOutsideDismissRef.current) {
      return;
    }
    setPendingPoint(null);
  }, []);

  const handleImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      const naturalWidth = img.naturalWidth || DEFAULT_IMAGE_SIZE.width;
      const naturalHeight = img.naturalHeight || DEFAULT_IMAGE_SIZE.height;
      const nextSize = { width: naturalWidth, height: naturalHeight };
      setImageSize(nextSize);
      setImageStatus("ready");
      if (isCustomImage) {
        setCamera(fitImageToViewport(nextSize, viewportSize));
      }
    },
    [isCustomImage, viewportSize]
  );

  const handleImageError = useCallback(() => {
    setImageStatus("error");
  }, []);

  const handleRetryImage = useCallback(() => {
    setImageStatus("loading");
    setImageAttempt((n) => n + 1);
  }, []);

  const handleUploadImage = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) {
        showNotice("Please select a valid image file (PNG, JPG, WebP, or SVG)");
        return;
      }
      if (customUrlRef.current) {
        URL.revokeObjectURL(customUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(file);
      customUrlRef.current = nextUrl;
      setImageSrc(nextUrl);
      setAssetName(file.name.replace(/\.[^.]+$/, ""));
      setIsCustomImage(true);
      setImageStatus("loading");
      setPendingPoint(null);
      setOpenThreadId(null);
    },
    [showNotice]
  );

  const handleResetImage = useCallback(() => {
    if (customUrlRef.current) {
      URL.revokeObjectURL(customUrlRef.current);
      customUrlRef.current = null;
    }
    setImageSrc(DEFAULT_IMAGE_SRC);
    setAssetName(DEFAULT_ASSET_NAME);
    setIsCustomImage(false);
    setImageSize(DEFAULT_IMAGE_SIZE);
    setCamera(fitImageToViewport(DEFAULT_IMAGE_SIZE, viewportSize));
    setPendingPoint(null);
    setOpenThreadId(null);
    setImageStatus("loading");
  }, [viewportSize]);

  return (
    <div className="workspace-shell">
      <CanvasHeader
        assetName={assetName}
        isCustomImage={isCustomImage}
        openCount={openThreadCount}
        totalCount={sortedThreads.length}
        isDrawerOpen={isDrawerOpen}
        onToggleDrawer={handleToggleDrawer}
        onUploadImage={handleUploadImage}
        onResetImage={handleResetImage}
      />

      <main
        ref={stageRef}
        className={`canvas-stage mode-${effectiveMode} ${isPanning ? "is-panning" : ""} ${isGliding ? "is-gliding" : ""}`}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onPointerLeave={handleStagePointerLeave}
        aria-label="Interactive promotion review canvas"
      >
        {/* Layer 1: Zoomed and panned promotion image */}
        {imageStatus === "error" ? (
          <div className="image-error-card" role="alert">
            <AlertCircle size={20} />
            <h2>Promotion asset failed to load</h2>
            <p>
              The image could not be rendered. Check that the asset exists and
              retry.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={handleRetryImage}
            >
              <RefreshCw size={14} />
              Retry asset
            </button>
          </div>
        ) : (
          <div
            className="canvas-image-layer"
            style={{
              width: imageSize.width * camera.zoom,
              height: imageSize.height * camera.zoom,
              transform: `translate3d(${camera.panX}px, ${camera.panY}px, 0)`,
            }}
          >
            <img
              key={`${imageSrc}-${imageAttempt}`}
              src={imageSrc}
              alt={`${assetName} promotional asset under review`}
              width={imageSize.width}
              height={imageSize.height}
              className={`promo-image ${imageStatus === "ready" ? "is-loaded" : ""}`}
              draggable={false}
              onLoad={handleImageLoad}
              onError={handleImageError}
            />
          </div>
        )}

        {/* Layer 2: Unscaled pin overlay (pins stay razor-sharp at every zoom level) */}
        {imageStatus !== "error" && (
          <div className="pins-overlay">
            {sortedThreads.map((thread, idx) => (
              <AnchoredThreadPin
                key={thread.id}
                thread={thread}
                pinNumber={idx + 1}
                camera={camera}
                imageSize={imageSize}
                viewportWidth={viewportSize.width}
                isOpen={openThreadId === thread.id}
                maxZIndex={maxZIndex}
                onOpenChange={handleThreadOpenChange}
                onReposition={handleRepositionThread}
              />
            ))}

            {pendingPoint && (
              <PendingCommentComposer
                normPoint={pendingPoint}
                camera={camera}
                imageSize={imageSize}
                viewportWidth={viewportSize.width}
                nextZIndex={maxZIndex + 1}
                onSubmitted={handleComposerSubmitted}
                onCancel={handleComposerCancel}
              />
            )}
          </div>
        )}

        {notice && (
          <div className="canvas-toast" role="status" aria-live="polite">
            {notice}
          </div>
        )}

        <div
          ref={coordReadoutRef}
          className="coord-readout"
          data-visible="false"
          aria-hidden="true"
        />
      </main>

      <CanvasDock
        mode={effectiveMode}
        zoom={camera.zoom}
        onModeChange={setMode}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onResetZoom={handleResetZoom}
        onFitToScreen={handleFitToScreen}
      />

      <CommentsDrawer
        isOpen={isDrawerOpen}
        threads={sortedThreads}
        imageSize={imageSize}
        activeThreadId={openThreadId}
        onSelectThread={handleSelectThreadFromDrawer}
        onClose={handleCloseDrawer}
      />
    </div>
  );
}
