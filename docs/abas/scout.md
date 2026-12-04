# Scout CJ7

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/scout`.

## Propósito

Consultar dossiês táticos, histórico e map pool.

## Regras de produto confirmadas

Scout pertence à Copa Junge; as duas cópias HTML devem permanecer sincronizadas em mudanças futuras. Identidades, aliases e potes confirmados não devem ser reconstruídos por inferência.

## Comportamento implementado na base consultada

`scout/index.html` e `scout.html` consomem a base `scout-cj7.json`. Há janelas temporais, indicadores táticos e proveniência de CJ/FACEIT/CS normal já gravados nesse JSON. Não há, neste repositório, função que recalcule win rate, arquétipo ou as janelas de 3 meses, 6 meses e 1 ano. Amostra histórica não comprova participação na CJ7 em andamento. As duas cópias HTML precisam continuar sincronizadas.

## Fontes e referências canônicas

- [scout/index.html](../../scout/index.html)
- [scout.html](../../scout.html)
- [scout-cj7.json](../../scout-cj7.json)
- [DOSSIE_TATICO_JOGADORES.md](../../DOSSIE_TATICO_JOGADORES.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição, período e origem de cada bloco estatístico.
2. Conferir identidades e cobertura da base utilizada pelo Scout.
3. Atualizar somente pelo processo responsável da base, preservando proveniência e cópias HTML sincronizadas se houver mudança autorizada.
4. Revisar mapas e indicadores; registrar onde a evidência é insuficiente.

## Validações

Conferir janelas 3m/6m/1y, aliases, totais e indicação de base estimada; não tratar agregado histórico como estatística por partida.

## Isolamento

Scout/PR não substitui FACEIT Rating da Pastola nem extrai demos em paralelo ao Stats.

## Estados ausentes e pendências

Fórmulas táticas e proveniência devem ser lidas no código/base/dossiê; esta revisão não homologou nova coleta nem integrou Rating Léo ao Scout.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
