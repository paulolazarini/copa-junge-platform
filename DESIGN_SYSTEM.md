# Design System — Copa Junge & CJ League

Documento de implementação do sistema visual compartilhado pelo portal. O código de referência é [`styles/design-system.css`](styles/design-system.css); esta página descreve os tokens e padrões que devem orientar novas telas. Para uma amostra navegável dos componentes, abra [`/design-system/`](design-system/index.html).

## Direção

O portal combina densidade útil de placar com leitura editorial: canvas escuro, títulos condensados, números tabulares, acento laranja de competição e ciano para interação/telemetria. Bordas definem superfície e hierarquia. Use imagens oficiais já existentes, com espaço para respiro; não use emoji como substituto de ícones de interface. Evite gradientes decorativos, glow constante e grades de cards iguais sem uma função clara.

### Referências consultadas

Comparação visual direta: [Navbar Gallery](https://navbar.gallery/), [CTA Gallery](https://cta.gallery/), [Bento Grids](https://bentogrids.com/) e [60fps.design](https://60fps.design/). Também abri [Supahero](https://supahero.io/), [404s.design](https://404s.design/), [Footer.design](https://footer.design/), [Unsection](https://unsection.com/) e [Design Spells](https://designspells.com/) como contexto; não atribuo a essas páginas decisões específicas de componente. Supahero direcionou para Screens Design durante a consulta. A proposta mantém a identidade e os assets da Copa Junge e não copia imagens das referências.

## Fonte e escopo

- Tokens, reset, `.shell`, controles, botões, tabelas, modais e primitivas: `styles/design-system.css`.
- Header global, dashboard e layouts de rota: `styles/dashboard.css` e `modules/portal-header.js`.
- Componente de ícone e catálogo Icons8 (`ios7`): `modules/icons.js` e `assets/icons/icons8/` (com retrocompatibilidade para sprite SVG).
- Catálogo manual (sem dependência de framework): `design-system/index.html`.
- O app é HTML/CSS/JavaScript estático. Não há etapa de build de CSS/JS para editar estes arquivos.

## Tokens principais

| Papel | Token | Valor |
|---|---|---|
| Canvas | `--bg-canvas` | `#0A0A0F` |
| Superfície / header | `--bg-surface` | `#13131A` |
| Cartão | `--bg-card` | `#1F1F2E` |
| Elevação | `--bg-elevated` | `#2D2D3D` |
| Borda | `--border-default` | `#2D2D3D` |
| Texto principal | `--text-primary` | `#FFFFFF` |
| Texto secundário | `--text-secondary` | `#9CA3AF` |
| FACEIT / Copa Junge | `--color-faceit-orange` | `#FF5500` |
| Texto sobre acentos claros | `--text-on-accent` | `#0A0A0F` |
| Ação laranja sólida | `--action-orange-bg` | `#D44400` |
| Texto da ação laranja | `--action-orange-text` | `#FFFFFF` |
| HUD / foco | `--color-hud-cyan` | `#0EA5E9` |
| Sucesso | `--status-success` | `#10B981` |
| Perigo | `--status-danger` | `#EF4444` |
| Alerta | `--status-warning` | `#F59E0B` |

Tokens adicionais de cor permanecem em `:root` no CSS. Prefira os nomes semânticos a repetir hex no CSS de componente. Texto de leitura deve alcançar WCAG AA 4.5:1; texto grande e ícones essenciais devem atingir 3:1. Não use cinza de metadados para conteúdo necessário à decisão.

## Tipografia e espaço

- `--font-display`: Bebas Neue para títulos de competição, placares e valores de destaque.
- `--font-sans`: Inter / system stack para navegação, corpo, campos e tabelas.
- `--font-mono`: valores técnicos pontuais; habilite `font-variant-numeric: tabular-nums` em séries numéricas.
- Escala de espaçamento: `--space-1` (4px), `--space-2` (8px), `--space-3` (12px), `--space-4` (16px), `--space-5` (20px), `--space-6` (24px), `--space-8` (32px), `--space-10` (40px), `--space-12` (48px), `--space-16` (64px).
- Raios: `--radius-xs` 4px, `--radius-sm` 6px, `--radius-md` 8px, `--radius-lg` 12px, `--radius-xl` 16px, `--radius-2xl` 20px, `--radius-full` 9999px.

## Identidade da Pastola

A marca pública do Fantasy da CJ7 é **Pastola**. A hierarquia de nome é fixa:

1. **Pastola** — nome principal e título `h1`.
2. **CINCO AO MESMO TEMPO** — subtítulo imediatamente abaixo do nome.
3. **EDIÇÃO CJ7** — identificador da edição em corpo pequeno, abaixo do subtítulo.

Na página `/fantasy` e nos materiais compartilháveis, mantenha essa ordem visual. Em menus globais, navegação móvel, links compactos e nomes de arquivo, use apenas **Pastola**; preserve a rota `/fantasy`. Identificadores técnicos como `fantasy-*`, nomes de módulos, RPCs e tabelas continuam inalterados. A nomenclatura é uma camada de apresentação: não implica mudanças em dados, cálculos, regras ou prazos.

## Shell e alinhamento

Toda rota usa `.shell` para alinhar conteúdo com a barra global e manter margem visível:

| Viewport | Largura do shell | Margem lateral |
|---|---|---|
| acima de 900px | `min(1360px, calc(100% - 80px))` | 40px, até 1360px |
| 681–900px | `calc(100% - 48px)` | 24px |
| 481–680px | `calc(100% - 32px)` | 16px |
| até 480px | `calc(100% - 24px)` | 12px |

Não redefina `.shell` com `width:100%`. Uma grade interna deve usar `minmax(0, 1fr)` e os próprios filhos devem poder encolher (`min-width:0`). Tabelas largas podem rolar dentro de uma região identificada, sem criar overflow na página.

## Componentes compartilhados

### Navegação do portal

Inclua `.portal-header`, `.portal-bar`, seletor `#portal-season.input`, utilidades e `.portal-nav`. Carregue `modules/portal-header.js` em rotas com header. O módulo é responsável pelo contexto da competição/temporada, autorização visual, atalhos de times, rotas ativas e menu móvel. Preserve a paridade com a navegação principal e as regras de contexto em [`AGENTS.md`](AGENTS.md): CJ League e Copa Junge não compartilham slugs ou conjunto de temporadas. Em viewport móvel, use o botão acessível injetado pelo módulo para abrir/fechar a navegação.

### Botões, campos e estados

Use `.btn-primary` para a ação principal, `.btn-secondary` para alternativa, `.btn-cyan` para ação/estado de HUD e `.btn-danger` para ação destrutiva. Controles interativos devem medir pelo menos 44×44px em uso móvel. 

#### Regra Mandatória de Dropdowns / Selects (Chevron Azul Canônico)
Todo `<select>` nativo no ecossistema (independente de possuir `.input`, `.select` ou nenhuma classe utilitária) herda obrigatoriamente a estilização canônica com a **setinha azul oficial** (`background-image: url("/assets/chevron-select.svg")`), `appearance: none`, `padding-right: 2.5rem`, altura mínima de 44px e anel de foco ciano (`--color-hud-cyan`, `#0EA5E9`). Nenhuma página, rota ou componente React pode reverter para o dropdown nativo cinza do sistema operacional.

#### Diretrizes de Design Engineering Anti-Slop (Copa Junge)
1. **Zero Emojis na Interface**: É terminantemente proibido utilizar emojis (ex: 🏆, ⚔️, 🔴, 🥟) como ícones ou elementos visuais no portal. Em seu lugar, utilize estritamente a família oficial Icons8 (`modules/icons.js` / SVGs locais) e assets oficiais do torneio (fotos reais de jogadores em `/assets/players/` e brasões das equipes em `/assets/teams/`).
2. **Combate ao Overuse de Pílulas ("Pill Salad")**: Evite envelopar cada label, métrica secundária ou autor em cápsulas arredondadas coloridas. A naturalidade e o peso de um portal de esports de alto nível (HLTV/FACEIT) vêm de tipografia refinada, pesos de fonte equilibrados, espaçamentos ópticos e alinhamento de números tabulares (`tabular-nums`), reservando tags arredondadas estritamente para estados funcionais do sistema (ex: rodada `Aberta` ou `Encerrada`).
3. **Animações Fluidas e Transições Humanas**: Nenhum elemento ou troca de aba deve aparecer de forma abrupta (0ms). Aplique transições suaves de entrada (`animation: cjFadeUp 180ms cubic-bezier(.2,0,0,1) both` ou equivalente), respeitando sempre `prefers-reduced-motion` e mantendo composite-only (`opacity` e `transform`).
4. **Valorização de Identidade (Jogadores e Times)**: Onde houver tabela, ranking, perfil ou confronto, renderize a foto real do jogador e o logo oficial do time para humanizar a interface e gerar identificação visual imediata.

### Dados e superfícies

Use `.table-container` para tabela com rolagem local, cabeçalho e números alinhados. Cards (`.card`, `.gaming-card`) servem para agrupar uma tarefa ou unidade de informação; listas, divisores e tipografia são preferíveis quando dezenas de itens têm a mesma estrutura. Combine cor com texto/ícone/forma para transmitir vitória, derrota, alerta ou estado de torneio.

### Ícones SVG locais

Use o componente reutilizável `createIconElement(name, options)` ou `renderIconHTML(name, options)` de `modules/icons.js`. Por padrão decorativo, gera `aria-hidden="true"` e `focusable="false"`. Se o ícone representar significado isolado sem texto, forneça `ariaLabel`:

```javascript
import {createIconElement, renderIconHTML} from './modules/icons.js';
const icon = createIconElement('trophy');
const html = renderIconHTML('trophy');
```

Markup CSS mask com suporte a `currentColor`:

```html
<span class="cj-icon cj-icon-trophy" style="--icon-url:url('https://img.icons8.com/?id=2073&format=png&size=48');-webkit-mask-image:url('https://img.icons8.com/?id=2073&format=png&size=48');mask-image:url('https://img.icons8.com/?id=2073&format=png&size=48');" aria-hidden="true" focusable="false"></span>
```

O catálogo de ícones utiliza uma família única Icons8 (iOS 27 Outlined - `ios7`), contendo `git-branch`, `list-checks`, `rotate-ccw-clock`, `swords`, `trophy`, `user-round`, `users-round`, `chevron-down`, `bell`, `chart-column`, `clipboard-list`, `messages-square`, `shield` e `target`. O comportamento estrito de `currentColor` é garantido via máscaras CSS (`mask-image` com fundo `currentColor`). Para ação sem texto, o botão/link recebe um `aria-label` descritivo. `modules/portal-header.js` aplica o componente às rotas e controles globais existentes. Troféus/medalhas de faca e marca oficial continuam usando os assets próprios já registrados. Assets locais e catálogo ficam em `assets/icons/icons8/`; para atualizar execute `python3 scripts/fetch-icons8.py`.

## Motion e acessibilidade

`--duration-fast`, `--duration-base`, `--duration-slow` e `--ease-standard` cobrem feedback breve. Animação informa foco, expansão ou conclusão e não deve atrasar leitura nem repetir sem interação. Respeite `prefers-reduced-motion: reduce` para transições e deslocamentos. Use landmarks, títulos hierárquicos, nomes de controles, mensagens de estado com `role="status"`/`aria-live` quando necessário e estados `aria-current`, `aria-pressed` e `aria-expanded` sincronizados com a interface.

## Continuidade funcional

- Login, cadastro e recuperação continuam usando `modules/auth-modal.js` e os eventos de sessão existentes.
- Dados de jogos, temporadas, perfis, aliases, SteamID, pick’ems e regras vêm dos módulos/serviços atuais; nunca inclua números ilustrativos em páginas funcionais.
- Não altere contexto de liga ao abrir uma rota da Copa Junge. Se for necessária uma visualização nova, crie slug e fonte de dados próprios.
- Mudanças em `scout.html` também atualizam `scout/index.html`.
- Mantenha conteúdo e navegação funcionais sem hover e com teclado/toque.

## Lista de revisão visual

1. Shell, header e conteúdo compartilham o mesmo alinhamento; conferir larguras 320, 390, tablet e desktop.
2. Busca/filtro, menu, dropdown, botões e links funcionam por teclado, toque e foco visível.
3. Checar contraste de texto, indicadores, ícones e estado selecionado em dark mode.
4. Testar reduzido movimento, carregamento, ausência de resultados, erros, dados longos e listas extensas.
5. Confirmar que IDs, dados, regras e saídas de autenticação permanecem nos serviços atuais.


## Controles de ordenação e expandir/recolher

Use `cj-sort-button` em um button nativo dentro do th; mantenha `aria-sort="none|ascending|descending"` no th. `sortControlContent(label, subtitle)` de `modules/table-controls.mjs` produz o texto escapado e o chevron Lucide decorativo. Label/subtítulo são texto simples, nunca HTML. Exemplo: `sortControlContent('Pontos', 'com parcial')`. Direção crescente gira o chevron para cima; descendente aponta para baixo; ativo usa HUD ciano, inativo texto secundário. A lógica de ordenação e posições canônicas continua no consumidor.

Use `cj-disclosure` no button de expansão existente, preservando aria-expanded e aria-controls, ou no summary nativo de details. Buttons usam `controlChevron()` no fim do conteúdo; summary recebe o mesmo chevron por mask do SVG Lucide local e gira conforme details[open]. Com texto composto, use `cj-control-label` para reservar espaço flexível ao rótulo. Botão somente ícone também usa `cj-control-icon-only` e exige aria-label. Não adicione expansão/ordenação a colunas estáticas para obter apenas o efeito visual.

Summaries são linhas discretas, com fundo e borda transparentes em repouso. O details reserva 8px de respiro vertical fora do alvo de toque, separando o controle dos divisores e de outros disclosures; regras de espaçamento específicas da rota têm precedência. Ao abrir, há mais 8px entre summary e conteúdo. Preserve o display:flex de `details > summary.cj-disclosure` mesmo quando uma folha legada definir summary como list-item. Não use altura fixa, posicionamento absoluto ou overflow para encaixar o texto e a seta.

Tokens compartilhados em design-system.css: `--control-target:44px`, `--control-icon-size:16px`, `--control-gap:var(--space-2)` e `--control-padding:var(--space-2)`. Ícones têm slot próprio sem encolher, em fluxo flex, nunca posicionados sobre o texto. O subtítulo quebra dentro do seu bloco e o ícone fica centralizado no conjunto. Não reduzir ícone/gap a 8px no mobile nem substituir o slot por setas Unicode no texto. Foco usa o contorno global ciano; disabled preserva indicação de estado. Não substituir select.input por esse padrão.

Se a largura não comportar texto + gap + ícone + padding, aumente a coluna ou o min-width da tabela e use região nomeada de rolagem local. Ranking Pastola usa mínimo 480px, com cabeçalho de posição de 48px no mobile; o documento não deve ganhar scroll horizontal. Wrappers roláveis precisam conter também os rótulos sr-only posicionados, usando position:relative, para esses textos não escaparem da área rolável. Não use overflow global para ocultar dados.

Aplicado em Stats (tabela, cards e explicações), Pastola Ranking (quatro cabeçalhos), Jogadores (histórico e mapas), details de Rodadas, template legado de prévia e Ranking CJ League. Mais escalados e tabelas de histórico sem ordenação continuam estáticas. Os listeners, conteúdo de dados e estado das telas ficam nos módulos originais. O sorter legado independente de Histórico não usa este componente; migrações futuras devem trocar os cabeçalhos clicáveis por buttons nativos e adotar esse mesmo padrão, sem copiar a implementação visual antiga.


## Tema de equipe CJ7 (opt-in)

`styles/cj7-team-theme.css` centraliza as cores já usadas nas molduras oficiais por `[data-cj7-team="ID_ESTAVEL"]`. `--cj7-team-color` é a cor exata da foto e das bordas das estatísticas; `--cj7-team-heading-color` é uma variante acessível para texto, sem mudar a marca do logo. O fallback é borda neutra e texto principal. Aplique apenas a equipes da edição CJ7 confirmadas, nunca por nickname ou a históricos sem contexto correspondente.

Primitivas: `cj7-team-portrait` envolve a foto quadrada completa em 80×80px, com borda uniforme1px, padding zero e object-fit:contain, sem faixas de letterbox ou corte do rosto; `cj7-team-stat` usa borda1px, padding8, interior transparente e valores alinhados na base; `cj7-team-title` alinha logo oficial e nome com gap12. Fotos e estatísticas herdam o mesmo token do ancestral; não duplique mapas de cores nas rotas. Texto dos dados mantém as cores canônicas, e marca-d'água decorativa continua atrás do conteúdo. Essas molduras se destinam a cards e métricas editoriais, não às células das tabelas densas.


## Texto branco em ações laranja

Ações com fundo laranja sólido, incluindo “Visão completa”, usam texto e ícones currentColor brancos com `--action-orange-text`. O fundo da variante de ação é `--action-orange-bg`, com estados hover/active/disabled próprios, para contraste mínimo AA4.5:1. O laranja da marca permanece #FF5500; chips, badges, links e tints mantêm suas cores existentes. Prefira `.btn-primary` e tokens em vez de valores locais. Os estados disabled preservam texto legível com fundo opaco mais apagado, sem reduzir opacity do botão inteiro. Detalhes de variantes, contraste e QA em [Ações sólidas laranja](docs/design/orange-actions.md).

---

## Playoff Bracket — Padrão Valve CS2 Major (Pick'em)

Inspirado no design oficial de Playoffs dos Majors da Valve (PGL Copenhagen 2024), este padrão estrutura a fase eliminatória do Pick'em em uma árvore geométrica conectada, acompanhada do painel de telemetria da Moeda/Troféu e checklist de desafios.

### 1. Anatomia e Tokens
- **Container Tático (`.valve-pickem-shell`)**: Fundo escuro `--bg-canvas` (`#0A0A0F`) com gradientes radiais ciano (`rgba(14, 165, 233, 0.04)`) e laranja (`rgba(212, 68, 0, 0.04)`), borda `--border-default`.
- **Navegação de Etapas (`.valve-stage-pill`)**: Abas em pílula (`Fase de Grupos`, `Playoffs`). A aba ativa recebe glow ciano (`rgba(14, 165, 233, 0.12)`, borda ciano e sombra suave).
- **Painel Esquerdo (`.valve-coin-panel`)**:
  - **Medalha/Moeda 3D (`.valve-coin-display`)**: Emblema metálico com insígnia da edição e contador de nível inferior (`.valve-coin-badge-count`).
  - **Checklist de Desafios (`.valve-checklist`)**: Itens com estado concluído (`.completed`, fundo verde suave e checkmark branco) ou pendente (`.pending`, troféu cinza).
  - **Leaderboard Ativo (`.valve-mini-leaderboard`)**: Tabela de pontuação da comunidade/amigos com insígnia da medalha e valores tabulares.
- **Árvore de Eliminação (`.valve-bracket-tree`)**:
  - **Slot de Equipe (`.bracket-team-slot`)**: Card horizontal de 44px de altura mínima, contendo logo oficial 22×22px (`.bracket-team-logo`) e nome em caixa alta (`.bracket-team-name`).
  - **Slot Vazio (`.bracket-team-slot.empty`)**: Borda tracejada suave com o texto `Make Your Pick` / `Faça seu Palpite`.
  - **Slot Selecionado (`.bracket-team-slot.picked`)**: Realce com fundo ciano translúcido, borda ciano `#0EA5E9` e halo luminoso.
  - **Linhas Conectoras (`.bracket-line-path`)**: Traçado vetorial SVG unindo os confrontos. O caminho da equipe vencedora é ativado em ciano brilhante (`.active`).
  - **Pedestal do Campeão (`.bracket-champion-box`)**: Destaque central final com troféu oficial da CJ7 (`/assets/brand/cj7/trophy.png`), texto dourado `#F59E0B` e aura radiante.
- **Badge de Status (`.valve-picks-badge`)**: Contador em pílula tática no canto inferior direito (`MADE 0/3 PICKS`). Fica vermelho/alerta enquanto incompleto e ciano quando todos os palpites são realizados.
- **Card de Compartilhamento e Exportação dos Playoffs (`modules/pickem-pdf.js`)**:
  - Renderização no aspect ratio exato do app (~2.46:1, `1920×780`), eliminando gaps desnecessários e mantendo enquadramento tight sobre o conteúdo.
  - Estrutura em 3 colunas de chaveamento (Semifinais MD3, Grande Final MD3 e Pódio do Grande Campeão com troféu oficial), conectores em chave com caminhos ativos em ciano, cabeçalho oficial com `@handle` e rodapé canônico com badge de status dos palpites, infos da CJ7 e marcas dos patrocinadores oficiais (`ClansBR` e `Flabicar Veículos`).

### 2. Acessibilidade e Interação
- Alvo mínimo de toque de 44×44px em todos os slots clicáveis.
- Navegação completa por teclado com contorno de foco visível (`:focus-visible`) ciano de 2px.
- Transições rápidas composite-only (`transform` e `opacity` entre 150ms e 200ms).
- Compatibilidade nativa com `prefers-reduced-motion` (desativa transições e pulsações luminosas).



---

## 07. Sistema de Emblemas Colecionáveis, Troféus e Moedas Evolutivas (CJ-EMBLEMS)

Especificação canônica para o ecossistema de insígnias, moedas comemorativas e troféus atrelados à conta do jogador (`/conta`), ao ranking geral e ao chip de perfil da Copa Junge & CJ League.

### 1. Hierarquia de Tiers e Raridades
- **Bronze (`--tier-bronze-*`)**: `#CD7F32` com glow suave. Destinado a participações e 3º lugares.
- **Prata (`--tier-silver-*`)**: `#C0C0C0` com reflexos cromados. Destinado a vice-campeões e nível 2 de palpites.
- **Ouro (`--tier-gold-*`)**: `#FFD700` com glow dourado intenso. Destinado a campeões e nível 3 de palpites.
- **Esmeralda (`--tier-emerald-*`)**: `#10B981` com halo verde radiante. Nível de alta performance (6 acertos no Pick'em de Playoffs).
- **Diamante (`--tier-diamond-*`)**: `#0EA5E9` (Ciano HUD) com facetas cristalinas prismáticas. Prestígio máximo (gabarito de playoffs / 100% de precisão).
- **Lendário (`--tier-legendary-*`)**: `#FF5500` (Laranja FACEIT). Títulos históricos e anéis oficiais de campeonato.

### 2. Categorias Oficiais de Emblemas
1. **Troféus & Pódios (`category: "trophy"`)**:
   - `trophy-pastola-gold.png`: Campeão do Pastola (1º Lugar - Pote de Ouro)
   - `trophy-pastola-silver.png`: Vice-Campeão do Pastola (2º Lugar - Prata)
   - `trophy-pastola-bronze.png`: 3º Lugar do Pastola (Bronze)
   - `trophy-pickem-gold.png`: Campeão Geral do Pick'em (1º Lugar - Ouro)
   - `trophy-pickem-silver.png`: Vice-Campeão Geral do Pick'em (2º Lugar - Prata)
   - `trophy-pickem-bronze.png`: 3º Lugar Geral do Pick'em (Bronze)
2. **Moedas de Pick'em (`category: "coin"`)**:
   - `coin-pickem-group-stage.png`: Moeda comemorativa de participação na Fase de Grupos
   - `coin-playoff-bronze.png`: Moeda Evolutiva de Playoffs — Nível 1 (Bronze)
   - `coin-playoff-silver.png`: Moeda Evolutiva de Playoffs — Nível 2 (Prata)
   - `coin-playoff-gold.png`: Moeda Evolutiva de Playoffs — Nível 3 (Ouro)
   - `coin-playoff-emerald.png`: Moeda Evolutiva de Playoffs — Nível 4 (Esmeralda)
   - `coin-playoff-diamond.png`: Moeda Evolutiva de Playoffs — Nível 5 (Diamante)
3. **Pins de Equipe / Legado de Atleta (`category: "team_pin"`)**:
   - `badge-team-refluxo.png`: Pin esmaltado da equipe Refluxo (atrelado aos jogadores escalados no elenco)
   - Pins gerados para cada equipe participante do circuito (`gnus`, `luminoia`, `natus-vintchere`, `pina`, `semxocah`, etc.)
4. **Legado Competitivo & Vínculo Steam (`category: "steam_legacy"`)**:
   - `ring-champion-steam.png`: Anel Oficial de Campeão CJ (validado por Steam ID)
   - `medal-runnerup-steam.png`: Medalha Oficial de Finalista / Vice CJ
   - `pin-veteran-steam.png`: Pin de Jogador Verificado / Veterano da Comunidade

### 3. Componentes Canônicos (React / CSS)
- **`<UserBadgeItem />`**: Elemento base com moldura tátil, glow condicional de tier e tooltip.
- **`<BadgeShowcase />`**: Grid responsivo com filtro por categoria, badges equipadas e modal de inspeção 3D.
- **Classes Utilitárias**: `.badge-frame`, `.badge-frame.tier-[bronze|silver|gold|emerald|diamond|legendary]`, `.badge-equipped-tag`, `.badge-grid`.


### 4. Integração do Painel Permanente da Moeda & Perfil Refinado
- **Dashboard Permanente da Moeda (`.persistent-coin-dashboard`)**: Exibido no topo das opções de picks nas telas de Pick'em, garantindo que o progresso dos 6 desafios e a evolução da Moeda (Bronze -> Diamante) estejam permanentemente visíveis em todas as rodadas e playoffs.
- **Hero de Perfil Gamer (`.profile-hero-banner`)**: Header dinâmico com avatar gamer, contorno reativo à raridade da insígnia equipada, nickname em destaque (`Bebas Neue`), escudo de time oficial (`.profile-team-badge`) e slot de insígnia em destaque (`.profile-equipped-badge-card`).
- **Arquitetura em Abas do Perfil**:
  - `Aba 1: Vitrine de Colecionáveis` (Grid tátil de emblemas possuídos, filtros de categoria, inspeção 3D e ação de equipar).
  - `Aba 2: Identidade Competitiva & Contas Conectadas` (Campos estilizados + Hub de conexões Steam e FACEIT).
  - `Aba 3: Segurança & Notificações` (Alteração de senha e switches táteis de alertas de pastéis e rodadas).

### 5. Padronização de Inputs, Simetria de Cards e Regras de Ranking
- **Inputs Canônicos (`.input`, `.form-group`, `.form-label`)**:
  - Altura mínima: `44px` (alvo tátil WCAG AA).
  - Background: `var(--bg-surface)` (`#13131A`), hover `#171724`.
  - Bordas: `1px solid var(--border-default)` (`#2D2D3D`), hover `#3D3D4D`.
  - Foco: `:focus-visible` com borda Laranja FACEIT (`#FF5500`) e glow difuso `0 0 0 3px rgba(255, 85, 0, 0.2), 0 0 12px rgba(255, 85, 0, 0.12)`.
  - Labels: `11px`, `font-weight: 700`, uppercase, `letter-spacing: 0.5px`, cor secundária `#A1A1AA`.
- **Simetria Rigorosa de Cards (`.profile-forms-grid`, `.profile-card-equal`)**:
  - Grid de 2 colunas com `align-items: stretch` para que ambos os lados compartilhem exatamente a mesma altura total.
  - Coluna Esquerda (`.profile-card-equal`): dados do jogador (Nickname, Nome Completo, E-mail, sem pronomes) com botão de salvar fixado na base.
  - Coluna Direita (`.profile-connections-col`): comporta os 2 cards de serviço (Steam e FACEIT) divididos simetricamente (`flex: 1 1 0`), garantindo alinhamento pixel-perfect do topo ao rodapé.
- **Fixação Obrigatória de Ações na Base dos Cards (`.card-action-pinned`, `.card-pinned-action`, `.profile-card-equal`)**:
  - Todo card que contenha botões de ação (ex.: Salvar Preferências, Atualizar Senha, Salvar Alterações, Sincronizar Conquistas) deve estruturar o conteúdo superior em um contêiner elástico (`.card-content-top` ou `.service-content-top` com `flex: 1 1 auto`) e fixar o botão/grupo de ações no rodapé com `.card-action-pinned` (`margin-top: auto; padding-top: 20px;`).
  - Em grids pareados com alturas esticadas (`align-items: stretch`), todos os botões de ação compartilham rigorosamente a mesma linha de base horizontal, descansando no maior padding (24px) do rodapé do card, eliminando botões flutuantes em cards com menor volume de campos.
- **Automatização do Checklist de Desafios da Moeda (Read-Only / Telemetria de Picks)**:
  - Os 6 desafios de progressão da Moeda da Copa Junge 7 são preenchidos **exclusivamente de forma automática** pelo motor de apuração da plataforma.
  - O usuário **não pode e não possui controles para marcar ou alternar** manualmente o checklist.
  - A conclusão de cada etapa é disparada estritamente pelo status real das apostas: ativação do passe antes do torneio, envio dos palpites de grupos no prazo, conquista de 5 acertos na fase inicial, confirmação do chaveamento de playoffs, acerto dos 2 finalistas e acerto do campeão supremo.
  - Na interface, os itens do checklist são *read-only telemetry status cards* com `cursor: default`, indicando o estado apurado (`✓ Concluído` ou `Pendente`) e seu gatilho de validação do sistema.
- **Tabela Projetada (`.projected-table`)**:
  - Alinhamento horizontal rigoroso de divisores (`border-bottom: 1px solid rgba(255,255,255,0.08)` e `vertical-align: middle` em todas as células).
  - Célula de equipe (`td.td-team`) mantém display nativo de célula de tabela, utilizando um contêiner flex interno (`.td-team-content`) para ícone e nome, evitando quebras de linha ou degraus visuais.
- **Regras do Ranking de Pick'ems**:
  - Tratado canonicamente como "Ranking" (não "Ranking de Amigos").
  - A ordenação e exibição no leaderboard reflete estritamente a quantidade de palpites acertados (`X acertos`), definindo o campeão dos Pick'ems sem exibir moedas no ranking.
- **Ausência de Duplicação no Chaveamento dos Playoffs**:
  - O chaveamento eliminatório (árvore de mata-mata) renderiza em largura total desobstruída (`.valve-bracket-viewport`), sem replicar moedas, missões ou ranking lateral, que já residem permanentemente no cabeçalho superior.

### 6. Telemetria HUD de Estatísticas & Comparador Head-to-Head 1v1
- **Seletor de Visualização Segmentado & Ação de Reset Desacoplada (`.stats-controls-actions`)**:
  - **Seletor Segmentado Independente (`.stats-segmented-view`, `.stats-segment-btn`)**:
    - Controle segmentado com fundo escuro (`#0A0A0F`), borda sutil (`#2D2D3D`) e botões com ícones SVG e labels claras ("Times" com grid de 4 quadrantes e "Tabela" com grid de linhas).
    - Estado ativo com elevação (`#1F1F2E`), texto branco de alto contraste e borda translúcida, eliminando qualquer ambiguidade de navegação.
  - **Ação de Limpar Filtros Desacoplada (`.stats-reset-btn`)**:
    - Botão de ação secundária independente posicionado ao lado do seletor, com ícone de reset circular (`rotate-ccw`), hover translúcido e foco tátil claro, garantindo distinção imediata entre "trocar modo de visualização" e "resetar filtros aplicados".
- **Remoção de Pílulas Rápidas**:
  - A linha de botões de filtros rápidos (`.stats-quick-filters`) foi descontinuada do fluxo principal conforme feedback direto do usuário, mantendo a tela limpa e focada nos filtros padrão (time, rodada, mapa, ordenação) e na telemetria comparativa.
- **Comparador Head-to-Head 1v1 Condicional & Animado (`.h2h-drawer`)**:
  - **Abertura Condicional**: O comparador não inicia mais aberto por padrão. Permanece oculto com 0 ou 1 atleta selecionado, abrindo dinamicamente apenas quando o segundo atleta for selecionado.
  - **Animação Suave de Entrada (`h2hDrawerSlideIn`)**: Animação física de 240ms com curva `cubic-bezier(0.16, 1, 0.3, 1)` combinando opacidade (`0 -> 1`) e deslocamento vertical (`translateY(-12px -> 0)`), composite-only a 60fps com respeito estrito a `prefers-reduced-motion`.
  - **Ação de Fechamento / Limpeza (`.h2h-close-btn`)**: Botão "Limpar comparação" integrado no cabeçalho do drawer (`.h2h-top`) com ícone de fechar (`✕`), resetando ambos os slots para o estado limpo.
  - **Banner de Seleção Pendente (`.h2h-pending-bar`)**: Barra sutil exibida quando exatamente 1 atleta é clicado, indicando visualmente qual slot foi preenchido (Ciano ou Laranja) e instruindo o usuário a clicar no segundo atleta para iniciar a comparação.
  - **Telemetria de Duelo Ciano vs Laranja**: Duelo direto entre Jogador 1 (Destaque Ciano HUD `#0EA5E9`) vs Jogador 2 (Destaque Laranja FACEIT `#FF5500`), com barras comparativas de telemetria horizontal (`.telemetry-bar-wrap`, `.bar-left`, `.bar-right`) e formatação mono tabular (`tabular-nums font-mono`).
    - K/D Ratio
  - Destaque em verde (`.color-good` / `#22C55E`) para a métrica superior entre os dois confrontantes.
- **Cards Interativos de Atletas (`.players-dynamic-grid`, `.player-card-interactive`)**:
  - Grid responsivo de cards com avatar oficial (`playerPhoto`), escudo do time (`teamLogo`), e insígnia de Tier visual (`TIER S+`, `TIER S`, `TIER A`, `TIER B`).
  - Interação direta: clicar em qualquer atleta carrega-o no Slot 1 (Ciano) ou Slot 2 (Laranja) do comparador 1v1 com feedback visual de seleção (`.selected-left` e `.selected-right`).
  - Preservação da visualização em tabela acessível em largura total (`.stats-table`, `.stats-scroll`) para auditoria densa de métricas.

### 7. Apostuca & Pastola: Pote Vivo, Stepper de Payout e Pódio de Magnatas
- **Ticker de Apostas Recentes (`.pastola-ticker-banner`)**:
  - Banner dinâmico com gradiente escuro (`linear-gradient(90deg, #1E120A, #181822, #101018)`) e borda sutil laranja (`rgba(255, 85, 0, 0.3)`).
  - Ícone pulsante do Pastel (`.ticker-icon` com animação `pulse-pastel` e imagem transparente `/assets/pastuca.png`).
  - Feed horizontal de destaques (`.ticker-content`, `.ticker-highlight`) conectado 100% à telemetria real das apostas aceitas na comunidade (sem fallbacks ou dados mockados em produção).
- **Pastômetro / Pastucômetro Telemétrico (`.pastometro-card`)**:
  - Card de telemetria térmica da rodada com contagem total de pastéis em trânsito no ecossistema (`.pastometro-val` com BEBAS NEUE, `tabular-nums` e suporte visual `/assets/pastuca.png`), calculado dinamicamente a partir dos acordos aceitos e do risco de cada participante.
  - Indicador de temperatura dinâmico (`INICIAL`, `AQUECENDO`, `ALTA`, `FERVENDO`) e contagem ativa real de duelos em andamento.
  - Termômetro visual de progresso (`.thermo-track`, `.thermo-fill`) com gradiente Ciano-Dourado-Laranja (`linear-gradient(90deg, #0EA5E9, #F59E0B, #FF5500)`) e brilho térmico (`box-shadow: 0 0 14px rgba(255, 85, 0, 0.5)`).
- **Card de Duelo Ativo com Simulador de Aposta & Stepper Tátil (`.duel-card`)**:
  - Confronto 1v1 real agendado na rodada (`.duel-versus-grid`), derivado de `state.matches`, exibindo equipes/atletas, avatares, roles e badge de odds (`.duel-odds` com tipografia mono tabular).
  - **Stepper Tátil (`.stepper`, `.step-btn`)**:
    - Botões de incremento/decremento (`−` e `+`) com dimensões estritamente superiores a 44px (`min-width: 44px; min-height: 44px;`), em conformidade rigorosa com diretrizes de acessibilidade tátil WCAG AA.
    - Contador centralizado (`.pastel-count-display`) com BEBAS NEUE, `tabular-nums` e ícone canônico `/assets/pastuca.png`.
  - **Cálculo Dinâmico de Retorno (`.payout-preview`)**:
    - Retorno estimado proporcional às odds do confronto (`font-variant-numeric: tabular-nums; font-family: var(--font-mono); color: var(--status-success)`).
  - **Ação Pinada na Base (`.card-action-pinned`, `.btn-orange`)**:
    - Botão primário "Bancar Desafio" estruturado com `margin-top: auto; padding-top: 20px;` e variante sólida Laranja FACEIT (`var(--action-orange-bg)`), abrindo diretamente o diálogo oficial de criação de proposta com o confronto e a quantidade pré-selecionados.
- **Pódio dos Magnatas do Pastel (`.podium-grid`, `.podium-item`)**:
  - Pódio gamificado dos maiores magnatas de pastéis da temporada CJ7 derivado diretamente de `service.meter()`:
    - 1º Lugar (`.podium-item.rank-1`): Borda e coroa Dourada `#F59E0B`, gradiente elevado, tag canônica `"REI DO PASTEL"`, saldo positivo realizado e contagem de vitórias/acordos.
    - 2º Lugar: Destaque Prateado `#CBD5E1`, tag `2º`, saldo e vitórias/acordos.
    - 3º Lugar: Destaque Bronzeado `#D97706`, tag `3º`, saldo e vitórias/acordos.
  - Estado vazio honesto quando ainda não houver acordos homologados na edição. Proibição de mockar nomes de participantes.
- **Resolução Canônica de Identidade e Eliminação de `@Jogador CJ`**:
  - Resolução de username prioritária via `raw_user_meta_data->>'username'`. Na ausência deste, utiliza o prefixo do email da conta (`split_part(email, '@', 1)`), com fallback para `desafiante`.
  - Proibição estrita de exibir o rótulo legado `@Jogador CJ` ou `@JogadorCJ` em cards, avatares, tabelas e pódios.
- **Preservação Integral de Compatibilidade**:
  - Manutenção completa de todas as abas históricas e administrativas (`open`, `accepted`, `completed`, `cancelled`, `mine`, `meter`, `result-admin`), diálogos de termos, contestações e chamadas RPC com `services/apostuca.js`.

### 8. Hub de Missões & Evolução Interativa da Moeda da CJ7
- **Hero da Moeda 3D & Progressão de Checkpoints (`.missions-hero-panel`)**:
  - Painel de destaque com gradiente radial profundo (`radial-gradient(circle at 50% 20%, rgba(14, 165, 233, 0.18) 0%, rgba(19, 19, 26, 0.95) 50%, rgba(10, 10, 15, 0.98) 100%)`) e borda ciano com glow difuso (`box-shadow: 0 0 32px var(--color-hud-cyan-dim)`).
  - Caixa de inspeção 3D da Moeda dos Playoffs (`.missions-coin-3d-box` e `.missions-coin-img`), com zoom interativo no hover e abertura direta do modal de inspeção 3D ao clique.
  - Badge de Tier Luminoso (`.missions-tier-badge` em Bebas Neue) e descrição contextualizada do estágio (`.missions-subtext`), informando exatamente o próximo requisito para evolução da medalha.
  - Barra de Progresso Tátil (`.missions-bar-track`, `.missions-bar-fill`) com gradiente Laranja FACEIT para Ciano HUD e 5 checkpoints oficiais destacados (`.checkpoint-tier.achieved`):
    - `● Bronze (1-2 desafios)`
    - `● Prata (3 desafios)`
    - `● Ouro (4 desafios)`
    - `● Esmeralda (5 desafios)`
    - `● Diamante (6 desafios - Gabarito)`
  - Faixa de Simulação Reativa (`.simulation-control-strip`, `.sim-btn`):
    - Controles de teste in-place para inspecionar e validar visualmente a transição fluida da medalha entre os níveis Bronze, Prata, Ouro, Esmeralda e Diamante (disponível em ambiente de desenvolvimento/testes via `process.env.NODE_ENV !== 'production'`, estritamente oculta na compilação de produção).
- **Checklist dos 6 Desafios Canônicos (100% Automático e Read-Only)**:
  - Os 6 desafios da Moeda da Copa Junge 7 são preenchidos **exclusivamente via telemetria automatizada** com base no status real dos palpites:
    - `DESAFIO 01`: Ative seu passe da Copa Junge 7
    - `DESAFIO 02`: Envie os palpites da Fase de Grupos
    - `DESAFIO 03`: Faça 5 escolhas corretas na Fase de Grupos
    - `DESAFIO 04`: Envie os palpites da Fase de Playoffs
    - `DESAFIO 05`: Acerte 2 escolhas corretas nas Semifinais
    - `DESAFIO 06`: Acerte a equipe Campeã da Copa Junge 7
  - Cards passivos (`.challenge-row-item`, `cursor: default`) sem elementos clicáveis manuais pelo usuário final, preservando a verdade da plataforma.
  - Indicadores com `.challenge-checkbox` estilizado e tag de status (`.challenge-status-tag.done` com `✓ Concluído` ou `.challenge-status-tag.pending` com `Pendente`).
- **Leaderboard Geral de Acertos do Pick'em**:
  - Classificação dos participantes orientada pela quantidade de acertos obtidos nos palpites (`X acertos`), com destaque ciano para o usuário autenticado `(Você)`.
- **Navegação Integrada no Pick'em (`src/components/pickem/PickemReact.tsx`)**:
  - Adição da aba dedicada `{ id: "missions", label: "Missões da Moeda" }` no seletor de visualizações do Pick'em, convivendo harmoniosamente com "Meus palpites" e "Ranking".

### 9. Catálogo Completo dos 16 Colecionáveis 3D & Modo Galeria Integral
- **Mostruário Completo dos 16 Colecionáveis (`.gallery-grid`, `.gallery-card`)**:
  - Grid responsivo de alta densidade (`grid-template-columns: repeat(auto-fill, minmax(240px, 1fr))`) exibindo os 16 itens canônicos 3D da plataforma Copa Junge:
    - 6 Moedas do Pick'em: Moeda Fase de Grupos + Moedas Evolutivas dos Playoffs (Bronze Nível 1, Prata Nível 2, Ouro Nível 3, Esmeralda Nível 4 e Diamante Nível 5).
    - 3 Troféus do Pastola: Campeão Ouro (1º Lugar), Vice-Campeão Prata (2º Lugar) e 3º Lugar Bronze.
    - 3 Troféus do Pick'em: Campeão Geral Ouro (1º Lugar), Vice-Campeão Geral Prata (2º Lugar) e 3º Lugar Geral Bronze.
    - 1 Pin de Equipe: Pin de Atleta Refluxo (Legado de Equipe).
    - 3 Insígnias de Legado Steam: Anel de Campeão Oficial CJ (Ouro 24k / Lendário), Medalha de Vice-Campeão CJ (Prata Esterlina) e Pin de Jogador Verificado (Titânio / Diamante).
  - Cards com efeito estúdio 3D (`background: radial-gradient(circle at 50% 20%, #222230 0%, #13131A 100%)`), elevação no hover (`transform: translateY(-4px) scale(1.02)`), container de imagem com drop-shadow profundo (`.gallery-img-box`, `.gallery-img`), tag contextualizada (`.gallery-cat-tag`), tipografia de display (`.gallery-title` em Bebas Neue), lore de conquista (`.gallery-desc`) e rodapé com pílula de tier e call-to-action `"Inspecionar 3D →"` (`.gallery-footer-row`).
- **Barra de Filtros por Categoria com Contadores Reativos (`.badge-filter-bar`, `.badge-filter-pill`)**:
  - Pílulas táteis de filtro com estado `.active` e contadores dinâmicos:
    - `Todos os 16 Colecionáveis (16)`
    - `🎖️ Moedas do Pick'em (6)`
    - `🥟 Troféus do Pastola (3)`
    - `🏆 Troféus do Pick'em (3)`
    - `🛡️ Pins de Equipe (1)`
    - `🔥 Legado Steam (3)`
- **Integração com Modal de Inspeção 3D (`BadgeInspectionModal`)**:
  - Inspeção detalhada de qualquer item com imagem ampliada, metadados de categoria e temporada, critérios de desbloqueio, lore e botão de equipar/destacar no perfil para emblemas desbloqueados.
- **Modo Galeria Integrado na Conta (`src/components/conta/AccountApp.tsx`)**:
  - Seletor elegante de visualização na aba de Vitrine: alternância fluida entre `"Meus Colecionáveis (N)"` (apenas os itens já conquistados pelo usuário autenticado) e `"Catálogo Completo (16)"` (mostruário canônico dos 16 colecionáveis 3D).
  - Componente desacoplado e reutilizável `EmblemCatalog` (`src/components/ui/emblem-catalog.tsx`).

### 10. Sincronização Canônica do Design System nos 5 Arquivos Oficiais & Dossiê de UI/UX (Fluxo 7)
- **Matriz de Sincronização Canônica nos 5 Arquivos Oficiais**:
  - `styles/design-system.css`: Centralização consolidada de todos os tokens CSS, utilitários, temas de tier e regras de layout tátil (`.card-action-pinned`, `.profile-card-equal`, `.pastometro-card`, `.thermo-track`, `.thermo-fill`, `.stepper`, `.podium-grid`, `.stats-quick-filters`, `.stat-pill`, `.h2h-drawer`, `.missions-hero-panel`, `.challenges-list`, `.challenge-row-item`, `.gallery-grid`, `.gallery-card`, `.badge-filter-bar`).
  - `src/app/globals.css`: Port integral de classes e variáveis para integração contínua com Tailwind CSS v4 e shadcn/ui.
  - `DESIGN_SYSTEM.md`: Especificação viva de engenharia de software e diretrizes canônicas de design cobrindo os 7 fluxos oficiais.
  - `design-system/index.html`: Catálogo navegável e mostruário visual estático demonstrando as 12 seções de componentes e árvores de estado para conferência em navegador.
  - `src/components/ui/index.ts`: Ponto único de exportação dos componentes React desacoplados com tipagens TypeScript estritas.
- **Dossiê Consolidado dos 6 Fluxos Implementados**:
  - **Fluxo 1 (Perfil & Colecionáveis - `be9e7de`)**: Hero gamer com avatar reativo ao tier equipado, mini-insígnia de 24x24px no header/ranking, arquitetura em 3 abas e alinhamento simétrico de formulários com `.profile-card-equal` e `.card-action-pinned`.
  - **Fluxo 2 (Pick'em & Playoffs Valve - `0a8490d`)**: Painel permanente de progresso da moeda no topo do Pick'em e Chaveamento de Playoffs em largura total no padrão Valve CS2 Major (PGL Copenhagen 2024), com conectores SVG dinâmicos e slots de 44px ao toque.
  - **Fluxo 3 (Telemetria HUD & Comparador 1v1 - `6bb6fe4`)**: Quick filters táteis (`.stats-quick-filters`, `.stat-pill`), grid interativo de cards com click-to-compare e gaveta Head-to-Head 1v1 (`.h2h-drawer`) com duelo de cores Ciano vs Laranja e barras de proporção relativas via CSS `scaleX()`.
  - **Fluxo 4 (Pastola / Apostuca: Pote Vivo & Stepper - `0c673bf`)**: Pote vivo com termômetro dinâmico de liquidez (`.pastometro-card`, `.thermo-track`, `.thermo-fill`), simulador com stepper de incremento `[− / +]` (`.stepper`), cálculo dinâmico de retorno proporcional às odds e pódio dos 3 maiores magnatas do pastel (`.podium-grid`, `.podium-item`).
  - **Fluxo 5 (Hub de Missões & Evolução da Moeda - `86ea481`)**: Hero com inspeção 3D da moeda e barra de progresso com 5 checkpoints oficiais (Bronze a Diamante), checklist dos 6 desafios canônicos 100% automático e read-only (telemetria passiva sem checkboxes manuais) e ranking geral de acertos.
  - **Fluxo 6 (Catálogo Completo dos 16 Colecionáveis 3D - `654799e`)**: Grid de alta densidade (`.gallery-grid`, `.gallery-card`) com todos os 16 itens canônicos (6 moedas, 3 troféus Pastola, 3 troféus Pick'em, 1 pin de equipe, 3 itens Steam), barra de filtros reativa por categoria (`.badge-filter-bar`) e modo galeria integrado na área de Conta (`AccountApp.tsx`).
- **Garantias Anti-Slop & Governança**:
  - Respeito integral aos contratos táteis mínimos de 44px (`min-height: 44px; min-width: 44px`).
  - Fontes display em Bebas Neue para títulos e impacto visual, mono para valores numéricos e estatísticas (`tabular-nums`).
  - Cores semânticas consolidadas: Ciano HUD (`#0EA5E9`), Laranja FACEIT (`#D44400` / `#BF3F00`), Ouro (`#FFD700`), Prata (`#C0C0C0`), Esmeralda (`#10B981`), Diamante (`#0EA5E9`) e Lendário (`#FF5500`).

### 11. Redesign Interativo de Pick'ems (Modo Confronto Canônico, Classificação ao Vivo e Moeda com Canal Alfa)
- **Modo de Exibição Canônico (Confronto)**:
  - O editor do Pick'em consolida a experiência de palpites na visualização tática imersiva **Confronto**:
    - **Confronto**: Duelos MD2 com pílulas rápidas de rodada (R1..R5 + Playoffs), HUD de progresso com contagem e deadline, cards MD2 com avatares/capitães e odds da torcida, e painel lateral de classificação projetada ao vivo com telemetria G-4.
  - Árvore de estado reativa compartilhada (`picks`, `tieSummary`, validação de deadline e rotinas de salvamento), com salvamento mobile persistente e desktop sticky.
- **Navegação de Rodadas & Playoffs por Pílulas Rápidas**:
  - Pílulas segmentadas de 44px (`.pickem-nav-container`, `.pickem-nav-pill`) para navegação instantânea entre as Rodadas 1 a 5 e a aba final de Playoffs, com badge numérico de status (`.pill-badge-count`).
- **HUD Tático de Progresso da Etapa**:
  - Indicador de status da rodada (`.pickem-hud`, `.pickem-hud-title`, `.pickem-hud-meta`), barra de progresso tátil (`.pickem-progress-track`, `.pickem-progress-fill`) com preenchimento relativo conforme os palpites são realizados, e botão de ação primário para salvar previsões (`.btn-primary`).
- **Cards de Duelo Tático MD2**:
  - Estrutura completa de confronto (`.pickem-match-card`, `.match-header-row`, `.match-status-tag`, `.match-teams-duel`), apresentando avatares circulares (`.team-badge-circle`), capitão em destaque (`.team-sub`), separador visual de versus (`.duel-vs-separator`) e opções de palpite táteis de 56px (`.tactical-pick-btn`, `.pick-result-label`, `.pick-odds-indicator`, `.pick-badge-active`).
- **Painel de Classificação Projetada ao Vivo**:
  - Painel lateral sticky em desktop (`.standings-preview-panel`, `.standings-preview-header`, `.standings-live-tag`) que calcula a pontuação e os critérios de desempate ao vivo conforme o usuário clica nas opções de vitória/empate, exibindo badges de zona de classificação G-4 (`.status-badge-g4`) e eliminação (`.status-badge-elim`), além de switcher de desempates manuais (`.tie-breaker-callout`, `.tie-breaker-btn`).
- **Prevenção de Quebra de Linha e Overflow no Ranking**:
  - Regra estrita em `.p-leader-row`: `flex-wrap: nowrap; gap: 8px;`, nome com `flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`, tag `(Você)` desacoplada como item flexível com `shrink-0` e coluna de contagem com `flex-shrink: 0; white-space: nowrap;` acompanhada de espaço não quebrável (`&nbsp;`) para impedir que expressões como "4 acertos" quebrem em duas linhas ou sobreponham textos em viewports compactas.
- **Assets de Moedas 3D com Canal Alfa Transparente (RGBA)**:
  - Todas as 6 moedas (`coin-pickem-group-stage.png`, `coin-playoff-bronze.png`, `coin-playoff-silver.png`, `coin-playoff-gold.png`, `coin-playoff-emerald.png`, `coin-playoff-diamond.png`) foram convertidas para canal alfa de 4 canais RGBA com corte perimetral suave, eliminando qualquer halo escuro ou fundo quadrado opaco sob filtros de `drop-shadow`.

### 12. Banner HUD de Cobertura da Apuração Oficial (Stats & Telemetria CJ7)
- **Banner HUD Telemetry (`.stats-coverage-hud`)**:
  - Componente informativo canônico que substitui textos brutos unstyled por um card escuro de alta fidelidade visual (`var(--bg-surface)` com radial gradient ciano translúcido, borda e hairline de destaque).
  - Borda lateral esquerda semântica (`border-left: 4px solid`):
    - **Âmbar** (`var(--status-warning, #F59E0B)`): cobertura parcial da temporada.
    - **Esmeralda** (`var(--status-success, #10B981)`): apuração 100% concluída.
    - **Ciano** (`var(--color-hud-cyan, #0EA5E9)`): telemetria padrão.
- **Top Bar com Status Badge e Sincronização Formatada**:
  - Badge em pílula (`.hud-coverage-badge`) com luz pulsante (`.hud-badge-dot` animado via `@keyframes hudPulse`) indicando o status operacional da apuração.
  - Título em Bebas Neue (`.hud-coverage-title`) com ícone SVG de escudo/apuração oficial.
  - Timestamp de sincronização (`.hud-coverage-sync`) devidamente tratado e formatado no fuso horário de Brasília (`DD/MM/YYYY, HH:mm:ss`), eliminando strings ISO cruas do layout visual.
- **Grid de Chips de Métricas Competitivas (`.hud-coverage-metrics-grid`, `.hud-metric-card`)**:
  - 5 cards compactos de alta densidade informativa:
    1. **Confrontos**: Quantidade de séries oficiais (ex: `14 MD2`) e selo da edição.
    2. **Mapas Totais**: Contagem consolidada de mapas disputados (ex: `28 mapas`).
    3. **Participantes**: Relação de atletas escalados no recorte (ex: `30/30 atletas`).
    4. **Demos Validadas**: Contagem de partidas com demo CS2 HLTV parseada (ex: `10/28 mapas`), acompanhada do timestamp formatado de sincronização do dataset (`Sync: 25/10/2026, 23:59`).
    5. **Contador CS2**: Telemetria da engine com eventos de flashes e ticks registrados (ex: `6/10 mapas`).
  - Efeito tátil de elevação no hover (`transform: translateY(-1px)`, realce de borda ciano e transição de 150ms).
- **Acessibilidade & Compatibilidade (WCAG AA)**:
  - Mantém o nó acessível nativo `<p id="stats-coverage" role="status" class="sr-only">` com a mensagem textual completa para leitores de tela e testes de integração, enquanto a casca visual rica (`.stats-coverage-hud`) recebe `aria-hidden="true"`.

### 13. Colecionáveis Transparentes (Canal Alfa Mandatório) & Pins dos 6 Times da CJ7
- **Fundo Transparente Mandatório (Canal Alfa RGBA)**:
  - Todos os colecionáveis do ecossistema Copa Junge (`public/assets/emblems/`) possuem obrigatoriamente canal alfa limpo de 4 canais (RGBA) com corte perimetral suavizado (`hasAlpha: yes`).
  - Nenhum colecionável pode apresentar fundo escuro, preto ou cinza sólido em volta do objeto.
  - O pipeline de extração removeu completamente o fundo de estúdio dos 9 troféus e insígnias legadas:
    - `trophy-pastola-gold.png`, `trophy-pastola-silver.png`, `trophy-pastola-bronze.png`
    - `trophy-pickem-gold.png`, `trophy-pickem-silver.png`, `trophy-pickem-bronze.png`
    - `ring-champion-steam.png`, `medal-runnerup-steam.png`, `pin-veteran-steam.png`
- **Pins Oficiais de Atleta dos 6 Times da CJ7 (`1254x1254` RGBA)**:
  - Composição canônica de medalhão metálico esportivo com chanfro duplo de titânio, disco central escurecido e anel de acento na paleta cromática oficial de cada equipe:
    1. **Refluxo** (`badge_team_refluxo`): Anel roxo elétrico (`#9333EA`) e dourado com raio central.
    2. **Luminoia Gaming** (`badge_team_luminoia`): Anel ciano HUD (`#0EA5E9`) com coroa neon.
    3. **Pina Gaming** (`badge_team_pina`): Anel esmeralda tático (`#10B981`) com abacaxi de combate.
    4. **Gnus Gladiators** (`badge_team_gnus`): Anel escarlate carmesim (`#DC2626`) com elmo gladiador.
    5. **Sem Xocah** (`badge_team_semxocah`): Anel laranja FACEIT (`#FF5500`) com raio elétrico.
    6. **Natus Vintchere** (`badge_team_natus`): Anel amarelo e preto (`#EAB308`) com brasão campeão.
- **Botão de Reset de Filtros Stateful (`.stats-reset-btn`)**:
  - Desacoplado das abas de visualização (`.stats-segmented-view`), operando com dois estados claros:
    - **Ativo** (`.stats-reset-btn.is-active`): Realce em laranja FACEIT com dot luminoso (`.stats-reset-dot`), indicando que existem filtros aplicados e permitindo restauração instantânea.
    - **Inativo/Neutro** (`.stats-reset-btn.is-idle`): Opacidade atenuada (45%) e estado desabilitado (`disabled`), evitando cliques redundantes e confusão com opções de navegação.

### 10. Arquitetura Canônica do Pastola Cartola CJ7 & Mercado

O ecossistema do **Pastola Cartola CJ7** segue rigorosamente os padrões de interface de fantasy esportivo competitivo de alta densidade, unificando a identidade monetária das Pastucas ($P), a dinâmica de campo e o dossiê tático dos atletas.

#### 1. Ícone Canônico da Moeda Pastuca (`.pastuca-coin`)
- Todas as instâncias onde valores monetários em Pastucas ($P) são exibidos (patrimônio total, saldo em caixa, valor de elenco, preço de atletas no mercado, no campinho ou no ranking de managers) utilizam o **asset oficial de pastel do app** (`/assets/pastuca.png`):
  - Em elementos HTML nativos/estáticos: `<span class="pastuca-coin" aria-label="Pastucas"></span>` ou `<img src="/assets/pastuca.png" alt="Pastucas" class="pastuca-coin">`.
- Classe CSS `.pastuca-coin`:
  - Dimensão: `1.35em` de largura por `1.15em` de altura (proporção áurea 1.75 do pastel frito original).
  - Alinhamento: `vertical-align: -0.18em` para paridade óptica milimétrica com os dígitos de display (`tabular-nums`).
  - Renderização: `object-fit: contain` e `background-size: contain`.
  - Sombra: `filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.4))`.

#### 2. Cenários de Mercado: Aberto vs Fechado (`.market-status-hud`)
- Painel permanente de telemetria de mercado no topo da visualização do time:
  - **Mercado Aberto (`.is-open`)**:
    - Tag verde esmeralda translúcida com indicador pulsante (`.live-dot`).
    - Exibe contagem regressiva precisa de fechamento (ex: `02d 14h 32m`).
    - Ativa botões de edição rápida em cada atleta no campinho (`.pitch-action-group`).
  - **Mercado Fechado (`.is-closed` / contêiner com `.market-closed`)**:
    - Tag vermelho perigo com ícone de cadeado.
    - Oculta botões de compra/venda/troca e exibe o aviso `.pitch-locked-notice`: `🔒 Escalação Travada · Parcial da Rodada ao Vivo`.

#### 3. Interações Táteis no Campinho 2-2-1 (`.fantasy-soccer-pitch`)
- Formação clássica de 5 atletas: 2 Atacantes (Linha de Frente / Entry), 2 Meias (Suportes) e 1 Defesa / Âncora.
- Controles individuais por card de atleta (`.pitch-action-btn`) — **Ícone Puro (Icon-first)**:
  - Dimensão: `32px × 32px` circular (`border-radius: var(--radius-full)`).
  - Alvo de toque acessível: `44px × 44px` através de pseudo-elemento `::after` (`inset: -6px`) conforme WCAG AA.
  - Alinhamento: Linha única horizontal (`.pitch-action-group` com `gap: 6px`), eliminando quebras de linha e texto truncado.
  - **Tornar Capitão (`.btn-captain`)**: Ícone estrela (`#FACC15`). Atribui badge dourado com coroa e ativação do bônus de **2.0x (dobro)** na pontuação da rodada. Quando ativo, ganha estado `.is-active` com preenchimento sólido ouro e glow.
  - **Trocar Atleta (`.btn-swap`)**: Ícone de setas duplas (`var(--color-hud-cyan)`). Redireciona ao Mercado de Atletas para contratação de substituto.
  - **Vender Atleta (`.btn-sell`)**: Ícone de remoção / lixeira (`var(--status-danger)`). Remove o atleta do gramado, abre slot de contratação e credita o valor integral da venda ao saldo em caixa do manager.

#### 4. Dossiê Tático de Scouts dos 30 Atletas Oficiais (`.scout-dossier-grid`, `.scout-card`)
- Substitui chips de texto por cartões esportivos de alta densidade:
  - Cabeçalho com foto oficial (`/assets/players/<nickname>.jpg`), logotipo do time (`/assets/teams/cj7/<team>.png`), nome e chip de Pote (Potes 1 a 5).
  - Preço em Pastucas (`.pastuca-coin`) e meta de manutenção de preço para valorização (`Meta: X.XX Rtg`).
  - Grade com métricas oficiais apuradas: Rating CJ7, K/D Ratio, ADR, HS%, Kills, Mortes, Assistências e Clutches Vencidos.
  - Filtros rápidos por Pote (`Todos`, `Pote 1`, `Pote 2`, `Pote 3`, `Pote 4`, `Pote 5`) e por Equipe via `.select` canônico com label único sem duplicidade, com **ícones vetoriais SVG (Icons8/Lucide) e zero emojis**.

#### 5. Regulamento Oficial de Pontuação do Pastola CJ7
As regras e pontuações oficiais homologadas da 7ª edição são:
1. **Kill (Eliminação)**: `+1.5 pontos` por oponente abatido.
2. **Assistência**: `+0.7 pontos` por assistência confirmada.
3. **Clutch 1vX Vencido**: `+2.0 pontos` por cada oponente eliminado no clutch.
4. **Morte**: `-1.0 ponto` por eliminação sofrida.
5. **Capitão**: Toda a pontuação do atleta escolhido como Capitão é dobrada (multiplicada por **2.0x / 2x**).

#### 6. Componentes de Ação do Campinho Pastola & Estados de Mercado
- **Botões de Ação do Campinho (`.pitch-action-group`, `.pitch-action-btn`)**:
  - Exibidos no estado **Mercado Aberto** para gestão ágil dos titulares no campinho tático.
  - Linha horizontal única de 3 botões circulares táteis (Capitão com bônus de 2.0x (dobro), Substituição e Venda), eliminando poluição visual, sobreposição e quebras de texto.
  - Alvo de toque acessível de 44px (`::after`), micro-interações suaves a 60fps com feedback tátil e alto contraste.
- **Indicador de Escalação Travada (`.pitch-locked-notice`)**:
  - Exibido automaticamente no estado **Mercado Fechado** (rodada em andamento).
  - Oculta os botões de ação e exibe o selo de segurança com o cadeado e parcial ao vivo: `🔒 Travado · Parcial: +X.XX pts (2x)` em verde (`--status-success`).
- **Padrão Anti-Wrapping para Chips e Badges (`.chip`)**:
  - Todas as tags, pills e status cards (`.chip`, `.chip-cyan`, `.chip-orange`, etc.) aplicam obrigatoriamente `white-space: nowrap !important` e `flex-shrink: 0 !important`.
  - Nenhuma coluna de tabela (ex: `Status` em tabelas de classificação) pode quebrar linhas em rótulos como `Playoffs (Seed 1)`. Largura mínima mandatória: `min-width: 155px`.
- **Comparador Head-to-Head 1v1 Canônico (`.h2h-drawer`, `.telemetry-row`)**:
  - Layout vertical composto por 4 linhas de telemetria independentes (`RATING CJ7`, `ADR (DANO MÉDIO)`, `HEADSHOT %`, `K/D RATIO`).
  - Cabeçalho de telemetria com número esquerdo (Ciano/Verde se superior), rótulo da métrica em cinza secundário centralizado e número direito (Laranja/Verde se superior).
  - Barras duplas com cantos arredondados full e preenchimento relativo (`.bar-left` e `.bar-right`), evitando compressão horizontal de métricas.
- **Home Portal Modular (`#flow-home`)**:
  - Arquitetura de 5 blocos canônicos: Hero com badge de fase e contagem regressiva de partida, Hub do Usuário (Pick'em e Pastola), Bento Grid de Telemetria Global (Partidas, Rounds, Kills, Média ADR), Grid 8+4 de Classificação e Destaques Estatísticos, e Banner de Acesso ao Drafter/Simulador.
