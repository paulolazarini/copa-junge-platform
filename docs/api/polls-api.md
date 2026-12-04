# Contrato da API de Enquetes (MVP & PTW) — Copa Junge (`CJ-004`)

> **Status do Documento**: `PROPOSTA DE CONTRATO (FASE 1)` — Aguardando validação antes da implementação de código.
> **Público-Alvo**: Integração do HUD de Transmissão (`electron/pollProvider.ts` — Ricardo Pimp) e Portal Web/Mobile Copa Junge (`www.copajunge.games`).
> **Idioma**: PT-BR.

---

## 1. Visão Geral e Objetivo

A API de Enquetes da Copa Junge substitui o uso do Strawpoll nas transmissões oficiais para as votações de:
- **MVP da Partida (`mvp`)**: enquetes rápidas (~5 minutos) abertas ao final de cada mapa/série.
- **Player of the Week (`ptw`)**: enquetes semanais (~20 horas) com todos os jogadores participantes da rodada/semana (~40 opções).

Além de fornecer criação, leitura em tempo real (polling), encerramento e link curto para QR Code no HUD Electron, o sistema exige **login na conta Copa Junge** na página mobile de votação, garantindo **1 voto único por usuário por enquete** e registrando a participação individual de cada torcedor/jogador para bonificações e critérios de participação em futuras edições da Copa Junge.

### Escopo e Fronteiras
- **Sem Webhooks e sem Embeds/Iframes**: o HUD opera exclusivamente via chamadas REST (`create`, `read`, `close`, `parseUrl`) e gera o QR Code localmente a partir de `pollUrl`.
- **Ordem e IDs de opções imutáveis**: a lista `options[]` mantém sempre os mesmos `id`s e a mesma ordem (`index: 0..N-1`) definida na criação, independentemente da contagem de votos.

---

## 2. URLs Base, Ambientes e Roteamento

| Finalidade | URL de Produção | Observação |
|---|---|---|
| **Base URL da API (Portal / Recomendada)** | `https://www.copajunge.games/api/polls` | Rota canônica via rewrite no Vercel para a Edge Function `polls`. |
| **Base URL Direta (Supabase Edge Function)** | `https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/polls` | Endpoint direto sem intermediário; aceita exatamente o mesmo contrato e headers. |
| **Link Curto Público (QR Code / Mobile)** | `https://copajunge.games/v/{pollId}` | Redireciona/abre a página mobile de votação autenticada (`https://www.copajunge.games/v/{pollId}`). |

### Cabeçalhos Globais
- `Content-Type: application/json; charset=utf-8`
- `Accept: application/json`
- `Cache-Control: no-store` (todas as respostas da API desabilitam cache intermediário para garantir precisão no polling de 4s).

---

## 3. Autenticação e Regras de Visibilidade

### 3.1 Chave de Servidor do HUD (`X-API-Key`)
Todas as operações originadas pelo HUD Electron (`electron/pollProvider.ts`) utilizam o header dedicado:

```http
X-API-Key: <POLLS_HUD_API_KEY>
```

- **Onde é obrigatória**:
  - `POST /api/polls` (criação de enquete)
  - `PUT /api/polls/:pollId` e `PUT /api/polls/:pollId/close` (encerramento imediato e/ou ajuste de `deadlineAt`)
- **Efeito em `GET /api/polls/:pollId` (Visibilidade Privilegiada do HUD)**:
  - Quando a enquete é criada com `"hideResultsUntilClosed": true` (padrão), consultas públicas sem `X-API-Key` **não** recebem a contagem de votos enquanto a enquete estiver aberta (`resultsHidden: true`, `voteCount: null`, `percentage: null`).
  - Quando o HUD envia `X-API-Key` válido em `GET /api/polls/:pollId`, a API retorna **sempre** os números reais em tempo real (`resultsHidden: false`, `voteCount: <number>`, `percentage: <number>`, `totalVotes: <number>`), mesmo com a enquete ainda aberta e oculta para o público.

### 3.2 Sessão de Usuário Copa Junge (Página Mobile de Votação)
- O eleitor que escaneia o QR Code acessa `https://copajunge.games/v/:pollId` no celular, autentica-se na sua conta Copa Junge (Supabase Auth JWT) e envia `POST /api/polls/:pollId/vote` com `Authorization: Bearer <access_token>`.
- Sessões anônimas são recusadas (`401 UNAUTHORIZED`). Cada `user_id` pode votar **apenas 1 vez por `pollId`** (voto definitivo, persistido em banco com vínculo `user_id` + timestamp para relatório administrativo de participação).

---

## 4. Perfis Operacionais: MVP vs. PTW

| Parâmetro | MVP da Partida (`type: "mvp"`) | Player of the Week (`type: "ptw"`) |
|---|---|---|
| **Quantidade típica de opções** | 5 a 10 jogadores (`"Nickname (Time)"`) | ~40 jogadores (todos os atletas da semana, `"Nickname (Time)"`) |
| **Limite suportado de opções** | Mínimo `2`, máximo `60` opções por enquete | Mínimo `2`, máximo `60` opções por enquete |
| **Duração padrão sugerida** | **5 minutos** (`durationSeconds: 300`) | **20 horas** (`durationSeconds: 72000`) |
| **Ocultar resultado até o fim** | `hideResultsUntilClosed: true` (padrão) | `hideResultsUntilClosed: true` (padrão) |
| **Polling recomendado no HUD** | **A cada 4 segundos** (`4000 ms`) | **A cada 5 minutos** (`300000 ms`) em background; **4s** com tela aberta |

---

## 5. Especificação dos Endpoints (HUD `electron/pollProvider.ts`)

### 5.1 Criar Enquete (`create`) — `POST /api/polls`

Cria uma nova enquete e retorna imediatamente o `pollId` e o `pollUrl` curto para geração do QR Code no HUD.

- **Método**: `POST`
- **URL**: `https://www.copajunge.games/api/polls`
- **Autenticação**: `X-API-Key: <POLLS_HUD_API_KEY>` (obrigatório)
- **Header Opcional**: `Idempotency-Key: <uuid-v4>` (evita duplicação em caso de retry de rede no HUD)

#### Payload de Requisição (`application/json`)

| Campo | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `title` | `string` | **Sim** | Título da enquete (`3` a `160` caracteres). Ex.: `"MVP — Shakthar ToNext vs Pynarol (MD3)"`. |
| `options` | ` Array<string \| { id?: string, label: string }>` | **Sim** | Lista de `2` a `60` opções. Aceita strings simples no formato `"Nome (Time)"` ou objetos `{ id, label }`. Cada rótulo deve ter entre `1` e `120` caracteres. |
| `type` | `"mvp" \| "ptw" \| "custom"` | Não | Tipo semântico da enquete. Padrão: `"mvp"`. |
| `deadlineAt` | `string (ISO 8601) \| number (epoch ms)` | Condicional* | Data/hora limite para encerramento automático. *Se omitido, usa `durationSeconds` (ou o default do `type`: 300s para `mvp`, 72000s para `ptw`). |
| `durationSeconds` | `number` | Condicional* | Duração em segundos a partir do horário do servidor (`60` a `604800` — até 7 dias). Ignorado se `deadlineAt` for informado explicitamente. |
| `hideResultsUntilClosed` | `boolean` | Não | Quando `true` (padrão), oculta a contagem de votos nas consultas públicas sem `X-API-Key` até que a enquete feche. |
| `metadata` | `object` | Não | Metadados livres opcionais (ex.: `{ "matchId": "1-67bbba8b...", "edition": "COPA_JUNGE_7", "week": 1 }`). |

#### Exemplo de Request (`POST /api/polls`)
```json
{
  "title": "MVP da Partida — Shakthar ToNext vs Pynarol",
  "type": "mvp",
  "durationSeconds": 300,
  "hideResultsUntilClosed": true,
  "options": [
    "LEON1D4S (Shakthar ToNext)",
    "rhandreco (Shakthar ToNext)",
    "daftzera (Shakthar ToNext)",
    "dhigo92 (Pynarol)",
    "Pauletovski (Pynarol)"
  ],
  "metadata": {
    "edition": "COPA_JUNGE_7",
    "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
  }
}
```

#### Exemplo de Response (`201 Created`)
```json
{
  "success": true,
  "poll": {
    "pollId": "cj7m9x2k",
    "pollUrl": "https://copajunge.games/v/cj7m9x2k",
    "canonicalUrl": "https://www.copajunge.games/v/cj7m9x2k",
    "title": "MVP da Partida — Shakthar ToNext vs Pynarol",
    "type": "mvp",
    "status": "open",
    "hideResultsUntilClosed": true,
    "resultsHidden": false,
    "createdAt": "2026-10-21T22:00:00.000Z",
    "deadlineAt": "2026-10-21T22:05:00.000Z",
    "closedAt": null,
    "totalVotes": 0,
    "leaderOptionIds": [],
    "options": [
      {
        "id": "opt_1",
        "index": 0,
        "label": "LEON1D4S (Shakthar ToNext)",
        "voteCount": 0,
        "percentage": 0
      },
      {
        "id": "opt_2",
        "index": 1,
        "label": "rhandreco (Shakthar ToNext)",
        "voteCount": 0,
        "percentage": 0
      },
      {
        "id": "opt_3",
        "index": 2,
        "label": "daftzera (Shakthar ToNext)",
        "voteCount": 0,
        "percentage": 0
      },
      {
        "id": "opt_4",
        "index": 3,
        "label": "dhigo92 (Pynarol)",
        "voteCount": 0,
        "percentage": 0
      },
      {
        "id": "opt_5",
        "index": 4,
        "label": "Pauletovski (Pynarol)",
        "voteCount": 0,
        "percentage": 0
      }
    ],
    "metadata": {
      "edition": "COPA_JUNGE_7",
      "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
    }
  }
}
```

---

### 5.2 Consultar Estado e Votos da Enquete (`read`) — `GET /api/polls/:pollId`

Retorna os metadados da enquete e a contagem de votos por opção. Serve tanto ao polling contínuo do HUD (4s no MVP / 5min no PTW) quanto à ação **"Importar resultado"** de uma enquete anterior por link ou ID.

- **Método**: `GET`
- **URL**: `https://www.copajunge.games/api/polls/:pollId`
- **Autenticação**:
  - **Com `X-API-Key: <POLLS_HUD_API_KEY>` (HUD)**: retorna sempre `voteCount`, `percentage` e `totalVotes` reais, mesmo enquanto `status === "open"` e `hideResultsUntilClosed === true`.
  - **Sem `X-API-Key` (Público/Browser)**: se `status === "open"` e `hideResultsUntilClosed === true`, retorna `resultsHidden: true`, `totalVotes: <number>` (total agregado de votos recebidos para exibir engajamento) e `voteCount: null, percentage: null` em cada item de `options[]`. Assim que a enquete fecha (`status === "closed"` ou `now >= deadlineAt`), passa a retornar `resultsHidden: false` e os votos completos.

#### Garantias de Contrato no `GET /api/polls/:pollId`
1. **Estabilidade de `id` e Ordem (`index`)**: `options[]` é **sempre** retornado na ordem exata de criação (`index: 0, 1, 2...`), com `id` imutável (`"opt_1"`, `"opt_2"`...). A API nunca reordena o array por número de votos.
2. **Fechamento Automático por `deadlineAt`**: se `deadlineAt` já passou no relógio do servidor no momento do `GET`, o campo `status` já retorna `"closed"` e `closedAt` reflete o instante de encerramento, sem depender de chamada `PUT` manual.
3. **Empates e Liderança**: `leaderOptionIds` contém o(s) `id`(s) da(s) opção(ões) com maior `voteCount` (array vazio quando `totalVotes === 0` ou quando `resultsHidden === true`). `percentage` é arredondado em 1 casa decimal (`0.0` a `100.0`).

#### Exemplo de Response com `X-API-Key` (`200 OK`)
```json
{
  "success": true,
  "poll": {
    "pollId": "cj7m9x2k",
    "pollUrl": "https://copajunge.games/v/cj7m9x2k",
    "canonicalUrl": "https://www.copajunge.games/v/cj7m9x2k",
    "title": "MVP da Partida — Shakthar ToNext vs Pynarol",
    "type": "mvp",
    "status": "open",
    "hideResultsUntilClosed": true,
    "resultsHidden": false,
    "createdAt": "2026-10-21T22:00:00.000Z",
    "deadlineAt": "2026-10-21T22:05:00.000Z",
    "closedAt": null,
    "serverNow": "2026-10-21T22:02:16.000Z",
    "totalVotes": 42,
    "leaderOptionIds": ["opt_1"],
    "options": [
      {
        "id": "opt_1",
        "index": 0,
        "label": "LEON1D4S (Shakthar ToNext)",
        "voteCount": 24,
        "percentage": 57.1
      },
      {
        "id": "opt_2",
        "index": 1,
        "label": "rhandreco (Shakthar ToNext)",
        "voteCount": 9,
        "percentage": 21.4
      },
      {
        "id": "opt_3",
        "index": 2,
        "label": "daftzera (Shakthar ToNext)",
        "voteCount": 3,
        "percentage": 7.1
      },
      {
        "id": "opt_4",
        "index": 3,
        "label": "dhigo92 (Pynarol)",
        "voteCount": 4,
        "percentage": 9.5
      },
      {
        "id": "opt_5",
        "index": 4,
        "label": "Pauletovski (Pynarol)",
        "voteCount": 2,
        "percentage": 4.8
      }
    ],
    "metadata": {
      "edition": "COPA_JUNGE_7",
      "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
    }
  }
}
```

#### Exemplo de Response Público sem `X-API-Key` enquanto aberta (`200 OK`)
```json
{
  "success": true,
  "poll": {
    "pollId": "cj7m9x2k",
    "pollUrl": "https://copajunge.games/v/cj7m9x2k",
    "canonicalUrl": "https://www.copajunge.games/v/cj7m9x2k",
    "title": "MVP da Partida — Shakthar ToNext vs Pynarol",
    "type": "mvp",
    "status": "open",
    "hideResultsUntilClosed": true,
    "resultsHidden": true,
    "createdAt": "2026-10-21T22:00:00.000Z",
    "deadlineAt": "2026-10-21T22:05:00.000Z",
    "closedAt": null,
    "serverNow": "2026-10-21T22:02:16.000Z",
    "totalVotes": 42,
    "leaderOptionIds": [],
    "options": [
      { "id": "opt_1", "index": 0, "label": "LEON1D4S (Shakthar ToNext)", "voteCount": null, "percentage": null },
      { "id": "opt_2", "index": 1, "label": "rhandreco (Shakthar ToNext)", "voteCount": null, "percentage": null },
      { "id": "opt_3", "index": 2, "label": "daftzera (Shakthar ToNext)", "voteCount": null, "percentage": null },
      { "id": "opt_4", "index": 3, "label": "dhigo92 (Pynarol)", "voteCount": null, "percentage": null },
      { "id": "opt_5", "index": 4, "label": "Pauletovski (Pynarol)", "voteCount": null, "percentage": null }
    ],
    "metadata": {
      "edition": "COPA_JUNGE_7",
      "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
    }
  }
}
```

---

### 5.3 Fechar Enquete / Atualizar Deadline (`close`) — `PUT /api/polls/:pollId`

Encerra imediatamente a votação e/ou atualiza o `deadlineAt`, revelando o resultado final para todos os clientes.

- **Método**: `PUT`
- **URL Principal**: `https://www.copajunge.games/api/polls/:pollId`
- **Alias Aceito**: `https://www.copajunge.games/api/polls/:pollId/close` (caso o `pollProvider.ts` prefira chamar `/close` sem body)
- **Autenticação**: `X-API-Key: <POLLS_HUD_API_KEY>` (obrigatório)
- **Idempotência**: chamar `PUT` para fechar uma enquete que já está `closed` retorna `200 OK` com o estado final consolidado, sem erro.

#### Payload de Requisição (`application/json` — opcional no alias `/close`)

| Campo | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `status` | `"closed"` | Não (default `"closed"`) | Define o estado como encerrado. (Também aceita `"close": true` ou `"action": "close"`). |
| `deadlineAt` | `string (ISO 8601) \| number (epoch ms)` | Não | Se informado junto com `status: "closed"`, registra o deadline efetivo; se enviado sozinho com data futura e `"status": "open"`, permite estender/ajustar o prazo da enquete em andamento. |

#### Exemplo de Request (`PUT /api/polls/cj7m9x2k`)
```json
{
  "status": "closed",
  "deadlineAt": "2026-10-21T22:03:45.000Z"
}
```

#### Exemplo de Response (`200 OK`)
```json
{
  "success": true,
  "poll": {
    "pollId": "cj7m9x2k",
    "pollUrl": "https://copajunge.games/v/cj7m9x2k",
    "canonicalUrl": "https://www.copajunge.games/v/cj7m9x2k",
    "title": "MVP da Partida — Shakthar ToNext vs Pynarol",
    "type": "mvp",
    "status": "closed",
    "hideResultsUntilClosed": true,
    "resultsHidden": false,
    "createdAt": "2026-10-21T22:00:00.000Z",
    "deadlineAt": "2026-10-21T22:03:45.000Z",
    "closedAt": "2026-10-21T22:03:45.120Z",
    "serverNow": "2026-10-21T22:03:45.120Z",
    "totalVotes": 58,
    "leaderOptionIds": ["opt_1"],
    "options": [
      { "id": "opt_1", "index": 0, "label": "LEON1D4S (Shakthar ToNext)", "voteCount": 33, "percentage": 56.9 },
      { "id": "opt_2", "index": 1, "label": "rhandreco (Shakthar ToNext)", "voteCount": 12, "percentage": 20.7 },
      { "id": "opt_3", "index": 2, "label": "daftzera (Shakthar ToNext)", "voteCount": 4, "percentage": 6.9 },
      { "id": "opt_4", "index": 3, "label": "dhigo92 (Pynarol)", "voteCount": 6, "percentage": 10.3 },
      { "id": "opt_5", "index": 4, "label": "Pauletovski (Pynarol)", "voteCount": 3, "percentage": 5.2 }
    ],
    "metadata": {
      "edition": "COPA_JUNGE_7",
      "matchId": "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
    }
  }
}
```

---

### 5.4 Parsing de Links e "Importar Resultado" (`parseUrl`)

O HUD possui a função de abrir uma enquete antiga colando o link ou ID para **Importar resultado** na transmissão (ex.: exibir na transmissão de hoje o vencedor do PTW aberto ontem).

#### Formatos de Entrada Suportados por `parseUrl(input: string)`
O helper `parseUrl` no `electron/pollProvider.ts` deve aceitar qualquer um dos formatos abaixo e extrair `pollId`:
1. **Link curto oficial (QR Code)**: `https://copajunge.games/v/cj7m9x2k` ou `https://www.copajunge.games/v/cj7m9x2k`
2. **Rota longa do portal**: `https://www.copajunge.games/enquete/cj7m9x2k` ou `https://www.copajunge.games/polls/cj7m9x2k`
3. **Query param**: `https://www.copajunge.games/enquete?id=cj7m9x2k`
4. **URL direta da API**: `https://www.copajunge.games/api/polls/cj7m9x2k`
5. **ID puro**: `cj7m9x2k` (8 a 36 caracteres `[a-zA-Z0-9_-]`)

#### Esclarecimento Canônico: Enquete Nativa Copa Junge vs. Links Legados do Strawpoll
- **Enquetes Nativas Copa Junge**: ao colar qualquer link acima no campo "Importar resultado", `parseUrl(input)` extrai `pollId` e chama `GET /api/polls/:pollId` (com `X-API-Key`), retornando os votos e opções independentemente de a enquete estar aberta ou encerrada há dias/semanas.
- **Links Legados do Strawpoll (`https://strawpoll.com/...`)**: a API da Copa Junge **não faz proxy nem importa automaticamente enquetes hospedadas no Strawpoll**. Se o usuário colar um link `strawpoll.com/<id>` no HUD, `parseUrl` deve retornar `null` (ou `{ provider: "strawpoll_legacy", pollId }` caso o HUD mantenha leitura legada local somente para histórico antigo), exibindo mensagem clara ao operador caso apenas o provider Copa Junge esteja ativo.

---

## 6. Endpoints do Portal Web/Mobile e Admin (Fora do HUD, parte do Backend CJ-004)

Para completude do contrato entre o HUD e o Portal Copa Junge, seguem os dois endpoints consumidos pelo navegador mobile dos eleitores e pelo painel Admin da Copa Junge:

### 6.1 Registrar Voto Autenticado (Mobile) — `POST /api/polls/:pollId/vote`
- **Autenticação**: `Authorization: Bearer <supabase_user_jwt>` (obrigatório; exige conta Copa Junge autenticada e não-anônima).
- **Request Body**:
  ```json
  {
    "optionId": "opt_1"
  }
  ```
- **Regras de Negócio**:
  - Se o usuário ainda não votou e a enquete está `open` (`now < deadlineAt`): grava o voto único (`UNIQUE (poll_id, user_id)`), incrementa a contagem e retorna `200 OK` com `myVote: { optionId: "opt_1", votedAt: "..." }`.
  - Se o usuário já votou nesta enquete: retorna `409 CONFLICT` (`code: "ALREADY_VOTED"`, incluindo `myVote` com a opção originalmente escolhida).
  - Se a enquete já encerrou (`status === "closed"` ou `now >= deadlineAt`): retorna `410 GONE` (`code: "POLL_CLOSED"`).
- **Observação em `GET /api/polls/:pollId` com `Authorization: Bearer <supabase_user_jwt>`**:
  - Quando a página mobile consulta `GET /api/polls/:pollId` enviando o Bearer token do usuário logado, o objeto `poll` inclui adicionalmente `"myVote": { "optionId": "opt_1", "votedAt": "2026-10-21T22:01:10.000Z" }` (ou `"myVote": null` se ainda não votou), permitindo mostrar o estado "Voto registrado!" ao reabrir o link no celular.

### 6.2 Relatório Admin de Participação Individual — `GET /api/polls/:pollId/participants`
- **Autenticação**: Sessão Admin Copa Junge (`Authorization: Bearer <admin_jwt>`) ou `X-API-Key: <POLLS_HUD_API_KEY>`.
- **Query Params Opcionais**: `edition=COPA_JUNGE_7` (para consolidar múltiplas enquetes da edição no painel Admin).
- **Response (`200 OK`)**: lista auditável de participantes que votaram na enquete (`userId`, `nickname`, `steamId`, `votedAt`) para contabilização de presença/engajamento da comunidade nas próximas Copas.

---

## 7. Códigos de Erro e Rate Limits

### 7.1 Envelope Padrão de Erro
Todas as respostas `4xx` e `5xx` utilizam o mesmo formato JSON:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_API_KEY",
    "message": "Chave de API ausente ou inválida.",
    "details": null
  }
}
```

### 7.2 Tabela de Códigos de Erro

| HTTP Status | `error.code` | Causa / Quando ocorre |
|---|---|---|
| `400` | `INVALID_PAYLOAD` | JSON malformado, `title` vazio, menos de 2 ou mais de 60 opções, opção vazia/duplicada ou `deadlineAt` no passado na criação. |
| `401` | `INVALID_API_KEY` | Header `X-API-Key` ausente ou inválido em `POST /api/polls` ou `PUT /api/polls/:pollId`. |
| `401` | `AUTH_REQUIRED` | Usuário mobile não autenticado (ou sessão anônima/expirada) ao tentar votar em `POST /api/polls/:pollId/vote`. |
| `403` | `FORBIDDEN` | Tentativa de acessar `/participants` sem permissão de Admin. |
| `404` | `POLL_NOT_FOUND` | `pollId` informado não existe. |
| `409` | `ALREADY_VOTED` | Usuário autenticado já registrou seu voto nesta enquete (1 voto por usuário). |
| `410` | `POLL_CLOSED` | Tentativa de votar após o encerramento manual (`status = "closed"`) ou após `deadlineAt`. |
| `422` | `INVALID_OPTION` | `optionId` enviado no voto não pertence à enquete informada. |
| `429` | `RATE_LIMITED` | Limite de requisições excedido (inclui header `Retry-After` em segundos). |
| `500` | `INTERNAL_ERROR` | Erro interno inesperado no servidor/banco. |

### 7.3 Rate Limits

| Operação | Limite | Observação |
|---|---|---|
| `POST /api/polls` (com `X-API-Key`) | **30 criações / 5 min** | Folga ampla para recriações durante a transmissão. |
| `GET /api/polls/:pollId` (com `X-API-Key`) | **120 req / min por enquete** | Suporta com folga o polling de **4 segundos** (`15 req/min`) de múltiplos clientes do HUD simultâneos. |
| `GET /api/polls/:pollId` (público por IP) | **60 req / min por IP** | Proteção para a página mobile aberta pelos espectadores. |
| `PUT /api/polls/:pollId` (com `X-API-Key`) | **30 req / min** | Fechamento / atualização de deadline. |
| `POST /api/polls/:pollId/vote` (por usuário/IP) | **10 tentativas / min** | 1 voto efetivo persistido por `(poll_id, user_id)`. |

---

## 8. Exemplos Prontos (`curl`) e Referência `electron/pollProvider.ts`

### 8.1 Exemplos `curl` para Teste Rápido

#### 1) Criar Enquete MVP (5 minutos, resultado oculto para o público)
```bash
curl -X POST "https://www.copajunge.games/api/polls" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: ${POLLS_HUD_API_KEY}" \
  -d '{
    "title": "MVP — Shakthar ToNext vs Pynarol",
    "type": "mvp",
    "durationSeconds": 300,
    "hideResultsUntilClosed": true,
    "options": [
      "LEON1D4S (Shakthar ToNext)",
      "rhandreco (Shakthar ToNext)",
      "daftzera (Shakthar ToNext)",
      "dhigo92 (Pynarol)",
      "Pauletovski (Pynarol)"
    ]
  }'
```

#### 2) Criar Enquete PTW (20 horas, ~40 jogadores da semana)
```bash
curl -X POST "https://www.copajunge.games/api/polls" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: ${POLLS_HUD_API_KEY}" \
  -d '{
    "title": "Player of the Week (PTW) — Semana 1 CJ7",
    "type": "ptw",
    "durationSeconds": 72000,
    "hideResultsUntilClosed": true,
    "options": [
      "LEON1D4S (Shakthar ToNext)",
      "rhandreco (Shakthar ToNext)",
      "Pauletovski (Pynarol)",
      "nollan9 (Olympique de Cisseille)"
    ]
  }'
```

#### 3) Ler Parciais em Tempo Real no HUD (`GET` com `X-API-Key` a cada 4s)
```bash
curl -X GET "https://www.copajunge.games/api/polls/cj7m9x2k" \
  -H "Accept: application/json" \
  -H "X-API-Key: ${POLLS_HUD_API_KEY}"
```

#### 4) Fechar Enquete Imediatamente no HUD (`PUT`)
```bash
curl -X PUT "https://www.copajunge.games/api/polls/cj7m9x2k" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: ${POLLS_HUD_API_KEY}" \
  -d '{
    "status": "closed"
  }'
```

---

### 8.2 Exemplo de Implementação para `electron/pollProvider.ts` (HUD Ricardo Pimp)

```ts
export interface PollOptionResult {
  id: string;        // Estável: "opt_1", "opt_2", ...
  index: number;     // Ordem fixa de criação: 0..N-1
  label: string;     // Ex.: "LEON1D4S (Shakthar ToNext)"
  voteCount: number | null;
  percentage: number | null;
}

export interface PollSnapshot {
  pollId: string;
  pollUrl: string;   // Ex.: "https://copajunge.games/v/cj7m9x2k" (usar no QR Code)
  title: string;
  type: 'mvp' | 'ptw' | 'custom';
  status: 'open' | 'closed';
  hideResultsUntilClosed: boolean;
  resultsHidden: boolean;
  createdAt: string;
  deadlineAt: string;
  closedAt: string | null;
  totalVotes: number;
  leaderOptionIds: string[];
  options: PollOptionResult[];
}

export interface CreatePollInput {
  title: string;
  options: string[];
  type?: 'mvp' | 'ptw' | 'custom';
  durationSeconds?: number; // Default: 300 (MVP 5m) ou 72000 (PTW 20h)
  deadlineAt?: string | number;
  hideResultsUntilClosed?: boolean;
}

const DEFAULT_BASE_URL = 'https://www.copajunge.games/api/polls';

export function parseUrl(input: string): string | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;

  // Rejeita explicitamente links legados do Strawpoll no provider nativo Copa Junge
  if (/strawpoll\.com/i.test(raw)) {
    return null;
  }

  // Aceita ID puro (ex.: "cj7m9x2k" ou UUID)
  if (/^[a-zA-Z0-9_-]{6,36}$/.test(raw)) {
    return raw;
  }

  try {
    const url = new URL(raw);
    const idParam = url.searchParams.get('id') || url.searchParams.get('pollId');
    if (idParam && /^[a-zA-Z0-9_-]{6,36}$/.test(idParam)) {
      return idParam;
    }
    const match = url.pathname.match(/\/(?:v|enquete|polls|api\/polls)\/([a-zA-Z0-9_-]{6,36})\/?$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export async function create(
  input: CreatePollInput,
  apiKey: string,
  baseUrl = DEFAULT_BASE_URL
): Promise<PollSnapshot> {
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({
      title: input.title,
      type: input.type ?? 'mvp',
      options: input.options,
      durationSeconds: input.durationSeconds,
      deadlineAt: input.deadlineAt,
      hideResultsUntilClosed: input.hideResultsUntilClosed ?? true,
    }),
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    throw new Error(body?.error?.message || `Falha ao criar enquete (HTTP ${res.status})`);
  }
  return body.poll as PollSnapshot;
}

export async function read(
  pollIdOrUrl: string,
  apiKey: string,
  baseUrl = DEFAULT_BASE_URL
): Promise<PollSnapshot> {
  const pollId = parseUrl(pollIdOrUrl);
  if (!pollId) {
    throw new Error('Link ou ID de enquete Copa Junge inválido.');
  }
  const res = await fetch(`${baseUrl}/${encodeURIComponent(pollId)}`, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'X-API-Key': apiKey,
    },
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    throw new Error(body?.error?.message || `Falha ao ler enquete (HTTP ${res.status})`);
  }
  return body.poll as PollSnapshot;
}

export async function close(
  pollIdOrUrl: string,
  apiKey: string,
  deadlineAt?: string | number,
  baseUrl = DEFAULT_BASE_URL
): Promise<PollSnapshot> {
  const pollId = parseUrl(pollIdOrUrl);
  if (!pollId) {
    throw new Error('Link ou ID de enquete Copa Junge inválido.');
  }
  const res = await fetch(`${baseUrl}/${encodeURIComponent(pollId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({
      status: 'closed',
      ...(deadlineAt !== undefined ? { deadlineAt } : {}),
    }),
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    throw new Error(body?.error?.message || `Falha ao fechar enquete (HTTP ${res.status})`);
  }
  return body.poll as PollSnapshot;
}
```
