"use client";

/**
 * Pick'em CJ7 em React (CJ-010 fase 2, parte 1: telas somente leitura).
 * - Abas iguais à produção: "Meus palpites" e "Ranking".
 * - Ranking: mesma regra/ordenação/colunas do legado (publicMarkup). Apuração parcial
 *   disponível rodada a rodada durante a fase de grupos.
 * - Escrita (salvar picks/desempates) continua no legado: aba "Meus palpites" monta modules/pickem.js.
 * Regras em src/lib/pickem/readonly.mjs, com paridade testada em tests/pickem-react-readonly-parity.test.mjs.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { PickemView } from "@/components/home/PickemView";
import { PickemEditor } from "./PickemEditor";
import { PersistentCoinDashboard } from "./PersistentCoinDashboard";
import { MissionsHub } from "./MissionsHub";
import "@/styles/redesign/pickem.css";
import resultsMod from "../../../modules/cj7-match-results.js";
import {
  isAllGroupLocked, maskPublicPicks, publicRankingRows,
} from "@/lib/pickem/readonly.mjs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const load = (src: string): Promise<Any> => import(/* webpackIgnore: true */ /* @vite-ignore */ src);
const PICKEM_CONFIG = { url: "https://ofutztjbepyurgcvhegn.supabase.co", publishableKey: "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0" };
const registry = resultsMod as Any;
const fmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const when = (v: string | null | undefined) => (v ? fmt.format(new Date(v)) : "—");
type View = "mine" | "ranking" | "missions";

const FEEDBACK_TONE: Record<string, string> = {
  correct: "text-[#10B981]", incorrect: "text-[#EF4444]", pending: "text-[#9CA3AF]", unpicked: "text-[#9CA3AF]", unavailable: "text-[#6B7280]",
};


export function PickemReact({ initialView = "mine" }: { initialView?: View }) {
  const [view, setView] = useState<View>(initialView);
  const [now, setNow] = useState<number>(() => Date.now());
  const [fantasyRounds, setFantasyRounds] = useState<Any[] | null>(null);
  const [settings, setSettings] = useState<Any>(null);
  const [entries, setEntries] = useState<Any[] | null>(null);
  const [myEntry, setMyEntry] = useState<Any>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [{ createPickemClient }, fantasy] = await Promise.all([
        load("/services/pickem.js"),
        load("/services/fantasy-public.js").then((m) => m.loadFantasyPublicStats()).catch(() => null),
      ]);
      if (Array.isArray(fantasy?.rounds)) setFantasyRounds(fantasy.rounds);
      const client = createPickemClient(PICKEM_CONFIG);
      let sessionUser: Any = null;
      try {
        sessionUser = JSON.parse(localStorage.getItem("cj7_supabase_auth_session") || "null")?.user;
      } catch {}

      const [s, pub, mine] = await Promise.all([
        client.loadSettings().catch(() => null),
        client.loadPublic().catch((e: Error) => { setError(e.message || "Não foi possível carregar a tabela pública."); return []; }),
        sessionUser?.id ? client.loadMine().catch(() => null) : Promise.resolve(null),
      ]);
      setSettings(s);
      setEntries(pub || []);
      setMyEntry(mine);
    } catch {
      setError("Pick’em indisponível no momento. Tente novamente.");
      setEntries([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial assíncrona (mesmo padrão do HomeHub)
    void refresh();
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    const onAuth = () => void refresh();
    window.addEventListener("cj7:account-updated", onAuth);
    window.addEventListener("cj7:session-ended", onAuth);
    window.addEventListener("cj7:pickem-saved", onAuth);
    return () => {
      clearInterval(tick);
      window.removeEventListener("cj7:account-updated", onAuth);
      window.removeEventListener("cj7:session-ended", onAuth);
      window.removeEventListener("cj7:pickem-saved", onAuth);
    };
  }, [refresh]);

  const groupLocked = isAllGroupLocked(fantasyRounds, now);
  const masked = useMemo(() => (entries || []).map((e) => ({ ...e, picks: maskPublicPicks(e.picks, { settings, fantasyRounds, now }) })), [entries, settings, fantasyRounds, now]);
  const [me, setMe] = useState("");
  useEffect(() => {
    try { const u = JSON.parse(localStorage.getItem("cj7_supabase_auth_session") || "null")?.user; // eslint-disable-next-line react-hooks/set-state-in-effect
      setMe(String(u?.user_metadata?.username || u?.email?.split("@")[0] || "").trim().toLowerCase()); } catch { /* sem sessão */ }
  }, [entries]);
  const ranking = useMemo(() => publicRankingRows(masked, { registry, settings, fantasyRounds, now }), [masked, settings, fantasyRounds, now]);

  const isMe = (u: string) => Boolean(me) && String(u).toLowerCase() === me;
  // Mini-ranking da lateral (desktop): top 5 + você, quando o ranking tem palpites publicados.
  const mine5 = ranking.slice(0, 5);
  const meRow = ranking.find((r: Any) => isMe(r.username));

  const challengesProgress = useMemo(() => {
    const hasSession = Boolean(me);
    const hasGroupPicks = Boolean(
      (myEntry?.picks?.group && Object.keys(myEntry.picks.group).length > 0) ||
      meRow?.details?.rounds?.some((r: Any) =>
        r.rows?.some((x: Any) => Boolean(x.pick))
      )
    );
    const groupHits =
      meRow?.details?.rounds?.reduce(
        (acc: number, r: Any) =>
          acc +
          (r.rows?.filter((x: Any) => x.feedback?.state === "correct").length ||
            0),
        0
      ) ?? (meRow?.correctCount || 0);
    const hasPlayoffPicks = Boolean(
      (myEntry?.picks?.playoffs &&
        (myEntry.picks.playoffs.semifinal1 || myEntry.picks.playoffs["semi-1"] || myEntry.picks.playoffs.semi1) &&
        (myEntry.picks.playoffs.semifinal2 || myEntry.picks.playoffs["semi-2"] || myEntry.picks.playoffs.semi2) &&
        myEntry.picks.playoffs.champion) ||
      (meRow?.details?.playoffs?.semis?.length &&
        meRow?.details?.playoffs?.final?.champion)
    );
    const semisHits =
      meRow?.details?.playoffs?.semis?.filter(
        (s: Any) => s.feedback?.state === "correct"
      ).length || 0;
    const championHit = Boolean(
      meRow?.details?.playoffs?.final?.feedback?.state === "correct"
    );

    return {
      d1PassActivated: hasSession,
      d2GroupPicksSubmitted: hasGroupPicks,
      d3GroupPicksCorrectCount: groupHits,
      d4PlayoffPicksSubmitted: hasPlayoffPicks,
      d5SemifinalsCorrectCount: semisHits,
      d6ChampionCorrect: championHit,
    };
  }, [me, meRow, myEntry]);

  const miniRanking = ranking.length ? (
    <section aria-labelledby="pk-mini" className="hidden rounded-xl bg-[#13131A] p-4 lg:block" data-pickem-mini-ranking>
      <h3 id="pk-mini" className="font-display text-[22px] text-white">Ranking</h3>
      <ol className="mt-2 flex flex-col gap-1">
        {[...mine5, ...(meRow && !mine5.includes(meRow) ? [meRow] : [])].map((r: Any) => (
          <li key={r.username} className={`flex min-h-10 items-center gap-2 rounded-lg bg-[#1F1F2E] px-3 text-[13px] text-white ${isMe(r.username) ? "shadow-[inset_3px_0_0_#FF5500]" : ""}`}>
            <b className="w-8 tabular-nums">#{r.position}</b><span className="min-w-0 flex-1 truncate">@{r.username}{isMe(r.username) && <small className="ml-1 text-[#FF5500]">Você</small>}</span><span className="tabular-nums">{r.correctCount}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="mt-2 min-h-11 text-[13px] font-semibold text-[#FF5500] underline" onClick={() => setView("ranking")}>Ver ranking completo</button>
    </section>
  ) : null;

  const tabs: { id: View; label: string }[] = [
    { id: "mine", label: "Meus palpites" }, { id: "ranking", label: "Ranking" },
    { id: "missions", label: "Missões da Moeda" },
  ];

  return (
    <div className="flex flex-col gap-6" data-pickem-react>
      <header className="flex flex-col gap-2">
        <span className="text-[12px] uppercase tracking-wide text-[#9CA3AF]">Copa Junge · edição 07</span>
        <h1 className="font-display text-[32px] leading-9 tracking-[0.5px] text-white sm:text-[40px] sm:leading-[44px]">PICK’EM CJ7</h1>
        <p className="text-[15px] text-[#9CA3AF]">Faça seus palpites em duas etapas independentes.</p>
      </header>

      <PersistentCoinDashboard
        ranking={ranking}
        currentUsername={me}
        challenges={challengesProgress}
      />

      <nav role="tablist" aria-label="Visualização do Pick’em" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-[#2D2D3D] bg-[#0A0A0F] p-1">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={view === t.id} onClick={() => setView(t.id)}
            className={`min-h-11 whitespace-nowrap rounded-[9px] px-[18px] text-[14px] font-semibold ${view === t.id ? "bg-[#1F1F2E] text-white shadow-[inset_0_0_0_1px_#FF5500]" : "text-[#9CA3AF]"}`}>{t.label}</button>
        ))}
      </nav>

      {error && view !== "mine" && <p role="status" className="rounded-xl border border-[rgba(239,68,68,.45)] bg-[rgba(239,68,68,.08)] px-4 py-3 text-[14px] text-white">{error}</p>}

      {view === "mine" && (process.env.NEXT_PUBLIC_PICKEM_EDIT_LEGACY === "1" ? <PickemView /> : <PickemEditor sidebar={miniRanking} />)}

      {view === "ranking" && (
        <section aria-labelledby="pk-rank" className="flex flex-col gap-3" data-pickem-ranking>
          <header className="flex flex-col items-start justify-between gap-3 sm:flex-row">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#9CA3AF]">CJ7 · picks públicos</span>
              <h2 id="pk-rank" className="font-display text-[27px] text-white sm:text-[32px]">Ranking</h2>
              <p className="text-[13px] text-[#9CA3AF]">1 acerto por confronto correto · até 3 por rodada e 15 na fase de grupos.</p>
              <p className="text-[13px] text-[#9CA3AF]">Confrontos homologados apenas · acertos não são pontos. Posições de 1º a 6º não entram nesta coluna; sua pontuação permanece inalterada.</p>
              <p className="text-[13px] text-[#9CA3AF]">Os picks dos playoffs ficam ocultos enquanto essa etapa estiver aberta.</p>
            </div>
            {groupLocked ? (
              <span className="rounded-full border border-[#2D2D3D] px-3 py-1 text-[11px] font-bold text-white">PALPITES DE GRUPOS ENCERRADOS</span>
            ) : (
              <span className="rounded-full border border-[#2D2D3D] px-3 py-1 text-[11px] font-bold text-[#FF5500]">FASE DE GRUPOS EM ANDAMENTO</span>
            )}
          </header>
          {entries == null ? <p role="status" className="text-[14px] text-[#9CA3AF]">Carregando os Pick’ems publicados…</p>
            : !ranking.length ? <div className="rounded-xl bg-[#1F1F2E] p-4 text-white"><strong>Nenhum Pick’em publicado ainda.</strong><p className="text-[14px] text-[#9CA3AF]">As previsões aparecem aqui após o bloqueio do prazo.</p></div>
            : (
              <>
              <ol className="flex flex-col gap-2 md:hidden" data-pickem-ranking-cards>
                {ranking.map((row: Any) => (
                  <li key={row.username} className={`rounded-xl bg-[#1F1F2E] px-3 ${isMe(row.username) ? "shadow-[inset_3px_0_0_#FF5500]" : ""}`}>
                    <details><summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 text-white">
                      <b className="shrink-0 tabular-nums">#{row.position}</b><span className="min-w-0 flex-1 truncate">@{row.username}{isMe(row.username) && <small className="ml-1 text-[#FF5500]">Você</small>}</span><span className="shrink-0 whitespace-nowrap text-[13px] text-[#9CA3AF]"><b className="text-white">{row.correctCount}</b> acertos</span></summary>
                      <div className="pb-3 text-[13px] text-white"><p><span className="text-[#9CA3AF]">Classificados previstos: </span>{row.qualified}</p><p><span className="text-[#9CA3AF]">Campeão previsto: </span>{row.champion}</p><p className="text-[12px] text-[#9CA3AF]">Salvo {when(row.updatedAt)}</p></div>
                    </details>
                  </li>
                ))}
              </ol>
              <div className="hidden overflow-x-auto rounded-xl border border-[#2D2D3D] md:block">
                <table className="w-full min-w-[720px] text-left text-[13px] text-white">
                  <thead className="bg-[#13131A] text-[11px] uppercase text-[#9CA3AF]"><tr><th className="p-3">Participante</th><th className="p-3">Acertos</th><th className="p-3">Classificados previstos</th><th className="p-3">Campeão previsto</th><th className="p-3">Previsão completa</th></tr></thead>
                  <tbody>
                    {ranking.map((row: Any) => (
                      <tr key={row.username} className={`h-12 border-t border-[#2D2D3D] align-top ${isMe(row.username) ? "shadow-[inset_3px_0_0_#FF5500]" : ""}`}>
                        <td className="p-3"><strong className="block">#{row.position} @{row.username}{isMe(row.username) && <small className="ml-1 text-[#FF5500]">Você</small>}</strong><small className="text-[#9CA3AF]">Salvo {when(row.updatedAt)}</small></td>
                        <td className="p-3 font-display text-[20px] tabular-nums">{row.correctCount}</td>
                        <td className="p-3">{row.qualified}</td>
                        <td className="p-3">{row.champion}</td>
                        <td className="p-3"><details><summary className="cursor-pointer">Ver todos os picks</summary>
                          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {row.details.rounds.map((d: Any) => (
                              <section key={d.round}><h4 className="text-[12px] font-semibold text-[#9CA3AF]">Rodada {d.round}</h4>
                                <ul className="mt-1 flex flex-col gap-1">{d.rows.map((x: Any) => (
                                  <li key={x.id}><span className="text-[#9CA3AF]">{x.home} × {x.away}: </span><strong>{x.pick}</strong> <small className={FEEDBACK_TONE[x.feedback?.state] || "text-[#9CA3AF]"}>{x.feedback?.label}</small></li>
                                ))}</ul></section>
                            ))}
                            <section><h4 className="text-[12px] font-semibold text-[#9CA3AF]">Playoffs</h4>
                              {row.details.playoffs ? <>{row.details.playoffs.semis.map((x: Any) => <p key={x.id}>{x.home} × {x.away} <strong>→ {x.pick}</strong></p>)}
                                <p>Final: {row.details.playoffs.final.home} × {row.details.playoffs.final.away} <strong>· Campeão: {row.details.playoffs.final.champion}</strong></p></>
                                : <p className="text-[#9CA3AF]">Etapa aguardando os classificados oficiais.</p>}</section>
                          </div></details></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
        </section>
      )}
      {view === "missions" && (
        <MissionsHub
          ranking={ranking}
          currentUsername={me}
          challenges={challengesProgress}
        />
      )}
    </div>
  );
}
