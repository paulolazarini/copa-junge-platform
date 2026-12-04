"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DraftSimulator } from "@/components/home/DraftSimulator";
import { CommunityTrends } from "./CommunityTrends";
import { draftViewHref } from "../../../modules/cj7-community-stats.mjs";

export function DraftExperience() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [hashToken, setHashToken] = useState("");
  const sharedToken = searchParams.get("s") || hashToken;
  const community = !sharedToken && searchParams.get("view") === "community";

  useEffect(() => {
    const readHashToken = () => {
      const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
      setHashToken(new URLSearchParams(hash).get("s") || "");
    };
    readHashToken();
    window.addEventListener("hashchange", readHashToken);
    window.addEventListener("popstate", readHashToken);
    return () => {
      window.removeEventListener("hashchange", readHashToken);
      window.removeEventListener("popstate", readHashToken);
    };
  }, []);

  useEffect(() => {
    const normalized = draftViewHref(window.location.href, community);
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (normalized !== current) router.replace(normalized, { scroll: false });
  }, [community, router]);

  const navigate = (nextCommunity: boolean) => {
    router.push(draftViewHref(window.location.href, nextCommunity), { scroll: false });
  };

  return (
    <div className="draft-experience shell flex flex-col gap-6 py-8">
      <header className="flex flex-col gap-1">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-faceit">Copa Junge 7</span>
        <h1 className="font-display text-[32px] leading-9 tracking-[0.5px] text-ink sm:text-[40px] sm:leading-[44px]">Drafter</h1>
        <p className="max-w-2xl text-[15px] leading-[22px] text-ink-secondary">Monte os seis elencos como você faria e compare com as tendências da comunidade.</p>
      </header>
      <div className="draft-view-switcher grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface p-1 sm:w-fit" role="group" aria-label="Áreas do simulador">
        <button type="button" aria-pressed={!community} className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${!community ? "bg-primary text-primary-foreground" : "text-ink-secondary hover:bg-medium hover:text-ink"}`} onClick={() => navigate(false)}>Simular draft</button>
        <button type="button" aria-pressed={community} className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${community ? "bg-primary text-primary-foreground" : "text-ink-secondary hover:bg-medium hover:text-ink"}`} onClick={() => navigate(true)}>Tendências da comunidade</button>
      </div>
      <div hidden={community} aria-hidden={community || undefined}>
        <DraftSimulator key={sharedToken || "local"} sharedToken={sharedToken} />
      </div>
      <div hidden={!community} aria-hidden={!community || undefined}>
        <CommunityTrends />
      </div>
    </div>
  );
}

