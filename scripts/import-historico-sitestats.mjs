// scripts/import-historico-sitestats.mjs
// Sincroniza estatísticas individuais das Copas Anteriores (CJ1..CJ4)
// de ~/Desktop/SiteStats/assets/data/historico.json para data/copa-junge-history.json

import fs from 'node:fs';
import path from 'node:path';

const siteStatsPath = '/Users/paulolazarini/Desktop/SiteStats/assets/data/historico.json';
const historyJsonPath = '/Users/paulolazarini/Desktop/simulador-cj/data/copa-junge-history.json';
const publicHistoryJsonPath = '/Users/paulolazarini/Desktop/simulador-cj/public/data/copa-junge-history.json';

const siteStats = JSON.parse(fs.readFileSync(siteStatsPath, 'utf8'));
const history = JSON.parse(fs.readFileSync(historyJsonPath, 'utf8'));

const idToNicknames = siteStats.nicknames || {};

// Aliases customizados para mapeamento em rosters
const customAliases = {
  'faceit:efec1fbc-ff25-48f4-acb2-d42529c15066': ['Pimpão', 'Pimp', 'PiMPauMMMM'],
  'faceit:f9c38c41-6077-4e78-97eb-1eb1e45b971b': ['Negão1', 'Negão', 'LEBRÃO', 'NEGAO', 'NegaoReinert'],
  'faceit:1d327b74-7186-47b0-94d4-0f3a6b9bed98': ['Bob Marley', 'BobMarley', 'Bob', 'bobz1k4hs'],
  'faceit:84018bbe-7f46-47b3-94d4-c3e14ad8edab': ['Nan', 'nansch'],
  'faceit:b1c4ebb4-e85c-41f0-8a58-72e75ad21460': ['Pablito', 'pablitanus', 'umone1'],
  'faceit:5ced14e7-0a78-4b35-b1a1-20cd6a92bd8c': ['CaioSergio', 'Armand', 'caiosergioo'],
  'faceit:737d684c-70c9-446b-8007-f6364f0f3cc0': ['Deds', 'dedeco', 'DEDS5'],
  'faceit:d05c50f8-fa9f-44ae-aee9-a7a9da85bdd4': ['Tôto1', 'TOTO', 'toto', 'mateustoto'],
  'faceit:d3564a9b-cb99-4bb2-a89b-a25b98703cea': ['Bit', 'b1t', 'B1T', 'BITENCOURT95'],
  'faceit:b254f7a7-ad84-49e1-ac8e-4d8bf86e9b4b': ['Léo', 'Leo', 'Leo1800'],
  'faceit:0802b322-12d5-40a0-973b-20797e894463': ['Japa', 'JapaMarley'],
  'faceit:72e8945a-7488-4544-91e0-85286f29b25c': ['PedroBear', 'pedr0bear'],
  'faceit:5f869c3b-3791-4f9a-bd4c-5eefaaaf4ff2': ['Pedron', 'Pedronn', 'pedronnnnN'],
  'faceit:eb5bf629-d7f0-44ff-8570-5b9d3fea3f53': ['QG', 'qg', 'Qg', 'QGZERA'],
  'faceit:93a390b4-c69d-48cd-aa94-8ef55ab561d9': ['Menezes', 'meneziis'],
  'faceit:a2937361-bf0b-48b3-a5c4-e1f3b906ac64': ['Rhandreco', 'rhandreco', 'RH4NDR3C0'],
  'faceit:25eb04af-9aec-4177-8170-b8de1e80f1e4': ['CapVane', 'CAP VANE'],
  'faceit:f02e01fe-d490-4c80-b5ab-f7fe530535d2': ['Cãopiroto', 'Caopiroto'],
  'faceit:90c3c139-93e8-45ad-a883-f84a163229ec': ['Cissu', 'Cissuu'],
  'faceit:227222a3-8112-4135-89aa-68b2173728a6': ['Daft', 'daftzera'],
  'faceit:b5074e20-1de3-4b2e-92c9-1580823d5262': ['Dhigo', 'dhigo92'],
  'faceit:01a68b16-a24d-4513-971f-9134cd620cad': ['Tohru', 'tohru_sc'],
  'faceit:5412ce50-08e8-476a-ac22-89ac98d90550': ['Roxu', 'Roxu__']
};

for (const edId of ['cj1', 'cj2', 'cj3', 'cj4']) {
  const ssKey = edId.toUpperCase();
  const ssEd = siteStats.editions.find(e => e.id === ssKey);
  if (!ssEd || !ssEd.players) {
    console.warn(`Edição ${ssKey} não encontrada no SiteStats!`);
    continue;
  }

  const edition = history.editions[edId];
  if (!edition) continue;

  console.log(`Processando ${edition.name} (${ssEd.players.length} jogadores do SiteStats)...`);

  const players = ssEd.players.map(p => {
    const rawAliases = [
      ...(p.aliases || []),
      ...(idToNicknames[p.id] || []),
      ...(customAliases[p.id] || [])
    ];
    const aliases = [...new Set(rawAliases)];
    const kills = p.kills || 0;
    const deaths = p.deaths || 0;
    const rounds = p.rounds || 0;
    const kd = deaths > 0 ? Number((kills / deaths).toFixed(2)) : kills;
    const rating = p.sourceRating ? Number(Number(p.sourceRating).toFixed(2)) : Number(kd.toFixed(2));
    const adr = p.adr ? Number(Number(p.adr).toFixed(1)) : (rounds > 0 && p.damage ? Number((p.damage / rounds).toFixed(1)) : 0);
    const hsPct = p.hsPct ? Number((p.hsPct <= 1 ? p.hsPct * 100 : p.hsPct).toFixed(1)) : (kills > 0 && p.headshots ? Number((p.headshots / kills * 100).toFixed(1)) : 0);

    return {
      playerId: p.id,
      nickname: p.name,
      rating,
      kd,
      adr,
      headshotPercentage: hsPct,
      clutchWins: p.clutchWins || 0,
      matchesPlayed: p.maps || 0,
      totalKills: kills,
      totalDeaths: deaths,
      totalDamage: p.damage || Math.round(adr * rounds),
      totalRounds: rounds,
      totalHeadshots: p.headshots || 0,
      totalFirstKills: p.firstKills || 0,
      totalFirstDeaths: p.firstDeaths || 0,
      totalUtilityDamage: p.utilityDamage || 0,
      mvp: p.mvp || 0,
      bombPlants: p.bombPlants || 0,
      bombDefuses: p.bombDefuses || 0,
      aliases
    };
  });

  edition.players = players;
  if (edition.metadata) {
    delete edition.metadata.individualStatsUnavailableReason;
  }
}

// Sincroniza CJ7 a partir de rating-leo-seed.json
try {
  const { loadArchiveData, loadCj7Rows, calculateLeo3Rating } = await import('../src/lib/history/sitestats-history.mjs');
  const archive = await loadArchiveData();
  const cj7Rows = await loadCj7Rows(archive);
  if (Array.isArray(cj7Rows) && cj7Rows.length) {
    console.log(`Processando Copa Junge 7 (${cj7Rows.length} jogadores de telemetria)...`);
    const cj7Players = cj7Rows.map(p => {
      const rating = calculateLeo3Rating([p]) ?? p.kd;
      return {
        playerId: p.id,
        nickname: p.name,
        rating,
        kd: p.kd,
        adr: p.adr,
        headshotPercentage: p.hsPct,
        clutchWins: p.clutchWins || 0,
        matchesPlayed: p.maps || 0,
        totalKills: p.kills || 0,
        totalDeaths: p.deaths || 0,
        totalDamage: p.damage || 0,
        totalRounds: p.rounds || 0,
        totalHeadshots: p.headshots || 0,
        totalFirstKills: p.firstKills || 0,
        totalFirstDeaths: p.firstDeaths || 0,
        totalUtilityDamage: p.utilityDamage || 0,
        mvp: p.mvp || 0,
        bombPlants: p.bombPlants || 0,
        bombDefuses: p.bombDefuses || 0,
        aliases: p.aliases || []
      };
    }).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

    if (history.editions.cj7) {
      history.editions.cj7.players = cj7Players;
      if (history.editions.cj7.metadata) {
        history.editions.cj7.metadata.playersCount = cj7Players.length;
        delete history.editions.cj7.metadata.individualStatsUnavailableReason;
      }
    }
  }
} catch (err) {
  console.warn('Não foi possível processar CJ7 no import-historico:', err.message);
}

fs.writeFileSync(historyJsonPath, JSON.stringify(history, null, 2), 'utf8');
fs.writeFileSync(publicHistoryJsonPath, JSON.stringify(history, null, 2), 'utf8');

console.log('Migração concluída com sucesso em data/ e public/data/!');
