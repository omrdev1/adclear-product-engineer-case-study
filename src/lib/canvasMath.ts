export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface CameraState {
  panX: number;
  panY: number;
  zoom: number;
}

export type ThreadSide = "left" | "right" | "top" | "bottom";

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
export const ZOOM_STEP = 0.25;
export const DEFAULT_THREAD_WIDTH = 340;
export const VIEWPORT_EDGE_PADDING = 24;
export const IMAGE_RIGHT_FLIP_THRESHOLD = 0.68;
export const MOBILE_BREAKPOINT_WIDTH = 640;

/**
 * Clamp a number between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Clamp zoom within [MIN_ZOOM, MAX_ZOOM] and round to 2 decimal places
 * to prevent floating-point drift (e.g. 1.2000000000000002).
 */
export function clampZoom(zoom: number): number {
  const clamped = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  return Math.round(clamped * 100) / 100;
}

/**
 * Compute initial centered camera state so the image fits comfortably inside
 * the viewport with breathing room for the floating top bar and bottom dock.
 */
export function fitImageToViewport(
  imageSize: Size,
  viewportSize: Size,
  padding?: { top: number; right: number; bottom: number; left: number }
): CameraState {
  const effectivePadding =
    padding ??
    (viewportSize.width < MOBILE_BREAKPOINT_WIDTH
      ? { top: 68, right: 16, bottom: 84, left: 16 }
      : { top: 88, right: 48, bottom: 104, left: 48 });

  if (
    imageSize.width <= 0 ||
    imageSize.height <= 0 ||
    viewportSize.width <= 0 ||
    viewportSize.height <= 0
  ) {
    return { panX: 0, panY: 0, zoom: 1 };
  }

  const availableWidth = Math.max(
    120,
    viewportSize.width - effectivePadding.left - effectivePadding.right
  );
  const availableHeight = Math.max(
    120,
    viewportSize.height - effectivePadding.top - effectivePadding.bottom
  );

  const rawZoom = Math.min(
    availableWidth / imageSize.width,
    availableHeight / imageSize.height,
    1
  );
  const zoom = clampZoom(rawZoom);

  const renderedWidth = imageSize.width * zoom;
  const renderedHeight = imageSize.height * zoom;

  const panX = Math.round(
    effectivePadding.left + (availableWidth - renderedWidth) / 2
  );
  const panY = Math.round(
    effectivePadding.top + (availableHeight - renderedHeight) / 2
  );

  return { panX, panY, zoom };
}

/**
 * Convert a click point in stage coordinates (relative to the canvas container)
 * into normalized image coordinates in [0, 1].
 *
 * Returns null if the click falls outside the image boundaries.
 */
export function stagePointToNormalizedImage(
  stagePoint: Point,
  camera: CameraState,
  imageSize: Size
): Point | null {
  const renderedWidth = imageSize.width * camera.zoom;
  const renderedHeight = imageSize.height * camera.zoom;

  if (renderedWidth <= 0 || renderedHeight <= 0) {
    return null;
  }

  const normX = (stagePoint.x - camera.panX) / renderedWidth;
  const normY = (stagePoint.y - camera.panY) / renderedHeight;

  if (normX < 0 || normX > 1 || normY < 0 || normY > 1) {
    return null;
  }

  return {
    x: Math.round(normX * 10000) / 10000,
    y: Math.round(normY * 10000) / 10000,
  };
}

/**
 * Convert normalized image coordinates [0, 1] back into exact stage pixel
 * coordinates for placing a pin overlay (which stays constant size across zoom).
 */
export function normalizedImageToStagePoint(
  normPoint: Point,
  camera: CameraState,
  imageSize: Size
): Point {
  const safeX = clamp(normPoint.x, 0, 1);
  const safeY = clamp(normPoint.y, 0, 1);

  return {
    x: camera.panX + safeX * imageSize.width * camera.zoom,
    y: camera.panY + safeY * imageSize.height * camera.zoom,
  };
}

/**
 * Zoom around a focal point (cursor position or viewport center) so the exact
 * image pixel under that point does not jump when zoom changes.
 */
export function zoomAroundPoint(
  camera: CameraState,
  nextZoomRaw: number,
  focalPoint: Point
): CameraState {
  const nextZoom = clampZoom(nextZoomRaw);

  if (nextZoom === camera.zoom) {
    return camera;
  }

  // Image coordinate currently sitting under the focal point
  const imageX = (focalPoint.x - camera.panX) / camera.zoom;
  const imageY = (focalPoint.y - camera.panY) / camera.zoom;

  return {
    zoom: nextZoom,
    panX: focalPoint.x - imageX * nextZoom,
    panY: focalPoint.y - imageY * nextZoom,
  };
}

/**
 * Decide whether a comment thread or composer should open to the "right"
 * (natural left-to-right default) or flip inwards to the "left".
 *
 * Flips to "left" if:
 * 1. The pin is near the right boundary of the image (by ratio or pixel room), OR
 * 2. Opening right would clip past the right edge of the viewport,
 * unless flipping left would clip even worse off the left edge of the viewport.
 */
export function getThreadSide(params: {
  normX: number;
  normY?: number;
  pinStageX: number;
  camera: CameraState;
  imageSize: Size;
  viewportWidth: number;
  threadWidth?: number;
  edgePadding?: number;
}): ThreadSide {
  const {
    normX,
    normY = 0.5,
    pinStageX,
    viewportWidth,
    threadWidth = DEFAULT_THREAD_WIDTH,
    edgePadding = VIEWPORT_EDGE_PADDING,
  } = params;

  const requiredSpace = threadWidth + edgePadding;
  const spaceToViewportRight = viewportWidth - pinStageX;
  const spaceToViewportLeft = pinStageX;

  // On narrow viewports (or mid-tablet viewports where neither side fits the
  // thread beside a centered pin), switch to vertical placement so popovers
  // never bleed off-screen.
  if (
    viewportWidth < MOBILE_BREAKPOINT_WIDTH ||
    (spaceToViewportRight < requiredSpace && spaceToViewportLeft < requiredSpace)
  ) {
    return normY >= 0.6 ? "top" : "bottom";
  }

  // Flip inwards to the left when the pin is near the right boundary of the
  // image OR panned too close to the right edge of the viewport.
  const nearImageRight = normX >= IMAGE_RIGHT_FLIP_THRESHOLD;
  const clipsViewportRight = spaceToViewportRight < requiredSpace;

  if (nearImageRight || clipsViewportRight) {
    if (spaceToViewportLeft >= requiredSpace) {
      return "left";
    }
  }

  return "right";
}

/**
 * Guard for legacy or malformed coordinates stored in Liveblocks thread metadata.
 * Valid normalized coordinates live in [0, 1]. If a room contains older pixel
 * coordinates from the unmodified starter, clamp/convert them safely so the app
 * never crashes or hides pins at infinity.
 */
export function sanitizeThreadCoords(
  rawX: unknown,
  rawY: unknown,
  imageSize: Size
): Point {
  const x = typeof rawX === "number" && Number.isFinite(rawX) ? rawX : 0.5;
  const y = typeof rawY === "number" && Number.isFinite(rawY) ? rawY : 0.5;

  // Already normalized [0, 1]
  if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
    return { x, y };
  }

  // Fallback for legacy pixel coordinates (> 1)
  const fallbackW = imageSize.width > 0 ? imageSize.width : 800;
  const fallbackH = imageSize.height > 0 ? imageSize.height : 1000;

  return {
    x: clamp(x / fallbackW, 0.02, 0.98),
    y: clamp(y / fallbackH, 0.02, 0.98),
  };
}
