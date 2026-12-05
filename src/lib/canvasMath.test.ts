import { describe, expect, it } from "vitest";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  fitImageToViewport,
  getThreadSide,
  normalizedImageToStagePoint,
  sanitizeThreadCoords,
  stagePointToNormalizedImage,
  zoomAroundPoint,
} from "./canvasMath";

const IMAGE = { width: 800, height: 1000 };

describe("clampZoom", () => {
  it("clamps below MIN_ZOOM and above MAX_ZOOM", () => {
    expect(clampZoom(0.05)).toBe(MIN_ZOOM);
    expect(clampZoom(10)).toBe(MAX_ZOOM);
  });

  it("rounds floating-point noise cleanly", () => {
    expect(clampZoom(1.2000000000000002)).toBe(1.2);
  });
});

describe("coordinate round-tripping across pan and zoom", () => {
  it("converts a click on the image to normalized [0, 1] coordinates and back accurately", () => {
    const camera = { panX: 200, panY: 100, zoom: 1.5 };
    // Rendered image spans x: [200, 1400], y: [100, 1600]
    const click = { x: 800, y: 850 }; // Exact center of rendered image

    const norm = stagePointToNormalizedImage(click, camera, IMAGE);
    expect(norm).toEqual({ x: 0.5, y: 0.5 });

    // Re-projecting at a completely different zoom and pan keeps the same anchor
    const zoomedCamera = { panX: -120, panY: 40, zoom: 2.5 };
    const projected = normalizedImageToStagePoint(norm!, zoomedCamera, IMAGE);
    expect(projected).toEqual({
      x: -120 + 0.5 * 800 * 2.5,
      y: 40 + 0.5 * 1000 * 2.5,
    });
  });

  it("returns null when clicking outside the image bounds", () => {
    const camera = { panX: 200, panY: 100, zoom: 1 };
    expect(stagePointToNormalizedImage({ x: 150, y: 500 }, camera, IMAGE)).toBeNull();
    expect(stagePointToNormalizedImage({ x: 1050, y: 500 }, camera, IMAGE)).toBeNull();
    expect(stagePointToNormalizedImage({ x: 400, y: 50 }, camera, IMAGE)).toBeNull();
    expect(stagePointToNormalizedImage({ x: 400, y: 1200 }, camera, IMAGE)).toBeNull();
  });
});

describe("zoomAroundPoint", () => {
  it("keeps the exact image pixel under the focal cursor stationary when zooming", () => {
    const initial = { panX: 100, panY: 50, zoom: 1 };
    const focal = { x: 500, y: 350 };

    const normBefore = stagePointToNormalizedImage(focal, initial, IMAGE);
    const zoomed = zoomAroundPoint(initial, 2, focal);
    const normAfter = stagePointToNormalizedImage(focal, zoomed, IMAGE);

    expect(zoomed.zoom).toBe(2);
    expect(normAfter).toEqual(normBefore);
  });
});

describe("getThreadSide (right-edge inward flip)", () => {
  const camera = { panX: 200, panY: 80, zoom: 1 };

  it("defaults to opening on the right when comfortably inside the left/center of the image even at fit zoom", () => {
    const fitCamera = fitImageToViewport(IMAGE, { width: 1280, height: 800 });
    const pinPos = normalizedImageToStagePoint({ x: 0.4, y: 0.5 }, fitCamera, IMAGE);
    const side = getThreadSide({
      normX: 0.4,
      pinStageX: pinPos.x,
      camera: fitCamera,
      imageSize: IMAGE,
      viewportWidth: 1280,
    });
    expect(side).toBe("right");
  });

  it("flips inwards to the left when close to the right boundary of the image", () => {
    const side = getThreadSide({
      normX: 0.85,
      pinStageX: 880,
      camera,
      imageSize: IMAGE,
      viewportWidth: 1440,
    });
    expect(side).toBe("left");
  });

  it("flips to the left when panned close to the right edge of the browser viewport", () => {
    const pannedRight = { panX: 900, panY: 80, zoom: 1 };
    const side = getThreadSide({
      normX: 0.35,
      pinStageX: 1180,
      camera: pannedRight,
      imageSize: IMAGE,
      viewportWidth: 1280,
    });
    expect(side).toBe("left");
  });

  it("switches to vertical placement when neither side fits on mid-tablet viewports", () => {
    const side = getThreadSide({
      normX: 0.5,
      normY: 0.4,
      pinStageX: 350,
      camera: { panX: 150, panY: 80, zoom: 0.5 },
      imageSize: IMAGE,
      viewportWidth: 700,
    });
    expect(side).toBe("bottom");
  });

  it("switches to vertical placement (bottom/top) on narrow mobile viewports so threads never bleed off-screen", () => {
    const mobileCamera = { panX: 16, panY: 68, zoom: 0.4 };
    const topPinSide = getThreadSide({
      normX: 0.5,
      normY: 0.25,
      pinStageX: 180,
      camera: mobileCamera,
      imageSize: IMAGE,
      viewportWidth: 375,
    });
    const bottomPinSide = getThreadSide({
      normX: 0.5,
      normY: 0.8,
      pinStageX: 180,
      camera: mobileCamera,
      imageSize: IMAGE,
      viewportWidth: 375,
    });
    expect(topPinSide).toBe("bottom");
    expect(bottomPinSide).toBe("top");
  });
});

describe("fitImageToViewport", () => {
  it("scales down and centers a tall image cleanly inside a laptop viewport", () => {
    const cam = fitImageToViewport(IMAGE, { width: 1280, height: 800 });
    expect(cam.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(cam.zoom).toBeLessThanOrEqual(1);
    expect(cam.panX).toBeGreaterThan(0);
    expect(cam.panY).toBeGreaterThan(0);
  });
});

describe("sanitizeThreadCoords", () => {
  it("preserves valid normalized coordinates", () => {
    expect(sanitizeThreadCoords(0.42, 0.77, IMAGE)).toEqual({ x: 0.42, y: 0.77 });
  });

  it("converts legacy pixel coordinates safely without throwing", () => {
    expect(sanitizeThreadCoords(400, 500, IMAGE)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("defaults malformed values to center", () => {
    expect(sanitizeThreadCoords(NaN, undefined, IMAGE)).toEqual({ x: 0.5, y: 0.5 });
  });
});
