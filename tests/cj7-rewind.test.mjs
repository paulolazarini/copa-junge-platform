import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('CJ Rewind data files exist and are valid JSON', () => {
  const jsonPath = path.join(rootDir, 'src/lib/rewind/cj7-rewind-data.json');
  assert.ok(existsSync(jsonPath), 'cj7-rewind-data.json must exist');
  const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

  assert.equal(data.edition, 'CJ7');
  assert.equal(data.fase, 'FASE DE GRUPOS');
  assert.ok(data.general, 'General rewind data must exist');
  assert.ok(data.players, 'Players dictionary must exist');
});

test('Mode 1 (Geral): 100% Real Data verification across all 17 slides', () => {
  const data = JSON.parse(readFileSync(path.join(rootDir, 'src/lib/rewind/cj7-rewind-data.json'), 'utf8'));
  const g = data.general;

  // Slide 1: Totals
  assert.equal(g.slide1.totalMaps, 30, 'Total maps must be 30');
  assert.equal(g.slide1.totalRounds, 676, 'Total rounds must be 676');
  assert.equal(g.slide1.totalKills, 4748, 'Total kills must be 4748');
  assert.equal(g.slide1.activeAthletes, 32, 'Active athletes must be 32');

  // Slide 2: MVP
  assert.equal(g.slide2.name, 'rhandreco', 'MVP must be rhandreco');
  assert.equal(g.slide2.rating, 1.46, 'rhandreco rating must be 1.46');
  assert.equal(g.slide2.kd, 1.54, 'rhandreco KD must be 1.54');
  assert.equal(g.slide2.adr, 99.9, 'rhandreco ADR must be 99.9');
  assert.equal(g.slide2.kast, 74.9, 'rhandreco KAST must be 74.9%');

  // Slide 3: Best single map rating per pot
  assert.equal(g.slide3_best.length, 5, 'Must have 5 pot leaders');
  assert.equal(g.slide3_best[0].player, 'rhandreco');
  assert.equal(g.slide3_best[0].rating, 2.00);
  assert.equal(g.slide3_best[1].player, 'iAgoLas');
  assert.equal(g.slide3_best[1].rating, 2.14);
  assert.equal(g.slide3_best[2].player, 'dhigo92');
  assert.equal(g.slide3_best[2].rating, 1.84);
  assert.equal(g.slide3_best[3].player, '_hoTz');
  assert.equal(g.slide3_best[3].rating, 2.12);
  assert.equal(g.slide3_best[4].player, 'SnalpinhA');
  assert.equal(g.slide3_best[4].rating, 1.59);

  // Slide 4: Worst single map rating per pot
  assert.equal(g.slide4_worst.length, 5, 'Must have 5 pot worsts');
  assert.equal(g.slide4_worst[0].player, 'LEON1D4S');
  assert.equal(g.slide4_worst[0].rating, 0.50);
  assert.equal(g.slide4_worst[1].player, 'polippera');
  assert.equal(g.slide4_worst[1].rating, 0.00);
  assert.equal(g.slide4_worst[2].player, 'imb4');
  assert.equal(g.slide4_worst[2].rating, 0.34);
  assert.equal(g.slide4_worst[3].player, '_hoTz');
  assert.equal(g.slide4_worst[3].rating, 0.38);
  assert.equal(g.slide4_worst[4].player, 'mwtheus');
  assert.equal(g.slide4_worst[4].rating, 0.37);

  // Slide 5: Dream team
  assert.equal(g.slide5_selection.length, 5);
  assert.equal(g.dreamAvg, 1.24, 'Dream team avg rating must be 1.24');
  assert.equal(g.slide5_selection[0].player, 'rhandreco');
  assert.equal(g.slide5_selection[1].player, 'Snoop-D0gg');
  assert.equal(g.slide5_selection[2].player, 'daftzera');
  assert.equal(g.slide5_selection[3].player, 'Cissuu');
  assert.equal(g.slide5_selection[4].player, 'SnalpinhA');

  // Slide 6: HS%
  assert.equal(g.slide6_hs.leader.name, 'rhandreco');
  assert.equal(g.slide6_hs.leader.pct, 60.1);
  assert.equal(g.slide6_hs.top3[1].name, 'umone1');
  assert.equal(g.slide6_hs.top3[1].pct, 59.6);
  assert.equal(g.slide6_hs.top3[2].name, 'caiosergioo');
  assert.equal(g.slide6_hs.top3[2].pct, 55.6);

  // Slide 7: Kills
  assert.equal(g.slide7_kills.most.name, 'bobz1k4hs');
  assert.equal(g.slide7_kills.most.kills, 217);
  assert.equal(g.slide7_kills.least.name, 'jungee-');
  assert.equal(g.slide7_kills.least.kills, 84);

  // Slide 8: Longest and Shortest
  assert.equal(g.slide8_matches.longest.rounds, 54);
  assert.equal(g.slide8_matches.longest.map, 'inferno');
  assert.equal(g.slide8_matches.shortest.rounds, 13);
  assert.equal(g.slide8_matches.shortest.map, 'nuke');

  // Slide 9: UD
  assert.equal(g.slide9_ud.leader.name, 'nollan9');
  assert.equal(g.slide9_ud.leader.totalUd, 2331);
  assert.equal(g.slide9_ud.top3[1].name, 'iAgoLas');
  assert.equal(g.slide9_ud.top3[1].totalUd, 2193);

  // Slide 10: Clutch King
  assert.equal(g.slide10_clutch.coLeaders.length, 2);
  assert.equal(g.slide10_clutch.coLeaders[0].clutches, 9);
  assert.equal(g.slide10_clutch.coLeaders[1].clutches, 9);

  // Slide 11: Maps
  assert.equal(g.slide11_maps.mostPlayedMap, 'de_anubis');
  assert.equal(g.slide11_maps.pickCount, 12);
  assert.equal(g.slide11_maps.anubisTrPct, 52.7);
  assert.equal(g.slide11_maps.anubisCtPct, 47.3);
  assert.equal(g.slide11_maps.overallCtPct, 53.3);
  assert.equal(g.slide11_maps.overallTrPct, 46.7);

  // Slide 12: Pick'em
  assert.equal(g.slide12_pickem.leader.handle, '@gustavoquandt');
  assert.equal(g.slide12_pickem.leader.hits, 9);
  assert.equal(g.slide12_pickem.leader.pct, 60.0);
  assert.equal(g.slide12_pickem.worst.handle, '@rhandres1234');
  assert.equal(g.slide12_pickem.worst.hits, 2);
  assert.equal(g.slide12_pickem.worst.pct, 13.3);

  // Slide 13: Pastola
  assert.equal(g.slide13_pastola.leader.handle, '@gabriel.restle');
  assert.equal(g.slide13_pastola.leader.points, 35.65);
  assert.equal(g.slide13_pastola.worst.handle, '@Cãopiroto');
  assert.equal(g.slide13_pastola.worst.points, 5.88);

  // Slide 14: Pastuca Geral
  assert.equal(g.slide14_pastuca.leader.handle, '@rogeriN-xddd');
  assert.equal(g.slide14_pastuca.leader.balance, 103.0);
  assert.equal(g.slide14_pastuca.worst.handle, '@helton.bc');
  assert.equal(g.slide14_pastuca.worst.balance, 85.3);

  // Slide 15: Pastuca Pastola
  assert.equal(g.slide15_valuation.leader.handle, '@digomachado');
  assert.equal(g.slide15_valuation.leader.patrimony, 96.2);
  assert.equal(g.slide15_valuation.worst.handle, '@helton.bc');
  assert.equal(g.slide15_valuation.worst.patrimony, 85.3);

  // Slide 16: Apostola
  assert.equal(g.slide16_apostola.leader.handle, '@rogeriN-xddd');
  assert.equal(g.slide16_apostola.leader.profit, '+7');
  assert.equal(g.slide16_apostola.worst.handle, '@Jubalecs');
  assert.equal(g.slide16_apostola.worst.loss, '-5');

  // Slide 17: Poster
  assert.deepEqual(g.slide17_poster.sponsors, ['ClansBR', 'Flabicar Veículos']);
  assert.equal(g.slide17_poster.url, 'copajunge.games/rewind');
});

test('Mode 2 (Pessoal): All players have consistent, non-NaN personal rewind data', () => {
  const data = JSON.parse(readFileSync(path.join(rootDir, 'src/lib/rewind/cj7-rewind-data.json'), 'utf8'));
  const players = Object.values(data.players);

  assert.ok(players.length >= 30, 'Must have at least 30 athletes');

  players.forEach(p => {
    assert.ok(p.name, 'Player name is required');
    assert.ok(p.teamName, `Player ${p.name} must have teamName`);
    if (p.pot !== null) {
      assert.ok(p.pot >= 1 && p.pot <= 5, `Player ${p.name} pot must be 1..5`);
    }
    assert.ok(!Number.isNaN(p.avgRating) && p.avgRating > 0, `Player ${p.name} rating must be valid number`);
    assert.ok(!Number.isNaN(p.kd) && p.kd >= 0, `Player ${p.name} kd must be valid`);
    assert.ok(!Number.isNaN(p.adr) && p.adr >= 0, `Player ${p.name} adr must be valid`);
    assert.ok(!Number.isNaN(p.hsPct) && p.hsPct >= 0 && p.hsPct <= 100, `Player ${p.name} hsPct must be valid`);
    assert.ok(p.bestMap && p.bestMap.map, `Player ${p.name} must have bestMap`);
    assert.ok(p.worstMap && p.worstMap.map, `Player ${p.name} must have worstMap`);
    assert.ok(p.favoriteMap && p.favoriteMap.map, `Player ${p.name} must have favoriteMap`);
    assert.ok(['SUPORTE LETAL', 'MIRA LASER', 'FRAGGER IMPLACÁVEL', 'CLUTCH MASTER', 'ESPECIALISTA TÁTICO'].includes(p.archetype), `Player ${p.name} archetype must be canonical`);
  });
});

test('Zero Emojis policy: component files and data contain zero emojis', () => {
  const componentSrc = readFileSync(path.join(rootDir, 'src/components/rewind/Cj7RewindApp.tsx'), 'utf8');
  const libSrc = readFileSync(path.join(rootDir, 'src/lib/rewind/cj7-rewind-data.ts'), 'utf8');

  // Check for common emoji ranges
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  assert.equal(emojiRegex.test(componentSrc), false, 'Cj7RewindApp.tsx must not contain emojis');
  assert.equal(emojiRegex.test(libSrc), false, 'cj7-rewind-data.ts must not contain emojis');
});

test('Routes exist: /rewind and /wrapped page.tsx files are present', () => {
  assert.ok(existsSync(path.join(rootDir, 'src/app/rewind/page.tsx')), 'src/app/rewind/page.tsx must exist');
  assert.ok(existsSync(path.join(rootDir, 'src/app/wrapped/page.tsx')), 'src/app/wrapped/page.tsx must exist');
});
