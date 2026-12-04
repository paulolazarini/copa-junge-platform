# Pastola — Regras

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy?area=regras`.

## Propósito

Explicar as regras da edição sem criar uma segunda especificação.

## Regras de produto confirmadas

Texto deve concordar com a spec e economia v3, e explicitar FACEIT exclusivo na pontuação/valorização.

## Comportamento implementado na base consultada

A seção em `fantasy/index.html:167-184` está publicada em `/fantasy`. Ela descreve 90 pastucas, cinco jogadores, capitão que repete a nota, rating de série FACEIT sem média de mapas, piso 6, teto 50, fórmulas de preço inicial e de manutenção, ausência com zero ponto e preço congelado, abertura administrativa da rodada seguinte, entrada tardia com 90 e zero ponto, ranking por pontos e patrimônio com posição compartilhada, e correção que preserva a versão anterior.

Três frases dessa seção divergem do servidor vigente: a faixa 0–3 não é imposta; o ranking aberto usa patrimônio congelado; escalações alheias não abrem só porque o mercado fechou. O detalhe e a decisão estão em [auditoria-regras-2026-10-21.md](../auditoria-regras-2026-10-21.md). O comportamento que o código executa está nos guias de [Meu Time](pastola-time.md), [Mercado](pastola-mercado.md), [Rodadas](pastola-rodadas.md), [Ranking](pastola-ranking.md) e [Mais escalados](pastola-populares.md).

## Fontes e referências canônicas

- [fantasy/index.html](../../fantasy/index.html)
- [modules/fantasy.js](../../modules/fantasy.js)
- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição CJ7 e consultar o [procedimento geral da Pastola](pastola.md).
2. Comparar texto da UI com FANTASY_CJ7_SPEC e FANTASY_CJ7_ECONOMY após uma mudança aprovada.
3. Revisar o resultado no estado correto da rodada e registrar evidência/fonte e nova revisão.

## Validações

Conferir moeda inicial, capitão, prazo, cancelamento, valorização e ausência de bônus de popularidade/Rating Léo.

## Isolamento

Área restrita ao domínio Pastola. Demo, KAST e Rating Léo não alimentam pontos, valorização, homologação ou mercado. Expor somente informações públicas previstas.

## Estados ausentes e pendências

Divergência entre UI, spec e servidor exige registro e decisão; não corrigir regra financeira apenas pela frase da UI.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
