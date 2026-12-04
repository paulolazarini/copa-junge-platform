"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { teamLogo, teamName } from "../../../modules/pickem-core.mjs";
import {
  emptySimulation,
  lockAnnouncement,
  persistable,
  projectSimulation,
  seriesStatus,
  shareSearch,
  simulationFromSearch,
  SIMULATOR_STORAGE_KEY,
} from "@/lib/simulador/projection.mjs";

type OfficialMapScore = { teamAScore: number; teamBScore: number; name?: string };
type OfficialEntry = { winner: string; scoreLabel: string; maps?: OfficialMapScore[] };
export type OfficialMap = Record<string, OfficialEntry>;
type TieOrder = { points: number; teams: string[] };
type MapScore = { teamAScore: number; teamBScore: number };
type Stored = { v: number; group: Record<string, string>; scores: Record<string, MapScore[]>; semis: Record<string, string>; champion: string | null; ties: TieOrder[] };
type Standing = {
  id: string;
  name: string;
  logo: string;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  roundDiff: number | null;
  rdKnown: boolean;
  positionLabel: string;
  positionEnd: number;
  qualifies: "in" | "out" | "indefinite";
  tieSource: string;
  tieStatus: "none" | "pending" | "simulation";
  tieCriterion: "wins" | "h2h" | "rd" | null;
  crossesCutoff: boolean;
};
type MatchView = {
  id: string;
  home: string;
  away: string;
  scheduledAt: string;
  official: OfficialEntry | null;
  pick: string | null;
  scores: MapScore[] | null;
  locked: boolean;
};
type RoundView = { round: number; label: string; official: boolean; matches: MatchView[] };
type SemiView = { id: string; homeName: string; awayName: string };
type SimulationView = {
  standings: Standing[];
  semis: SemiView[];
  firstOpenRound: number | null;
  rounds: RoundView[];
  group: Record<string, string>;
  discarded: string[];
};

function asStored(value: { v?: number; group?: object; scores?: object; semis?: object; champion?: string | null; ties?: object }): Stored {
  const rawScores = value.scores && typeof value.scores === "object" ? value.scores as Record<string, MapScore[]> : {};
  const scores: Record<string, MapScore[]> = {};
  for (const [id, maps] of Object.entries(rawScores)) {
    if (!Array.isArray(maps)) continue;
    scores[id] = maps.map(map => ({ teamAScore: map.teamAScore, teamBScore: map.teamBScore }));
  }
  return {
    v: value.v ?? 1,
    group: { ...(value.group as Record<string, string> | undefined) },
    scores,
    semis: { ...(value.semis as Record<string, string> | undefined) },
    champion: value.champion ?? null,
    ties: Array.isArray(value.ties) ? value.ties.map(item => ({ points: Number(item.points), teams: [...item.teams] })) : [],
  };
}

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EA5E9]";
const STORAGE_EVENT = "cj7-simulador-updated";
const DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });
const SEMI_PLACES = ["2º × 3º", "1º × 4º"];

const subscribeStore = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
};
const readRaw = () => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("g") || params.get("o") || params.get("m")) return JSON.stringify(simulationFromSearch(params));
    return localStorage.getItem(SIMULATOR_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};
const emptySubscribe = () => () => {};
const clientBooted = () => true;
const serverBooted = () => false;
const serverRaw = () => "";

function radioKeys(event: KeyboardEvent<HTMLDivElement>) {
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!(event.key in keys)) return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const index = items.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  items[(index + keys[event.key] + items.length) % items.length]?.focus();
}

function matchDate(iso: string) {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "";
  return DATE_FORMAT.format(value).replace(".", "");
}

function slotName(name: string) {
  return name === "classificado indefinido" ? "Classificado indefinido" : name;
}

function signedRoundDiff(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

function pointsUnit(points: number) {
  return points === 1 ? "pt" : "pts";
}

function criterionLabel(row: Standing) {
  if (row.tieCriterion === "wins") return "Número de vitórias";
  if (row.tieCriterion === "h2h") return "Confronto direto";
  if (row.tieCriterion === "rd" && row.roundDiff != null) return "Saldo de rounds";
  return "";
}

function decisionLabel(row: Standing) {
  if (row.qualifies === "in") return "Na vaga";
  if (row.qualifies === "out") return "Fora das semis";
  return "";
}

function chunkRows(rows: Standing[]) {
  const chunks: { kind: "row" | "pending" | "simulation"; rows: Standing[] }[] = [];
  for (let index = 0; index < rows.length;) {
    const row = rows[index];
    if (row.tieStatus === "pending" || row.tieStatus === "simulation") {
      let end = index;
      while (
        end + 1 < rows.length
        && rows[end + 1].tieStatus === row.tieStatus
        && rows[end + 1].points === row.points
      ) end++;
      chunks.push({ kind: row.tieStatus, rows: rows.slice(index, end + 1) });
      index = end + 1;
      continue;
    }
    chunks.push({ kind: "row", rows: [row] });
    index++;
  }
  return chunks;
}

export function Simulator({ official }: { official: OfficialMap }) {
  const booted = useSyncExternalStore(emptySubscribe, clientBooted, serverBooted);
  const raw = useSyncExternalStore(subscribeStore, readRaw, serverRaw);
  const [notice, setNotice] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [roundPick, setRoundPick] = useState<number | null>(null);
  const stored = useMemo(() => {
    if (!booted || !raw) return asStored(emptySimulation());
    try { return asStored(persistable(JSON.parse(raw), official)); } catch { return asStored(emptySimulation()); }
  }, [booted, raw, official]);
  const dropped = useMemo(() => {
    if (!booted || !raw) return [] as string[];
    try { return (projectSimulation(JSON.parse(raw), official) as { discarded: string[] }).discarded; }
    catch { return [] as string[]; }
  }, [booted, raw, official]);
  const view = useMemo(() => projectSimulation(stored, official) as unknown as SimulationView, [stored, official]);
  const selectedRound = roundPick ?? view.firstOpenRound ?? view.rounds[view.rounds.length - 1]?.round ?? 1;
  const currentRound = view.rounds.find(round => round.round === selectedRound) ?? view.rounds[0];
  const hasManual = Object.keys(stored.group).length > 0 || Object.keys(stored.scores).length > 0 || stored.ties.length > 0;
  const lockNote = lockAnnouncement(dropped);
  const status = notice || lockNote;

  useLayoutEffect(() => {
    if (!booted) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.get("g") && !params.get("o") && !params.get("m")) return;
    const incoming = simulationFromSearch(params);
    localStorage.setItem(SIMULATOR_STORAGE_KEY, JSON.stringify(asStored(persistable(incoming, official))));
    params.delete("g");
    params.delete("o");
    params.delete("m");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }, [booted, official]);

  function commit(next: { v?: number; group?: object; scores?: object; semis?: object; champion?: string | null; ties?: object }, message = "") {
    const saved = asStored(persistable({ ...next, semis: {}, champion: null }, official));
    localStorage.setItem(SIMULATOR_STORAGE_KEY, JSON.stringify(saved));
    window.dispatchEvent(new Event(STORAGE_EVENT));
    setNotice(message);
    setConfirmClear(false);
  }

  function setGroup(matchId: string, winner: string) {
    if (stored.group[matchId] === winner && !stored.scores[matchId]) return;
    const scores = { ...stored.scores };
    delete scores[matchId];
    commit({ ...stored, group: { ...stored.group, [matchId]: winner }, scores });
  }

  function setScores(matchId: string, maps: MapScore[] | null) {
    const current = stored.scores[matchId];
    if (!maps && !current) return;
    if (maps && current && maps.every((map, index) => map.teamAScore === current[index]?.teamAScore && map.teamBScore === current[index]?.teamBScore)) return;
    const scores = { ...stored.scores };
    if (maps) scores[matchId] = maps;
    else delete scores[matchId];
    commit({ ...stored, scores });
  }

  function sameTeams(left: string[], right: string[]) {
    const a = [...left].sort();
    const b = [...right].sort();
    return a.length === b.length && a.every((id, index) => id === b[index]);
  }

  function moveTie(teamIds: string[], points: number, index: number, delta: number) {
    const teams = [...teamIds];
    const next = index + delta;
    if (next < 0 || next >= teams.length) return;
    const [item] = teams.splice(index, 1);
    teams.splice(next, 0, item);
    const ties = stored.ties.filter(entry => !(entry.points === points && sameTeams(entry.teams, teamIds)));
    ties.push({ points, teams });
    commit({ ...stored, ties });
  }

  function askClear() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    commit(emptySimulation(), "Palpites apagados. Os resultados oficiais continuam.");
  }

  async function copyLink() {
    const url = shareSearch(stored, official, window.location.origin);
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copiado.");
    } catch {
      setNotice("Não foi possível copiar.");
    }
    setConfirmClear(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <nav aria-label="Trilha" className="text-[13px] text-[#9CA3AF]">
          <a href="/classificacao?season=COPA_JUNGE_7" className={`underline-offset-2 hover:underline ${FOCUS}`}>Classificação</a>
          <span aria-hidden="true"> / </span>
          <span className="text-white">Simulador</span>
        </nav>
        <h1 className="font-display text-[40px] leading-[44px] text-white">Simulador</h1>
        <p className="max-w-3xl text-[14px] text-[#9CA3AF]">
          Rodadas jogadas ficam com o resultado real. Você só mexe no que ainda não aconteceu.
        </p>
        <p role="status" aria-live="polite" className="text-[14px] text-white">{seriesStatus(view.group)}</p>
        {status && <p role="status" aria-live="polite" className="text-[14px] text-white">{status}</p>}
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Rodadas">
            {view.rounds.map(round => {
              const pressed = round.round === currentRound?.round;
              return (
                <button
                  key={round.round}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setRoundPick(round.round)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-[14px] font-semibold ${FOCUS} ${pressed ? "border-[#FF5500] bg-[#FF5500] text-[#0A0A0F]" : "border-[#2D2D3D] bg-[#1F1F2E] text-white"}`}
                >
                  <span>{`R${round.round}`}</span>
                  {round.official && <span className="text-[11px] font-semibold">oficial</span>}
                </button>
              );
            })}
          </div>
          {currentRound && (
            <section id={`rodada-${currentRound.round}`} aria-labelledby={`rodada-${currentRound.round}-titulo`} className="flex flex-col gap-3">
              <h2 id={`rodada-${currentRound.round}-titulo`} className="font-display text-2xl text-white">
                {`Rodada ${currentRound.round}`}
                <span className="ml-2 font-sans text-[14px] font-normal text-[#9CA3AF]">{currentRound.label}</span>
              </h2>
              {currentRound.matches.map((match, index) => (
                <MatchCard key={match.id} match={match} order={index + 1} onPick={winner => setGroup(match.id, winner)} onScores={maps => setScores(match.id, maps)} />
              ))}
            </section>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:col-span-2">
          <section aria-labelledby="simulador-tabela" className="flex flex-col gap-3">
            <div>
              <h2 id="simulador-tabela" className="font-display text-2xl text-white">Classificação projetada</h2>
              <p className="text-[12px] text-[#9CA3AF]">
                Desempate oficial: número de vitórias, confronto direto e depois saldo de rounds. O placar dos mapas entra nessa conta. Sem placar, o palpite só soma pontos.
              </p>
            </div>
            <div hidden data-testid="simulador-tie-move-sample">
              <TieMoveButton label="Subir" team="amostra" points={2} disabled={false} />
              <TieMoveButton label="Descer" team="amostra" points={2} disabled={false} />
            </div>
            <ol className="flex flex-col">
              {chunkRows(view.standings).map(chunk => {
                const first = chunk.rows[0];
                if (chunk.kind === "row") {
                  return (
                    <li key={first.id} className="list-none">
                      <StandingLine row={first} />
                      {first.positionEnd === 4 && first.qualifies === "in" && <Cut />}
                    </li>
                  );
                }
                const showCutAfter = chunk.rows[chunk.rows.length - 1].positionEnd === 4 && chunk.rows.every(row => row.qualifies === "in");
                return (
                  <li key={`${chunk.kind}-${first.points}-${first.id}`} className="list-none">
                    <TieBlock
                      kind={chunk.kind}
                      rows={chunk.rows}
                      onMove={(index, delta) => moveTie(chunk.rows.map(row => row.id), first.points, index, delta)}
                    />
                    {showCutAfter && <Cut />}
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="simulador-semis" className="flex flex-col gap-3">
            <h2 id="simulador-semis" className="font-display text-2xl text-white">Semis projetadas</h2>
            <div className="grid grid-cols-1 gap-3">
              {view.semis.map((match, index) => (
                <article key={match.id} className="rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] p-3">
                  <h3 className="text-[12px] text-[#9CA3AF]">{SEMI_PLACES[index]}</h3>
                  <p className="text-[14px] font-semibold text-white">{`${slotName(match.homeName)} × ${slotName(match.awayName)}`}</p>
                </article>
              ))}
            </div>
            <p className="text-[14px] text-white">A final não entra nesta simulação.</p>
          </section>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!hasManual}
              onClick={askClear}
              className={`inline-flex min-h-11 items-center justify-center rounded-[10px] border border-[#2D2D3D] bg-[#1F1F2E] px-4 text-[14px] font-semibold text-white disabled:cursor-default disabled:opacity-50 ${FOCUS}`}
            >
              {confirmClear ? "Apagar os palpites?" : "Limpar palpites"}
            </button>
            <button
              type="button"
              onClick={() => void copyLink()}
              className={`inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#D44400] px-4 text-[14px] font-semibold text-white ${FOCUS}`}
            >
              Copiar link
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function draftFrom(maps: MapScore[] | null) {
  return [0, 1].map(index => [maps?.[index] ? String(maps[index].teamAScore) : "", maps?.[index] ? String(maps[index].teamBScore) : ""]);
}

function readSide(value: string) {
  if (!/^\d{1,2}$/.test(value)) return null;
  const score = Number(value);
  return score <= 30 ? score : null;
}

function MapScores({ match, onScores }: { match: MatchView; onScores: (maps: MapScore[] | null) => void }) {
  const home = teamName(match.home);
  const away = teamName(match.away);
  const scoreKey = match.scores ? match.scores.map(map => `${map.teamAScore}-${map.teamBScore}`).join(".") : "";
  const [draft, setDraft] = useState(() => draftFrom(match.scores));
  const own = useRef(false);
  useEffect(() => {
    if (own.current) {
      own.current = false;
      return;
    }
    setDraft(draftFrom(match.scores));
  }, [scoreKey, match.scores, match.pick]);
  function edit(mapIndex: number, side: number, value: string) {
    const next = draft.map(row => [...row]);
    next[mapIndex][side] = value.replace(/\D/g, "").slice(0, 2);
    setDraft(next);
    const maps = next.map(row => ({ teamAScore: readSide(row[0]), teamBScore: readSide(row[1]) }));
    const complete = maps.every(map => map.teamAScore != null && map.teamBScore != null && map.teamAScore !== map.teamBScore);
    if (complete) {
      own.current = true;
      onScores(maps.map(map => ({ teamAScore: map.teamAScore as number, teamBScore: map.teamBScore as number })));
    } else if (match.scores) {
      own.current = true;
      onScores(null);
    }
  }
  const balance = match.scores
    ? match.scores.reduce((total, map) => total + map.teamAScore - map.teamBScore, 0)
    : null;
  return (
    <div className="flex flex-col gap-2 border-t border-[#2D2D3D] pt-3">
      <p className="text-[12px] font-semibold text-white">Placar dos mapas</p>
      {[0, 1].map(index => (
        <div key={index} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <span className="text-[12px] text-[#9CA3AF]">{`Mapa ${index + 1}`}</span>
          <input
            inputMode="numeric"
            aria-label={`${home}, mapa ${index + 1}`}
            value={draft[index][0]}
            onChange={event => edit(index, 0, event.target.value)}
            className={`min-h-11 w-full rounded-[10px] border border-[#3D3D4D] bg-[#13131A] px-2 text-center text-[16px] tabular-nums text-white ${FOCUS}`}
          />
          <span aria-hidden="true" className="text-[#9CA3AF]">–</span>
          <input
            inputMode="numeric"
            aria-label={`${away}, mapa ${index + 1}`}
            value={draft[index][1]}
            onChange={event => edit(index, 1, event.target.value)}
            className={`min-h-11 w-full rounded-[10px] border border-[#3D3D4D] bg-[#13131A] px-2 text-center text-[16px] tabular-nums text-white ${FOCUS}`}
          />
        </div>
      ))}
      <p className="text-[12px] leading-4 text-[#9CA3AF]">
        {balance == null
          ? "Preencha os dois mapas. Aí o confronto direto e o saldo de rounds usam este jogo."
          : `Saldo de ${home} neste jogo: ${balance > 0 ? `+${balance}` : balance}.`}
      </p>
    </div>
  );
}

function MatchCard({ match, order, onPick, onScores }: { match: MatchView; order: number; onPick: (winner: string) => void; onScores: (maps: MapScore[] | null) => void }) {
  const home = teamName(match.home);
  const away = teamName(match.away);
  const date = matchDate(match.scheduledAt);
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] p-4">
      <p className="text-[12px] text-[#9CA3AF]">{`Confronto ${order}${date ? ` · ${date}` : ""}`}</p>
      {match.locked ? (
        <>
          <p className="text-[12px] font-semibold text-white">Resultado oficial</p>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <TeamLabel id={match.home} name={home} />
            <p className="font-display text-[32px] tabular-nums leading-none text-white">{match.official?.scoreLabel}</p>
            <TeamLabel id={match.away} name={away} align="end" />
          </div>
          {match.official?.maps && (
            <ul className="flex flex-col gap-1 border-t border-[#2D2D3D] pt-2 text-[13px] tabular-nums">
              {match.official.maps.map((map, index) => (
                <li key={`${map.name || "mapa"}-${index}`} className="flex items-center justify-between gap-3 text-[#9CA3AF]">
                  <span className="min-w-0 break-words">{map.name || `Mapa ${index + 1}`}</span>
                  <span className="text-white">{`${map.teamAScore}–${map.teamBScore}`}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
        <div
          role="radiogroup"
          aria-label={`${home} contra ${away}`}
          onKeyDown={radioKeys}
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {[
            { id: match.home, label: home, score: "2 a 0" },
            { id: "draw", label: "Empate", score: "1 a 1" },
            { id: match.away, label: away, score: "2 a 0" },
          ].map(option => {
            const selected = match.pick === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onPick(option.id)}
                className={`flex min-h-14 w-full min-w-0 items-center gap-2 rounded-[10px] px-3 py-2 text-left ${FOCUS} ${selected ? "border-2 border-[#FF5500] bg-[#1F1F2E]" : "border border-[#3D3D4D] bg-[#1F1F2E]"}`}
              >
                <Logo id={option.id === "draw" ? "" : option.id} />
                <span className="min-w-0 flex-1 break-words text-[13px] font-semibold uppercase leading-4 text-white">{option.label}</span>
                <span className="shrink-0 text-[12px] text-[#B7BDCA]">{option.score}</span>
              </button>
            );
          })}
        </div>
        <MapScores match={match} onScores={onScores} />
        </>
      )}
    </article>
  );
}

function TeamLabel({ id, name, align = "start" }: { id: string; name: string; align?: "start" | "end" }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 ${align === "end" ? "flex-row-reverse text-right" : ""}`}>
      <Logo id={id} />
      <span className="min-w-0 break-words text-[13px] font-semibold uppercase leading-4 text-white">{name}</span>
    </span>
  );
}

function Logo({ id, size = 24 }: { id: string; size?: number }) {
  const src = id ? teamLogo(id) : "";
  if (!src) return <span className="shrink-0" style={{ width: size, height: size }} />;
  return <Image src={src} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}

const TIE_MOVE_STYLE = {
  width: 44,
  height: 44,
  minWidth: 44,
  maxWidth: 44,
  minHeight: 44,
  maxHeight: 44,
  flex: "0 0 44px",
  padding: 0,
  boxSizing: "border-box" as const,
};

function RoundDiffValue({ value }: { value: number | null }) {
  return (
    <span className="hidden w-8 shrink-0 text-right text-[12px] tabular-nums text-[#D1D5DB] sm:block">
      {value != null && <abbr title="Saldo de rounds" className="no-underline">{signedRoundDiff(value)}</abbr>}
    </span>
  );
}

function TieMoveButton({ label, team, points, disabled, onClick }: { label: "Subir" | "Descer"; team: string; points: number; disabled: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      style={TIE_MOVE_STYLE}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#3D3D4D] p-0 text-[10px] font-semibold leading-none text-white disabled:cursor-default disabled:opacity-40 ${FOCUS}`}
      aria-label={`${label} ${team} no empate de ${points} pontos`}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function StandingLine({ row }: { row: Standing }) {
  const criterion = criterionLabel(row);
  const decision = decisionLabel(row);
  return (
    <div className={`flex min-h-11 items-center gap-1 border-t border-[#2D2D3D] py-2 sm:gap-2 ${row.qualifies === "in" ? "border-l-[3px] border-l-[#FF5500] pl-1 sm:pl-2" : ""}`}>
      <span className="w-8 shrink-0 text-[14px] font-semibold text-white">{row.positionLabel}</span>
      <Logo id={row.id} size={20} />
      <span className="min-w-[6rem] flex-1">
        <span className="block break-normal text-[14px] font-semibold leading-5 text-white">{row.name}</span>
        {criterion && <span className="block break-normal text-[12px] leading-4 text-[#9CA3AF]">{criterion}</span>}
      </span>
      <span className="hidden shrink-0 text-right text-[12px] tabular-nums text-[#9CA3AF] sm:block">
        <abbr title="Vitórias" className="no-underline">{`${row.wins}V`}</abbr>
        {" "}
        <abbr title="Derrotas" className="no-underline">{`${row.losses}D`}</abbr>
      </span>
      <span className="w-14 shrink-0 text-right text-white">
        <span className="font-display text-[20px] tabular-nums leading-none">{row.points}</span>
        <span className="ml-1 text-[11px] text-[#9CA3AF]">{pointsUnit(row.points)}</span>
      </span>
      <RoundDiffValue value={row.roundDiff} />
      {decision && <span className="w-[3.25rem] shrink-0 break-normal text-right text-[12px] font-semibold leading-4 text-white sm:w-[92px]">{decision}</span>}
    </div>
  );
}

function TieBlock({ kind, rows, onMove }: { kind: "pending" | "simulation"; rows: Standing[]; onMove: (index: number, delta: number) => void }) {
  const crossing = rows.some(row => row.crossesCutoff);
  const points = rows[0].points;
  const pending = kind === "pending";
  return (
    <section className={`my-2 flex flex-col gap-2 rounded-xl border border-[#2D2D3D] bg-[#13131A] p-3 ${!crossing && rows[0].qualifies === "in" ? "border-l-[3px] border-l-[#FF5500]" : ""}`}>
      {crossing && pending && <Cut />}
      <h3 className="text-[14px] font-semibold text-white">{`Empate em ${points} ${pointsUnit(points)}`}</h3>
      <ol className="flex flex-col gap-2">
        {rows.map((row, index) => {
          const decision = pending && crossing ? "" : decisionLabel(row);
          const showCut = kind === "simulation" && index > 0 && rows[index - 1].positionEnd === 4 && rows[index - 1].qualifies === "in";
          return (
            <li key={row.id} className="list-none">
              {showCut && <Cut />}
              <div className="flex items-center gap-2">
                <span className="w-8 shrink-0 text-[14px] font-semibold text-white">{pending && crossing ? "—" : row.positionLabel}</span>
                <Logo id={row.id} size={20} />
                <span className="min-w-[6rem] flex-1 break-normal text-[14px] font-semibold leading-5 text-white">{row.name}</span>
                <span className="hidden shrink-0 text-[12px] tabular-nums text-[#9CA3AF] sm:block">{`${row.wins}V ${row.losses}D`}</span>
                <RoundDiffValue value={row.roundDiff} />
                {decision && <span className="shrink-0 text-[12px] font-semibold text-white">{decision}</span>}
                <TieMoveButton label="Subir" team={row.name} points={points} disabled={index === 0} onClick={() => onMove(index, -1)} />
                <TieMoveButton label="Descer" team={row.name} points={points} disabled={index === rows.length - 1} onClick={() => onMove(index, 1)} />
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-[12px] text-[#D1D5DB]">Ordem desta simulação. Não é o desempate oficial.</p>
      <p className="text-[12px] text-[#9CA3AF]">Facadas e sorteio não entram aqui.</p>
    </section>
  );
}

function Cut() {
  return (
    <p className="border-t border-[#FF5500] py-2 text-center text-[12px] font-semibold uppercase tracking-wide text-[#FF5500]">
      Corte: 4 vagas
    </p>
  );
}
