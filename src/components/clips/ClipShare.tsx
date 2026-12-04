"use client";

import { useEffect, useState } from "react";
import { clipEmbed, hasLocalVideo, type Clip } from "@/lib/clips/embed";
import { CLIP_SITE_ORIGIN, clipShareTitle, clipShareUrl, type SharedClip } from "@/lib/clips/share";

export function ClipPlayer({ clip }: { clip: SharedClip }) {
  const playable = clip as Clip;
  const title = clipShareTitle(clip);
  return (
    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
      {hasLocalVideo(playable) ? (
        <video
          controls
          autoPlay
          playsInline
          src={String(playable.localVideoUrl || playable.clipUrl || "")}
          className="size-full bg-black object-contain"
        />
      ) : clipEmbed(playable) ? (
        <iframe
          src={clipEmbed(playable)}
          title={title}
          allow="autoplay; fullscreen; clipboard-write"
          allowFullScreen
          className="size-full border-0"
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-[#9CA3AF]">
          <p className="font-semibold text-white">Vídeo em processamento</p>
          <p className="text-xs">Este clipe está sendo sincronizado e estará disponível em breve.</p>
        </div>
      )}
    </div>
  );
}

export function ClipShareBar({ id, compact = false }: { id?: string; compact?: boolean }) {
  const [href, setHref] = useState(id ? clipShareUrl(id) : "");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    if (!id) return;
    setHref(`${location.origin}/c/${encodeURIComponent(id)}`);
    setCanShare(typeof navigator.share === "function");
  }, [id]);

  if (!id) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    try {
      await navigator.share({ url: href, title: "Clipe · Copa Junge" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      await copy();
    }
  }

  if (compact) {
    return (
      <button type="button" onClick={() => void copy()} className="mt-2 inline-flex min-h-9 items-center text-[12px] font-semibold text-[#FF8A4C] hover:underline">
        {copied ? "Link copiado" : "Copiar link"}
      </button>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <label className="text-[12px] text-[#9CA3AF]" htmlFor={`clip-share-${id}`}>Link para assistir no site</label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={`clip-share-${id}`}
          readOnly
          value={href || `${CLIP_SITE_ORIGIN}/c/${encodeURIComponent(id)}`}
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-[#3D3D4D] bg-[#0A0A0F] px-3 text-[13px] text-white"
        />
        <button type="button" onClick={() => void copy()} className="inline-flex min-h-11 items-center rounded-[10px] bg-[#FF5500] px-4 text-[13px] font-semibold text-black">
          {copied ? "Copiado" : "Copiar link"}
        </button>
        {canShare ? (
          <button type="button" onClick={() => void share()} className="inline-flex min-h-11 items-center rounded-[10px] bg-[#1F1F2E] px-4 text-[13px] font-semibold text-white">
            Compartilhar
          </button>
        ) : null}
      </div>
    </div>
  );
}
