import { Suspense } from "react";
import { DraftExperience } from "@/components/draft/DraftExperience";

export const metadata = { title: "Drafter · Copa Junge" };

export default function DraftPage() {
  return (
    <Suspense fallback={<div className="shell py-8 text-sm text-ink-secondary" role="status">Carregando simulador…</div>}>
      <DraftExperience />
    </Suspense>
  );
}
