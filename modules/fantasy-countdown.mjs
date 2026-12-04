const ZERO_COUNTDOWN = '00d 00h 00m 00s';

const COUNTDOWN_TARGET_IDS = [
  'fantasy-deadline',
  'fantasy-round-label',
  'fantasy-deadline-title',
  'fantasy-countdown-label',
  'fantasy-countdown',
  'fantasy-deadline-note',
  'fantasy-countdown-timer',
  'fantasy-round-deadline',
];

export function hasFantasyCountdownTargets(document) {
  return Boolean(document?.getElementById && COUNTDOWN_TARGET_IDS.every(id => document.getElementById(id)));
}

function formatRemaining(remainingMs) {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor(totalSeconds % 86400 / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = totalSeconds % 60;
  return `${String(days).padStart(2, '0')}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

export function fantasyDeadlineState(round, serverNowMs) {
  const deadlineMs = Date.parse(round?.deadline);
  if (!Number.isFinite(deadlineMs) || !Number.isFinite(serverNowMs)) {
    return {
      kind: 'unavailable',
      title: 'Prazo indisponível',
      counterLabel: 'Horário do servidor',
      countdown: ZERO_COUNTDOWN,
      detail: 'Atualize a página para consultar o horário oficial da rodada.',
      accessibleLabel: 'Horário oficial da rodada indisponível.',
    };
  }

  const remainingMs = deadlineMs - serverNowMs;
  const countdown = formatRemaining(remainingMs);
  if (round.status === 'ABERTA') {
    if (remainingMs > 0) {
      if (remainingMs <= 30 * 60 * 1000) {
        return {
          kind: 'closing-soon',
          title: 'Últimos 30 minutos',
          counterLabel: 'Fechamento em',
          countdown,
          detail: 'O mercado fecha em breve. Este é o prazo final para editar seu time.',
          accessibleLabel: `Últimos 30 minutos para editar seu time. Fechamento em ${countdown}.`,
        };
      }
      return {
        kind: 'open',
        title: 'Mercado aberto',
        counterLabel: 'Fechamento em',
        countdown,
        detail: 'Você pode editar seu time até o fechamento da rodada.',
        accessibleLabel: `Prazo para editar seu time: ${countdown}.`,
      };
    }
    return {
      kind: 'expired',
      title: 'Prazo encerrado',
      counterLabel: 'Fechamento',
      countdown: ZERO_COUNTDOWN,
      detail: 'Sincronizando o fechamento oficial com o servidor.',
      accessibleLabel: 'Prazo encerrado. Sincronizando o fechamento oficial com o servidor.',
    };
  }

  if (round.status === 'FECHADA') {
    if (remainingMs > 0) {
      return {
        kind: 'awaiting-open',
        title: 'Aguardando liberação',
        counterLabel: 'Fechamento previsto em',
        countdown,
        detail: 'A organização ainda não liberou esta rodada. Edições e negociações continuam bloqueadas.',
        accessibleLabel: `Fechamento previsto em ${countdown}. A rodada ainda não foi liberada e as edições estão bloqueadas.`,
      };
    }
    return {
      kind: 'closed',
      title: 'Mercado fechado',
      counterLabel: 'Prazo encerrado',
      countdown: ZERO_COUNTDOWN,
      detail: 'A rodada está fechada pelo servidor.',
      accessibleLabel: 'Mercado fechado pelo servidor.',
    };
  }

  if (round.status === 'EM_APURACAO') {
    return {
      kind: 'processing',
      title: 'Em apuração',
      counterLabel: 'Rodada encerrada',
      countdown: ZERO_COUNTDOWN,
      detail: 'Nenhuma alteração ou ponto provisório está disponível.',
      accessibleLabel: 'Rodada em apuração. Nenhuma alteração ou ponto provisório está disponível.',
    };
  }

  if (round.status === 'FINALIZADA') {
    return {
      kind: 'finalized',
      title: 'Rodada finalizada',
      counterLabel: 'Prazo encerrado',
      countdown: ZERO_COUNTDOWN,
      detail: 'O resultado oficial desta rodada está publicado.',
      accessibleLabel: 'Rodada finalizada. Resultado oficial publicado.',
    };
  }

  return {
    kind: 'unavailable',
    title: 'Status indisponível',
    counterLabel: 'Prazo da rodada',
    countdown: ZERO_COUNTDOWN,
    detail: 'Atualize a página para consultar o estado oficial.',
    accessibleLabel: 'Estado oficial da rodada indisponível.',
  };
}
