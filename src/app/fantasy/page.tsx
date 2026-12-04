import type { Metadata } from "next";
import Script from "next/script";
import { PastolaApp } from "@/components/pastola/PastolaApp";

export const metadata: Metadata = { title: "Pastola · Copa Junge", description: "Fantasy da Copa Junge 7: monte seu time com 90 pastucas." };

export default function FantasyPage() {
  return (
    <>
      <Script src="/modules/cj7-player-photos.js" strategy="beforeInteractive" />
      <PastolaApp />
    </>
  );
}
