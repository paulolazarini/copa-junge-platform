import { Simulator, type OfficialMap } from "@/components/simulador/Simulator";
import { currentOfficialMap } from "@/lib/simulador/official.mjs";

export const metadata = { title: "Simulador · Copa Junge" };

export default function SimuladorPage() {
  return (
    <div className="shell flex flex-col gap-6 py-6 lg:py-8">
      <Simulator official={currentOfficialMap() as OfficialMap} />
    </div>
  );
}
