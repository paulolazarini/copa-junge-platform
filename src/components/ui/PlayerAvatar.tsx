"use client";

import { useState } from "react";
import { playerPhotoSources } from "@/lib/player-photo";
import { getPlayerPhoto } from "@/lib/cj-data";

export interface PlayerAvatarProps {
  player?: unknown;
  nickname?: string;
  size?: 24 | 32 | 40 | 48 | 56 | 64 | 72;
  captain?: boolean;
  src?: string;
  alt?: string;
  loading?: "lazy" | "eager";
  className?: string;
}

export function PlayerAvatar({
  player,
  nickname,
  size = 40,
  captain = false,
  src: srcOverride,
  alt = "",
  loading = "lazy",
  className = "",
}: PlayerAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const nick =
    nickname ||
    (typeof player === "object" && player !== null
      ? (player as { nickname?: string; name?: string }).nickname ||
        (player as { nickname?: string; name?: string }).name
      : typeof player === "string"
      ? player
      : "") ||
    "";

  // Resolves local verified photo sources (with srcSet)
  const sources = playerPhotoSources(player || { nickname: nick, name: nick });
  const fallbackUrl = getPlayerPhoto(nick);
  const resolvedSrc = srcOverride || sources?.src || fallbackUrl;

  const initials = nick ? nick.slice(0, 2).toUpperCase() : "??";
  const badgeSize = size >= 40 ? 16 : 14;
  const badgeTextSize = size >= 40 ? "text-[10px]" : "text-[9px]";

  return (
    <div
      className={`relative shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className={`relative overflow-hidden rounded-full bg-[#1F1F2E] ${
          captain
            ? "ring-2 ring-[#FF5500] ring-offset-2 ring-offset-[#13131A]"
            : "border border-[#2D2D3D]"
        }`}
        style={{ width: size, height: size }}
      >
        {!imgFailed && resolvedSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolvedSrc}
            srcSet={sources?.srcSet}
            sizes={`${size}px`}
            alt={alt}
            width={size}
            height={size}
            loading={loading}
            onError={() => setImgFailed(true)}
            className="size-full object-cover"
          />
        ) : (
          <div
            className="grid size-full place-items-center font-display font-bold text-[#0EA5E9]"
            style={{ fontSize: Math.max(10, Math.floor(size * 0.42)) }}
            aria-hidden="true"
          >
            {initials}
          </div>
        )}
      </div>

      {captain && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 grid place-items-center rounded-full bg-[#FF5500] font-extrabold text-[#0A0A0F] border-2 border-[#13131A] ${badgeTextSize}`}
          style={{ width: badgeSize, height: badgeSize }}
          aria-hidden="true"
          title="Capitão"
        >
          C
        </span>
      )}
    </div>
  );
}
