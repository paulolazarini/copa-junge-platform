# Proposta de UI/UX — Comparador Avançado de Atletas (CJ7)

**Autor:** CJ Designer  
**Protótipo interativo:** `design-system/prototypes/cj7-player-compare.html`  
**Escopo:** Proposta de arquitetura, fluxos e especificação visual para aprovação antes da implementação com dados reais.

---

## 1. Onde a interface deve viver

**Recomendação:** Nova visão dedicada **`Comparador`** dentro de **`/stats`** (junto às visões existentes `Times` e `Tabela`), com sincronização de URL (`?view=compare&mode=1v1&p1=<id>&p2=<id>` ou `?view=compare&mode=multi&players=id1,id2,id3`).

- **Integração com o que já existe:** O banner H2H atual de `/stats` (quando 2 jogadores são selecionados na grade/tabela) ganha um CTA direto **"Abrir análise completa (H2H · Swing · Clutch)"** que abre a aba `Comparador` já preenchida.
- **Por que não no Scout ou em modal:**
  - `/scout` é focado em pré-draft e histórico agregado de carreira; o comparador tático usa telemetria de demos da CJ7 (Rating Léo, Swing, Clutches, matriz H2H).
  - Um modal/drawer limitaria a leitura de barras divergentes de Swing, breakdown de Clutches e tabela multi-atleta, além de dificultar o compartilhamento por link direto.

---

## 2. Experiência de Seleção de Jogadores

Dois modos alternáveis por segmented control no topo da área de comparação:

1. **Duelo 1v1 (padrão):**
   - Dois seletores lado a lado usando o **Dropdown canônico `.select`** do projeto (`appearance: none`, `chevron-select.svg`, `--bg-card`, `:focus-visible` em `#0EA5E9`), com filtro opcional por **Time** para reduzir a lista.
   - Botão **Inverter (Swap)** entre os dois seletores (`44×44px`) e botão **Limpar**.
   - **Atalhos de entrada (empty state):** Quando vazio, exibe 3 presets clicáveis calculados com dados reais da CJ7 (ex.: *Top 2 Rating Léo*, *Maior Rivalidade H2H*, *Top Clutchers*).
2. **Tabela Multi-Atleta (2 a 5 jogadores):**
   - Um seletor `.select` canônico para adicionar atletas + chips removíveis dos atletas ativos (limite visual de 5 colunas para preservar legibilidade sem scroll excessivo).
   - Destaque automático do melhor valor por linha em `--status-success` (`#10B981`) com `font-mono tabular-nums`.

### Estados funcionais obrigatórios
- **Empty (0 atletas):** Presets rápidos + instrução objetiva.
- **Parcial (1 atleta):** Card do Jogador A preenchido + slot B com convite de seleção.
- **Sem confronto direto (H2H = 0):** Exibe estado neutro informativo (*"Sem confrontos diretos registrados na CJ7"*) sem quebrar o grid; Swing, Clutches e Métricas Tradicionais continuam ativos normalmente.
- **Completo (2 atletas em 1v1 ou 2–5 em Multi):** Todos os 4 blocos renderizados com `tabular-nums`.

---

## 3. Estrutura de Layout e Blocos Visuais (1v1)

Todos os blocos respeitam o contêiner canônico `.shell`, tokens oficiais (`#0A0A0F`, `#13131A`, `#1F1F2E`, `#2D2D3D`, `#D44400` AA, `#0EA5E9`, `#10B981`, `#EF4444`), zero emojis e 100% ícones **Icons8 (`ios7`)**.

### Bloco 1 — Hero de Duelo Direto (H2H)
- **Layout:** Grid 3 colunas (`1fr | 1.15fr | 1fr`, empilhado no mobile `<= 768px`).
- **Laterais:** Nome do atleta (`Bebas Neue`), time, pote e Rating Léo geral. Jogador A ancorado em acento `#FF5500`; Jogador B ancorado em `#0EA5E9`.
- **Centro (Placar H2H):**
  - Placar de kills mútuos em `Bebas Neue` (`14 — 9`), K/D do duelo (`1.56` vs `0.64`) e barra proporcional bidirecional.
  - Lista compacta de confrontos por mapa (`Anubis 6–4`, `Mirage 8–5`) extraída da matriz `headToHead` de `data/cj7-demo-stats.json`.

### Bloco 2 — Decomposição de SWING (Rating Léo)
- **Layout:** Card de largura total ou 1.2fr ao lado de Clutches em desktop (`>= 1024px`).
- **Cabeçalho:** **Swing Total** comparativo (`+1.90` vs `+1.54`) com badge de vantagem.
- **Visualização:** 4 linhas com **barras divergentes centradas no eixo 0** para:
  1. `Kill Swing` (abates de impacto)
  2. `Damage Swing` (dano contextual)
  3. `Support Swing` (assistências, trades, flashes)
  4. `Objective Swing` (plant/defuse e pós-plant)
- Valores positivos avançam à direita (`#10B981` / `#0EA5E9`) e negativos à esquerda (`#EF4444`), tornando imediato onde cada atleta ganha ou perde impacto round a round.

### Bloco 3 — Clutches Detalhados
- **Layout:** Card ao lado de Swing (`0.8fr` em desktop).
- **Cabeçalho:** Placar de clutches ganhos/disputados (`4/7` vs `2/6`) + taxa de conversão (`57.1%` vs `33.3%`).
- **Visualização:**
  - Barra comparativa de taxa de conversão (%).
  - Mini-tabela de breakdown por desvantagem numérica (`1v1`, `1v2`, `1v3+`) mostrando `Ganhos / Tentativas` para cada atleta.

### Bloco 4 — Métricas Tradicionais de Apoio (Telemetria Espelhada)
- **Layout:** Card com linhas de barras horizontais espelhadas (centro-para-fora) para:
  - `Rating Léo`
  - `ADR`
  - `K/D`
  - `KAST%`
  - `HS%`
  - `Duelos de Abertura (FK / FD)`
  - `Utility Damage (UD) & Flash Assists`
- O líder de cada linha recebe destaque numérico em `#10B981` (`tabular-nums`).

---

## 4. Fontes de Dados Reais (Zero Mocks na Implementação)

- `public/data/rating-leo-seed.json`: `rating`, `analyzerAdr`, `kills`, `deaths`, `kastPct`, `headshotPct`, `firstKills`, `firstDeaths`, `utilityDamage`, `clutchWins`, `clutchAttempts`, `contextStats` (`swing`, `killSwing`, `damageSwing`, `supportSwing`, `objectiveSwing`, `flashAssists`).
- `data/cj7-demo-stats.json`: matriz `headToHead` (kills mútuos por par de jogadores e por mapa) e detalhamento de clutches (`1v1`, `1v2`, `1v3+`).

---

## 5. Checklist de A11y, Motion e DS

- **Dropdowns:** Exclusivamente `.select` canônico do DS (`chevron-select.svg`).
- **Toque e foco:** Alvos mínimos `44×44px`, `:focus-visible` em `#0EA5E9`, zero sticky hover em touch.
- **Motion:** Transições de barras e troca de modo com `transform`/`opacity` (`200ms ease-out`) e suporte a `prefers-reduced-motion`.
- **Sincronização DS:** Ao implementar, adicionar as classes/tokens novos nos 5 arquivos canônicos do Design System (`styles/design-system.css`, `src/app/globals.css`, `DESIGN_SYSTEM.md`, `design-system/index.html`, `src/components/ui/`).
