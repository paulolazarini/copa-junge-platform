# StatsCJ Feature & Architecture Mapping

> Mapeamento exaustivo e sistemático de todas as telas, rotas, abas, fluxos de usuário, filtros, componentes interativos e integrações de API da plataforma **StatsCJ** (`https://www.statscj.com/`), documentado para orientar o desenvolvimento e a arquitetura do **simulador-cj**.

> Dados oficiais da Copa Junge 7: [`CJ7_COMPETICAO.md`](CJ7_COMPETICAO.md). Use essa referência para elencos pós-draft, PR dos times e calendário. As regras aprovadas do Fantasy CJ7 estão em [`FANTASY_CJ7_SPEC.md`](FANTASY_CJ7_SPEC.md), com execução decomposta em [`FANTASY_CJ7_TICKETS.md`](FANTASY_CJ7_TICKETS.md).

---

## 1. Visão Geral da Arquitetura de Aplicação

O **StatsCJ** é uma SPA / SSR de alto desempenho construída em **Next.js (App Router)** com React 19, Tailwind CSS e integração direta com a API do FACEIT, Redis/Upstash (cache de estatísticas) e YouTube (armazenamento de clips).

### 1.1 Matriz de Rotas Canônicas

| Rota URL | Tipo / Layout | Descrição Funcional | Bundles Envolvidos |
|---|---|---|---|
| `/` | SSR + Client Interactive | Hub central de visualização (Ranking, Partidas, Destaques, Pick'em) | `page-c93c6fd04439203c.js`, `2078-*.js`, `5239-*.js` |
| `/ranking-oficial` | SSR / Static Table | Tabela oficial do Power Ranking (PR Final, Potes, desempates e variações) | `ranking-oficial-page.js`, `2619-*.js`, `1255-*.js` |
| `/wrapped` | Immersive Fullscreen | Retrospectiva gamificada de estatísticas da liga no estilo Spotify/FACEIT Wrapped | `wrapped-page.js`, `2078-*.js` |
| `/player/[id]` | Dynamic Route | Perfil profundo do jogador com histórico detalhado, mapa de calor, amuleto/kriptonita, confrontos diretos e comparação | `player-id-page.js`, `1013-chunk.js` |
| `/match/[id]` | Dynamic Route | Painel pós-jogo com placar por round, MVP, jogada da partida, estatísticas individuais e clips de highlight sincronizados | `match-id-page.js`, `5239-*.js`, `2619-*.js` |

---

## 2. Mapa do Header Global e Navegação

O cabeçalho superior (`<header>`) é fixado (`sticky top-0 z-40`) com efeito backdrop-blur (`bg-[var(--bg-darker)]/85 backdrop-blur-md`):

```
+-------------------------------------------------------------------------------------------------------+
| [CJL Logo]  [Ranking] [Partidas] [Destaques]  [Wrapped]   [⚡ Wrapped Modal] [📊 Ranking Oficial] [🔄 Sync] |
|              (Season Selector: ▾ S1 / Test)                                                           |
+-------------------------------------------------------------------------------------------------------+
```

### 2.1 Controles do Header
1. **Logo da CJ League**: Clique reseta e navega de volta para a visualização principal (`"ranking"`).
2. **Navegação Primária (Abas)**:
   - `Ranking` (`id: "ranking"`)
   - `Partidas` (`id: "clips"`)
   - `Destaques` (`id: "destaques"`)
   - `Wrapped` (Link de rota direta para `/wrapped`)
3. **Seletor de Temporadas (Season Dropdown)**:
   - Alterna entre temporadas registradas (ex: `SEASON_1` ativa, `SEASON_TEST` finalizada).
   - Suporta badges visuais de status: `Ativa` (Verde `#10B981`) ou `Finalizada` (Cinza `#9CA3AF`).
   - Persistência: `localStorage.getItem("active_season")`.
4. **Gatilho Wrapped Rápido**:
   - Botão pill de destaque com ícone spark (`wrapped-launch`).
   - Dispara o evento global `window.dispatchEvent(new Event("cj-wrapped-open"))` que abre o modal imersivo sem sair da página atual.
5. **Link Ranking Oficial**:
   - Atalho de navegação para a rota `/ranking-oficial`.
6. **Botão de Sincronização Sob Demanda (Refresh)**:
   - Dispara busca forçada de dados frescos no Redis/banco com feedback de spinner e timestamp relativo (`"agora mesmo"`, `"há 5min"`).

---

## 3. Mapeamento das Abas Principais (Hub "/")

### 3.1 Aba 1: Ranking de Jogadores (`view="ranking"`)

A tela principal do StatsCJ disponibiliza a lista completa de atletas ranqueados com suporte a múltiplos formatos de visualização e filtros em tempo real.

#### 3.1.1 Barra de Ferramentas e Filtros
- **Campo de Busca Textual**: Input com busca imediata por apelido (`placeholder: "Buscar jogador..."`).
- **Filtro por Pote (Pot Filter)**: Dropdown com opções:
  - `Todos os potes`
  - `Pote 1` (Estrelas / Tier 1)
  - `Pote 2`
  - `Pote 3`
  - `Pote 4`
  - `Pote 5` (Iniciantes / Tier 5)
- **Ordenação (Sort By)**: Dropdown de métricas de ordenação:
  - `rankingPoints`: Pontuação ponderada do campeonato
  - `position`: Colocação na tabela
  - `winRate`: Taxa de vitórias (%)
  - `kd`: Razão Abates/Mortes (K/D Ratio)
  - `adr`: Dano Médio por Round (Average Damage per Round)
  - `matchesPlayed`: Total de partidas jogadas
- **Alternador de Ordem**: Botão de inversão Direção (`↓` Decrescente / `↑` Crescente).
- **Filtro de Amostra Mínima (10+ partidas)**: Botão de toggle rápido que filtra apenas jogadores regulares com pelo menos 10 jogos no campeonato.
- **Alternador de Visualização (View Mode)**:
  - `Cards` (Grade de cards responsivos)
  - `Table` (Tabela clássica densa)
  - `Calendar` (Visão temporal de agendamento de jogos)
  - Persistência: `localStorage.getItem("ranking_view_mode")`.

#### 3.1.2 Componente Card de Jogador (`Player Card`)
- **Badge do Pote**: Tag colorida no canto superior com a tonalidade do pote correspondente (Pote 1 a 5).
- **Badge de Premiação (Knives / Troféus)**:
  - 1º Lugar: Ícone da Faca Dourada / Troféu Ouro (`showPrizes`)
  - 2º Lugar: Faca Prata
  - 3º Lugar: Faca Bronze
- **Avatar & Nickname**: Imagem do perfil FACEIT com proxy (`/api/faceit/avatar`) e nick oficial.
- **Métricas em Destaque no HUD**:
  - Pontos (PR / Ranking Points)
  - K/D Ratio
  - ADR
  - Taxa de Vitória (% com barra de progresso visual)
  - HS% (Headshot Rate)
- **Interatividade**: Clique abre o perfil completo do jogador (`/player/[id]`).

#### 3.1.3 Componente Tabela de Jogador (`Player Table`)
- Layout denso e tabular com colunas ordenáveis clicáveis:
  `POS` | `JOGADOR` | `POTE` | `PTS` | `PARTIDAS` | `VITÓRIAS` | `DERROTAS` | `WIN %` | `K/D` | `ADR` | `HS %` | `CLUTCHES`
- Destaque em negrito e cores dinâmicas para métricas acima da média da liga.

---

### 3.2 Aba 2: Partidas (`view="clips"`)

Central de histórico de confrontos e replay de jogadas da liga.

#### 3.2.1 Lista de Partidas Concluídas
- Consome `/api/faceit/match-results?season=` e `/api/clips/matches?season=`.
- Ordenação decrescente pela data de encerramento (`finishedAt`).
- Cada partida exibe:
  - Mapa disputado (Mirage, Inferno, Nuke, Anubis, Ancient, Dust II, Cache) com background card com arte do mapa.
  - Placar final (ex: `13 - 9`, `16 - 14`).
  - Nomes dos times e capitães (ou Lineup A vs Lineup B).
  - Badge de Clips: Contagem de vídeos disponíveis gravados na partida (ex: `3 clips 🎬`).
  - Duração e horário da partida.
- **Interatividade**: Clique no card da partida redireciona para a rota `/match/[id]`.

---

### 3.3 Aba 3: Destaques & Estatísticas Globais (`view="destaques"`)

Painel analítico agregado da temporada para acompanhar recordes e tendências da liga.

#### 3.3.1 Destaques Individuais (Hall da Fama da Temporada)
- **Maior Rating**: Jogador com melhor rating global.
- **Maior ADR**: Atleta com maior média de dano.
- **Maior K/D**: Jogador com melhor eficiência de eliminações.
- **Rei do HS (Headshot Machine)**: Maior percentual de tiros na cabeça.
- **Clutch Master**: Maior quantidade de clutches 1vX vencidos.
- **Entry Fragger da Temporada**: Maior taxa de abates de abertura (First Kills).
- **Utility King**: Jogador com maior dano médio utilitário de granadas (`totalUtilityDamage`).

#### 3.3.2 Estatísticas de Mapas (`Map Stats`)
- Consome `/api/faceit/map-stats?season=`.
- Taxa de escolha de mapas (Pick Rate).
- Lado mais favorecido por mapa: Winrate CT vs Winrate TR.
- Média de rounds por partida no mapa e frequência de prorrogações (Overtime).

#### 3.3.3 Estatísticas de Horários e Agenda (`Schedule Stats`)
- Consome `/api/faceit/schedule-stats?season=`.
- Gráfico de partidas por dia da semana (segunda a domingo).
- Horário de pico (Peak Hours) da liga (ex: `2pm — 2am BRT`).
- Dias com maior volume de partidas registradas.

---

## 4. O Sistema de Pick'em (Bolão Competitivo)

O StatsCJ integra um sofisticado sistema de Pick'em e chaveamento de torneio completo com autenticação por PIN.

### 4.1 Sub-Aba e Fluxo de Estados do Pick'em
O Pick'em é orquestrado em etapas (`pickem_step` persistido no localStorage):
1. `groups`: Fase de Grupos
2. `playoffs`: Mata-Mata / Chave Eliminatória
3. `leaderboard`: Tabela de Classificação do Bolão
4. `stats`: Estatísticas Globais dos Palpites

### 4.2 Fluxo de Autenticação e Segurança
- **Identificação**: Usuário entra com Nickname do FACEIT e PIN numérico de 4 dígitos.
- **Cadastro / Troca de PIN**: Pedidos de novo cadastro ou troca de PIN geram solicitação pendente para aprovação da comissão (validade de 24 horas).
- **JWT de Sessão**: Armazenado localmente e validado via `/api/pickem?action=me`.
- **Lockdown de Palpites**: Verificação via `/api/pickem?action=deadline`. Ao atingir o horário limite, as apostas são congeladas automaticamente (`locked: true`), desabilitando edições.

### 4.3 Regras de Palpite — Fase de Grupos
- **Ordenação Interativa (Drag & Drop)**: O usuário arrasta os 4 times de cada grupo (Grupo A e Grupo B) para ordenar do 1º ao 4º colocado.
- **Pontuação de Grupos**:
  - Acerto de posição exata: `+2 pts`
  - Classificados para os Playoffs: `+2 pts` por time que avançar
  - Total máximo da fase de grupos: `22 pts`
- **Critério de Desempate (Tiebreaker)**:
  - Pergunta obrigatória de desempate: *"Qual será o saldo de rounds (RD) do 1º colocado do Grupo A?"*

### 4.4 Regras de Palpite — Playoffs
- **Bracket Automático**: Os confrontos são gerados automaticamente a partir das colocações definidas pelo usuário na Fase de Grupos (ex: 1ºA vs 1ºB, 2ºA vs 3ºB, 3ºA vs 2ºB).
- **Formato de Dupla Eliminação (Upper & Lower Bracket)**:
  - Upper Semifinal / Quartas de Final: `+2 pts`
  - Semifinais / Lower Rounds: `+3 pts`
  - Grande Final / Campeão: `+4 pts` a `+5 pts`
  - Total máximo dos playoffs: `19 pts` (Pontuação total máxima combinada: `41 pts`).

### 4.5 Leaderboard & Estatísticas do Pick'em
- Ranking público de todos os participantes ordenados por pontuação acumulada.
- Status do palpite: `Parcial` (com base em posições matematicamente já garantidas) e `Oficial` (calculado após homologação final).
- Visão de Estatísticas Gerais:
  - Posição média de favoritismo de cada time.
  - Times mais apostados para campeão da temporada.
  - Top 3 confrontos de grande final mais populares.

---

## 5. Mapeamento das Páginas Dedicadas

### 5.1 Perfil Individual de Jogador (`/player/[id]`)

Uma das telas mais completas do sistema, projetada para scout e análise profunda do atleta.

#### 5.1.1 Cabeçalho do Perfil
- Avatar em alta resolução com badge do Pote da CJ League.
- Nickname FACEIT, Steam ID e link direto para o perfil oficial no FACEIT.
- Posição no ranking geral e histórico de evolução de posições.

#### 5.1.2 Cartões de Desempenho Primário
- **Pontos de Ranking**: Pontuação total acumulada.
- **K/D Ratio**: Taxa de abates por morte com coloração condicional (verde > 1.0, vermelho < 1.0).
- **ADR**: Média de dano por round.
- **Win Rate**: Taxa percentual de vitórias com gráfico de pizza / rosca.
- **Total de Jogos**: Vitórias e Derrotas acumuladas.

#### 5.1.3 Estatísticas Avançadas & Scout
- **HS% (Headshot)**: Porcentagem de finalizações com tiro na cabeça.
- **Entry Fragging**: Taxa de sucesso no primeiro abate do round (First Kills vs First Deaths).
- **Estatísticas de Utilitários**:
  - Dano de granadas por round (Utility Damage/round).
  - Inimigos cegados por flashbang (Enemies Flashed per match).
  - Tempo médio de cegueira causado (Flash Duration).
- **Clutches Vencidos**: Separação detalhada de situações de pressão (1v1, 1v2, 1v3, 1v4, 1v5).

#### 5.1.4 Seção de Rivais e Parcerias (Análise Psicológica de Jogo)
- **Amuleto da Sorte**: Jogador com quem mais vence quando atuam juntos no mesmo time (maior taxa de vitória conjunta).
- **Maior Pato (Freguês)**: Jogador contra quem o atleta possui o maior número absoluto e percentual de vitórias.
- **Maior Carrasco (Kriptonita)**: Jogador contra quem o atleta mais perdeu confrontos diretos na liga.

#### 5.1.5 Gráficos e Históricos
- **ADR por Partida**: Gráfico de linha/barras cronológico evidenciando a consistência do atleta nos últimos jogos.
- **Desempenho por Mapa**: Tabela detalhada de winrate, K/D e ADR em cada mapa da rotação de CS2.
- **Horários e Hábitos**: Frequência de jogos por dia da semana e horas do dia.
- **Histórico de Partidas Recentes**: Lista de confrontos individuais com placar, rating e link para o match correspondente.
- **Ferramenta de Comparação Direta**: Dropdown interativo *"Comparar com [Outro Jogador]"* que renderiza radar chart e comparação lado a lado de todos os atributos.

---

### 5.2 Painel de Partida (`/match/[id]`)

Tela de detalhamento de partida após conclusão no servidor FACEIT.

#### 5.2.1 Placar e Banner da Partida
- Nome e imagem dos dois times / capitães.
- Placar final (rounds ganhos por equipe).
- Identificação do mapa jogado com banner visual temático.
- Data, horário e duração total da partida.

#### 5.2.2 Tabela de Estatísticas Pós-Jogo (Scoreboard)
- Divisão entre Time Vencedor (VITÓRIA) e Time Perdedor (DERROTA).
- Métricas para cada um dos 10 jogadores:
  - Pote
  - Kills / Assists / Deaths (K-A-D)
  - K/D Diferencial (+/-)
  - ADR
  - HS%
  - Utility Damage
  - Rating de Performance da partida
- Badge especial de MVP atribuído ao melhor jogador da partida.

#### 5.2.3 Galeria de Melhores Jogadas & Clips
- Consome `/api/clips?match=[id]`.
- Destaque para a **Jogada da Partida (⭐)**.
- Player de vídeo integrado (YouTube / Streamable embed) permitindo assistir aos melhores abates, clutches e momentos cômicos daquela partida específica.

---

### 5.3 Power Ranking Oficial (`/ranking-oficial`)

Página de auditoria e transparência com a classificação matemática consolidada da CJ League.

#### 5.3.1 Estrutura de Classificação
- Consome `/api/power-ranking/public`.
- Métricas auditáveis por jogador:
  - `POSIÇÃO`: Colocação ordinal atualizada.
  - `NICK`: Apelido do atleta.
  - `PR FINAL`: Power Ranking consolidado (número inteiro formatado em padrão pt-BR).
  - `POTE`: Badge do pote atribuído com base na fórmula `Math.ceil(position / 6)`.
- Algoritmo de desempate e critérios secundários:
  - `diff`: Variação de pontuação recente.
  - `xfactor`: Coeficiente de impacto individual.
  - `tournamentRating` vs `previousTournamentRating`.
  - `leagueRating` vs `previousLeagueRating`.

---

### 5.4 Retrospectiva Interativa (`/wrapped` & Modal)

Experiência gamificada estilo "Stories" para celebrar a temporada dos atletas.

#### 5.4.1 Módulos do Wrapped
- **Slide 1 — Introdução da Temporada**: Boas-vindas personalizadas com música/áudio temático e número total de partidas disputadas na temporada.
- **Slide 2 — Seus Recordes Pessoais**: Partida com maior quantidade de kills, maior dano em um único jogo e maior sequência de vitórias consecutivas.
- **Slide 3 — Seu Estilo de Jogo**: Classificação do jogador por arquétipo (ex: *O Fragger Impiedoso*, *O Mestre das Granadas*, *O Clutch God*, *O Turista do Bomb*).
- **Slide 4 — Melhores Companheiros & Vítimas**: Apresentação visual da sua dupla imbatível e do seu maior freguês da temporada.
- **Slide 5 — Card Compartilhável**: Card gerado no formato vertical (9:16) com design visual pronto para exportar ou compartilhar em redes sociais e WhatsApp.

---

## 6. Mapeamento de Painéis Administrativos e Backoffice

O cliente Next.js expõe interfaces e chamadas para operações administrativas reservadas aos organizadores da liga:

### 6.1 Gestão de Jogadores & Potes (`/api/admin/player-management`)
- **Autenticação Admin**: Bearer Token de acesso administrativo (`Authorization: Bearer CJ2026`).
- **Operações Disponíveis**:
  - `add`: Cadastrar novo jogador na base informando `nickname` e `pot` (valor de 1 a 5).
  - `update-pot`: Reclassificar o pote de um jogador existente.
  - `remove`: Excluir ou arquivar o registro de um jogador da temporada ativa.

### 6.2 Gestão de Status de Temporada (`/api/admin/update-status?season=`)
- Permite alterar o estado de uma temporada entre `active` e `finished`.
- Congelar pontuações oficiais e consolidar os potes para a próxima edição.

### 6.3 Ocultação de Partidas Inválidas (`/api/admin/hidden-matches`)
- Mecanismo para desconsiderar partidas do cálculo estatístico geral em casos de desistência (W.O.), problemas de servidor FACEIT ou partidas de teste.

---

## 7. Inventário Completo de Endpoints da API

| Método | Endpoint | Parâmetros | Descrição |
|---|---|---|---|
| `GET` | `/api/seasons` | — | Lista todas as temporadas disponíveis, ordem e status (`active`/`finished`) |
| `GET` | `/api/faceit/hub-stats` | `?season={id}` | Estatísticas agregadas de todos os jogadores do hub FACEIT para a temporada |
| `GET` | `/api/faceit/match-results` | `?season={id}` | Histórico e placares de partidas concluídas da temporada |
| `GET` | `/api/faceit/map-stats` | `?season={id}` | Estatísticas e taxas de vitória por mapa na temporada |
| `GET` | `/api/faceit/schedule-stats` | `?season={id}` | Distribuição temporal e horários de pico de jogos |
| `GET` | `/api/faceit/avatar` | `?nickname={nick}` ou `?url={imgUrl}` | Proxy otimizado para carregamento de avatares FACEIT |
| `GET` | `/api/faceit/match/{id}` | Dynamic path | Detalhamento completo do scoreboard de uma partida específica |
| `GET` | `/api/clips/matches` | `?season={id}` | Contagem e metadados de clips vinculados a partidas da temporada |
| `GET` | `/api/clips` | `?match={id}` | Lista de vídeos e highlights associados a uma partida |
| `GET` | `/api/youtube/playlist` | — | Lista de vídeos da playlist oficial do YouTube |
| `GET` | `/api/power-ranking/public` | — | Tabela pública consolidada do Power Ranking oficial e potes |
| `GET` | `/api/pickem` | `?action=me` | Valida credenciais JWT do usuário logado no bolão |
| `GET` | `/api/pickem` | `?action=deadline` | Consulta timestamp limite, estado de trava (`locked`) e abas ocultas |
| `GET` | `/api/pickem` | `?action=leaderboard` | Retorna o ranking de participantes e pontuação oficial do Pick'em |
| `GET` | `/api/pickem` | `?action=load&username={user}` | Carrega o palpite salvo de grupos e playoffs de um usuário específico |
| `POST`| `/api/pickem` | `{ action: "logout" }` | Invalida sessão de pick'em do usuário |
| `POST`| `/api/pickem` | `{ groups, playoffs, tiebreakerRD }` | Salva ou atualiza os palpites do usuário antes do deadline |
| `GET` | `/api/admin/player-management` | Header `Bearer CJ2026` | Carrega lista de jogadores cadastrados para gestão de potes |
| `POST`| `/api/admin/player-management` | `{ action, nickname, pot }` | Adiciona, remove ou altera pote de jogadores |
| `POST`| `/api/admin/update-status` | `?season={id}` | Atualiza status operacional da temporada |
| `GET` | `/api/admin/hidden-matches` | — | Lista IDs de partidas ocultadas dos cálculos da liga |

---

## 8. Considerações de Arquitetura para o `simulador-cj`

Para garantir fidelidade e compatibilidade entre o **StatsCJ** e o simulador que estamos desenvolvendo em `simulador-cj`:

1. **Paridade de Dados dos Potes**: O simulador deve respeitar os potes de origem e as regras do draft. Na formação oficial pós-draft, o pote do capitão pode coincidir com o de outro atleta do elenco; a composição homologada está em [`CJ7_COMPETICAO.md`](CJ7_COMPETICAO.md).
2. **Cálculo de PR e Ponderação de Jogos**: As métricas de pontuação (`rankingPoints`, `kd`, `adr`, `winRate`) mapeadas neste documento servem de base para o algoritmo de probabilidade de vitória de cada confronto simulado.
3. **Formato Pick'em e Chaveamento**: A árvore de confrontos (Grupos A e B com 4 times cada, cruzamento de 1ºA vs 1ºB na Upper e perdedores na Lower) espelha exatamente a estrutura de Playoffs que o simulador deve reproduzir na geração de chaveamentos.
4. **Mock e Consumo da API**: Os endpoints mapeados na Seção 7 fornecem a especificação exata de contratos para simulação de dados e sincronização offline.
