import type { Metadata } from "next";
import { notFound } from "next/navigation";
import history from "../../../../data/copa-junge-history.json";
import { ClipPlayer, ClipShareBar } from "@/components/clips/ClipShare";
import { CLIP_SITE_ORIGIN, clipShareTitle, clipShareUrl, findSharedClip, listSharedClipIds } from "@/lib/clips/share";

type Props = { params: Promise<{ id: string }> };

const catalog = history as { editions?: Record<string, { matches?: Record<string, unknown>[] }> };

function prettyMap(map: unknown) {
  const raw = String(map || "").replace(/^(de_|cs_)/i, "");
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
}

export function generateStaticParams() {
  return listSharedClipIds(catalog).map((id) => ({ id }));
}

export const dynamicParams = false;

function absoluteImage(thumb: unknown) {
  const value = String(thumb || "");
  if (!value) return `${CLIP_SITE_ORIGIN}/assets/og-image.png`;
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  return `${CLIP_SITE_ORIGIN}${value.startsWith("/") ? value : `/${value}`}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const clip = findSharedClip(catalog, decodeURIComponent(id));
  if (!clip) return { title: "Clipe não encontrado · Copa Junge" };
  const title = clipShareTitle(clip);
  const description = clip.isMapHighlight
    ? `${clip.nickname || "Copa Junge"} · Melhores momentos`
    : `${clip.nickname || "Jogador"}${clip.round ? ` · Round ${clip.round}` : ""}${prettyMap(clip.map) ? ` · ${prettyMap(clip.map)}` : ""}`;
  const url = clipShareUrl(String(clip.id));
  const image = absoluteImage(clip.thumbUrl);
  return {
    title: `${title} · Copa Junge`,
    description: String(description),
    alternates: { canonical: url },
    openGraph: {
      title,
      description: String(description),
      url,
      type: "video.other",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description: String(description), images: [image] },
  };
}

export default async function ClipPage({ params }: Props) {
  const { id } = await params;
  const clip = findSharedClip(catalog, decodeURIComponent(id));
  if (!clip || typeof clip.id !== "string") notFound();
  const title = clipShareTitle(clip);
  const mapName = prettyMap(clip.map);
  return (
    <div className="shell mx-auto flex w-full max-w-[960px] flex-col gap-4 px-4 py-6 sm:px-6">
      <a href="/partidas" className="inline-flex min-h-11 items-center gap-2 text-[14px] text-[#9CA3AF] hover:text-white">
        <span aria-hidden="true">←</span> Partidas e clipes
      </a>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-[32px] uppercase leading-none text-white">{title}</h1>
        <p className="text-[13px] text-[#9CA3AF]">
          {String(clip.nickname || "Copa Junge")}
          {mapName ? ` · ${mapName}` : ""}
          {clip.killCount ? ` · ${clip.killCount}K` : ""}
          {clip.round ? ` · Round ${clip.round}` : ""}
        </p>
      </header>
      <ClipPlayer clip={clip} />
      <ClipShareBar id={clip.id} />
    </div>
  );
}
