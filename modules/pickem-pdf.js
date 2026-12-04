import {
  CJ7_GROUP_MATCHES, CJ7_ROUND_LABELS, CJ7_TEAMS,
  groupResultName, officialSemifinals, projectStandings, projectStandingsUpToRound,
  projectedFinal, teamCaptain, teamLogo, teamName
} from './pickem-core.mjs';

const PAGE_W = 1240;
const PAGE_H = 1754; // A4 ratio (~150 DPI)
const PT_W = 595.28;
const PT_H = 841.89;

const pdfAssetCache = new Map();

function resolveAssetUrl(src) {
  if (!src) return '';
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) return src;
  if (typeof window !== 'undefined' && window.location?.origin) {
    try { return new URL(src, window.location.origin).href; } catch (_) {}
  }
  return src;
}

function preloadImage(src) {
  const url = resolveAssetUrl(src);
  if (!url) return Promise.resolve(null);
  if (pdfAssetCache.has(url)) return Promise.resolve(pdfAssetCache.get(url));
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { pdfAssetCache.set(url, img); resolve(img); };
    img.onerror = () => { pdfAssetCache.set(url, null); resolve(null); };
    img.src = url;
  });
}

export async function preloadPdfAssets() {
  const urls = [
    '/assets/CJL-logo-color-s1.png',
    '/assets/brand/cj7/trophy.png',
    '/assets/sponsors/cj7/clans-branco.png',
    '/assets/sponsors/cj7/flabicar-verde.png',
    '/assets/knives/1st.png',
    ...CJ7_TEAMS.map(t => t.logo).filter(Boolean)
  ];
  await Promise.all(urls.map(preloadImage));
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try { await document.fonts.ready; } catch (_) {}
  }
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = typeof radius === 'number' ? radius : Array.isArray(radius) ? (radius[0] || 0) : 8;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawImg(ctx, src, x, y, width, height, radius = 0) {
  const url = resolveAssetUrl(src);
  const img = url ? pdfAssetCache.get(url) : null;
  if (!img || !img.naturalWidth) return false;
  ctx.save();
  if (radius > 0) {
    drawRoundedRect(ctx, x, y, width, height, radius);
    ctx.clip();
  }
  ctx.drawImage(img, x, y, width, height);
  ctx.restore();
  return true;
}

function drawTeamLogo(ctx, teamId, x, y, size, options = {}) {
  const t = CJ7_TEAMS.find(item => item.id === teamId);
  const src = t?.logo ? resolveAssetUrl(t.logo) : null;
  const img = src ? pdfAssetCache.get(src) : null;
  const radius = options.radius ?? Math.max(6, Math.round(size * 0.18));
  const bg = options.bg ?? '#161624';
  const border = options.border ?? 'rgba(255, 255, 255, 0.12)';

  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (img && img.naturalWidth) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, radius);
    ctx.clip();
    const pad = Math.max(3, Math.round(size * 0.08));
    ctx.drawImage(img, x + pad, y + pad, size - (pad * 2), size - (pad * 2));
    ctx.restore();
  } else {
    ctx.fillStyle = '#FF5500';
    ctx.font = `800 ${Math.round(size * 0.36)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = (t?.name || teamId || '??').split(' ').map(w => w[0]).slice(0, 2).join('');
    ctx.fillText(initials, x + size / 2, y + size / 2);
  }
  ctx.restore();
}

function drawPageBase(ctx, pageNum, totalPages, stageBadge, title, subtitle, userHandle) {
  // Deep Background
  ctx.fillStyle = '#0A0A0F';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Outer container border
  ctx.save();
  drawRoundedRect(ctx, 32, 28, PAGE_W - 64, PAGE_H - 56, 16);
  ctx.fillStyle = '#111119';
  ctx.fill();
  ctx.strokeStyle = '#222232';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Top Accent Gradient Bar
  ctx.save();
  drawRoundedRect(ctx, 32, 28, PAGE_W - 64, 8, [16, 16, 0, 0]);
  const grad = ctx.createLinearGradient(32, 28, PAGE_W - 32, 28);
  grad.addColorStop(0, '#FF5500');
  grad.addColorStop(0.6, '#FF8800');
  grad.addColorStop(1, '#0EA5E9');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Logo CJL
  const cjlDrawn = drawImg(ctx, '/assets/CJL-logo-color-s1.png', 56, 54, 76, 76);
  if (!cjlDrawn) {
    ctx.save();
    drawRoundedRect(ctx, 56, 54, 76, 76, 12);
    ctx.fillStyle = '#FF5500';
    ctx.fill();
    ctx.fillStyle = '#0A0A0F';
    ctx.font = '800 32px "Bebas Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CJ7', 94, 92);
    ctx.restore();
  }

  // Header Titles
  ctx.fillStyle = '#FF5500';
  ctx.font = '800 13px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('COPA JUNGE 7 · PICK’EM OFICIAL', 148, 72);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 42px "Bebas Neue", sans-serif';
  ctx.fillText(title, 148, 114);

  ctx.fillStyle = '#0EA5E9';
  ctx.font = '700 18px Inter, sans-serif';
  ctx.fillText(`@${userHandle || 'participante'} · ${subtitle}`, 148, 140);

  // Top-Right Badges
  ctx.save();
  drawRoundedRect(ctx, PAGE_W - 330, 56, 274, 38, 8);
  ctx.fillStyle = 'rgba(255, 85, 0, 0.12)';
  ctx.fill();
  ctx.strokeStyle = '#FF5500';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#FF5500';
  ctx.font = '800 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stageBadge, PAGE_W - 193, 75);
  ctx.restore();

  ctx.fillStyle = '#8E8EA0';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Página ${pageNum} de ${totalPages} · copajunge.games`, PAGE_W - 56, 122);
  ctx.fillText(`Emitido em ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())}`, PAGE_W - 56, 142);
  ctx.textAlign = 'left';

  // Divider below header
  ctx.fillStyle = '#232336';
  ctx.fillRect(56, 160, PAGE_W - 112, 1);

  // Footer Divider & Text
  ctx.fillStyle = '#232336';
  ctx.fillRect(56, PAGE_H - 84, PAGE_W - 112, 1);

  ctx.fillStyle = '#717188';
  ctx.font = '500 13px Inter, sans-serif';
  ctx.fillText('copajunge.games · Liga Competitiva Copa Junge · Dossiê Oficial', 56, PAGE_H - 52);

  ctx.fillStyle = '#FF5500';
  ctx.font = '800 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ PALPITES REGISTRADOS E AUTENTICADOS ★', PAGE_W / 2, PAGE_H - 52);

  ctx.fillStyle = '#0EA5E9';
  ctx.font = '700 13px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`PÁGINA ${pageNum} / ${totalPages}`, PAGE_W - 56, PAGE_H - 52);
  ctx.textAlign = 'left';
}

function formatDate(isoStr) {
  if (!isoStr) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(isoStr));
}

// -------------------------------------------------------------
// PAGE 1: GROUP STAGE EXECUTIVE SUMMARY & PROJECTED STANDINGS
// -------------------------------------------------------------
export function renderGroupSummaryPage(canvas, picks, userHandle, totalPages = 6) {
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');

  drawPageBase(
    ctx,
    1,
    totalPages,
    'FASE DE GRUPOS · 15 MD2',
    'CLASSIFICAÇÃO PROJETADA · DOSSIÊ GERAL',
    'Classificação Projetada e Resumo Tático',
    userHandle
  );

  // 1. KPI Cards: 4 Summary statistics
  let homeWins = 0, awayWins = 0, draws = 0;
  CJ7_GROUP_MATCHES.forEach(m => {
    const res = picks?.group?.[m.id];
    if (res === 'draw') draws++;
    else if (res === m.home) homeWins++;
    else if (res === m.away) awayWins++;
  });

  const kpis = [
    { label: 'CONFRONTOS TOTAIS', val: '15 JOGOS', sub: '5 rodadas · MD2', col: '#FF5500' },
    { label: 'VITÓRIAS MANDANTE', val: `${homeWins} (${Math.round((homeWins / 15) * 100)}%)`, sub: 'Apostas no mandante', col: '#10B981' },
    { label: 'EMPATES (1–1)', val: `${draws} (${Math.round((draws / 15) * 100)}%)`, sub: 'Divisão de 1 pt/time', col: '#0EA5E9' },
    { label: 'VITÓRIAS VISITANTE', val: `${awayWins} (${Math.round((awayWins / 15) * 100)}%)`, sub: 'Apostas no visitante', col: '#F59E0B' },
  ];

  const kpiW = 265, kpiH = 88, kpiY = 184;
  kpis.forEach((kpi, idx) => {
    const kpiX = 56 + (idx * 289);
    ctx.save();
    drawRoundedRect(ctx, kpiX, kpiY, kpiW, kpiH, 10);
    ctx.fillStyle = '#151522';
    ctx.fill();
    ctx.strokeStyle = '#26263A';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = kpi.col;
    ctx.font = '800 11px Inter, sans-serif';
    ctx.fillText(kpi.label, kpiX + 16, kpiY + 26);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 24px "Bebas Neue", sans-serif';
    ctx.fillText(kpi.val, kpiX + 16, kpiY + 56);

    ctx.fillStyle = '#717188';
    ctx.font = '500 11px Inter, sans-serif';
    ctx.fillText(kpi.sub, kpiX + 16, kpiY + 74);
    ctx.restore();
  });

  // 2. Section: Classificação Projetada
  ctx.fillStyle = '#FF5500';
  ctx.font = '700 28px "Bebas Neue", sans-serif';
  ctx.fillText('CLASSIFICAÇÃO PROJETADA FINAL', 56, 314);

  const cpWidth = ctx.measureText('CLASSIFICAÇÃO PROJETADA FINAL').width;
  ctx.save();
  drawRoundedRect(ctx, 56 + cpWidth + 16, 296, 220, 24, 6);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#10B981';
  ctx.font = '800 11px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TOP 4 AVANÇAM AOS PLAYOFFS', 56 + cpWidth + 126, 308);
  ctx.restore();

  ctx.fillStyle = '#717188';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText('Critério do Pick’em: +1 ponto por mapa vencido (2–0 = 2/0; 1–1 = 1/1) · ordem manual nos empates', 56, 338);

  const standings = projectStandings(picks);
  const cardW = PAGE_W - 112;
  const cardH = 110;
  const startY = 356;

  standings.forEach((item, index) => {
    const tiePending = item.tieStatus === 'pending';
    const isQual = index < 4 && !tiePending;
    const y = startY + (index * 126);

    ctx.save();
    drawRoundedRect(ctx, 56, y, cardW, cardH, 12);
    ctx.fillStyle = isQual ? '#161726' : '#13131D';
    ctx.fill();
    ctx.strokeStyle = isQual ? 'rgba(16, 185, 129, 0.35)' : '#232332';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Left indicator bar
    ctx.beginPath();
    drawRoundedRect(ctx, 56, y, 6, cardH, [12, 0, 0, 12]);
    ctx.fillStyle = isQual ? '#10B981' : '#3F3F50';
    ctx.fill();
    ctx.restore();

    // Position rank
    ctx.fillStyle = isQual ? '#10B981' : '#717188';
    ctx.font = '800 36px "Bebas Neue", sans-serif';
    ctx.fillText(tiePending ? '=' : `${index + 1}º`, 80, y + 66);

    // Status Pill below rank
    ctx.save();
    drawRoundedRect(ctx, 80, y + 74, 58, 20, 4);
    ctx.fillStyle = isQual ? 'rgba(16, 185, 129, 0.16)' : 'rgba(113, 113, 136, 0.14)';
    ctx.fill();
    ctx.fillStyle = isQual ? '#10B981' : '#888899';
    ctx.font = '800 10px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tiePending ? 'EMPATE' : isQual ? 'TOP 4' : 'OUT', 109, y + 84);
    ctx.restore();

    // Team Logo
    drawTeamLogo(ctx, item.id, 154, y + 18, 74, { radius: 10 });

    // Team Name
    ctx.fillStyle = isQual ? '#FFFFFF' : '#A0A0B2';
    ctx.font = '700 34px "Bebas Neue", sans-serif';
    ctx.fillText(item.name, 246, y + 54);

    // Captain & Stats
    const captainName = teamCaptain(item.id);
    ctx.fillStyle = '#8E8EA0';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.fillText(`Capitão: ${captainName || 'Oficial'}`, 246, y + 82);

    ctx.fillStyle = '#65657A';
    ctx.font = '500 13px Inter, sans-serif';
    ctx.fillText(`Campanha Prevista: ${item.wins}V - ${item.draws || 0}E - ${item.losses || 0}D`, 540, y + 82);

    // Points Box on Right
    ctx.save();
    drawRoundedRect(ctx, PAGE_W - 210, y + 22, 134, 66, 8);
    ctx.fillStyle = isQual ? 'rgba(255, 85, 0, 0.12)' : '#191926';
    ctx.fill();
    ctx.strokeStyle = isQual ? '#FF5500' : '#2C2C3E';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = isQual ? '#FF5500' : '#8E8EA0';
    ctx.font = '700 36px "Bebas Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${item.points}`, PAGE_W - 143, y + 58);

    ctx.fillStyle = isQual ? '#FF8844' : '#717188';
    ctx.font = '800 11px Inter, sans-serif';
    ctx.fillText('PONTOS', PAGE_W - 143, y + 76);
    ctx.restore();
  });

  // 3. Section: Projected Semifinals Bracket
  const semiY = 1130;
  ctx.fillStyle = '#FF5500';
  ctx.font = '700 28px "Bebas Neue", sans-serif';
  ctx.fillText('CRUZAMENTOS PROJETADOS PARA OS PLAYOFFS (SEMIFINAIS MD3)', 56, semiY);

  ctx.fillStyle = '#717188';
  ctx.font = '500 13px Inter, sans-serif';
  ctx.fillText('Definidos pelas escolhas e pela ordem manual dos empates nesta previsão.', 56, semiY + 22);

  const semis = [
    { label: 'SEMIFINAL 1 · 29 NOV · 19:00 BRT', homeId: standings[1]?.id, awayId: standings[2]?.id, homeRank: '2º', awayRank: '3º' },
    { label: 'SEMIFINAL 2 · 30 NOV · 21:00 BRT', homeId: standings[0]?.id, awayId: standings[3]?.id, homeRank: '1º', awayRank: '4º' },
  ];

  semis.forEach((s, idx) => {
    const sX = 56 + (idx * 580);
    const sY = semiY + 38;
    const sW = 548;
    const sH = 188;

    ctx.save();
    drawRoundedRect(ctx, sX, sY, sW, sH, 12);
    ctx.fillStyle = '#161624';
    ctx.fill();
    ctx.strokeStyle = '#28283E';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#0EA5E9';
    ctx.font = '800 12px Inter, sans-serif';
    ctx.fillText(s.label, sX + 18, sY + 26);

    // MD3 badge
    drawRoundedRect(ctx, sX + sW - 56, sY + 12, 38, 20, 4);
    ctx.fillStyle = '#222234';
    ctx.fill();
    ctx.fillStyle = '#8E8EA0';
    ctx.font = '800 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MD3', sX + sW - 37, sY + 26);
    ctx.textAlign = 'left';

    // Home Team Row
    drawRoundedRect(ctx, sX + 16, sY + 40, sW - 32, 58, 8);
    ctx.fillStyle = '#191929';
    ctx.fill();
    drawTeamLogo(ctx, s.homeId, sX + 26, sY + 48, 42);
    ctx.fillStyle = '#10B981';
    ctx.font = '800 13px Inter, sans-serif';
    ctx.fillText(`${s.homeRank} Colocado`, sX + 80, sY + 65);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Bebas Neue", sans-serif';
    ctx.fillText(teamName(s.homeId), sX + 80, sY + 86);

    // Away Team Row
    drawRoundedRect(ctx, sX + 16, sY + 108, sW - 32, 58, 8);
    ctx.fillStyle = '#191929';
    ctx.fill();
    drawTeamLogo(ctx, s.awayId, sX + 26, sY + 116, 42);
    ctx.fillStyle = '#10B981';
    ctx.font = '800 13px Inter, sans-serif';
    ctx.fillText(`${s.awayRank} Colocado`, sX + 80, sY + 133);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Bebas Neue", sans-serif';
    ctx.fillText(teamName(s.awayId), sX + 80, sY + 154);

    ctx.restore();
  });

  // Small note below bracket
  ctx.fillStyle = '#717188';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText('Os vencedores das duas semifinais avançam à Grande Final da Copa Junge 7 (06 de Dezembro).', 56, semiY + 252);
}

// -------------------------------------------------------------
// PAGES 2 to 6: ROUND-BY-ROUND DECISION SESSIONS
// -------------------------------------------------------------
export function renderGroupRoundPage(canvas, roundNum, picks, userHandle, totalPages = 6) {
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');

  const roundLabel = CJ7_ROUND_LABELS[roundNum - 1] || '';
  const roundMatches = CJ7_GROUP_MATCHES.filter(m => m.round === roundNum);

  drawPageBase(
    ctx,
    roundNum + 1,
    totalPages,
    `RODADA ${roundNum} DE 5`,
    `SESSÃO DE DECISÕES · RODADA 0${roundNum}`,
    `${roundLabel.toUpperCase()} · MD2 (2 MAPAS)`,
    userHandle
  );

  // Round Context Banner
  ctx.save();
  drawRoundedRect(ctx, 56, 178, PAGE_W - 112, 44, 8);
  ctx.fillStyle = '#151522';
  ctx.fill();
  ctx.strokeStyle = '#26263A';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0EA5E9';
  ctx.font = '800 12px Inter, sans-serif';
  ctx.fillText(`ETAPA ${roundNum} DE 05`, 74, 204);

  ctx.fillStyle = '#3F3F52';
  ctx.fillText('•', 174, 204);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 12px Inter, sans-serif';
  ctx.fillText(`3 CONFRONTOS DIRETOS · VITÓRIA POR 2–0 VALE 2 PONTOS · EMPATE EM 1–1 VALE 1 PONTO PARA CADA TIME`, 190, 204);
  ctx.restore();

  // 3 Match Decision Cards
  const matchW = PAGE_W - 112;
  const matchH = 348;
  const startY = 240;

  roundMatches.forEach((match, mIdx) => {
    const cardY = startY + (mIdx * 370);
    const chosen = picks?.group?.[match.id];
    const homeIsWinner = chosen === match.home;
    const awayIsWinner = chosen === match.away;
    const isDraw = chosen === 'draw';

    ctx.save();
    drawRoundedRect(ctx, 56, cardY, matchW, matchH, 14);
    ctx.fillStyle = '#13131F';
    ctx.fill();
    ctx.strokeStyle = homeIsWinner || awayIsWinner ? 'rgba(16, 185, 129, 0.4)' : isDraw ? 'rgba(14, 165, 233, 0.4)' : '#26263A';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Match Header Row
    ctx.fillStyle = '#0EA5E9';
    ctx.font = '800 13px Inter, sans-serif';
    ctx.fillText(`CONFRONTO 0${mIdx + 1}`, 76, cardY + 30);

    ctx.fillStyle = '#48485E';
    ctx.fillText('•', 188, cardY + 30);

    ctx.fillStyle = '#9494A8';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillText(`${formatDate(match.scheduledAt)} BRT`, 204, cardY + 30);

    // MD2 Tag right
    drawRoundedRect(ctx, PAGE_W - 160, cardY + 14, 84, 24, 4);
    ctx.fillStyle = '#1B1B2A';
    ctx.fill();
    ctx.fillStyle = '#8E8EA0';
    ctx.font = '800 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SÉRIE MD2', PAGE_W - 118, cardY + 30);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#222234';
    ctx.fillRect(76, cardY + 44, matchW - 40, 1);

    // Duel Area: Home Team vs Away Team
    const duelY = cardY + 58;

    // Home Team Box (Left)
    drawRoundedRect(ctx, 76, duelY, 440, 128, 10);
    ctx.fillStyle = homeIsWinner ? 'rgba(16, 185, 129, 0.12)' : '#161624';
    ctx.fill();
    ctx.strokeStyle = homeIsWinner ? '#10B981' : '#262638';
    ctx.lineWidth = homeIsWinner ? 1.5 : 1;
    ctx.stroke();

    if (homeIsWinner) {
      drawRoundedRect(ctx, 76, duelY, 5, 128, [10, 0, 0, 10]);
      ctx.fillStyle = '#10B981';
      ctx.fill();
    }

    drawTeamLogo(ctx, match.home, 94, duelY + 20, 88, { radius: 10 });
    ctx.fillStyle = homeIsWinner ? '#FFFFFF' : '#B0B0C4';
    ctx.font = '700 36px "Bebas Neue", sans-serif';
    ctx.fillText(teamName(match.home), 198, duelY + 54);

    ctx.fillStyle = '#8E8EA0';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.fillText(`Cap: ${teamCaptain(match.home) || 'Oficial'}`, 198, duelY + 84);
    ctx.fillStyle = '#65657A';
    ctx.font = '500 13px Inter, sans-serif';
    ctx.fillText(`PR Base: ${CJ7_TEAMS.find(t => t.id === match.home)?.pr || '—'} · Mandante`, 198, duelY + 104);

    // VS Circle (Center)
    ctx.save();
    const centerX = PAGE_W / 2;
    const centerY = duelY + 64;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#1A1A28';
    ctx.fill();
    ctx.strokeStyle = '#36364C';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FF5500';
    ctx.font = '800 20px "Bebas Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', centerX, centerY);
    ctx.restore();

    // Away Team Box (Right)
    const awayX = PAGE_W - 516;
    drawRoundedRect(ctx, awayX, duelY, 440, 128, 10);
    ctx.fillStyle = awayIsWinner ? 'rgba(16, 185, 129, 0.12)' : '#161624';
    ctx.fill();
    ctx.strokeStyle = awayIsWinner ? '#10B981' : '#262638';
    ctx.lineWidth = awayIsWinner ? 1.5 : 1;
    ctx.stroke();

    if (awayIsWinner) {
      drawRoundedRect(ctx, awayX + 435, duelY, 5, 128, [0, 10, 10, 0]);
      ctx.fillStyle = '#10B981';
      ctx.fill();
    }

    ctx.fillStyle = awayIsWinner ? '#FFFFFF' : '#B0B0C4';
    ctx.font = '700 36px "Bebas Neue", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(teamName(match.away), awayX + 322, duelY + 54);

    ctx.fillStyle = '#8E8EA0';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.fillText(`Cap: ${teamCaptain(match.away) || 'Oficial'}`, awayX + 322, duelY + 84);
    ctx.fillStyle = '#65657A';
    ctx.font = '500 13px Inter, sans-serif';
    ctx.fillText(`PR Base: ${CJ7_TEAMS.find(t => t.id === match.away)?.pr || '—'} · Visitante`, awayX + 322, duelY + 104);
    ctx.textAlign = 'left';

    drawTeamLogo(ctx, match.away, awayX + 338, duelY + 20, 88, { radius: 10 });

    // PARTICIPANT DECISION BAR (O Palpite)
    const decY = cardY + 204;
    const decW = matchW - 40;
    const decH = 78;

    drawRoundedRect(ctx, 76, decY, decW, decH, 10);
    if (homeIsWinner) {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.fill();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawTeamLogo(ctx, match.home, 96, decY + 15, 48, { radius: 8 });

      ctx.fillStyle = '#10B981';
      ctx.font = '800 11px Inter, sans-serif';
      ctx.fillText('DECISÃO DO PICK’EM:', 158, decY + 32);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px Inter, sans-serif';
      ctx.fillText(`VITÓRIA DE ${teamName(match.home)} (2–0)`, 158, decY + 56);

      // Points pill right
      drawRoundedRect(ctx, PAGE_W - 270, decY + 18, 174, 42, 6);
      ctx.fillStyle = '#10B981';
      ctx.fill();
      ctx.fillStyle = '#0A0A0F';
      ctx.font = '800 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+2 PONTOS NA TABELA', PAGE_W - 183, decY + 44);
      ctx.textAlign = 'left';

    } else if (awayIsWinner) {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.fill();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawTeamLogo(ctx, match.away, 96, decY + 15, 48, { radius: 8 });

      ctx.fillStyle = '#10B981';
      ctx.font = '800 11px Inter, sans-serif';
      ctx.fillText('DECISÃO DO PICK’EM:', 158, decY + 32);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px Inter, sans-serif';
      ctx.fillText(`VITÓRIA DE ${teamName(match.away)} (2–0)`, 158, decY + 56);

      drawRoundedRect(ctx, PAGE_W - 270, decY + 18, 174, 42, 6);
      ctx.fillStyle = '#10B981';
      ctx.fill();
      ctx.fillStyle = '#0A0A0F';
      ctx.font = '800 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+2 PONTOS NA TABELA', PAGE_W - 183, decY + 44);
      ctx.textAlign = 'left';

    } else if (isDraw) {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.15)';
      ctx.fill();
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawTeamLogo(ctx, match.home, 96, decY + 18, 42, { radius: 6 });
      drawTeamLogo(ctx, match.away, 146, decY + 18, 42, { radius: 6 });

      ctx.fillStyle = '#0EA5E9';
      ctx.font = '800 11px Inter, sans-serif';
      ctx.fillText('DECISÃO DO PICK’EM:', 202, decY + 32);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px Inter, sans-serif';
      ctx.fillText('EMPATE TÉCNICO (1–1)', 202, decY + 56);

      drawRoundedRect(ctx, PAGE_W - 270, decY + 18, 174, 42, 6);
      ctx.fillStyle = '#0EA5E9';
      ctx.fill();
      ctx.fillStyle = '#0A0A0F';
      ctx.font = '800 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+1 PONTO POR EQUIPE', PAGE_W - 183, decY + 44);
      ctx.textAlign = 'left';

    } else {
      ctx.fillStyle = '#1A1A28';
      ctx.fill();
      ctx.strokeStyle = '#323246';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#717188';
      ctx.font = '700 16px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Nenhum palpite selecionado para este confronto', PAGE_W / 2, decY + 44);
      ctx.textAlign = 'left';
    }

    // Match Bottom Bar / Tactical note
    ctx.fillStyle = '#717188';
    ctx.font = '500 12px Inter, sans-serif';
    const impactText = homeIsWinner
      ? `Impacto: ${teamName(match.home)} soma 2 pontos com o placar de 2–0. ${teamName(match.away)} não pontua nesta rodada.`
      : awayIsWinner
      ? `Impacto: ${teamName(match.away)} soma 2 pontos como visitante com vitória de 2–0. ${teamName(match.home)} não pontua nesta rodada.`
      : isDraw
      ? `Impacto: Empate em 1–1 divide 1 ponto para cada equipe, mantendo ambos ativos na disputa.`
      : 'Aguardando definição da decisão.';
    ctx.fillText(impactText, 76, cardY + 316);

    ctx.restore();
  });

  // PROGRESSIVE STANDINGS TABLE AT BOTTOM OF PAGE (Rodapé Analítico)
  const botY = 1380;
  const botH = 240;

  ctx.save();
  drawRoundedRect(ctx, 56, botY, matchW, botH, 12);
  ctx.fillStyle = '#12121D';
  ctx.fill();
  ctx.strokeStyle = '#26263A';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#FF5500';
  ctx.font = '700 22px "Bebas Neue", sans-serif';
  ctx.fillText(`SITUAÇÃO DA TABELA ACUMULADA APÓS A RODADA 0${roundNum}`, 76, botY + 34);

  ctx.fillStyle = '#717188';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText(`Classificação projetada considerando as decisões tomadas das rodadas 1 até ${roundNum}:`, 76, botY + 54);

  const progressiveStandings = projectStandingsUpToRound(picks, roundNum);
  const miniCardW = 172;
  const miniCardH = 140;

  progressiveStandings.forEach((t, idx) => {
    const tiePending = t.tieStatus === 'pending';
    const isQual = idx < 4 && !tiePending;
    const miniX = 64 + (idx * 188);
    const miniY = botY + 74;

    drawRoundedRect(ctx, miniX, miniY, miniCardW, miniCardH, 8);
    ctx.fillStyle = isQual ? '#161928' : '#14141E';
    ctx.fill();
    ctx.strokeStyle = isQual ? 'rgba(16, 185, 129, 0.4)' : '#28283C';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Rank pill
    ctx.fillStyle = isQual ? '#10B981' : '#717188';
    ctx.font = '800 18px "Bebas Neue", sans-serif';
    ctx.fillText(tiePending ? '=' : `${idx + 1}º`, miniX + 12, miniY + 28);

    drawTeamLogo(ctx, t.id, miniX + 42, miniY + 12, 36, { radius: 6 });

    ctx.fillStyle = isQual ? '#FFFFFF' : '#888899';
    ctx.font = '700 16px "Bebas Neue", sans-serif';
    ctx.fillText(t.name, miniX + 12, miniY + 70, miniCardW - 24);

    ctx.fillStyle = isQual ? '#FF5500' : '#8E8EA0';
    ctx.font = '700 24px "Bebas Neue", sans-serif';
    ctx.fillText(`${t.points} PTS`, miniX + 12, miniY + 98);

    ctx.fillStyle = '#656578';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillText(`${t.wins}V · ${t.draws || 0}E · ${t.losses || 0}D`, miniX + 12, miniY + 120);
  });

  ctx.restore();
}

// -------------------------------------------------------------
// PLAYOFFS STAGE PDF / SHARE IMAGE (CANONICAL BRACKET TREE)
// -------------------------------------------------------------
export function renderPlayoffsPdfPage(canvas, picks, seeds, userHandle, totalPages = 1) {
  // Dimensionamento exato do conteúdo (ratio ~2.46:1 idêntico ao app, sem gaps desnecessários)
  canvas.width = 1920;
  canvas.height = 780;
  const ctx = canvas.getContext('2d');

  // Fundo geral do canvas
  ctx.fillStyle = '#08080C';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cardX = 40;
  const cardY = 24;
  const cardW = 1840;
  const cardH = 732;

  // Card principal
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fillStyle = '#0F1018';
  ctx.fill();
  ctx.strokeStyle = '#232338';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Barra de acento gradiente superior
  drawRoundedRect(ctx, cardX, cardY, cardW, 6, [20, 20, 0, 0]);
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  grad.addColorStop(0, '#FF5500');
  grad.addColorStop(0.5, '#FF8800');
  grad.addColorStop(1, '#0EA5E9');
  ctx.fillStyle = grad;
  ctx.fill();

  const officialSeeds = seeds && seeds.length === 4 ? seeds : ['jubalecsttv', 'iagolas', 'imb4', 'daftzera'];
  const semis = officialSemifinals(officialSeeds);
  const final = projectedFinal(picks);
  const championId = picks?.playoffs?.champion;

  const getSeedNumber = (id) => {
    const idx = officialSeeds.indexOf(id);
    return idx >= 0 ? idx + 1 : null;
  };

  // 1. Cabeçalho Oficial
  drawImg(ctx, '/assets/CJL-logo-color-s1.png', cardX + 36, cardY + 22, 48, 48);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 26px "Bebas Neue", sans-serif';
  ctx.fillText("COPA JUNGE 7 · PICK'EM OFICIAL DOS PLAYOFFS", cardX + 96, cardY + 44);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText(`Chaveamento Oficial de Mata-Mata (MD3) · @${userHandle}`, cardX + 96, cardY + 63);

  // Badge no canto superior direito
  const badgeW = 210;
  const badgeH = 34;
  const badgeX = cardX + cardW - badgeW - 36;
  const badgeY = cardY + 28;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 17);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#10B981';
  ctx.font = '800 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✓ PALPITES CONFIRMADOS', badgeX + (badgeW / 2), badgeY + 21);
  ctx.textAlign = 'left';

  // Divisor superior
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, cardY + 84);
  ctx.lineTo(cardX + cardW - 36, cardY + 84);
  ctx.stroke();

  // 2. Títulos das Colunas
  const colW = 440;
  const connW = 60;
  const champW = 440;
  const col1X = 240;
  const conn1X = col1X + colW; // 680
  const col2X = conn1X + connW; // 740
  const conn2X = col2X + colW; // 1180
  const col3X = conn2X + connW; // 1240

  const titleY = cardY + 114;
  ctx.fillStyle = '#8E8EA0';
  ctx.font = '800 12px Inter, sans-serif';
  ctx.fillText('SEMIFINAIS (MD3)', col1X, titleY);
  ctx.fillText('GRANDE FINAL (MD3)', col2X, titleY);
  ctx.fillText('CAMPEÃO DA CJ7', col3X, titleY);

  // 3. Geometria do Chaveamento
  const slotH = 58;
  const match1Slot1Y = cardY + 134; // 158
  const match1Slot2Y = match1Slot1Y + slotH + 10; // 226
  const match1CenterY = (match1Slot1Y + match1Slot2Y + slotH) / 2; // 221

  const match2Slot1Y = match1Slot2Y + slotH + 52; // 336
  const match2Slot2Y = match2Slot1Y + slotH + 10; // 404
  const match2CenterY = (match2Slot1Y + match2Slot2Y + slotH) / 2; // 399

  const bracketCenterY = (match1CenterY + match2CenterY) / 2; // 310

  const finalSlot1Y = bracketCenterY - slotH - 5; // 247
  const finalSlot2Y = bracketCenterY + 5; // 315
  const finalSlot1CenterY = finalSlot1Y + (slotH / 2); // 276
  const finalSlot2CenterY = finalSlot2Y + (slotH / 2); // 344

  const champH = 224;
  const champY = bracketCenterY - (champH / 2); // 198

  // Helper para renderizar slots idênticos aos do app
  function drawSlot(x, y, w, h, teamId, isPicked, emptyLabel = "Faça seu Palpite") {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 10);
    if (!teamId) {
      ctx.fillStyle = '#12121E';
      ctx.fill();
      ctx.strokeStyle = '#38384E';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#6B7280';
      ctx.font = '600 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+ ${emptyLabel}`, x + (w / 2), y + (h / 2) + 5);
      ctx.restore();
      return;
    }

    if (isPicked) {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
      ctx.fill();
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(14, 165, 233, 0.35)';
      ctx.shadowBlur = 10;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#141422';
      ctx.fill();
      ctx.strokeStyle = '#28283C';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    // Logo da equipe
    drawTeamLogo(ctx, teamId, x + 14, y + 13, 32, {
      radius: 8,
      bg: '#1B1B2A',
      border: isPicked ? '#0EA5E9' : '#333348'
    });

    // Seed e Nome
    const seed = getSeedNumber(teamId);
    let textX = x + 58;
    ctx.save();
    ctx.font = '800 19px "Bebas Neue", sans-serif';
    if (seed) {
      ctx.fillStyle = isPicked ? '#0EA5E9' : '#9CA3AF';
      const seedStr = `${seed}º `;
      ctx.fillText(seedStr, textX, y + 36);
      textX += ctx.measureText(seedStr).width;
    }
    ctx.fillStyle = isPicked ? '#FFFFFF' : '#D1D5DB';
    ctx.fillText(teamName(teamId).toUpperCase(), textX, y + 36, w - (textX - x) - 16);
    ctx.restore();
  }

  // 4. Conectores em Chave ("}") idênticos ao componente do app
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const semi1Pick = picks?.playoffs?.semifinal1;
  const semi2Pick = picks?.playoffs?.semifinal2;
  const champPick = picks?.playoffs?.champion;

  const xMid1 = conn1X + 30; // 710
  const xMid2 = conn2X + 30; // 1210

  // Conector Semifinal 1 -> Finalista 1 (Base escura)
  ctx.strokeStyle = '#28283C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(col1X + colW, match1Slot1Y + (slotH / 2));
  ctx.lineTo(xMid1, match1Slot1Y + (slotH / 2));
  ctx.lineTo(xMid1, match1Slot2Y + (slotH / 2));
  ctx.lineTo(col1X + colW, match1Slot2Y + (slotH / 2));
  ctx.moveTo(xMid1, match1CenterY);
  ctx.lineTo(xMid1 + 15, match1CenterY);
  ctx.lineTo(col2X, finalSlot1CenterY);
  ctx.stroke();

  // Conector Semifinal 1 (Ativo Ciano)
  if (semi1Pick) {
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const isHome = semi1Pick === semis[0]?.home;
    const fromY = isHome ? match1Slot1Y + (slotH / 2) : match1Slot2Y + (slotH / 2);
    ctx.moveTo(col1X + colW, fromY);
    ctx.lineTo(xMid1, fromY);
    ctx.lineTo(xMid1, match1CenterY);
    ctx.lineTo(xMid1 + 15, match1CenterY);
    ctx.lineTo(col2X, finalSlot1CenterY);
    ctx.stroke();
  }

  // Conector Semifinal 2 -> Finalista 2 (Base escura)
  ctx.strokeStyle = '#28283C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(col1X + colW, match2Slot1Y + (slotH / 2));
  ctx.lineTo(xMid1, match2Slot1Y + (slotH / 2));
  ctx.lineTo(xMid1, match2Slot2Y + (slotH / 2));
  ctx.lineTo(col1X + colW, match2Slot2Y + (slotH / 2));
  ctx.moveTo(xMid1, match2CenterY);
  ctx.lineTo(xMid1 + 15, match2CenterY);
  ctx.lineTo(col2X, finalSlot2CenterY);
  ctx.stroke();

  // Conector Semifinal 2 (Ativo Ciano)
  if (semi2Pick) {
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const isHome = semi2Pick === semis[1]?.home;
    const fromY = isHome ? match2Slot1Y + (slotH / 2) : match2Slot2Y + (slotH / 2);
    ctx.moveTo(col1X + colW, fromY);
    ctx.lineTo(xMid1, fromY);
    ctx.lineTo(xMid1, match2CenterY);
    ctx.lineTo(xMid1 + 15, match2CenterY);
    ctx.lineTo(col2X, finalSlot2CenterY);
    ctx.stroke();
  }

  // Conector Grande Final -> Campeão (Base escura)
  ctx.strokeStyle = '#28283C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(col2X + colW, finalSlot1CenterY);
  ctx.lineTo(xMid2, finalSlot1CenterY);
  ctx.lineTo(xMid2, finalSlot2CenterY);
  ctx.lineTo(col2X + colW, finalSlot2CenterY);
  ctx.moveTo(xMid2, bracketCenterY);
  ctx.lineTo(col3X, bracketCenterY);
  ctx.stroke();

  // Conector Grande Final -> Campeão (Ativo Ciano)
  if (champPick && (champPick === final?.home || champPick === final?.away)) {
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const isHome = champPick === final?.home;
    const fromY = isHome ? finalSlot1CenterY : finalSlot2CenterY;
    ctx.moveTo(col2X + colW, fromY);
    ctx.lineTo(xMid2, fromY);
    ctx.lineTo(xMid2, bracketCenterY);
    ctx.lineTo(col3X, bracketCenterY);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Renderização dos Slots das Semifinais
  drawSlot(col1X, match1Slot1Y, colW, slotH, semis[0]?.home, semi1Pick === semis[0]?.home);
  drawSlot(col1X, match1Slot2Y, colW, slotH, semis[0]?.away, semi1Pick === semis[0]?.away);

  drawSlot(col1X, match2Slot1Y, colW, slotH, semis[1]?.home, semi2Pick === semis[1]?.home);
  drawSlot(col1X, match2Slot2Y, colW, slotH, semis[1]?.away, semi2Pick === semis[1]?.away);

  // 6. Renderização dos Slots da Grande Final
  drawSlot(col2X, finalSlot1Y, colW, slotH, final?.home, Boolean(champPick && final?.home && champPick === final.home));
  drawSlot(col2X, finalSlot2Y, colW, slotH, final?.away, Boolean(champPick && final?.away && champPick === final.away));

  // 7. Pódio do Grande Campeão (Coluna 3)
  drawRoundedRect(ctx, col3X, champY, champW, champH, 16);
  ctx.fillStyle = '#141424';
  ctx.fill();
  ctx.strokeStyle = championId ? '#F59E0B' : '#2D2D42';
  ctx.lineWidth = championId ? 1.6 : 1.2;
  ctx.stroke();

  // Troféu Oficial
  const trophyDrawn = drawImg(ctx, '/assets/brand/cj7/trophy.png', col3X + (champW / 2) - 25, champY + 20, 50, 50);
  if (!trophyDrawn) {
    drawImg(ctx, '/assets/knives/1st.png', col3X + (champW / 2) - 25, champY + 20, 50, 50);
  }

  // Título do Pódio
  ctx.fillStyle = '#F59E0B';
  ctx.font = '800 15px "Bebas Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GRANDE CAMPEÃO', col3X + (champW / 2), champY + 92);

  // Pill do Campeão
  if (championId) {
    const pillW = 320;
    const pillH = 44;
    const pillX = col3X + (champW - pillW) / 2;
    const pillY = champY + 108;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawTeamLogo(ctx, championId, pillX + 14, pillY + 8, 28, {
      radius: 6,
      bg: '#251E14',
      border: '#F59E0B'
    });

    ctx.fillStyle = '#F59E0B';
    ctx.font = '800 18px "Bebas Neue", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(teamName(championId).toUpperCase(), pillX + 52, pillY + 28, pillW - 64);
  } else {
    ctx.fillStyle = '#6B7280';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Aguardando finalista...', col3X + (champW / 2), champY + 134);
    ctx.textAlign = 'left';
  }

  // 8. Divisor Inferior
  const divY = cardY + 504;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, divY);
  ctx.lineTo(cardX + cardW - 36, divY);
  ctx.stroke();

  // 9. Rodapé Oficial: Status, Infos CJ7 & Patrocinadores
  const footerY = divY + 20;

  // Lado Esquerdo: Badge de Palpites Feitos e Autenticação
  const picksCount = (semi1Pick ? 1 : 0) + (semi2Pick ? 1 : 0) + (champPick ? 1 : 0);
  const ftBadgeW = 190;
  const ftBadgeH = 38;
  const ftBadgeX = cardX + 36;
  const ftBadgeY = footerY + 8;
  drawRoundedRect(ctx, ftBadgeX, ftBadgeY, ftBadgeW, ftBadgeH, 8);
  ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
  ctx.fill();
  ctx.strokeStyle = '#0EA5E9';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#0EA5E9';
  ctx.font = '800 15px "Bebas Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`PALPITES FEITOS: ${picksCount}/3`, ftBadgeX + (ftBadgeW / 2), ftBadgeY + 24);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 13px Inter, sans-serif';
  ctx.fillText('Palpites Registrados e Autenticados', ftBadgeX + ftBadgeW + 20, ftBadgeY + 16);
  ctx.fillStyle = '#8E8EA0';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText(`Usuário: @${userHandle} · Emissão Oficial dos Playoffs`, ftBadgeX + ftBadgeW + 20, ftBadgeY + 34);

  // Centro: Infos Oficiais da CJ7
  const centerX = 800;
  ctx.fillStyle = '#FF5500';
  ctx.font = '800 18px "Bebas Neue", sans-serif';
  ctx.fillText('COPA JUNGE 7 · 2026', centerX, footerY + 18);
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText('Portal de Inteligência Competitiva e Apuração FACEIT', centerX, footerY + 36);
  ctx.fillText('copajunge.games · Séries Eliminatórias em MD3', centerX, footerY + 52);

  // Lado Direito: Patrocinadores Oficiais
  const sponX = 1380;
  ctx.fillStyle = '#8E8EA0';
  ctx.font = '800 11px Inter, sans-serif';
  ctx.fillText('PATROCINADORES OFICIAIS', sponX, footerY + 16);

  // Logos dos Patrocinadores
  drawImg(ctx, '/assets/sponsors/cj7/clans-branco.png', sponX, footerY + 26, 140, 36);
  drawImg(ctx, '/assets/sponsors/cj7/flabicar-verde.png', sponX + 156, footerY + 26, 120, 36);
}

// -------------------------------------------------------------
// MULTI-PAGE PDF BINARY BUILDER (PDF 1.4)
// -------------------------------------------------------------
export function buildMultiPagePdf(pages) {
  // pages is array of { width, height, jpegBuffer }
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  const header = enc.encode("%PDF-1.4\n");
  let currentOffset = header.length;
  parts.push(header);

  function addObj(str, extraBytes) {
    offsets.push(currentOffset);
    const headBytes = enc.encode(str);
    const totalLen = headBytes.length + (extraBytes ? extraBytes.length : 0);
    currentOffset += totalLen;
    parts.push(headBytes);
    if (extraBytes) parts.push(extraBytes);
  }

  const numPages = pages.length;
  const pageObjIds = [];
  for (let i = 0; i < numPages; i++) {
    pageObjIds.push(3 + (i * 3));
  }

  // Object 1: Catalog
  addObj("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  // Object 2: Pages root
  addObj(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(" ")}] /Count ${numPages} >>\nendobj\n`);

  for (let i = 0; i < numPages; i++) {
    const pageObjId = 3 + (i * 3);
    const imgObjId = pageObjId + 1;
    const contentObjId = pageObjId + 2;
    const p = pages[i];

    const isLandscape = p.width > p.height;
    const pageW = isLandscape ? PT_H : PT_W;
    const pageH = isLandscape ? PT_W : PT_H;

    // Page Object
    addObj(`${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im1 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`);

    // Image XObject
    const imgHeader = `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBuffer.length} >>\nstream\n`;
    const imgFooter = enc.encode("\nendstream\nendobj\n");
    const fullImgHeader = enc.encode(imgHeader);
    offsets.push(currentOffset);
    currentOffset += fullImgHeader.length + p.jpegBuffer.length + imgFooter.length;
    parts.push(fullImgHeader, p.jpegBuffer, imgFooter);

    // Compute fitted dimensions on page
    const margin = 16;
    const maxW = pageW - (margin * 2);
    const maxH = pageH - (margin * 2);
    const ratio = Math.min(maxW / p.width, maxH / p.height);
    const imgW = p.width * ratio;
    const imgH = p.height * ratio;
    const imgX = (pageW - imgW) / 2;
    const imgY = (pageH - imgH) / 2;

    const contentStream = `q\n${imgW.toFixed(2)} 0 0 ${imgH.toFixed(2)} ${imgX.toFixed(2)} ${imgY.toFixed(2)} cm\n/Im1 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);
    addObj(`${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`, enc.encode(contentStream + "endstream\nendobj\n"));
  }

  // Cross-reference table
  const startXref = currentOffset;
  const totalObjs = 3 + (numPages * 3);
  let xref = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (let i = 0; i < offsets.length; i++) {
    xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  xref += `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  parts.push(enc.encode(xref));

  return new Blob(parts, { type: 'application/pdf' });
}

// -------------------------------------------------------------
// HIGH-LEVEL EXPORT: GENERATE PICKEM PDF BLOB
// -------------------------------------------------------------
export async function generatePickemPdfBlob(stage, picks, seeds, userHandle, onProgress = () => {}) {
  await preloadPdfAssets();

  const isGroup = stage === 'group';
  const totalPages = isGroup ? 6 : 1;
  const pageEntries = [];

  if (isGroup) {
    // Page 1: General Summary & Projected Standings
    onProgress(1, totalPages, 'Renderizando Dossiê Geral & Classificação...');
    const c1 = document.createElement('canvas');
    renderGroupSummaryPage(c1, picks, userHandle, totalPages);
    const b1 = await new Promise(r => c1.toBlob(r, 'image/jpeg', 0.94));
    pageEntries.push({ width: c1.width, height: c1.height, jpegBuffer: new Uint8Array(await b1.arrayBuffer()) });

    // Pages 2 to 6: Rounds 1 to 5
    for (let r = 1; r <= 5; r++) {
      onProgress(r + 1, totalPages, `Renderizando Sessão de Decisões · Rodada ${r}...`);
      const cr = document.createElement('canvas');
      renderGroupRoundPage(cr, r, picks, userHandle, totalPages);
      const br = await new Promise(res => cr.toBlob(res, 'image/jpeg', 0.94));
      pageEntries.push({ width: cr.width, height: cr.height, jpegBuffer: new Uint8Array(await br.arrayBuffer()) });
    }
  } else {
    // Playoffs stage
    onProgress(1, totalPages, 'Renderizando Bracket dos Playoffs & Campeão...');
    const cp = document.createElement('canvas');
    renderPlayoffsPdfPage(cp, picks, seeds, userHandle, totalPages);
    const bp = await new Promise(r => cp.toBlob(r, 'image/jpeg', 0.94));
    pageEntries.push({ width: cp.width, height: cp.height, jpegBuffer: new Uint8Array(await bp.arrayBuffer()) });
  }

  onProgress(totalPages, totalPages, 'Compilando arquivo PDF...');
  return buildMultiPagePdf(pageEntries);
}
