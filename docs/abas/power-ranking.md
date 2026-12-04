# Power Ranking

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/ranking-oficial`.

## Propósito

Consultar força comparativa dos atletas e histórico.

## Regras de produto confirmadas

A fonte usada pelo preço inicial Pastola é simulatorPR aprovada na spec/economia. Não substituir pela coluna PR oficial apenas por seu rótulo. PR não é critério oficial de desempate do torneio.

## Comportamento implementado na base consultada

`ranking-oficial.html` prioriza `simulatorPR` da base Scout. Sem esse campo, a linha 776 usa `statsCJ.rating * 1.02` ou 1,0 e continua chamando o resultado de PR. O parágrafo da página (`:486`) descreve um PR que pondera rating HLTV, ADR, vitórias em playoffs, clutches e aberturas. Esse texto não é a fórmula do preço da Pastola, que usa `simulatorPR` e o coeficiente 52,7. Não é Rating Léo.

## Fontes e referências canônicas

- [ranking-oficial.html](../../ranking-oficial.html)
- [scout-cj7.json](../../scout-cj7.json)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [CJ7_COMPETICAO.md](../../CJ7_COMPETICAO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Identificar campo, origem e período do PR exibido.
2. Conferir valores com a base e distinguir PR oficial/comunidade e fallback.
3. Revisar ordenação, histórico e ausência de base antes de atualizar textos/valores pelo fluxo responsável.
4. Registrar a versão; não alterar automaticamente parâmetros da economia.

## Validações

Conferir origem dos 30 atletas, precisão e ordenação; conferir explicitamente qual coluna é simulatorPR. Texto de apresentação não audita fórmula.

## Isolamento

PR, FACEIT Rating e Rating Léo são métricas diferentes. Alterar PR visual não deve homologar preço ou resultado.

## Estados ausentes e pendências

Fallback calculado de rating não deve ser apresentado como PR auditado. Esta documentação não valida cientificamente o algoritmo nem comprova atualização de produção.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
