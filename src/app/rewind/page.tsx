import type { Metadata } from "next";
import { Cj7RewindApp } from "@/components/rewind/Cj7RewindApp";

export const metadata: Metadata = {
  title: "CJ REWIND · Retrospectiva Oficial Copa Junge 7",
  description:
    "Os números, recordes e atuações que marcaram a Fase de Grupos da Copa Junge 7, além da retrospectiva individual por atleta com dados da FACEIT.",
  openGraph: {
    title: "CJ REWIND · Copa Junge 7",
    description: "Retrospectiva oficial da Fase de Grupos da Copa Junge 7. Reviva os recordes e seus números individuais.",
    images: ["/assets/og-image.png"],
  },
};

export default function RewindPage() {
  return <Cj7RewindApp />;
}
