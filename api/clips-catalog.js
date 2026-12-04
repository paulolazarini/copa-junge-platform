"use strict";

const CATALOG_URL = process.env.CJ_CLIPS_CATALOG_URL
  || "https://clips.copajunge.games/api/public/catalog?season=COPA_JUNGE_7";

function disabled(res) {
  res.setHeader("Cache-Control", "no-store");
  res.status(204).end();
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Accept, If-None-Match");
  if (req.method === "OPTIONS") return disabled(res);
  if (req.method !== "GET") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(405).json({ error: "method" });
    return;
  }
  if (process.env.CJ_CLIPS_OVERLAY !== "1") return disabled(res);

  const timer = AbortSignal.timeout(3000);
  try {
    const headers = { Accept: "application/json" };
    const etagIn = req.headers["if-none-match"];
    if (etagIn) headers["If-None-Match"] = etagIn;
    const upstream = await fetch(CATALOG_URL, { headers, signal: timer });
    const etag = upstream.headers.get("etag");
    if (etag) res.setHeader("ETag", etag);
    if (upstream.status === 304) {
      res.status(304).end();
      return;
    }
    if (!upstream.ok) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.status(502).json({ error: `catalog ${upstream.status}` });
      return;
    }
    const body = await upstream.text();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=300");
    res.status(200).send(body);
  } catch {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: "catalog unavailable" });
  }
};
