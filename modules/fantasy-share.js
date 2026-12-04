import { getTeamLogo, formatTeamDisplay, getInitials } from './fantasy-view.js';

export const CARD_SIZE = Object.freeze({width:1080,height:1350});
const date = value => new Intl.DateTimeFormat('pt-BR', {dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value));
const money = value => Number(value).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});

export function shareModel(state, generatedAt = new Date().toISOString()) {
  const round = state.current_round;
  if (!round || !state.team) throw new Error('Sua escalação ainda não está disponível.');
  const official = round.status !== 'ABERTA' || Date.parse(state.server_now) >= Date.parse(round.deadline);
  const source = official ? state.snapshot : {players:state.roster,balance:state.team.balance,roster_value:state.team.roster_value};
  if (!source || source.players?.length !== 5 || source.players.filter(p => p.is_captain).length !== 1) throw new Error('Compartilhar exige cinco jogadores e um capitão.');
  const photosApi = globalThis.CJ7PlayerPhotos || (typeof window !== 'undefined' ? window.CJ7PlayerPhotos : null);
  const players = source.players.map(player => {
    const marketPlayer = state.players?.find(p => p.player_key === player.player_key || p.nickname === player.nickname);
    const detail = { ...(marketPlayer || {}), ...(player || {}) };
    if (!detail?.nickname || !detail?.real_team) throw new Error('Escalação indisponível.');
    const key = (player.player_key || detail.player_key || detail.nickname || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const realPhoto = photosApi?.getCJ7PlayerPhoto?.(detail) || photosApi?.getCJ7PlayerPhoto?.(player);
    return {
      nickname: detail.nickname,
      player_key: player.player_key || detail.player_key || key,
      real_team: detail.real_team,
      is_captain: Boolean(player.is_captain),
      avatar: realPhoto || (typeof detail.avatar === 'string' && detail.avatar.includes('cj7-user-photos') ? detail.avatar : (key ? `/assets/players/${key}.jpg` : detail.avatar || null)),
      pot: detail.pot || null,
      price: detail.price != null ? Number(detail.price) : null,
      rating: detail.rating != null ? Number(detail.rating) : null,
      pr: detail.pr != null ? Number(detail.pr) : null,
    };
  });
  return {
    official,
    title: official ? 'Escalação oficial da rodada' : 'Prévia da escalação',
    round: round.number,
    username: state.team.username,
    userAvatar: state.userAvatar || null,
    userInitials: getInitials(state.team.username),
    players,
    balance: source.balance,
    rosterValue: source.roster_value,
    deadline: round.deadline,
    generatedAt,
  };
}

export function shareText(model) {
  return ['Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7', model.title, `Rodada ${model.round} · ${model.username}`,
    ...model.players.map(p => `${p.nickname} · ${p.real_team}${p.is_captain?' · Capitão 2x':''}`),
    `Elenco: ${money(model.rosterValue)} pastucas`, `Saldo: ${money(model.balance)} pastucas`,
    `Fechamento: ${date(model.deadline)} (Brasília)`,
    ...(!model.official?[`Gerada em ${date(model.generatedAt)} (Brasília)`]:[]),
  ].join('\n');
}

function loadSafeImage(src) {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const img = new Image();
      if (!src.startsWith('/') && typeof location !== 'undefined' && !src.startsWith(location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

async function loadPlayerAvatar(p) {
  const photosApi = globalThis.CJ7PlayerPhotos || (typeof window !== 'undefined' ? window.CJ7PlayerPhotos : null);
  const cj7Photo = photosApi?.getCJ7PlayerPhoto?.(p);
  if (cj7Photo) {
    const image = await loadSafeImage(cj7Photo);
    if (image) return image;
  }
  if (typeof p?.avatar === 'string' && p.avatar.includes('cj7-user-photos')) {
    const image = await loadSafeImage(p.avatar);
    if (image) return image;
  }
  const entry = photosApi?.resolveEntry?.(p);
  if (entry) {
    const src = entry.src || entry.mediumSrc || entry.thumbnailSrc;
    if (src) {
      const image = await loadSafeImage(src);
      if (image) return image;
    }
  }
  const key = (p.player_key || p.nickname || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (key) {
    const local = await loadSafeImage(`/assets/players/${key}.jpg`);
    if (local) return local;
  }
  if (p.avatar) {
    const remote = await loadSafeImage(p.avatar);
    if (remote) return remote;
  }
  return null;
}

function roundedRect(ctx, x, y, width, height, radius) {
  if (ctx.roundRect) {
    ctx.beginPath?.();
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  ctx.beginPath?.();
  ctx.moveTo?.(x + radius, y);
  ctx.lineTo?.(x + width - radius, y);
  ctx.arcTo?.(x + width, y, x + width, y + radius, radius);
  ctx.lineTo?.(x + width, y + height - radius);
  ctx.arcTo?.(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo?.(x + radius, y + height);
  ctx.arcTo?.(x, y + height, x, y + height - radius, radius);
  ctx.lineTo?.(x, y + radius);
  ctx.arcTo?.(x, y, x + radius, y, radius);
  ctx.closePath?.();
}

function drawPortraitCover(ctx, image, x, y, size, focusY = 0.22) {
  const width = Number(image?.naturalWidth || image?.width || 0);
  const height = Number(image?.naturalHeight || image?.height || 0);
  if (!width || !height) {
    ctx.drawImage(image, x, y, size, size);
    return;
  }
  const sourceSize = Math.min(width, height);
  const sourceX = (width - sourceSize) / 2;
  const sourceY = (height - sourceSize) * Math.max(0, Math.min(1, focusY));
  ctx.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, x, y, size, size);
}

export async function drawShareCard(canvas, model) {
  canvas.width = CARD_SIZE.width;
  canvas.height = CARD_SIZE.height;
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try { await document.fonts.ready; } catch {}
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Exportação de imagem indisponível.');

  // Pre-load assets in parallel
  const [cjlLogo, pastucaLogo, userAvatarImg, ...playerAssets] = await Promise.all([
    loadSafeImage('/assets/CJL-logo-color-s1.png'),
    loadSafeImage('/assets/pastuca.png'),
    loadSafeImage(model.userAvatar),
    ...model.players.flatMap(p => [
      loadPlayerAvatar(p),
      loadSafeImage(getTeamLogo(p.real_team)),
    ]),
  ]);

  // Background
  ctx.fillStyle = '#0A0A0F';
  ctx.fillRect(0, 0, 1080, 1350);

  // Top Accent Bar
  ctx.fillStyle = '#FF5500';
  ctx.fillRect(0, 0, 1080, 12);

  // Header background card
  ctx.fillStyle = '#13131A';
  ctx.fillRect(48, 36, 984, 180);
  ctx.strokeStyle = '#2D2D3D';
  ctx.lineWidth = 1;
  ctx.strokeRect?.(48, 36, 984, 180);

  // Brand Logo
  if (cjlLogo && ctx.drawImage) {
    ctx.drawImage(cjlLogo, 68, 54, 88, 88);
  }

  const text = (value, x, y, size = 30, color = '#FFFFFF', display = false, align = 'left') => {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = `${display ? '' : '600 '}${size}px ${display ? '"Bebas Neue"' : 'Inter, sans-serif'}`;
    ctx.fillText(value, x, y);
    ctx.textAlign = 'left';
  };

  // Brand hierarchy
  text('Pastola', 174, 96, 44, '#FFFFFF', true);
  text('CINCO AO MESMO TEMPO', 174, 122, 15, '#D1D5DB');
  text('EDIÇÃO CJ7', 174, 140, 10, '#9CA3AF');

  // Status Badge in header
  ctx.fillStyle = model.official ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 85, 0, 0.15)';
  ctx.fillRect(174, 150, model.official ? 220 : 250, 32);
  ctx.fillStyle = model.official ? '#10B981' : '#FF6B1A';
  ctx.font = '700 13px Inter, sans-serif';
  ctx.fillText(model.official ? '● ESCALAÇÃO OFICIAL' : '○ PRÉVIA DA ESCALAÇÃO', 188, 171);

  // Creator profile area (Right Header)
  const profileX = 890, profileY = 72, profileSize = 72;
  ctx.save?.();
  if (userAvatarImg && ctx.drawImage) {
    ctx.beginPath?.();
    ctx.arc?.(profileX + profileSize / 2, profileY + profileSize / 2, profileSize / 2, 0, Math.PI * 2);
    ctx.closePath?.();
    ctx.clip?.();
    ctx.drawImage(userAvatarImg, profileX, profileY, profileSize, profileSize);
    ctx.restore?.();
    ctx.beginPath?.();
    ctx.arc?.(profileX + profileSize / 2, profileY + profileSize / 2, profileSize / 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 3;
    ctx.stroke?.();
  } else {
    // Fallback initials badge
    ctx.beginPath?.();
    ctx.arc?.(profileX + profileSize / 2, profileY + profileSize / 2, profileSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = '#1F1F2E';
    ctx.fill?.();
    ctx.strokeStyle = '#FF5500';
    ctx.lineWidth = 2;
    ctx.stroke?.();
    text(model.userInitials || 'CJ', profileX + profileSize / 2, profileY + profileSize / 2 + 10, 26, '#FFFFFF', false, 'center');
    ctx.restore?.();
  }
  text(`@${model.username}`, profileX + profileSize / 2, profileY + profileSize + 24, 18, '#FFFFFF', false, 'center');

  // Headline Section
  text(`RODADA ${model.round}`, 48, 268, 54, '#FFFFFF', true);
  text(model.title, 48, 302, 22, '#FF6B1A');

  // Tactical Soccer Pitch Container
  const pitchX = 48, pitchY = 208, pitchW = 984, pitchH = 854, pitchR = 18;
  ctx.save?.();
  roundedRect(ctx, pitchX, pitchY, pitchW, pitchH, pitchR);
  ctx.clip?.();

  // Pitch Turf - Stadium Emerald Radial Gradient
  if (ctx.createRadialGradient) {
    const turfGrad = ctx.createRadialGradient(pitchX + pitchW / 2, pitchY + pitchH / 2, 40, pitchX + pitchW / 2, pitchY + pitchH / 2, pitchW / 1.3);
    turfGrad.addColorStop(0, '#103520');
    turfGrad.addColorStop(0.65, '#0B2315');
    turfGrad.addColorStop(1, '#06160D');
    ctx.fillStyle = turfGrad;
  } else {
    ctx.fillStyle = '#0B2315';
  }
  ctx.fillRect?.(pitchX, pitchY, pitchW, pitchH);

  // Alternating Grass Mowing Stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  for (let sY = pitchY; sY < pitchY + pitchH; sY += 56) {
    ctx.fillRect?.(pitchX, sY, pitchW, 28);
  }

  // Pitch Field Lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 2;

  // Inset Touchlines
  const linePad = 22;
  const fieldX = pitchX + linePad, fieldY = pitchY + linePad;
  const fieldW = pitchW - (linePad * 2), fieldH = pitchH - (linePad * 2);
  roundedRect(ctx, fieldX, fieldY, fieldW, fieldH, 10);
  ctx.stroke?.();

  // Midfield Line & Center Circle
  const midY = pitchY + pitchH / 2;
  ctx.beginPath?.();
  ctx.moveTo?.(fieldX, midY);
  ctx.lineTo?.(fieldX + fieldW, midY);
  ctx.stroke?.();

  const centerX = pitchX + pitchW / 2;
  ctx.beginPath?.();
  ctx.arc?.(centerX, midY, 76, 0, Math.PI * 2);
  ctx.stroke?.();

  // Center spot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath?.();
  ctx.arc?.(centerX, midY, 5, 0, Math.PI * 2);
  ctx.fill?.();

  // Penalty Boxes (Top and Bottom)
  const boxW = 420, boxH = 100;
  // Top Box
  ctx.strokeRect?.(centerX - boxW / 2, fieldY, boxW, boxH);
  // Top Penalty Arc
  ctx.beginPath?.();
  ctx.arc?.(centerX, fieldY + 70, 42, 0, Math.PI);
  ctx.stroke?.();

  // Bottom Box
  ctx.strokeRect?.(centerX - boxW / 2, fieldY + fieldH - boxH, boxW, boxH);
  // Bottom Penalty Arc
  ctx.beginPath?.();
  ctx.arc?.(centerX, fieldY + fieldH - 70, 42, Math.PI, 0);
  ctx.stroke?.();

  // Corner Arcs
  const cornerR = 20;
  ctx.beginPath?.(); ctx.arc?.(fieldX, fieldY, cornerR, 0, Math.PI / 2); ctx.stroke?.();
  ctx.beginPath?.(); ctx.arc?.(fieldX + fieldW, fieldY, cornerR, Math.PI / 2, Math.PI); ctx.stroke?.();
  ctx.beginPath?.(); ctx.arc?.(fieldX, fieldY + fieldH, cornerR, Math.PI * 1.5, Math.PI * 2); ctx.stroke?.();
  ctx.beginPath?.(); ctx.arc?.(fieldX + fieldW, fieldY + fieldH, cornerR, Math.PI, Math.PI * 1.5); ctx.stroke?.();

  // Pitch Watermark Headers
  text('FORMAÇÃO TÁTICA 1-2-2 · CJ7', centerX, pitchY + 44, 22, 'rgba(255,255,255,0.3)', true, 'center');
  text('COPA JUNGE · FANTASY', centerX, pitchY + pitchH - 30, 15, 'rgba(255,255,255,0.22)', true, 'center');

  // 5 Players in 1-2-2 Soccer Formation:
  // Slot 0 (Defesa/Fixo)  -> Bottom Center
  // Slot 1 (Ala Esquerda) -> Mid Left
  // Slot 2 (Ala Direita)  -> Mid Right
  // Slot 3 (Atacante 1)   -> Top Left
  // Slot 4 (Atacante 2)   -> Top Right
  const formationCoords = [
    { x: centerX, y: pitchY + 680, posLabel: 'DEFESA / FIXO' },
    { x: pitchX + 220, y: pitchY + 470, posLabel: 'ALA ESQUERDA' },
    { x: pitchX + pitchW - 220, y: pitchY + 470, posLabel: 'ALA DIREITA' },
    { x: pitchX + 280, y: pitchY + 230, posLabel: 'ATACANTE' },
    { x: pitchX + pitchW - 280, y: pitchY + 230, posLabel: 'PIVÔ / ATACANTE' },
  ];

  model.players.forEach((p, i) => {
    const coords = formationCoords[i] || { x: centerX, y: pitchY + 400, posLabel: 'ATLETA' };
    const px = coords.x, py = coords.y;
    const playerImg = playerAssets[i * 2];
    const teamLogoImg = playerAssets[i * 2 + 1];
    const avatarR = 40;

    // Tactical formation line connecting to pitch position
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath?.();
    ctx.arc?.(px, py, avatarR + 10, 0, Math.PI * 2);
    ctx.stroke?.();

    // Circular Player Avatar
    ctx.save?.();
    ctx.beginPath?.();
    ctx.arc?.(px, py, avatarR, 0, Math.PI * 2);
    ctx.closePath?.();
    ctx.clip?.();
    if (playerImg && ctx.drawImage) {
      drawPortraitCover(ctx, playerImg, px - avatarR, py - avatarR, avatarR * 2);
    } else {
      ctx.fillStyle = '#1A1824';
      ctx.fillRect?.(px - avatarR, py - avatarR, avatarR * 2, avatarR * 2);
      const initials = (p.nickname || 'CJ').slice(0, 2).toUpperCase();
      text(initials, px, py + 10, 26, '#0EA5E9', false, 'center');
    }
    ctx.restore?.();

    // Circular Avatar Ring Border
    ctx.beginPath?.();
    ctx.arc?.(px, py, avatarR, 0, Math.PI * 2);
    ctx.strokeStyle = p.is_captain ? '#FF5500' : '#0EA5E9';
    ctx.lineWidth = p.is_captain ? 4 : 2.5;
    ctx.stroke?.();

    // CAPTAIN ARMBAND ("Faixa de Capitão")
    if (p.is_captain) {
      // Golden Captain Armband wrapped across the avatar
      const bandW = 68, bandH = 24, bandX = px - bandW / 2, bandY = py + 18;
      ctx.fillStyle = '#F59E0B';
      roundedRect(ctx, bandX, bandY, bandW, bandH, 6);
      ctx.fill?.();
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 1.5;
      ctx.stroke?.();

      // Circular badge inside armband with letter 'C'
      const badgeR = 7, badgeX = bandX + 15, badgeY = bandY + bandH / 2;
      ctx.fillStyle = '#0A0A0F';
      ctx.beginPath?.();
      ctx.arc?.(badgeX, badgeY, badgeR, 0, Math.PI * 2);
      ctx.fill?.();
      text('C', badgeX, badgeY + 4, 11, '#F59E0B', true, 'center');

      // 'CAP' text on armband
      text('CAPITÃO', bandX + 41, bandY + 16, 11, '#0A0A0F', true, 'center');

      // Floating Ribbon above avatar
      const ribW = 104, ribH = 22, ribX = px - ribW / 2, ribY = py - avatarR - 16;
      ctx.fillStyle = '#FF5500';
      roundedRect(ctx, ribX, ribY, ribW, ribH, 5);
      ctx.fill?.();
      text('★ CAPITÃO 2X', px, ribY + 15, 12, '#0A0A0F', true, 'center');
    }

    // Player Info Card (Pill) below avatar
    const cardW = 168, cardH = 68;
    const cardX = px - cardW / 2, cardY = py + avatarR + 10;
    ctx.fillStyle = 'rgba(10, 10, 15, 0.92)';
    roundedRect(ctx, cardX, cardY, cardW, cardH, 10);
    ctx.fill?.();
    ctx.strokeStyle = p.is_captain ? '#FF5500' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = p.is_captain ? 1.5 : 1;
    ctx.stroke?.();

    // Player Nickname
    text(p.nickname, px, cardY + 22, 19, '#FFFFFF', true, 'center');

    // Team Logo + Name
    const displayTeam = formatTeamDisplay(p.real_team);
    if (teamLogoImg && ctx.drawImage) {
      ctx.drawImage(teamLogoImg, cardX + 10, cardY + 28, 16, 16);
      text(displayTeam, cardX + 30, cardY + 41, 12, '#CBD5E1');
    } else {
      text(displayTeam, px, cardY + 41, 12, '#CBD5E1', false, 'center');
    }

    // Price tag with Pastuca coin logo
    if (pastucaLogo && ctx.drawImage) {
      ctx.drawImage(pastucaLogo, cardX + 10, cardY + 48, 18, 12);
    }
    if (p.price != null) {
      text(`${money(p.price)} P`, cardX + 32, cardY + 60, 14, '#FF6B1A', true);
    }
    if (p.pot) {
      text(`POTE ${p.pot}`, cardX + cardW - 10, cardY + 60, 11, '#9CA3AF', false, 'right');
    }
  });

  ctx.restore?.(); // End Pitch clipping

  // Footer / Financial Summary Card
  const summaryY = 1080;
  ctx.fillStyle = '#13131A';
  roundedRect(ctx, 48, summaryY, 984, 196, 14);
  ctx.fill?.();
  ctx.strokeStyle = '#2D2D3D';
  ctx.lineWidth = 1;
  ctx.stroke?.();

  // Pastuca coin logo
  if (pastucaLogo && ctx.drawImage) {
    ctx.drawImage(pastucaLogo, 68, summaryY + 24, 48, 30);
  }

  // Financial Summary (Left Column)
  text(`ELENCO ${money(model.rosterValue)} P`, 128, summaryY + 44, 30, '#FFFFFF', true);
  text(`SALDO ${money(model.balance)} P`, 128, summaryY + 80, 24, '#0EA5E9', true);
  text(`PATRIMÔNIO ${money(Number(model.rosterValue) + Number(model.balance))} P`, 128, summaryY + 114, 20, '#10B981', true);

  // Vertical Divider
  ctx.strokeStyle = '#2D2D3D';
  ctx.beginPath?.();
  ctx.moveTo?.(540, summaryY + 20);
  ctx.lineTo?.(540, summaryY + 176);
  ctx.stroke?.();

  // Right Column: Captain & Verification Notes
  const captain = model.players.find(p => p.is_captain);
  if (captain) {
    text('👑 CAPITÃO DEFINIDO', 564, summaryY + 42, 14, '#FF6B1A', true);
    text(`${captain.nickname} · Pontuação 2x`, 564, summaryY + 70, 20, '#FFFFFF');
  }

  text(`Fechamento: ${date(model.deadline)} (Brasília)`, 564, summaryY + 104, 16, '#9CA3AF');
  text(
    model.official ? '● Escalação congelada autoritativamente' : `○ Prévia gerada em ${date(model.generatedAt)}`,
    564,
    summaryY + 130,
    14,
    model.official ? '#10B981' : '#6B7280'
  );

  // Footer Watermark
  text('copajunge.games · Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7', 48, 1314, 16, '#4B5563');
  text(`RODADA ${model.round} · ESCALAÇÃO TÁTICA 1-2-2`, 1032, 1314, 16, '#4B5563', false, 'right');

  canvas.setAttribute('aria-label', model.title);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Não foi possível exportar a imagem da escalação.'))), 'image/png')
  );
}

function resolveDownloadParams(roundOrModel, usernameFallback = 'time') {
  let round = roundOrModel;
  let username = usernameFallback;
  if (roundOrModel && typeof roundOrModel === 'object') {
    round = roundOrModel.round ?? roundOrModel.rodada ?? '1';
    username = roundOrModel.username || roundOrModel.name || usernameFallback;
  }
  const cleanRound = String(round ?? '1').trim() || '1';
  const cleanUser = String(username || usernameFallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'time';
  return { round: cleanRound, username: cleanUser };
}

export async function downloadCard(blobOrCanvas, round, username = 'time') {
  const p = resolveDownloadParams(round, username);
  let blob = blobOrCanvas;
  if (blobOrCanvas && typeof blobOrCanvas.toBlob === 'function') {
    blob = await new Promise((resolve, reject) =>
      blobOrCanvas.toBlob(b => (b ? resolve(b) : reject(new Error('Não foi possível exportar a imagem da escalação.'))), 'image/png')
    );
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pastola-cj7-rodada-${p.round}-${p.username}.png`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    try {
      if (typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(url);
      else if (typeof globalThis !== 'undefined' && globalThis.URL?.revokeObjectURL) globalThis.URL.revokeObjectURL(url);
    } catch {}
  }, 1000);
}

export function canvasJpegToPdf(jpegBase64, widthPt = 576, heightPt = 720, metadata = {}) {
  const binaryString = atob(jpegBase64);
  const jpegBytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) jpegBytes[i] = binaryString.charCodeAt(i);

  const title = String(metadata.title || 'Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7 · Escalação').replace(/[()\\]/g, '');
  const author = 'Copa Junge';
  const subject = 'Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7 · Escalação Oficial';
  const now = new Date();
  const pdfDate = `D:${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}${String(now.getUTCDate()).padStart(2,'0')}${String(now.getUTCHours()).padStart(2,'0')}${String(now.getUTCMinutes()).padStart(2,'0')}${String(now.getUTCSeconds()).padStart(2,'0')}Z`;

  const contentStream = `q ${widthPt.toFixed(2)} 0 0 ${heightPt.toFixed(2)} 0 0 cm /Im0 Do Q`;
  const obj1 = '<< /Type /Catalog /Pages 2 0 R >>';
  const obj2 = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
  const obj3 = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt.toFixed(2)} ${heightPt.toFixed(2)}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>`;
  const obj4 = `<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream`;
  const obj5Header = `<< /Type /XObject /Subtype /Image /Width 1080 /Height 1350 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`;
  const obj5Footer = '\nendstream';
  const obj6 = `<< /Title (${title}) /Author (${author}) /Subject (${subject}) /Creator (Portal Copa Junge - copajunge.games) /Producer (Copa Junge PDF Engine) /CreationDate (${pdfDate}) >>`;

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let currentOffset = 0;

  function pushText(str) {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    currentOffset += bytes.length;
  }
  function pushBytes(bytes) {
    chunks.push(bytes);
    currentOffset += bytes.length;
  }

  pushText('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const rawObjs = [obj1, obj2, obj3, obj4];
  rawObjs.forEach((o, idx) => {
    offsets.push(currentOffset);
    pushText(`${idx + 1} 0 obj\n${o}\nendobj\n`);
  });

  offsets.push(currentOffset);
  pushText(`5 0 obj\n${obj5Header}`);
  pushBytes(jpegBytes);
  pushText(`${obj5Footer}\nendobj\n`);

  offsets.push(currentOffset);
  pushText(`6 0 obj\n${obj6}\nendobj\n`);

  const xrefOffset = currentOffset;
  pushText('xref\n0 7\n0000000000 65535 f \n');
  offsets.forEach(off => {
    pushText(String(off).padStart(10, '0') + ' 00000 n \n');
  });
  pushText(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  return result;
}

export function canvasToPdfBlob(canvas, metadata = {}) {
  if (!canvas.toDataURL) throw new Error('Canvas não suporta conversão para imagem.');
  const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  if (!base64) throw new Error('Não foi possível gerar PDF da imagem.');
  const pdfBytes = canvasJpegToPdf(base64, 576, 720, metadata);
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

export function downloadPdf(blob, round, username = 'time') {
  const p = resolveDownloadParams(round, username);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pastola-cj7-rodada-${p.round}-${p.username}.pdf`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    try {
      if (typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(url);
      else if (typeof globalThis !== 'undefined' && globalThis.URL?.revokeObjectURL) globalThis.URL.revokeObjectURL(url);
    } catch {}
  }, 1000);
}
