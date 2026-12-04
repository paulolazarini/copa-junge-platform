// tests/test-copa-history.mjs
import assert from 'assert';
import { readFileSync } from 'node:fs';
import {
  getEditions,
  getEdition,
  getEditionTeamsWithStats,
  getEditionPlayers,
  getEditionMatches,
  getHallOfFame,
  hallOfFamePlayerName,
  loadHistoryData
} from '../services/copa-history.js';
import { renderBracketColumns, renderSpreadsheetStatsTable } from '../modules/historico.js';
import {
  historyEditionIdFromSeasonKey,
  historySeasonKeyFromEditionId,
  mergePortalSeasonsWithHistory
} from '../modules/portal-header.js';

async function runTests() {
  console.log("=== EXECUTANDO TESTES DE SERVIÇO COPA HISTORY ===");

  // 1. getEditions
  const editions = await getEditions();
  assert.deepStrictEqual(editions.map(edition => edition.id), ['cj7', 'cj6', 'cj5', 'cj4', 'cj3', 'cj2', 'cj1']);
  console.log("✓ getEditions:", editions.map(e => e.name).join(", "));
  const portalSeasons = mergePortalSeasonsWithHistory([
    {key: 'COPA_JUNGE_7', id: 'cj7-api', name: 'Copa Junge 7', status: 'active', order: 2, type: 'tournament'},
    {key: 'COPA_JUNGE_6', id: 'cj6-api', name: 'Copa Junge 6', status: 'finished', order: 3, type: 'tournament'},
    {key: 'COPA_JUNGE_5', name: 'Copa Junge 5', status: 'finished', order: 4, type: 'tournament'}
  ], editions);
  assert.deepStrictEqual(portalSeasons.map(season => season.key), [
    'COPA_JUNGE_7', 'COPA_JUNGE_6', 'COPA_JUNGE_5', 'COPA_JUNGE_4', 'COPA_JUNGE_3', 'COPA_JUNGE_2', 'COPA_JUNGE_1'
  ]);
  assert.strictEqual(portalSeasons.find(season => season.key === 'COPA_JUNGE_7').status, 'active');
  assert.strictEqual(portalSeasons.find(season => season.key === 'COPA_JUNGE_7').id, 'cj7-api');
  assert.strictEqual(portalSeasons.find(season => season.key === 'COPA_JUNGE_4').status, 'finished');
  assert.strictEqual(historyEditionIdFromSeasonKey('COPA_JUNGE_1'), 'cj1');
  assert.strictEqual(historyEditionIdFromSeasonKey('COPA_JUNGE_4'), 'cj4');
  assert.strictEqual(historyEditionIdFromSeasonKey('COPA_JUNGE_5'), 'cj5');
  assert.strictEqual(historyEditionIdFromSeasonKey('COPA_JUNGE_6'), 'cj6');
  assert.strictEqual(historyEditionIdFromSeasonKey('COPA_JUNGE_7'), '');
  assert.strictEqual(historySeasonKeyFromEditionId('cj6'), 'COPA_JUNGE_6');
  console.log('✓ Seletor global inclui CJ1–CJ7 e marca CJ7 em andamento');

  const [cj1, cj2, cj3] = await Promise.all(['cj1', 'cj2', 'cj3'].map(id => getEdition(id)));
  const legacyEditions = [cj1, cj2, cj3];
  for (const edition of legacyEditions) {
    for (const role of ['champion', 'runnerUp']) {
      const teamName = edition.metadata[role].teamName;
      const sourceRoster = edition.teams.find(team => team.name === teamName)?.players;
      assert(sourceRoster, `${edition.name}: a formação de ${teamName} deve existir na fonte oficial`);
      assert.deepStrictEqual(edition.metadata[role].lineup, sourceRoster, `${edition.name}: preservar a grafia da formação oficial de ${teamName}`);
      assert.strictEqual(edition.metadata[role].lineup.length, 5);
    }
  }
  assert.deepStrictEqual(legacyEditions.map(edition => [edition.teams.length, edition.matches.length, edition.matches.reduce((n, match) => n + match.maps.length, 0)]), [
    [4, 7, 9], [5, 13, 17], [6, 17, 35]
  ]);
  assert(legacyEditions.every(edition => edition.identityStatus === 'official' && edition.players.length > 0));
  assert.deepStrictEqual(legacyEditions.map(edition => edition.players.length), [20, 24, 30]);
  assert(legacyEditions.every(edition => edition.matches.every(match =>
    match.date === null && match.dateAmericaSaoPaulo === null &&
    match.resultSource.type === 'official-site' && match.youtubeStreams.length === 0 &&
    !match.matchId && !match.faceitUrl
  )), 'CJ1–CJ3 preservam a fonte oficial sem inventar data, ID de sala ou transmissão');

  const cj1Final = cj1.playoffs.grandFinal;
  assert.deepStrictEqual([cj1Final.teamA, cj1Final.teamB, cj1Final.scoreA, cj1Final.scoreB], ['Team Tohru', 'Team Daft', 1, 0]);
  assert.strictEqual(cj1Final.drawnMaps, 2);
  assert.deepStrictEqual(cj1Final.maps.map(map => [map.mapName, map.scoreA, map.scoreB]), [
    ['Inferno', 15, 15], ['Nuke', 16, 14], ['Overpass', 15, 15]
  ]);
  assert(renderBracketColumns(cj1.playoffs).includes('2 mapas empatados'));
  assert(cj1.matches.filter(match => match.phase === 'group').every(match => match.maps[0].mapName === null));
  assert.strictEqual(cj1.metadata.mvp.nickname, 'Junge');
  assert(cj1.teams.some(team => team.players.includes('junge')), 'Preserva grafias de jogador sem mesclar aliases');

  const fullW = cj2.standings.find(team => team.team === 'Full W');
  assert.deepStrictEqual([fullW.played, fullW.roundsWon, fullW.roundsLost, fullW.roundDiff], [4, 26, 48, -22]);
  assert(cj2.metadata.standingsNote.includes('48 rounds perdidos e saldo −22'));
  assert(cj2.metadata.standingsNote.includes('64 rounds perdidos e saldo −38'));
  assert(cj2.matches.every(match => match.maps.every(map => map.mapName === null)));
  assert.strictEqual(cj2.metadata.teamAliases['To Mirados'], 'To Mirados Árabes');
  assert(cj2.matches.some(match => match.sourceTeamA === 'To Mirados Árabes' && match.maps.some(map => map.sourceTeamA === 'To Mirados')));

  const missingCj3GroupFixture = cj3.metadata.sourceValidation.missing_group_pairings[0];
  assert.deepStrictEqual(missingCj3GroupFixture, ['4 Filhos de Francisco', 'Fofuria']);
  assert(!cj3.matches.some(match => match.phase === 'group' && new Set([match.teamA, match.teamB]).has('Fofuria') && new Set([match.teamA, match.teamB]).has('4 Filhos de Francisco')),
    'Não criar o confronto de grupos ausente na fonte CJ3');
  const cj3Anubis = cj3.matches.find(match => match.teamA === '4 Filhos de Francisco' && match.teamB === 'Al-Catra');
  assert.deepStrictEqual([cj3Anubis.maps[0].mapName, cj3Anubis.maps[0].scoreA, cj3Anubis.maps[0].scoreB], ['Anúbis', 11, 6]);
  assert(cj3Anubis.sourceNotes[0].includes('preservado sem inferir WO ou correção'));
  assert.strictEqual(cj3.metadata.teamAliases['Inimigos CLT'], 'Inimigos da CLT');
  assert(cj3.matches.some(match => match.maps.some(map => map.sourceTeamA === 'Inimigos CLT')));
  console.log('✓ CJ1–CJ3 oficial: 37 séries e 61 mapas, com ausências e divergências preservadas');

  const cj4 = await getEdition('cj4');
  assert.strictEqual(cj4.players.length, 30);
  assert.strictEqual(cj4.id, 'cj4');
  assert.strictEqual(cj4.identityStatus, 'official');
  assert.strictEqual(cj4.metadata.sourceObjectKey, '4');
  assert.strictEqual(cj4.matches.length, 18);
  assert.strictEqual(cj4.matches.filter(match => match.phase === 'group').length, 15);
  assert.strictEqual(cj4.matches.reduce((count, match) => count + match.maps.length, 0), 38);
  assert.strictEqual(cj4.matches.filter(match => match.youtubeStreams?.length).length, 14);
  assert.strictEqual(cj4.matches.flatMap(match => match.youtubeStreams || []).length, 16);
  assert(cj4.matches.every(match => match.maps.every(map => map.source === 'official-site')));
  assert.deepStrictEqual(cj4.matches.filter(match => !match.youtubeStreams?.length).map(match => match.teamA + ' × ' + match.teamB), [
    'Fofuria × Pégaqui', 'Alastralis × Fofuria', 'NIB × Fofuria', 'Pégaqui × 9Pedros'
  ]);
  const cj4MijoNib = cj4.matches.find(match => match.candidateId === 'cj4-candidate-01');
  assert.deepStrictEqual([cj4MijoNib.teamA, cj4MijoNib.teamB], ['Made in Joinville', 'NIB']);
  assert.deepStrictEqual([cj4MijoNib.scoreA, cj4MijoNib.scoreB], [1, 1]);
  assert.deepStrictEqual(cj4MijoNib.maps.map(map => [map.mapName, map.scoreA, map.scoreB]), [['de_inferno', 9, 13], ['de_anubis', 13, 11]]);
  assert.strictEqual(cj4MijoNib.mapResults[0].status, 'visually-confirmed');
  assert.deepStrictEqual([cj4MijoNib.mapResults[0].mapName, cj4MijoNib.mapResults[0].teamAScore, cj4MijoNib.mapResults[0].teamBScore], ['de_anubis', 13, 11]);
  assert.strictEqual(cj4MijoNib.unknownVideoResults[0].status, 'unknown', 'A observação visual incompleta permanece separada do resultado oficial');
  const cj4GroupFinalPair = cj4.matches.find(match => match.candidateId === 'cj4-candidate-10');
  const cj4Final = cj4.matches.find(match => match.candidateId === 'cj4-candidate-14');
  assert.deepStrictEqual([cj4GroupFinalPair.scoreA, cj4GroupFinalPair.scoreB], [2, 0]);
  assert.deepStrictEqual(cj4GroupFinalPair.maps.map(map => [map.mapName, map.scoreA, map.scoreB]), [['de_ancient', 13, 7], ['de_anubis', 13, 5]]);
  assert.deepStrictEqual([cj4Final.scoreA, cj4Final.scoreB], [2, 0]);
  assert.deepStrictEqual(cj4Final.maps.map(map => [map.mapName, map.scoreA, map.scoreB]), [['de_ancient', 13, 11], ['de_anubis', 16, 14]]);
  assert.strictEqual(cj4Final.mapResults[0].status, 'visually-confirmed', 'O resultado visual do VOD é mantido como evidência independente');
  assert.strictEqual(cj4Final.teamB, 'NIB');
  assert.strictEqual(cj4Final.teamNameResolution.status, 'confirmed-by-official-source');
  assert(cj4Final.youtubeStreams[0].title.includes('Ninjas in Babylonia'), 'Preserva o título original do VOD');
  assert(cj4.metadata.standingsNote.includes('Made in Joinville 3 e Pégaqui 1'), 'Preserva os pontos publicados e registra a divergência');
  assert.strictEqual(cj4.standings.find(team => team.team === 'Made in Joinville').pts, 3);
  assert.strictEqual(cj4.standings.find(team => team.team === 'Made in Joinville').pointsCalculatedFromMaps, 4);
  assert.strictEqual(cj4.teams.reduce((count, team) => count + team.players.length, 0), 30);
  assert.strictEqual(cj4.playoffs.semiFinals.length, 2);
  assert.strictEqual(cj4.playoffs.grandFinal.sourceMatchKey, cj4Final.sourceMatchKey);
  const cj4BracketHtml = renderBracketColumns(cj4.playoffs);
  assert(cj4BracketHtml.includes('Semifinais') && cj4BracketHtml.includes('🏆 Grande Final'));
  assert(!cj4BracketHtml.includes('Quartas de Final'), 'O esquema semifinal+final da CJ4 deve renderizar sem depender do ID da edição');
  assert(renderBracketColumns({}).includes('Chaveamento não documentado'));
  const importedSource = (await loadHistoryData()).spreadsheetStatsSource;
  assert.strictEqual(importedSource.cupRecordCount, 104);
  assert.deepStrictEqual(['cj1', 'cj2', 'cj3', 'cj4'].map(id => importedSource.cupTabs[id].recordCount), [20, 24, 30, 30]);
  assert.strictEqual(importedSource.allTime.recordCount, 42);
  assert.strictEqual(cj1.spreadsheetStats.records.length, 20);
  assert.strictEqual(cj2.spreadsheetStats.records.length, 24);
  assert.strictEqual(cj3.spreadsheetStats.records.length, 30);
  assert.strictEqual(cj4.spreadsheetStats.records.length, 30);
  const rawCj1Junge = cj1.spreadsheetStats.records.find(row => row.PLAYER === 'JUNGE');
  assert.strictEqual(rawCj1Junge['%HS'], '20.24', 'Preservar o cabeçalho e o percentual bruto da planilha');
  assert.strictEqual(rawCj1Junge.DIFF, '45', 'Preservar o diferencial bruto sem renomear ou recalcular');
  const rawAllTimeJunge = importedSource.allTime.records.find(row => row['Unnamed: 0']?.trim().toLowerCase() === 'junge');
  assert.strictEqual(rawAllTimeJunge['Títulos'], '3', 'Preservar o valor original da aba consolidada');
  const cj4StatsHTML = renderSpreadsheetStatsTable(cj4.name, cj4.spreadsheetStats);
  assert(cj4StatsHTML.includes('data-source-sheet="Copa 4"'));
  assert(cj4StatsHTML.includes('<th scope="col">Diff</th>') && cj4StatsHTML.includes('<th scope="col">HS%</th>'));
  assert(cj4StatsHTML.includes('53,92%') && cj4StatsHTML.includes('data-raw-value="53.924050632911396"'), 'Mostrar HS% legível sem descartar o valor bruto');
  const cj2StatsHTML = renderSpreadsheetStatsTable(cj2.name, cj2.spreadsheetStats);
  assert(cj2StatsHTML.includes('34,67%') && cj2StatsHTML.includes('data-raw-value="0.3466666666666667"'), 'Converter HS% fracionário apenas na apresentação');
  assert(cj4StatsHTML.includes('junge'), 'A tabela renderiza linhas brutas sem normalizar a grafia dos jogadores');
  const missingCellHTML = renderSpreadsheetStatsTable(cj4.name, {
    ...cj4.spreadsheetStats,
    records: [{ ...cj4.spreadsheetStats.records[0], 'HS%': '' }]
  });
  assert(missingCellHTML.includes('aria-label="Valor ausente na fonte">—</td>'), 'Exibir campo ausente como travessão, sem transformar vazio em zero');
  console.log('✓ Estatísticas de CJ1–CJ4: 104 linhas brutas rastreadas; aba consolidada de 42 linhas preservada');
  console.log('✓ CJ4 oficial: 18 séries, 38 mapas, 14 jogos associados a 16 VODs; quatro sem transmissão encontrada');

  // 2. getEdition CJ5
  const cj5 = await getEdition('cj5');
  assert.strictEqual(cj5.id, 'cj5');
  assert.strictEqual(cj5.metadata.champion.teamName, '9G');
  assert.strictEqual(cj5.metadata.runnerUp.teamName, 'Tiltality');
  assert.strictEqual(cj5.metadata.mvp.nickname, 'rhandreco');
  assert.strictEqual(cj5.teams.length, 7);
  assert.strictEqual(cj5.matches.length, 22);
  assert.strictEqual(cj5.matches.filter(match => match.matchId).length, 21, 'A reconstrução da planilha fica separada das 21 salas FACEIT identificadas');
  assert.strictEqual(cj5.players.length, 54);
  const mauzTotonationReconstruction = cj5.matches.find(match => match.evidenceType === 'spreadsheet-reconstruction');
  assert(mauzTotonationReconstruction, 'Mauz × t0t0NATION deve aparecer como resultado reconstruído da planilha');
  assert.deepStrictEqual([mauzTotonationReconstruction.teamA, mauzTotonationReconstruction.teamB], ['Mauz em Esports', 't0t0NATION']);
  assert.deepStrictEqual([mauzTotonationReconstruction.scoreA, mauzTotonationReconstruction.scoreB], [1, 1]);
  assert.deepStrictEqual(mauzTotonationReconstruction.maps.map(map => [map.mapName, map.scoreA, map.scoreB]), [
    ['de_dust2', 13, 9], ['de_mirage', 8, 13]
  ]);
  assert.strictEqual(mauzTotonationReconstruction.resultSource.type, 'spreadsheet-reconstruction');
  assert.strictEqual(mauzTotonationReconstruction.matchId, undefined, 'Não inventar ID FACEIT');
  assert.strictEqual(mauzTotonationReconstruction.faceitUrl, undefined, 'Não inventar URL de sala');
  assert.deepStrictEqual(mauzTotonationReconstruction.youtubeStreams.map(stream => stream.videoId), ['tJb2tcefyCQ'], 'O título e a data pública ligam o VOD ao único registro CJ5 do par; manter a ressalva de reconstrução');
  assert.strictEqual(mauzTotonationReconstruction.sourceMatchKey, 'cj5:spreadsheet-reconstruction:mauz-totonation');
  assert.strictEqual(cj5.metadata.awards.length, 12, '12 prêmios oficiais do CJ5 Awards');
  assert.strictEqual(cj5.metadata.awards.find(a => a.title === 'Clutch Master')?.player, 'LEON1D4S');
  assert.strictEqual(cj5.metadata.awards.find(a => a.title === 'King of Aces')?.player, 'LEON1D4S');
  assert.strictEqual(cj5.metadata.awards.find(a => a.title === 'Bomberman')?.player, 'bobz1k4hs');
  assert.strictEqual(cj5.metadata.awards.find(a => a.title === 'Melhor Entry')?.player, 'rogeriN-xddd');
  assert.strictEqual(cj5.metadata.generalStats.mapsPlayed, 54, '54 mapas jogados na CJ5');
  assert.strictEqual(cj5.metadata.generalStats.roundsPlayed, 1669, '1669 rounds disputados na CJ5');
  console.log("✓ getEdition CJ5: 9G campeão, rhandreco MVP, 7 times, prêmios e estatísticas do CJ Awards");

  // 3. getEdition CJ6
  const cj6 = await getEdition('cj6');
  assert.strictEqual(cj6.id, 'cj6');
  assert.strictEqual(cj6.metadata.champion.teamName, 'Pynarol');
  assert.strictEqual(cj6.metadata.runnerUp.teamName, 'Jubentus');
  assert.strictEqual(cj6.teams.length, 8);
  assert.strictEqual(cj6.matches.length, 21);
  assert.strictEqual(cj6.players.length, 55);
  for (const edition of [...legacyEditions, cj4, cj5, cj6]) {
    for (const role of ['champion', 'runnerUp']) {
      const teamName = edition.metadata[role].teamName;
      const sourceRoster = edition.teams.find(team => team.name === teamName)?.players;
      assert(sourceRoster, `${edition.name}: roster de ${teamName} deve ser localizável sem alias fuzzy`);
      assert.deepStrictEqual(edition.metadata[role].lineup, sourceRoster, `${edition.name}: grafias individuais devem coincidir exatamente com o roster`);
    }
  }
  const cj5BracketHtml = renderBracketColumns(cj5.playoffs);
  assert(cj5BracketHtml.includes('Quartas de Final') && cj5BracketHtml.includes('Semifinais'));
  const cj6BracketHtml = renderBracketColumns(cj6.playoffs);
  assert(cj6BracketHtml.includes('Semifinais (Upper & Lower)'));
  console.log("✓ getEdition CJ6: Pynarol campeão, Jubentus vice, 8 times, 21 partidas");

  // 4. getEdition CJ7
  const cj7 = await getEdition('cj7');
  assert.strictEqual(cj7.id, 'cj7');
  assert.strictEqual(cj7.status, 'ongoing');
  assert.strictEqual(cj7.teams.length, 6);
  assert.strictEqual(cj7.matches.length, 12);
  const cj7Vods = cj7.matches.filter(match => match.youtubeStreams?.length).map(match => match.youtubeStreams[0].url);
  assert.deepStrictEqual(cj7Vods, [
    'https://www.youtube.com/watch?v=bi0bhX35pIA',
    'https://www.youtube.com/watch?v=PLQKwZNoQ90',
    'https://www.youtube.com/watch?v=1NJUOvb5uYA&t=6152s',
  ], 'CJ7 só tem os VODs oficiais da R1');
  assert(cj7.matches.filter(match => match.round !== 1).every(match => !match.youtubeStreams?.length), 'Não inventar links de transmissão na fonte histórica');
  console.log("✓ getEdition CJ7: em andamento, 6 equipes; agendamentos históricos preservados sem novos links");

  // 5. getEditionTeamsWithStats
  const teamsWithStats = await getEditionTeamsWithStats('cj6');
  assert.strictEqual(teamsWithStats.length, 8);
  const pynarol = teamsWithStats.find(t => t.name === 'Pynarol');
  assert(pynarol, "Pynarol deve estar presente");
  assert(pynarol.roster.length === 5, "Pynarol deve ter 5 jogadores no elenco");
  const junge = pynarol.roster.find(p => p.nickname === 'jungee-');
  assert(junge && junge.isCaptain, "Junge deve ser reconhecido como capitão do Pynarol pelo alias no elenco");
  const cisseille = teamsWithStats.find(t => t.id === 'cisseille');
  assert.strictEqual(cisseille?.captain, 'Cissu', 'Cissu deve ser capitão do Olympique de Cisseille');
  assert(cisseille?.roster.find(p => p.nickname === 'Cissuu')?.isCaptain, 'Cissuu deve ser reconhecido como capitão do Cisseille');
  const qarabagre = teamsWithStats.find(t => t.id === 'qarabagre');
  assert.strictEqual(qarabagre?.captain, 'pedroB', 'pedroB deve ser capitão do Qarabagre');
  assert(qarabagre?.roster.find(p => p.nickname === 'pedr0bear')?.isCaptain, 'pedr0bear deve ser reconhecido como capitão do Qarabagre');
  const shakhtar = teamsWithStats.find(t => t.id === 'shakhtar');
  assert.strictEqual(shakhtar?.captain, 'Rogerin', 'Rogerin deve ser capitão do Shakthar');
  assert(shakhtar?.roster.find(p => p.nickname === 'L1TTLE-xddd')?.isCaptain, 'L1TTLE-xddd (Rogerin) deve ser reconhecido como capitão do Shakthar');
  const lau = teamsWithStats.find(t => t.id === 'lau');
  assert.strictEqual(lau?.captain, 'Daft', 'Daft deve ser capitão da La U');
  assert(lau?.roster.find(p => p.nickname === 'daftzera')?.isCaptain, 'daftzera deve ser reconhecido como capitão da La U');
  const jubentus = teamsWithStats.find(t => t.id === 'jubentus');
  assert.strictEqual(jubentus?.captain, 'Juba', 'Juba deve ser capitão da Jubentus');
  assert(jubentus?.roster.find(p => p.nickname === 'Jubale')?.isCaptain, 'Jubale deve ser reconhecido como capitão da Jubentus');
  const cj6Edition = await getEdition('cj6');
  assert.strictEqual(cj6Edition.metadata.runnerUp.captain, 'Juba', 'Juba deve ser capitão vice-campeão da CJ6');

  const cj5TeamsWithStats = await getEditionTeamsWithStats('cj5');
  const nineG = cj5TeamsWithStats.find(team => team.name === '9G');
  assert(nineG?.roster.find(player => player.nickname === 'umone1')?.isCaptain, 'Umone1 deve ser capitão da 9G');
  const tiltality = cj5TeamsWithStats.find(team => team.name === 'Tiltality');
  assert.strictEqual(tiltality?.captain, 'Leo1800', 'Leo1800 deve ser capitão da Tiltality na CJ5');
  assert(tiltality?.roster.find(player => player.nickname === 'Leo1800')?.isCaptain, 'Leo1800 deve ser reconhecido como capitão da Tiltality');
  const cj5Edition = await getEdition('cj5');
  assert.strictEqual(cj5Edition.metadata.runnerUp.captain, 'Leo1800', 'Leo1800 deve ser capitão vice-campeão da CJ5');
  const cj4TeamsWithStats = await getEditionTeamsWithStats('cj4');
  const alastralis = cj4TeamsWithStats.find(team => team.name === 'Alastralis');
  assert(alastralis?.roster.find(player => player.nickname === 'Junge')?.isCaptain, 'Junge deve ser capitão da Alastralis');
  assert.strictEqual(alastralis?.logo, '/assets/teams/alastralis.png', 'Logo da Alastralis na CJ4');
  const nib = cj4TeamsWithStats.find(team => team.name === 'NIB');
  assert.strictEqual(nib?.captain, 'Chico', 'Chico deve ser capitão da NIB na CJ4');
  const cj4Edition = await getEdition('cj4');
  assert.strictEqual(cj4Edition.metadata.runnerUp.captain, 'Chico', 'Chico deve ser capitão vice-campeão da CJ4');
  assert.strictEqual(cj4Edition.metadata.champion.logo, '/assets/teams/alastralis.png', 'Logo de campeão da Alastralis na CJ4');

  const cj3TeamsWithStats = await getEditionTeamsWithStats('cj3');
  const fofuria = cj3TeamsWithStats.find(team => team.name === 'Fofuria');
  assert.strictEqual(fofuria?.captain, 'Pimpaum', 'Pimpaum deve ser capitão da Fofuria na CJ3');
  assert(fofuria?.roster.find(player => player.nickname === 'Pimpão')?.isCaptain, 'Pimpão deve ser reconhecido como capitão da Fofuria');
  const cj3Edition = await getEdition('cj3');
  assert.strictEqual(cj3Edition.metadata.runnerUp.captain, 'Pimpaum', 'Pimpaum deve ser capitão vice-campeão da CJ3');
  console.log("✓ getEditionTeamsWithStats: capitães corrigidos na Fofuria (Pimpaum), NIB (Chico), Alastralis, 9G e Pynarol");

  // 6. getEditionPlayers com filtros e ordenação
  const topPlayersCJ5 = await getEditionPlayers('cj5', { sortBy: 'rating', sortDir: 'desc' });
  assert.strictEqual(topPlayersCJ5[0].nickname, 'rhandreco');
  assert(topPlayersCJ5[0].rating >= 1.7, "rhandreco rating deve ser >= 1.70");

  const pot1Players = await getEditionPlayers('cj5', { pot: 1 });
  assert(pot1Players.every(p => p.pot === 1), "Todos os atletas filtrados devem ser Pote 1");

  const searchPlayers = await getEditionPlayers('cj6', { search: 'nollan' });
  assert.strictEqual(searchPlayers.length, 1);
  assert.strictEqual(searchPlayers[0].nickname, 'nollan9');
  console.log("✓ getEditionPlayers: filtros de busca, pote e ordenação validados com precisão");

  // 7. getEditionMatches
  const matchesCJ6 = await getEditionMatches('cj6', { team: 'Pynarol' });
  assert(matchesCJ6.length > 0, "Deve retornar partidas do Pynarol");
  console.log("✓ getEditionMatches: filtro de partidas por time aprovado");

  const linkedCJ5 = cj5.matches.filter(match => match.youtubeStreams?.length);
  assert.strictEqual(linkedCJ5.length, 22, '21 confrontos com sala e um confronto reconstruído com VOD identificado por par e edição');
  const cj5Final = cj5.playoffs.grandFinal;
  assert.strictEqual(cj5Final.matchId, '1-7b0e3c19-e249-4a9a-a60b-4c79a6d1fb2d');
  assert.deepStrictEqual(cj5Final.youtubeStreams.map(stream => stream.videoId), ['vcl7ioipHRs']);
  const linkedCJ6SourceIds = new Set(cj6.matches.filter(match => match.youtubeStreams?.length).map(match => match.matchId));
  assert.strictEqual(linkedCJ6SourceIds.size, 20, '20 IDs de sala vinculados dentro de 19 confrontos-fonte; Shakhtar×La U agrega duas salas');
  const shakhtarLaUMatches = cj6.matches.filter(match => ['1-9c956e03-8b5c-4a5b-9ea1-1a415205d3fd', '1-9b5cbd5a-62dd-495c-a401-809dc57a2d5a'].includes(match.matchId));
  assert.deepStrictEqual(shakhtarLaUMatches.map(match => match.youtubeStreams.find(stream => stream.videoId === 'QzQOU80tjQc')?.startSeconds), [4556, 7457],
    'Os dois BO1 Shakhtar×La U devem abrir os trechos distintos da live');
  assert(cj6.matches.find(match => match.matchId === '1-e432ed82-d56c-48d7-b9de-5d9f2c9532a2')?.youtubeStreams === undefined,
    'Tiebreak BGD×Qarabagre permanece sem link por falta de uma live correspondente identificada');
  assert(cj7.matches.filter(match => match.round !== 1).every(match => !match.youtubeStreams?.length), 'CJ7 só tem links nas partidas da R1');
  assert(cj6.playoffs.grandFinal.youtubeStreams.some(stream => stream.videoId === 'KMb-S5srgww'));
  assert(cj6.playoffs.grandFinal.youtubeStreams.some(stream => stream.videoId === '3X05oPOO3vE'));
  assert.deepStrictEqual(cj6.playoffs.grandFinal.youtubeStreams.map(stream => stream.startSeconds), [2405, 3605],
    'Os dois VODs da final devem abrir em trechos de gameplay confirmados');
  assert.deepStrictEqual(cj6.matches.find(match => match.matchId === cj6.playoffs.grandFinal.matchId)?.youtubeStreams.map(stream => stream.startSeconds), [2405, 3605],
    'A cópia de Histórico de Confrontos deve manter os timestamps da final');
  const laUBarcelonaLowerQuarterfinal = cj6.playoffs.quarterFinals.find(match => match.matchId === '1-9559704e-435b-4f5e-8a88-202a6dc3919b');
  assert.deepStrictEqual(laUBarcelonaLowerQuarterfinal.youtubeStreams.map(stream => stream.videoId), ['v7QfG082hw8'],
    'Somente o VOD identificado como quartas fica ligado; o VOD Play-In permanece sem associação');
  assert.deepStrictEqual(cj6.matches.find(match => match.matchId === laUBarcelonaLowerQuarterfinal.matchId)?.youtubeStreams.map(stream => stream.videoId), ['v7QfG082hw8'],
    'A cópia da lista de partidas mantém o mesmo vínculo de quartas do bracket');
  const streamAudit = JSON.parse(readFileSync(new URL('../data/copa-junge-stream-audit.json', import.meta.url), 'utf8'));
  assert.strictEqual(streamAudit.channelInventory.uniquePublicVideoCount, 80);
  assert.strictEqual(streamAudit.summary.youtubeChannel.linkedVideos, 67);
  assert.strictEqual(streamAudit.unmatchedVideos.length, 13);
  assert(streamAudit.associations.every(association => association.season && (association.matchIds?.length || association.sourceMatchKey) && association.teams && association.streams?.length &&
    association.streams.every(stream => stream.videoId && stream.url && stream.evidence)),
  'Cada associação da auditoria deve registrar temporada, partida, equipes, URL e evidência');
  assert(streamAudit.unmatchedVideos.every(video => video.videoId && video.url && video.reason),
    'Cada live sem vínculo deve preservar URL e motivo auditável');
  assert(streamAudit.associations.every(association => association.season !== 'CJ7'), 'A auditoria não deve associar transmissões à CJ7');
  assert.strictEqual(streamAudit.summary.CJ5.linkedReconstructedRecords, 1);
  assert(!streamAudit.unmatchedOfficialMatches.some(match => match.season === 'CJ5' && match.teams === 'Mauz em Esports × t0t0NATION'));
  assert(!streamAudit.unmatchedVideos.some(video => video.videoId === 'tJb2tcefyCQ'));
  const mauzTotonationInventory = streamAudit.channelInventory.videos.find(video => video.videoId === 'tJb2tcefyCQ');
  assert.strictEqual(mauzTotonationInventory.status, 'matched');
  for (const [season, associationCount, matchIdCount, videoCount] of [['CJ5', 26, 26, 29], ['CJ6', 19, 20, 22]]) {
    const associations = streamAudit.associations.filter(association => association.season === season);
    const roomIds = new Set(associations.flatMap(association => association.matchIds || []));
    const matchedVideos = streamAudit.channelInventory.videos.filter(video => video.status === 'matched' && video.references?.some(reference => reference.season === season));
    assert.strictEqual(associations.length, associationCount, `${season}: registros de confrontos associados`);
    assert.strictEqual(roomIds.size, matchIdCount, `${season}: IDs de salas cobertos no mapa de evidências`);
    assert.strictEqual(matchedVideos.length, videoCount, `${season}: VODs distintos associados`);
  }
  console.log('✓ Links CJ5/CJ6 validados por partida; CJ7 sem vínculos');

  // 8. getHallOfFame
  const hof = await getHallOfFame();
  assert(hof.champions.length >= 2, "Hall of Fame deve conter campeões da CJ5 e CJ6");
  assert(hof.medalTable.length > 0, "Quadro de medalhas deve conter atletas premiados");
  assert(hof.champions.every(edition => edition.date && edition.captain), 'Dados ausentes de data e capitão devem ter rótulos honestos');
  assert.deepStrictEqual(
    [hof.champions.find(edition => edition.editionId === 'cj1').date, hof.champions.find(edition => edition.editionId === 'cj1').captain],
    ['Data indisponível', 'Não informado']
  );
  const rhandrecoMedals = hof.medalTable.find(entry => entry.nickname === 'rhandreco');
  assert.strictEqual(rhandrecoMedals.gold, 3, "rhandreco também agrega o ouro de CJ4 grafado como Rhandreco");
  const expectedSilvers = new Map();
  for (const edition of [...legacyEditions, cj4, cj5, cj6]) {
    const title = `${edition.name} (${edition.metadata.runnerUp.teamName})`;
    for (const nickname of new Set(edition.metadata.runnerUp.lineup.map(hallOfFamePlayerName))) {
      expectedSilvers.set(nickname, [...(expectedSilvers.get(nickname) || []), title]);
    }
  }
  for (const [nickname, titles] of expectedSilvers) {
    const medal = hof.medalTable.find(entry => entry.nickname === nickname);
    assert(medal, `${nickname} deve aparecer no quadro de medalhas`);
    assert.strictEqual(medal.silver, titles.length, `${nickname}: contagem de vice-campeonatos`);
    assert.deepStrictEqual(medal.silverTitles, titles, `${nickname}: edições exatas dos vice-campeonatos`);
  }
  const jungeMedals = hof.medalTable.find(entry => entry.nickname === 'Junge');
  assert.strictEqual(jungeMedals?.gold, 4, 'Junge/junge/jungee- devem contar os quatro títulos da mesma pessoa');
  assert.deepStrictEqual([...jungeMedals.titles].sort(), [
    'Copa Junge 1 (Team Tohru)', 'Copa Junge 2 (Cacetasso)',
    'Copa Junge 4 (Alastralis)', 'Copa Junge 6 (Pynarol)'
  ].sort());
  assert.strictEqual(hof.medalTable.some(entry => entry.nickname === 'junge'), false);
  const umoneMedals = hof.medalTable.find(entry => entry.nickname === 'Umone1');
  assert.deepStrictEqual([umoneMedals?.gold, umoneMedals?.silver, umoneMedals?.participations], [1, 1, 2]);
  assert.strictEqual(hof.medalTable.some(entry => entry.nickname === 'umone1'), false);
  assert.deepStrictEqual(
    ['cj4', 'cj5', 'cj6'].map(id => hof.champions.find(edition => edition.editionId === id)?.captain),
    ['Junge', 'Umone1', 'Junge'],
    'Os capitães campeões seguem as correções informadas pelo usuário'
  );
  const alastralisChamp = hof.champions.find(edition => edition.editionId === 'cj4');
  assert.strictEqual(alastralisChamp?.logo, '/assets/teams/alastralis.png', 'Logo da Alastralis no Hall da Fama');
  const aliasCounts = [
    ['Dhigo', 2, 0, 2], ['B1t', 2, 1, 3], ['Messias', 0, 2, 2],
    ['JapaMarley', 1, 1, 2], ['Matheusgsr1', 1, 1, 2], ['Léo', 0, 3, 3],
    ['Junge', 4, 0, 4], ['Umone1', 1, 1, 2], ['rhandreco', 3, 0, 3], ['iAgoLas', 1, 1, 2]
  ];
  for (const [nickname, gold, silver, participations] of aliasCounts) {
    const rows = hof.medalTable.filter(entry => entry.nickname === nickname);
    assert.strictEqual(rows.length, 1, `${nickname}: existe uma linha por identidade canônica`);
    assert.deepStrictEqual([rows[0].gold, rows[0].silver, rows[0].participations], [gold, silver, participations], `${nickname}: medalhas e participações agregadas`);
  }
  assert.strictEqual(hof.medalTable.length, 40, 'Variações históricas reduzem o quadro a 40 identidades premiadas');
  assert.strictEqual(hof.medalTable.reduce((sum, entry) => sum + entry.gold, 0), 30);
  assert.strictEqual(hof.medalTable.reduce((sum, entry) => sum + entry.silver, 0), 30);
  assert.strictEqual(hof.medalTable.reduce((sum, entry) => sum + entry.participations, 0), 60);
  assert.strictEqual(hof.medalTable.filter(entry => entry.silver > 0).length, 25);
  const medalRankOrder = [...hof.medalTable]
    .sort((a, b) => b.gold - a.gold || b.silver - a.silver || a.nickname.localeCompare(b.nickname, 'pt-BR'))
    .map(entry => entry.nickname);
  assert.deepStrictEqual(hof.medalTable.map(entry => entry.nickname), medalRankOrder,
    'Empates de medalhas são desfeitos pelo nome; participações não interferem no ranking');
  const historyModule = readFileSync(new URL('../modules/historico.js', import.meta.url), 'utf8');
  const hofTemplate = historyModule.slice(historyModule.indexOf('<!-- QUADRO HISTÓRICO DE MEDALHAS -->'));
  assert(!hofTemplate.includes('Participações'), 'A coluna de participações não deve aparecer no Hall da Fama');
  assert(!hofTemplate.includes('m.participations'), 'Nenhuma linha responsiva deve renderizar contagens de participações');
  assert.strictEqual((hofTemplate.match(/<th scope="col"/g) || []).length, 6, 'O quadro mantém seis cabeçalhos acessíveis');
  const historyData = await loadHistoryData();
  assert(historyData.editions.cj6.metadata.champion.lineup.includes('dhigo92'), 'Os nomes originais continuam nas fontes históricas');
  assert(hof.champions.find(edition => edition.editionId === 'cj6').lineup.includes('Dhigo'));
  assert.strictEqual(hof.champions.find(edition => edition.editionId === 'cj6').lineup.filter(name => name === 'Dhigo').length, 1);
  assert.strictEqual(hof.mvps.filter(entry => entry.nickname === 'rhandreco').length, 3, 'Os MVPs com grafias confirmadas também são agrupados');
  const originalCj6Lineup = [...historyData.editions.cj6.metadata.champion.lineup];
  try {
    historyData.editions.cj6.metadata.champion.lineup.push('Dhigo');
    const duplicateLineupHof = await getHallOfFame();
    const dhigo = duplicateLineupHof.medalTable.find(entry => entry.nickname === 'Dhigo');
    assert.deepStrictEqual([dhigo.gold, dhigo.participations], [2, 2], 'Aliases repetidos no mesmo elenco não duplicam edição/time');
    assert.strictEqual(duplicateLineupHof.champions.find(edition => edition.editionId === 'cj6').lineup.filter(name => name === 'Dhigo').length, 1);
  } finally {
    historyData.editions.cj6.metadata.champion.lineup.splice(0, historyData.editions.cj6.metadata.champion.lineup.length, ...originalCj6Lineup);
  }
  for (const path of ['../assets/awards/bagre-champion-trophy.png', '../assets/awards/bagre-runner-up-silver-medal.png']) {
    const png = readFileSync(new URL(path, import.meta.url));
    assert.deepStrictEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${path} precisa ser PNG válido`);
    assert.strictEqual(png.readUInt32BE(16), 1254, `${path}: largura do asset fornecido`);
    assert.strictEqual(png.readUInt32BE(20), 1254, `${path}: altura do asset fornecido`);
    assert.strictEqual(png[25], 6, `${path}: preservar transparência RGBA`);
  }
  console.log("✓ getHallOfFame: aliases explícitos, 40 identidades, Junge com 4 títulos, 30 ouros, 30 pratas e 60 participações deduplicadas");

  console.log("\n==========================================");
  console.log("TODOS OS TESTES DE SERVIÇO FORAM APROVADOS!");
  console.log("==========================================");
}

runTests().catch(err => {
  console.error("FALHA NOS TESTES:", err);
  process.exit(1);
});
