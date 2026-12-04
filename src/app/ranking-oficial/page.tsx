import type { Metadata } from "next";
import { PowerRanking } from "@/components/ranking/PowerRanking";

export const metadata: Metadata = { title: "Power Ranking Oficial · Copa Junge", description: "Tabela de força e consistência dos atletas da Copa Junge 7." };

export default function RankingOficialPage() {
  return <PowerRanking />;
}
