/**
 * @module modules/icons
 * Componente unificado de ícones Copa Junge / CJ League utilizando Icons8 (família iOS 27 Outlined - ios7).
 * Suporte nativo a currentColor através de CSS masks e acessibilidade WCAG.
 */

export const ICONS8_FAMILY = 'ios7';

export const ICONS8_ICONS = {
  trophy: {
    id: '2073',
    name: 'Trophy',
    url: 'https://img.icons8.com/?id=2073&format=png&size=48',
    local: '/assets/icons/icons8/trophy.png'
  },
  swords: {
    id: '59335',
    name: 'Battle',
    url: 'https://img.icons8.com/?id=59335&format=png&size=48',
    local: '/assets/icons/icons8/swords.png'
  },
  'git-branch': {
    id: '34973',
    name: 'Tournament',
    url: 'https://img.icons8.com/?id=34973&format=png&size=48',
    local: '/assets/icons/icons8/git-branch.png'
  },
  'list-checks': {
    id: '3979',
    name: 'Checklist',
    url: 'https://img.icons8.com/?id=3979&format=png&size=48',
    local: '/assets/icons/icons8/list-checks.png'
  },
  'users-round': {
    id: '11168',
    name: 'People',
    url: 'https://img.icons8.com/?id=11168&format=png&size=48',
    local: '/assets/icons/icons8/users-round.png'
  },
  'user-round': {
    id: '23264',
    name: 'User',
    url: 'https://img.icons8.com/?id=23264&format=png&size=48',
    local: '/assets/icons/icons8/user-round.png'
  },
  'rotate-ccw-clock': {
    id: '58761',
    name: 'Activity History',
    url: 'https://img.icons8.com/?id=58761&format=png&size=48',
    local: '/assets/icons/icons8/rotate-ccw-clock.png'
  },
  'chevron-down': {
    id: '40026',
    name: 'Chevron Down',
    url: 'https://img.icons8.com/?id=40026&format=png&size=48',
    local: '/assets/icons/icons8/chevron-down.png'
  },
  bell: {
    id: '11642',
    name: 'Notification',
    url: 'https://img.icons8.com/?id=11642&format=png&size=48',
    local: '/assets/icons/icons8/bell.png'
  },
  'chart-column': {
    id: '15',
    name: 'Bar Chart',
    url: 'https://img.icons8.com/?id=15&format=png&size=48',
    local: '/assets/icons/icons8/chart-column.png'
  },
  'clipboard-list': {
    id: '11698',
    name: 'Clipboard',
    url: 'https://img.icons8.com/?id=11698&format=png&size=48',
    local: '/assets/icons/icons8/clipboard-list.png'
  },
  'messages-square': {
    id: '11167',
    name: 'Comments',
    url: 'https://img.icons8.com/?id=11167&format=png&size=48',
    local: '/assets/icons/icons8/messages-square.png'
  },
  shield: {
    id: '852',
    name: 'Shield',
    url: 'https://img.icons8.com/?id=852&format=png&size=48',
    local: '/assets/icons/icons8/shield.png'
  },
  ticket: {
    id: 'fluency-systems-regular/ticket',
    name: 'Ticket (Fluency Systems Regular)',
    url: '/assets/icons/icons8/ticket.png',
    local: '/assets/icons/icons8/ticket.png'
  },
  target: {
    id: '1304',
    name: 'Target',
    url: 'https://img.icons8.com/?id=1304&format=png&size=48',
    local: '/assets/icons/icons8/target.png'
  },
  star: {
    id: '104', name: 'Star', url: '/assets/icons/icons8/star.png', local: '/assets/icons/icons8/star.png'
  },
  'star-filled': {
    id: '39070', name: 'Star Filled', url: '/assets/icons/icons8/star-filled.png', local: '/assets/icons/icons8/star-filled.png'
  },
  swap: {
    id: '24864', name: 'Swap', url: '/assets/icons/icons8/swap.png', local: '/assets/icons/icons8/swap.png'
  },
  more: {
    id: '12579', name: 'More', url: '/assets/icons/icons8/more.png', local: '/assets/icons/icons8/more.png'
  }
};

/**
 * Cria um elemento de ícone acessível e com suporte a currentColor.
 * @param {string} name Nome semântico do ícone ou URL de imagem personalizada.
 * @param {Object} [options] Configurações opcionais.
 * @param {string} [options.ariaLabel] Rótulo acessível quando o ícone expressa significado isolado.
 * @param {number|string} [options.size] Tamanho do ícone (ex: 20, '24px').
 * @param {string} [options.className] Classes adicionais.
 * @returns {HTMLElement}
 */
export function createIconElement(name, options = {}) {
  const span = document.createElement('span');
  span.className = `cj-icon${options.className ? ` ${options.className}` : ''}`;

  if (typeof name === 'string' && name.startsWith('/')) {
    span.classList.add('portal-pastuca-icon');
    span.style.backgroundColor = 'transparent';
    span.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.src = name;
    // Ícones compostos (ex.: Pastuca x Pastuca) têm versões @2x/@3x para ficarem nítidos.
    if (/(pastuca-vs-pastuca|pastola-cartola)\.png$/.test(name)) {
      const base = name.replace(/\.png$/, '');
      img.srcset = `${name} 1x, ${base}@2x.png 2x, ${base}@3x.png 3x`;
    }
    img.alt = options.ariaLabel || '';
    img.width = 44;
    img.height = 24;
    span.appendChild(img);
    return span;
  }

  const icon = ICONS8_ICONS[name];
  const iconUrl = icon ? icon.url : '';

  if (iconUrl) {
    span.style.setProperty('--icon-url', `url('${iconUrl}')`);
    span.style.webkitMaskImage = `url('${iconUrl}')`;
    span.style.maskImage = `url('${iconUrl}')`;
  }

  if (options.size) {
    const sizeVal = typeof options.size === 'number' ? `${options.size}px` : options.size;
    span.style.setProperty('--icon-size', sizeVal);
  }

  if (options.ariaLabel) {
    span.setAttribute('role', 'img');
    span.setAttribute('aria-label', options.ariaLabel);
  } else {
    span.setAttribute('aria-hidden', 'true');
    span.setAttribute('focusable', 'false');
  }

  return span;
}

/**
 * Retorna a string HTML equivalente para templates literais.
 * @param {string} name
 * @param {Object} [options]
 * @returns {string}
 */
export function renderIconHTML(name, options = {}) {
  if (typeof name === 'string' && name.startsWith('/')) {
    return `<span class="cj-icon portal-pastuca-icon${options.className ? ` ${options.className}` : ''}" style="background-color:transparent;" aria-hidden="true"><img src="${name}" alt="${options.ariaLabel || ''}" width="44" height="24"></span>`;
  }
  const icon = ICONS8_ICONS[name];
  const iconUrl = icon ? icon.url : '';
  const style = iconUrl ? ` style="--icon-url:url('${iconUrl}');-webkit-mask-image:url('${iconUrl}');mask-image:url('${iconUrl}');"` : '';
  const accessibility = options.ariaLabel
    ? ` role="img" aria-label="${options.ariaLabel}"`
    : ' aria-hidden="true" focusable="false"';
  return `<span class="cj-icon cj-icon-${name}${options.className ? ` ${options.className}` : ''}"${style}${accessibility}></span>`;
}

/**
 * Anexa o ícone antes do conteúdo de um elemento se já não possuir.
 * @param {HTMLElement} element
 * @param {string} name
 * @param {Object} [options]
 */
export function attachIcon(element, name, options = {}) {
  if (!element || element.querySelector(':scope > .cj-icon')) return;
  const iconEl = createIconElement(name, options);
  element.prepend(iconEl);
  element.classList.add('portal-control-icon');
}
