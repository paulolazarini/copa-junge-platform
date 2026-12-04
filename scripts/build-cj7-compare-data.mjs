import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const seed = JSON.parse(readFileSync(path.join(rootDir, 'public/data/rating-leo-seed.json'), 'utf8'));
const f3 = JSON.parse(readFileSync(path.join(rootDir, 'public/data/fantasy-cj7-v3.json'), 'utf8'));
const identitiesPath = existsSync(path.join(rootDir, 'data/player-identities.json'))
  ? path.join(rootDir, 'data/player-identities.json')
  : path.join(rootDir, 'public/data/player-identities.json');
const identities = JSON.parse(readFileSync(identitiesPath, 'utf8'));
const demo = JSON.parse(readFileSync(path.join(rootDir, 'data/cj7-demo-stats.json'), 'utf8'));

const potMap = {};
f3.players.forEach(p => {
  potMap[p.nickname.toLowerCase()] = p.pot;
});

const s2n = {};
identities.identities.forEach(item => {
  s2n[String(item.steamId64)] = item.displayName;
});

// Map name normalizer (de_anubis -> Anubis, etc.)
const formatMap = (raw) => {
  if (!raw) return 'Mapa';
  const clean = raw.replace(/^de_/, '');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};

// Aggregate player stats from all 30 maps of CJ7 in rating-leo-seed
const playerStats = {};

seed.forEach(m => {
  const rounds = m.rounds || 0;
  m.players.forEach(p => {
    const norm = p.name.toLowerCase();
    if (!playerStats[norm]) {
      playerStats[norm] = {
        id: p.name,
        name: p.name,
        team: p.teamName || '',
        pot: potMap[norm] ? `Pote ${potMap[norm]}` : 'Capitão',
        maps: 0,
        rounds: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        damage: 0,
        headshots: 0,
        kastRounds: 0,
        firstKills: 0,
        firstDeaths: 0,
        utilityDamage: 0,
        flashAssists: 0,
        clutchWins: 0,
        clutchAttempts: 0,
        swing: 0,
        killSwing: 0,
        damageSwing: 0,
        supportSwing: 0,
        objectiveSwing: 0,
        ratings: []
      };
    }
    const ps = playerStats[norm];
    ps.maps += 1;
    ps.rounds += rounds;
    ps.kills += (p.kills || 0);
    ps.deaths += (p.deaths || 0);
    ps.assists += (p.assists || 0);
    ps.damage += (p.healthDamage || 0);
    ps.headshots += (p.headshots || 0);
    ps.kastRounds += (p.kastRounds || 0);
    ps.firstKills += (p.firstKills || 0);
    ps.firstDeaths += (p.firstDeaths || 0);
    ps.utilityDamage += (p.utilityDamage || 0);
    ps.clutchWins += (p.clutchWins || 0);
    ps.clutchAttempts += (p.clutchAttempts || 0);
    if (typeof p.rating === 'number') {
      ps.ratings.push(p.rating);
    }
    const ctx = p.contextStats || {};
    ps.swing += Number(ctx.swing || 0);
    ps.killSwing += Number(ctx.killSwing || 0);
    ps.damageSwing += Number(ctx.damageSwing || 0);
    ps.supportSwing += Number(ctx.supportSwing || 0);
    ps.objectiveSwing += Number(ctx.objectiveSwing || 0);
    ps.flashAssists += Number(ctx.flashAssists || 0);
  });
});

const formattedPlayers = {};
Object.entries(playerStats).forEach(([_, ps]) => {
  const rCount = ps.ratings.length;
  const avgRating = rCount > 0 ? ps.ratings.reduce((a, b) => a + b, 0) / rCount : 0;
  const adr = ps.rounds > 0 ? ps.damage / ps.rounds : 0;
  const kd = ps.deaths > 0 ? ps.kills / ps.deaths : ps.kills;
  const kast = ps.rounds > 0 ? (ps.kastRounds / ps.rounds) * 100 : 0;
  const hs = ps.kills > 0 ? (ps.headshots / ps.kills) * 100 : 0;
  const clutchRate = ps.clutchAttempts > 0 ? (ps.clutchWins / ps.clutchAttempts) * 100 : 0;

  formattedPlayers[ps.name] = {
    id: ps.name,
    name: ps.name,
    team: ps.team,
    pot: ps.pot,
    maps: ps.maps,
    rounds: ps.rounds,
    rating: Number(avgRating.toFixed(2)),
    adr: Number(adr.toFixed(1)),
    kd: Number(kd.toFixed(2)),
    kast: Number(kast.toFixed(1)),
    hs: Number(hs.toFixed(1)),
    fk: ps.firstKills,
    fd: ps.firstDeaths,
    ud: ps.utilityDamage,
    flashAssists: ps.flashAssists,
    clutchWins: ps.clutchWins,
    clutchAttempts: ps.clutchAttempts,
    clutchRate: Number(clutchRate.toFixed(1)),
    swing: Number(ps.swing.toFixed(2)),
    killSwing: Number(ps.killSwing.toFixed(2)),
    damageSwing: Number(ps.damageSwing.toFixed(2)),
    supportSwing: Number(ps.supportSwing.toFixed(2)),
    objectiveSwing: Number(ps.objectiveSwing.toFixed(2))
  };
});

// Build Head-to-Head duels from demo-stats
const h2h = {};
(demo.maps || []).forEach(m => {
  const mapName = formatMap(m.map);
  (m.players || []).forEach(p => {
    const pSteam = String(p.steamId64);
    const pName = s2n[pSteam] || pSteam;
    (p.headToHead || []).forEach(d => {
      const oppSteam = String(d.opponentSteamId64);
      const oppName = s2n[oppSteam] || oppSteam;
      if (!pName || !oppName || pName === oppName) return;

      const key = `${pName}|${oppName}`;
      if (!h2h[key]) {
        h2h[key] = {
          playerA: pName,
          playerB: oppName,
          killsA: 0,
          killsB: 0,
          maps: {}
        };
      }
      h2h[key].killsA += (d.kills || 0);
      h2h[key].killsB += (d.deaths || 0);
      if (!h2h[key].maps[mapName]) {
        h2h[key].maps[mapName] = { killsA: 0, killsB: 0 };
      }
      h2h[key].maps[mapName].killsA += (d.kills || 0);
      h2h[key].maps[mapName].killsB += (d.deaths || 0);
    });
  });
});

// Format H2H entries with clean maps list
const formattedH2H = {};
Object.entries(h2h).forEach(([key, d]) => {
  const mapsList = Object.entries(d.maps).map(([mName, mScore]) => ({
    map: mName,
    scoreA: mScore.killsA,
    scoreB: mScore.killsB
  }));
  formattedH2H[key] = {
    a: d.killsA,
    b: d.killsB,
    kdA: d.killsB > 0 ? Number((d.killsA / d.killsB).toFixed(2)) : d.killsA,
    kdB: d.killsA > 0 ? Number((d.killsB / d.killsA).toFixed(2)) : d.killsB,
    maps: mapsList
  };
});

const presets = [
  { id: 'top-rating', title: 'Top 2 Rating Léo', p1: 'rhandreco', p2: 'iAgoLas', desc: 'Líderes isolados de rating na CJ7' },
  { id: 'clutch-kings', title: 'Clutch Kings da CJ7', p1: 'Pauletovski', p2: 'rhandreco', desc: 'Os dois maiores vencedores de clutches (9 vitórias cada)' },
  { id: 'pot1-duel', title: 'Duelo Pote 1', p1: 'Pauletovski', p2: 'LEON1D4S', desc: 'Confronto direto de destaques do Pote 1' },
  { id: 'rivalry-h2h', title: 'Duelo Direto H2H', p1: 'Pauletovski', p2: 'Roxu__', desc: '10 abates a 7 no confronto direto apurado' }
];

const result = {
  edition: 'CJ7',
  generatedAt: new Date().toISOString(),
  players: formattedPlayers,
  h2h: formattedH2H,
  presets
};

const outPath = path.join(rootDir, 'public/data/cj7-player-compare.json');
const dataPath = path.join(rootDir, 'data/cj7-player-compare.json');
writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');
writeFileSync(dataPath, JSON.stringify(result, null, 2), 'utf8');
console.log(`Generated cj7-player-compare.json at ${outPath} and ${dataPath} with ${Object.keys(formattedPlayers).length} players and ${Object.keys(formattedH2H).length} H2H matchups.`);
