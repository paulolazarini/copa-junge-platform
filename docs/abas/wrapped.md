# Wrapped

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/wrapped`.

## Propósito

Apresentar retrospectiva estatística.

## Regras de produto confirmadas

A retrospectiva deve respeitar a temporada e origem das métricas, sem converter mock em conquista oficial.

## Comportamento implementado na base consultada

`wrapped.html` existe como rota dedicada; seus seletores e a leitura de dados são a fonte do comportamento atual. Não há import de `services/cj7-rating-leo.mjs` nesta rota. Mock continua identificado como mock.

## Fontes e referências canônicas

- [wrapped.html](../../wrapped.html)
- [services/api.js](../../services/api.js)
- [SPEC_DESENVOLVIMENTO.md](../../SPEC_DESENVOLVIMENTO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Conferir temporada e jogador da retrospectiva.
2. Verificar origem e cobertura de cada agregado/recorde.
3. Atualizar pelo fluxo existente e revisar resultados ausentes antes de compartilhar.

## Validações

Conferir origem real versus fallback e coerência com o mesmo período no perfil/Ranking.

## Isolamento

Retrospectiva não altera resultados, ranking homologado ou Pastola.

## Estados ausentes e pendências

Spec de retrospectiva não prova que todos os campos/fluxos estejam implantados; produção não foi inspecionada nesta tarefa.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
