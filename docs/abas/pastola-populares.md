# Pastola — Mais escalados

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy?area=populares`.

## Propósito

Mostrar escolha agregada de atletas sem expor escalações individuais.

## Regras de produto confirmadas

Popularidade não influencia pontos nem valorização. A regra de origem por rodada descrita no HTML é comportamento vigente, não fonte de rating.

## Comportamento implementado na base consultada

O denominador são snapshots válidos da rodada de referência: 5 atletas e 1 capitão. A referência é, entre as rodadas de número menor ou igual à atual já travadas, a de maior `locked_at` (`modules/fantasy-public-model.mjs:6-14` e `supabase/migrations/20261019164020_fantasy_popularity_eligible_catalog.sql:17-18`). Não é necessariamente a rodada de número imediatamente anterior: um lock novo numa rodada antiga pode fazê-la voltar a ser a referência. O HTML da aba descreve “a última rodada cujo mercado efetivamente fechou”, que é o que o código faz.

Percentual com duas casas: `round(100.0 * picked / total, 2)`. Quem tem 0 escolhas e ainda é elegível aparece. Há percentual de capitão separado. A ordenação é escolhas, nickname `pt-BR` e `player_key`; a posição gravada é `i+1`, então empate de escolhas não compartilha lugar (`modules/fantasy-popularity.mjs:31-32`). Popularidade não altera pontos nem preço. Escolhas individuais não aparecem.

## Fontes e referências canônicas

- [fantasy/index.html](../../fantasy/index.html)
- [modules/fantasy.js](../../modules/fantasy.js)
- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição CJ7 e consultar o [procedimento geral da Pastola](pastola.md).
2. Conferir rodada usada e quantidade de escalações válidas no agregado.
3. Revisar o resultado no estado correto da rodada e registrar evidência/fonte e nova revisão.

## Validações

Verificar denominador, atletas duplicados, percentuais e falta de rodada fechada; suíte `tests/fantasy-popularity.test.mjs`.

## Isolamento

Área restrita ao domínio Pastola. Demo, KAST e Rating Léo não alimentam pontos, valorização, homologação ou mercado. Expor somente informações públicas previstas.

## Estados ausentes e pendências

Sem amostra válida, apresentar ausência; não usar frequências das simulações de draft no lugar da Pastola.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
