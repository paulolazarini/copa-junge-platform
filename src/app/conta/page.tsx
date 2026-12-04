import type { Metadata } from "next";
import { AccountApp } from "@/components/conta/AccountApp";

export const metadata: Metadata = { title: "Minha conta · Copa Junge", robots: { index: false } };

export default function ContaPage() {
  return <AccountApp />;
}
