const rendered = new WeakMap();

export function roundStatusMessage(status) {
  if (status === 'EM_APURACAO') return 'Em apuração. Nenhum ponto provisório publicado.';
  if (status === 'FECHADA') return 'Mercado fechado. Nenhum ponto publicado.';
  return '';
}

export function fantasyRoundLocked(round) {
  return Boolean(round?.locked_at || Number(round?.lock_version) > 0 || ['EM_APURACAO','FINALIZADA'].includes(round?.status));
}

export function replaceFantasyHtml(element,html) {
  if (rendered.get(element) === html) return false;
  const active = element.ownerDocument.activeElement;
  const focused = element.contains(active);
  const {action,player} = active?.dataset || {};
  const openDetails = [...element.querySelectorAll('details')].map(details => details.open);
  element.innerHTML = html;
  rendered.set(element,html);
  element.querySelectorAll('details').forEach((details,index) => { details.open = openDetails[index] || false; });
  if (focused) {
    const candidates = [...element.querySelectorAll('button,input,select,textarea,summary')];
    const target = candidates.find(candidate => !candidate.disabled && (player ? candidate.dataset.player === player && candidate.dataset.action === action : action ? candidate.dataset.action === action : candidate.name === active.name && candidate.tagName === active.tagName))
      || candidates.find(candidate => !candidate.disabled && player && candidate.dataset.player === player);
    if (target) target.focus({preventScroll:true});
    else { element.tabIndex = -1; element.focus({preventScroll:true}); }
  }
  return true;
}

export function updateMarketTeams(select,players) {
  const teams = [...new Set(players.map(player => player.real_team))].sort((a,b) => a.localeCompare(b,'pt-BR'));
  const existing = [...select.options].slice(1).map(option => option.value);
  if (JSON.stringify(existing) === JSON.stringify(teams)) return;
  const selected = select.value;
  select.replaceChildren(new Option('Todos os times',''), ...teams.map(team => new Option(team,team)));
  select.value = teams.includes(selected) ? selected : '';
}

export function getMarketPlayerStatus({ team, roster, player, isOpen = true, busy = false } = {}) {
  const owned = Boolean((roster || []).some(p => p.player_key === player?.player_key));
  const balance = Number(team?.balance ?? 0);
  const price = Number(player?.price ?? 0);
  const canAfford = Math.round(balance * 100) >= Math.round(price * 100);
  const rosterFull = (roster || []).length >= 5;
  const isEligible = player?.eligible !== false;

  let disabled = false;
  let reason = '';

  if (busy) {
    disabled = true;
    reason = 'Processando solicitação...';
  } else if (!isOpen) {
    disabled = true;
    reason = 'Mercado fechado para negociações';
  } else if (!team) {
    disabled = true;
    reason = 'Crie ou acesse seu time para negociar';
  } else if (owned) {
    disabled = false;
    reason = `Vender por ${price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pastucas`;
  } else if (!isEligible) {
    disabled = true;
    reason = `${player?.nickname || 'Jogador'} está eliminado da competição`;
  } else if (rosterFull) {
    disabled = true;
    reason = 'Elenco completo (máximo 5 jogadores). Venda um jogador para abrir vaga.';
  } else if (!canAfford) {
    disabled = true;
    reason = `Saldo insuficiente: você possui ${balance.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pastucas e este atleta custa ${price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pastucas`;
  } else {
    disabled = false;
    reason = `Comprar ${player?.nickname || 'jogador'} por ${price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pastucas`;
  }

  return { owned, disabled, canAfford, isEligible, rosterFull, balance, price, reason };
}

export const TEAM_LOGOS = Object.freeze({
  'NATUS VINTCHERE': '/assets/teams/cj7/natus-vintchere.png',
  'GNUS GLADIATORS': '/assets/teams/cj7/gnus-gladiators.png',
  'SEMXOCAH': '/assets/teams/cj7/semxocah.png',
  'REFLUXO': '/assets/teams/cj7/refluxo.png',
  'PINA': '/assets/teams/cj7/pina.png',
  'LUMINOIA': '/assets/teams/cj7/luminoia.png',
});

export function getTeamInfo(teamRef) {
  if (!teamRef) return { name: '', logo: '', captain: '' };
  const raw = String(teamRef).trim();
  const normalized = raw.toUpperCase();
  if (normalized.includes('VINTCHERE') || normalized.includes('NATUS') || normalized.includes('JUBALECS')) {
    return { name: 'Natus Vintchere', captain: 'JubalecsTTV', logo: '/assets/teams/cj7/natus-vintchere.png' };
  }
  if (normalized.includes('GLADIATOR') || normalized.includes('GNUS') || normalized.includes('IAGOLAS')) {
    return { name: 'Gnus Gladiators', captain: 'iAgoLas', logo: '/assets/teams/cj7/gnus-gladiators.png' };
  }
  if (normalized.includes('SEMXOCAH') || normalized.includes('IMB4')) {
    return { name: 'Semxocah', captain: 'imb4', logo: '/assets/teams/cj7/semxocah.png' };
  }
  if (normalized.includes('REFLUXO') || normalized.includes('DAFTZERA')) {
    return { name: 'Refluxo', captain: 'daftzera', logo: '/assets/teams/cj7/refluxo.png' };
  }
  if (normalized.includes('PINA') || normalized.includes('LBASQUEIRA')) {
    return { name: 'Pina', captain: 'LBasqueira', logo: '/assets/teams/cj7/pina.png' };
  }
  if (normalized.includes('LUMINOIA') || normalized.includes('UMONE1')) {
    return { name: 'Luminoia', captain: 'umone1', logo: '/assets/teams/cj7/luminoia.png' };
  }
  return { name: raw, captain: '', logo: TEAM_LOGOS[normalized] || '' };
}

export function getTeamLogo(teamRef) {
  return getTeamInfo(teamRef).logo;
}

export function formatTeamDisplay(teamRef) {
  const info = getTeamInfo(teamRef);
  if (!info.name) return String(teamRef || '');
  return info.name;
}


export function getInitials(name) {
  if (!name) return '?';
  const clean = String(name).trim().replace(/^@/, '');
  const parts = clean.split(/[-_\s.]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function getAvatarGradient(name) {
  const palettes = [
    'linear-gradient(135deg, #FF5500, #B43B00)',
    'linear-gradient(135deg, #0EA5E9, #0284C7)',
    'linear-gradient(135deg, #8B5CF6, #6D28D9)',
    'linear-gradient(135deg, #10B981, #047857)',
    'linear-gradient(135deg, #F59E0B, #D97706)',
    'linear-gradient(135deg, #EC4899, #BE185D)',
    'linear-gradient(135deg, #6366F1, #4338CA)',
  ];
  let hash = 0;
  const str = String(name || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % palettes.length;
  return palettes[index];
}
