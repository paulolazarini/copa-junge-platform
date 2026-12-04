"use strict";

const crypto = require("crypto");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://ofutztjbepyurgcvhegn.supabase.co";
const CLOUDFLARE_BASE = "https://clutch-board-cs2.pages.dev";

function sameSecret(given) {
  const expected = String(process.env.RATING_LEO_INGEST_SECRET || "");
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(expected, "utf8").digest();
  const b = crypto.createHash("sha256").update(String(given || ""), "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

function serviceKey() {
  return String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "").trim();
}

async function handleSync(req, res, key) {
  try {
    const [seedRes, detailsRes] = await Promise.all([
      fetch(`${CLOUDFLARE_BASE}/seed.json`, { headers: { Accept: "application/json" } }),
      fetch(`${CLOUDFLARE_BASE}/assets/data/details58.json`, { headers: { Accept: "application/json" } }).catch(() => null),
    ]);

    if (!seedRes.ok) {
      res.status(502).json({ ok: false, error: `Falha ao buscar seed no Cloudflare Pages: HTTP ${seedRes.status}` });
      return;
    }

    const seed = await seedRes.json();
    const details = detailsRes && detailsRes.ok ? await detailsRes.json().catch(() => []) : [];
    if (!Array.isArray(seed) || seed.length === 0) {
      res.status(502).json({ ok: false, error: "Seed do Cloudflare vazio ou inválido." });
      return;
    }

    const detailsBySource = new Map();
    if (Array.isArray(details)) {
      for (const d of details) {
        if (d?.sourceFile) detailsBySource.set(d.sourceFile, d);
      }
    }

    let synced = 0;
    const errors = [];
    for (const s of seed) {
      const d = detailsBySource.get(s.sourceFile) || null;
      try {
        const rpcRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sitestats_ingest`, {
          method: "POST",
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            payload: {
              schema: "sitestats-map-v58",
              seed: s,
              details: d,
            },
          }),
        });
        if (rpcRes.ok) synced++;
        else {
          const t = await rpcRes.text();
          errors.push({ sourceFile: s.sourceFile, status: rpcRes.status, error: t.slice(0, 100) });
        }
      } catch (err) {
        errors.push({ sourceFile: s.sourceFile, error: err.message });
      }
    }

    res.status(200).json({
      ok: true,
      action: "sync",
      total: seed.length,
      synced,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || "Erro interno de sincronização." });
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const isSync = url.searchParams.get("action") === "sync" || url.searchParams.get("sync") === "true";

  const key = serviceKey();
  if (!key) {
    res.status(500).json({ ok: false, error: "Serviço sem chave Supabase." });
    return;
  }

  // 1. Sincronização direta de clutch-board-cs2.pages.dev para Supabase
  if (isSync) {
    await handleSync(req, res, key);
    return;
  }

  // 2. Ingest manual via POST com secret
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Use POST ou ?action=sync." });
    return;
  }

  const { parseIngest } = await import("../src/lib/rating-leo/aggregate.mjs");
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const parsed = parseIngest(body);
  if (!parsed.ok) {
    res.status(400).json(parsed);
    return;
  }
  const header = req.headers["x-rating-leo-secret"];
  if (!sameSecret(Array.isArray(header) ? "" : header)) {
    res.status(401).json({ ok: false, error: "Não autorizado." });
    return;
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sitestats_ingest`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ payload: { schema: "sitestats-map-v58", seed: parsed.seed, details: parsed.details } }),
    });
    if (!response.ok) {
      res.status(502).json({ ok: false, error: "O banco ainda não gravou este mapa." });
      return;
    }
    const saved = await response.json();
    res.status(200).json({ ok: true, sourceFile: saved?.sourceFile || parsed.sourceFile });
  } catch {
    res.status(502).json({ ok: false, error: "Sem resposta do banco." });
  }
};
