# Pick’ems

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=pickem&season=COPA_JUNGE_7`.

## Propósito

Registrar palpites e acompanhar a classificação comunitária.

## Regras de produto confirmadas

Prever os 15 jogos de grupos, ordenar somente blocos empatados em pontos, escolher vencedores das duas semifinais projetadas e campeão. Cada mapa vencido vale 1 ponto no cálculo da previsão dos grupos. Ordem de empate do usuário nunca altera classificação real.

## Comportamento implementado na base consultada

`pickem-core.mjs` define calendário, cálculo e deadlines. Grupos fecham no início do primeiro jogo, `2026-10-18T19:00:00-03:00` (`modules/pickem-core.mjs:1` e `supabase/migrations/20261016170000_cj7_pickem_group_tie_order.sql:197`). O arquivo solto `supabase/migrate-pickem-cj7.sql:40` ainda cita 18:30; a migration datada, aplicada por último, vale 19:00. Playoffs fecham 30 minutos antes da semi de 29/11 19:00 (`modules/pickem-core.mjs:36`).

Acerto de confronto na fase de grupos só conta série concluída cujos mapas somam 2 (`modules/pickem-results.mjs`). Nos playoffs (`semifinal1`, `semifinal2`, `final`), `pickemResultFeedback` avalia séries MD3 concluídas (`2–0` ou `2–1`). Outro placar fica pendente e não marca erro. O ranking público ordena por acertos e depois username `pt-BR`. Pontos por posição de 1º a 6º continuam sem contrato (`docs/pickem-position-scoring-gap.md`). A migration `supabase/migrations/20261021120000_cj7_pickem_account_username.sql` garante que o `username` definido no Perfil (`raw_user_meta_data->>'username'`) prevalece em todos os lugares (Pick'em, rankings etc.), e usuários sem `username` definido aparecem como o trecho do e-mail antes do `@`. Publicar a classificação completa só depois de `2026-11-23T21:00:00-03:00`; mudar os quatro seeds zera `group_standings`. Essa ordem não altera a tabela de `modules/cj7-standings.js`.

## Fontes e referências canônicas

- [modules/pickem-core.mjs](../../modules/pickem-core.mjs)
- [modules/pickem.js](../../modules/pickem.js)
- [services/pickem.js](../../services/pickem.js)
- [CJ7_COMPETICAO.md](../../CJ7_COMPETICAO.md)
- [SPEC_DESENVOLVIMENTO.md](../../SPEC_DESENVOLVIMENTO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar etapa, deadline vigente e contexto CJ7.
2. Revisar calendário e critérios canônicos antes de alterar conteúdo de regras.
3. Para resultados, usar apenas o fluxo administrativo existente e fontes homologadas; não editar palpite para forçar classificação.
4. Conferir previsão, ordem de empates e chaveamento; registrar versão e eventuais divergências.

## Validações

Rodar, em mudança funcional autorizada futura, `node --test tests/pickem-core.test.mjs tests/pickem-client.test.mjs tests/pickem-pdf.test.mjs`. Conferir formulário incompleto, trava, seeds e empate. Pontos do leaderboard de palpites são definidos pelo core/serviço, não pela pontuação de mapas do torneio.

## Isolamento

Fixado em CJ7; previsões não entram no torneio, Stats ou outros jogos do portal. Não expor dados privados de contas.

## Estados ausentes e pendências

Trechos antigos da spec mencionam PIN e formato anterior; usar a seção de atualização da spec e o core atual. Publicação de backend/migrations não foi auditada nesta tarefa.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
