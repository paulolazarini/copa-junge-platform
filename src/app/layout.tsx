import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { PortalHeader } from "@/components/portal/PortalHeader";
import { AuthModalBridge } from "@/components/portal/AuthModalBridge";
import { BottomNav } from "@/components/nav/BottomNav";
import { SiteFooter } from "@/components/site/SiteFooter";
import { TabLinkFixer } from "@/components/nav/TabLinkFixer";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  historicalEntryBaseCss,
  historicalEntryGuardCss,
  historicalEntryHeadScript,
  historicalEntryLinkStyles,
  historicalEntryNoScriptCss,
} from "@/components/portal/HistoricalEntryBoundary";
import { bebas, inter } from "@/lib/fonts";
import "@/styles/portal-header.css";
import "@/styles/site-footer.css";
import "@/styles/historico.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Copa Junge · Portal competitivo",
  description:
    "Simule o draft da Copa Junge 7, compartilhe seus times e acompanhe as formações escolhidas pela comunidade.",
  openGraph: {
    title: "CJ7 — Como você montaria os times?",
    description: "Abra esta simulação da Copa Junge 7 e confira os seis elencos.",
    images: ["/assets/og-image.png"],
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#0A0A0F",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="pt-BR"
      className={`${bebas.variable} ${inter.variable} dark h-full antialiased`}
    >
      <head>
        <style id="historical-entry-base">{historicalEntryBaseCss}</style>
        <style id="historical-entry-guard">{historicalEntryGuardCss}</style>
        {historicalEntryLinkStyles.map(style => <style id={style.id} key={style.id}>{style.css}</style>)}
        <script dangerouslySetInnerHTML={{ __html: historicalEntryHeadScript }} />
        <noscript><style>{historicalEntryNoScriptCss}</style></noscript>
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <TooltipProvider delayDuration={200}>
          <PortalHeader />
          <main className="flex-1 w-full pb-12 sm:pb-16 lg:pb-20">{children}</main>
          <Suspense fallback={null}>
            <SiteFooter />
          </Suspense>
          <Toaster position="bottom-right" />
          <AuthModalBridge />
          <Suspense fallback={null}>
            <BottomNav />
            <TabLinkFixer />
          </Suspense>
        </TooltipProvider>
      </body>
    </html>
  );
}
