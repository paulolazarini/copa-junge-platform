import {loadFantasyAthleteProjection} from '../services/fantasy-public.js';
import {playerRatings, roundDecimal} from './fantasy-engine.mjs';

const EDITION = 'COPA_JUNGE_7';
const COMPLETE = 'eb5bf629-d7f0-44ff-8570-5b9d3fea3f53';
const ABSENT = 'cafe1285-addc-4833-b0aa-d5a93bb9d8ce';
const MATCHES = {
  'R1-1': {id:'1-53532e21-cdad-42ab-9d65-acabe3c08549', teams:['SEMXOCAH','GNUS GLADIATORS'], maps:['de_anubis','de_nuke']},
  'R1-3': {id:'1-7629a8de-427a-45fa-a883-d12cfcd9fd65', teams:['LUMINOIA','REFLUXO'], maps:['de_cache','de_anubis']},
  'R1-2': {id:'1-60e17d36-0e3a-40d2-af02-0cfee29302d5', teams:['NATUS VINTCHERE','PINA'], maps:['de_ancient','de_anubis']},
};
const pTeam = player => player.draft_team.toLowerCase();
const fail = () => { throw new Error('Snapshot da prévia inválido.'); };
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const sourceUrl = id => `https://www.faceit.com/pt/cs2/room/${id}/scoreboard`;

// This adapter reads public, reviewed observations only. It never receives a user lineup.
export function buildRoundPreview(snapshot, catalog, registry) {
  if (snapshot?.schemaVersion !== 1 || snapshot.edition !== EDITION || snapshot.round !== 1
    || snapshot.mode !== 'manual-reviewed' || !instant(snapshot.collectedAt) || !instant(snapshot.updatedAt)
    || Date.parse(snapshot.updatedAt) < Date.parse(snapshot.collectedAt)
    || !Array.isArray(snapshot.matches) || !Array.isArray(snapshot.exceptions)) fail();
  const players = new Map(catalog.map(p => [p.player_key,p]));
  if (players.size !== 30) fail();
  const identities = new Map(registry.identities.flatMap(i => i.faceitIds.map(id => [id,i])));
  const memberships = registry.rosters.filter(r => r.editionId === 'cj7');
  const units = new Map(), games = new Map(), series = new Map();
  for (const game of snapshot.matches) {
    const expected = MATCHES[game.matchKey];
    if (!expected || game.matchId !== expected.id || game.source !== sourceUrl(expected.id)
      || game.finished !== true
      || !Array.isArray(game.maps) || game.maps.length !== 2) fail();
    const previous = games.get(game.matchId);
    if (previous && JSON.stringify(previous) !== JSON.stringify(game)) fail();
    games.set(game.matchId,game);
    const mapIndexes = new Set();
    let firstParticipants;
    for (const map of game.maps) {
      if (!Number.isInteger(map.index) || ![1,2].includes(map.index) || mapIndexes.has(map.index) || expected.maps[map.index-1] !== map.map
        || !Array.isArray(map.players) || !Array.isArray(map.excludedPlayerIds)) fail();
      mapIndexes.add(map.index);
      const excluded = game.matchKey === 'R1-1' ? [COMPLETE] : [];
      if (JSON.stringify(map.excludedPlayerIds) !== JSON.stringify(excluded)
        || map.players.length + excluded.length !== 10) fail();
      const participants = new Set();
      for (const row of map.players) {
        const player = players.get(row.playerKey), identity = identities.get(row.playerId);
        if (!player || !identity || row.playerId === COMPLETE || row.playerId === ABSENT
          || participants.has(row.playerId) || !expected.teams.includes(player.real_team)
          || !memberships.some(r => r.teamId === pTeam(player) && r.memberIds.includes(identity.id))
          || ![identity.displayName,...identity.historicalNames,...identity.confirmedAliases]
            .some(name => name.toLowerCase() === player.nickname.toLowerCase())
          || !(row.rating === null || (Number.isFinite(row.rating) && row.rating >= 0 && row.rating <= 3))) fail();
        participants.add(row.playerId);
        const unit = {match:game.matchId,map:map.map,player:row.playerKey,granularity:'mapa',rating:row.rating,
          index:map.index,playerId:row.playerId,source:game.source};
        const key = JSON.stringify([game.matchId,map.index,row.playerId]);
        if (units.has(key) && JSON.stringify(units.get(key)) !== JSON.stringify(unit)) fail();
        units.set(key,unit); // Repeated identical observations are idempotent, never additive.
      }
      const signature = [...participants].sort().join();
      if (firstParticipants && signature !== firstParticipants) fail();
      firstParticipants = signature;
    }
    if (mapIndexes.size !== 2) fail();
    if (game.series !== undefined) {
      if (snapshot.ratingRule !== 'faceit-series-v1' || !Array.isArray(game.series)) fail();
      const seen = new Set();
      for (const row of game.series) {
        if (seen.has(row.playerKey) || ![...units.values()].some(u => u.match===game.matchId && u.player===row.playerKey && u.playerId===row.playerId)
          || !(row.rating===null || (Number.isFinite(row.rating) && row.rating>=0 && row.rating<=3))) fail();
        seen.add(row.playerKey);
        const record={match:game.matchId,player:row.playerKey,granularity:'serie',rating:row.rating};
        if (series.has(row.playerKey) && JSON.stringify(series.get(row.playerKey))!==JSON.stringify(record)) fail();
        series.set(row.playerKey,record);
      }
    }
  }
  if (snapshot.exceptions.length !== 1) fail();
  const absent = snapshot.exceptions[0];
  if (absent.playerKey !== 'jungee-' || absent.playerId !== ABSENT || absent.status !== 'confirmed-absent'
    || absent.scope !== 'COPA_JUNGE_7:R1' || typeof absent.reason !== 'string' || !absent.reason) fail();
  const known = [...series.values()].filter(r => r.rating !== null);
  const ratings = playerRatings(known);
  const rows = [...players.values()].map(p => {
    const maps = [...units.values()].filter(r => r.player === p.player_key).sort((a,b) => a.index-b.index);
    const missingRating = !series.has(p.player_key) || series.get(p.player_key).rating === null;
    const isAbsent = p.player_key === absent.playerKey;
    return {playerKey:p.player_key,nickname:p.nickname,team:p.real_team,
      rating:isAbsent ? 0 : maps.length && !missingRating ? roundDecimal(ratings[p.player_key],4) : null,
      status:isAbsent ? 'confirmed-absent' : !maps.length ? 'awaiting-game' : missingRating ? 'awaiting-rating' : 'available',
      reason:isAbsent ? absent.reason : '',maps:maps.map(m => ({map:m.map,index:m.index,rating:m.rating,source:m.source}))};
  });
  return {edition:EDITION,round:1,collectedAt:snapshot.collectedAt,updatedAt:snapshot.updatedAt,matchCount:games.size,
    mapCount:[...games.values()].reduce((sum,g) => sum+g.maps.length,0),
    ratedPlayers:rows.filter(r => r.status === 'available').length,rows};
}

const esc = value => String(value).replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = value => value === null ? '—' : roundDecimal(value,2).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const labels = {'confirmed-absent':'Ausência confirmada · zero','awaiting-rating':'Aguardando rating','available':'Parcial disponível','awaiting-game':'Aguardando jogo'};
const mapNames = {de_anubis:'Anubis',de_nuke:'Nuke',de_ancient:'Ancient',de_cache:'Cache'};
export function renderRoundPreview(model,athleteProjection=null) {
  const when = value => new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value));
  const monetary=athleteProjection?.season==='CJ7' && athleteProjection.round_number===model.round && athleteProjection.partial && Date.parse(athleteProjection.partial.collected_at)===Date.parse(model.collectedAt) ? new Map(athleteProjection.rows.map(row=>[row.player_key,row])) : new Map();
  const estimate=row=>{const p=monetary.get(row.playerKey);return p && (p.round_rating===row.rating || (p.status==='confirmed-absent' && row.status==='confirmed-absent')) ? `<td class="num">${num(p.base_price)}</td><td class="num">${p.estimated_variation===null?'Aguardando':(p.estimated_variation>0?'+':'')+num(p.estimated_variation)}</td><td class="num">${num(p.projected_price)}</td>` : '<td>—</td><td>Aguardando</td><td>—</td>';};
  const ranked = [...model.rows].sort((a,b) => (b.rating ?? -1)-(a.rating ?? -1) || a.nickname.localeCompare(b.nickname));
  let position = 0;
  const positions = new Map();
  ranked.forEach((row,index) => { if (row.rating !== null) { if (!index || ranked[index-1].rating !== row.rating) position=index+1; positions.set(row.playerKey,position); } });
  return `<div class="fantasy-preview-heading"><div><p class="portal-kicker">Edição CJ7 · Rodada ${model.round}</p><h2 id="fantasy-preview-title">Prévia da rodada</h2></div><span class="fantasy-preview-label">Apuração parcial · sujeita à revisão</span></div>
    <p>${model.matchCount} de 3 MD2 · ${model.mapCount} mapas · ${model.ratedPlayers} ratings disponíveis · 1 ausência confirmada · ${model.rows.filter(r => r.status === 'awaiting-game').length} aguardando jogo</p><p><time datetime="${esc(model.updatedAt)}">Atualização: ${esc(when(model.updatedAt))} (Brasília)</time> · <time datetime="${esc(model.collectedAt)}">Coleta: ${esc(when(model.collectedAt))} (Brasília)</time></p>
    <p>Snapshot revisado manualmente; sem atualização automática nesta versão. As notas oficiais são publicadas após a homologação da rodada.</p>
    <details class="fantasy-preview-players"><summary class="cj-disclosure">Ver ranking parcial e mapas dos 30 jogadores</summary>
    <p>Nota = FACEIT Rating oficial de Todos os mapas ao fim da MD2; mapas são apenas detalhes. Sem agregado oficial, a nota fica pendente. Capitão vale 2× na escalação. Valor projetado e Δ em Pastucas são estimativas do backend, calculadas pelo preço base e pela nota da rodada; o rating histórico não é somado. A referência de manutenção é 0,80 + √(max(preço − 12; 0) / 55). “—” indica jogo ou rating pendente.</p>
    <div class="fantasy-preview-team"><h3>Ranking de atletas · apuração parcial</h3><div class="fantasy-table-wrap" role="region" aria-label="Ranking parcial de atletas da rodada 1" tabindex="0"><table class="fantasy-table"><caption class="sr-only">Notas parciais da rodada 1</caption><thead><tr><th scope="col">Pos.</th><th scope="col">Jogador / time e mapas</th><th scope="col">Situação</th><th scope="col" class="num">Nota</th><th scope="col">Preço base</th><th scope="col">Δ estimado (Pastucas)</th><th scope="col">Valor projetado</th></tr></thead><tbody>${ranked.map(row => `<tr><td>${positions.get(row.playerKey) ?? '—'}</td><td>${row.maps.length ? `<details><summary class="cj-disclosure">${esc(row.nickname)}<span class="sr-only"> · ver ratings por mapa</span></summary><ul>${row.maps.map(m => `<li>${esc(mapNames[m.map] || m.map)}: ${num(m.rating)} · <a href="${esc(m.source)}" target="_blank" rel="noopener noreferrer">Fonte<span class="sr-only"> do mapa ${esc(mapNames[m.map] || m.map)}</span></a></li>`).join('')}</ul></details><small class="fantasy-preview-reason">${esc(row.team)}</small>` : `<strong>${esc(row.nickname)}</strong><small class="fantasy-preview-reason">${esc(row.team)}</small>${row.reason ? `<small class="fantasy-preview-reason">${esc(row.reason)}</small>` : ''}`}</td><td>${labels[row.status]}</td><td class="num"><strong>${num(row.rating)}</strong></td>${estimate(row)}</tr>`).join('')}</tbody></table></div></div></details>`;
}

export async function mountRoundPreview(target, request = globalThis.fetch.bind(globalThis)) {
  try {
    const [snapshot,catalog,registry] = await Promise.all(['/data/fantasy-round-preview-cj7-r1.json','/data/fantasy-cj7-v3.json','/data/player-identities.json'].map(async url => {
      const response = await request(url,{method:'GET',cache:'no-store',credentials:'omit'});
      if (!response.ok) throw new Error('Prévia indisponível');
      return response.json();
    }));
    let projection=null;
    try{projection=await loadFantasyAthleteProjection(request);}catch{}
    target.innerHTML = renderRoundPreview(buildRoundPreview(snapshot,catalog.players,registry),projection);
  } catch {
    target.innerHTML = '<h2 id="fantasy-preview-title">Prévia da rodada</h2><p role="status">Prévia indisponível. Recarregue a página para tentar novamente.</p>';
  } finally { target.setAttribute('aria-busy','false'); }
}
