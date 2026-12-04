/** Agrega mapas no padrão SiteStats. null permanece null: não vira zero. */

const PISTOL_ROUNDS = new Set([1, 13]);

export function asNumber(value) {
  if (value == null || value === "" || typeof value === "boolean") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function add(total, value) {
  const n = asNumber(value);
  if (total == null || n == null) return null;
  return total + n;
}

function blankCount() {
  return { total: 0, missing: false };
}

function countAdd(bucket, value) {
  const n = asNumber(value);
  if (n == null) bucket.missing = true;
  else bucket.total += n;
  return bucket;
}

function countValue(bucket) {
  return bucket.missing ? null : bucket.total;
}

function playerKey(player) {
  return String(player?.steamId || player?.name || "");
}

function feature(player, key) {
  const bag = player?.leoFeatures;
  if (bag && Object.prototype.hasOwnProperty.call(bag, key)) return asNumber(bag[key]);
  return null;
}

function contextSwing(player) {
  if (player?.leoFeatures && Object.prototype.hasOwnProperty.call(player.leoFeatures, "swing")) {
    return asNumber(player.leoFeatures.swing);
  }
  if (player?.contextStats && Object.prototype.hasOwnProperty.call(player.contextStats, "swing")) {
    return asNumber(player.contextStats.swing);
  }
  return null;
}

function ensurePlayer(map, player) {
  const id = playerKey(player);
  if (!id) return null;
  let row = map.get(id);
  if (!row) {
    row = {
      id,
      name: player.name || id,
      team: player.teamName || "",
      maps: 0,
      rounds: blankCount(),
      kills: blankCount(),
      deaths: blankCount(),
      assists: blankCount(),
      damage: blankCount(),
      kastRounds: blankCount(),
      firstKills: blankCount(),
      firstDeaths: blankCount(),
      tradeKills: blankCount(),
      tradeDeaths: blankCount(),
      clutchWins: blankCount(),
      clutchAttempts: blankCount(),
      ecoKills: blankCount(),
      ecoDeaths: blankCount(),
      ecoDamage: blankCount(),
      swingSum: blankCount(),
      swingRounds: blankCount(),
      ratingSum: 0,
      ratingRounds: 0,
      ratingMissing: false,
      byMap: [],
    };
    map.set(id, row);
  }
  if (player.name) row.name = player.name;
  if (player.teamName) row.team = player.teamName;
  return row;
}

export const MATCH_ROUNDS = {
  "53532e21-cdad-42ab-9d65-acabe3c08549": 1,
  "60e17d36-0e3a-40d2-af02-0cfee29302d5": 1,
  "7629a8de-427a-45fa-a883-d12cfcd9fd65": 1,
  "63325c77-038d-4523-9bed-fa8913b6ba0a": 2,
  "8f78f554-9ccb-4355-8047-de13dfea8364": 2,
  "e159c56d-af29-4e8b-bace-7a8ab0249c01": 2,
  "6e2591f3-3389-4ff8-8390-1e426e81ae91": 3,
  "d77157b1-7d59-42b5-9d16-29957c7a5bed": 3,
  "daf13184-ed64-41c5-848d-44d9b008515a": 3,
  "1f2c0a95-c6a2-443a-a31d-f0aabccdc5ae": 4,
  "4fbb9c20-a3a5-4a32-ab53-122bf20f32d3": 4,
  "e94efdd7-9e0d-4bd1-a25f-1e82c5949f66": 4,
  "777f2a37-f3ba-4e27-b6ff-af6420d47bf2": 5,
  "09bbe0be-bf52-4202-9027-a3b2672e388a": 5,
  "85f52785-8ee7-4d5c-a79b-7777f9fda77f": 5,
};

export function getMapRound(seed) {
  if (!seed) return null;
  if (seed.round) return Number(seed.round);
  const rawId = String(seed.matchId || seed.sourceFile || "");
  const cleanId = rawId.replace(/^1-/, "").replace(/-\d+-\d+\.dem.*$/, "");
  if (MATCH_ROUNDS[cleanId]) return MATCH_ROUNDS[cleanId];
  for (const [key, val] of Object.entries(MATCH_ROUNDS)) {
    if (rawId.includes(key) || cleanId.includes(key)) {
      return val;
    }
  }
  return null;
}

export function computePlayerEvolution(byMap) {
  if (!Array.isArray(byMap)) return [];
  const roundBuckets = new Map();

  for (const m of byMap) {
    const roundNum = getMapRound(m);
    if (!roundNum) continue;

    if (!roundBuckets.has(roundNum)) {
      roundBuckets.set(roundNum, {
        round: roundNum,
        maps: 0,
        ratingSum: 0,
        ratingMaps: 0,
        kills: 0,
        deaths: 0,
        damageSum: 0,
        roundsCount: 0,
      });
    }
    const b = roundBuckets.get(roundNum);
    b.maps += 1;
    if (m.rating != null) {
      b.ratingSum += m.rating;
      b.ratingMaps += 1;
    }
    if (m.kills != null) b.kills += m.kills;
    if (m.deaths != null) b.deaths += m.deaths;
    const rCount = m.rounds || 24;
    if (m.adr != null) {
      b.damageSum += m.adr * rCount;
      b.roundsCount += rCount;
    }
  }

  const sortedRounds = [...roundBuckets.keys()].sort((a, b) => a - b);
  let cumRatingSum = 0;
  let cumRatingMaps = 0;
  let cumKills = 0;
  let cumDeaths = 0;
  let cumDamage = 0;
  let cumRounds = 0;

  return sortedRounds.map((rnd) => {
    const b = roundBuckets.get(rnd);
    cumRatingSum += b.ratingSum;
    cumRatingMaps += b.ratingMaps;
    cumKills += b.kills;
    cumDeaths += b.deaths;
    cumDamage += b.damageSum;
    cumRounds += b.roundsCount;

    return {
      round: rnd,
      label: `R${rnd}`,
      maps: b.maps,
      roundRating: b.ratingMaps > 0 ? b.ratingSum / b.ratingMaps : null,
      cumulativeRating: cumRatingMaps > 0 ? cumRatingSum / cumRatingMaps : null,
      roundKd: b.deaths > 0 ? b.kills / b.deaths : b.kills,
      cumulativeKd: cumDeaths > 0 ? cumKills / cumDeaths : cumKills,
      roundAdr: b.roundsCount > 0 ? b.damageSum / b.roundsCount : null,
      cumulativeAdr: cumRounds > 0 ? cumDamage / cumRounds : null,
      kills: b.kills,
      deaths: b.deaths,
    };
  });
}

function finishPlayer(row) {
  const rounds = countValue(row.rounds);
  const kills = countValue(row.kills);
  const deaths = countValue(row.deaths);
  const swingRounds = countValue(row.swingRounds);
  return {
    id: row.id,
    name: row.name,
    team: row.team,
    maps: row.maps,
    rounds,
    kills,
    deaths,
    assists: countValue(row.assists),
    damage: countValue(row.damage),
    kd: kills == null || deaths == null ? null : (deaths === 0 ? null : kills / deaths),
    adr: rounds == null || countValue(row.damage) == null || rounds === 0 ? null : countValue(row.damage) / rounds,
    kast: rounds == null || countValue(row.kastRounds) == null || rounds === 0 ? null : (countValue(row.kastRounds) / rounds) * 100,
    firstKills: countValue(row.firstKills),
    firstDeaths: countValue(row.firstDeaths),
    tradeKills: countValue(row.tradeKills),
    tradeDeaths: countValue(row.tradeDeaths),
    clutchWins: countValue(row.clutchWins),
    clutchAttempts: countValue(row.clutchAttempts),
    ecoKills: countValue(row.ecoKills),
    ecoDeaths: countValue(row.ecoDeaths),
    ecoDamage: countValue(row.ecoDamage),
    swing: swingRounds == null || countValue(row.swingSum) == null || swingRounds === 0 ? null : countValue(row.swingSum) / swingRounds,
    rating: row.ratingMissing || row.ratingRounds === 0 ? null : row.ratingSum / row.ratingRounds,
    byMap: row.byMap,
    evolution: computePlayerEvolution(row.byMap),
  };
}

function mapMeta(seed) {
  return {
    sourceFile: String(seed.sourceFile || ""),
    matchId: String(seed.matchId || seed.sourceFile || ""),
    map: seed.map || "—",
    date: seed.date || null,
    teamA: seed.teamA?.name || "—",
    teamB: seed.teamB?.name || "—",
    scoreA: asNumber(seed.teamA?.score),
    scoreB: asNumber(seed.teamB?.score),
    winner: seed.winner || null,
    rounds: asNumber(seed.rounds),
  };
}

function utilityTotals(maps) {
  const byPlayer = new Map();
  let any = false;
  for (const map of maps) {
    const throws = map?.utilities?.throws;
    const damages = map?.utilities?.damages;
    if (!Array.isArray(throws) && !Array.isArray(damages)) continue;
    any = true;
    for (const item of Array.isArray(throws) ? throws : []) {
      const id = String(item.playerId || item.player || "");
      if (!id) continue;
      const row = byPlayer.get(id) || { id, name: item.player || id, team: item.team || "", throws: blankCount(), damage: blankCount() };
      row.name = item.player || row.name;
      row.team = item.team || row.team;
      countAdd(row.throws, 1);
      byPlayer.set(id, row);
    }
    for (const item of Array.isArray(damages) ? damages : []) {
      const id = String(item.playerId || item.player || "");
      if (!id) continue;
      const row = byPlayer.get(id) || { id, name: item.player || id, team: item.team || "", throws: blankCount(), damage: blankCount() };
      row.name = item.player || row.name;
      countAdd(row.damage, item.damage);
      byPlayer.set(id, row);
    }
  }
  if (!any) return null;
  return [...byPlayer.values()]
    .map((row) => ({ id: row.id, name: row.name, team: row.team, throws: countValue(row.throws), damage: countValue(row.damage) }))
    .sort((a, b) => (b.throws ?? -1) - (a.throws ?? -1) || a.name.localeCompare(b.name, "pt-BR"));
}

function pistolRows(maps, names) {
  const totals = new Map();
  let any = false;
  for (const map of maps) {
    const events = map?.weaponKillEvents;
    if (!Array.isArray(events)) continue;
    any = true;
    for (const event of events) {
      const round = asNumber(event.roundNumber);
      if (round == null || !PISTOL_ROUNDS.has(round)) continue;
      const id = String(event.steamId || "");
      if (!id) continue;
      const row = totals.get(id) || { id, name: names.get(id) || event.playerName || id, kills: blankCount() };
      countAdd(row.kills, 1);
      totals.set(id, row);
    }
  }
  if (!any) return null;
  return [...totals.values()]
    .map((row) => ({ id: row.id, name: row.name, kills: countValue(row.kills) }))
    .sort((a, b) => (b.kills ?? -1) - (a.kills ?? -1) || a.name.localeCompare(b.name, "pt-BR"));
}

export function parseIngest(body) {
  if (!body || body.schema !== "sitestats-map-v58" || !body.seed || typeof body.seed !== "object" || Array.isArray(body.seed)) {
    return { ok: false, error: "Corpo fora do padrão sitestats-map-v58." };
  }
  const sourceFile = body.seed.sourceFile;
  if (typeof sourceFile !== "string" || sourceFile.length < 3 || sourceFile.length > 300 || /[\u0000-\u001f\\/]/.test(sourceFile)) {
    return { ok: false, error: "sourceFile inválido." };
  }
  if (!Array.isArray(body.seed.players)) return { ok: false, error: "seed.players ausente." };
  const details = body.details == null ? null : body.details;
  if (details != null && (typeof details !== "object" || Array.isArray(details))) {
    return { ok: false, error: "details inválido." };
  }
  if (details?.sourceFile && details.sourceFile !== sourceFile) {
    return { ok: false, error: "details.sourceFile diferente do seed." };
  }
  return { ok: true, sourceFile, seed: body.seed, details };
}

export function overlayMaps(seedMaps, remoteMaps) {
  const seed = Array.isArray(seedMaps) ? seedMaps : [];
  const remote = Array.isArray(remoteMaps) ? remoteMaps : [];
  const keyOf = (map) => (map && typeof map.sourceFile === "string" ? map.sourceFile : "");
  const bySource = new Map();
  for (const map of seed) {
    const key = keyOf(map);
    if (key) bySource.set(key, map);
  }
  for (const map of remote) {
    const key = keyOf(map);
    if (key) bySource.set(key, map);
  }
  const ordered = [];
  const seen = new Set();
  for (const map of [...seed, ...remote]) {
    const key = keyOf(map);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ordered.push(bySource.get(key));
  }
  return ordered;
}

export function buildBoard(rawMaps) {
  const maps = (Array.isArray(rawMaps) ? rawMaps : []).filter((map) => map && typeof map === "object");
  const players = new Map();
  const names = new Map();
  const weapons = new Map();
  const teams = new Map();
  const series = new Map();
  const standings = new Map();
  const extractionVersions = new Set();
  let missingContext = false;

  const mapRows = maps.map((seed) => {
    const meta = mapMeta(seed);
    const coverage = seed.leoFeatureCoverage;
    if (coverage?.extractionVersion) extractionVersions.add(String(coverage.extractionVersion));
    if (coverage?.missing === true) missingContext = true;
    for (const player of Array.isArray(seed.players) ? seed.players : []) {
      const row = ensurePlayer(players, player);
      if (!row) continue;
      names.set(row.id, row.name);
      row.maps += 1;
      const rounds = player.leoFeatures && Object.prototype.hasOwnProperty.call(player.leoFeatures, "rounds")
        ? asNumber(player.leoFeatures.rounds)
        : meta.rounds;
      countAdd(row.rounds, rounds);
      countAdd(row.kills, player.kills);
      countAdd(row.deaths, player.deaths);
      countAdd(row.assists, player.assists);
      countAdd(row.damage, player.healthDamage);
      countAdd(row.kastRounds, player.kastRounds);
      countAdd(row.firstKills, player.firstKills);
      countAdd(row.firstDeaths, player.firstDeaths);
      countAdd(row.tradeKills, player.tradeKills);
      countAdd(row.tradeDeaths, player.tradeDeaths);
      countAdd(row.clutchWins, player.clutchWins);
      countAdd(row.clutchAttempts, player.clutchAttempts);
      countAdd(row.ecoKills, feature(player, "ecoKills"));
      countAdd(row.ecoDeaths, feature(player, "ecoDeaths"));
      countAdd(row.ecoDamage, feature(player, "ecoDamage"));
      const swing = contextSwing(player);
      countAdd(row.swingSum, swing == null || rounds == null ? null : swing * rounds);
      countAdd(row.swingRounds, swing == null ? null : rounds);
      const rating = asNumber(player.rating);
      if (rating == null || rounds == null) row.ratingMissing = true;
      else {
        row.ratingSum += rating * rounds;
        row.ratingRounds += rounds;
      }
      row.byMap.push({
        sourceFile: meta.sourceFile,
        map: meta.map,
        matchId: meta.matchId,
        rounds: meta.rounds,
        rating: asNumber(player.rating),
        kills: asNumber(player.kills),
        deaths: asNumber(player.deaths),
        adr: asNumber(player.analyzerAdr),
        swing,
        ecoKills: feature(player, "ecoKills"),
        sideDamage: sideDamage(seed, row.id),
      });
    }
    for (const kill of Array.isArray(seed.weaponKills) ? seed.weaponKills : []) {
      const id = String(kill.steamId || "");
      const weapon = String(kill.weapon || "");
      if (!id || !weapon) continue;
      const key = `${id}\t${weapon}`;
      const row = weapons.get(key) || { id, name: names.get(id) || id, weapon, kills: blankCount() };
      countAdd(row.kills, kill.kills);
      weapons.set(key, row);
    }
    for (const side of [meta.teamA, meta.teamB]) {
      if (!side || side === "—") continue;
      const row = teams.get(side) || { name: side, maps: 0, roundsFor: blankCount(), roundsAgainst: blankCount(), mapWins: 0 };
      row.maps += 1;
      const own = side === meta.teamA ? meta.scoreA : meta.scoreB;
      const opp = side === meta.teamA ? meta.scoreB : meta.scoreA;
      countAdd(row.roundsFor, own);
      countAdd(row.roundsAgainst, opp);
      if (meta.winner === side) row.mapWins += 1;
      teams.set(side, row);
      const standing = standings.get(side) || { team: side, points: 0, maps: 0, wins: 0, roundsFor: blankCount(), roundsAgainst: blankCount() };
      standing.maps += 1;
      if (meta.winner === side) {
        standing.points += 1;
        standing.wins += 1;
      }
      countAdd(standing.roundsFor, own);
      countAdd(standing.roundsAgainst, opp);
      standings.set(side, standing);
    }
    const seriesRow = series.get(meta.matchId) || { matchId: meta.matchId, teamA: meta.teamA, teamB: meta.teamB, maps: [] };
    seriesRow.maps.push({ sourceFile: meta.sourceFile, map: meta.map, scoreA: meta.scoreA, scoreB: meta.scoreB, winner: meta.winner });
    series.set(meta.matchId, seriesRow);
    return {
      ...meta,
      players: (Array.isArray(seed.players) ? seed.players : []).map((player) => ({
        id: playerKey(player),
        name: player.name || playerKey(player),
        team: player.teamName || "",
        rating: asNumber(player.rating),
        kills: asNumber(player.kills),
        deaths: asNumber(player.deaths),
        adr: asNumber(player.analyzerAdr),
        swing: contextSwing(player),
        ecoKills: feature(player, "ecoKills"),
      })),
      openings: Array.isArray(seed.openingRounds) ? seed.openingRounds.map((round) => ({
        round: asNumber(round.roundNumber),
        killer: round.firstKillName || null,
        victim: round.firstDeathName || null,
        winner: round.winnerName || null,
      })) : null,
      killSpots: Array.isArray(seed.killSpots) ? seed.killSpots.length : null,
      deathSpots: Array.isArray(seed.deathSpots) ? seed.deathSpots.length : null,
    };
  });

  const ranking = [...players.values()].map(finishPlayer).sort((a, b) => {
    if (a.rating == null && b.rating == null) return a.name.localeCompare(b.name, "pt-BR");
    if (a.rating == null) return 1;
    if (b.rating == null) return -1;
    return b.rating - a.rating || a.name.localeCompare(b.name, "pt-BR");
  });

  return {
    rawMaps: maps,
    mapCount: maps.length,
    missingContext,
    extractionVersions: [...extractionVersions],
    ranking,
    teams: [...teams.values()].map((row) => ({
      name: row.name,
      maps: row.maps,
      mapWins: row.mapWins,
      roundsFor: countValue(row.roundsFor),
      roundsAgainst: countValue(row.roundsAgainst),
    })).sort((a, b) => b.mapWins - a.mapWins || a.name.localeCompare(b.name, "pt-BR")),
    weapons: [...weapons.values()].map((row) => ({ ...row, name: names.get(row.id) || row.name, kills: countValue(row.kills) }))
      .sort((a, b) => (b.kills ?? -1) - (a.kills ?? -1) || a.weapon.localeCompare(b.weapon, "pt-BR")),
    pistol: pistolRows(maps, names),
    standings: [...standings.values()].map((row) => ({
      team: row.team,
      points: row.points,
      maps: row.maps,
      wins: row.wins,
      roundsFor: countValue(row.roundsFor),
      roundsAgainst: countValue(row.roundsAgainst),
      roundDiff: countValue(row.roundsFor) == null || countValue(row.roundsAgainst) == null ? null : countValue(row.roundsFor) - countValue(row.roundsAgainst),
    })).sort((a, b) => b.points - a.points || (b.roundDiff ?? -999) - (a.roundDiff ?? -999) || a.team.localeCompare(b.team, "pt-BR")),
    matches: [...series.values()],
    utilities: utilityTotals(maps),
    maps: mapRows,
  };
}

function sideDamage(seed, id) {
  const sides = seed?.sideStats;
  if (!sides || typeof sides !== "object") return null;
  let total = 0;
  let seen = false;
  for (const side of Object.values(sides)) {
    const players = side?.players;
    if (!Array.isArray(players)) continue;
    const found = players.find((player) => String(player.steamId) === id);
    if (!found) continue;
    seen = true;
    if (!Object.prototype.hasOwnProperty.call(found, "healthDamage")) return null;
    const damage = asNumber(found.healthDamage);
    if (damage == null) return null;
    total += damage;
  }
  return seen ? total : null;
}
