# AGENTS.md — Simulador CJ & Portal CJ League (simulador-cj7)

> **Instrução Primordial para Agentes Autônomos e Assistentes de IA:**
> Sempre deve haver **continuidade visual e funcional** entre as páginas do ecossistema. Qualquer nova funcionalidade, tela ou rota deve reutilizar o Design System canônico, os serviços centralizados e, obrigatoriamente, a mesma barra de navegação global.
>
> **REGRA FUNDAMENTAL — ZERO DADOS MOCKADOS (POLÍTICA ESTRITA):**
> **Nada que entra no site entra como dado mockado.** O portal e todas as suas interfaces (Perfil, Conta, Apostuca, Fantasy, Scout, Destaques, etc.) devem **sempre refletir os dados reais do perfil logado e atividades reais dos usuários e atletas**. É estritamente proibido inventar ou manter valores fictícios/mockados (ex: nomes como "Paulo Lazarini" ou "Pauletovski" como fallback forçado, saldo fictício de "142 pastucas", elo hardcoded "1842 Nv. 8", "Membro desde CJ1" estático, ou "Time A vs Time B"). Onde não houver dado preenchido ou apurado, exiba estado neutro, traço (`—`), zero (`0`), ou indicação amigável de início de trajetória.

---

## 1. Visão Geral do Projeto & Arquitetura

O `simulador-cj` (`simulador-cj7.vercel.app`) é o portal competitivo unificado da **Copa Junge** e **CJ League**, integrando:
1. **Dashboard & Estatísticas Globais (StatsCJ)**: Rankings em tempo real da FACEIT, pódios com medalhas de faca, líderes de métricas (Destaques), heatmap de horários (7x24) e distribuição de mapas.
2. **Simulador de Draft Oficial (CJ7)**: Sala interativa de escolha de jogadores em 4 rodadas com sorteio ponderado por PR, potes e cálculo tático.
3. **Scout & Dossiê Tático (`/scout`)**: Central analítica com arquétipos, aproveitamento em aberturas, duelos de abertura, estatísticas avançadas, rivalidades (*Pato* e *Carrasco*) e planejador de Map Pool.
4. **Pick'em Oficial**: Sistema comunitário de palpites com controle de deadline e leaderboard.
5. **Perfil do Jogador (`modules/player-profile.js`)**: Modal e visualização profunda de atletas com dados de clutches, rivalidades e histórico de partidas.

---

## 2. Regra de Continuidade: Navigation Bar Global Unificada

Todas as páginas do projeto (`/`, `/scout`, etc.) **devem apresentar a mesma barra de navegação** (`portal-header`), garantindo paridade de experiência em todo o domínio:

### 2.1 Estrutura do Header (`.portal-header`)
- **Nível 1 — Barra Principal (`.portal-bar`)**:
  - **Logo & Marca (`.portal-brand`)**: Logo oficial da liga (`/assets/CJL-logo-color-s1.png`) com link para `/`, título `Copa Junge` e kicker `A casa dos bagres`.
  - **Seletor de Temporada (`.portal-season-control`)**: Dropdown `#portal-season` com temporadas ativas e finalizadas (`Season 2`, `Season 1`, `Copa Junge 6`, `Copa Junge 5`, `Season 0`), acompanhado de badge de status (`.portal-status`).
  - **Menu de Utilidades (`.portal-utilities`)**:
    - Menu `Mais` com `Hub CJ6`, `Perfil de Jogador` (`/player`), Wrapped e Admin.
    - Botão `Entrar` (`#auth-nav-btn`) e Chip de usuário autenticado (`#user-nav-chip`) integrado com Supabase Auth via `localStorage` (`cj7_supabase_auth_session`).
- **Nível 2 — Navegação contextual de competições (`.portal-nav`)**:
  - **CJ League**: `Ranking`, `Destaques` e `Stats Globais`.
  - **Copa Junge**: abas `Classificação & Playoffs`, `Partidas & Clipes` e `Times`.
  - O menu `Comunidade` reúne `Pastola`, `Pick’ems`, `Apostuca` e `Rifas`.
  - O menu `Outros` / `CJ7` reúne `Hub CJ7`, `Simulador CJ7`, `Scout CJ7` e `Power Ranking`.
  - `Tendências da comunidade` fica dentro do Simulador CJ7; não deve aparecer como aba global.
  - `Times` abre, por hover ou clique, os atalhos dos times; `Todos os times` leva à lista geral e cada equipe abre `/times/[id]`.
  - As abas de dashboard usam `/?tab=[slug]`; itens de menu preservam a rota correspondente (`/scout`, `/ranking-oficial` etc.) e o contexto de edição.

### 2.2 Regra de isolamento entre CJ League e Copa Junge
- O seletor de competição e o seletor de temporada são a fonte do contexto ativo. A CJ League exibe somente as opções da liga; a Copa Junge exibe somente as opções do torneio.
- `Tendências da comunidade` é uma visualização interna do Simulador CJ7/Picks. Acesse pelo controle dentro do simulador; não crie link de tendências na navegação global.
- O slug legado `community` representa essa visualização CJ7 e deve permanecer fixado em `COPA_JUNGE_7`. Ele não representa tendências da CJ League.
- Ao selecionar CJ League, abra `Ranking` na temporada de liga e marque o contexto `league`. Mantenha o grupo da Copa Junge oculto durante esse contexto.
- Selecionar CJ League nunca pode abrir a tela `community`, o simulador ou dados CJ7. Para tendências próprias da liga, crie uma visualização e um slug dedicados, com dados da liga.
- Links de `pickem`, `draft`, `community`, `cj7` e `times` são da Copa Junge e devem carregar a edição CJ7 correspondente. Rotas `/scout`, `/ranking-oficial`, `/fantasy` e `/times/[id]` também pertencem ao contexto da Copa Junge.
- Mudanças na navegação competitiva devem manter essa separação em todos os headers globais e redirecionamentos. Uma rota de Copa Junge não pode deixar visível uma tela CJ7 após o usuário selecionar CJ League.

### 2.3 Arquivos Sincronizados para a Rota `/scout`
No `vercel.json`, a rota `/scout` é reescrita para `/scout/index.html`. **Sempre manter sincronia total** entre:
- `scout.html`
- `scout/index.html`

Ambos devem carregar:
- `<link rel="stylesheet" href="/styles/design-system.css">`
- `<link rel="stylesheet" href="/styles/dashboard.css">`
- O bloco `<header class="portal-header">` com links e controles unificados.

---

## 3. Design System & Tokens Oficiais
- **Fundo Canvas**: `#0A0A0F` (`--bg-canvas`)
- **Superfície / Header**: `#13131A` (`--bg-surface`) com glassmorphism (`backdrop-filter: blur(20px)`)
- **Acento Primário**: `#FF5500` (`--color-faceit-orange`)
- **Acento HUD**: `#0EA5E9` (`--color-hud-cyan`)
- **Sucesso / Vitórias**: `#10B981` (`--status-success`)
- **Perigo / Derrotas**: `#EF4444` (`--status-danger`)
- **Tipografia**: `'Bebas Neue'` (display/headlands/pódio) e `'Inter'` (UI/texto/tabelas).

### Identidade oficial da Pastola
- Marca pública da Fantasy CJ7: **Pastola**; subtítulo: **CINCO AO MESMO TEMPO**; identificador pequeno abaixo: **EDIÇÃO CJ7**.
- Na rota `/fantasy` e em materiais compartilháveis, preserve essa ordem hierárquica. Em navegação compacta, use apenas **Pastola**.
- Mantenha `/fantasy` e identificadores técnicos (`fantasy-*`, módulos, RPCs e tabelas) sem alteração em ajustes de marca.

---

### 3.1 Dropdowns
- Todo `<select>` do app, inclusive os criados por templates ou JavaScript, deve usar `class="input"` e reutilizar `select.input` de `styles/design-system.css`.
- Preserve classes adicionais apenas para comportamento e layout. Mantenha altura mínima de 44px, fundo, borda, raio, tipografia e chevron do estilo compartilhado; não crie estilos locais que sobrescrevam essa aparência.
- Ajustes de contexto podem controlar largura e posicionamento. Campos de texto e outros controles não são dropdowns e não precisam receber essa classe.
- Ao editar templates ou geradores, mantenha os HTMLs gerados e as cópias sincronizadas atualizados.

### 3.2 Modal de autenticação
- Ao solicitar login em uma rota, importe `modules/auth-modal.js`, abra com `window.openAuthModal('login')` e conecte `window.CJ7AuthSubmit` ao fluxo de autenticação da página.
- Preserve um único modal compartilhado para login, cadastro e recuperação de senha. Após sucesso, o handler retorna `{authenticated:true}`; o componente fecha o modal e emite `cj7:account-updated` para sincronizar sessão e navegação.

### 3.3 Regra Canônica de Padding Horizontal e Contêiner `.shell`
- **Nenhum elemento ou tela pode tocar as bordas da viewport (0px horizontal padding)**: Toda tela, rota, seção ou card do ecossistema deve sempre respeitar o respiro lateral do Design System.
- **Contêiner canônico `.shell` obrigatório**: Conteúdos principais, breadcrumbs, switchers, headers, cards e tabelas devem utilizar a classe de contêiner canônico `.shell` definida em `styles/design-system.css`.
- **Grade responsiva e respiros laterais canônicos**:
  - **Desktop (> 900px)**: `width: min(1360px, calc(100% - 80px)); margin-inline: auto;` (garante exatamente 40px de respiro lateral de cada lado e alinhamento milimétrico com `.portal-header .shell`).
  - **Tablet (681px a 900px)**: `width: calc(100% - 48px); margin-inline: auto;` (24px de respiro de cada lado).
  - **Mobile (481px a 680px)**: `width: calc(100% - 32px); margin-inline: auto;` (16px de respiro de cada lado).
  - **Compact Mobile (<= 480px)**: `width: calc(100% - 24px); margin-inline: auto;` (12px de respiro de cada lado).
- **Proibição de sobrescrita destrutiva**: Classes filhas ou componentes que utilizem `.shell` (como `.shell.history-container` ou `<main class="shell">`) nunca devem receber `width: 100%` sem `max-width` ou sem padding, pois isso anula as margens automáticas e força o conteúdo a encostar nas bordas da tela. Shells especializados (`.fantasy-shell`, `.account-shell`, `.admin-container`) devem seguir rigorosamente a mesma grade de respiros.

## 4. Registro de Tarefas e Memória Operacional
- Documentação técnica e especificações: `SPEC_DESENVOLVIMENTO.md`, `DESIGN_SYSTEM.md`, `FEATURES.md`, `API_ENDPOINTS.md`.
- Rastreamento de tarefas no second-brain: `/Users/paulolazarini/Documents/second-brain/tasks/projetos/simulador-cj/`.

---

## 5. Processo Canônico de UI/UX (`design-taste-frontend` & `ui-ux-pro-max`)
Sempre que houver tarefas de design, novos fluxos de interface, componentes, visualização de dados ou reformulações visuais em UI/UX no ecossistema:

1. **Inteligência de Design & Diretrizes (`ui-ux-pro-max`)**:
   - Localizada em `.agents/skills/ui-ux-pro-max` (com suporte a consultas via `python3 .agents/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain <domain>`).
   - Fornece 119 diretrizes de UX, 79 estilos, regras de acessibilidade (WCAG 4.5:1, alvos de toque min 44×44px), hierarquia tipográfica, paletas e visualização de dados/charts para CS2/FACEIT.
2. **Anti-Slop & Calibração Estética (`design-taste-frontend`)**:
   - Localizada em `.agents/skills/design-taste-frontend`.
   - Previne padrões genéricos de IA, calibra os dials (`DESIGN_VARIANCE`, `MOTION_INTENSITY`, `VISUAL_DENSITY`) e garante que as diretrizes do `ui-ux-pro-max` respeitem rigorosamente os **Tokens Canônicos da Copa Junge** (Canvas `#0A0A0F`, Glassmorphism `#13131A`, Laranja FACEIT `#FF5500`, HUD Ciano `#0EA5E9`, fontes `Bebas Neue` e `Inter`).
3. **Checklist Pré-Voo Obrigatório**:
   - Contraste e legibilidade em dark mode competitivo.
   - Paridade e continuidade da barra global (`.portal-header`).
   - Ausência de clichês de IA (cards idênticos sem hierarquia visual, gradientes roxos descontextualizados).
   - Core Web Vitals estáveis (LCP < 2.5s, CLS < 0.1).

## 6. Leitura Obrigatória e Componentes Compartilhados

- Antes de implementar UI, leia `README.md` e `DESIGN_SYSTEM.md`; a fonte de verdade dos tokens e componentes é `styles/design-system.css`. A página `/design-system/` demonstra o sistema em funcionamento.
- Use os tokens CSS de cor, tipografia, espaçamento, raio, ícones e movimento em vez de criar valores paralelos. Toda rota nova precisa manter alinhamento com `.shell` e incorporar o mesmo `.portal-header` com `modules/portal-header.js`.
- O catálogo de ícones de interface utiliza a família Icons8 `ios7` (iOS Outlined) via `modules/icons.js` (com suporte a link PNG e fallback local em `assets/icons/icons8/`). Use o componente reutilizável `createIconElement`/`renderIconHTML`, mantenha `aria-hidden="true"` em ícones decorativos e forneça rótulo acessível em botões somente com ícone. Para ações de UI não use emoji; troféus/medalhas da competição e marcas oficiais continuam com seus assets próprios.
- Toda interação deve funcionar por teclado e toque, preservar foco visível e respeitar `prefers-reduced-motion`. Não introduza scroll horizontal no documento em 320px/390px; tabelas largas devem rolar dentro de um contêiner local com nome acessível.
- Textos necessários à leitura devem ter contraste WCAG AA. Use cor junto de rótulos ou forma para estados positivos, negativos e de aviso.
- Diretórios e perfis consomem os registros atuais de `data/player-identities.json` e `services/copa-history.js`. Não altere IDs estáveis, aliases confirmados, SteamID64, dados de classificação, regras de Pick’em, autenticação ou migrações ao fazer mudanças visuais.
- Ao atualizar o header, preservar as regras de isolamento de temporada/competição descritas em 2.2. Depois de mudanças de navegação, perfil ou Pick’em, execute as suítes direcionadas de `tests/` e confira manualmente desktop, tablet, mobile e teclado.



<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
