# Fantasy CJ7 — banco e contratos

Contrato vigente em 21/10/2026, por cima do diário de 13/10 abaixo. O importador aceito por `fantasy_private.means` é `rating_rule = faceit-series-v1`, granularidade `serie`, `map` null, URL `https://www.faceit.com/pt/cs2/room/{id}/scoreboard`, e cada atleta do confronto em `records` ou em `absent_players` (`supabase/migrations/20261020141313_fantasy_official_series_rating_and_r1_correction.sql:12-72`). `means()` devolve o rating da série e não tira média de mapas. A frase de importação com `granularity: "mapa"` mais abaixo descreve o contrato de 13/10. A R1 pública está `FINALIZADA` na versão 2; a R2 está `ABERTA` com deadline `2026-10-25T21:30:00Z`. Saldo inicial vigente: 90. Coeficiente vigente: 52,7. Decisões em aberto: [docs/auditoria-regras-2026-10-21.md](docs/auditoria-regras-2026-10-21.md).

Implementação e banco atualizados em 13/10/2026. Nove migrations Fantasy foram aplicadas ao Supabase principal sob autorização explícita do usuário. A economia atual é `cj7-economy-v3`, com preço inicial calculado somente pelo Power Ranking e coeficiente 52,7; o Rating FACEIT continua na pontuação e na valorização das rodadas, que preserva o divisor 55. O saldo inicial é 90 pastucas. A R1 está `ABERTA`, antes do deadline e sem lock. A leitura posterior à migration confirmou 30 preços v3 válidos, dois times com saldo 90, cinco jogadores liquidados e removidos dos elencos, um settlement e uma auditoria; não há snapshots, resultados ou scores.

## Estado da instalação

Aplicadas uma vez pelo Supabase MCP em 12/10/2026, nesta ordem: `fantasy_cj7_schema_v1`, `fantasy_cj7_market_v1`, `fantasy_cj7_settlement_v1` e `fantasy_cj7_correction_reversal_v1`, correspondentes aos quatro arquivos `supabase/migrate-fantasy-*.sql`. Não reaplicar. A primeira migration carrega a fixture histórica `data/fantasy-cj7-v1.json`, com os preços originais, potes e times oficiais. Os sete horários são interpretados em America/Sao_Paulo e armazenados como instantes UTC.

Aplicada uma vez pelo Supabase MCP em 12/10/2026: `fantasy_cj7_snapshot_lock_context_v1`, correspondente a `supabase/migrate-fantasy-snapshot-trigger-security.sql`. `fantasy_private.valid_snapshot` permanece `SECURITY INVOKER`, sem execução direta por clientes. A RPC de lock, que já é `SECURITY DEFINER` com `search_path` vazio, força a validação do constraint trigger imediatamente dentro da transação e então restaura o modo diferido. Leitura remota confirmou sete rodadas fechadas, zero times, snapshots, resultados e scores, além de ACL restrita.

`supabase/migrate-fantasy-late-entry.sql` atualiza `create_team` para considerar o deadline do servidor mesmo quando o lock automático ainda não foi acionado. O teste mostrou que, nesse intervalo, o código anterior atribuía a rodada encerrada ao novo time. A regressão local passou e a migration foi aplicada ao Supabase principal via MCP; a leitura posterior confirmou a função atualizada e preservou o único time preexistente.

Em 13/10/2026, `fantasy_initial_balance_80` alinhou o saldo inicial da temporada e do único time existente em 80 pastucas. Em seguida, `fantasy_pr_only_initial_prices_v2` atualizou atomicamente os 30 preços iniciais para `round(clamp(12 + 55 * (0.111962 + 0.893872 * PR - 0.8)^2, 6, 50), 1)`, avançou a versão para `cj7-economy-v2` e gravou settlement/auditoria idempotentes. Vinte e quatro preços mudaram. A migration não tocou no ledger: os nove lançamentos `buy` e nove `sell` permaneceram. Ela exige R1 aberta antes do prazo e sem elenco, snapshot ou resultado; a verificação posterior confirmou esses estados e que a R1 continuou aberta, sem lock.

Em 13/10/2026, `fantasy_pricing_coefficient_90_reset` avançou para `cj7-economy-v3` e recalculou os 30 preços iniciais com `round(clamp(12 + 52.7 * (0.111962 + 0.893872 * PR - 0.8)^2, 6, 50), 1)`. A formação rhandreco + os quatro Pote 5 mais baratos custa exatamente 90. Por autorização explícita, a operação vendeu os cinco atletas que estavam nos elencos pelo preço inicial v2 então vigente, limpou os dois elencos e deixou todos os dois times com 90 pastucas; contas e histórico de transações foram preservados. A auditoria transacional registrou cinco novas vendas. Revalidação confirmou a versão/saldo v3, 30 de 30 preços corretos, R1 aberta sem lock, nenhum elenco, snapshot, resultado ou score.

Uma conta administrativa precisa ser provisionada por operador confiável em `fantasy_private.admins`, vinculada a uma identidade Supabase Auth verificada. Username, metadata editável e e-mail exibido pelo cliente não autorizam administração. O cliente usa apenas a chave pública. Nunca colocar service role no navegador ou no arquivo de configuração.

O seed deixa todas as rodadas fechadas. Antes da primeira abertura, um administrador configura a faixa de detecção de erro em `configure`: `{ "rating_min": <número>, "rating_max": <número> }`. A spec não define os limites; o seed não inventa nenhum. Os parâmetros ficam versionados e congelados após a primeira abertura. `[-5,5]` existe exclusivamente nas fixtures sintéticas dos testes.

## RPCs

Todas são chamadas pelo endpoint Supabase REST `/rest/v1/rpc/<nome>`, com a sessão Auth existente.

| RPC | Argumentos | Resultado |
|---|---|---|
| `fantasy_state` | nenhum | DTO sanitizado com relógio servidor, rodada, mercado, time próprio, elenco próprio, snapshots, preços, histórico, popularidade e ranking |
| `fantasy_create_team` | `p_username` | Estado; criação e crédito idempotentes por conta |
| `fantasy_trade` | `p_player`, `p_action` (`buy`/`sell`) | Estado após transação |
| `fantasy_captain` | `p_player` ou null | Estado; apenas atleta possuído |
| `fantasy_lock` | `p_round` | Estado; só fecha uma rodada aberta quando o deadline servidor passou |
| `fantasy_admin` | `p_action`, `p_round`, `p_payload`, `p_key`, `p_reason` | Estado ou prévia; identidade administrativa verificada no servidor |

Admin: `configure`, `configure_matches`, `open`, `reschedule`, `import`, `preview`, `settle`, `correct`, `eliminate`. Operações mutáveis exigem chave idempotente de 8–120 caracteres e justificativa de pelo menos 5 caracteres. A mesma chave com conteúdo diferente é rejeitada. `preview` não precisa de chave, não altera preços/pontos e usa a importação pendente.

Importação: `{ "matches": [{ "match_key": "R1-M1", "faceit_id": "<ID real>", "status": "played", "records": [{ "player_key": "nickname-em-minúsculas", "granularity": "mapa", "map": "de_mirage", "rating": <número> }] }] }`. Para `serie`, omitir `map`. Todos os confrontos devem estar resolvidos, com dez atletas por unidade ou justificativa no confronto. Cancelamento exige `status: "cancelled"`, `reason` e `records: []`. Não misturar mapa/série para o mesmo jogador/confronto; não duplicar unidades.

Prévia: `players` com rating não arredondado para cálculo, preço anterior/novo e variação; `scores` com username, capitão, pontos, saldo, valor de elenco e patrimônio; `ranking` com posição compartilhada. Dados oficiais persistem com quatro casas para rating/pontos e uma para pastucas. Os payloads privados preservam a precisão de entrada para recálculos.

`configure_matches`: `{ "matches": [{ "match_key": "R6-M1", "team_a": "<time oficial>", "team_b": "<time oficial>" }, ...] }`. Classificados reais não são inferidos de rating. `eliminate`: `{ "teams": ["<time eliminado>", "<outro time eliminado>"] }`, apenas depois das rodadas 5/6 e antes da abertura seguinte. `reschedule`: `{ "first_game_at": "<ISO com offset ou Z>" }`; não reabre depois do primeiro horário de jogo ou de qualquer resultado jogado registrado. Reagendar uma rodada nunca aberta mantém o mercado fechado.

## Garantias e limites

- Cada mutação trava a mesma linha de temporada antes de tocar carteira, roster, lock ou efeitos oficiais. Revalida `clock_timestamp()` depois da espera, evitando compra no último segundo após o deadline.
- Não há DML direto concedido ao cliente para valores oficiais. Tabelas expostas têm RLS; teams/rosters são legíveis somente pelo dono. DTOs públicos não incluem e-mail, UUID ou identificadores internos de conta. Resultados brutos, imports, ledger e auditoria permanecem privados.
- Snapshots são imutáveis, inclusive via trigger, com cinco atletas e um capitão. Reaberturas anteriores ao primeiro jogo preservam o ciclo antigo e produzem outro ciclo de lock; o DTO revela somente o ciclo atual após fechamento.
- Correções preservam versões anteriores e refazem todos os resultados posteriores em uma transação. Recalculam preços, pontos, patrimônio e créditos das vendas automáticas. Compras e vendas voluntárias mantêm os preços efetivamente executados; não são retroativamente renegociadas. Auditoria conserva os valores anteriores das vendas automáticas.
- Pela regra aprovada pelo usuário, uma correção que deixe a carteira negativa reverte ciclos posteriores de compra: desfaz compra mantida ou desfaz compra e venda do mesmo ciclo. As reversões são lançamentos compensatórios idempotentes, removem o atleta corrente e preservam snapshots/versionamento histórico. Se os ciclos elegíveis não recompuserem saldo não negativo, a RPC retorna erro e a transação falha integralmente; não há dívida nem saldo negativo persistido. A regressão local cobre também esse limite na RPC administrativa e confirma que não sobra alteração parcial nem chave idempotente.
- Não há pontos provisórios. O ranking usa somente versões finalizadas, depois patrimônio corrente, com empate compartilhado.
- As nove migrations Fantasy foram conferidas no Supabase principal por MCP. A leitura de 13/10/2026 confirmou a versão v3, 30 preços PR-only com coeficiente 52,7, saldo inicial 90, dois times resetados, cinco entradas novas de venda no ledger e zero elencos, snapshots, resultados ou scores. RLS/ACL dos RPCs foram revisadas; tabelas privadas sem política permanecem sem grants diretos. Auth/PostgREST foi exercitado somente na stack local descartável. Adiamento depois do horário agendado exige tratamento administrativo com mercado congelado; o MVP usa a barreira temporal conservadora para evitar reabertura durante um jogo sem importação.

## Verificação reproduzível sem rede

`node --test tests/fantasy-engine.test.mjs tests/fantasy-analysis.test.mjs` e `node tests/run-fantasy-db.mjs`. O segundo usa PostgreSQL 16 já instalado, cria um cluster temporário isolado por socket, aplica os SQLs, executa roles/claims sintéticas, verifica a entrada tardia, sete rodadas e concorrência, encerra e remove somente seu cluster. `FANTASY_PG_BIN` permite indicar outra instalação existente. Nenhuma dependência é instalada e nenhum endpoint hospedado é chamado.

Regressão de correção: `node tests/run-fantasy-db.mjs --correction-reversal` executa em cluster isolado a reversão de ciclos posteriores já vendidos e ainda mantidos, retries idempotentes, saldo/ledger, preservação de snapshots, recálculo de patrimônio dependente e rollback da RPC administrativa diante de reversões insuficientes. Termina com PASS e remove o cluster temporário. `--known-correction-blocker` continua aceito como alias legado para esta regressão; não termina mais com exit 2.

Próximo passo exato: obter proveniência map-level para os dois atletas restantes, identidade verificável da série pai em cada amostra e dados da `COPA_JUNGE_7` quando o endpoint retornar; a última consulta respondeu HTTP 503. Validar Chrome/Android com SDK/ADB ou dispositivo, pois Safari/iOS passou com fixture local. FCJ7-010 passa: reversões posteriores são tentadas na transação; uma eventual impossibilidade só causa rollback integral, sem dívida ou versão parcial. FCJ7-013 e a liberação oficial aguardam Android e calibração. Nenhuma rodada foi aberta.
