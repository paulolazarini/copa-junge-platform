/** Verified against the public YouTube oEmbed titles on 2026-10-19. */
(function (root) {
  const entries = Object.freeze({
    competition: Object.freeze({name:'Copa Junge 7', videoId:'HbS6aAJgMjU', title:'Hino Copa Junge 7'}),
    iagolas: Object.freeze({name:'GNUS GLADIATORS', videoId:'UPNSCIh1tnU', title:'Hino da Gnu Gladiators'}),
    jubalecsttv: Object.freeze({name:'NATUS VINTCHERE', videoId:'PjeDuAltsE0', title:'Hino da Natus Vintchêre'}),
    imb4: Object.freeze({name:'SEMXOCAH', videoId:'PQaISooHsUo', title:'Hino da SX'}),
    lbasqueira: Object.freeze({name:'PINA', videoId:'vQPJ9N3oN-8', title:'Hino PINA GAMING'}),
    daftzera: Object.freeze({name:'REFLUXO', videoId:'5pkwEwN2ZI8', title:'Hino do Refluxo'}),
  });
  function anthemFor(id, seasonKey) {
    if (seasonKey !== 'COPA_JUNGE_7') return null;
    const entry = Object.hasOwn(entries, id) ? entries[id] : null;
    return entry ? {...entry, url:`https://www.youtube.com/watch?v=${entry.videoId}`} : null;
  }
  function renderLink(id, seasonKey) {
    const entry = anthemFor(id, seasonKey);
    if (!entry) return '';
    const label = id === 'competition' ? 'Ouvir hino da CJ7' : 'Ouvir hino';
    return `<a class="portal-subnav-btn" href="${entry.url}" target="_blank" rel="noopener noreferrer" aria-label="Ouvir hino de ${entry.name} no YouTube (abre em nova aba)">${label}</a>`;
  }
  const api = Object.freeze({entries, anthemFor, renderLink});
  root.CJ7Anthems = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
