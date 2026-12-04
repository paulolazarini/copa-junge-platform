"use client";

import { useEffect, useMemo, useState } from "react";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { usePortalSession } from "@/components/portal/portal-session";
import { loadCommunityStats, type CommunityMode } from "@/lib/community-stats-client";
import { CJ7_CAPTAINS, CJ7_PLAYERS, communityStatsView, formatCommunityFrequency } from "../../../modules/cj7-community-stats.mjs";

type Scope = "community" | "user";
type Stats = { total: number; players: Array<{ team: number; player: number; count: number }>; formations: Array<{ team: number; players: number[]; count: number }> };
type Formation = Stats["formations"][number];
type PlayerFrequency = { player: { name: string; pr: number; pote: number }; id: number; count: number };
type LikelyTeam = { captain: { name: string; pr: number }; team: number; top: Formation | null; tied: boolean; members: number[] };
type CommunityView = { total: number; likelyTeams: LikelyTeam[]; players: PlayerFrequency[]; formations: Formation[] };

export function CommunityTrends() {
  const session = usePortalSession();
  const [scope, setScope] = useState<Scope>("community");
  const [mode, setMode] = useState<CommunityMode>("all");
  const [captainId, setCaptainId] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (scope === "user" && !session?.user?.id) return;
    const controller = new AbortController();
    loadCommunityStats(mode, scope === "user" ? session : null, controller.signal)
      .then(data => {
        setStats(data as Stats);
        setState(data.total ? "ready" : "empty");
      })
      .catch(error => {
        if (error?.name !== "AbortError") setState("error");
      });
    return () => controller.abort();
  }, [mode, reload, scope, session]);

  const view = useMemo(() => stats ? communityStatsView(stats, captainId) as CommunityView : null, [stats, captainId]);
  const begin = (update: () => void) => {
    setStats(null);
    setState("loading");
    update();
  };
  const selectScope = (next: Scope) => {
    if (next === "user" && !session?.user?.id) {
      void requestLogin(() => begin(() => setScope("user")));
      return;
    }
    begin(() => next === scope ? setReload(value => value + 1) : setScope(next));
  };
  const selectMode = (next: CommunityMode) => begin(() => next === mode ? setReload(value => value + 1) : setMode(next));

  return (
    <section className="flex flex-col gap-6" aria-labelledby="community-heading">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-faceit">Os palpites viram tendências</p>
        <h2 id="community-heading" className="mt-1 font-display text-3xl text-ink">Como os times podem ficar?</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-secondary">Explore as escolhas feitas por pessoas e descubra quais jogadores e formações mais aparecem para cada capitão.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Summary value={state === "loading" ? "—" : String(stats?.total ?? 0)} label="simulações completas na amostra" />
        <Summary value="06" label="capitães · 24 escolhas por draft" />
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-ink-secondary"><strong className="block text-ink">Uma comunidade, muitos palpites.</strong>Os percentuais mostram frequência nesta amostra, não garantia do draft real.</div>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 lg:flex-row lg:items-end">
        <ControlGroup label="Escopo das tendências">
          <FilterButton active={scope === "community"} onClick={() => selectScope("community")}>Comunidade Geral</FilterButton>
          <FilterButton active={scope === "user"} onClick={() => selectScope("user")}>Minha Conta</FilterButton>
        </ControlGroup>
        <label className="flex min-w-48 flex-col gap-1 text-xs font-semibold text-ink-secondary">Capitão
          <select className="input" value={captainId} onChange={event => setCaptainId(Number(event.target.value))}>
            {CJ7_CAPTAINS.map((captain: { name: string }, id: number) => <option key={captain.name} value={id}>{captain.name}</option>)}
          </select>
        </label>
        <ControlGroup label="Origem da ordem inicial">
          {([['all','Todas'],['pr','Sorteio por PR'],['manual','Ordem manual']] as const).map(([value,label]) => <FilterButton key={value} active={mode === value} onClick={() => selectMode(value)}>{label}</FilterButton>)}
        </ControlGroup>
        <button type="button" className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold text-hud hover:bg-medium" onClick={() => begin(() => setReload(value => value + 1))}>Atualizar</button>
      </div>

      {state === "loading" && <Status title={scope === "user" ? "Carregando tendências da sua conta..." : "Reunindo os palpites..."} text="Consultando as simulações completas desta categoria." busy />}
      {state === "error" && <Status title="Não foi possível carregar os palpites." text="Tente atualizar o painel em instantes. Nenhum percentual está sendo exibido com dados incompletos." />}
      {state === "empty" && <Status title={scope === "user" ? "Nenhum draft concluído nesta conta ainda." : "Seu palpite pode ser o primeiro."} text="Ainda não há simulações completas nesta categoria." />}

      {state === "ready" && view && <>
        <section aria-labelledby="likely-teams-title">
          <div className="mb-3"><h3 id="likely-teams-title" className="font-display text-2xl text-ink">Times mais prováveis</h3><p className="text-sm text-ink-secondary">A formação completa que mais apareceu para cada capitão.</p></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="likely-teams-grid">
            {view.likelyTeams.map((team) => <article key={team.team} className="rounded-xl border border-border bg-card p-4" data-captain={team.team}>
              <div className="flex items-start justify-between gap-3"><h4 className="font-display text-xl text-ink">Time {team.captain.name}</h4>{team.top && <strong className="text-hud">{formatCommunityFrequency(team.top.count, view.total)}</strong>}</div>
              <div className="mt-3 flex justify-between border-b border-border pb-2 text-sm"><span><span className="mr-2 rounded bg-faceit px-1.5 py-0.5 text-[10px] font-bold text-white">C</span>{team.captain.name}</span><span className="text-ink-secondary">Capitão</span></div>
              {team.top ? <>{team.members.map((id: number) => <div key={id} className="flex justify-between border-b border-border/50 py-2 text-sm"><span>{CJ7_PLAYERS[id].name}</span><span className="text-ink-secondary">Pote {CJ7_PLAYERS[id].pote}</span></div>)}<p className="mt-3 text-xs text-ink-secondary">{team.top.count} de {view.total} drafts{team.tied ? " · Empatado no topo" : ""}</p></> : <p className="mt-3 text-sm text-ink-secondary">Ainda não há uma formação completa nesta amostra.</p>}
            </article>)}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="captain-frequency-title">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h3 id="captain-frequency-title" className="font-display text-2xl text-ink">Quem aparece com {CJ7_CAPTAINS[captainId].name}?</h3><span className="text-xs text-ink-secondary">Base: {view.total} {view.total === 1 ? "simulação" : "simulações"}</span></div>
          <div className="grid gap-x-6 gap-y-3 md:grid-cols-2" data-testid="player-frequencies">
            {view.players.map(({player,id,count}) => <div key={id} className="min-w-0"><div className="flex justify-between gap-3 text-sm"><span className="truncate">{player.name} <span className="text-xs text-ink-secondary">Pote {player.pote}</span></span><strong>{formatCommunityFrequency(count, view.total)}</strong></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-medium" aria-hidden="true"><span className="block h-full bg-hud" style={{width:`${count / view.total * 100}%`}} /></div><p className="mt-1 text-[11px] text-ink-secondary">{count} de {view.total} drafts com este capitão</p></div>)}
          </div>
        </section>

        <section aria-labelledby="top-formations-title"><h3 id="top-formations-title" className="font-display text-2xl text-ink">Formações que mais apareceram</h3><div className="mt-3 grid gap-4 md:grid-cols-3" data-testid="top-formations">{view.formations.map((formation,index) => <article key={`${formation.team}-${formation.players.join('-')}`} className="rounded-xl border border-border bg-card p-4"><div className="flex justify-between text-xs font-bold text-ink-secondary"><span>FORMAÇÃO {String(index + 1).padStart(2,'0')}</span><strong className="text-hud">{formatCommunityFrequency(formation.count,view.total)}</strong></div><p className="mt-3 font-semibold"><span className="mr-2 rounded bg-faceit px-1.5 py-0.5 text-[10px] text-white">C</span>{CJ7_CAPTAINS[captainId].name}</p>{formation.players.map((id) => <p key={id} className="mt-2 text-sm text-ink-secondary">{CJ7_PLAYERS[id].name}</p>)}<p className="mt-3 text-xs text-ink-secondary">Este elenco apareceu em {formation.count} de {view.total} drafts.</p></article>)}</div></section>
      </>}

      <p className="text-xs leading-5 text-ink-secondary">Cada draft completo conta uma vez. As formações foram escolhidas juntas; seus percentuais não são calculados multiplicando probabilidades individuais.</p>
    </section>
  );
}

function Summary({ value, label }: { value: string; label: string }) {
  return <div className="rounded-xl border border-border bg-card p-4"><strong className="font-display text-3xl text-ink tabular-nums">{value}</strong><span className="mt-1 block text-xs text-ink-secondary">{label}</span></div>;
}

function ControlGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><span className="mb-1 block text-xs font-semibold text-ink-secondary">{label}</span><div className="flex flex-wrap gap-1" role="group" aria-label={label}>{children}</div></div>;
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={active} className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${active ? "border-faceit bg-faceit/15 text-ink" : "border-border text-ink-secondary hover:bg-medium hover:text-ink"}`} onClick={onClick}>{children}</button>;
}

function Status({ title, text, busy = false }: { title: string; text: string; busy?: boolean }) {
  return <div className="rounded-xl border border-border bg-card p-8 text-center" role="status" aria-busy={busy || undefined}><strong className="text-ink">{title}</strong><p className="mt-1 text-sm text-ink-secondary">{text}</p></div>;
}

