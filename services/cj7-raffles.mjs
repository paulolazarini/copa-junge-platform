import {AUTH_SESSION_KEY, isPublicSupabaseApiKey, readSession, sessionFetch} from './auth-session.js';
import {validateConfig} from './fantasy.js';

export {validateConfig};

export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'}).format(num);
}

export function formatDrawDate(dateString) {
  if (!dateString) return 'Data a definir';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return 'Data a definir';
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo'
    }).format(d) + ' · Brasília';
  } catch {
    return 'Data a definir';
  }
}

export function formatNumberLabel(number, total = 100) {
  const digits = total >= 100 ? 3 : 2;
  return String(number).padStart(digits, '0');
}

export function buildWhatsAppShareUrl(raffle, freeCount = null) {
  const url = `${typeof window !== 'undefined' && window.location ? window.location.origin : 'https://copajunge.games'}/rifas?id=${raffle.id}`;
  const price = raffle.price_per_number > 0 ? formatCurrency(raffle.price_per_number) : 'Grátis';
  const remaining = freeCount !== null ? `\nRestam ${freeCount} números livres!` : '';
  const text = `🎟️ *Rifa Copa Junge — ${raffle.title}*\n\n` +
    `🏆 *Prêmio:* ${raffle.prize}\n` +
    `💰 *Valor por número:* ${price}\n` +
    `📍 *Sorteio:* ${raffle.draw_location} (${formatDrawDate(raffle.draw_date)})${remaining}\n\n` +
    `👉 Escolha seu número e participe: ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Algoritmo com Rejection Sampling para zero viés de módulo (zero modulo bias).
 * Garante distribuição estritamente uniforme entre 1 e totalNumbers.
 */
export function drawRandomNumberUnbiased(totalNumbers, getRandomBytes = len => {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return crypto.getRandomValues(new Uint8Array(len));
  }
  const {randomBytes} = globalThis.nodeCrypto || {};
  if (randomBytes) return randomBytes(len);
  throw new Error('Criptografia segura indisponível para sorteio.');
}) {
  if (!totalNumbers || totalNumbers < 1) throw new Error('totalNumbers deve ser >= 1');
  const n = BigInt(totalNumbers);
  const two32 = 4294967296n;
  const maxUnbiased = two32 - (two32 % n);

  while (true) {
    const bytes = getRandomBytes(4);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const rawVal = BigInt(view.getUint32(0, false));
    if (rawVal < maxUnbiased) {
      return Number(1n + (rawVal % n));
    }
  }
}

export function calculateSalesProgress(confirmedCount, total) {
  if (!total || total <= 0) return {percent: 0, label: '0%'};
  const pct = Math.min(100, Math.round(((confirmedCount || 0) / total) * 100));
  return {
    percent: pct,
    label: `${pct}%`,
    text: `${confirmedCount || 0}/${total} confirmados`
  };
}

export function createRafflesClient(config, options = {}) {
  const origin = options.origin || (typeof location !== 'undefined' ? location.origin : config.url);
  config = validateConfig(config, origin);
  const rawRequest = options.fetch || globalThis.fetch.bind(globalThis);
  const session = options.session || (() => readSession(globalThis.localStorage, {refresh: false}));

  async function rpc(name, args = {}) {
    const token = session()?.access_token;
    const isPublicRead = ['cj7_raffle_get', 'cj7_raffle_list'].includes(name);
    if (!isPublicRead && !token) {
      throw new Error('Entre com sua conta Copa Junge para continuar.');
    }

    const headers = {
      'Content-Type': 'application/json',
      apikey: config.publishableKey,
      Authorization: `Bearer ${token || config.publishableKey}`
    };

    let response;
    try {
      response = await sessionFetch(
        `${config.url}/rest/v1/rpc/${name}`,
        {
          method: 'POST',
          cache: 'no-store',
          headers,
          body: JSON.stringify(args),
          signal: AbortSignal.timeout(15000)
        },
        rawRequest,
        {config}
      );
    } catch {
      throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || data.error_description || data.hint || 'Operação indisponível no momento.');
    }
    return data;
  }

  async function uploadImage(file, userId) {
    const token = session()?.access_token;
    if (!token || !userId) throw new Error('Entre para enviar a imagem do prêmio.');

    const ext = (file.name.split('.').pop() || 'png').toLowerCase();
    const allowed = ['jpg', 'jpeg', 'png', 'webp'];
    if (!allowed.includes(ext)) {
      throw new Error('Formato inválido. Use JPG, PNG ou WEBP.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('A imagem deve ter no máximo 5 MB.');
    }

    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const url = `${config.url}/storage/v1/object/raffle-images/${path}`;

    const res = await rawRequest(url, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': file.type || 'image/png'
      },
      body: file
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Falha no upload da imagem.');
    }

    return `${config.url}/storage/v1/object/public/raffle-images/${path}`;
  }

  return {
    list: (filter = 'all') => rpc('cj7_raffle_list', {p_filter: filter}),
    get: id => rpc('cj7_raffle_get', {p_raffle_id: id}),
    create: payload => rpc('cj7_raffle_create', {p_payload: payload}),
    reserve: (raffleId, numbers) => rpc('cj7_raffle_reserve_numbers', {p_raffle_id: raffleId, p_numbers: numbers}),
    manualAssign: (raffleId, numbers, manualNick, isConfirmed = true) =>
      rpc('cj7_raffle_manual_assign', {
        p_raffle_id: raffleId,
        p_numbers: numbers,
        p_manual_nick: manualNick,
        p_is_confirmed: isConfirmed
      }),
    confirm: (raffleId, numbers) => rpc('cj7_raffle_confirm_numbers', {p_raffle_id: raffleId, p_numbers: numbers}),
    release: (raffleId, numbers) => rpc('cj7_raffle_release_numbers', {p_raffle_id: raffleId, p_numbers: numbers}),
    updateDetails: (raffleId, payload) => rpc('cj7_raffle_update_details', {p_raffle_id: raffleId, p_payload: payload}),
    drawWinner: (raffleId, justification = null) =>
      rpc('cj7_raffle_draw_winner', {p_raffle_id: raffleId, p_justification: justification}),
    uploadImage
  };
}

export async function loadRafflesClient() {
  const local = typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  let response;
  try {
    response = await fetch(local ? '/rifas/config.local.json' : '/rifas/config.json', {cache: 'no-store'});
  } catch {
    response = null;
  }

  if (!response || !response.ok) {
    // Tenta fallback com config da apostuca/fantasy caso config.json de rifas ainda não exista na rota local
    const fallbackRes = await fetch(local ? '/apostuca/config.local.json' : '/apostuca/config.json', {cache: 'no-store'});
    if (!fallbackRes.ok) throw new Error('Configuração das rifas indisponível.');
    const input = await fallbackRes.json();
    const config = validateConfig(input, location.origin);
    globalThis.CJ7SupabaseConfig = config;
    return createRafflesClient(config);
  }

  const input = await response.json();
  const config = validateConfig(input, location.origin);
  globalThis.CJ7SupabaseConfig = config;
  return createRafflesClient(config);
}

/**
 * In-memory test store to simulate the DB RPCs for client unit tests without hitting network.
 */
export function createInMemoryRafflesStore(initialData = {}) {
  const raffles = new Map(initialData.raffles || []);
  const raffleNumbers = new Map(initialData.numbers || []); // key: `${raffle_id}_${number}`

  return {
    async create(creatorId, username, payload) {
      const id = payload.id || `raf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const total = payload.total_numbers;
      const raffle = {
        id,
        creator_id: creatorId,
        creator_username: username,
        title: payload.title,
        prize: payload.prize,
        cause: payload.cause || null,
        description: payload.description,
        pix_key: payload.pix_key,
        pix_beneficiary_name: payload.pix_beneficiary_name,
        contact_info: payload.contact_info,
        draw_location: payload.draw_location || 'Ao vivo no Discord',
        image_url: payload.image_url || null,
        price_per_number: payload.price_per_number,
        total_numbers: total,
        draw_date: payload.draw_date || null,
        status: 'active',
        change_log: [],
        winning_number: null,
        winner_user_id: null,
        winner_username: null,
        draw_result: null,
        draw_history: [],
        created_at: new Date().toISOString()
      };
      raffles.set(id, raffle);
      for (let i = 1; i <= total; i++) {
        raffleNumbers.set(`${id}_${i}`, {
          raffle_id: id,
          number: i,
          status: 'free',
          user_id: null,
          username: null,
          is_manual: false
        });
      }
      return raffle;
    },

    async reserve(raffleId, numbers, userId, username) {
      const raffle = raffles.get(raffleId);
      if (!raffle || raffle.status !== 'active') throw new Error('Rifa não aberta');
      for (const num of numbers) {
        const item = raffleNumbers.get(`${raffleId}_${num}`);
        if (!item || item.status !== 'free') {
          throw new Error(`NUMBERS_ALREADY_TAKEN: ${num}`);
        }
      }
      for (const num of numbers) {
        const item = raffleNumbers.get(`${raffleId}_${num}`);
        item.status = 'reserved';
        item.user_id = userId;
        item.username = username;
      }
      return {success: true, reserved_numbers: numbers};
    },

    async manualAssign(raffleId, numbers, manualNick, isConfirmed, creatorId) {
      const raffle = raffles.get(raffleId);
      if (!raffle || raffle.creator_id !== creatorId) throw new Error('Apenas o criador pode lançar manualmente');
      for (const num of numbers) {
        const item = raffleNumbers.get(`${raffleId}_${num}`);
        if (!item) throw new Error(`Número inválido: ${num}`);
        item.status = isConfirmed ? 'confirmed' : 'reserved';
        item.username = manualNick;
        item.is_manual = true;
        item.user_id = null;
      }
      return {success: true, assigned_numbers: numbers};
    },

    async confirm(raffleId, numbers, creatorId) {
      const raffle = raffles.get(raffleId);
      if (!raffle || raffle.creator_id !== creatorId) throw new Error('Apenas o criador pode confirmar');
      for (const num of numbers) {
        const item = raffleNumbers.get(`${raffleId}_${num}`);
        if (item && item.status === 'reserved') {
          item.status = 'confirmed';
        }
      }
      return {success: true, confirmed_numbers: numbers};
    },

    async release(raffleId, numbers, requesterId) {
      const raffle = raffles.get(raffleId);
      if (!raffle) throw new Error('Rifa não encontrada');
      const isCreator = raffle.creator_id === requesterId;
      for (const num of numbers) {
        const item = raffleNumbers.get(`${raffleId}_${num}`);
        if (!item) continue;
        if (isCreator || (item.user_id === requesterId && item.status === 'reserved')) {
          item.status = 'free';
          item.user_id = null;
          item.username = null;
          item.is_manual = false;
        }
      }
      return {success: true, released_numbers: numbers};
    },

    async updateDetails(raffleId, payload, creatorId) {
      const raffle = raffles.get(raffleId);
      if (!raffle || raffle.creator_id !== creatorId) throw new Error('Apenas o criador pode editar');
      if (payload.total_numbers && payload.total_numbers !== raffle.total_numbers) {
        throw new Error('A quantidade de números de uma rifa não pode ser alterada após a sua criação.');
      }
      if (payload.draw_date && payload.draw_date !== raffle.draw_date) {
        raffle.change_log.push({
          field: 'draw_date',
          old_value: raffle.draw_date,
          new_value: payload.draw_date,
          timestamp: new Date().toISOString()
        });
        raffle.draw_date = payload.draw_date;
      }
      if (payload.title) raffle.title = payload.title;
      if (payload.prize) raffle.prize = payload.prize;
      return raffle;
    },

    async drawWinner(raffleId, creatorId, justification = null) {
      const raffle = raffles.get(raffleId);
      if (!raffle || raffle.creator_id !== creatorId) throw new Error('Apenas o criador pode sortear');
      const winningNumber = drawRandomNumberUnbiased(raffle.total_numbers);
      const item = raffleNumbers.get(`${raffleId}_${winningNumber}`);
      const round = raffle.draw_history.length + 1;

      if (item.status === 'free') {
        const record = {
          round,
          drawn_at: new Date().toISOString(),
          winning_number: winningNumber,
          outcome: 'unclaimed',
          reason: justification || `Número ${winningNumber} estava livre`,
          total_numbers_pool: raffle.total_numbers
        };
        raffle.draw_history.push(record);
        raffle.winning_number = winningNumber;
        return record;
      } else {
        const record = {
          round,
          drawn_at: new Date().toISOString(),
          winning_number: winningNumber,
          outcome: 'claimed',
          winner_username: item.username,
          winner_user_id: item.user_id,
          reason: justification || `Vencedor confirmado na rodada ${round}`,
          total_numbers_pool: raffle.total_numbers
        };
        raffle.draw_history.push(record);
        raffle.winning_number = winningNumber;
        raffle.winner_username = item.username;
        raffle.winner_user_id = item.user_id;
        raffle.status = 'finished';
        raffle.draw_result = record;
        return record;
      }
    },

    async get(raffleId) {
      const raffle = raffles.get(raffleId);
      if (!raffle) return null;
      const numbers = [];
      let free = 0, reserved = 0, confirmed = 0;
      for (let i = 1; i <= raffle.total_numbers; i++) {
        const item = raffleNumbers.get(`${raffleId}_${i}`) || {number: i, status: 'free'};
        if (item.status === 'free') free++;
        else if (item.status === 'reserved') reserved++;
        else if (item.status === 'confirmed') confirmed++;
        numbers.push(item);
      }
      return {...raffle, numbers, free_count: free, reserved_count: reserved, confirmed_count: confirmed};
    }
  };
}
