// Projeção do simulador. Pontos: 2 pela vitória da série, 1 pelo empate.
// Sem placar, o palpite soma pontos e fica fora do confronto direto e do saldo.
// Com os dois mapas preenchidos, esse placar entra nos dois critérios.
// Se eles não separam o bloco, a ordem fica pendente para a simulação.
import {
  CJ7_GROUP_MATCHES,
  CJ7_ROUND_LABELS,
  CJ7_TEAMS,
  emptyPickem,
  projectedFinal,
  teamName,
} from "../../../modules/pickem-core.mjs";

export const SIMULATOR_STORAGE_KEY = "cj7-simulador-classificacao";
export const SIMULATOR_STORAGE_VERSION = 1;
export const SIMULATOR_SHARE_URL = "https://www.copajunge.games/simulador?season=COPA_JUNGE_7";
const INDEFINITE = "classificado indefinido";

export function emptySimulation() {
  return { v: SIMULATOR_STORAGE_VERSION, group: {}, scores: {}, ties: [], semis: {}, champion: null };
}

export function playedMaps(maps) {
  if (!Array.isArray(maps) || maps.length !== 2) return null;
  const clean = [];
  for (const map of maps) {
    const teamAScore = map?.teamAScore;
    const teamBScore = map?.teamBScore;
    if (!Number.isInteger(teamAScore) || !Number.isInteger(teamBScore)) return null;
    if (teamAScore < 0 || teamBScore < 0 || teamAScore > 30 || teamBScore > 30 || teamAScore === teamBScore) return null;
    clean.push({ teamAScore, teamBScore });
  }
  return clean;
}

function winnerOfSeries(match, series) {
  if (series.home === series.away) return "draw";
  return series.home > series.away ? match.home : match.away;
}

function usableMaps(maps) {
  if (!Array.isArray(maps) || maps.length === 0) return null;
  const clean = [];
  for (const map of maps) {
    if (!map || !Number.isInteger(map.teamAScore) || !Number.isInteger(map.teamBScore) || map.teamAScore === map.teamBScore) return null;
    const item = { teamAScore: map.teamAScore, teamBScore: map.teamBScore };
    if (typeof map.name === "string" && map.name) item.name = map.name;
    clean.push(item);
  }
  return clean;
}

export function officialMapFromRegistry(registry, matches = CJ7_GROUP_MATCHES) {
  const official = {};
  for (const match of matches) {
    const result = registry?.resultForFixture?.(match);
    if (!result) continue;
    const score = registry.seriesScore?.(result);
    if (!score || !Number.isInteger(score.teamA) || !Number.isInteger(score.teamB)) continue;
    const winner = score.teamA === score.teamB
      ? "draw"
      : score.teamA > score.teamB ? result.teamA : result.teamB;
    if (winner !== "draw" && winner !== match.home && winner !== match.away) continue;
    const entry = { winner, scoreLabel: `${score.teamA}–${score.teamB}` };
    const maps = usableMaps(result.maps);
    if (maps) entry.maps = maps;
    official[match.id] = entry;
  }
  return official;
}

export function firstOpenRound(official) {
  const match = CJ7_GROUP_MATCHES.find(item => !official?.[item.id]);
  return match ? match.round : null;
}

function isOpenGuess(match, winner) {
  return winner === match.home || winner === match.away || winner === "draw";
}

function pairKey(a, b) {
  return [a, b].sort().join("|");
}

function sameTeamSet(candidate, expected) {
  if (!Array.isArray(candidate) || candidate.length !== expected.length || new Set(candidate).size !== candidate.length) return false;
  const left = [...candidate].sort();
  const right = [...expected].sort();
  return left.every((id, index) => id === right[index]);
}

function matchingTieOrder(tieOrders, points, teamIds) {
  if (!Array.isArray(tieOrders)) return null;
  const saved = tieOrders.find(item => item?.points === points && sameTeamSet(item.teams, teamIds));
  return saved ? [...saved.teams] : null;
}

function seriesFromWinner(winner, home, away) {
  if (winner === "draw") return { home: 1, away: 1 };
  if (winner === home) return { home: 2, away: 0 };
  if (winner === away) return { home: 0, away: 2 };
  return null;
}

function seriesFromMaps(maps) {
  return maps.reduce((score, map) => {
    if (map.teamAScore > map.teamBScore) score.home++;
    else score.away++;
    score.rd += map.teamAScore - map.teamBScore;
    return score;
  }, { home: 0, away: 0, rd: 0 });
}

function blankRow(team) {
  return {
    ...team,
    wins: 0,
    draws: 0,
    losses: 0,
    points: 0,
    roundDiff: 0,
    rdKnown: false,
    played: 0,
    headToHeadPoints: null,
  };
}

function recordSeries(rows, h2h, match, homePoints, awayPoints, officialRd) {
  const home = rows.get(match.home);
  const away = rows.get(match.away);
  home.points += homePoints;
  away.points += awayPoints;
  home.played++;
  away.played++;
  if (homePoints > awayPoints) {
    home.wins++;
    away.losses++;
  } else if (awayPoints > homePoints) {
    away.wins++;
    home.losses++;
  } else {
    home.draws++;
    away.draws++;
  }
  if (officialRd == null) return;
  home.rdKnown = true;
  away.rdKnown = true;
  home.roundDiff += officialRd;
  away.roundDiff -= officialRd;
  const key = pairKey(match.home, match.away);
  const [idA, idB] = key.split("|");
  const entry = h2h.get(key) || { idA, idB, pointsA: 0, pointsB: 0 };
  if (match.home === idA) {
    entry.pointsA += homePoints;
    entry.pointsB += awayPoints;
  } else {
    entry.pointsA += awayPoints;
    entry.pointsB += homePoints;
  }
  h2h.set(key, entry);
}

function allPairsPlayed(ids, h2h) {
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (!h2h.has(pairKey(ids[i], ids[j]))) return false;
    }
  }
  return ids.length > 1;
}

function headToHeadPoints(id, ids, h2h) {
  const mates = new Set(ids);
  let total = 0;
  for (const entry of h2h.values()) {
    if (entry.idA === id && mates.has(entry.idB)) total += entry.pointsA;
    else if (entry.idB === id && mates.has(entry.idA)) total += entry.pointsB;
  }
  return total;
}

function finishTied(tied, tieOrders, appliedTies) {
  if (tied.length === 1) return [{ ...tied[0], tieStatus: "none", tieSource: "official", tieCriterion: null }];
  const ids = tied.map(row => row.id);
  const saved = matchingTieOrder(tieOrders, tied[0].points, ids);
  if (!saved) {
    const teamIndex = new Map(CJ7_TEAMS.map((team, index) => [team.id, index]));
    return [...tied]
      .sort((a, b) => teamIndex.get(a.id) - teamIndex.get(b.id))
      .map(row => ({ ...row, tieStatus: "pending", tieSource: "pending", tieCriterion: null }));
  }
  appliedTies.push({ points: tied[0].points, teams: saved });
  const byId = new Map(tied.map(row => [row.id, row]));
  return saved.map(id => ({ ...byId.get(id), tieStatus: "simulation", tieSource: "simulation", tieCriterion: null }));
}

function orderPointBucket(bucket, h2h, tieOrders, appliedTies) {
  const byWins = new Map();
  for (const row of bucket) {
    const list = byWins.get(row.wins) || [];
    list.push(row);
    byWins.set(row.wins, list);
  }
  const orderedWins = [...byWins.entries()].sort((a, b) => b[0] - a[0]);
  const ordered = [];

  for (const [, winGroup] of orderedWins) {
    if (winGroup.length === 1) {
      const tieCriterion = bucket.length > 1 ? "wins" : null;
      ordered.push({ ...winGroup[0], tieStatus: "none", tieSource: "official", tieCriterion });
      continue;
    }
    const ids = winGroup.map(row => row.id);
    const direct = allPairsPlayed(ids, h2h);
    const annotated = winGroup.map(row => ({
      ...row,
      headToHeadPoints: direct ? headToHeadPoints(row.id, ids, h2h) : null,
    }));
    const clusters = new Map();
    for (const row of annotated) {
      const key = direct ? String(row.headToHeadPoints) : "all";
      if (!clusters.has(key)) clusters.set(key, []);
      clusters.get(key).push(row);
    }
    const orderedClusters = [...clusters.entries()].sort((a, b) => {
      if (!direct) return 0;
      return Number(b[0]) - Number(a[0]);
    });
    for (const [, group] of orderedClusters) {
      if (group.length === 1) {
        const tieCriterion = direct && winGroup.length > 1 ? "h2h" : "wins";
        ordered.push({ ...group[0], tieStatus: "none", tieSource: "official", tieCriterion });
        continue;
      }
      if (group.every(row => row.rdKnown)) {
        const byRd = new Map();
        for (const row of group) {
          const key = String(row.roundDiff);
          if (!byRd.has(key)) byRd.set(key, []);
          byRd.get(key).push(row);
        }
        const rdGroups = [...byRd.entries()].sort((a, b) => Number(b[0]) - Number(a[0]));
        for (const [, tied] of rdGroups) {
          if (tied.length === 1) ordered.push({ ...tied[0], tieStatus: "none", tieSource: "official", tieCriterion: "rd" });
          else ordered.push(...finishTied(tied, tieOrders, appliedTies));
        }
        continue;
      }
      ordered.push(...finishTied(group, tieOrders, appliedTies));
    }
  }
  return ordered;
}

function assignPositions(rows) {
  let position = 1;
  for (let index = 0; index < rows.length;) {
    let end = index;
    if (rows[index].tieStatus === "pending") {
      while (
        end + 1 < rows.length
        && rows[end + 1].tieStatus === "pending"
        && rows[end + 1].points === rows[index].points
      ) end++;
    }
    const positionEnd = position + end - index;
    const label = positionEnd === position ? `${position}º` : `${position}º–${positionEnd}º`;
    const crossesCutoff = position <= 4 && positionEnd > 4;
    for (let cursor = index; cursor <= end; cursor++) {
      const qualifies = positionEnd <= 4 ? "in" : positionStartSafe(position) > 4 ? "out" : "indefinite";
      rows[cursor].positionStart = position;
      rows[cursor].positionEnd = positionEnd;
      rows[cursor].positionLabel = label;
      rows[cursor].qualifies = qualifies;
      rows[cursor].crossesCutoff = crossesCutoff;
      if (!rows[cursor].rdKnown) rows[cursor].roundDiff = null;
    }
    position = positionEnd + 1;
    index = end + 1;
  }
  return rows;
}

function positionStartSafe(position) {
  return position;
}

function blocksFrom(rows, status) {
  const blocks = [];
  for (let index = 0; index < rows.length;) {
    const row = rows[index];
    if (row.tieStatus !== status) {
      index++;
      continue;
    }
    let end = index;
    while (end + 1 < rows.length && rows[end + 1].tieStatus === status && rows[end + 1].points === row.points) end++;
    blocks.push({
      points: row.points,
      teamIds: rows.slice(index, end + 1).map(item => item.id),
      positionLabel: row.positionLabel,
      crossesCutoff: row.crossesCutoff,
    });
    index = end + 1;
  }
  return blocks;
}

function teamAt(rows, rank) {
  return rows.find(row => row.positionStart === rank && row.positionEnd === rank) || null;
}

function buildStandings(group, official, tieOrders, appliedTies, simulated = {}) {
  const rows = new Map(CJ7_TEAMS.map(team => [team.id, blankRow(team)]));
  const h2h = new Map();
  for (const match of CJ7_GROUP_MATCHES) {
    const officialEntry = official[match.id];
    const winner = officialEntry?.winner || group[match.id];
    if (!winner) continue;
    const maps = usableMaps(officialEntry?.maps) || (!officialEntry && simulated[match.id]);
    if (maps) {
      const series = seriesFromMaps(maps);
      recordSeries(rows, h2h, match, series.home, series.away, series.rd);
      continue;
    }
    const series = seriesFromWinner(winner, match.home, match.away);
    if (!series) continue;
    recordSeries(rows, h2h, match, series.home, series.away, null);
  }
  const buckets = new Map();
  for (const row of rows.values()) {
    if (!buckets.has(row.points)) buckets.set(row.points, []);
    buckets.get(row.points).push(row);
  }
  const ordered = [...buckets.entries()]
    .sort((a, b) => b[0] - a[0])
    .flatMap(([, bucket]) => orderPointBucket(bucket, h2h, tieOrders, appliedTies));
  return assignPositions(ordered);
}

function sideName(team) {
  return team ? team.name : INDEFINITE;
}

export function projectSimulation(stored, official = {}) {
  const group = {};
  const simulated = {};
  const discarded = [];
  for (const match of CJ7_GROUP_MATCHES) {
    const officialPick = official[match.id]?.winner || null;
    const guess = stored?.group?.[match.id];
    const maps = playedMaps(stored?.scores?.[match.id]);
    if (officialPick) {
      group[match.id] = officialPick;
      if (guess || maps) discarded.push(match.id);
      continue;
    }
    if (maps) {
      simulated[match.id] = maps;
      group[match.id] = winnerOfSeries(match, seriesFromMaps(maps));
      continue;
    }
    if (isOpenGuess(match, guess)) group[match.id] = guess;
  }

  const appliedTies = [];
  const standings = buildStandings(group, official, stored?.ties, appliedTies, simulated);
  const pendingTies = blocksFrom(standings, "pending");
  const simulationTies = blocksFrom(standings, "simulation");
  const second = teamAt(standings, 2);
  const third = teamAt(standings, 3);
  const first = teamAt(standings, 1);
  const fourth = teamAt(standings, 4);
  const semis = [
    { id: "semifinal1", label: "Semifinal 1", place: "2º x 3º", home: second?.id || null, away: third?.id || null, homeName: sideName(second), awayName: sideName(third) },
    { id: "semifinal2", label: "Semifinal 2", place: "1º x 4º", home: first?.id || null, away: fourth?.id || null, homeName: sideName(first), awayName: sideName(fourth) },
  ];
  const semisPicks = {};
  for (const match of semis) {
    if (!match.home || !match.away) continue;
    const winner = stored?.semis?.[match.id];
    if (winner === match.home || winner === match.away) semisPicks[match.id] = winner;
  }
  const playoffPicks = emptyPickem();
  playoffPicks.playoffs.semifinal1 = semisPicks.semifinal1 || null;
  playoffPicks.playoffs.semifinal2 = semisPicks.semifinal2 || null;
  const finalPair = projectedFinal(playoffPicks);
  const champion = finalPair && (stored?.champion === finalPair.home || stored?.champion === finalPair.away)
    ? stored.champion
    : null;

  const rounds = CJ7_ROUND_LABELS.map((label, index) => {
    const round = index + 1;
    const matches = CJ7_GROUP_MATCHES.filter(item => item.round === round).map(match => ({
      ...match,
      official: official[match.id] || null,
      pick: group[match.id] || null,
      scores: simulated[match.id] || null,
      locked: Boolean(official[match.id]),
    }));
    return { round, label, official: matches.every(match => match.locked), matches };
  });

  return {
    group,
    discarded,
    standings,
    pendingTies,
    simulationTies,
    appliedTies,
    semis,
    semisPicks,
    finalMatch: finalPair ? { home: finalPair.home, away: finalPair.away } : null,
    champion,
    firstOpenRound: firstOpenRound(official),
    rounds,
  };
}

export function persistable(stored, official = {}) {
  const view = projectSimulation(stored, official);
  const group = {};
  const scores = {};
  for (const match of CJ7_GROUP_MATCHES) {
    if (official[match.id]) continue;
    const winner = view.group[match.id];
    if (winner) group[match.id] = winner;
    const round = view.rounds.find(item => item.round === match.round);
    const maps = round?.matches.find(item => item.id === match.id)?.scores;
    if (maps) scores[match.id] = maps.map(item => ({ teamAScore: item.teamAScore, teamBScore: item.teamBScore }));
  }
  return {
    v: SIMULATOR_STORAGE_VERSION,
    group,
    scores,
    ties: view.appliedTies.map(item => ({ points: item.points, teams: [...item.teams] })),
    semis: { ...view.semisPicks },
    champion: view.champion,
  };
}

const PICK_ROUNDS = new Set([3, 4, 5]);

export function seriesStatus(group) {
  const series = CJ7_GROUP_MATCHES.filter(match => PICK_ROUNDS.has(match.round));
  const defined = series.filter(match => group?.[match.id]).length;
  if (defined === 0) return "Nenhuma série definida nas rodadas abertas.";
  if (defined === series.length) return "Projeção completa.";
  return `${defined} de ${series.length} séries definidas.`;
}

export function lockAnnouncement(discarded) {
  const rounds = [];
  for (const id of discarded || []) {
    const match = CJ7_GROUP_MATCHES.find(item => item.id === id);
    if (match && match.round >= 3 && !rounds.includes(match.round)) rounds.push(match.round);
  }
  rounds.sort((a, b) => a - b);
  return rounds
    .map(round => `A rodada ${round} entrou com o resultado oficial. O palpite dessa rodada foi substituído.`)
    .join(" ");
}

export function shareSearch(stored, official = {}, origin = "https://www.copajunge.games") {
  const saved = persistable(stored, official);
  const slots = CJ7_GROUP_MATCHES
    .filter(match => PICK_ROUNDS.has(match.round))
    .map(match => `${match.id}:${saved.group[match.id] || "-"}`);
  const orders = saved.ties.map(item => `${item.points}:${item.teams.join(".")}`);
  const plates = Object.entries(saved.scores || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, maps]) => `${id}:${maps.map(map => `${map.teamAScore}-${map.teamBScore}`).join(".")}`);
  const params = new URLSearchParams();
  params.set("season", "COPA_JUNGE_7");
  params.set("g", slots.join(","));
  if (orders.length) params.set("o", orders.join(","));
  if (plates.length) params.set("m", plates.join(","));
  const base = String(origin || "https://www.copajunge.games").replace(/\/$/, "");
  return `${base}/simulador?${params.toString()}`;
}

export function simulationFromSearch(params) {
  const read = key => {
    if (params && typeof params.get === "function") return params.get(key) || "";
    if (params && typeof params === "object" && params[key] != null) return String(params[key]);
    return "";
  };
  const group = {};
  for (const piece of read("g").split(",")) {
    const splitAt = piece.indexOf(":");
    if (splitAt < 1) continue;
    const id = piece.slice(0, splitAt);
    const winner = piece.slice(splitAt + 1);
    if (winner && winner !== "-") group[id] = winner;
  }
  const scores = {};
  for (const piece of read("m").split(",")) {
    const splitAt = piece.indexOf(":");
    if (splitAt < 1) continue;
    const id = piece.slice(0, splitAt);
    const maps = playedMaps(piece.slice(splitAt + 1).split(".").map(pair => {
      const [teamAScore, teamBScore] = pair.split("-").map(Number);
      return { teamAScore, teamBScore };
    }));
    if (maps) scores[id] = maps;
  }
  const ties = [];
  for (const piece of read("o").split(",")) {
    const splitAt = piece.indexOf(":");
    if (splitAt < 1) continue;
    const points = Number(piece.slice(0, splitAt));
    const teams = piece.slice(splitAt + 1).split(".").filter(Boolean);
    if (Number.isInteger(points) && teams.length > 1) ties.push({ points, teams });
  }
  return { v: SIMULATOR_STORAGE_VERSION, group, scores, ties, semis: {}, champion: null };
}

export function shareText(view, url = SIMULATOR_SHARE_URL) {
  const lines = ["Simulador · CJ7", ""];
  let cutoffAt = -1;
  view.standings.forEach((row, index) => {
    if (row.crossesCutoff && (index === 0 || !view.standings[index - 1].crossesCutoff)) {
      lines.push("— corte para os playoffs neste empate —");
      cutoffAt = index;
    }
    const rd = row.rdKnown && row.roundDiff != null ? ` · RD ${row.roundDiff > 0 ? `+${row.roundDiff}` : row.roundDiff}` : "";
    const note = row.qualifies === "indefinite" ? " · classificado indefinido" : row.tieSource === "simulation" ? " · ordem da simulação" : "";
    lines.push(`${row.positionLabel} ${row.name} — ${row.points} pts${rd}${note}`);
    if (cutoffAt < 0 && row.positionEnd === 4 && row.qualifies === "in") {
      lines.push("— corte para os playoffs —");
      cutoffAt = index;
    }
  });
  lines.push("");
  for (const match of view.semis) {
    const winner = view.semisPicks[match.id];
    const pairing = `${match.homeName} x ${match.awayName}`;
    lines.push(winner ? `${match.label} (${match.place}): ${pairing} · ${teamName(winner)}` : `${match.label} (${match.place}): ${pairing}`);
  }
  if (view.finalMatch) lines.push(`Final: ${teamName(view.finalMatch.home)} x ${teamName(view.finalMatch.away)}`);
  if (view.champion) lines.push(`Campeão: ${teamName(view.champion)}`);
  lines.push("", "Projeção separada do Pick'em oficial. Ordem escolhida no empate é só da simulação.", url);
  return lines.join("\n");
}
