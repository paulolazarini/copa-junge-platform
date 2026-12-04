/** Only the effective, resolved portal selection may display edition sponsors. */
export function shouldShowCJ7Sponsors(season) {
  return season?.key === 'COPA_JUNGE_7' && season?.type === 'tournament';
}

export function syncCJ7Sponsors(season, doc = document) {
  let footer = doc.getElementById('cj7-sponsors');
  if (!shouldShowCJ7Sponsors(season)) {
    if (footer) footer.hidden = true;
    return;
  }
  if (!footer) {
    const style = doc.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/styles/cj7-sponsors.css';
    doc.head.append(style);
    footer = doc.createElement('footer');
    footer.id = 'cj7-sponsors';
    footer.className = 'cj7-sponsors-footer';
    footer.setAttribute('aria-labelledby', 'cj7-sponsors-title');
    footer.innerHTML = `<div class="shell">
      <h2 id="cj7-sponsors-title">Patrocinadores <span>· Copa Junge 7</span></h2>
      <ul class="cj7-sponsors-list" aria-label="Patrocinadores da Copa Junge 7">
        <li><img src="/assets/sponsors/cj7/clans-branco.png" alt="ClansBR" width="480" height="125" loading="lazy" decoding="async"></li>
        <li><img src="/assets/sponsors/cj7/flabicar-verde.png" alt="Flabicar Veículos" width="480" height="150" loading="lazy" decoding="async"></li>
      </ul>
    </div>`;
    doc.body.append(footer);
  }
  footer.hidden = false;
}
