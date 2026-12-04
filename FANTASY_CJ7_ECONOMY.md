# Fantasy CJ7 — verificação econômica reproduzível

Versão: `cj7-economy-v3`. O preço inicial depende somente do Power Ranking e usa coeficiente 52,7; Rating FACEIT segue na pontuação e na valorização entre rodadas, sem alterar o divisor 55 aprovado para manutenção. O saldo inicial é 90 pastucas. Desde a decisão de 20/10/2026, a apuração usa diretamente o FACEIT Rating oficial agregado de Todos os mapas da MD2, sem média ou ponderação própria; os cenários históricos abaixo permanecem análise econômica, não fonte de apuração. Não participação confirmada gera zero ponto e conserva o preço anterior, distinta de nota zero de quem jogou e de agregado ainda pendente. Executar `node scripts/analyze-fantasy.mjs` para obter o relatório completo de sete rodadas; `node --test tests/fantasy-analysis.test.mjs` verifica determinismo, solvência e limites. A análise local não acessa rede nem escreve no banco.

## Preços e combinações

Com o saldo inicial de 90, a enumeração dos 30 preços PR-only confirma 70.913 combinações de cinco jogadores, 12.102 sem Pote 5, mínimo 62,0 e máximo 157,7. Assim, 82,9% das escalações possíveis incluem ao menos um Pote 5 e até duas podem usar Pote 1. Rhandreco mais os quatro Pote 5 mais baratos totalizam exatamente 90: SnalpinhA (12,2), Leo1800 (12,3), MedzR (12,4), KgAdOo (12,5) e rhandreco (40,6).

As faixas inclusivas 89–90 e 85–90 produzem **4.597** e **19.893** combinações. Foram recalculados os preços iniciais pela nova fórmula; pontuação e valorização por rodada seguem baseadas no Rating FACEIT homologado.

## Sensibilidade de sete rodadas

A origem dos três cenários é `scripts/all-seasons-consolidated.json`, campo `seasonDetails`: ratings e partidas **agregados por temporada**, já presentes no projeto. O snapshot complementar `data/fantasy-match-ratings-v1.json` captura dados do StatsCJ, com fingerprint SHA-256 do ID de origem, índice/mapa e data quando disponíveis. Ele contém 1.691 ratings identificados por mapa/data para 28 atletas da `SEASON_2`; outros 280 ratings de duas temporadas históricas não têm mapa/data verificáveis porque `/api/faceit/match-results` retorna 404 para essas temporadas. IDs brutos de partida não são armazenados.

Os cenários abaixo são uma análise econômica, não resultados nem previsões da CJ7. A API não fornece uma chave de série pai que permita provar agrupamento entre mapas; nenhum agrupamento de série é inferido. A simulação empírica por mapa só roda quando os 30 atletas têm amostras com mapa/data e o código valida o campo de identidade de série do provedor. Flag e hashes de um snapshot, sozinhos, não são atestação da origem. Esse contrato ainda não está configurado; o snapshot também declara `parentSeriesIdAvailable: false`. Na última consulta, `hub-stats` de `COPA_JUNGE_7` respondeu HTTP 503 e `match-results` respondeu 404. A amostra `SEASON_2` vai de 15/06/2026 a 18/09/2026 e não substitui dados da edição atual.

Semente fixa `20261012`; 120 carteiras analíticas com 90 pastucas, divididas igualmente entre seleção aleatória, prioridade de rating e prioridade de custo-benefício. Cada carteira vende e recompõe cinco jogadores entre as sete rodadas; compara até 160 candidatos aleatórios válidos. Capitão dobra somente os pontos. As sete rodadas mantêm os 30 atletas disponíveis: não se inventam times eliminados, vencedores ou confrontos.

O bootstrap agregado seleciona uma temporada histórica por atleta ponderada pelo número de partidas. Os cenários baixo/alto repetem respectivamente o menor/maior agregado histórico de cada atleta; são limites analíticos observados, não novas amostras de partidas.

| Cenário | Patrimônio mínimo/mediano/máximo após 7 rodadas | Preços finais mínimo/máximo | Maior concentração de atleta na rodada 7 | Maior concentração de capitão na rodada 7 |
|---|---|---|---|---|
| Bootstrap ponderado de temporadas | 85,4 / 90,8 / 95,3 | 11,9 / 40,1 | 46,67% | 25,83% |
| Menor agregado observado | 77,0 / 80,9 / 84,3 | 9,1 / 38,9 | 40,00% | 17,50% |
| Maior agregado observado | 102,1 / 115,8 / 126,0 | 12,6 / 50,0 | 45,00% | 18,33% |

Nenhuma carteira simulada ficou negativa ou apresentou escalação inválida; todos os preços respeitaram piso 6 e teto 50 em cada rodada. Os cenários mostram sensibilidade aos extremos históricos e à política de escolha, sem justificar uma alteração automática da fórmula aprovada.

## Proveniência e operação

A análise de sete rodadas usa as estatísticas históricas agregadas disponíveis para os 30 atletas e cumpre o gate econômico da spec; seus cenários são sensibilidade, não previsão nem resultados oficiais. A rota local `/scout?season=COPA_JUNGE_7` também mostra rating e quantidade agregados por mapa, sem dados por partida. O PDF final contém colunas `PR OFICIAL` e `PR COMUNIDADE`; a fixture aprovada usa `simulatorPR`, que coincide com a coluna comunitária em 30/30. A coluna oficial difere em 20/30 e não substitui a fonte aprovada pela spec.

O bootstrap opcional de amostras por mapa/série permanece desativado: os dados públicos não cobrem mapa/data para todas as observações nem oferecem uma chave de série pai verificável. Isso limita análises empíricas futuras, mas não bloqueia o MVP. O importador vigente em 21/10/2026 aceita o rating oficial da série (`faceit-series-v1`), não a média dos mapas; o detalhe está em [FANTASY_CJ7_SERVER.md](FANTASY_CJ7_SERVER.md). O ensaio local de outubro ainda descrevia mapa ou série. Não foram inventados resultados nem alterados preços/fórmula. A homologação de dados reais e a abertura da rodada continuam sendo ações administrativas; não foram realizadas nesta execução.
