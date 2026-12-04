"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Participant, Award } from "@/lib/cj-data";
import { HomeDashboard } from "./HomeDashboard";
import { legacyDraftShareRoute, tabRoute } from "@/lib/tab-routes";

interface HomeClientProps {
  participants: Participant[];
  podiumPlayers: Participant[];
  awards: Award[];
}

/**
 * A Home é o hub (sem faixa de abas). Links antigos ?tab=X redirecionam para
 * a rota equivalente (/pickem, /partidas, /classificacao, /times, /draft) ou
 * para a âncora da Home (#ranking, #destaques, #stats-globais).
 */
export function HomeClient({ participants }: HomeClientProps) {
  const router = useRouter();

  useEffect(() => {
    const redirectLegacyTab = () => {
      const searchParams = new URLSearchParams(window.location.search);
      const sharedTarget = legacyDraftShareRoute(searchParams, window.location.hash);
      if (sharedTarget) {
        router.replace(sharedTarget, { scroll: false });
        return;
      }
      const tab = searchParams.get("tab");
      if (!tab) return;
      const target = tabRoute(tab, searchParams, window.location.hash);
      const [path, hash] = target.split("#");
      if (path.split("?")[0] === "/") {
        router.replace(path + (hash ? `#${hash}` : ""), { scroll: false });
        if (hash) for (const ms of [50, 700, 1600]) setTimeout(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }), ms);
      } else router.replace(target);
    };
    redirectLegacyTab();
    window.addEventListener("popstate", redirectLegacyTab);
    window.addEventListener("hashchange", redirectLegacyTab);
    return () => {
      window.removeEventListener("popstate", redirectLegacyTab);
      window.removeEventListener("hashchange", redirectLegacyTab);
    };
  }, [router]);

  return <HomeDashboard participants={participants} />;
}
