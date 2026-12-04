import { Suspense } from "react";
import { PickemView } from "@/components/home/PickemView";
import { PickemReact } from "@/components/pickem/PickemReact";

export const metadata = { title: "Pick'em CJ7 · Copa Junge" };

// Ex-aba ?tab=pickem da Home: agora rota própria.
// CJ-010: telas de leitura em React (paridade testada); escrita segue no legado (aba "Meus palpites").
// NEXT_PUBLIC_PICKEM_REACT=0 volta para o LegacyMount puro.
const REACT_PICKEM = process.env.NEXT_PUBLIC_PICKEM_REACT !== "0";

export default function PickemPage() {
  return (
    <div className="shell flex flex-col gap-6 py-6 lg:py-8">
      <p className="text-sm text-[#9CA3AF]">
        O Pick&apos;em oficial segue separado. Para projetar a tabela rodada a rodada, abra o{" "}
        <a
          href="/simulador?season=COPA_JUNGE_7"
          className="font-semibold text-[#FF5500] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5500]"
        >
          Simulador
        </a>
        .
      </p>
      <Suspense fallback={null}>{REACT_PICKEM ? <PickemReact /> : <PickemView />}</Suspense>
    </div>
  );
}
