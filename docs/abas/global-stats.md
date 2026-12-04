# Stats Globais

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=global-stats`.

## Propósito

Mostrar distribuição de mapas e atividade por dia/hora.

## Regras de produto confirmadas

Os agregados seguem competição e temporada ativas. Esta aba não é Tendências da comunidade nem uma nova rota de demos.

## Comportamento implementado na base consultada

`renderMaps` usa `mapDistribution` e `totalMatches`; sem total, soma a distribuição. O heatmap é 7×24, de segunda a domingo. O código apresenta indisponibilidade quando a fonte falta, embora algumas células recebam zero no fallback de renderização. Esta aba não calcula KAST, ADR, K/D nem Rating Léo.

## Fontes e referências canônicas

- [dashboard.js](../../dashboard.js)
- [services/api.js](../../services/api.js)
- [API_ENDPOINTS.md](../../API_ENDPOINTS.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar a chave de temporada.
2. Atualizar map-stats e schedule-stats pelo fluxo de leitura existente.
3. Conferir total, distribuição, percentuais e base de horário declarada pela fonte.
4. Registrar origem e lacunas; não preencher manualmente com dados de outra edição.

## Validações

Percentuais devem usar o mesmo total da distribuição; conferir grade, máximos/mínimos e mensagens sem dados. Confirmar timezone da fonte antes de interpretar horário local.

## Isolamento

Não alterar Stats de jogadores, ratings, calendário oficial ou Pastola ao renovar agregados.

## Estados ausentes e pendências

Timezone e completude do retorno precisam de evidência da origem; zero renderizado em ausência não prova ausência de partidas. Overlay Demo: ver [Stats](stats.md).

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
