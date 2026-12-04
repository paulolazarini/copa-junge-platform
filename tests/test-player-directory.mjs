import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getHallOfFame, getHallOfFamePlayerAliases, hallOfFamePlayerName, loadHistoryData } from '../services/copa-history.js';
import {
  addLegacyParticipantIds,
  buildPlayerDirectory,
  resolveDirectoryPlayer,
  searchPlayerDirectory,
} from '../modules/player-directory.js';

const history = await loadHistoryData();
const identityRegistry = JSON.parse(readFileSync(new URL('../data/player-identities.json', import.meta.url), 'utf8'));
const scout = JSON.parse(readFileSync(new URL('../scout-cj7.json', import.meta.url), 'utf8'));
const cj7Stats = JSON.parse(readFileSync(new URL('../data/cj7-stats.json', import.meta.url), 'utf8'));
const directory = buildPlayerDirectory(history, identityRegistry);
const hallOfFame = await getHallOfFame();
const persistedIdentityIds = new Set(identityRegistry.identities.map(identity => identity.id));

assert.equal(identityRegistry.summary.baselineProfiles, 104, 'A migração parte dos 104 perfis já publicados');
assert.equal(identityRegistry.summary.profilesAfterVerifiedIdMerges, 99);
assert.equal(identityRegistry.summary.profilesAfterConfirmedAliasMerges, 98);
assert.equal(identityRegistry.summary.profilesAfterNameVariantMerges, 81);
assert.equal(identityRegistry.summary.nameVariantMerges, 17);
assert.equal(identityRegistry.summary.confirmedAliasMergesAfterVerifiedIdMerges, 1);
assert.equal(identityRegistry.summary.confirmedSteamProfiles, 30);
assert.equal(identityRegistry.summary.pendingSteamProfiles, 51);
assert.equal(identityRegistry.summary.baselineProfilesCoveredBySteamId, 34);
assert.equal(identityRegistry.summary.steamIdCollisions, 0);
assert.equal(identityRegistry.summary.faceitIdConflicts, 0);
assert.equal(identityRegistry.summary.ambiguousRosterLinks, 0);
assert.equal(identityRegistry.summary.verifiedIdMerges, 5,
  'Cinco grupos de nicks anteriores foram unidos por IDs FACEIT estáveis, não por semelhança de nick');
assert.equal(identityRegistry.summary.baselineProfiles - identityRegistry.summary.verifiedIdMerges,
  identityRegistry.summary.profilesAfterVerifiedIdMerges);
assert.equal(identityRegistry.summary.profilesAfterVerifiedIdMerges
  - identityRegistry.summary.confirmedAliasMergesAfterVerifiedIdMerges, 98);
assert.equal(identityRegistry.summary.profilesAfterConfirmedAliasMerges
  - identityRegistry.summary.nameVariantMerges, identityRegistry.summary.profilesAfterNameVariantMerges);
assert.equal(identityRegistry.verifiedIdMergeEvidence.length, 5);
for (const merge of identityRegistry.verifiedIdMergeEvidence) {
  assert.equal(merge.stableIdType, 'FACEIT playerId');
  assert.equal(identityRegistry.faceitIdentityBindings.find(binding => binding.faceitId === merge.stableId)?.identityId,
    merge.identityId, `Evidência FACEIT persistida para ${merge.names.join(' + ')}`);
}

assert.equal(directory.players.length, 81);
const liveDirectory = buildPlayerDirectory(history, identityRegistry, cj7Stats);
assert.equal(liveDirectory.players.length, 81, 'Perfis sem participação comprovada continuam pesquisáveis sem edição fictícia');
const pauletovski = resolveDirectoryPlayer(liveDirectory, '5554f418-e424-4727-a208-cb9b3bfbd0de');
assert.deepEqual(pauletovski.appearances.map(item => item.editionId), ['cj7', 'cj6'],
  'O registro zerado da CJ5 não transforma Pauletovski em participante');
assert.equal(pauletovski.appearances[0].stats.matchesPlayed, 2);
assert.equal(pauletovski.appearances[0].stats.mapsPlayed, 4);
assert.equal(pauletovski.appearances[0].statsUpdatedAt, cj7Stats.updatedAt);
let unsupportedAppearances = 0;
for (const edition of Object.values(history.editions)) {
  for (const record of edition.players || []) {
    if (record.matchesPlayed > 0) continue;
    const profile = resolveDirectoryPlayer(liveDirectory, record.playerId);
    if (!profile) continue;
    const rostered = identityRegistry.rosters.some(roster => roster.editionId === edition.id && roster.memberIds.includes(profile.id));
    if (!rostered) {
      unsupportedAppearances++;
      assert(!profile.appearances.some(item => item.editionId === edition.id),
        `${record.nickname} não participou da ${edition.id}: zero partidas e nenhum vínculo de elenco`);
    }
  }
}
assert.equal(unsupportedAppearances, 36, 'Auditoria de todos os registros vazios das CJ5/CJ6');
const expandedStats = structuredClone(cj7Stats);
expandedStats.matches.push({ ...structuredClone(cj7Stats.matches.find(match => match.matchId === '1-8f78f554-9ccb-4355-8047-de13dfea8364')), matchId: 'fixture-futuro-validado' });
expandedStats.updatedAt = '2026-10-27T00:00:00.000Z';
const refreshed = resolveDirectoryPlayer(buildPlayerDirectory(history, identityRegistry, expandedStats), pauletovski.id);
assert.equal(refreshed.appearances[0].stats.matchesPlayed, 3, 'Nova partida publicada atualiza os totais do perfil');
assert.equal(refreshed.appearances[0].statsUpdatedAt, expandedStats.updatedAt);
assert.equal(refreshed.appearances.find(item => item.editionId === 'cj6').stats.matchesPlayed, 6,
  'Atualizar a CJ7 não altera as estatísticas históricas da CJ6');
assert(directory.players.every(player => persistedIdentityIds.has(player.id)),
  'Cada ID publicado vem do manifesto persistente e não é recalculado a partir do nick atual');
assert.equal(directory.summary.confirmedSteamProfiles, 30);
assert.equal(directory.summary.pendingSteamProfiles, 51);
assert.deepEqual(directory.summary.ambiguousStats, []);
assert.equal(directory.players.filter(player => player.steamId64).length, 30);
assert.equal(identityRegistry.nameVariantMergeEvidence.length, 16);
for (const merge of identityRegistry.nameVariantMergeEvidence) {
  const canonical = resolveDirectoryPlayer(directory, merge.canonicalId);
  assert(canonical, `Perfil canônico de ${merge.canonicalName} permanece publicado`);
  for (const oldName of merge.mergedNames) {
    assert.equal(resolveDirectoryPlayer(directory, oldName)?.id, canonical.id,
      `${oldName} resolve para o mesmo perfil de ${merge.canonicalName}`);
    const oldId = canonical.identityProvenance.nameVariantMerges.find(item => item.historicalName === oldName)?.legacyId;
    assert.equal(resolveDirectoryPlayer(directory, oldId)?.id, canonical.id,
      `O link antigo de ${oldName} continua válido`);
    assert.equal(hallOfFamePlayerName(oldName), merge.canonicalName,
      `O Hall usa o mesmo perfil histórico de ${merge.canonicalName}`);
  }
  assert.equal(new Set(canonical.appearances.map(item => item.editionId)).size, canonical.appearances.length,
    `${merge.canonicalName} aparece apenas uma vez em cada edição`);
}
assert.deepEqual(resolveDirectoryPlayer(liveDirectory, 'Leo')?.appearances.map(item => item.editionId),
  ['cj7', 'cj6', 'cj5', 'cj4', 'cj3', 'cj2', 'cj1'],
  'Leo, Léo e Leo1800 compartilham as sete edições do mesmo perfil');
assert(!identityRegistry.summary.pendingProfileNames.includes('b1t'));
assert(identityRegistry.summary.pendingProfileNames.includes('B1t'));
for (const player of directory.players.filter(item => item.steamId64)) {
  assert.equal(typeof player.steamId64, 'string', 'SteamID64 permanece string');
  assert.match(player.steamId64, /^7656119\d{10}$/);
  assert.equal(player.id, player.steamId64, 'SteamID64 confirmada é a chave estável do perfil');
}

assert.equal(hallOfFamePlayerName('jungee-'), 'Junge');
assert.deepEqual(new Set(getHallOfFamePlayerAliases('Junge')), new Set(['jungee-', 'junge']));

const confirmedAliasGroups = [
  { canonical: 'Dhigo', names: ['Dhigo', 'dhigo92'], aliases: ['dhigo92'] },
  { canonical: 'B1t', names: ['B1t', 'Bit', 'b1t'], aliases: ['Bit', 'b1t'] },
  { canonical: 'Messias', names: ['Messias', 'MESS1ASf'], aliases: ['MESS1ASf', 'OC_MESS1ASF'] },
  { canonical: 'JapaMarley', names: ['JapaMarley', 'Japa'], aliases: ['Japa'] },
  { canonical: 'Matheusgsr1', names: ['MT', 'Matheusgsr1'], aliases: ['MT'] },
  { canonical: 'Léo', names: ['Léo', 'Leo1800'], aliases: ['Leo1800', 'Leo'] },
  { canonical: 'Junge', names: ['Junge', 'jungee-', 'junge'], aliases: ['jungee-', 'junge'] },
  { canonical: 'rhandreco', names: ['rhandreco', 'Rhandreco'], aliases: ['Rhandreco'] },
  { canonical: 'iAgoLas', names: ['iAgoLas', 'iagok'], aliases: ['iagok'] },
];
for (const group of confirmedAliasGroups) {
  const profiles = group.names.map(name => resolveDirectoryPlayer(directory, name));
  assert(profiles.every(Boolean), `Todos os links antigos resolvem: ${group.names.join(' + ')}`);
  assert(profiles.every(profile => profile.id === profiles[0].id),
    `Diretório une apenas a identidade confirmada: ${group.names.join(' + ')}`);
  assert(group.names.every(name => hallOfFamePlayerName(name) === group.canonical),
    `Hall usa o mesmo nome canônico: ${group.names.join(' + ')}`);
  assert.deepEqual(new Set(getHallOfFamePlayerAliases(group.canonical)), new Set(group.aliases));
  const hallRows = hallOfFame.medalTable.filter(row => row.nickname === group.canonical);
  assert.equal(hallRows.length, 1, `Hall não duplica a linha de ${group.canonical}`);
  const profile = profiles[0];
  assert.equal(profile.titles.length, hallRows[0].gold, `Títulos de ${group.canonical} não duplicam`);
  assert.equal(profile.runnerUpFinishes.length, hallRows[0].silver, `Vices de ${group.canonical} não duplicam`);
  const awardKeys = profile.appearances.flatMap(appearance =>
    appearance.awards.map(award => `${appearance.editionId}/${award.type}`));
  assert.equal(new Set(awardKeys).size, awardKeys.length,
    `Cada premiação de ${group.canonical} aparece no máximo uma vez por edição`);
}
assert.equal(hallOfFamePlayerName('mwtheus'), 'mwtheus',
  'O Hall não amplia a aliasação MT/Matheusgsr1; mwtheus só compartilha ID FACEIT no diretório');
assert.deepEqual(new Set(getHallOfFamePlayerAliases('Matheusgsr1')), new Set(['MT']),
  'O grupo de alias confirmado de MT contém somente MT e Matheusgsr1');
assert.equal(resolveDirectoryPlayer(directory, 'Léo')?.id,
  resolveDirectoryPlayer(directory, 'Leo1800')?.id,
  'O link antigo com acento resolve mesmo com outro perfil chamado Leo');

const junge = directory.players.find(player => player.steamId64 === '76561198002148532');
assert(junge, 'O perfil Junge tem SteamID64 confirmada');
assert.equal(junge.nickname, 'Junge');
assert(junge.appearances.some(appearance => appearance.editionId === 'cj1' && appearance.historicalNames.includes('junge')),
  'A grafia histórica de CJ1 continua visível no perfil');
assert.equal(junge.titles.length, 4, 'Os quatro títulos conhecidos de Junge permanecem deduplicados por edição');
assert.equal(junge.runnerUpFinishes.length, 0);
assert.equal(Object.hasOwn(junge, 'participations'), false, 'O perfil não traz total incompleto de participações');
assert.equal(searchPlayerDirectory(directory.players, 'jungee-').find(player => player.id === junge.id)?.id, junge.id);
assert.equal(resolveDirectoryPlayer(directory, 'junge')?.id, junge.id, 'Deep links antigos por alias continuam funcionando');

const renamedRosterProfile = directory.players.find(player => player.steamId64 === '76561198067013481');
assert.equal(renamedRosterProfile.nickname, 'JubalecsTTV');
assert(renamedRosterProfile.historicalNames.includes('Jubale'), 'O nick antigo da estatística FACEIT é preservado');
assert.equal(resolveDirectoryPlayer(directory, 'Jubale')?.id, renamedRosterProfile.id,
  'O link antigo por nick resolve para a identidade estável confirmada');

const faceitRenamedProfile = directory.players.find(player => player.steamId64 === '76561198119199965');
assert.equal(faceitRenamedProfile.nickname, 'L1TTLE-xddd');
assert(faceitRenamedProfile.historicalNames.includes('rogeriN-xddd'), 'A troca de nick não separa o histórico ligado ao mesmo FACEIT ID');
assert(resolveDirectoryPlayer(directory, faceitRenamedProfile.faceitIds[0])?.id === faceitRenamedProfile.id,
  'Deep links antigos por UUID FACEIT apontam para a identidade estável');

const renamedAcrossEditions = directory.players.find(player => player.steamId64 === '76561198992351468');
assert.equal(renamedAcrossEditions.appearances.find(appearance => appearance.editionId === 'cj5')?.stats?.rating, 1.79);
assert.equal(renamedAcrossEditions.appearances.find(appearance => appearance.editionId === 'cj6')?.stats?.rating, 1.47);
assert.notEqual(
  renamedAcrossEditions.appearances.find(appearance => appearance.editionId === 'cj5')?.stats?.rating,
  renamedAcrossEditions.appearances.find(appearance => appearance.editionId === 'cj6')?.stats?.rating,
  'Métricas ficam separadas por edição'
);
assert.equal(resolveDirectoryPlayer(directory, 'Tohru')?.appearances.find(appearance => appearance.editionId === 'cj1')?.stats, null,
  'Edições sem estatísticas individuais não recebem valores de fallback');

const bitzeraFaceitId = 'd3564a9b-cb99-4bb2-a89b-a25b98703cea';
const bitzera = resolveDirectoryPlayer(directory, bitzeraFaceitId);
assert(bitzera && bitzera.id.startsWith('cj-player:'), 'Perfil sem Steam usa ID interna estável');
assert(bitzera.historicalNames.includes('BITENCOURT95') && bitzera.historicalNames.includes('bitzera_'),
  'Nomes alterados foram unidos somente pelo FACEIT ID comum');
assert.equal(bitzera.steamId64, null);

const lowercaseB1t = directory.players.find(player => player.nickname === 'b1t');
const hallOfFameB1t = directory.players.find(player => player.nickname === 'B1t');
assert.equal(lowercaseB1t, undefined, 'A variação apenas de caixa b1t deixa de criar um perfil separado');
assert(hallOfFameB1t);
assert.equal(resolveDirectoryPlayer(directory, 'b1t')?.id, hallOfFameB1t.id,
  'Links antigos case-insensitive para b1t resolvem para B1t');
assert.equal(resolveDirectoryPlayer(directory, 'Bit')?.id, hallOfFameB1t.id);
assert.equal(resolveDirectoryPlayer(directory, 'cj-player:ff6bb9ca-d804-4778-ba75-ef06930265f2')?.id, hallOfFameB1t.id,
  'ID interna publicado antes da consolidação continua aceito como deep link legado');
assert(Array.isArray(resolveDirectoryPlayer(directory, 'cj-player:ff6bb9ca-d804-4778-ba75-ef06930265f2')?.appearances),
  'O deep link antigo resolve para o perfil final com histórico montado, não para um objeto de montagem');
assert.equal(searchPlayerDirectory(directory.players, 'b1t').filter(player => player.id === hallOfFameB1t.id).length, 1);
const messiasProfile = resolveDirectoryPlayer(directory, 'MESS1ASf');
const ocMessiasProfile = resolveDirectoryPlayer(directory, 'OC_MESS1ASF');
assert(messiasProfile && ocMessiasProfile && messiasProfile.id === ocMessiasProfile.id,
  'OC_MESS1ASF compartilha o histórico do apelido Messias em edições diferentes');

const renamedHistory = structuredClone(history);
const targetIdentity = identityRegistry.identities.find(identity => identity.steamId64 === renamedAcrossEditions.steamId64);
const renamedFaceitId = targetIdentity.faceitIds[0];
for (const edition of Object.values(renamedHistory.editions)) {
  for (const record of edition.players || []) {
    if (record.playerId === renamedFaceitId) record.nickname = 'NickNovoEstavel';
  }
}
for (const roster of identityRegistry.rosters) {
  if (!roster.memberIds.includes(targetIdentity.id)) continue;
  const edition = renamedHistory.editions[roster.editionId];
  const team = edition?.teams?.find(item => String(item.id || item.name) === roster.teamId);
  if (!team) continue;
  roster.memberIds.forEach((identityId, index) => {
    if (identityId === targetIdentity.id && index < team.players.length) team.players[index] = 'NickNovoEstavel';
  });
}
const renamedDirectory = buildPlayerDirectory(renamedHistory, identityRegistry);
const renamedPlayer = renamedDirectory.players.find(player => player.id === renamedAcrossEditions.id);
assert(renamedPlayer, 'Alterar o nick não cria um novo perfil');
assert.equal(renamedPlayer.nickname, 'NickNovoEstavel');
assert(renamedPlayer.historicalNames.includes('rhandreco'), 'O nick anterior segue registrado como histórico');
assert.deepEqual(renamedPlayer.appearances.map(item => item.editionId), renamedAcrossEditions.appearances.map(item => item.editionId));
assert.deepEqual(renamedPlayer.appearances.map(item => item.stats), renamedAcrossEditions.appearances.map(item => item.stats));
assert.equal(renamedPlayer.titles.length, renamedAcrossEditions.titles.length);
assert.equal(renamedPlayer.runnerUpFinishes.length, renamedAcrossEditions.runnerUpFinishes.length);
assert.equal(resolveDirectoryPlayer(renamedDirectory, renamedAcrossEditions.id)?.id, renamedAcrossEditions.id,
  'O deep link por SteamID64 permanece estável após troca de nick');

const pendingIdentity = identityRegistry.identities.find(identity => !identity.steamId64 && identity.faceitIds.length);
const pendingProfile = directory.players.find(player => player.id === pendingIdentity.id);
const pendingHistory = structuredClone(history);
const pendingFaceitId = pendingIdentity.faceitIds[0];
for (const edition of Object.values(pendingHistory.editions)) {
  for (const record of edition.players || []) {
    if (record.playerId === pendingFaceitId) record.nickname = 'NickInternoNovo';
  }
}
for (const roster of identityRegistry.rosters) {
  if (!roster.memberIds.includes(pendingIdentity.id)) continue;
  const team = pendingHistory.editions[roster.editionId]?.teams?.find(item => String(item.id || item.name) === roster.teamId);
  roster.memberIds.forEach((identityId, index) => {
    if (identityId === pendingIdentity.id && team && index < team.players.length) team.players[index] = 'NickInternoNovo';
  });
}
const pendingRenamed = buildPlayerDirectory(pendingHistory, identityRegistry).players.find(player => player.id === pendingIdentity.id);
assert(pendingRenamed, 'O ID interno não muda quando um perfil ainda sem SteamID troca de nick');
assert.equal(pendingRenamed.steamId64, null);
assert.equal(pendingRenamed.nickname, 'NickInternoNovo');
assert(pendingRenamed.historicalNames.includes(pendingProfile.nickname));

const duplicateSteamRegistry = structuredClone(identityRegistry);
const linkedIdentities = duplicateSteamRegistry.identities.filter(identity => identity.steamId64);
linkedIdentities[1].steamId64 = linkedIdentities[0].steamId64;
assert.throws(() => buildPlayerDirectory(history, duplicateSteamRegistry), /SteamID64 duplicada/);

const numericSteamRegistry = structuredClone(identityRegistry);
const numericLinked = numericSteamRegistry.identities.find(identity => identity.steamId64);
numericLinked.steamId64 = Number(numericLinked.steamId64);
assert.throws(() => buildPlayerDirectory(history, numericSteamRegistry), /string de 17 dígitos/,
  'SteamID64 numérica é rejeitada para evitar perda de precisão');

const malformedSteamRegistry = structuredClone(identityRegistry);
const malformedLinked = malformedSteamRegistry.identities.find(identity => identity.steamId64);
malformedLinked.steamId64 = '7656119800000000';
assert.throws(() => buildPlayerDirectory(history, malformedSteamRegistry), /SteamID64 inválida/);

const duplicateFaceitRegistry = structuredClone(identityRegistry);
const firstFaceitProfile = duplicateFaceitRegistry.identities.find(identity => identity.faceitIds.length);
const secondFaceitProfile = duplicateFaceitRegistry.identities.find(identity => identity.id !== firstFaceitProfile.id && !identity.faceitIds.length);
secondFaceitProfile.faceitIds = [firstFaceitProfile.faceitIds[0]];
assert.throws(() => buildPlayerDirectory(history, duplicateFaceitRegistry), /FACEIT ID vinculado a mais de um perfil/);

const legacyDirectory = buildPlayerDirectory(history, identityRegistry);
const legacyParticipant = scout.participants.find(participant => legacyDirectory.legacyIds.has(participant.id));
assert(legacyParticipant, 'IDs FACEIT de links antigos são reconhecidos diretamente');
addLegacyParticipantIds(legacyDirectory, [{ id: legacyParticipant.id, name: 'Nick que não deve ser usado para associação' }]);
assert.equal(resolveDirectoryPlayer(legacyDirectory, legacyParticipant.id)?.id, legacyParticipant.steam64,
  'Deep links UUID são resolvidos pelo ID, sem usar o nome recebido');

const profilePayload = JSON.stringify(directory.players);
assert(!/(?:email|access_token|refresh_token|password|supabase|cj7_supabase_auth_session|steamProfile)/i.test(profilePayload),
  'Perfis exibem apenas dados públicos, sem sessão ou dados de autenticação');
assert.equal(directory.players.some(player => Object.hasOwn(player, 'participations')), false);

const fixtureId = 'cj-player:00000000-0000-4000-8000-000000000001';
const duplicateAwardRegistry = {
  identities: [{ id: fixtureId, steamId64: null, faceitIds: [], displayName: 'Junge', historicalNames: [], confirmedAliases: [] }],
  rosters: [],
  awardBindings: [{ editionId: 'cj6', type: 'title', teamName: 'Equipe A', memberIds: [fixtureId, fixtureId] }],
};
const duplicateAwardDirectory = buildPlayerDirectory({ editions: {
  cj6: { id: 'cj6', name: 'Copa Junge 6', order: 6, status: 'finished', teams: [], players: [], metadata: {} },
} }, duplicateAwardRegistry);
assert.equal(duplicateAwardDirectory.players[0].titles.length, 1, 'IDs duplicados no elenco não duplicam o mesmo título');

const upcomingRegistry = {
  identities: [{ id: fixtureId, steamId64: null, faceitIds: [], displayName: 'Junge', historicalNames: [], confirmedAliases: [] }],
  rosters: [{ editionId: 'cj7', teamId: 'future', memberIds: [fixtureId], captainId: null }],
  awardBindings: [],
};
const upcomingDirectory = buildPlayerDirectory({ editions: {
  cj7: {
    id: 'cj7', name: 'Copa Junge 7', order: 7, status: 'upcoming',
    teams: [{ id: 'future', name: 'Equipe futura', players: ['Junge'] }], players: [],
    metadata: { champion: { teamName: 'Equipe futura', lineup: ['Junge'] } },
  },
} }, upcomingRegistry);
assert.equal(upcomingDirectory.players[0].titles.length, 0, 'Edição não encerrada não ganha título oficial');

console.log(`✓ ${directory.players.length} perfis: 30 SteamID64 confirmadas, ${directory.summary.pendingSteamProfiles} IDs internas, aliases preservados e identidade estável ao trocar nick`);
