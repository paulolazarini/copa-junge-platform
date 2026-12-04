# Resumo de pontuação do Meu time

Migração `20261019192934_fantasy_my_score_summary.sql` aplicada no projeto `simulador-cj7`, registro `20261019194130`, em 19/10/2026. Grants e search_path conferidos; GET anônimo rejeitado com HTTP 401/SQLSTATE 42501. Fingerprints de rodadas, preços, pontos, times e contagens de snapshots/elencos permaneceram idênticos. Nenhuma identidade real foi simulada em produção; cenários autenticados completos foram validados em PostgreSQL descartável. Se a RPC estiver indisponível, a UI mantém as métricas pendentes e o restante do Meu time continua funcionando.

`fantasy_my_score_summary(p_round)` resolve o participante por `auth.uid()`. Não aceita identificador de outra pessoa nem retorna escolhas ou capitão. A função privada é STABLE, SECURITY DEFINER com `search_path=''`; o wrapper público é SECURITY INVOKER, acessível apenas a authenticated. Não há escrita, fechamento ou homologação nesse caminho.

- **Pontuação oficial acumulada:** soma apenas scores das rodadas CJ7 FINALIZADA, na versão homologada vigente.
- **Total com parcial:** utiliza `partial_ranking()` para somar o oficial à prévia ativa da rodada atual sobre snapshot congelado válido. Sem fonte ou snapshot válido, permanece null/Pendente. Quando todas as rodadas estão homologadas, retorna o oficial e a legenda “Sem parcial ativa · total homologado”.
- **Escalação da rodada:** score homologado da rodada selecionada ou parcial atual proveniente do mesmo helper do Ranking. Rodada futura não recebe a pontuação da atual; fica pendente. O total acumulado permanece relativo ao contexto atual, independentemente da seleção histórica.

O helper compartilhado mantém capitão 2×. Desde `20261020141313_fantasy_official_series_rating_and_r1_correction.sql:88-94`, a exceção hardcoded de Junge em zero saiu de `partial_ratings()`: ausência é rating null. A soma parcial ainda faz `coalesce(rating, 0)` (`20261019164654_fantasy_partial_user_ranking.sql:117`), então o total conta zero enquanto o preço congela. Não se reconstrói escalação pelo elenco editável. Reabertura, lock_version diferente e troca da rodada invalidam a parcial conforme o contrato do Ranking; após homologação não se conserva a contribuição parcial anterior.

As chamadas usam o cliente autenticado existente com `cache:no-store`. O frontend descarta resposta de sessão/request substituído, confere a rodada selecionada e não calcula pontos ou valores monetários. Hoje o Meu time exibe a rodada corrente; o parâmetro de seleção permite consumo histórico sem copiar fórmulas.

## Verificação local

`node --test tests/fantasy-score-summary.test.mjs tests/fantasy-client.test.mjs tests/fantasy-ranking-db.test.mjs`

Os contratos são executados em PostgreSQL 16 temporário, sem conexão com produção. O cenário R1 homologada + R2 parcial usa uma **fixture sintética local** inserida diretamente no banco descartável. Isso não é staging R2 de produção, não amplia o importador R1 revisado e não fornece dados reais de uma rodada futura.

Rollback não destrutivo: reverter a integração frontend e revogar EXECUTE das duas funções novas se necessário. Não alterar preços, saldos, resultados ou snapshots oficiais.

## Escopo mínimo da migração autenticada

A migração cria somente `fantasy_private.my_score_summary(integer)` e o wrapper `public.fantasy_my_score_summary(integer)`. Nenhuma tabela, coluna, policy de RLS, flag ou dado é alterado. O helper privado resolve o próprio time por `auth.uid()` e reutiliza a projeção existente; o wrapper é invoker. Ambos são STABLE e têm `search_path=''`.

Privilégios: revogar EXECUTE de PUBLIC, anon e authenticated nas duas funções novas e então conceder EXECUTE exclusivamente a authenticated. Nenhuma função existente recebe grant novo. Um authenticated sem identidade válida também é rejeitado pelo helper. Não há RPC de consulta de outro participante, nem ampliação do retorno público do Ranking.

## Verificação e rollback da release

1. Atualizar a base após o diagnóstico COPAJUNGE-E; manter a compatibilidade de imports/exports dos módulos públicos. O commit visual é independente desta migração.
2. Registrar fingerprints de rodadas, preços, scores, times e contagens de snapshots antes da aplicação. Aplicar somente esta migração pelo MCP oficial, sem usar execute_sql para DDL. Se o resultado for incerto, consultar existência/definição/grants e histórico antes de repetir.
3. Conferir metadados das duas funções, grants e `search_path`; confirmar recusa de anon e de chamada autenticada sem identidade. Conferir a UI autenticada apenas numa conta autorizada, sem criar credenciais ou homologar dados durante QA. R1+R2 continua sendo cenário exclusivo de banco descartável.
4. Verificar que erro/ausência da RPC deixa métricas Pendente sem impedir o fluxo oficial do Meu time. Conferir métricas separadas da moeda, teclado e mobile; repetir fingerprints depois.
5. Rollback: remover primeiro a integração frontend/estilos de Meu time, mantendo o refinamento do Ranking e releases concorrentes. Caso necessário, uma migração revisada revoga apenas os EXECUTEs das duas funções novas. As funções podem permanecer inacessíveis; não remover nem modificar snapshots, pontos, preços ou saldos. Não executar reset ou reverter outros recursos.
