# Classificação & Playoffs

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=grupos-playoffs`. Os módulos publicados de classificação são iguais aos deste repositório.

## Propósito

Consultar classificação e chaveamento por edição da Copa.

## Regras de produto confirmadas

Na CJ7, cada mapa vencido vale 1 ponto. Cinco rodadas MD2; quatro classificados; semifinais 2º×3º e 1º×4º em MD3, final em MD3, sem terceiro lugar. Desempates da classificação nesta ordem: **confronto direto → saldo de rounds → Facadas/Zews → sorteio**. Se os empatados não se enfrentaram todos entre si, **pula-se o confronto direto**.

## Comportamento implementado na base consultada

A CJ7 viva usa `modules/cj7-standings.js`, alimentada só por séries válidas de `modules/cj7-match-results.js`. A tabela é recalculada a cada render e não fica gravada. Cada mapa vencido soma 1 ponto. Vitória e derrota da coluna V/E/D são da série: 2–0 aparece como 1 vitória e 2 pontos; 1–1 aparece como 1 empate e 1 ponto para cada lado. O saldo de rounds soma `(rounds próprios − rounds do adversário)` nos dois mapas. A coluna Forma guarda V, E ou D por rodada.

O desempate no código segue exatamente a ordem oficial: 1) pontos de mapa; 2) confronto direto (somente se todos os empatados em pontos já se enfrentaram entre si; caso contrário, o confronto direto é pulado); 3) saldo de rounds (`roundDiff`); 4) Facadas/Zews (`knifeZeus`/`facadasZews`); 5) sorteio (`drawOrder`/`sorteio`). Se todos os critérios permanecerem iguais, a posição vira intervalo (`2º–4º`, `tieStatus: 'pending'`). `officiallyClosedRounds = [1]` só muda o texto de rodada encerrada.

A Rodada 1, com os placares de `modules/cj7-match-results.js:17-62`, sai assim: 1º NATUS VINTCHERE (2, saldo +6), 2º REFLUXO (1, +3), 3º SEMXOCAH (1, +1), 4º GNUS GLADIATORS (1, −1), 5º LUMINOIA (1, −3), 6º PINA (0, −6). Os quatro times de 1 ponto não jogaram entre si, portanto o confronto direto é pulado e o saldo de rounds define as posições. Séries de playoff em MD3 (`semifinal1`, `semifinal2`, `final`, com 2 ou 3 mapas) são validadas em `completedResult`, mas não entram na soma da tabela da fase de grupos.

A ordem 1º–6º do Pick’em é outra lista, gravada à mão, e não é esta classificação. O palpite de vitória soma 2 pontos e o de empate soma 1 (`modules/pickem-core.mjs:65-83`). Edições antigas exibem `pts` já gravados e não passam por `cj7-standings.js`.

## Fontes e referências canônicas

- [CJ7_COMPETICAO.md](../../CJ7_COMPETICAO.md)
- [modules/grupos-playoffs.js](../../modules/grupos-playoffs.js)
- [services/copa-history.js](../../services/copa-history.js)
- [DADOS_PENDENTES.md](../../DADOS_PENDENTES.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição e obter súmula/classificação oficial.
2. Conferir mapas, pontos e confrontos contra a fonte canônica da edição.
3. Resolver os critérios de empate somente com evidência oficial.
4. Atualizar pelo fluxo responsável pela edição, mantendo preview identificado até existir fonte verificada.

## Validações

Checar 2–0 → 2/0 e 1–1 → 1/1, quatro vagas, ausência de quartas na CJ7 e desempates não resolvidos. Suítes relacionadas: `tests/pickem-core.test.mjs` e `tests/test-copa-history.mjs`.

## Isolamento

Classificação real não recebe ordem de palpite, PR ou simulação. CJ5/CJ6 não recebem calendário/roster CJ7.

## Estados ausentes e pendências

Previews e exemplos antigos de grupos/chaves não são resultados. O inventário CJ6 em DADOS_PENDENTES continua sendo referência para ausências; não reconstruir fatos a partir de assets.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
