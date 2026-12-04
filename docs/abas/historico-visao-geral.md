# Histórico — Visão Geral & Pódio

Última revisão: 20/10/2026. Base de código consultada: `5ee568c`. Superfície: `/historico?ed=[edição]&tab=visao-geral`.

## Propósito

Consultar resumo da edição e títulos verificados.

## Regras de produto confirmadas

Campeão/vice só existem com fonte homologada; aparência de pódio não comprova título.

## Comportamento implementado na base consultada

modules/historico.js define quatro abas por edição e usa services/copa-history.js. O conteúdo e disponibilidade dependem do registro histórico; a contagem de registros não comprova fonte completa.

Presença no código não comprova publicação nem estado atual do servidor.

## Fontes e referências canônicas

- [historico.html](../../historico.html)
- [modules/historico.js](../../modules/historico.js)
- [services/copa-history.js](../../services/copa-history.js)
- [services/copa-history-presentation.js](../../services/copa-history-presentation.js)
- [DADOS_PENDENTES.md](../../DADOS_PENDENTES.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Selecionar edição por ed/season e confirmar a origem do registro.
2. Conferir a evidência oficial de cada campo desta aba e preservar as lacunas.
3. Atualizar pelo processo da fonte histórica e revisar as quatro abas para evitar incoerência.
4. Registrar fonte e nova revisão sem modificar a edição vizinha.

## Validações

Conferir URL, edição, estados ausentes e troca de abas; suítes `tests/test-copa-history.mjs` e `tests/test-copa-history-presentation.mjs`.

## Isolamento

Dados de cada edição permanecem separados. Planilha CJ5 e suas fórmulas não certificam extração CJ7; dados históricos não alimentam automaticamente resultados Pastola.

## Estados ausentes e pendências

Fontes insuficientes ficam pendentes/preview identificado. Hall of Fame é outra visualização do mesmo histórico, sem autorizar títulos ausentes.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
