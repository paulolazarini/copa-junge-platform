import { Suspense } from "react";
import { MatchesView } from "@/components/home/MatchesView";
import { HistoricalEntryBoundary } from "@/components/portal/HistoricalEntryBoundary";

export const metadata = { title: "Partidas & clipes · Copa Junge" };

// Ex-aba ?tab=matches da Home: agora rota própria.
export default function PartidasPage() {
  return (
    <HistoricalEntryBoundary>
      <div className="shell flex flex-col gap-6 py-6 lg:py-8">
        <Suspense fallback={null}><MatchesView /></Suspense>
      </div>
    </HistoricalEntryBoundary>
  );
}
