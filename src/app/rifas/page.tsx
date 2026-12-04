import type { Metadata } from "next";
import { RafflesApp } from "@/components/rifas/RafflesApp";

export const metadata: Metadata = { title: "Rifas · Copa Junge", description: "Rifas da comunidade Copa Junge com PIX direto e sorteio auditável." };

export default function RifasPage() {
  return <RafflesApp />;
}
