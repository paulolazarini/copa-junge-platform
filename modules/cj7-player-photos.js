(function initializeCJ7PlayerPhotos(root, factory) {
  const api = factory();
  if (root) root.CJ7PlayerPhotos = api;
  if (typeof globalThis !== 'undefined' && globalThis) globalThis.CJ7PlayerPhotos = api;
  if (typeof window !== 'undefined' && window) window.CJ7PlayerPhotos = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : null), function createCJ7PlayerPhotos() {
  const basePath = '/assets/players/cj7-user-photos';
  const entries = [
    {playerKey:'rhandreco',nickname:'rhandreco',realTeam:'NATUS VINTCHERE',steamId64:'76561198992351468',faceitId:'a2937361-bf0b-48b3-a5c4-e1f3b906ac64',nameAliases:['Rhandreco'],fileName:'navi-rhandres-3.jpg'},
    {playerKey:'leon1d4s',nickname:'LEON1D4S',realTeam:'SEMXOCAH',steamId64:'76561197986221353',faceitId:'b3028039-2d17-4a5e-a43b-506b19d7d952',nameAliases:[],fileName:'semxocah-leonzera.jpg'},
    {playerKey:'nollan9',nickname:'nollan9',realTeam:'GNUS GLADIATORS',steamId64:'76561197988174997',faceitId:'3d5b41ae-2e86-4fe3-b0ed-9769cec0d91e',nameAliases:[],fileName:'gnus-gladiators-nollan.jpg'},
    {playerKey:'bobz1k4hs',nickname:'bobz1k4hs',realTeam:'PINA',steamId64:'76561198368617314',faceitId:'1d327b74-7186-47b0-94d4-0f3a6b9bed98',nameAliases:[],fileName:'pina-gaming-bobzikahs.jpg'},
    {playerKey:'pauletovski',nickname:'Pauletovski',realTeam:'REFLUXO',steamId64:'76561198097906583',faceitId:'5554f418-e424-4727-a208-cb9b3bfbd0de',nameAliases:[],fileName:'refluxo-pauletovski.jpg'},
    {playerKey:'snoop-d0gg',nickname:'Snoop-D0gg',realTeam:'PINA',steamId64:'76561198749214505',faceitId:'ef91378b-dddc-4e1f-a5ba-79a1bffe6850',nameAliases:[],fileName:'pina-gaming-snoop-dog.jpg'},
    {playerKey:'roxu__',nickname:'Roxu__',realTeam:'LUMINOIA',steamId64:'76561198342489386',faceitId:'5412ce50-08e8-476a-ac22-89ac98d90550',nameAliases:[],fileName:'luminoia-roxu.jpg'},
    {playerKey:'tohru_sc',nickname:'tohru_sc',realTeam:'LUMINOIA',steamId64:'76561197986712351',faceitId:'01a68b16-a24d-4513-971f-9134cd620cad',nameAliases:[],fileName:'luminoia-tohru.jpg'},
    {playerKey:'iagolas',nickname:'iAgoLas',realTeam:'GNUS GLADIATORS',steamId64:'76561197975307019',faceitId:'0e0c4429-2870-4c62-a4ea-b69190b5153b',nameAliases:['iagok'],fileName:'gnus-gladiators-iago.jpg'},
    {playerKey:'polippera',nickname:'polippera',realTeam:'SEMXOCAH',steamId64:'76561198341745819',faceitId:'bb1df2af-9deb-41fa-83c4-9ae0c06fd386',nameAliases:[],fileName:'semxocah-polippo.jpg'},
    {playerKey:'lbasqueira',nickname:'LBasqueira',realTeam:'PINA',steamId64:'76561198803363468',faceitId:'282387ce-89ff-47c5-a192-8ac4d6ee6c5e',nameAliases:[],fileName:'pina-gaming-basq.jpg'},
    {playerKey:'mromanino',nickname:'Mromanino',realTeam:'REFLUXO',steamId64:'76561198386874942',faceitId:'fbff5a74-0fe2-4a04-bf7c-8efdabfa6375',nameAliases:[],fileName:'refluxo-romanino.jpg'},
    {playerKey:'dhigo92',nickname:'dhigo92',realTeam:'LUMINOIA',steamId64:'76561198287108482',faceitId:'b5074e20-1de3-4b2e-92c9-1580823d5262',nameAliases:[],fileName:'luminoia-dhigo92.jpg'},
    {playerKey:'imb4',nickname:'imb4',realTeam:'SEMXOCAH',steamId64:'76561198006845233',faceitId:'8f3e63b9-ba80-437f-a7cf-cb5554969d8f',nameAliases:[],fileName:'semxocah-imb4-2.jpg'},
    {playerKey:'jubalecsttv',nickname:'JubalecsTTV',realTeam:'NATUS VINTCHERE',steamId64:'76561198067013481',faceitId:'d98b972e-4b07-49a9-98cd-1af5177d2c9e',nameAliases:[],fileName:'navi-juba.jpg'},
    {playerKey:'daftzera',nickname:'daftzera',realTeam:'REFLUXO',steamId64:'76561197986709534',faceitId:'227222a3-8112-4135-89aa-68b2173728a6',nameAliases:[],fileName:'refluxo-daft.jpg'},
    {playerKey:'r1tzx',nickname:'R1tzx',realTeam:'GNUS GLADIATORS',steamId64:'76561199029694858',faceitId:'fa388bf4-b168-4f3b-89d4-12fc845e2b41',nameAliases:[],fileName:'gnus-gladiators-r1tz.jpg'},
    {playerKey:'l1ttle-xddd',nickname:'L1TTLE-xddd',realTeam:'NATUS VINTCHERE',steamId64:'76561198119199965',faceitId:'e2bd8811-4fee-4321-8a6a-035dee51d910',nameAliases:['rogeriN-xddd'],fileName:'navi-rogerin.jpg'},
    {playerKey:'umone1',nickname:'umone1',realTeam:'LUMINOIA',steamId64:'76561198055609459',faceitId:'f4314c0b-4b8d-4af2-b0d0-0f913bd23aac',nameAliases:[],fileName:'luminoia-umone1.jpg'},
    {playerKey:'cissuu',nickname:'Cissuu',realTeam:'GNUS GLADIATORS',steamId64:'76561198201659327',faceitId:'90c3c139-93e8-45ad-a883-f84a163229ec',nameAliases:[],fileName:'gnus-gladiators-cissu.jpg'},
    {playerKey:'jungee-',nickname:'jungee-',realTeam:'SEMXOCAH',steamId64:'76561198002148532',faceitId:'cafe1285-addc-4833-b0aa-d5a93bb9d8ce',nameAliases:['junge'],fileName:'semxocah-junge.jpg'},
    {playerKey:'caiosergioo',nickname:'caiosergioo',realTeam:'NATUS VINTCHERE',steamId64:'76561197995960688',faceitId:'5ced14e7-0a78-4b35-b1a1-20cd6a92bd8c',nameAliases:[],fileName:'navi-caiosergio.jpg'},
    {playerKey:'mwtheus',nickname:'mwtheus',realTeam:'REFLUXO',steamId64:'76561198100749499',faceitId:'d0eb4bad-79a7-41a2-b7cb-c9f42d39ffb8',nameAliases:['MT','Matheusgsr1'],fileName:'refluxo-matheus.jpg'},
    {playerKey:'pedr0bear',nickname:'pedr0bear',realTeam:'REFLUXO',steamId64:'76561197986378536',faceitId:'72e8945a-7488-4544-91e0-85286f29b25c',nameAliases:[],fileName:'refluxo-pedrob.jpg'},
    {playerKey:'kgadoo',nickname:'KgAdOo',realTeam:'GNUS GLADIATORS',steamId64:'76561199549115679',faceitId:'d20ade98-dc32-4522-8494-6fb18c9b683f',nameAliases:[],fileName:'gnus-gladiator-kagado.jpg'},
    {playerKey:'zorkk',nickname:'zorKk',realTeam:'NATUS VINTCHERE',steamId64:'76561198268005846',faceitId:'96e39c6f-0b9c-455d-9890-7926d4cc84c2',nameAliases:['zzorkkk'],fileName:'navi-zork.jpg'},
    {playerKey:'medzr',nickname:'MedzR',realTeam:'SEMXOCAH',steamId64:'76561198020134748',faceitId:'6cdc12dc-beb1-4c9d-95f3-84c193f844cb',nameAliases:[],fileName:'semxocah-medz.jpg'},
    {playerKey:'leo1800',nickname:'Leo1800',realTeam:'LUMINOIA',steamId64:'76561198049443654',faceitId:'b254f7a7-ad84-49e1-ac8e-4d8bf86e9b4b',nameAliases:['Léo'],fileName:'luminoia-leo1800.jpg'},
    {playerKey:'snalpinha',nickname:'SnalpinhA',realTeam:'PINA',steamId64:'76561198097597208',faceitId:'c4ece52b-9f2f-4160-9022-db76b0025896',nameAliases:[],fileName:'pina-gaming-snalpinha.jpg'},
    {playerKey:'_hotz',nickname:'_hoTz',realTeam:'PINA',steamId64:'76561198050938067',faceitId:'a5d43fc4-5f60-4202-8023-8067e3da5c3b',nameAliases:[],fileName:'pina-gaming-hotz.jpg'}
  ];

  const normalizeName = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
  const normalizeId = value => String(value || '').trim().toLocaleLowerCase('en-US');
  const normalizeTeam = value => {
    const team = normalizeName(value).replace(/[^a-z0-9]/g, '');
    if (team.includes('natus') || team.includes('vintchere') || team.includes('jubalecs')) return 'natusvintchere';
    if (team.includes('gnus') || team.includes('gladiator') || team.includes('iagolas')) return 'gnusgladiators';
    if (team.includes('semxocah') || team.includes('imb4')) return 'semxocah';
    if (team.includes('refluxo') || team.includes('daftzera')) return 'refluxo';
    if (team.includes('pina') || team.includes('lbasqueira')) return 'pina';
    if (team.includes('luminoia') || team.includes('umone1')) return 'luminoia';
    return team;
  };
  const byPlayerKey = new Map();
  const byIdentityId = new Map();
  const byName = new Map();

  for (const entry of entries) {
    byPlayerKey.set(normalizeId(entry.playerKey), entry);
    for (const id of [entry.steamId64, entry.faceitId]) {
      const key = normalizeId(id);
      if (byIdentityId.has(key)) throw new Error('CJ7 photo identity is not unique.');
      byIdentityId.set(key, entry);
    }
    for (const name of [entry.nickname, ...entry.nameAliases]) {
      const key = normalizeName(name);
      const previous = byName.get(key);
      if (previous && previous.playerKey !== entry.playerKey) throw new Error('CJ7 photo nickname is not unique.');
      byName.set(key, entry);
    }
  }

  const teamFrom = player => {
    if (typeof player.real_team === 'string') return player.real_team;
    if (typeof player.realTeam === 'string') return player.realTeam;
    if (typeof player.teamName === 'string') return player.teamName;
    if (player.team && typeof player.team === 'object') return player.team.name || '';
    return typeof player.team === 'string' ? player.team : '';
  };
  const matchesTeam = (entry, player) => {
    const team = teamFrom(player);
    return !team || normalizeTeam(team) === normalizeTeam(entry.realTeam);
  };

  function resolveEntry(player) {
    if (typeof player === 'string') {
      return byPlayerKey.get(normalizeId(player)) || byIdentityId.get(normalizeId(player)) || byName.get(normalizeName(player)) || null;
    }
    if (!player || typeof player !== 'object') return null;

    const playerKey = player.player_key || player.playerKey || player.key;
    if (playerKey) {
      const entry = byPlayerKey.get(normalizeId(playerKey));
      if (entry) return matchesTeam(entry, player) ? entry : null;
    }

    for (const id of [player.steamId64, player.steam64, player.steamId, player.faceitId, player.faceit_id, player.id, player.playerId]) {
      const entry = byIdentityId.get(normalizeId(id));
      if (entry) return matchesTeam(entry, player) ? entry : null;
    }

    for (const name of [player.nickname, player.name, player.displayName, player.playerName, player.playerId]) {
      const entry = byName.get(normalizeName(name));
      if (entry) return matchesTeam(entry, player) ? entry : null;
    }
    return null;
  }

  const variantsFor = entry => {
    const stem = entry.fileName.replace(/\.jpe?g$/i, '');
    return {
      thumbnailSrc: `${basePath}/${stem}-96.jpg`,
      mediumSrc: `${basePath}/${stem}-256.jpg`,
      src: `${basePath}/${stem}-256.jpg`,
      srcSet: `${basePath}/${stem}-96.jpg 96w, ${basePath}/${stem}-256.jpg 256w`
    };
  };
  const publicEntries = Object.freeze(entries.map(entry => Object.freeze({
    ...entry,
    ...variantsFor(entry)
  })));

  return Object.freeze({
    entries: publicEntries,
    resolveEntry,
    getCJ7PlayerPhoto(player) {
      const entry = resolveEntry(player);
      return entry ? variantsFor(entry).src : null;
    },
    getCJ7PlayerThumbnail(player) {
      const entry = resolveEntry(player);
      return entry ? variantsFor(entry).thumbnailSrc : null;
    },
    getCJ7PlayerPhotoSrcSet(player) {
      const entry = resolveEntry(player);
      return entry ? variantsFor(entry).srcSet : null;
    },
    getCJ7PlayerPhotoSources(player) {
      const entry = resolveEntry(player);
      if (!entry) return null;
      const variants = variantsFor(entry);
      return Object.freeze({...variants, src:variants.thumbnailSrc});
    }
  });
});
