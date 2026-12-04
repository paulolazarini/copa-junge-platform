import type { Metadata } from "next";
import Script from "next/script";
import { StatsApp } from "@/components/stats/StatsApp";
import { createStatsFirstPaintSeed } from "@/lib/stats/first-paint.mjs";
import stats from "../../../data/cj7-stats.json";
import demo from "../../../data/cj7-demo-stats.json";
import engine from "../../../data/cj7-demo-engine-flashes.json";

export const metadata: Metadata = { title: "Stats CJ7 · Copa Junge", description: "Estatísticas dos 30 jogadores oficiais da Copa Junge 7." };

const firstPaintSeed = createStatsFirstPaintSeed({ stats, demo, engine });

export default function StatsPage() {
  return (<><Script src="/modules/cj7-player-photos.js" strategy="afterInteractive" /><StatsApp firstPaintSeed={firstPaintSeed} /></>);
}
