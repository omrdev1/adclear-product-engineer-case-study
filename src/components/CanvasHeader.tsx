"use client";

import React, { useEffect, useRef, useState } from "react";
import { useOthers, useSelf, useStatus } from "@liveblocks/react";
import {
  Check,
  ChevronDown,
  ImagePlus,
  MessageSquare,
  PanelRight,
  RotateCcw,
} from "lucide-react";
import { getReviewerAvatar, NAMES } from "../database";

interface CanvasHeaderProps {
  assetName: string;
  isCustomImage: boolean;
  openCount: number;
  totalCount: number;
  isDrawerOpen: boolean;
  onToggleDrawer: () => void;
  onUploadImage: (file: File) => void;
  onResetImage: () => void;
}

const STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  connected: { label: "LIVE", tone: "ok" },
  connecting: { label: "SYNCING", tone: "warn" },
  reconnecting: { label: "RECONNECTING", tone: "warn" },
  initial: { label: "INIT", tone: "warn" },
  disconnected: { label: "OFFLINE", tone: "err" },
};

export const CanvasHeader = React.memo(function CanvasHeader({
  assetName,
  isCustomImage,
  openCount,
  totalCount,
  isDrawerOpen,
  onToggleDrawer,
  onUploadImage,
  onResetImage,
}: CanvasHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<number | null>(null);

  const status = useStatus();
  const self = useSelf();
  const others = useOthers();

  useEffect(() => {
    if (!isSwitcherOpen) return;

    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsSwitcherOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isSwitcherOpen]);

  const statusMeta = STATUS_LABELS[status] ?? {
    label: status.toUpperCase(),
    tone: "warn",
  };

  const peers = [
    ...(self
      ? [
          {
            id: `self-${self.connectionId}`,
            name: `${self.info?.name ?? "You"} (You)`,
            avatar: self.info?.avatar,
          },
        ]
      : []),
    ...others.map((other) => ({
      id: `other-${other.connectionId}`,
      name: other.info?.name ?? "Reviewer",
      avatar: other.info?.avatar,
    })),
  ];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadImage(file);
    }
    e.target.value = "";
  };

  const handleSwitchReviewer = async (index: number) => {
    const targetId = `user-${index}`;
    if (self?.id === targetId || switchingTo !== null) {
      setIsSwitcherOpen(false);
      return;
    }

    setSwitchingTo(index);
    try {
      const res = await fetch("/api/reviewer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIndex: index }),
      });
      if (res.ok) {
        window.location.reload();
        return;
      }
    } catch {
      // Fall through cleanly if the network request fails
    } finally {
      setSwitchingTo(null);
      setIsSwitcherOpen(false);
    }
  };

  return (
    <header className="canvas-header" aria-label="Document header">
      <div className="hud-bar hud-brand">
        <span className="brand-mark" aria-hidden="true">
          A
        </span>
        <div className="brand-text">
          <span className="asset-name">{assetName}</span>
          <span className="asset-meta">COMPLIANCE REVIEW · CANVAS</span>
        </div>
        <span className="hud-divider" aria-hidden="true" />
        <span
          className={`status-chip status-${statusMeta.tone}`}
          title={`Liveblocks connection: ${statusMeta.label}`}
        >
          <span className="status-dot" aria-hidden="true" />
          <span className="status-label">{statusMeta.label}</span>
        </span>
      </div>

      <div className="header-actions">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="sr-only"
          onChange={handleFileChange}
          aria-label="Upload custom campaign image"
        />

        <div className="hud-bar hud-utility-group">
          <button
            type="button"
            className="hud-inline-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Test with your own promotion image"
          >
            <ImagePlus size={14} />
            <span className="drawer-btn-label">Swap Asset</span>
          </button>

          {isCustomImage && (
            <>
              <span className="hud-divider" aria-hidden="true" />
              <button
                type="button"
                className="hud-inline-btn"
                onClick={onResetImage}
                title="Reset to default campaign asset"
                aria-label="Reset to default campaign asset"
              >
                <RotateCcw size={13} />
              </button>
            </>
          )}
        </div>

        {peers.length > 0 && (
          <div className="reviewer-switcher" ref={menuRef}>
            <button
              type="button"
              className={`hud-bar avatar-bar hud-button ${isSwitcherOpen ? "is-active" : ""}`}
              onClick={() => setIsSwitcherOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={isSwitcherOpen}
              title={`Active reviewer: ${self?.info?.name ?? "Reviewer"}. Click to switch`}
            >
              <div className="avatar-stack">
                {peers.slice(0, 3).map((peer) => (
                  <img
                    key={peer.id}
                    src={peer.avatar}
                    alt={peer.name}
                    className="avatar-img"
                  />
                ))}
                {peers.length > 3 && (
                  <span className="avatar-overflow">+{peers.length - 3}</span>
                )}
              </div>
              <span className="reviewer-name-label">
                {self?.info?.name ?? "Reviewer"}
              </span>
              <ChevronDown size={13} className="reviewer-chevron" />
            </button>

            {isSwitcherOpen && (
              <div
                className="reviewer-menu"
                role="menu"
                aria-label="Switch active reviewer"
              >
                <div className="reviewer-menu-header">
                  <span>SWITCH REVIEWER</span>
                  <small>Tests multi-user edit permissions</small>
                </div>
                {NAMES.map((name, index) => {
                  const isCurrent = self?.id === `user-${index}`;
                  return (
                    <button
                      key={name}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      className={`reviewer-menu-item ${isCurrent ? "is-current" : ""}`}
                      disabled={switchingTo !== null}
                      onClick={() => handleSwitchReviewer(index)}
                    >
                      <img
                        src={getReviewerAvatar(index)}
                        alt=""
                        className="reviewer-menu-avatar"
                      />
                      <span className="reviewer-menu-name">{name}</span>
                      {isCurrent && (
                        <Check size={14} className="reviewer-menu-check" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          className={`hud-bar hud-button ${isDrawerOpen ? "is-active" : ""}`}
          onClick={onToggleDrawer}
          aria-expanded={isDrawerOpen}
          aria-controls="comments-drawer"
        >
          <MessageSquare size={14} />
          <span className="drawer-btn-label">Threads</span>
          <span
            className="count-badge"
            title={`${openCount} open of ${totalCount} total`}
          >
            {openCount}
          </span>
          <PanelRight size={14} className="drawer-chevron" />
        </button>
      </div>
    </header>
  );
});
