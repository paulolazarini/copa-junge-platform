import type { Metadata } from "next";
import { Cj7RewindApp } from "@/components/rewind/Cj7RewindApp";

export const metadata: Metadata = {
  title: "CJ REWIND · Retrospectiva Copa Junge 7",
  description: "Retrospectiva oficial da Copa Junge 7 com dados reais da Fase de Grupos.",
};

export default function WrappedPage() {
  return <Cj7RewindApp />;
}
