import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const CLOUDFLARE_BASE = 'https://clutch-board-cs2.pages.dev';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ofutztjbepyurgcvhegn.supabase.co';
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '').trim();

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} de ${url}`);
  return res.json();
}

export async function syncRatingLeoData({ ingestRemote = true } = {}) {
  console.log('[sync-rating-leo] Buscando dados compilados em clutch-board-cs2.pages.dev...');
  const [seed, details] = await Promise.all([
    fetchJson(`${CLOUDFLARE_BASE}/seed.json`),
    fetchJson(`${CLOUDFLARE_BASE}/assets/data/details58.json`).catch(() => []),
  ]);

  if (!Array.isArray(seed) || seed.length === 0) {
    throw new Error('Seed recebido vazio ou inválido.');
  }

  const detailsBySource = new Map();
  if (Array.isArray(details)) {
    for (const d of details) {
      if (d?.sourceFile) detailsBySource.set(d.sourceFile, d);
    }
  }

  // 1. Atualiza seed local estático
  const seedPath = join(root, 'public/data/rating-leo-seed.json');
  await writeFile(seedPath, JSON.stringify(seed, null, 2) + '\n', 'utf8');
  console.log(`[sync-rating-leo] Local atualizado: ${seed.length} mapas gravados em ${seedPath}`);

  // 2. Se houver chave do Supabase, faz ingest no banco
  let ingested = 0;
  if (ingestRemote && SERVICE_KEY) {
    console.log(`[sync-rating-leo] Sincronizando ${seed.length} mapas com Supabase (${SUPABASE_URL})...`);
    for (const s of seed) {
      const d = detailsBySource.get(s.sourceFile) || null;
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sitestats_ingest`, {
          method: 'POST',
          headers: {
            apikey: SERVICE_KEY,
            Authorization: `Bearer ${SERVICE_KEY}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            payload: {
              schema: 'sitestats-map-v58',
              seed: s,
              details: d,
            },
          }),
        });
        if (res.ok) ingested += 1;
        else {
          const err = await res.text();
          console.warn(`[sync-rating-leo] Falha ao ingerir ${s.sourceFile}: ${err}`);
        }
      } catch (err) {
        console.warn(`[sync-rating-leo] Erro de rede ao ingerir ${s.sourceFile}:`, err.message);
      }
    }
    console.log(`[sync-rating-leo] Ingestão concluída: ${ingested}/${seed.length} mapas gravados no Supabase.`);
  } else if (!SERVICE_KEY) {
    console.log('[sync-rating-leo] SUPABASE_SERVICE_ROLE_KEY ausente; pulando ingestão remota direta no script local.');
  }

  return { total: seed.length, ingested };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  syncRatingLeoData()
    .then((result) => console.log('[sync-rating-leo] Concluído com sucesso:', result))
    .catch((err) => {
      console.error('[sync-rating-leo] Erro na sincronização:', err);
      process.exit(1);
    });
}
