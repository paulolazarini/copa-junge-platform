# Ranking

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=ranking`.

## Propósito

Comparar os jogadores da temporada ativa por pontos e métricas.

## Regras de produto confirmadas

A CJ League usa o contexto de liga. Selecionar a liga abre Ranking da temporada de liga; dados e visualizações CJ7 não podem permanecer ativos nesse contexto.

## Comportamento implementado na base consultada

`dashboard.js` ordena a tabela pelo campo escolhido e, em empate, pela `position` da fonte (`dashboard.js:47-52`). O filtro “10+” é `matchesPlayed >= 10`. Null aparece como “—” e não vira zero (`dashboard.js:11-12`). O pódio usa `rankingPoints` e a mesma posição. Busca ignora caixa e acentos via `pt-BR`. Esta aba não calcula Rating Léo nem pontos da Copa.

## Fontes e referências canônicas

- [dashboard.js](../../dashboard.js)
- [services/api.js](../../services/api.js)
- [SPEC_DESENVOLVIMENTO.md](../../SPEC_DESENVOLVIMENTO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Selecionar competição e temporada e confirmar a chave usada na consulta.
2. Consultar a origem e a atualização do retorno de hub-stats; usar Sincronizar para renovar a leitura quando necessário.
3. Conferir pontos, identidades, filtros e pódio contra a mesma resposta.
4. Registrar lacunas e revisar esta página se o contrato ou a regra mudar.

## Validações

Conferir ordenação, empate de apresentação pela posição da fonte, filtros 10+ e troca de temporada; distinguir cache de dados novos e `mock_fallback` de resultado real. Não assumir que uma coluna “Rating” é Rating Léo ou HLTV.

## Isolamento

Ordenar uma tabela não altera classificação homologada, PR, escalações ou pontos da Pastola.

## Estados ausentes e pendências

A especificação antiga usa o termo HLTV; ele não define o Rating Léo. A integração CJ7 por demos segue [Stats](stats.md), ainda sem comprovação de publicação nesta revisão.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
