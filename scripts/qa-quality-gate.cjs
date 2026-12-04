/**
 * scripts/qa-quality-gate.cjs
 * 
 * Subagente 4: Data Quality Assurance (QA) & Schema Harmonizer
 * Quality Gate com Asserts Estatísticos e Validação de Invariantes Canônicos
 * 
 * Asserts:
 * 1. ADR <= 155 e Rating <= 2.10 para amostras > 3 partidas em todas as dimensões.
 * 2. Consistência matemática:
 *    - wins + losses === matches (em maps e stats)
 *    - totalClutchWins <= totalClutchAttempts
 *    - headshotPercentage entre 0% e 100%
 * 3. Deduplicação estrita:
 *    - uniqueMatchesTotal === 728
 *    - playerParticipationsTotal === 5067
 *    - outliersDetected === 0
 * 4. Isolamento estrito de namespaces:
 *    - valveMatchmaking isolado e em conformidade de schema
 *    - faceit live CS2 sincronizado
 *    - purga total de COPA_JUNGE_5
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log('       CJ7 — DATA QUALITY GATE & STATISTICAL ASSERTS (QA)       ');
console.log('================================================================\n');

// 1. Carregamento dos artefatos
const rootDir = path.join(__dirname, '..');
const scoutPath = path.join(rootDir, 'scout-cj7.json');
const consolPath = path.join(rootDir, 'scripts', 'all-seasons-consolidated.json');
const auditReportPath = path.join(rootDir, 'scripts', 'audit-report.json');
const steamAuditPath = path.join(rootDir, 'scripts', 'steam-valve-audit.json');

assert.ok(fs.existsSync(scoutPath), 'scout-cj7.json deve existir');
assert.ok(fs.existsSync(consolPath), 'all-seasons-consolidated.json deve existir');
assert.ok(fs.existsSync(auditReportPath), 'audit-report.json deve existir');
assert.ok(fs.existsSync(steamAuditPath), 'steam-valve-audit.json deve existir');

const scout = JSON.parse(fs.readFileSync(scoutPath, 'utf8'));
const consol = JSON.parse(fs.readFileSync(consolPath, 'utf8'));
const auditReport = JSON.parse(fs.readFileSync(auditReportPath, 'utf8'));
const steamAudit = JSON.parse(fs.readFileSync(steamAuditPath, 'utf8'));

console.log('✓ Artefatos carregados com sucesso.');

// 2. Data Quality Gate: Metadados Globais & dataAudit
console.log('\n--- GATE 1: Validação de Metadados Canônicos e Bloco dataAudit ---');
const scoutAudit = scout.metadata?.dataAudit;
assert.ok(scoutAudit, 'scout-cj7.json metadata deve conter bloco dataAudit');
assert.strictEqual(scoutAudit.uniqueMatchesTotal, 728, 'uniqueMatchesTotal no scout deve ser exatamente 728');
assert.strictEqual(scoutAudit.playerParticipationsTotal, 5067, 'playerParticipationsTotal no scout deve ser exatamente 5067');
assert.strictEqual(scoutAudit.outliersDetected, 0, 'outliersDetected no scout deve ser exatamente 0');
assert.ok(Array.isArray(scoutAudit.sources) && scoutAudit.sources.includes('statscj') && scoutAudit.sources.includes('faceit_api') && scoutAudit.sources.includes('valve_steam'), 'Fontes auditadas devem ser statscj, faceit_api, valve_steam');

const consolAudit = consol.metadata?.dataAudit || consol.dataAudit;
assert.ok(consolAudit, 'all-seasons-consolidated.json deve conter bloco dataAudit');
assert.strictEqual(consolAudit.uniqueMatchesTotal, 728, 'uniqueMatchesTotal no consolidated deve ser exatamente 728');
assert.strictEqual(consolAudit.playerParticipationsTotal, 5067, 'playerParticipationsTotal no consolidated deve ser exatamente 5067');
assert.strictEqual(consolAudit.outliersDetected, 0, 'outliersDetected no consolidated deve ser exatamente 0');

assert.ok(!scout.metadata.consolidatedSeasons.includes('COPA_JUNGE_5'), 'COPA_JUNGE_5 não deve estar em consolidatedSeasons');
console.log('✓ Gate 1 Aprovado: Metadados globais e dataAudit 100% em conformidade (728 únicas, 5.067 participações, 0 outliers).');

// 3. Data Quality Gate: Ausência Absoluta de COPA_JUNGE_5 no Código e Dados
console.log('\n--- GATE 2: Verificação de Purga da Temporada Corrompida (COPA_JUNGE_5) ---');
const fetchScoutCode = fs.readFileSync(path.join(rootDir, 'scripts', 'fetch-scout-data.cjs'), 'utf8');
const revalCode = fs.readFileSync(path.join(rootDir, 'scripts', 'revalidate-players-data.cjs'), 'utf8');
assert.ok(!fetchScoutCode.includes("'COPA_JUNGE_5'") && !fetchScoutCode.includes('"COPA_JUNGE_5"'), 'fetch-scout-data.cjs não pode referenciar COPA_JUNGE_5');
assert.ok(!revalCode.includes("'COPA_JUNGE_5'") && !revalCode.includes('"COPA_JUNGE_5"'), 'revalidate-players-data.cjs não pode referenciar COPA_JUNGE_5');

for (const p of scout.participants) {
  const playerConsol = consol[p.name];
  if (playerConsol && playerConsol.seasonDetails) {
    for (const s of playerConsol.seasonDetails) {
      assert.notStrictEqual(s.season, 'COPA_JUNGE_5', `COPA_JUNGE_5 encontrada em seasonDetails de ${p.name}`);
    }
  }
}
console.log('✓ Gate 2 Aprovado: Purga de COPA_JUNGE_5 confirmada em código, scripts e bases de dados.');

// 4. Data Quality Gate: Asserts Estatísticos dos 30 Atletas
console.log('\n--- GATE 3: Asserts Estatísticos & Consistência Matemática dos 30 Atletas ---');
assert.strictEqual(scout.participants.length, 30, 'Devem existir exatamente 30 participantes no scout');

let totalParticipationsAccum = 0;
let checkedOutliers = 0;

for (const p of scout.participants) {
  const name = p.name;
  const sCJ = p.statsCJ;
  const tac = p.tactical;
  const liveAudit = auditReport.find(a => a.name.toLowerCase() === name.toLowerCase() || a.faceitId === p.id);
  const valveRec = steamAudit.athletes.find(a => a.name.toLowerCase() === name.toLowerCase() || a.identity?.steam64 === p.steam64);
  const consolRec = consol[name];

  assert.ok(consolRec, `Atleta ${name} deve existir em all-seasons-consolidated.json`);
  assert.ok(consolRec.globalConsolidated, `Atleta ${name} deve possuir globalConsolidated`);
  totalParticipationsAccum += consolRec.globalConsolidated.playerParticipations;

  // 4.1. Asserts de ADR e Rating (Limite estrito: ADR <= 155, Rating <= 2.10 para amostras > 3 partidas)
  if (sCJ.matchesPlayed > 3) {
    assert.ok(sCJ.adr <= 155, `[OUTLIER] Atleta ${name} com ADR excessivo no scout: ${sCJ.adr} > 155`);
    assert.ok(sCJ.rating <= 2.10, `[OUTLIER] Atleta ${name} com Rating excessivo no scout: ${sCJ.rating} > 2.10`);
  }
  if (consolRec.globalConsolidated.matchesPlayed > 3) {
    assert.ok(consolRec.globalConsolidated.adr <= 155, `[OUTLIER] Atleta ${name} com ADR excessivo no consolidado: ${consolRec.globalConsolidated.adr} > 155`);
    assert.ok(consolRec.globalConsolidated.rating <= 2.10, `[OUTLIER] Atleta ${name} com Rating excessivo no consolidado: ${consolRec.globalConsolidated.rating} > 2.10`);
  }

  // 4.2. Consistência matemática no consolidado
  assert.strictEqual(
    consolRec.globalConsolidated.wins + consolRec.globalConsolidated.losses,
    consolRec.globalConsolidated.matchesPlayed,
    `Wins + Losses !== MatchesPlayed no consolidado para ${name}`
  );
  assert.ok(
    consolRec.globalConsolidated.totalClutchWins <= consolRec.globalConsolidated.totalClutchAttempts,
    `ClutchWins (${consolRec.globalConsolidated.totalClutchWins}) > ClutchAttempts (${consolRec.globalConsolidated.totalClutchAttempts}) no consolidado para ${name}`
  );

  // 4.3. Consistência matemática no scout
  assert.strictEqual(sCJ.wins + sCJ.losses, sCJ.matchesPlayed, `Wins + Losses !== MatchesPlayed no scout para ${name}`);
  assert.ok(tac.clutchWins <= tac.clutchAttempts, `ClutchWins (${tac.clutchWins}) > ClutchAttempts (${tac.clutchAttempts}) no scout para ${name}`);
  assert.ok(sCJ.headshotPercentage >= 0 && sCJ.headshotPercentage <= 100, `Headshot % inválido (${sCJ.headshotPercentage}) para ${name}`);
  assert.ok(sCJ.winRate >= 0 && sCJ.winRate <= 100, `WinRate inválido (${sCJ.winRate}) para ${name}`);

  // 4.4. Validação de Live Faceit ELO
  assert.ok(liveAudit, `Registro de auditoria Faceit não encontrado para ${name}`);
  assert.ok(typeof p.faceit?.elo === 'number' && p.faceit.elo > 0, `Faceit ELO inválido para ${name}`);
  assert.strictEqual(p.faceit.elo, liveAudit.liveFaceit.elo, `Faceit ELO em scout (${p.faceit.elo}) deve coincidir com live Faceit (${liveAudit.liveFaceit.elo}) para ${name}`);
  assert.strictEqual(p.faceit.level, liveAudit.liveFaceit.level, `Faceit Level em scout deve coincidir com live Faceit para ${name}`);

  // 4.5. Validação do Namespace Isolado valveMatchmaking
  assert.ok(p.valveMatchmaking, `Namespace valveMatchmaking ausente para ${name}`);
  assert.ok(typeof p.valveMatchmaking.uniqueMatchesPlayed === 'number' && p.valveMatchmaking.uniqueMatchesPlayed >= 0, `uniqueMatchesPlayed inválido no valveMatchmaking de ${name}`);
  assert.ok(typeof p.valveMatchmaking.playerParticipations === 'number' && p.valveMatchmaking.playerParticipations >= 0, `playerParticipations inválido no valveMatchmaking de ${name}`);
  assert.ok(Array.isArray(p.valveMatchmaking.matchIds), `matchIds deve ser array no valveMatchmaking de ${name}`);
  assert.ok(p.valveMatchmaking.premierRating === null || (typeof p.valveMatchmaking.premierRating === 'number' && p.valveMatchmaking.premierRating >= 0 && p.valveMatchmaking.premierRating <= 45000), `premierRating inválido no valveMatchmaking de ${name}`);

  // 4.6. Validação de Todas as Janelas Temporais e Mapas
  for (const tf of ['root', '1y', '6m', '3m']) {
    const pData = tf === 'root' ? p : p.statsByTimeframe[tf];
    const prov = tf === 'root' ? p.matchProvenance : p.provenanceByTimeframe[tf];
    const maps = pData.maps || {};

    const sumMatches = Object.values(maps).reduce((a, b) => a + (b.matches || 0), 0);
    const sumWins = Object.values(maps).reduce((a, b) => a + (b.wins || 0), 0);
    const sumLosses = Object.values(maps).reduce((a, b) => a + (b.losses || 0), 0);

    assert.strictEqual(sumMatches, prov.total, `Soma dos mapas !== total disputado para ${name} em ${tf}`);
    assert.strictEqual(sumWins + sumLosses, sumMatches, `Soma vitórias + derrotas !== matches para ${name} em ${tf}`);

    // Mapas individuais
    for (const [mId, mData] of Object.entries(maps)) {
      assert.strictEqual(mData.wins + mData.losses, mData.matches, `Wins + Losses !== Matches no mapa ${mId} para ${name} em ${tf}`);
      assert.ok(mData.wins >= 0 && mData.losses >= 0, `Wins/Losses negativos no mapa ${mId} para ${name} em ${tf}`);
      if (mData.matches > 3) {
        assert.ok(mData.avgAdr <= 155, `ADR de mapa excessivo em ${mId} para ${name} em ${tf}: ${mData.avgAdr}`);
        assert.ok(mData.avgRating <= 2.10, `Rating de mapa excessivo em ${mId} para ${name} em ${tf}: ${mData.avgRating}`);
      }
    }

    // Timeframe statsCJ & tactical
    if (pData.statsCJ.matchesPlayed > 3) {
      assert.ok(pData.statsCJ.adr <= 155, `ADR excessivo em ${tf} para ${name}: ${pData.statsCJ.adr}`);
      assert.ok(pData.statsCJ.rating <= 2.10, `Rating excessivo em ${tf} para ${name}: ${pData.statsCJ.rating}`);
    }
    assert.strictEqual(pData.statsCJ.wins + pData.statsCJ.losses, pData.statsCJ.matchesPlayed, `Wins + Losses !== MatchesPlayed em ${tf} para ${name}`);
    assert.ok(pData.statsCJ.headshotPercentage >= 0 && pData.statsCJ.headshotPercentage <= 100, `HS% inválido em ${tf} para ${name}`);
    assert.ok(pData.tactical.clutchWins <= pData.tactical.clutchAttempts, `ClutchWins > ClutchAttempts em ${tf} para ${name}`);
  }
}

// 5. Total de Participações da Liga
assert.strictEqual(totalParticipationsAccum, 5067, `Total de participações acumuladas (${totalParticipationsAccum}) deve ser exatamente 5067`);
console.log('✓ Gate 3 Aprovado: Todos os 30 atletas passaram nos asserts estatísticos (ADR <= 155, Rating <= 2.10, wins+losses===matches, clutches consistentes, valveMatchmaking isolado, ELOs live sincronizados).');

// 6. Relatório de Diff Antes vs Depois
console.log('\n--- GATE 4: Integridade do Relatório de Diff Antes vs Depois ---');
const diffPath = path.join(rootDir, 'scripts', 'diff-sanitization-report.json');
assert.ok(fs.existsSync(diffPath), 'scripts/diff-sanitization-report.json deve existir');
const diffReport = JSON.parse(fs.readFileSync(diffPath, 'utf8'));
assert.strictEqual(diffReport.summary.totalAthletes, 30, 'Diff report deve conter 30 atletas');
assert.strictEqual(diffReport.summary.totalParticipationsBefore, 5191, 'Total participações antes deve ser 5191');
assert.strictEqual(diffReport.summary.totalParticipationsAfter, 5067, 'Total participações depois deve ser 5067');
assert.strictEqual(diffReport.summary.participationsPurged, 124, 'Participações expurgadas deve ser 124');
assert.strictEqual(diffReport.summary.athletesAffectedCount, 21, 'Atletas afetados deve ser 21');
assert.strictEqual(diffReport.summary.athletesUnaffectedCount, 9, 'Atletas não afetados deve ser 9');
console.log('✓ Gate 4 Aprovado: Relatório de diff antes vs depois 100% íntegro.');

console.log('\n================================================================');
console.log('🎉 SUCESSO: TODOS OS GATES DO DATA QUALITY ASSURANCE FORAM APROVADOS! 🛡️');
console.log('================================================================\n');
