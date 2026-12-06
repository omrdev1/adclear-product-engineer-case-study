# Adclear Product Engineer Case Study

This repository contains my submission for both parts of the Adclear Product Engineer case study:

- **Part A (Product Thinking):** See [RESPONSE.md](./RESPONSE.md) for discovery questions, a 1-week customer-unavailable investigation plan, and a developer-ready v1 ticket for the AI-finding compliance submission gate.
- **Part B (React Image Commenting):** An interactive financial-promotion review canvas built with Next.js 16, React 19, TypeScript, and Liveblocks.
- **Live Demo:** [adclear-casestudy.vercel.app](https://adclear-casestudy.vercel.app) *(append `?room=your-name` for an isolated blank canvas, or use the top-right Switch Reviewer menu to test multi-user replies and edit permissions)*

---

## Quick Start (Part B)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure Liveblocks
Create a free development project at [liveblocks.io/dashboard/apikeys](https://liveblocks.io/dashboard/apikeys), copy your **Development Secret key** (`sk_dev_...`), and add it to `.env.local`:

```bash
cp .env.example .env.local
```

```env
LIVEBLOCKS_SECRET_KEY=sk_dev_your_key_here
```

*(If `.env.local` is missing or invalid, the app surfaces a clear setup screen with instructions instead of crashing.)*

### 3. Run the app
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts
- `npm run dev`: Start local development server
- `npm test`: Run Vitest unit tests (`src/lib/canvasMath.test.ts`, 14 tests)
- `npm run typecheck`: Run strict TypeScript check (`tsc --noEmit`)
- `npm run build`: Verify production build (self-hosted fonts, zero external font fetch required)

---

## What Was Built (Part B)

### Core Features
- **Click-to-anchor comments:** Click anywhere on the promotional image to drop a comment pin anchored to that exact spot. Clicking outside the image shows a gentle guidance toast rather than placing orphan pins in empty space.
- **Smart inward edge flipping:** Both new comment composers and expanded threads default to opening on the **right** (natural left-to-right reading) and flip **inwards to the left** when close to the right boundary of the image or the right edge of the browser viewport.
- **Pan and zoom with locked anchors:**
  - Drag anywhere on the canvas to pan (`>= 5px` threshold separates drags from clicks), or hold `Space` + drag (Figma-style temporary pan), or switch tools (`C` Comment / `V` Pan).
  - Zoom via bottom controls (`-`, `100%`, `+`, `Fit`), mouse wheel / trackpad pinch toward the cursor, or keyboard (`+`, `-`, `0`).
  - Every pin stays locked to its exact spot on the image at every zoom level while keeping a constant, readable size.
  - Existing pins can also be dragged directly on the image to reposition them.

### Optional Features Included
- **Responsive layout (desktop down to 320px mobile):** Below `640px` width, comment threads automatically switch from side placement (`left`/`right`) to centered vertical placement (`bottom`/`top`) so popovers never bleed off narrow screens. The comments panel adapts into a mobile bottom sheet, and crossing desktop/mobile breakpoints auto-refits the artwork.
- **Comment editing and multi-user testing:** Native Liveblocks comment editing, replies, mentions, emoji reactions, and thread resolution work out of the box. A persistent `HttpOnly` reviewer cookie (`/api/liveblocks-auth` + `/api/reviewer`) preserves comment ownership across page refreshes, and the **Switch Reviewer** menu in the top bar lets you switch personas in one click to verify multi-user replies and edit permissions from a single browser tab.
- **Threads drawer & Swap Asset:** Collapsible high-contrast Threads drawer (Open / Resolved / All) with smooth 220ms camera glide to focus any pin, plus a **Swap Asset** button to test any custom PNG/JPG/WebP promotion image locally.

---

## Key Engineering Decisions

### 1. Normalized Image Coordinates + Two-Layer Rendering
Instead of saving viewport screen pixels (`clientX`, `clientY`) like the starter repo, each pin's anchor is stored in Liveblocks `ThreadMetadata` as normalized `[0, 1]` ratios relative to the image (`x`, `y`).

The canvas renders two sibling layers:
1. **Image layer:** Sized to `baseWidth * zoom` and translated with `translate3d(panX, panY, 0)` (avoiding CSS `scale()` GPU bitmap blur at higher zoom levels).
2. **Unscaled pin overlay (`isolation: isolate`):** Pins sit on top at `panX + normX * baseWidth * zoom`, keeping pins and popovers crisp and constant-sized at any zoom level while preventing unselected pin `z-index` values from ever painting over an open Liveblocks popover (`z-index: 80`).

### 2. Pure, Testable Geometry Module (`src/lib/canvasMath.ts`)
All spatial math lives in plain TypeScript with zero React dependencies:
- `stagePointToNormalizedImage` / `normalizedImageToStagePoint`
- `zoomAroundPoint` (keeps the exact pixel under the cursor stationary)
- `fitImageToViewport` (responsive margins for desktop vs mobile)
- `getThreadSide` (right-edge inward flip, viewport boundary check, and `< 640px` mobile vertical placement)
- `sanitizeThreadCoords` (safely handles malformed or legacy pixel coordinates)

Verified by 14 unit tests in `src/lib/canvasMath.test.ts`.

### 3. State Separation and Render Performance
State is split into three explicit buckets:
- **Camera (`panX`, `panY`, `zoom`):** Local React state so one reviewer zooming never hijacks another reviewer's screen.
- **UI interaction (`mode`, `openThreadId`, `pendingPoint`, `isDrawerOpen`):** Local React state.
- **Shared collaboration (`threads`, replies, presence):** Liveblocks real-time room state (`useThreads({ scrollOnLoad: false })`, `useStatus`, `useOthers`, `useSelf`).

Memoization is applied deliberately:
- Child components (`AnchoredThreadPin`, `CanvasHeader`, `CanvasDock`, `CommentsDrawer`) are wrapped in `React.memo` with stable `useCallback` handlers.
- Derived lists and counts (`sortedThreads`, `maxZIndex`, `openThreadCount`) are cached with `useMemo`.
- The bottom-left live coordinate readout (`X 74% · Y 22%`) updates directly via a DOM `ref` on pointer move so hovering across the canvas triggers **zero React re-renders**.

### 4. Error Handling
- Missing/invalid `LIVEBLOCKS_SECRET_KEY` returns a structured `503` from `/api/liveblocks-auth` and displays an actionable setup card (`ErrorFallback.tsx`) with retry.
- React `ErrorBoundary` wraps the room provider with a recovery button.
- Broken image loads render an inline recovery card with **Retry asset**.
- Liveblocks connection status (`LIVE` / `SYNCING` / `RECONNECTING` / `OFFLINE`) is surfaced continuously in the header.
- Self-hosted `@fontsource/space-grotesk` and `@fontsource/jetbrains-mono` ensure reliable builds even behind strict proxies or offline.

---

## Time Spent

- **Part A (Product Thinking):** ~1 hr 15 min (brief guide: 60 to 90 min)
- **Part B (React Image Commenting, tests, responsive QA, and documentation):** ~2 hr 25 min (brief guide: up to 4 hours)
- **Total:** ~3 hr 40 min

