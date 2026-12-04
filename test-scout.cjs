const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('--- Executando testes rigorosos de validação do Scout CJ7 ---');

// 1. Validar scout-cj7.json
const jsonPath = path.join(__dirname, 'scout-cj7.json');
assert.ok(fs.existsSync(jsonPath), 'scout-cj7.json deve existir');
const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

assert.strictEqual(data.participants.length, 30, 'Deve conter exatamente 30 participantes');

const activeDutyKeys = ['de_mirage', 'de_inferno', 'de_nuke', 'de_ancient', 'de_anubis', 'de_dust2', 'de_cache'];
assert.strictEqual(data.metadata.activeDutyMaps.length, 7, 'Metadata deve conter 7 mapas da rotação ativa');

let steamCount = 0;
let statscjLinkCount = 0;
let csstatsLinkCount = 0;
let faceitLinkCount = 0;

for (const p of data.participants) {
  assert.ok(p.name, 'Participante deve ter nome');
  assert.ok(p.role === 'captain' || (p.role === 'player' && p.pote >= 1 && p.pote <= 5), `Papel inválido para ${p.name}`);
  assert.ok(p.links.statscj && p.links.statscj.startsWith('https://www.statscj.com/player/'), `Link StatsCJ inválido para ${p.name}`);
  assert.ok(p.links.faceit && p.links.faceit.startsWith('https://www.faceit.com/en/players/'), `Link Faceit inválido para ${p.name}`);
  
  if (p.steam64) {
    steamCount++;
    assert.strictEqual(p.links.steam, `https://steamcommunity.com/profiles/${p.steam64}`);
    assert.strictEqual(p.links.csstats, `https://csstats.gg/player/${p.steam64}`);
    statscjLinkCount++;
    csstatsLinkCount++;
    faceitLinkCount++;
  }

  // Validar mapas: exatamente os 7 da rotação ativa da Faceit
  const mapIds = Object.keys(p.maps);
  assert.deepStrictEqual(mapIds.sort(), [...activeDutyKeys].sort(), `Mapas devem ser exatamente os 7 da Faceit para ${p.name}`);
  
  // Validar arquétipo e tags
  assert.ok(p.playstyle.archetype, `Arquétipo ausente para ${p.name}`);
  assert.ok(Array.isArray(p.playstyle.strengths), `Pontos fortes ausentes para ${p.name}`);
  assert.ok(Array.isArray(p.playstyle.weaknesses), `Pontos fracos ausentes para ${p.name}`);

  // Validar métricas essenciais
  assert.ok(typeof p.statsCJ.rating === 'number', `Rating deve ser número para ${p.name}`);
  assert.ok(typeof p.statsCJ.adr === 'number', `ADR deve ser número para ${p.name}`);
  assert.ok(typeof p.tactical.firstKillRate === 'number', `FirstKillRate deve ser número para ${p.name}`);
  assert.ok(typeof p.tactical.clutchRate === 'number', `ClutchRate deve ser número para ${p.name}`);
  assert.ok(typeof p.costBenefit.diff === 'number', `Custo-benefício diff deve ser número para ${p.name}`);

  // Validar sincronização de mapas com a amostragem total disputada (Faceit + Valve + CJ) em todas as janelas temporais
  for (const tf of ['root', '1y', '6m', '3m']) {
    const pData = tf === 'root' ? p : p.statsByTimeframe[tf];
    const prov = tf === 'root' ? p.matchProvenance : p.provenanceByTimeframe[tf];
    const maps = pData.maps || {};
    const sumMatches = Object.values(maps).reduce((a, b) => a + (b.matches || 0), 0);
    const sumWins = Object.values(maps).reduce((a, b) => a + (b.wins || 0), 0);
    const sumLosses = Object.values(maps).reduce((a, b) => a + (b.losses || 0), 0);
    const expectedWins = pData.mapPoolSummary?.wins ?? Math.round(prov.total * (pData.statsCJ.winRate / 100));
    const expectedLosses = prov.total - expectedWins;

    assert.strictEqual(sumMatches, prov.total, `Soma dos mapas (${sumMatches}) deve ser igual ao total disputado (${prov.total}) para ${p.name} em ${tf}`);
    assert.strictEqual(sumWins, expectedWins, `Soma das vitórias dos mapas (${sumWins}) deve ser igual a expectedWins (${expectedWins}) para ${p.name} em ${tf}`);
    assert.strictEqual(sumLosses, expectedLosses, `Soma das derrotas dos mapas (${sumLosses}) deve ser igual a expectedLosses (${expectedLosses}) para ${p.name} em ${tf}`);
    assert.strictEqual(sumWins + sumLosses, sumMatches, `Soma de vitórias e derrotas deve ser igual a matches para ${p.name} em ${tf}`);

    for (const [mId, mData] of Object.entries(maps)) {
      assert.strictEqual(mData.wins + mData.losses, mData.matches, `Wins + Losses deve ser igual a Matches em ${mId} para ${p.name} em ${tf}`);
      assert.ok(mData.wins >= 0 && mData.losses >= 0, `Wins e Losses não podem ser negativos em ${mId} para ${p.name} em ${tf}`);
    }
  }
}

assert.strictEqual(steamCount, 30, 'Todos os 30 participantes devem ter Steam64 ID');
console.log('✓ scout-cj7.json validado com sucesso (30/30 participantes com 7 mapas, amostragem 100% em sink e métricas completas).');

// 2. Validar scout.html e scout/index.html
const scoutHtml = fs.readFileSync(path.join(__dirname, 'scout.html'), 'utf8');
assert.ok(scoutHtml.includes('de_cache'), 'scout.html deve incluir de_cache');
assert.ok(scoutHtml.includes('Tira-Teima'), 'scout.html deve incluir Tira-Teima');
assert.ok(scoutHtml.includes('Diagnóstico da Equipe'), 'scout.html deve incluir diagnóstico avançado da equipe');
assert.ok(scoutHtml.includes('Pick Prioritário #1'), 'scout.html deve incluir picks e bans sugeridos');
assert.ok(scoutHtml.includes('player-dossier-dialog'), 'scout.html deve conter modal de dossiê individual player-dossier-dialog');
assert.ok(scoutHtml.includes('openPlayerDossier'), 'scout.html deve conter função openPlayerDossier');
assert.ok(scoutHtml.includes('renderPlayerDossier'), 'scout.html deve conter função renderPlayerDossier');
assert.ok(scoutHtml.includes('dossier-quick-btn'), 'scout.html deve conter botão rápido de dossiê nos cards');
assert.ok(scoutHtml.includes('carrascoCount'), 'scout.html deve exibir contagem total de confrontos com carrasco');
assert.ok(scoutHtml.includes('patoCount'), 'scout.html deve exibir contagem total de confrontos com freguês');
assert.ok(scoutHtml.includes('svgRadar'), 'scout.html deve conter radar gráfico tático');
assert.ok(fs.existsSync(path.join(__dirname, 'scout', 'index.html')), 'scout/index.html deve existir');

const vercelConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8'));
const hasScoutRewrite = vercelConfig.rewrites.some(r => r.source === '/scout');
assert.ok(hasScoutRewrite, 'vercel.json deve conter rewrite para /scout');
console.log('✓ scout.html, scout/index.html e vercel.json validados com sucesso.');

// 3. Validar index.html
const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
assert.ok(indexHtml.includes('/scout'), 'index.html deve ter link para /scout');
assert.ok(indexHtml.includes('scout-quick-dialog'), 'index.html deve conter modal rápido de scout');
assert.ok(indexHtml.includes('openScoutModal'), 'index.html deve conter função openScoutModal');
assert.ok(indexHtml.includes('player-map-dialog'), 'index.html deve conter player-map-dialog');
assert.ok(indexHtml.includes('openPlayerMapModal'), 'index.html deve conter função openPlayerMapModal');
assert.ok(indexHtml.includes('scout-chip'), 'index.html deve conter scout-chip nos cards');
console.log('✓ index.html validado com sucesso.');

console.log('\nTODOS OS TESTES PASSARAM COM SUCESSO! 🎯');
