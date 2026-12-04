import { hallOfFamePlayerName, loadHistoryData } from '../services/copa-history.js';
import { statsRows as cj7StatsRows } from '../services/cj7-stats.mjs';

const FACEIT_ID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const STEAM_ID64 = /^7656119\d{10}$/;

const STAT_FIELDS = [
  ['matchesPlayed', 'Partidas', value => String(value)],
  ['mapsPlayed', 'Mapas', value => String(value)],
  ['wins', 'Vitórias', value => String(value)],
  ['losses', 'Derrotas', value => String(value)],
  ['winRate', 'Win rate', value => `${value.toFixed(1)}%`],
  ['rating', 'Rating', value => value.toFixed(2)],
  ['killsTotal', 'Kills', value => String(value)],
  ['deathsTotal', 'Deaths', value => String(value)],
  ['kd', 'K/D', value => value.toFixed(2)],
  ['adr', 'ADR', value => value.toFixed(1)],
  ['headshotPercentage', 'Headshots', value => `${value.toFixed(1)}%`],
];

const nameKey = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase('pt-BR');

const exactNameKey = value => String(value || '')
  .normalize('NFC')
  .trim()
  .toLocaleLowerCase('pt-BR');

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function validateIdentityRegistry(registry) {
  if (!registry || !Array.isArray(registry.identities) || !Array.isArray(registry.rosters)) {
    throw new Error('O registro de identidades do diretório está incompleto.');
  }

  const profilesById = new Map();
  const faceitIdentityIds = new Map();
  const steamIdentityIds = new Map();
  const legacyIdentityIds = new Map();

  for (const identity of registry.identities) {
    if (!identity || typeof identity.id !== 'string' || !identity.id.trim()) {
      throw new Error('Cada identidade precisa de um ID interno string.');
    }
    if (profilesById.has(identity.id)) throw new Error(`ID de perfil duplicado: ${identity.id}`);

    if (identity.steamId64 !== null && identity.steamId64 !== undefined) {
      if (typeof identity.steamId64 !== 'string' || !STEAM_ID64.test(identity.steamId64)) {
        throw new Error(`SteamID64 inválida no perfil ${identity.id}; use uma string de 17 dígitos.`);
      }
      if (steamIdentityIds.has(identity.steamId64)) {
        throw new Error(`SteamID64 duplicada: ${identity.steamId64}`);
      }
      if (identity.id !== identity.steamId64) {
        throw new Error(`O ID principal do perfil confirmado deve ser sua SteamID64: ${identity.id}`);
      }
      steamIdentityIds.set(identity.steamId64, identity.id);
    }

    for (const faceitId of identity.faceitIds || []) {
      if (typeof faceitId !== 'string' || !FACEIT_ID.test(faceitId)) {
        throw new Error(`FACEIT ID inválido no perfil ${identity.id}.`);
      }
      if (faceitIdentityIds.has(faceitId) && faceitIdentityIds.get(faceitId) !== identity.id) {
        throw new Error(`FACEIT ID vinculado a mais de um perfil: ${faceitId}`);
      }
      faceitIdentityIds.set(faceitId, identity.id);
    }

    for (const legacyId of identity.legacyIds || []) {
      if (typeof legacyId !== 'string' || !legacyId.trim()) {
        throw new Error(`ID legado inválido no perfil ${identity.id}.`);
      }
      if (legacyIdentityIds.has(legacyId) && legacyIdentityIds.get(legacyId) !== identity.id) {
        throw new Error(`ID legado vinculado a mais de um perfil: ${legacyId}`);
      }
      legacyIdentityIds.set(legacyId, identity.id);
    }

    profilesById.set(identity.id, identity);
  }

  for (const [legacyId, identityId] of legacyIdentityIds) {
    if (profilesById.has(legacyId) && legacyId !== identityId) {
      throw new Error(`ID legado conflita com uma identidade ativa: ${legacyId}`);
    }
  }

  const rosterBindings = new Map();
  for (const roster of registry.rosters) {
    if (!roster || typeof roster.editionId !== 'string' || typeof roster.teamId !== 'string' || !Array.isArray(roster.memberIds)) {
      throw new Error('Há um vínculo de elenco inválido no registro de identidades.');
    }
    const key = `${roster.editionId}/${roster.teamId}`;
    if (rosterBindings.has(key)) throw new Error(`Vínculo de elenco duplicado: ${key}`);
    for (const identityId of roster.memberIds) {
      if (!profilesById.has(identityId)) throw new Error(`Elenco referencia identidade inexistente: ${identityId}`);
    }
    if (roster.captainId && !profilesById.has(roster.captainId)) {
      throw new Error(`Elenco referencia capitão inexistente: ${roster.captainId}`);
    }
    rosterBindings.set(key, roster);
  }

  const awardBindings = new Map();
  for (const award of registry.awardBindings || []) {
    if (!award || !['title', 'runner-up'].includes(award.type) || !Array.isArray(award.memberIds)) {
      throw new Error('Há um vínculo de título inválido no registro de identidades.');
    }
    const key = `${award.editionId}/${award.type}`;
    if (awardBindings.has(key)) throw new Error(`Vínculo de premiação duplicado: ${key}`);
    for (const identityId of award.memberIds) {
      if (!profilesById.has(identityId)) throw new Error(`Premiação referencia identidade inexistente: ${identityId}`);
    }
    awardBindings.set(key, award);
  }

  return { profilesById, faceitIdentityIds, steamIdentityIds, legacyIdentityIds, rosterBindings, awardBindings };
}

function createProfile(identity) {
  const steamId64 = identity?.steamId64 ?? null;
  return {
    id: identity.id,
    nickname: String(identity.displayName || 'Jogador'),
    steamId64,
    identityStatus: steamId64 ? 'steam-confirmed' : 'internal',
    identityProvenance: identity.provenance || null,
    faceitIds: [...(identity.faceitIds || [])],
    aliases: [...(identity.confirmedAliases || [])],
    historicalNames: [...(identity.historicalNames || [])],
    appearancesByEdition: new Map(),
    displayNameOrder: -Infinity,
    displayNamePriority: -Infinity,
  };
}

function cleanStats(player) {
  const stats = {};
  for (const [field] of STAT_FIELDS) {
    if (Object.hasOwn(player || {}, field) && typeof player[field] === 'number' && Number.isFinite(player[field])) {
      stats[field] = player[field];
    }
  }
  return Object.keys(stats).length ? stats : null;
}

function countLabel(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Builds profiles from persistent identity IDs. Roster references are keyed by
 * edition/team/slot; statistical records are keyed by FACEIT playerId. Names
 * are kept as display/history attributes and are never used to merge profiles.
 */
export function buildPlayerDirectory(history, identityRegistry, cj7Stats = null) {
  const validated = validateIdentityRegistry(identityRegistry);
  const editions = Object.values(history?.editions || {}).sort((a, b) => b.order - a.order);
  const profilesById = new Map([...validated.profilesById].map(([id, identity]) => [id, createProfile(identity)]));
  const legacyIds = new Map();
  const legacyNames = new Map();
  const editionMetadata = new Map(editions.map(edition => [edition.id, edition]));
  const ambiguousStats = [];

  for (const profile of profilesById.values()) {
    legacyIds.set(profile.id, profile);
    if (profile.steamId64) legacyIds.set(profile.steamId64, profile);
    for (const faceitId of profile.faceitIds) legacyIds.set(faceitId, profile);
  }

  const ensureProfile = (identityId, rawNickname, edition, priority = 0) => {
    const safeId = String(identityId || '');
    if (!safeId) return null;
    let profile = profilesById.get(safeId);
    if (!profile) {
      profile = createProfile({ id: safeId, displayName: rawNickname || 'Jogador', steamId64: null });
      profilesById.set(safeId, profile);
      legacyIds.set(safeId, profile);
    }
    const historicalName = typeof rawNickname === 'string' ? rawNickname.trim().normalize('NFC') : '';
    if (historicalName) {
      if (!profile.historicalNames.includes(historicalName)) profile.historicalNames.push(historicalName);
      const key = nameKey(historicalName);
      const matches = legacyNames.get(key) || new Set();
      matches.add(profile);
      legacyNames.set(key, matches);
      const order = Number.isFinite(edition?.order) ? edition.order : 0;
      if (order > profile.displayNameOrder || (order === profile.displayNameOrder && priority > profile.displayNamePriority)) {
        profile.nickname = hallOfFamePlayerName(historicalName).normalize('NFC');
        profile.displayNameOrder = order;
        profile.displayNamePriority = priority;
      }
    }
    return profile;
  };

  const ensureAppearance = (profile, edition) => {
    let appearance = profile.appearancesByEdition.get(edition.id);
    if (!appearance) {
      appearance = {
        editionId: edition.id,
        editionName: edition.name,
        editionOrder: edition.order,
        editionStatus: edition.status,
        historicalNames: [],
        teams: new Map(),
        awards: new Map(),
        stats: null,
        statsUpdatedAt: null,
      };
      profile.appearancesByEdition.set(edition.id, appearance);
    }
    return appearance;
  };

  for (const edition of editions) {
    const teamById = new Map();
    for (const [teamIndex, team] of (edition.teams || []).entries()) {
      const teamName = team.name || team.sourceName || '';
      const teamId = String(team.id || teamName || teamIndex);
      const binding = validated.rosterBindings.get(`${edition.id}/${teamId}`);
      teamById.set(teamId, team);

      for (const [playerIndex, rawNickname] of (team.players || []).entries()) {
        const identityId = binding?.memberIds?.[playerIndex]
          || `cj-roster:${edition.id}:${teamId}:${playerIndex}`;
        const profile = ensureProfile(identityId, rawNickname, edition, 1);
        if (!profile) continue;
        const appearance = ensureAppearance(profile, edition);
        const name = String(rawNickname || '').trim().normalize('NFC');
        if (name && !appearance.historicalNames.includes(name)) appearance.historicalNames.push(name);
        if (teamName) {
          const existing = appearance.teams.get(teamId);
          appearance.teams.set(teamId, {
            name: teamName,
            captain: Boolean(existing?.captain || binding?.captainId === identityId),
          });
        }
      }
    }

    const statsByIdentity = new Map();
    for (const [playerIndex, player] of (edition.players || []).entries()) {
      // The old spreadsheets include zero-match placeholders for people who
      // never joined that edition. Only a played match or a roster proves it.
      if (!(player.matchesPlayed > 0)) continue;
      const faceitId = typeof player.playerId === 'string' ? player.playerId : '';
      const identityId = validated.faceitIdentityIds.get(faceitId)
        || (FACEIT_ID.test(faceitId) ? `cj-player:${faceitId}` : `cj-stats:${edition.id}:${playerIndex}`);
      const profile = ensureProfile(identityId, player.nickname, edition, 2);
      if (!profile) continue;
      const appearance = ensureAppearance(profile, edition);
      const name = String(player.nickname || '').trim().normalize('NFC');
      if (name && !appearance.historicalNames.includes(name)) appearance.historicalNames.push(name);
      if (faceitId) legacyIds.set(faceitId, profile);
      const candidates = statsByIdentity.get(identityId) || [];
      candidates.push(player);
      statsByIdentity.set(identityId, candidates);
    }

    for (const [identityId, candidates] of statsByIdentity) {
      if (candidates.length !== 1) {
        ambiguousStats.push({ editionId: edition.id, identityId, recordCount: candidates.length });
        continue;
      }
      const profile = profilesById.get(identityId);
      if (profile) ensureAppearance(profile, edition).stats = cleanStats(candidates[0]);
    }
  }

  const cj7Edition = editionMetadata.get('cj7');
  if (cj7Edition && cj7Stats?.edition === 'COPA_JUNGE_7'
      && Array.isArray(cj7Stats.roster) && Array.isArray(cj7Stats.matches)) {
    for (const row of cj7StatsRows(cj7Stats)) {
      if (!row.hasParticipation) continue;
      // CJ7 scoreboards use SteamID64. Never associate a result by nickname.
      const identityId = validated.steamIdentityIds.get(row.id) || (profilesById.has(row.id) ? row.id : null);
      const profile = identityId ? profilesById.get(identityId) : null;
      if (!profile) continue;
      const appearance = ensureAppearance(profile, cj7Edition);
      appearance.stats = Object.fromEntries([
        ['matchesPlayed', row.matches], ['mapsPlayed', row.maps],
        ['killsTotal', row.kills], ['deathsTotal', row.deaths], ['rating', row.rating],
        ['kd', row.kd], ['adr', row.adr], ['headshotPercentage', row.hsPercent],
      ].filter(([, value]) => typeof value === 'number' && Number.isFinite(value)));
      appearance.statsUpdatedAt = cj7Stats.updatedAt || null;
    }
  }

  for (const [key, award] of validated.awardBindings) {
    const edition = editionMetadata.get(award.editionId);
    if (!edition || edition.status !== 'finished') continue;
    for (const identityId of new Set(award.memberIds)) {
      const profile = profilesById.get(identityId);
      if (!profile) continue;
      const appearance = ensureAppearance(profile, edition);
      if (!appearance.teams.size && award.teamName) {
        appearance.teams.set(`award:${key}`, { name: award.teamName, captain: false });
      }
      appearance.awards.set(award.type, { type: award.type, teamName: award.teamName });
    }
  }

  const players = [...profilesById.values()]
    .map(profile => {
      const appearances = [...profile.appearancesByEdition.values()]
        .map(appearance => ({
          ...appearance,
          historicalNames: [...appearance.historicalNames],
          teams: [...appearance.teams.values()],
          awards: [...appearance.awards.values()],
        }))
        .sort((a, b) => b.editionOrder - a.editionOrder);
      const historicalNames = [...new Set([...profile.historicalNames, ...appearances.flatMap(item => item.historicalNames)])];
      return {
        ...profile,
        historicalNames,
        appearances,
        titles: appearances.flatMap(appearance => appearance.awards.filter(award => award.type === 'title')),
        runnerUpFinishes: appearances.flatMap(appearance => appearance.awards.filter(award => award.type === 'runner-up')),
      };
    })
    .sort((a, b) => a.nickname.localeCompare(b.nickname, 'pt-BR') || a.id.localeCompare(b.id));

  const nameIndex = new Map();
  const exactNameIndex = new Map();
  const finalPlayersById = new Map(players.map(player => [player.id, player]));
  for (const [legacyId, identityId] of validated.legacyIdentityIds) {
    const player = finalPlayersById.get(identityId);
    if (player) legacyIds.set(legacyId, player);
  }
  const addName = (index, keyForName, name, player) => {
    const key = keyForName(name);
    if (!key) return;
    const matches = index.get(key) || new Set();
    matches.add(player);
    index.set(key, matches);
  };
  for (const player of players) {
    addName(nameIndex, nameKey, player.nickname, player);
    addName(exactNameIndex, exactNameKey, player.nickname, player);
    player.historicalNames.forEach(name => {
      addName(nameIndex, nameKey, name, player);
      addName(exactNameIndex, exactNameKey, name, player);
    });
    player.aliases.forEach(alias => {
      addName(nameIndex, nameKey, alias, player);
      addName(exactNameIndex, exactNameKey, alias, player);
    });
    player.faceitIds.forEach(id => legacyIds.set(id, player));
    if (player.steamId64) legacyIds.set(player.steamId64, player);
    legacyIds.set(player.id, player);
  }

  const confirmedSteamProfiles = players.filter(player => player.steamId64).length;
  return {
    players,
    editions: editions.map(({ id, name, order, status }) => ({ id, name, order, status })),
    legacyIds,
    nameIndex,
    exactNameIndex,
    summary: {
      profiles: players.length,
      confirmedSteamProfiles,
      pendingSteamProfiles: players.length - confirmedSteamProfiles,
      ambiguousStats,
    },
  };
}

function searchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

export function searchPlayerDirectory(players, query) {
  const needle = searchText(query);
  if (!needle) return [...players];
  return players.filter(player => [player.nickname, ...player.aliases, ...player.historicalNames, player.steamId64, ...player.faceitIds]
    .some(name => searchText(name).includes(needle)));
}

export function resolveDirectoryPlayer(directory, identifier) {
  if (!identifier) return null;
  const target = String(identifier);
  const byId = directory.players.find(player => player.id === target);
  if (byId) return byId;
  const legacyId = directory.legacyIds.get(target);
  if (legacyId) return legacyId;
  const exactMatches = directory.exactNameIndex?.get(exactNameKey(target));
  if (exactMatches?.size === 1) return [...exactMatches][0];
  const matches = directory.nameIndex.get(nameKey(target));
  return matches?.size === 1 ? [...matches][0] : null;
}

/** Add old FACEIT UUID deep links without exposing the identifier in the profile. */
export function addLegacyParticipantIds(directory, participants) {
  for (const participant of participants || []) {
    if (typeof participant?.id !== 'string') continue;
    const profile = directory.legacyIds.get(participant.id);
    if (profile) directory.legacyIds.set(participant.id, profile);
  }
  return directory;
}

const playerHref = (player, query = '') => {
  const params = new URLSearchParams({ id: player.id });
  if (query) params.set('q', query);
  return `/player?${params}`;
};

function identityBadge(player) {
  return player.steamId64
      ? '<span class="player-identity-badge is-confirmed">SteamID64 confirmada</span>'
    : '<span class="player-identity-badge">ID interna estável</span>';
}

function renderDirectoryCard(player, query, selectedId = '') {
  const editions = player.appearances.length
    ? countLabel(player.appearances.length, 'edição', 'edições')
    : 'Sem edição registrada';
  const awards = [
    player.titles.length ? countLabel(player.titles.length, 'título', 'títulos') : '',
    player.runnerUpFinishes.length ? countLabel(player.runnerUpFinishes.length, 'vice', 'vices') : '',
  ].filter(Boolean).join(' · ');
  const monogram = Array.from(player.nickname)[0] || '?';
  const photo = globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(player);
  const avatar = photo
    ? `<img class="player-monogram is-photo" src="${escapeHtml(photo.src)}" srcset="${escapeHtml(photo.srcSet)}" sizes="44px" alt="" width="44" height="44" loading="lazy" decoding="async">`
    : `<span class="player-monogram" aria-hidden="true">${escapeHtml(monogram)}</span>`;
  return `
    <a class="player-directory-row" href="${escapeHtml(playerHref(player, query))}" ${player.id === selectedId ? 'aria-current="page"' : ''}>
      ${avatar}
      <span class="player-directory-row-copy">
        <strong>${escapeHtml(player.nickname)}</strong>
        <small>${escapeHtml(editions)}</small>
      </span>
      <span class="player-directory-row-meta">
        <span>${escapeHtml(awards || 'Arquivo')}</span>
        <span class="player-directory-row-identity">${player.steamId64 ? 'Steam confirmada' : 'ID estável'}</span>
      </span>
    </a>
  `;
}

function matchesDirectoryFilter(player, filter) {
  if (filter === 'awards') return player.titles.length > 0 || player.runnerUpFinishes.length > 0;
  if (filter === 'stats') return player.appearances.some(appearance => appearance.stats);
  return true;
}

function renderDirectory(directory, app, initialQuery = '', selectedPlayer = null, requestedEdition = '') {
  const selectedId = selectedPlayer?.id || '';
  app.innerHTML = `
    <section class="player-directory-metrics" aria-label="Cobertura do arquivo">
      <div><strong>${directory.summary.profiles}</strong><span>perfis públicos</span></div>
      <div><strong>${directory.summary.confirmedSteamProfiles}</strong><span>SteamID64 confirmadas</span></div>
      <div><strong>${directory.summary.pendingSteamProfiles}</strong><span>IDs internas estáveis</span></div>
    </section>
    <div class="player-directory-layout ${selectedPlayer ? 'has-selection' : ''}">
      <aside class="player-directory-browser" aria-label="Diretório de jogadores">
        <section class="player-directory-panel" aria-labelledby="player-directory-panel-title">
          <header class="player-directory-panel-heading">
            <div><h2 id="player-directory-panel-title">Diretório</h2><p>Busque por nick, alias confirmado ou grafia histórica.</p></div>
            <span class="player-directory-count" id="player-directory-count" aria-live="polite"></span>
          </header>
          <div class="player-directory-controls">
            <div class="player-search-field">
              <label for="player-directory-search">Buscar jogadores</label>
              <input class="input" id="player-directory-search" type="search" autocomplete="off" spellcheck="false" placeholder="Ex.: Junge, dhigo92, iagok">
            </div>
            <div class="player-directory-filters" role="group" aria-label="Filtrar diretório">
              <button type="button" data-player-filter="all" aria-pressed="true">Todos</button>
              <button type="button" data-player-filter="awards" aria-pressed="false">Com títulos ou vices</button>
              <button type="button" data-player-filter="stats" aria-pressed="false">Com estatísticas</button>
            </div>
          </div>
          <p class="player-directory-coverage">Aliases confirmados e grafias registradas por edição entram na busca.</p>
          <div id="player-directory-results" class="player-directory-results" role="region" aria-label="Resultados do diretório"></div>
        </section>
      </aside>
      <section class="player-profile-pane" id="player-profile-pane" aria-label="Perfil selecionado" aria-live="polite">
        ${selectedPlayer ? renderProfileContent(selectedPlayer, initialQuery, requestedEdition) : '<div class="player-profile-empty"><span class="player-directory-eyebrow">Arquivo público</span><h2>Escolha um jogador</h2><p>O perfil e o histórico de cada edição aparecem aqui.</p></div>'}
      </section>
    </div>
  `;

  const searchInput = app.querySelector('#player-directory-search');
  const results = app.querySelector('#player-directory-results');
  const count = app.querySelector('#player-directory-count');
  const filters = [...app.querySelectorAll('[data-player-filter]')];
  let activeFilter = 'all';
  searchInput.value = initialQuery;

  const update = (writeUrl = true) => {
    const query = searchInput.value.trim();
    if (writeUrl) {
      const url = new URL(location.href);
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      history.replaceState(history.state, '', url);
    }
    const backLink = app.querySelector('.player-directory-back');
    if (backLink) backLink.href = `/player${query ? `?q=${encodeURIComponent(query)}` : ''}`;
    const matchingPlayers = searchPlayerDirectory(directory.players, query).filter(player => matchesDirectoryFilter(player, activeFilter));
    count.textContent = countLabel(matchingPlayers.length, 'jogador', 'jogadores');
    results.innerHTML = matchingPlayers.length
      ? `<ul class="player-directory-list">${matchingPlayers.map(player => `<li>${renderDirectoryCard(player, query, selectedId)}</li>`).join('')}</ul>`
      : '<p class="player-directory-empty">Nenhum jogador corresponde a esses filtros. Confira o nick ou ajuste a seleção.</p>';
  };
  searchInput.addEventListener('input', () => update());
  filters.forEach(button => button.addEventListener('click', () => {
    activeFilter = button.dataset.playerFilter;
    filters.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    update(false);
  }));
  update(false);

  app.querySelector('#player-edition-filter')?.addEventListener('change', event => {
    const url = new URL(location.href);
    if (event.target.value) url.searchParams.set('edition', event.target.value);
    else url.searchParams.delete('edition');
    location.assign(url);
  });
}

function editionStatusLabel(status) {
  if (status === 'upcoming') return 'Edição não iniciada';
  if (status === 'active' || status === 'ongoing') return 'Edição em andamento';
  return 'Registro da edição';
}

function renderStats(stats) {
  if (!stats) return '';
  const cells = STAT_FIELDS
    .filter(([field]) => Object.hasOwn(stats, field))
    .map(([field, label, format]) => `
      <div class="player-stat-cell">
        <dt>${label}</dt>
        <dd>${escapeHtml(format(stats[field]))}</dd>
      </div>
    `).join('');
  return cells ? `
    <div class="player-edition-stats">
      <p class="player-edition-stats-label">Estatísticas desta edição</p>
      <dl>${cells}</dl>
      <p class="player-provenance">Valores preservados por edição; não são somados entre copas.</p>
    </div>
  ` : '';
}

function renderAppearance(appearance) {
  const teamNames = appearance.teams.map(team => `
    <span class="player-team-chip">${escapeHtml(team.name)}${team.captain ? '<span class="player-captain-tag">Capitão</span>' : ''}</span>
  `).join('');
  const awards = appearance.awards.map(award => `
    <span class="player-award-chip ${award.type === 'title' ? 'is-gold' : 'is-silver'}">
      ${award.type === 'title' ? 'Campeão' : 'Vice-campeão'} · ${escapeHtml(award.teamName)}
    </span>
  `).join('');
  const names = appearance.historicalNames.join(' · ');
  const stats = renderStats(appearance.stats);
  const missingStats = stats ? '' : `<p class="player-no-stats">${appearance.editionStatus === 'upcoming'
    ? 'A edição ainda não começou; não há estatísticas desta copa.'
    : 'O arquivo desta edição não traz estatísticas individuais para este registro.'}</p>`;
  const provenance = appearance.statsUpdatedAt
    ? `Fonte: scoreboards da CJ7 publicados em ${new Date(appearance.statsUpdatedAt).toLocaleString('pt-BR')}.`
    : appearance.stats
      ? 'Fonte: registro individual no arquivo da edição.'
    : appearance.editionStatus === 'upcoming'
      ? 'Fonte: elenco publicado da edição.'
      : 'Fonte: escalação registrada no arquivo da edição.';

  return `
    <article class="player-history-card">
      <div class="player-history-heading">
        <div>
          <p class="player-history-kicker">${escapeHtml(editionStatusLabel(appearance.editionStatus))}</p>
          <h3>${escapeHtml(appearance.editionName)}</h3>
        </div>
        <span class="player-history-order">CJ${escapeHtml(appearance.editionId.replace(/^cj/i, ''))}</span>
      </div>
      ${teamNames ? `<div class="player-team-list"><span class="player-section-label">Time(s)</span>${teamNames}</div>` : ''}
      ${awards ? `<div class="player-award-list">${awards}</div>` : ''}
      <p class="player-historical-name"><span>Nick no registro:</span> ${escapeHtml(names || '—')}</p>
      ${stats || missingStats}
      <p class="player-provenance">${escapeHtml(provenance)}</p>
    </article>
  `;
}

function renderIdentityDetails(player) {
  if (!player.steamId64) {
    return `
      <div class="player-identity-details">
        <span class="player-identity-badge">SteamID pendente</span>
        <p>Este perfil mantém um ID interna estável até haver uma SteamID64 confirmada.</p>
      </div>
    `;
  }
  const steamUrl = `https://steamcommunity.com/profiles/${player.steamId64}`;
  return `
    <div class="player-identity-details">
      <span class="player-identity-badge is-confirmed">SteamID64 confirmada</span>
      <a class="player-steam-link" href="${escapeHtml(steamUrl)}" target="_blank" rel="noopener noreferrer">
        <span>SteamID64</span><code>${escapeHtml(player.steamId64)}</code><span aria-hidden="true">↗</span>
      </a>
      <p>Vínculo confirmado pelo ID FACEIT público cruzado com o SteamID64 registrado no Scout.</p>
    </div>
  `;
}

function renderProfileContent(player, query, requestedEdition = '') {
  const activeEdition = player.appearances.some(appearance => appearance.editionId === requestedEdition)
    ? requestedEdition
    : '';
  const appearances = activeEdition
    ? player.appearances.filter(appearance => appearance.editionId === activeEdition)
    : player.appearances;
  const aliases = player.aliases.length
    ? `<p class="player-confirmed-aliases"><span>Aliases confirmados:</span> ${player.aliases.map(escapeHtml).join(' · ')}</p>`
    : '';
  const awards = [
    player.titles.length ? `<span class="player-award-chip is-gold">${countLabel(player.titles.length, 'título', 'títulos')}</span>` : '',
    player.runnerUpFinishes.length ? `<span class="player-award-chip is-silver">${countLabel(player.runnerUpFinishes.length, 'vice', 'vices')}</span>` : '',
  ].filter(Boolean).join('');
  const editionOptions = player.appearances.map(appearance => `
    <option value="${escapeHtml(appearance.editionId)}" ${appearance.editionId === activeEdition ? 'selected' : ''}>${escapeHtml(appearance.editionName)}</option>
  `).join('');
  const photo = globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(player);
  const profileAvatar = photo
    ? `<img class="player-profile-monogram is-photo" src="${escapeHtml(photo.src)}" srcset="${escapeHtml(photo.srcSet)}" sizes="72px" alt="" width="72" height="72" loading="lazy" decoding="async">`
    : `<div class="player-profile-monogram" aria-hidden="true">${escapeHtml(Array.from(player.nickname)[0] || '?')}</div>`;
  return `
    <div class="player-profile-tools">
      <a class="player-directory-back" href="/player${query ? `?q=${encodeURIComponent(query)}` : ''}">Todos os jogadores</a>
      <span class="player-profile-edition-count">${countLabel(player.appearances.length, 'edição', 'edições')} no arquivo</span>
    </div>
    <section class="player-profile-summary" aria-labelledby="player-profile-title">
      ${profileAvatar}
      <div class="player-profile-heading">
        <p class="player-directory-eyebrow">Perfil do arquivo da Copa Junge</p>
        <h2 id="player-profile-title">${escapeHtml(player.nickname)}</h2>
        ${aliases}
        ${renderIdentityDetails(player)}
        <div class="player-award-list">${awards || '<span class="player-card-muted">Sem título ou vice registrado</span>'}</div>
      </div>
    </section>
    <section class="player-history-section" aria-labelledby="player-history-title">
      <div class="player-history-section-heading">
        <div>
          <p class="player-directory-eyebrow">Arquivo por copa</p>
          <h2 id="player-history-title">Histórico por edição</h2>
          <p>Nomes, times e estatísticas ficam ligados ao registro estável da edição de origem.</p>
        </div>
        <div class="player-edition-filter">
          <label for="player-edition-filter">Filtrar histórico <span>(opcional)</span></label>
          <select class="input" id="player-edition-filter">
            <option value="" ${activeEdition ? '' : 'selected'}>Todas as edições</option>
            ${editionOptions}
          </select>
        </div>
      </div>
      ${appearances.length
        ? `<div class="player-history-grid">${appearances.map(renderAppearance).join('')}</div>`
        : '<p class="player-directory-empty">Este perfil não tem registros de edição no arquivo público.</p>'}
    </section>
  `;
}

function targetFromLocation() {
  const params = new URLSearchParams(location.search);
  const queryId = params.get('id');
  if (queryId) return queryId;
  const segments = location.pathname.split('/').filter(Boolean);
  if (segments.length > 1 && segments[0] === 'player') {
    try { return decodeURIComponent(segments[1]); } catch { return segments[1]; }
  }
  return '';
}

async function resolveLegacyScoutDeepLink(directory, identifier) {
  if (!FACEIT_ID.test(identifier || '') || directory.legacyIds.has(identifier)) return directory.legacyIds.get(identifier) || null;
  try {
    const response = await fetch('/scout-cj7.json');
    if (!response.ok) return null;
    const data = await response.json();
    const participant = (data.participants || []).find(item => String(item.id) === identifier);
    if (!participant) return null;
    addLegacyParticipantIds(directory, [participant]);
    return directory.legacyIds.get(identifier) || null;
  } catch {
    return null;
  }
}

async function initializePlayerDirectory() {
  const app = document.getElementById('player-directory-app');
  if (!app) return;
  try {
    const [historyData, identityResponse] = await Promise.all([
      loadHistoryData(),
      fetch('/data/player-identities.json'),
    ]);
    if (!identityResponse.ok) throw new Error(`HTTP ${identityResponse.status} ao carregar o registro de identidades.`);
    const identityRegistry = await identityResponse.json();
    const statsResponse = await fetch('/data/cj7-stats.json', { cache: 'no-store' }).catch(() => null);
    const cj7Stats = statsResponse?.ok ? await statsResponse.json().catch(() => null) : null;
    const directory = buildPlayerDirectory(historyData, identityRegistry, cj7Stats);
    if (!directory.players.length) throw new Error('O arquivo público não contém jogadores.');
    const params = new URLSearchParams(location.search);
    const target = targetFromLocation();
    const targetPlayer = target ? resolveDirectoryPlayer(directory, target) || await resolveLegacyScoutDeepLink(directory, target) : null;
    if (target && !targetPlayer) {
      app.innerHTML = `
        <section class="player-directory-empty-state">
          <h2>Perfil não encontrado</h2>
          <p>Não há um registro público correspondente a “${escapeHtml(target)}”.</p>
          <a class="player-directory-back" href="/player">← Abrir o diretório geral</a>
        </section>
      `;
    } else {
      const query = params.get('q') || '';
      const matching = searchPlayerDirectory(directory.players, query);
      const defaultPlayer = resolveDirectoryPlayer(directory, 'rhandreco') || matching[0] || directory.players[0];
      const selectedPlayer = targetPlayer || (query ? matching[0] : defaultPlayer);
      renderDirectory(directory, app, query, selectedPlayer, params.get('edition') || '');
    }
    app.setAttribute('aria-busy', 'false');
  } catch (error) {
    console.error('[PlayerDirectory] Não foi possível carregar o arquivo público:', error);
    app.innerHTML = `
      <section class="player-directory-empty-state">
        <h2>Arquivo indisponível</h2>
        <p>Não foi possível carregar os registros públicos agora. Tente novamente em instantes.</p>
        <button class="player-directory-retry" type="button">Tentar novamente</button>
      </section>
    `;
    app.querySelector('.player-directory-retry')?.addEventListener('click', () => location.reload());
    app.setAttribute('aria-busy', 'false');
  }
}

if (typeof document !== 'undefined') void initializePlayerDirectory();
