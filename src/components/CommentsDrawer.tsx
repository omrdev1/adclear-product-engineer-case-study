"use client";

import React, { useMemo, useState } from "react";
import { CommentBody, ThreadData } from "@liveblocks/client";
import { CheckCircle2, MessageSquare, X } from "lucide-react";
import { NAMES } from "../database";
import { Size, sanitizeThreadCoords } from "../lib/canvasMath";

type FilterTab = "open" | "resolved" | "all";

interface CommentsDrawerProps {
  isOpen: boolean;
  threads: ThreadData[];
  imageSize: Size;
  activeThreadId: string | null;
  onSelectThread: (thread: ThreadData) => void;
  onClose: () => void;
}

function resolveMentionName(userId: string): string {
  const match = /^user-(\d+)$/.exec(userId);
  if (match) {
    const idx = Number(match[1]);
    if (idx >= 0 && idx < NAMES.length) {
      return `@${NAMES[idx]}`;
    }
  }
  return `@${userId}`;
}

function extractPreviewText(body: CommentBody | undefined): string {
  if (!body || !Array.isArray(body.content)) {
    return "Empty comment";
  }

  const parts: string[] = [];
  for (const block of body.content) {
    if (block.type === "paragraph" && Array.isArray(block.children)) {
      for (const child of block.children) {
        if ("text" in child && typeof child.text === "string") {
          parts.push(child.text);
        } else if (child.type === "mention" && "id" in child) {
          parts.push(resolveMentionName(child.id));
        } else if (child.type === "link" && "url" in child) {
          parts.push(child.text ?? child.url);
        }
      }
    }
  }

  const text = parts.join(" ").trim();
  return text || "Comment";
}

function formatShortTime(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const CommentsDrawer = React.memo(function CommentsDrawer({
  isOpen,
  threads,
  imageSize,
  activeThreadId,
  onSelectThread,
  onClose,
}: CommentsDrawerProps) {
  const [filter, setFilter] = useState<FilterTab>("open");

  const indexedThreads = useMemo(
    () => threads.map((thread, idx) => ({ thread, pinNumber: idx + 1 })),
    [threads]
  );

  const openCount = useMemo(
    () => indexedThreads.filter((item) => !item.thread.resolved).length,
    [indexedThreads]
  );
  const resolvedCount = indexedThreads.length - openCount;

  const filtered = useMemo(() => {
    if (filter === "open") {
      return indexedThreads.filter((item) => !item.thread.resolved);
    }
    if (filter === "resolved") {
      return indexedThreads.filter((item) => item.thread.resolved);
    }
    return indexedThreads;
  }, [filter, indexedThreads]);

  if (!isOpen) return null;

  return (
    <aside
      id="comments-drawer"
      className="comments-drawer"
      aria-label="Promotion comments list"
    >
      <div className="drawer-header">
        <div>
          <h2 className="drawer-title">Review Threads</h2>
          <p className="drawer-subtitle">
            Click any thread to focus its pin on the image
          </p>
        </div>
        <button
          type="button"
          className="drawer-close"
          onClick={onClose}
          aria-label="Close comments drawer"
        >
          <X size={16} />
        </button>
      </div>

      <div className="drawer-tabs" role="tablist" aria-label="Filter threads">
        {(
          [
            { id: "open", label: `Open (${openCount})` },
            { id: "resolved", label: `Resolved (${resolvedCount})` },
            { id: "all", label: `All (${indexedThreads.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            className={`drawer-tab ${filter === tab.id ? "is-active" : ""}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="drawer-body">
        {filtered.length === 0 ? (
          <div className="drawer-empty" role="status">
            <MessageSquare size={22} />
            <p className="drawer-empty-title">
              {filter === "resolved"
                ? "No resolved threads yet"
                : "No open comments"}
            </p>
            <p className="drawer-empty-desc">
              Click anywhere on the promotion image to place an anchored comment.
            </p>
          </div>
        ) : (
          <ul className="drawer-list" role="list">
            {filtered.map(({ thread, pinNumber }) => {
              const liveComments = thread.comments.filter(
                (c) => !c.deletedAt && c.body
              );
              const firstComment = liveComments[0];
              const preview = extractPreviewText(firstComment?.body);
              const replyCount = Math.max(0, liveComments.length - 1);
              const isSelected = activeThreadId === thread.id;

              return (
                <li key={thread.id}>
                  <button
                    type="button"
                    className={`drawer-item ${isSelected ? "is-selected" : ""}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectThread(thread);
                    }}
                  >
                    <div className="drawer-item-top">
                      <span
                        className={`drawer-pin-tag ${thread.resolved ? "is-resolved" : ""}`}
                      >
                        #{pinNumber}
                      </span>
                      <span className="drawer-item-time">
                        {formatShortTime(new Date(thread.createdAt))}
                      </span>
                      {thread.resolved && (
                        <span className="drawer-resolved-pill">
                          <CheckCircle2 size={12} />
                          Resolved
                        </span>
                      )}
                    </div>
                    <p className="drawer-item-preview">{preview}</p>
                    <div className="drawer-item-meta">
                      <span>
                        {replyCount === 0
                          ? "1 comment"
                          : `${replyCount + 1} messages`}
                      </span>
                      <span className="drawer-coords">
                        {Math.round(
                          sanitizeThreadCoords(
                            thread.metadata.x,
                            thread.metadata.y,
                            imageSize
                          ).x * 100
                        )}
                        %,{" "}
                        {Math.round(
                          sanitizeThreadCoords(
                            thread.metadata.x,
                            thread.metadata.y,
                            imageSize
                          ).y * 100
                        )}
                        %
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
});
