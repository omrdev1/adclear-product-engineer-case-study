"use client";

export function Loading() {
  return (
    <div
      className="state-screen"
      role="status"
      aria-busy="true"
      aria-label="Loading promotion review workspace"
    >
      <div className="loading-pill">
        <span className="loading-dot" aria-hidden="true" />
        <span>Connecting to review room…</span>
      </div>
    </div>
  );
}
