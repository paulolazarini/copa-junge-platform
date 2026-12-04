import {renderPitchRoundScore} from './fantasy-pitch-round-score.mjs';
import {formatTeamDisplay,getTeamLogo} from './fantasy-view.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fields=['schema_version','season','round_number','server_now','expires_at','username','status','players'];
export function validatePublicLineup(data,{roundNumber,username,now=Date.now()}={}) {
  if(!data||Object.keys(data).some(k=>!fields.includes(k))||data.schema_version!==1||data.season!=='CJ7'
    ||data.round_number!==roundNumber||data.username!==username||!['available','unavailable'].includes(data.status))throw new Error('Escalação incompatível.');
  const at=Date.parse(data.server_now),expires=Date.parse(data.expires_at);
  if(!Number.isFinite(at)||!Number.isFinite(expires)||at>now+5000||now-at>30000||expires<=now||expires-at>30000||expires<=at)throw new Error('Escalação expirada.');
  if(data.status==='unavailable') {if(data.players!==null)throw new Error('Escalação protegida.');return data;}
  if(!Array.isArray(data.players)||data.players.length!==5||new Set(data.players.map(p=>p.nickname)).size!==5
    ||data.players.filter(p=>p.is_captain===true).length!==1||data.players.some(p=>Object.keys(p).some(k=>!['nickname','real_team','is_captain'].includes(k))
      ||typeof p.nickname!=='string'||!p.nickname||typeof p.real_team!=='string'||!p.real_team||typeof p.is_captain!=='boolean'))throw new Error('Escalação incompleta.');
  return data;
}
export function renderPublicPitch(data,scores=null) {
  if(data?.status!=='available')return '<p class="fantasy-player-note" role="status">Escalação indisponível. A publicação exige mercado fechado, início confirmado e escalação válida da rodada.</p>';
  // Reuse the existing pitch formation and athlete photo registry; this view has no trade actions.
  const node=player=>{
    const photo=globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(player);
    const src=photo?.src?.startsWith('/assets/')&&!photo.src.startsWith('//')?photo.src:'/assets/icons/user.svg',logo=getTeamLogo(player.real_team);
    return `<div class="fantasy-pitch-node ${player.is_captain?'is-captain':''}"><div class="fantasy-pitch-avatar-wrap"><img class="fantasy-pitch-avatar" src="${esc(src)}" alt="" width="68" height="68" loading="lazy" decoding="async"></div><div class="fantasy-pitch-info"><strong class="fantasy-pitch-name">${esc(player.nickname)}</strong><span class="fantasy-pitch-team">${logo?`<img src="${esc(logo)}" alt="" width="14" height="14">`:''}${esc(formatTeamDisplay(player.real_team))}</span>${renderPitchRoundScore(scores,player,data.round_number)}${player.is_captain?'<span class="fantasy-ranking-pitch-captain">Capitão · 2×</span>':''}</div></div>`;
  };
  return `<div class="fantasy-soccer-pitch fantasy-ranking-pitch-field" role="group" aria-label="Cinco atletas da escalação congelada"><div class="fantasy-pitch-line-mid" aria-hidden="true"></div><div class="fantasy-pitch-circle-center" aria-hidden="true"></div><div class="fantasy-pitch-box-top" aria-hidden="true"></div><div class="fantasy-pitch-box-bottom" aria-hidden="true"></div><div class="fantasy-pitch-row fantasy-pitch-row-attack">${data.players.slice(3,5).map(node).join('')}</div><div class="fantasy-pitch-row fantasy-pitch-row-mid">${data.players.slice(1,3).map(node).join('')}</div><div class="fantasy-pitch-row fantasy-pitch-row-def">${node(data.players[0])}</div></div><p class="fantasy-player-note">Rodada ${data.round_number} · escalação congelada. Posição no campo é apenas visual. Capitão vale 2×.</p>`;
}
