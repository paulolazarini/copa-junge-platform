/**
 * Porta de CJPortalLoading (modules/portal-header.js): contador global com
 * grace period de 160ms no stop. O legado manipulava o DOM diretamente; a
 * porta emite os mesmos eventos públicos (cj7:loading-start / cj7:loading-stop)
 * e o PortalHeader aplica .is-loading / body.is-fetching / main[aria-busy].
 * window.CJPortalLoading é republicado pelo PortalHeader (contrato do legado).
 */

let activeLoadingCount = 0;
let loadingStopTimer: ReturnType<typeof setTimeout> | null = null;

function dispatchLoadingEvent(name: 'cj7:loading-start' | 'cj7:loading-stop', label = ''): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(name, name === 'cj7:loading-start' ? { detail: { label } } : {}));
  } catch { /* noop */ }
}

export const CJPortalLoading = {
  start(label = ''): void {
    if (typeof document === 'undefined') return;
    if (loadingStopTimer) {
      clearTimeout(loadingStopTimer);
      loadingStopTimer = null;
    }
    activeLoadingCount++;
    dispatchLoadingEvent('cj7:loading-start', label);
  },
  stop(): void {
    if (typeof document === 'undefined') return;
    activeLoadingCount = Math.max(0, activeLoadingCount - 1);
    if (activeLoadingCount === 0) {
      if (loadingStopTimer) clearTimeout(loadingStopTimer);
      loadingStopTimer = setTimeout(() => {
        loadingStopTimer = null;
        if (activeLoadingCount === 0) dispatchLoadingEvent('cj7:loading-stop');
      }, 160);
    }
  },
  async wrap<T>(promise: Promise<T>, label = ''): Promise<T> {
    CJPortalLoading.start(label);
    try {
      return await promise;
    } finally {
      CJPortalLoading.stop();
    }
  },
};
