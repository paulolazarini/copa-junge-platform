"use client";

import { useEffect, useState } from "react";
import { TeamsOverview } from "@/components/home/TeamsOverview";
import { TeamDossier } from "@/components/times/TeamDossier";

/**
 * /times (sem time) é a lista "Times CJ7"; /times/<id> e /confronto/... renderizam o dossiê React (CJ-010).
 */
export function TimesRoute() {
  const [mode, setMode] = useState<"pending" | "list" | "team">("pending");
  useEffect(() => {
    const parts = window.location.pathname.split("/").filter(Boolean);
    const bare = parts.length === 1 && parts[0] === "times" && !new URLSearchParams(window.location.search).has("match");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(bare ? "list" : "team");
  }, []);
  if (mode === "pending") return null;
  if (mode === "list") return <div className="shell flex flex-col gap-6 py-6 lg:py-8"><TeamsOverview /></div>;
  return <TeamDossier />;
}
