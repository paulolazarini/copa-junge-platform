import { Suspense } from "react";
import { GruposPlayoffs } from "@/components/home/GruposPlayoffs";
import { HistoricalEntryBoundary } from "@/components/portal/HistoricalEntryBoundary";

export const metadata = { title: "Classificação & playoffs · Copa Junge" };

// Ex-aba ?tab=grupos-playoffs da Home: agora rota própria.
export default function ClassificacaoPage() {
  return (
    <HistoricalEntryBoundary>
      <div className="shell flex flex-col gap-6 py-6 lg:py-8">
        <Suspense fallback={null}><GruposPlayoffs /></Suspense>
      </div>
    </HistoricalEntryBoundary>
  );
}
