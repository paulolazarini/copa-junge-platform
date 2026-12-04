# StatsCJ API Specification & Endpoint Discovery

> Documentação técnica completa e exaustiva dos endpoints de backend, contratos de dados, métodos HTTP, autenticação, parâmetros de consulta, payloads de requisição e esquemas concretos de resposta da plataforma **StatsCJ** (`https://www.statscj.com/`), gerada via engenharia reversa de bundles clientes e testes em tempo real (Task 4 - simulador-cj).

---

## 1. Visão Geral da Arquitetura de API

O backend do StatsCJ é estruturado sobre **Next.js Route Handlers** (`/api/...`) com execução serverless/Edge, integração direta com os serviços da **FACEIT Open API**, **Redis / Upstash** (para cache, rate-limiting e filas de sincronização), **Allstar.gg** (para replays e clipes automatizados) e **YouTube Data API** (soundtracks de abertura).

### 1.1 Modelo de Comunicação & Headers Globais

| Propriedade | Valor Padrão | Descrição |
|---|---|---|
| **Base URL** | `https://www.statscj.com` | Host principal em produção |
| **Protocolo** | HTTPS / HTTP/2 | TLS v1.3 |
| **Content-Type** | `application/json; charset=utf-8` | Formato padrão de payload |
| **Cache-Control** | `no-store`, `s-maxage=60`, ou `public, max-age=3600` | Varia conforme volatilidade da rota |
| **CORS** | Next.js Same-Origin / Configurado para cliente web | Requisições externas via cURL/SDK aceitas |

### 1.2 Modelos de Autenticação

A API opera com três níveis de controle de acesso:

1. **Acesso Público (Public)**:
   - Nenhuma credencial necessária.
   - Rotas de leitura de estatísticas, tabelas, partidas, clipes e leaderboard.
2. **Autenticação Pick'em (JWT Bearer)**:
   - Header: `Authorization: Bearer <jwt_token>`
   - Gerado via login com PIN numérico de 4 dígitos (`action: "login"`).
   - Utilizado para verificar sessão (`?action=me`), submeter palpites (`groups`/`playoffs`) e logout.
3. **Autenticação Administrativa da Liga (Admin Bearer Token)**:
   - Header: `Authorization: Bearer CJ2026`
   - Utilizado em chamadas de backoffice para gerenciamento de potes de atletas (`/api/admin/player-management`).

---

## 2. Matriz Consolidada de Endpoints

| Método | Caminho da Rota | Autenticação | Finalidade |
|---|---|---|---|
| `GET` | `/api/seasons` | Pública | Listagem de temporadas, status, tipos e IDs de hubs/filas |
| `GET` | `/api/faceit/hub-stats` | Pública | Estatísticas detalhadas de todos os jogadores da temporada |
| `GET` | `/api/faceit/match-results` | Pública | Histórico de confrontos concluídos com placar e links FACEIT |
| `GET` | `/api/faceit/match/[id]/stats` | Pública | Scoreboard detalhado por round, jogadores e mapa de uma partida |
| `GET` | `/api/faceit/map-stats` | Pública | Distribuição de escolhas de mapas e frequência |
| `GET` | `/api/faceit/schedule-stats` | Pública | Heatmap horário (dias da semana x horas) e horários de pico |
| `GET` | `/api/faceit/avatar` | Pública | Proxy de imagens e avatares do CDN FACEIT |
| `GET` | `/api/clips/matches` | Pública | Mapeamento de partidas que possuem clipes gravados |
| `GET` | `/api/clips` | Pública | Galeria de clipes (Allstar.gg) associados a uma partida |
| `GET` | `/api/youtube/playlist` | Pública | Lista de faixas musicais e temas das equipes |
| `GET` | `/api/power-ranking/public` | Pública | Tabela consolidada de Power Ranking oficial e classificação de potes |
| `GET` | `/api/pickem?action=deadline` | Pública | Consulta data limite, estado de bloqueio (`locked`) e abas ativas |
| `GET` | `/api/pickem?action=leaderboard` | Pública | Tabela de classificação pública do Bolão/Pick'em |
| `GET` | `/api/pickem?action=load` | Pública | Carrega o palpite salvo de um usuário por nickname |
| `GET` | `/api/pickem?action=me` | Bearer JWT | Valida sessão do usuário e retorna username/role |
| `POST`| `/api/pickem` | Pública / JWT | Autenticação (`login`), registro, logout ou envio de palpites |
| `DELETE`| `/api/pickem` | Bearer JWT (Admin) | Exclusão de palpite de um participante |
| `GET` | `/api/admin/update-status` | Pública | Consulta status de sincronização em lote e última atualização |
| `POST`| `/api/admin/update-status` | Pública | Confirma leitura e descarta notificação de batch pronto |
| `GET` | `/api/admin/hidden-matches` | Pública | Lista IDs de partidas desconsideradas nos cálculos |
| `GET` | `/api/admin/player-management` | Bearer CJ2026 | Carrega lista administrativa de jogadores e potes |
| `POST`| `/api/admin/player-management` | Bearer CJ2026 | Operações de `add`, `updatePot` e `remove` de atletas |

---

## 3. Especificação Detalhada por Domínio

---

### 3.1 Temporadas & Contexto (`/api/seasons`)

Retorna a configuração de todas as temporadas da liga, permitindo selecionar o contexto de dados ativo.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Query Params**: Nenhum
- **Comportamento de Cache**: `cache: "no-store"`

#### Exemplo de Resposta Concreta:
```json
{
  "success": true,
  "seasons": {
    "SEASON_2": {
      "id": "a47bba5b-b559-44ce-9fb8-6e4bc6b5a497",
      "name": "Season 2",
      "description": "",
      "startDate": null,
      "endDate": null,
      "status": "active",
      "order": 0,
      "hubId": "b471bef0-45fe-4110-829c-c5755e69d3a1",
      "type": "league"
    },
    "SEASON_1": {
      "id": "bcbe03eb-3ed0-49d7-a4e0-7959c7e27728",
      "name": "Season 1",
      "description": "",
      "startDate": "2025-02-01",
      "endDate": null,
      "status": "finished",
      "order": 1,
      "type": "league"
    },
    "SEASON_0": {
      "id": "f2dec63c-b3c1-4df6-8193-0b83fc6640ef",
      "name": "Season 0",
      "description": "",
      "startDate": "2024-12-15",
      "endDate": "2025-01-31",
      "status": "finished",
      "order": 3,
      "type": "league"
    },
    "COPA_JUNGE_6": {
      "id": "3b164869-de06-47e6-b975-7ab0211f6ed8",
      "name": "Copa Junge 6",
      "description": "",
      "startDate": null,
      "endDate": null,
      "status": "finished",
      "order": 5,
      "type": "tournament",
      "hubId": "7b1bfed3-e5e5-4e5c-ae5f-2216b08cb8ea",
      "playoffQueueId": "bb16deb0-641f-4977-9352-c12d5a730f98"
    }
  }
}
```

---

### 3.2 Estatísticas Globais dos Jogadores (`/api/faceit/hub-stats`)

É o endpoint mais completo e crítico da plataforma. Fornece o estado consolidado de cada atleta participante, incluindo métricas agregadas, histórico de partidas recentes, rivalidades (pato/carrasco/amuleto/kriptonita), clutches e matrizes de confrontos.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Query Params**:
  - `season` (*string*, obrigatório): Chave da temporada (ex: `SEASON_2`, `SEASON_1`).
  - `t` (*string/number*, opcional): Timestamp para forçar bypass de cache HTTP (ex: `&t=1775864772028`).

#### Dicionário de Campos do Objeto Jogador (`player`):
| Campo | Tipo | Descrição |
|---|---|---|
| `playerId` | `string` | UUID do jogador na FACEIT |
| `nickname` | `string` | Apelido oficial |
| `avatar` | `string` | URL absoluta da imagem de avatar no CDN |
| `country` | `string` | Código de nacionalidade (ex: `"br"`) |
| `pot` | `number` | Pote atribuído no draft (1 a 5) |
| `status` | `string` | Estado cadastral (ex: `"paid"`) |
| `rating` | `number` | Rating médio de desempenho HLTV 2.0 |
| `rankingPoints` | `number` | Pontuação atual na tabela de classificação |
| `peakRankingPoints` | `number` | Pico máximo de pontos atingido |
| `position` | `number` | Posição ordinal na classificação (1-indexed) |
| `matchesPlayed` | `number` | Total de partidas disputadas |
| `wins` / `losses` | `number` | Total de vitórias e derrotas |
| `winRate` | `number` | Porcentagem de vitórias (ex: `63.9`) |
| `kills` / `deaths` / `assists` | `number` | Médias por partida |
| `kd` | `number` | Razão Kills/Deaths (ex: `1.19`) |
| `kr` | `number` | Kills por round (ex: `0.76`) |
| `adr` | `number` | Dano médio por round (ex: `75.9`) |
| `headshotPercentage` | `number` | Porcentagem de HS nas finalizações |
| `currentStreak` | `number` | Sequência atual de vitórias consecutivas |
| `longestWinStreak` | `number` | Maior sequência de vitórias da temporada |
| `totalKills` / `totalDeaths` / `totalDamage` | `number` | Acumulados brutos |
| `totalFirstKills` / `totalFirstDeaths` | `number` | Estatísticas de entry frags |
| `totalUtilityDamage` | `number` | Dano total causado por granadas HE/Molotov |
| `totalFlashSuccesses` | `number` | Contagem de inimigos cegados com sucesso |
| `totalKnifeKills` / `totalZeusKills` / `pentaKills` | `number` | Recordes especiais |
| `clutch1v1` / `clutch1v1Attempts` | `number` | Clutches 1v1 vencidos e disputados |
| `clutch1v2` / `clutch1v2Attempts` | `number` | Clutches 1v2 vencidos e disputados |
| `clutchWins` / `clutchAttempts` / `clutchRate` | `number` | Métricas agregadas de situações de clutch |
| `patoNickname` / `patoWins` / `patoCount` | `string/number` | Jogador contra quem mais venceu (Maior Freguês) |
| `carrascoNickname` / `carrascoWins` / `carrascoCount` | `string/number` | Jogador contra quem mais perdeu |
| `amuletoNickname` / `amuletoWinRate` / `amuletoMatchCount` | `string/number` | Companheiro com maior winrate quando jogam juntos |
| `kriptoniaNickname` / `kritoniaWinRate` / `kritoniaMatchCount` | `string/number` | Adversário com pior winrate de confronto |
| `opponentHistory` | `Record<nick, { count, wins, losses }>` | Mapa completo de confrontos diretos contra outros atletas |
| `teammateHistory` | `Record<nick, { count, wins }>` | Mapa de parcerias com colegas de equipe |
| `matchResults` | `boolean[]` | Array cronológico de resultados (`true` = vitória) |
| `matchADRs` | `number[]` | Histórico de ADR partida a partida |
| `matchRatings` | `number[]` | Histórico de ratings partida a partida |
| `matchIds` | `string[]` | IDs ordenados das partidas disputadas |
| `scheduleHeatmap` | `number[7][24]` | Matriz de 7 dias da semana x 24 horas do dia |
| `lastMatchId` | `string` | ID da última partida jogada |

#### Exemplo de Resposta Concreta:
```json
{
  "success": true,
  "cache": true,
  "data": [
    {
      "playerId": "227222a3-8112-4135-89aa-68b2173728a6",
      "nickname": "daftzera",
      "avatar": "https://distribution.faceit-cdn.net/images/b968b48d-035c-4bbc-b590-7b059ea79462.jpg",
      "country": "br",
      "pot": 3,
      "status": "paid",
      "rating": 1.17,
      "rankingPoints": 1069,
      "peakRankingPoints": 1069,
      "position": 1,
      "matchesPlayed": 83,
      "wins": 53,
      "losses": 30,
      "winRate": 63.9,
      "kills": 17.2,
      "deaths": 14.5,
      "assists": 3.7,
      "kd": 1.19,
      "kr": 0.76,
      "adr": 75.9,
      "headshotPercentage": 22.9,
      "faceitElo": 0,
      "skillLevel": 0,
      "currentStreak": 6,
      "longestWinStreak": 8,
      "totalKills": 1427,
      "totalDeaths": 1200,
      "totalDamage": 144553,
      "totalRounds": 1885,
      "totalHeadshots": 327,
      "pentaKills": 2,
      "totalFirstKills": 237,
      "totalFirstDeaths": 164,
      "totalFlashSuccesses": 266,
      "totalKnifeKills": 4,
      "totalZeusKills": 0,
      "totalUtilityDamage": 8584,
      "clutch1v1": 19,
      "clutch1v1Attempts": 61,
      "clutch1v2": 18,
      "clutch1v2Attempts": 83,
      "clutchAttempts": 144,
      "clutchWins": 37,
      "clutchRate": 25.7,
      "patoNickname": "_hoTz",
      "patoWins": 22,
      "patoCount": 35,
      "carrascoNickname": "dhigo92",
      "carrascoWins": 13,
      "carrascoCount": 20,
      "amuletoNickname": "JapaMarley",
      "amuletoWinRate": 100,
      "amuletoMatchCount": 4,
      "kriptoniaNickname": "pedr0bear",
      "kritoniaWinRate": 33.3,
      "kritoniaMatchCount": 3,
      "opponentHistory": {
        "JubalecsTTV": { "nickname": "JubalecsTTV", "count": 2, "wins": 2, "losses": 0 }
      },
      "teammateHistory": {
        "Mromanino": { "nickname": "Mromanino", "count": 16, "wins": 9 }
      },
      "matchResults": [true, true, true, false],
      "matchADRs": [73.4, 74.7, 58.3],
      "matchRatings": [1.36, 1.06, 0.78],
      "matchIds": ["1-6e879dc3-182a-43ae-b1ba-38ef23f70bff"],
      "scheduleHeatmap": [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,1,0,0,0,0]],
      "lastMatchId": "1-6e879dc3-182a-43ae-b1ba-38ef23f70bff"
    }
  ]
}
```

---

### 3.3 Histórico de Partidas (`/api/faceit/match-results`)

Retorna a listagem de todas as partidas finalizadas para uma temporada.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Query Params**: `season` (*string*, obrigatório)

#### Exemplo de Resposta Concreta:
```json
{
  "success": true,
  "data": {
    "matches": [
      {
        "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        "queueId": "a47bba5b-b559-44ce-9fb8-6e4bc6b5a497",
        "teamA": "team_iAgoLas",
        "teamB": "team_Jubale",
        "scoreA": 1,
        "scoreB": 0,
        "maps": [
          {
            "scoreA": 13,
            "scoreB": 9,
            "map": "de_ancient"
          }
        ],
        "faceitUrl": "https://www.faceit.com/en/cs2/room/1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        "finishedAt": 1781557212
      }
    ],
    "syncedAt": "2026-10-11T16:36:06.649Z"
  }
}
```

---

### 3.4 Detalhes e Scoreboard de Partida (`/api/faceit/match/[id]/stats`)

Recupera os detalhes completos do confronto, com escalações, estatísticas individuais de cada um dos 10 atletas e MVPs.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Parâmetros de Rota**: `[id]` (ID da partida FACEIT, ex: `1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb`)

#### Exemplo de Resposta Concreta:
```json
{
  "success": true,
  "data": {
    "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
    "teamA": "iAgoLas",
    "teamB": "Jubale",
    "scoreA": 1,
    "scoreB": 0,
    "finishedAt": 1781557212,
    "faceitUrl": "https://www.faceit.com/en/cs2/room/1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
    "maps": [
      {
        "map": "de_ancient",
        "scoreA": 13,
        "scoreB": 9,
        "teamA": [
          {
            "playerId": "b3028039-2d17-4a5e-a43b-506b19d7d952",
            "nickname": "LEON1D4S",
            "avatar": "https://distribution.faceit-cdn.net/images/6ea375dc-1e62-4cb0-8943-7ffd7cf95571.jpg",
            "kills": 20,
            "deaths": 13,
            "assists": 5,
            "kd": 1.54,
            "adr": 101.8,
            "hsPercent": 35,
            "mvps": 5,
            "rating": 1.48
          }
        ],
        "teamB": [
          {
            "playerId": "7b8cb263-6cfc-46fc-a3f5-7d43f07a6cb2",
            "nickname": "Jubale",
            "avatar": "https://distribution.faceit-cdn.net/images/avatars.jpg",
            "kills": 16,
            "deaths": 17,
            "assists": 3,
            "kd": 0.94,
            "adr": 78.4,
            "hsPercent": 50,
            "mvps": 2,
            "rating": 0.95
          }
        ]
      }
    ]
  }
}
```

---

### 3.5 Métricas de Mapas (`/api/faceit/map-stats`)

Estatísticas agregadas de mapa para alimentar a aba Destaques e cálculos de veto.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Query Params**: `season` (*string*, obrigatório)

#### Exemplo de Resposta Concreta:
```json
{
  "success": true,
  "data": {
    "mostPlayed": "de_anubis",
    "leastPlayed": "de_vertigo",
    "totalMatches": 243,
    "mapDistribution": {
      "de_anubis": 48,
      "de_ancient": 44,
      "de_inferno": 42,
      "de_mirage": 39,
      "de_dust2": 37,
      "de_nuke": 23,
      "de_vertigo": 10
    }
  }
}
```

---

### 3.6 Métricas de Horários e Agenda (`/api/faceit/schedule-stats`)

Fornece o mapa de calor global da liga e identifica horários de maior engajamento dos jogadores.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Query Params**: `season` (*string*, obrigatório)

#### Exemplo de Resposta Concreta:
```json
{
  "success": true,
  "data": {
    "totalMatches": 243,
    "peakDay": "Quarta",
    "peakHour": 17,
    "peakCount": 19,
    "heatmap": [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 5, 8, 12, 15, 17, 19, 14, 10, 6, 2, 0, 0]
    ]
  }
}
```

---

### 3.7 Proxy de Avatares FACEIT (`/api/faceit/avatar`)

Evita bloqueios de CORS e protege URLs de imagens originais da CDN da FACEIT.

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Query Params**:
  - `nickname` (*string*, opcional): Nickname do jogador para busca dinâmica.
  - `url` (*string*, opcional): URL completa do CDN FACEIT encodada.
- **Resposta**: Fluxo binário com `Content-Type: image/jpeg` (ou `image/png`).

---

### 3.8 Clipes & Melhores Momentos (`/api/clips` & `/api/clips/matches`)

Integração com o serviço de replays Allstar.gg para exibição de clutches e abates chave.

#### 3.8.1 Lista de Partidas com Clipes (`/api/clips/matches`)
- **Método**: `GET`
- **Query Params**: `season` (*string*, obrigatório)
- **Resposta**:
```json
{
  "success": true,
  "matches": [
    {
      "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
      "meta": { "totalClips": 3 },
      "clips": [
        { "id": "6a3e23e3cd9c784334b19df5", "title": "Ancient M4A4 4K at Match Point" }
      ]
    }
  ]
}
```

#### 3.8.2 Clipes de uma Partida Específica (`/api/clips`)
- **Método**: `GET`
- **Query Params**: `match` (*string*, obrigatório, ID da partida)
- **Resposta**:
```json
{
  "success": true,
  "clips": [
    {
      "id": "6a3e23e3cd9c784334b19df5",
      "clipUrl": "https://allstar.gg/iframe?clip=6a3e23e3cd9c784334b19df5&known=false&platform=COPAJUNGE&useCase=BP",
      "clipTitle": "Ancient M4A4 4K at Match Point",
      "status": "Processed",
      "useCase": "BP",
      "steamId": "76561198287108482",
      "username": "dhigo92",
      "playerId": "b5074e20-1de3-4b2e-92c9-1580823d5262",
      "nickname": "dhigo92",
      "season": "SEASON_2",
      "category": "best",
      "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
      "roundNumber": 17,
      "map": "Ancient",
      "weapons": ["M4A4"],
      "killCount": 4,
      "headshots": 2,
      "clipLength": 22.98,
      "thumbUrl": "https://media2.allstar.gg/.../thumb.jpg",
      "snapshotUrl": "https://media2.allstar.gg/.../og.jpg"
    }
  ]
}
```

---

### 3.9 Playlist Oficial & Músicas de Entrada (`/api/youtube/playlist`)

Retorna faixas temáticas associadas às equipes da liga.

- **Método**: `GET`
- **Resposta**:
```json
{
  "title": "Copa Junge 6",
  "tracks": [
    { "id": "z14pscA-kSM", "title": "Shakthar To Next - Terror Nenhum" },
    { "id": "09jzFLgJp9U", "title": "Olympique de Cisseille - Campanário" },
    { "id": "MYrxxYrzxZU", "title": "Olympcaios - Oê Oê Oê" },
    { "id": "OiTtXXvM0Q4", "title": "Barcelona de Guardakill - Tá Tranquilo" },
    { "id": "O7wO-O_44DA", "title": "Pynarol - O Dono do Mangue" }
  ]
}
```

---

### 3.10 Power Ranking Consolidado (`/api/power-ranking/public`)

Tabela oficial homologada do Power Ranking da temporada com distribuição de potes.

- **Método**: `GET`
- **Resposta**:
```json
{
  "success": true,
  "players": [
    { "position": 1, "pot": 1, "nick": "rhandreco", "pr": 1594 },
    { "position": 2, "pot": 1, "nick": "Pauletovski", "pr": 1423 },
    { "position": 3, "pot": 1, "nick": "nollan9", "pr": 1421 },
    { "position": 4, "pot": 1, "nick": "LEON1D4S", "pr": 1409 },
    { "position": 5, "pot": 1, "nick": "bobz1k4hs", "pr": 1387 }
  ]
}
```

---

### 3.11 Sistema de Bolão e Chaveamento (`/api/pickem`)

O módulo do Pick'em opera via uma API multiplexada baseada no parâmetro `action` ou no método HTTP:

#### 3.11.1 Consultar Deadline e Status da Trava (`GET /api/pickem?action=deadline`)
```json
{
  "success": true,
  "deadline": 1776027600000,
  "locked": true,
  "now": 1791742945011,
  "hiddenTabs": ["playoffs", "groups"]
}
```

#### 3.11.2 Leaderboard do Bolão (`GET /api/pickem?action=leaderboard`)
Retorna a classificação geral com os palpites e pontuações calculadas:
```json
{
  "success": true,
  "data": [
    {
      "username": "rhandreco",
      "groups": {
        "groupA": ["Olympique de Cisseille", "Jubentus", "Shakthar ToNext", "La Universidaft"],
        "groupB": ["Pynarol", "Barcelona de Guardakill", "Qarabağre", "Olympcaios"],
        "tiebreakerRD": 13
      },
      "playoffs": {
        "upperFinal": "Pynarol",
        "lowerQuarter1": "Jubentus",
        "lowerQuarter2": "Shakthar ToNext",
        "lowerSemi": "Jubentus",
        "lowerFinal": "Jubentus",
        "champion": "Pynarol"
      },
      "points": 38
    }
  ],
  "official": null
}
```

#### 3.11.3 Carregar Palpite Salvo (`GET /api/pickem?action=load&username={user}`)
Carrega os grupos e chaveamento salvos de um competidor específico:
```json
{
  "success": true,
  "data": {
    "username": "rhandreco",
    "groups": {
      "groupA": ["Olympique de Cisseille", "Jubentus", "Shakthar ToNext", "La Universidaft"],
      "groupB": ["Pynarol", "Barcelona de Guardakill", "Qarabağre", "Olympcaios"],
      "tiebreakerRD": 13
    },
    "playoffs": {
      "upperFinal": "Pynarol",
      "lowerQuarter1": "Jubentus",
      "lowerQuarter2": "Shakthar ToNext",
      "lowerSemi": "Jubentus",
      "lowerFinal": "Jubentus",
      "champion": "Pynarol"
    },
    "submittedAt": 1775864772028,
    "updatedAt": 1775864772028
  },
  "deadline": 1776027600000,
  "locked": true
}
```

#### 3.11.4 Autenticação do Usuário (`POST /api/pickem`)
- **Login**:
  - Request Body:
    ```json
    {
      "action": "login",
      "username": "rhandreco",
      "pin": "1234"
    }
    ```
  - Response:
    ```json
    {
      "success": true,
      "token": "<jwt_session_token>",
      "user": {
        "username": "rhandreco",
        "role": "player"
      }
    }
    ```
- **Pedido de Cadastro (`request-registration`)**:
  - Request Body:
    ```json
    {
      "action": "request-registration",
      "username": "novojogador",
      "pin": "5678",
      "claimToken": "<opcional_storage_token>"
    }
    ```
  - Response:
    ```json
    {
      "success": true,
      "claimToken": "cj6_pin_claim:novojogador",
      "message": "Envie o código no grupo para homologação da comissão."
    }
    ```
- **Pedido de Redefinição de PIN (`request-pin-reset`)**:
  - Request Body:
    ```json
    {
      "action": "request-pin-reset",
      "username": "rhandreco",
      "pin": "9999"
    }
    ```
- **Logout**:
  - Headers: `Authorization: Bearer <jwt_token>`
  - Request Body: `{ "action": "logout" }`
  - Response: `{ "success": true }`

#### 3.11.5 Envio e Atualização de Palpites (`POST /api/pickem`)
- Headers: `Authorization: Bearer <jwt_token>`
- Request Body:
  ```json
  {
    "groups": {
      "groupA": ["Team 1", "Team 2", "Team 3", "Team 4"],
      "groupB": ["Team 5", "Team 6", "Team 7", "Team 8"],
      "tiebreakerRD": 14
    },
    "playoffs": {
      "upperFinal": "Team 1",
      "lowerQuarter1": "Team 2",
      "lowerQuarter2": "Team 5",
      "lowerSemi": "Team 2",
      "lowerFinal": "Team 2",
      "champion": "Team 1"
    }
  }
  ```
- Response:
  ```json
  {
    "success": true,
    "message": "Palpites salvos com sucesso!"
  }
  ```

#### 3.11.6 Exclusão Administrativa de Palpites (`DELETE /api/pickem?username={user}`)
- Headers: `Authorization: Bearer <jwt_token_admin>`
- Response: `{ "success": true }`

---

### 3.12 Monitoramento de Lote e Atualização de Status (`/api/admin/update-status`)

Utilizado pelo cliente para monitorar em tempo real se novos lotes de partidas do FACEIT foram calculados pelo worker em background.

#### 3.12.1 Consulta de Status de Atualização
- **Método**: `GET`
- **Query Params**: `season` (*string*, obrigatório)
- **Resposta Concreta**:
```json
{
  "success": true,
  "seasonId": "SEASON_2",
  "lastDataUpdate": "2026-10-11T16:36:06.649Z",
  "lastCheck": "2026-10-11T16:35:48.012Z",
  "totalPlayers": 59,
  "totalMatches": 243,
  "batchStatus": {
    "state": "idle"
  }
}
```
*Nota*: Quando `batchStatus.state === "ready"`, a UI exibe o aviso luminoso informando que novos dados estão disponíveis para recarga.

#### 3.12.2 Descarte de Notificação de Lote
- **Método**: `POST`
- **Query Params**: `season` (*string*), `action=dismiss-batch`
- **Resposta**:
```json
{
  "success": true
}
```

---

### 3.13 Governança & Partidas Ocultadas (`/api/admin/hidden-matches`)

Lista IDs de partidas ignoradas pelas rotinas de pontuação (ex: W.O. ou canceladas por erro de servidor).

- **Método**: `GET`
- **Autenticação**: Nenhuma
- **Resposta Concreta**:
```json
{
  "success": true,
  "data": []
}
```

---

### 3.14 Gestão Administrativa de Potes e Atletas (`/api/admin/player-management`)

Endpoint do backoffice para controle da distribuição de potes dos competidores.

- **Método**: `GET` / `POST`
- **Autenticação**: `Authorization: Bearer CJ2026`
- **Operações POST**:
  1. **Adicionar Atleta**:
     ```json
     { "action": "add", "nickname": "novo_player", "pot": 2 }
     ```
  2. **Atualizar Pote**:
     ```json
     { "action": "updatePot", "nickname": "daftzera", "pot": 1 }
     ```
  3. **Remover Atleta**:
     ```json
     { "action": "remove", "nickname": "ex_player" }
     ```
- **Resposta**:
  ```json
  {
    "success": true,
    "players": [...],
    "message": "Pote atualizado!"
  }
  ```

---

### 3.15 Arquitetura do Retrospectiva ("Wrapped")

A rota `/wrapped` e o modal rápido `cj-wrapped-open` **não consomem um endpoint dedicado** do backend.
O bundle `2078-88c7feeae2e4f1a9.js` carrega a resposta de `/api/faceit/hub-stats?season=...` e processa no navegador do cliente os seguintes algoritmos de agregação:
1. **Slide Destaque Geral**: Utiliza `rankingPoints`, `peakRankingPoints` e `position`.
2. **Slide Recordes Pessoais**: Deriva de `pentaKills`, `longestWinStreak`, maior dano em `matchADRs` e maior rating em `matchRatings`.
3. **Slide Relações de Partida**: Renderiza `patoNickname` (vítima favorita), `carrascoNickname` (maior carrasco), `amuletoNickname` (dupla invencível) e `kriptoniaNickname`.
4. **Slide Arquétipo de Jogador**:
   - *Fragger*: K/D > 1.25 e First Kills elevado.
   - *Utility Master*: `totalUtilityDamage` acima do percentil 85 da liga.
   - *Clutch King*: `clutchWins` > 15.
   - *Suporte / Entry*: Proporção de First Deaths e Assists.

---

## 4. Guia de Integração para o `simulador-cj`

Para garantir total paridade com os dados reais durante a execução do simulador:

1. **Seed de Atletas e Habilidades**:
   - Utilize `/api/faceit/hub-stats?season=SEASON_2` para popular a base de competidores reais com seus ratings, ADR, K/D, e potes (1 a 5).
2. **Distribuição Equilibrada de Times**:
   - O draft deve obedecer aos potes extraídos (`pot` de 1 a 5), garantindo que cada line-up contenha exatamente um atleta de cada pote.
3. **Motor Probabilístico de Partidas**:
   - A probabilidade de vitória de cada round e partida pode ser calibrada combinando:
     - `rating` individual ponderado de cada jogador.
     - Histórico de confrontos de `opponentHistory` e sinergia de `teammateHistory`.
     - Fator casa/lado e histórico do mapa em `/api/faceit/map-stats`.
4. **Mock Offline & Cache Local**:
   - As respostas JSON completas catalogadas neste documento servem como fixtures estáticas para execução de testes determinísticos no simulador.
