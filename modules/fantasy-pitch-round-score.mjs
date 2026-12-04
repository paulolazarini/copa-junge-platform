import {buildPlayerRows} from './fantasy-public-model.mjs';
import {loadFantasyPublicStats,loadFantasyAthleteProjection} from '../services/fantasy-public.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=value=>value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
export function buildPitchRoundScores(stats,projection,roundNumber) {
  const official=stats?.rounds?.some(r=>r.number===roundNumber&&r.status==='FINALIZADA');
  if(!official&&projection?.season==='CJ7'&&projection.round_number===roundNumber&&projection.partial){
    const rows=projection.rows;
    if(projection.schema_version!==1||!Array.isArray(rows)||new Set(rows.map(r=>r.player_key)).size!==rows.length
      ||!Number.isFinite(Date.parse(projection.partial.collected_at))||Date.parse(projection.partial.collected_at)>Date.parse(stats.server_now)
      ||rows.some(r=>!['partial','confirmed-absent','awaiting-game','awaiting-rating','unavailable'].includes(r.status)
        ||(r.round_rating!==null&&(typeof r.round_rating!=='number'||!Number.isFinite(r.round_rating)||r.round_rating<0))
        ||(r.status==='confirmed-absent'&&r.round_rating!==0)||(['awaiting-game','awaiting-rating','unavailable'].includes(r.status)&&r.round_rating!==null)))throw new Error('Fonte parcial inconsistente.');
  }
  // Same versioned round model as Jogadores. No formula, captain multiplication or historical total here.
  const rows=buildPlayerRows(stats,null,roundNumber,projection);
  return {round:roundNumber,rows};
}
export async function loadPitchRoundScores(roundNumber,loadStats=loadFantasyPublicStats,loadProjection=loadFantasyAthleteProjection) {
  const [stats,projection]=await Promise.all([loadStats(),loadProjection().catch(()=>null)]);
  const now=Date.parse(stats?.server_now);
  if(!Number.isFinite(now)||Math.abs(Date.now()-now)>30000)throw new Error('Fonte de pontuação expirada.');
  return buildPitchRoundScores(stats,projection,roundNumber);
}
export function pitchPlayerScore(scores,player,roundNumber) {
  if(scores?.round!==roundNumber)return null;
  // Private roster uses its public athlete key; public lineup uses the exact catalog name+team.
  const rows=scores.rows.filter(r=>player.player_key?r.playerKey===player.player_key:r.nickname===player.nickname&&r.team===player.real_team);
  return rows.length===1?rows[0]:null;
}
export function renderPitchRoundScore(scores,player,roundNumber) {
  const row=pitchPlayerScore(scores,player,roundNumber),value=row?.rating;
  const state=row?.state;
  const known=['partial','confirmed-absent','official'].includes(state)&&typeof value==='number'&&Number.isFinite(value)&&value>=0;
  const label=state==='official'?'Homologada':state==='official-missing'?'Homologada':state==='confirmed-absent'?'Ausência confirmada':'Parcial';
  const display=known?`${number(value)} pts`:state==='awaiting-game'?'A jogar':state==='awaiting-rating'||state==='official'||state==='official-missing'?'Sem nota':'A apurar';
  const context=`${label} · R${roundNumber}`;
  return `<span class="fantasy-pitch-round-score" role="group" aria-label="${esc(`${display} · ${context} · nota individual${player.is_captain?' · capitão 2× aplicado somente ao total da escalação':''}`)}"><strong>${esc(display)}</strong><small>${esc(`${state==='confirmed-absent'?'Ausência':label} · R${roundNumber}`)}</small></span>`;
}
