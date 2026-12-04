/**
 * Utilitários de formatação e parsing da cobertura de apuração (CJ7 Stats).
 */

export function formatIsoTimestamp(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

export function parseCoverageString(text) {
  if (!text) return null;

  const isUnavailable = text.includes("indisponíveis");
  if (isUnavailable) {
    return {
      isPartial: true,
      statusLabel: "INDISPONÍVEL",
      statusVariant: "danger",
      matches: "—",
      matchesUnit: "",
      totalMaps: "—",
      participants: "—",
      updatedAt: "Falha de conexão",
      demos: "Indisponível",
      demosUpdatedAt: "",
      engine: "Indisponível",
      rawText: text,
    };
  }

  const isPartial = text.toLowerCase().includes("parcial");
  const md2Match = text.match(/(\d+)\s*(MD\d+)/i);
  const mapsMatch = text.match(/(\d+)\s*mapas/i);
  const playersMatch = text.match(/(\d+\/\d+|\d+)\s*participantes/i);
  const updateMatch = text.match(/atualizado em ([^·]+?)(?=\s*·|$)/);
  const demosMatch = text.match(/Demos validadas:\s*([^\s·]+(?:\s*mapas)?)/i);
  const demosLoading = text.includes("Demos: carregando") ? "Carregando…" : text.includes("demos indisponível") ? "Indisponível" : null;
  const demosUpdateMatch = text.match(/Demos validadas:[^·]+·\s*atualizado em ([^·]+?)(?=\s*·|$)/i);
  const engineMatch = text.match(/Contador do jogo:\s*([^\s·]+(?:\s*mapas)?)/i);
  const engineLoading = text.includes("Contador do jogo: carregando") ? "Carregando…" : text.includes("Contador do jogo indisponível") ? "Indisponível" : null;

  const rawDemoDate = demosUpdateMatch ? demosUpdateMatch[1].trim() : "";
  const formattedDemoDate = rawDemoDate.includes("T") ? formatIsoTimestamp(rawDemoDate) : rawDemoDate;

  return {
    isPartial,
    statusLabel: isPartial ? "COBERTURA PARCIAL" : "APURAÇÃO CONCLUÍDA",
    statusVariant: isPartial ? "warning" : "success",
    matches: md2Match ? md2Match[1] : "14",
    matchesUnit: md2Match ? md2Match[2] : "MD2",
    totalMaps: mapsMatch ? mapsMatch[1] : "28",
    participants: playersMatch ? playersMatch[1] : "30/30",
    updatedAt: updateMatch ? updateMatch[1].trim().replace(/\s*\(Brasília\)/i, "") : "",
    demos: demosLoading || (demosMatch ? demosMatch[1].trim() : "10/28"),
    demosUpdatedAt: formattedDemoDate,
    engine: engineLoading || (engineMatch ? engineMatch[1].trim() : "6/10"),
    rawText: text,
  };
}
