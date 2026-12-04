/**
 * Dados reais da CJ7 para a Home redesenhada — sem valores inventados.
 * Fontes (as mesmas do legado em produção):
 *   modules/cj7-match-results.js (resultados revisados, mapas e salas FACEIT)
 *   modules/cj7-standings.js     (cálculo de classificação e desempates)
 *   data/cj7-stats.json          (scoreboards FACEIT por mapa)
 */
import standingsMod from "../../modules/cj7-standings.js";
import resultsMod from "../../modules/cj7-match-results.js";
import stats from "../../data/cj7-stats.json";
import { CJ7_GROUP_MATCHES, CJ7_PLAYOFFS, CJ7_TEAMS } from "@/lib/cj-data";

type MapResult = { map: string; name: string; teamAScore: number; teamBScore: number; highlightsUrl?: string };
export type MatchResult = { id: string; round: number; teamA: string; teamB: string; status: string; faceitRoomId?: string; faceitUrl?: string; maps: MapResult[] };
export type StandingRow = {
  id: string; name: string; logo: string; captain: string;
  played: number; wins: number; draws: number; losses: number; points: number;
  roundsFor?: number; roundsAgainst?: number; roundDiff: number;
  positionLabel: string; positionStart: number; form: string[];
};

const Standings = standingsMod as unknown as { buildStandings: (...a: unknown[]) => { rows: StandingRow[]; completedMatchCount: number; pendingMatchCount: number }; completedResult: (f: unknown, r: unknown) => MatchResult | null; roundProgress: (...a: unknown[]) => { state: string; completed: number; total: number } };
const Results = resultsMod as unknown as { matches: MatchResult[]; officiallyClosedRounds: number[]; seriesScore: (r: MatchResult) => { teamA: number; teamB: number } | null };

export const teamById = new Map(CJ7_TEAMS.map((t) => [t.id, t]));

export function cj7Standings() {
  const teams = CJ7_TEAMS.slice().sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
  return Standings.buildStandings(teams, CJ7_GROUP_MATCHES, Results.matches);
}

/** Vagas diretas nas semifinais = número de times citados nos playoffs por colocação (regra de CJ7_PLAYOFFS). */
export const PLAYOFF_SLOTS = new Set(CJ7_PLAYOFFS.flatMap((p) => [p.home, p.away]).filter((s) => /colocado/.test(s))).size;

export type HomeMatch = {
  id: string; round: number; scheduledAt: string; home: string; away: string;
  result: MatchResult | null; series: { home: number; away: number } | null;
};

export function cj7Matches(): HomeMatch[] {
  return CJ7_GROUP_MATCHES.map((f) => {
    const result = Standings.completedResult(f, Results.matches);
    let series: HomeMatch["series"] = null;
    if (result) {
      let a = 0, b = 0;
      for (const m of result.maps) (m.teamAScore > m.teamBScore ? a++ : b++);
      series = { home: a, away: b };
    }
    return { ...f, result, series };
  });
}

/** Série MD3 de playoff já registrada em modules/cj7-match-results.js (semifinal1, semifinal2, final). */
export type PlayoffSeries = { teamA: string; teamB: string; scoreA: number; scoreB: number; winner: string; loser: string; maps: MapResult[]; faceitUrl?: string };

export function cj7PlayoffSeries(id: "semifinal1" | "semifinal2" | "final"): PlayoffSeries | null {
  const result = Results.matches.find((m) => m.id === id && m.status === "completed");
  if (!result) return null;
  const score = Results.seriesScore(result);
  if (!score || Math.max(score.teamA, score.teamB) !== 2 || score.teamA === score.teamB) return null;
  const aWon = score.teamA > score.teamB;
  return {
    teamA: result.teamA, teamB: result.teamB, scoreA: score.teamA, scoreB: score.teamB,
    winner: aWon ? result.teamA : result.teamB, loser: aWon ? result.teamB : result.teamA, maps: result.maps, faceitUrl: result.faceitUrl,
  };
}

/** Finalistas oficiais (vencedores das semifinais 1 e 2), ou null enquanto a semi não tiver resultado. */
export function cj7Finalists(): { home: string | null; away: string | null } {
  return { home: cj7PlayoffSeries("semifinal1")?.winner ?? null, away: cj7PlayoffSeries("semifinal2")?.winner ?? null };
}

export function cj7Phase(matches = cj7Matches()) {
  const pending = matches.filter((m) => !m.result).length;
  if (pending > 0) return "Fase de grupos";
  return "Playoffs";
}

export function cj7RoundProgress(round: number) {
  return Standings.roundProgress(CJ7_GROUP_MATCHES, Results.matches, round, Results.officiallyClosedRounds);
}

type StatPlayer = { playerId: string; kills: number | null; deaths: number | null; assists: number | null; mvpRounds: number | null; hsPercent: number | null; adr: number | null; rating: number | null };
type StatMap = { name: string; rounds: number; players: StatPlayer[] };
type StatMatch = { matchId: string; round: number; teams?: string[]; maps: StatMap[] };
const S = stats as unknown as { roster: { id: string; nickname: string; team?: string; teamId: string; photo?: string }[]; matches: StatMatch[]; updatedAt: string; coverage: string };

export function cj7GlobalStats() {
  let rounds = 0, kills = 0, adrWeighted = 0, adrRounds = 0, maps = 0;
  const roster = new Map(S.roster.map((r) => [r.id, r]));
  const per = new Map<string, { kills: number; deaths: number; assists: number; mvpRounds: number; maps: number; hsW: number; hsKills: number; adrW: number; adrR: number; ratingSum: number; ratingN: number }>();
  for (const match of S.matches) {
    for (const map of match.maps) {
      maps++;
      rounds += map.rounds || 0;
      for (const p of map.players) {
        if (typeof p.kills === "number") kills += p.kills;
        if (typeof p.adr === "number") { adrWeighted += p.adr * map.rounds; adrRounds += map.rounds; }
        const member = roster.get(p.playerId);
        if (member?.team && match.teams && !match.teams.includes(member.team)) continue;
        const row = per.get(p.playerId) || { kills: 0, deaths: 0, assists: 0, mvpRounds: 0, maps: 0, hsW: 0, hsKills: 0, adrW: 0, adrR: 0, ratingSum: 0, ratingN: 0 };
        row.maps++;
        if (typeof p.kills === "number") row.kills += p.kills;
        if (typeof p.deaths === "number") row.deaths += p.deaths;
        if (typeof p.assists === "number") row.assists += p.assists;
        if (typeof p.mvpRounds === "number") row.mvpRounds += p.mvpRounds;
        if (typeof p.hsPercent === "number" && typeof p.kills === "number") { row.hsW += p.hsPercent * p.kills; row.hsKills += p.kills; }
        if (typeof p.adr === "number") { row.adrW += p.adr * map.rounds; row.adrR += map.rounds; }
        if (typeof p.rating === "number") { row.ratingSum += p.rating; row.ratingN++; }
        per.set(p.playerId, row);
      }
    }
  }
  const players = [...per.entries()].map(([id, r]) => ({
    id, nickname: roster.get(id)?.nickname || id, teamId: roster.get(id)?.teamId || "", photo: roster.get(id)?.photo,
    kills: r.kills, assists: r.assists, mvpRounds: r.mvpRounds, maps: r.maps,
    kd: r.deaths ? r.kills / r.deaths : null, hsPercent: r.hsKills ? r.hsW / r.hsKills : null,
    adr: r.adrR ? r.adrW / r.adrR : null, rating: r.ratingN ? r.ratingSum / r.ratingN : null,
  }));
  const top = <K extends "kills" | "assists" | "mvpRounds" | "kd" | "hsPercent" | "adr" | "rating">(k: K) => players.filter((p) => p[k] != null).sort((a, b) => (b[k] as number) - (a[k] as number))[0] || null;
  return {
    matches: S.matches.length, maps, rounds, kills,
    adr: adrRounds ? adrWeighted / adrRounds : null,
    lastRound: S.matches.reduce((m, x) => Math.max(m, x.round), 0),
    updatedAt: S.updatedAt, coverage: S.coverage,
    leaders: { kills: top("kills"), adr: top("adr"), rating: top("rating"), assists: top("assists"), kd: top("kd"), hsPercent: top("hsPercent"), mvpRounds: top("mvpRounds") },
  };
}
