# Histórico — Partidas & Chaveamento / Confrontos Agendados

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/historico?ed=[edição]&tab=partidas`.

## Propósito

Distinguir agenda de confrontos concluídos.

## Regras de produto confirmadas

O rótulo muda conforme edição em andamento/futura; agenda não representa placar final.

## Comportamento implementado na base consultada

`modules/historico.js` define quatro abas por edição e usa `services/copa-history.js`. Na edição em andamento, a aba desenha “—” e “Agendado” para os jogos do JSON (`modules/historico.js:641-673`), inclusive a Rodada 1 que o hub já mostra encerrada. O JSON dessa edição descreve quatro rodadas e não lê `modules/cj7-match-results.js`. Nomes e escudos desse arquivo não são os de `modules/cj7-hub.js:11-18`. Agenda continua diferente de placar final. Edições encerradas mostram o que estiver gravado no próprio JSON.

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
