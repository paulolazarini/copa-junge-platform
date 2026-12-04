"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Printer, Redo2, RotateCcw, Share2, Undo2 } from "lucide-react";
import { CJ7_TEAMS } from "@/components/portal/portal-data";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { PotBadge } from "@/components/ui/PotBadge";
import { getPlayerPhoto } from "@/lib/cj-data";
import { loadSimulation, saveSimulation, type DraftSimulation } from "@/lib/draft-simulation-client";
import { CJ7_CAPTAINS, CJ7_PLAYERS } from "../../../modules/cj7-community-stats.mjs";
import {
  applyDraftPick, createDraftState, decodeLegacySimulation, deriveDraft, materializeSimulation,
  moveManualCaptain, resetDraft, restoreDraft, setDraftMode, simulationIdFromToken,
  simulationIdToToken, simulationTeams, startDraft, undoDraft,
} from "../../../modules/cj7-draft.mjs";

type DraftState = {
  mode: "pr" | "manual";
  manualOrder: number[];
  initialOrder: number[];
  picks: Array<{ team: number; player: number }>;
  status: "setup" | "drafting" | "complete";
};
type DerivedDraft = {
  status: DraftState["status"];
  round: number;
  turnIndex: number;
  currentTeam: number | null;
  order: number[];
  roundOrders: number[][];
  availablePlayers: number[];
  teams: Array<{ id: number; captain: { name: string; pr: number }; players: number[]; score: number }>;
};
type SaveStatus = "idle" | "saving" | "saved" | "error";
type LocalResult = { simulation: DraftSimulation; saveStatus: SaveStatus };
type SharedResult = { status: "idle" | "loading" | "ready" | "error"; simulation?: DraftSimulation; message?: string };

const freshState = () => createDraftState() as DraftState;
const derive = (state: DraftState) => deriveDraft(state) as DerivedDraft;
const captainTeam = (captainId: number) => {
  const captain = CJ7_CAPTAINS[captainId];
  return CJ7_TEAMS.find(team => team.captain.toLowerCase() === captain.name.toLowerCase());
};
const pr = (score: number) => (score / 1000).toFixed(3);
const roundPool = (round: number) => round === 1 ? "Pote 1" : round === 2 ? "Pote 5" : "Potão (Potes 2, 3 e 4)";

function ResultGrid({ simulation }: { simulation: DraftSimulation }) {
  const teams = simulationTeams(simulation) as Array<{
    id: number;
    captain: { name: string; pr: number };
    picks: Array<{ player: number; round: number; data: { name: string; pr: number; pote: number } }>;
    score: number;
  }>;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3" data-testid="draft-result-grid">
      {teams.map(team => {
        const meta = captainTeam(team.id);
        return (
          <article key={team.id} className="min-w-0 rounded-xl border border-border bg-card p-4" data-draft-result-team={team.id}>
            <div className="flex items-center gap-3 border-b border-border/50 pb-3">
              {meta && <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-medium/50"><Image src={meta.logo} alt="" fill loading="eager" className="object-contain p-1" sizes="40px" /></div>}
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-lg text-ink">Time {team.captain.name}</h3>
                <p className="text-xs text-ink-muted">PR total <strong className="text-faceit tabular-nums">{pr(team.score)}</strong></p>
              </div>
            </div>
            <ol className="mt-3 space-y-2" aria-label={`Elenco de ${team.captain.name}`}>
              <li className="flex min-h-11 items-center justify-between rounded-lg bg-medium/50 px-3 py-1.5 text-xs">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar nickname={team.captain.name} size={32} captain loading="eager" />
                  <span className="truncate font-semibold text-ink">{team.captain.name}</span>
                  <PotBadge captain />
                </div>
                <span className="tabular-nums text-ink-secondary">{team.captain.pr.toFixed(3)}</span>
              </li>
              {team.picks.map(pick => (
                <li key={pick.player} className="flex min-h-10 items-center justify-between rounded-lg bg-medium/30 px-3 py-1 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlayerAvatar nickname={pick.data.name} size={24} loading="eager" />
                    <span className="text-[11px] font-bold text-faceit">R{pick.round}</span>
                    <span className="min-w-0 truncate font-semibold text-ink">{pick.data.name}</span>
                    <PotBadge pote={pick.data.pote} />
                  </div>
                  <span className="ml-2 shrink-0 tabular-nums text-ink-secondary">{pick.data.pr.toFixed(3)}</span>
                </li>
              ))}
            </ol>
          </article>
        );
      })}
    </div>
  );
}

export function DraftSimulator({ sharedToken = "" }: { sharedToken?: string }) {
  const [state, setState] = useState<DraftState>(freshState);
  const [announcement, setAnnouncement] = useState("Escolha a modalidade e inicie o draft.");
  const [result, setResult] = useState<LocalResult | null>(null);
  const [shared, setShared] = useState<SharedResult>(sharedToken ? { status: "loading" } : { status: "idle" });
  const postedById = useRef<Record<string, "saving" | "saved">>({});
  const pendingFocus = useRef<"player" | "turn" | "setup" | null>(null);
  const derived = useMemo(() => derive(state), [state]);
  const sharedView = Boolean(sharedToken);

  useEffect(() => {
    if (!sharedToken) return;
    let active = true;
    const controller = new AbortController();
    void (async () => {
      let simulation: DraftSimulation;
      if (sharedToken.length === 22) {
        let id: string;
        try { id = simulationIdFromToken(sharedToken); }
        catch {
          try { simulation = decodeLegacySimulation(sharedToken) as DraftSimulation; }
          catch { throw new Error("invalid"); }
          if (active) setShared({ status: "ready", simulation });
          return;
        }
        try { simulation = await loadSimulation(id, controller.signal); }
        catch { throw new Error("unavailable"); }
      } else {
        try { simulation = decodeLegacySimulation(sharedToken) as DraftSimulation; }
        catch { throw new Error("invalid"); }
      }
      if (active) setShared({ status: "ready", simulation });
    })().catch(error => {
      if (!active) return;
      setShared({ status: "error", message: error instanceof Error && error.message === "invalid"
        ? "Link de simulação inválido. Confira o endereço e tente novamente."
        : "Não foi possível carregar esta simulação. Tente novamente mais tarde." });
    });
    return () => { active = false; controller.abort(); };
  }, [sharedToken]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    requestAnimationFrame(() => {
      const selector = target === "player" ? "[data-draft-player]" : target === "turn" ? "[data-draft-turn-summary]" : "[data-draft-start]";
      document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  }, [state]);

  const persist = useCallback(async (simulation: DraftSimulation) => {
    if (postedById.current[simulation.id]) return;
    postedById.current[simulation.id] = "saving";
    try {
      await saveSimulation(simulation);
      postedById.current[simulation.id] = "saved";
      setResult(current => current?.simulation.id === simulation.id ? { ...current, saveStatus: "saved" } : current);
    } catch {
      delete postedById.current[simulation.id];
      setResult(current => current?.simulation.id === simulation.id ? { ...current, saveStatus: "error" } : current);
    }
  }, []);
  if (sharedView) {
    if (shared.status === "loading") return <section className="rounded-xl border border-border bg-card p-6" role="status">Carregando simulação compartilhada...</section>;
    if (shared.status === "error") return <section className="rounded-xl border border-danger/50 bg-card p-6" role="alert"><h2 className="font-display text-2xl text-ink">Simulação indisponível</h2><p className="mt-2 text-sm text-ink-secondary">{shared.message}</p></section>;
    if (shared.status === "ready" && shared.simulation) return (
      <section className="flex flex-col gap-5" aria-labelledby="shared-result-title">
        <div className="rounded-xl border border-border bg-card p-5">
          <Badge variant="outline" className="border-hud/40 text-hud">Somente leitura</Badge>
          <h2 id="shared-result-title" className="mt-2 font-display text-3xl text-ink">Simulação compartilhada</h2>
          <p className="text-sm text-ink-secondary">Abrir ou recarregar este resultado não salva uma nova simulação.</p>
        </div>
        <ResultGrid simulation={shared.simulation} />
        <Button type="button" variant="outline" className="draft-print-hidden min-h-11 w-fit gap-2" onClick={() => window.print()}><Printer className="size-4" aria-hidden="true" />Salvar PDF</Button>
      </section>
    );
    return null;
  }

  const start = () => {
    const next = startDraft(state) as DraftState;
    setState(next); setResult(null); pendingFocus.current = "player";
    const draft = derive(next);
    setAnnouncement(`${CJ7_CAPTAINS[draft.currentTeam!].name} inicia a rodada 1. ${roundPool(1)}.`);
  };
  const pick = (player: number) => {
    if (derived.currentTeam === null) return;
    const next = applyDraftPick(state, derived.currentTeam, player) as DraftState;
    setState(next);
    if (next.status === "complete") {
      const simulation = materializeSimulation(next, crypto.randomUUID()) as DraftSimulation;
      setResult({ simulation, saveStatus: "saving" });
      void persist(simulation);
      setAnnouncement("Draft concluído. Resultado pronto para salvar e imprimir."); pendingFocus.current = "turn";
    } else {
      const nextDraft = derive(next);
      setAnnouncement(`${CJ7_PLAYERS[player].name} escolhido. Agora é a vez de ${CJ7_CAPTAINS[nextDraft.currentTeam!].name}, rodada ${nextDraft.round}.`);
      pendingFocus.current = "player";
    }
  };
  const undo = () => {
    if (!state.picks.length) return;
    const next = undoDraft(state) as DraftState;
    setState(next); setResult(null); pendingFocus.current = "turn";
    setAnnouncement(`Última escolha desfeita. ${next.picks.length} escolhas mantidas.`);
  };
  const restore = (count: number) => {
    const next = restoreDraft(state, count) as DraftState;
    setState(next); setResult(null); pendingFocus.current = "turn";
    setAnnouncement(`Draft restaurado após ${count} ${count === 1 ? "escolha" : "escolhas"}.`);
  };
  const restart = () => {
    if (state.status !== "complete" && !window.confirm("Reiniciar o draft e apagar as escolhas atuais?")) return;
    setState(resetDraft() as DraftState); setResult(null); pendingFocus.current = "setup";
    setAnnouncement("Draft reiniciado. Escolha a modalidade para começar.");
  };

  const shareUrl = result?.saveStatus === "saved" && typeof window !== "undefined" ? `${window.location.origin}/draft?s=${simulationIdToToken(result.simulation.id)}&season=COPA_JUNGE_7` : "";
  const copyLink = async () => { if (shareUrl) { await navigator.clipboard.writeText(shareUrl); setAnnouncement("Link da simulação copiado."); } };
  const shareResult = async () => {
    if (!shareUrl) return;
    if (!navigator.share) return copyLink();
    try { await navigator.share({ title: "Meu draft da Copa Junge 7", text: "Montei os seis times da CJ7.", url: shareUrl }); }
    catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) await copyLink(); }
  };

  if (state.status === "complete" && result) return (
    <section className="flex flex-col gap-5" aria-labelledby="draft-result-title" tabIndex={-1} data-draft-turn-summary>
      <div className="rounded-xl border border-border bg-card p-5"><p className="text-xs font-bold uppercase tracking-wider text-faceit">Seu draft está completo</p><h2 id="draft-result-title" className="mt-1 font-display text-3xl text-ink">Resultado da simulação</h2><p className="text-sm text-ink-secondary">{result.simulation.mode === "pr" ? "Ordem inicial por sorteio ponderado de PR." : "Ordem inicial definida manualmente."}</p></div>
      <ResultGrid simulation={result.simulation} />
      <div className="draft-print-hidden flex flex-wrap gap-2">
        <Button type="button" className="min-h-11 gap-2" disabled={!shareUrl} onClick={shareResult}><Share2 className="size-4" aria-hidden="true" />Compartilhar simulação</Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={!shareUrl} onClick={copyLink}>Copiar link</Button>
        <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={() => window.print()}><Printer className="size-4" aria-hidden="true" />Salvar PDF</Button>
        <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={undo}><Undo2 className="size-4" aria-hidden="true" />Desfazer última escolha</Button>
        <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={restart}><Redo2 className="size-4" aria-hidden="true" />Fazer outro draft</Button>
      </div>
      <div className="draft-print-hidden rounded-lg border border-border bg-surface p-3 text-sm" role="status" aria-live="polite">
        {result.saveStatus === "saving" && "Salvando a simulação para preparar o link..."}
        {result.saveStatus === "saved" && <span className="text-success"><Check className="mr-1 inline size-4" aria-hidden="true" />Simulação salva. O link está pronto.</span>}
        {result.saveStatus === "error" && <span className="text-ink-secondary">Não foi possível salvar agora. Seu resultado e o PDF continuam disponíveis. <button type="button" className="min-h-11 font-semibold text-hud underline" onClick={() => { setResult({ ...result, saveStatus: "saving" }); void persist(result.simulation); }}>Tentar salvar novamente</button></span>}
      </div>
    </section>
  );

  const activeTeam = derived.currentTeam === null ? null : derived.teams[derived.currentTeam];
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <p className="sr-only" aria-live="polite">{announcement}</p>
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wider text-faceit">Drafter</p><h2 className="mt-1 font-display text-3xl text-ink">Sala de Draft Interativa</h2><p className="text-sm text-ink-muted">6 Capitães · 24 Escolhas · 4 Rodadas com ordem recalculada por PR.</p></div>
          <div className="flex shrink-0 flex-wrap items-center gap-2"><span className="font-display text-2xl tabular-nums text-faceit">{state.picks.length} / 24</span>{state.status === "drafting" && <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={restart}><RotateCcw className="size-4" aria-hidden="true" />Reiniciar</Button>}</div>
        </div>
        {state.status === "setup" ? (
          <div className="mt-6 border-t border-border/50 pt-5">
            <fieldset><legend className="text-sm font-semibold text-ink">Ordem inicial</legend><div className="mt-3 flex flex-wrap gap-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm text-ink"><input data-draft-mode type="radio" name="draft-mode" value="pr" checked={state.mode === "pr"} onChange={() => setState(setDraftMode(state, "pr") as DraftState)} />Sorteio por PR</label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm text-ink"><input data-draft-mode type="radio" name="draft-mode" value="manual" checked={state.mode === "manual"} onChange={() => setState(setDraftMode(state, "manual") as DraftState)} />Ordem manual</label>
            </div></fieldset>
            {state.mode === "manual" && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{state.manualOrder.map((captainId, position) => <label key={position} className="text-xs font-semibold text-ink-secondary">{position + 1}ª escolha<select className="input mt-1 w-full" data-draft-order={position} value={captainId} onChange={event => setState(moveManualCaptain(state, position, Number(event.target.value)) as DraftState)}>{CJ7_CAPTAINS.map((captain, id) => <option key={captain.name} value={id}>{captain.name} - PR {captain.pr.toFixed(3)}</option>)}</select></label>)}</div>}
            <p className="mt-4 text-xs text-ink-muted">O sorteio usa seis pesos fixos e não repete capitães. Da rodada 2 em diante, a menor soma de PR escolhe primeiro.</p>
            <Button type="button" data-draft-start className="mt-4 min-h-11" onClick={start}>Iniciar Draft</Button>
          </div>
        ) : activeTeam && (
          <div className="mt-6 rounded-xl border border-border/50 bg-medium/40 p-4" tabIndex={-1} data-draft-turn-summary>
            <div className="flex flex-wrap items-center justify-between gap-2"><div><span className="text-xs text-ink-muted">Vez de escolha</span><strong className="ml-2 text-sm text-faceit">{activeTeam.captain.name}</strong></div><span className="text-xs font-semibold text-hud"><span>Rodada {derived.round} de 4</span><span aria-hidden="true"> - </span><span>{roundPool(derived.round)}</span></span></div>
            <ol className="mt-3 flex flex-wrap gap-2" aria-label="Fila da rodada">{derived.order.map((teamId, index) => <li key={teamId} className={`rounded-md border px-2 py-1 text-xs ${index === derived.turnIndex ? "border-faceit text-faceit" : "border-border text-ink-muted"}`}>{index + 1}. {CJ7_CAPTAINS[teamId].name}</li>)}</ol>
            <Button type="button" variant="outline" className="mt-3 min-h-11 gap-2" disabled={!state.picks.length} onClick={undo}><Undo2 className="size-4" aria-hidden="true" />Desfazer última escolha</Button>
          </div>
        )}
      </section>
      {state.status === "drafting" && <section className="min-w-0" aria-labelledby="available-players-title">
        <div className="flex flex-wrap items-end justify-between gap-2"><div><h3 id="available-players-title" className="font-display text-2xl text-ink">Atletas disponíveis</h3><p className="text-xs text-ink-muted">{roundPool(derived.round)}</p></div><span className="text-xs text-ink-muted">{derived.availablePlayers.length} aptos</span></div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">{derived.availablePlayers.map(playerId => { const player = CJ7_PLAYERS[playerId]; return <button key={playerId} type="button" data-draft-player={playerId} onClick={() => pick(playerId)} className="group min-h-32 min-w-0 rounded-xl border border-border bg-card p-3 text-center transition-colors hover:border-faceit focus-visible:border-hud"><span className="relative mx-auto block size-14 overflow-hidden rounded-full border border-border"><Image src={getPlayerPhoto(player.name)} alt="" fill className="object-cover" sizes="56px" /></span><strong className="mt-2 block truncate text-xs text-ink">{player.name}</strong><span className="mt-1 block text-[11px] tabular-nums text-ink-secondary">PR {player.pr.toFixed(3)}</span><Badge variant="outline" className="mt-1 border-faceit/40 text-[10px] text-faceit">Pote {player.pote}</Badge></button>; })}</div>
      </section>}
      <section aria-labelledby="draft-teams-title">
        <h3 id="draft-teams-title" className="font-display text-2xl text-ink">Elencos em formação</h3><p className="text-xs text-ink-muted">Capitão e quatro escolhas por time. Totais em PR do simulador.</p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3" data-testid="draft-teams-grid">
          {derived.teams.map(team => {
            const meta = captainTeam(team.id);
            return (
              <article key={team.id} className={`min-w-0 rounded-xl border bg-card p-4 ${derived.currentTeam === team.id ? "border-faceit ring-1 ring-faceit/40" : "border-border"}`} data-draft-team={team.id}>
                <div className="flex items-center gap-3 border-b border-border/50 pb-3">
                  {meta && <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-medium/50"><Image src={meta.logo} alt="" fill loading="eager" className="object-contain p-1" sizes="40px" /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="truncate font-display text-lg text-ink">{meta?.name ?? `Time ${team.captain.name}`}</h4>
                      {derived.currentTeam === team.id && <span className="rounded-md bg-[rgba(255,85,0,.15)] px-1.5 py-0.5 text-[10px] font-bold text-faceit">Escolhendo</span>}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <span>Capitão: {team.captain.name}</span>
                      <PotBadge captain />
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-bold tabular-nums text-faceit">{pr(team.score)} PR</span>
                </div>
                <ol className="mt-3 space-y-2">
                  {Array.from({ length: 4 }, (_, index) => {
                    const playerId = team.players[index];
                    const player = playerId === undefined ? null : CJ7_PLAYERS[playerId];
                    return (
                      <li key={playerId ?? `empty-${index}`} className="flex min-h-11 items-center justify-between rounded-lg border border-border/60 bg-medium/30 px-3 py-1.5 text-xs">
                        {player ? (
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PlayerAvatar nickname={player.name} size={24} />
                            <span className="text-[11px] font-bold text-faceit">R{index + 1}</span>
                            <span className="truncate font-semibold text-ink">{player.name}</span>
                            <PotBadge pote={player.pote} />
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5 text-ink-muted">
                            <span className="grid size-6 place-items-center rounded-full border border-dashed border-border/80 text-[10px] font-semibold text-ink-muted" aria-hidden="true">
                              {index + 1}
                            </span>
                            <span className="text-ink-muted font-medium">Escolha {index + 1}</span>
                          </div>
                        )}
                        <span className="text-ink-muted tabular-nums">
                          {player ? player.pr.toFixed(3) : roundPool(index + 1)}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </article>
            );
          })}
        </div>
      </section>
      {state.status === "drafting" && <details className="rounded-xl border border-border bg-card p-4"><summary className="min-h-11 cursor-pointer font-semibold text-ink">Histórico e checkpoints ({state.picks.length})</summary><div className="mt-3 flex flex-col gap-2" role="log" aria-label="Histórico de escolhas">{state.picks.length === 0 && <p className="text-sm text-ink-muted">O histórico aparecerá após a primeira escolha.</p>}{state.picks.map((item, index) => <div key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-medium/30 px-3 py-2 text-xs"><span>R{Math.floor(index / 6) + 1}: {CJ7_CAPTAINS[item.team].name} escolheu {CJ7_PLAYERS[item.player].name}</span><button type="button" className="min-h-11 font-semibold text-hud underline" onClick={() => restore(index + 1)}>Voltar após esta escolha</button></div>)}</div></details>}
    </div>
  );
}
