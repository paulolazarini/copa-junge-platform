import { Suspense } from "react";
import { ApostucaApp } from "@/components/apostuca/ApostucaApp";

export const metadata = { title: "Apostuca · Copa Junge" };

// CJ-010: React (sem LegacyMount). Mesmas RPCs apostuca_* via services/apostuca.js; escrita não testada em E2E (ver cutover-checklist).
export default function Page() {
  return (
    <div className="shell flex flex-col gap-6 py-6 lg:py-8">
      <Suspense fallback={null}><ApostucaApp /></Suspense>
    </div>
  );
}
