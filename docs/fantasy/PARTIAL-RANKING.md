# Ranking parcial e valorização estimada

Migração aplicada no projeto `simulador-cj7` (`ofutztjbepyurgcvhegn`) em 19/10/2026, versão registrada `20261019185319`. Snapshot revisado R1/revisão 1: hash canônico `d096dccb8deea23a74678ddc13caebe5`, coleta `2026-10-19T16:15:08.973817+00:00`. GETs públicos validados antes da publicação: 33 projeções, um participante sem snapshot, 20 preços estimados e dez pendentes. Fingerprints de rodadas, preços, pontos, times e contagens de snapshots/elencos permaneceram idênticos após staging.

## Fontes e cálculos

- Os quatro mapas revisados de `data/fantasy-round-preview-cj7-r1.json` continuam como fonte. O importador offline chama `buildRoundPreview` para verificar granularidade, identidades FACEIT e o catálogo canônico antes de preparar SQL.
- `fantasy_private.partial_snapshots` guarda somente observações públicas revisadas, separadas de imports, preços e resultados oficiais. Não guarda escolhas dos participantes. A revisão é imutável: repetir o mesmo conteúdo é idempotente; conteúdo diferente exige revisão nova. A leitura usa apenas a revisão mais recente da rodada corrente CJ7, efetivamente fechada.
- O staging privado é exclusivo do operador confiável, sem EXECUTE ou acesso à tabela para anon/authenticated. O SQL valida a coleta específica da R1, os dois confrontos, os quatro mapas, participantes e a exceção explicitamente aprovada de Junge zero/QGZERA excluído. Não generaliza substituições ou edições.
- A função pública de ranking executa somente SELECTs. Usa apenas snapshots congelados de cinco jogadores e um capitão, na lock_version vigente. Não reconstrói escalações pelo elenco atual. Soma `coalesce(rating, 0)` e duplica o capitão (`supabase/migrations/20261019164654_fantasy_partial_user_ranking.sql:117`); os pontos anteriores só entram quando homologados na versão vigente. Rating null, portanto, entra como zero nessa soma parcial.
- Patrimônio estimado = saldo congelado + soma de `fantasy_private.next_price(preço_congelado, rating_parcial)`. Rating pendente null mantém o preço congelado nessa soma. Participante sem snapshot válido fica sem projeção; patrimônio confirmado sem fonte também fica null.

A migration `20261020141313_fantasy_official_series_rating_and_r1_correction.sql:88-94` substituiu a média dos mapas e o hardcode `jungee- = 0` de `partial_ratings()`. Ausência confirmada passa a ser `absent_players` com rating null, sem nome fixo. O preço projetado de ausência é o preço base e a variação estimada é 0 (`:115-116`). A soma de `partial_ranking()` não foi reescrita e continua com `coalesce` para 0. O selo do frontend exige `round_rating === 0` para aceitar `confirmed-absent` (`modules/fantasy-pitch-round-score.mjs:12-13`); com null, a parcial inteira é recusada. O texto de Junge zero neste arquivo descreve a função de 19/10, não a de 20/10.
- A projeção de atleta usa `fantasy_private.price(player, rodada)` como preço base e `maintenance(base)` como referência. O rating histórico é informativo: nunca é somado ao rating da rodada. Para rating null, preço projetado e delta são null. Não há escrita em saldo, ledger, preços, pontos, picks ou estado de rodada.
- Retorno de usuários: somente nome já público, posições e totais oficiais/estimados. Não retorna IDs de usuários/times/snapshots, atletas escolhidos ou capitão. Retorno de atletas contém apenas identificadores públicos e campos de desempenho/preço.
- A projeção é incompleta e manual: cobertura e horário da coleta são exibidos. Não antecipa resultado de partidas pendentes nem anuncia tracking automático.

## Preparar a revisão e testar

```sh
node scripts/prepare-fantasy-ranking-preview.mjs 1 > /tmp/pastola-ranking-preview.sql
node --test tests/fantasy-ranking-db.test.mjs tests/fantasy-user-ranking.test.mjs
```

O primeiro comando somente imprime SQL. Os testes de banco usam PostgreSQL 16 real (`initdb`, `pg_ctl`, `psql`) temporário, via socket local, com escalações sintéticas e sem conexão com produção. Verificam 33 projeções + um participante sem snapshot, capitão, preços e arredondamento, null versus zero, idempotência, conflitos de revisão, grants/RLS/search_path, execução dos endpoints em transação read-only, isolamento do elenco atual e de outra lock_version e aceitação apenas da versão homologada dos pontos oficiais. No macOS, o sandbox pode bloquear a memória compartilhada do initdb; o ensaio requer permissão local para iniciar esse processo. O gateway `tests/fantasy-ranking-browser.mjs` permite QA de GETs contra esse banco temporário; não é fallback da aplicação.

## Ordem de release

1. Conferir main remoto e projeto Supabase de destino. Registrar hashes de rodadas, preços e pontos oficiais e contagens de snapshots/elencos, sem exportar escolhas.
2. Revisar e aplicar somente `20261019164654_fantasy_partial_user_ranking.sql`.
3. Revisar o SQL de staging gerado do snapshot público e executá-lo via canal confiável. Não chamar `fantasy_state`, `fantasy_admin`, lock ou homologação.
4. Testar GET de `fantasy_public_ranking` e `fantasy_public_athlete_projection` com chave pública. Na coleta atual, esperar 33 projeções válidas e um participante sem projeção; 20 atletas com nota conhecida incluindo Junge e dez pendentes.
5. Publicar frontend e conferir Ranking parcial/homologado, prévia e Jogadores. Repetir fingerprints oficiais e verificar ausência de campos privados no payload.

## Rollback

Reverter somente o commit deste frontend, preservando commits posteriores/alheios. Os endpoints novos podem permanecer temporariamente sem uso: são leituras independentes. Se precisar removê-los, remover primeiro os wrappers públicos e depois as funções de projeção privadas; manter a tabela privada de observações para auditoria, sem permissões de cliente. Não desfazer preços, pontos, saldo ou estado, pois este conjunto não os altera.
