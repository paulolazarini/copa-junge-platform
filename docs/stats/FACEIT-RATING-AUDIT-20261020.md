# Auditoria e candidato de correção — FACEIT Rating CJ7

Estado: **candidato local não publicado**, base `dbd6d27d359b92a0b998c3a988ada5350b27fd9a`. Não houve SQL mutante, recálculo de banco, homologação, alteração de preço, reset de time ou notificação. As consultas SELECT foram feitas antes da instrução posterior de parar SQL; nenhuma consulta SQL foi executada depois dela.

## Decisões novas que governam o candidato

Após a auditoria inicial, o usuário substituiu a média por mapa: **usar diretamente o FACEIT Rating de Todos os mapas no fim da MD2**. Os valores por mapa ficam para detalhe/auditoria; agregado oficial ausente fica pendente, sem fallback por média simples, ponderação própria, StatsCJ ou Rating Léo. No recorte de várias MD2 não inventamos um rating total: os valores oficiais de cada partida ficam no histórico.

Também foi aprovada a regra geral: quem comprovadamente não atuar tem zero pontos e preço anterior preservado, sem valorização ou desvalorização. Isso não inclui rating observado igual a zero de quem jogou, nem dados incompletos/agregado pendente. Para Junge, zero pontos por ausência e preço congelado/restaurado para14,4. A execução é da tarefa Pastola após revisão do novo dry-run e recuperação pelo parent. Este candidato Stats não altera a base fantasy. As comparações com a regra por mapa abaixo documentam o estado anterior e não são a regra ativa proposta.

## Causa raiz

O importador anterior de Stats recebia `/api/faceit/match/{matchId}/stats` do **StatsCJ**. Em `services/cj7-stats.mjs` da base publicada, linha29, `rating:number(raw.rating)` copiava esse campo sem comprovar equivalência ao FACEIT Rating oficial. `modules/cj7-stats.js` o rotulava Rating FACEIT. Foi um erro de proveniência/rotulagem; a validação anterior confrontava o intermediário StatsCJ, não o scoreboard oficial. Não foi determinada a fórmula que o StatsCJ usa para esse campo e não o tratamos como rating oficial autenticado.

Os58 valores publicados nas Stats são iguais ao StatsCJ atual e aos58 registros por mapa da R1 homologada em `public.fantasy_player_results`. A R1 também tem o zero administrativo de série de Junge. O erro é anterior à introdução do Rating Léo; não há evidência de vazamento dessa fórmula para o fantasy. O bundle publicado mantém545 arquivos protegidos byte idênticos ao baseline anterior.

## Origem e evidência oficial

A frente de navegador leu, sem login,9 estados do scoreboard: Todos os mapas e2mapas em cada uma das3MD2. São90 ratings exibidos (incluindo o complete na evidência técnica). A projeção permitida tem58 player-maps e29 séries oficiais, cadastro30. Library `libfile_d023436aecf481919444be664dd81159` (ratings_reference.json), observação2026-10-20T13:32:00Z; relatório `libfile_9d82bd2ea4f88191ab118ab92db5c70a`. Leitura integral pelo serviço Library concluída e conteúdo JSON reconstruído localmente, legível. A materialização direta não pôde prosseguir porque o pacote/helper Library não estava disponível na chamada atual; não houve download por rota alternativa. O digest usado no candidato é do JSON canônico lido, não um hash alegado dos bytes originais da Library.

O DOM não expôs player UUID. O cruzamento usou nickname/alias exato já confirmado + UUID FACEIT do registro existente/StatsCJ + SteamID64 do roster e prova de demo + time UUID oficial e sala/mapa. Não houve fuzzy matching ou uso de UUID de avatar. Todos58 joins oficiais e os116 K/D conferem; as assistências são tratadas separadamente. rogeriN-xddd permanece no Steam76561198119199965 de L1TTLE-xddd. QGZERA nunca é atribuído a Junge.

## Resultado e regra de agregação

- 57/58 ratings de mapa diferem; somente Pauletovski no Cache mantém1,44. Maior diferença absoluta por mapa:0,36.
- Os29 ratings oficiais de série diferem das notas atuais da Pastola; isso não autoriza trocar a regra de pontuação.
- Stats anterior ponderava os valores StatsCJ por rounds.19/29 agregados diferiam da média simples usada na Pastola.
- **Regra anterior, vigente no pacote publicado auditado:** `FANTASY_CJ7_SPEC.md`, linhas63–73, média aritmética dos ratings válidos; se há mapas, todos entram; se só há rating consolidado da série, entra uma vez; não misturar ambos. `modules/fantasy-engine.mjs:69` e `modules/fantasy-round-preview.mjs` implementam essa regra. Sob a regra anterior, corrigir apenas os valores por mapa mudaria28 médias e25 preços. Esse cenário foi substituído pela decisão explícita de usar o agregado oficial da MD2. O executor Pastola informou33 pontuações afetadas e nenhum budget negativo; não reexecutamos esse dry-run privado.
- O valor oficial Todos os mapas é observação separada, não reconstrução. Roxu__1,04/1,47 tem série1,29, média simples1,255. Leo1800,72/1,32 tem série1,07; ponderação dos valores exibidos dá1,075102… e arredondaria1,08. Pesos/precisão interna da FACEIT não foram autenticados.

## Impacto potencial R1 — somente simulação

As30 linhas de preço vigentes reconciliam com `nextPrice(initial_price, round_rating)` do código. O primeiro cenário comparava a média simples de mapas, sem tocar o banco. A decisão posterior autorizou explicitamente a mudança para o agregado oficial de série. O cenário novo está em new-policy-scenario30.json/.csv e inclui o congelamento do preço de Junge. Delta de pontuação individual é nova média menos média homologada; numa escalação, somar os deltas dos cinco e somar novamente o delta do capitão. A análise de budgets/escalações privadas pertence ao executor separado.

| Jogador | R1 atual | Média mapas oficiais | Série oficial | Δ média | Preço atual | Preço no cenário anterior por mapas |
|---|---:|---:|---:|---:|---:|---:|
| _hoTz | 0.705 | 0.915 | 0.92 | 0.21 | 11.6 | 12.7 |
| bobz1k4hs | 1.23 | 1.275 | 1.28 | 0.045 | 27.5 | 27.7 |
| caiosergioo | 1.33 | 1.31 | 1.31 | -0.02 | 14.9 | 14.9 |
| Cissuu | 0.88 | 0.93 | 0.94 | 0.05 | 13.2 | 13.5 |
| daftzera | 1.16 | 1.29 | 1.31 | 0.13 | 17.6 | 18.3 |
| dhigo92 | 1.02 | 1.09 | 1.12 | 0.07 | 15.6 | 15.9 |
| iAgoLas | 1.305 | 1.39 | 1.4 | 0.085 | 18.7 | 19.1 |
| imb4 | 1.205 | 1.15 | 1.15 | -0.055 | 17.3 | 17 |
| JubalecsTTV | 1.135 | 1.145 | 1.14 | 0.01 | 18 | 18.1 |
| jungee- | 0 | N/D | N/D | N/D | 13 | N/D |
| KgAdOo | 0.835 | 1.085 | 1.09 | 0.25 | 12.2 | 13.4 |
| L1TTLE-xddd | 0.935 | 0.985 | 0.98 | 0.05 | 13.7 | 14 |
| LBasqueira | 0.68 | 0.83 | 0.83 | 0.15 | 16.2 | 16.2 |
| Leo1800 | 0.88 | 1.02 | 1.07 | 0.14 | 12.3 | 13 |
| LEON1D4S | 1.73 | 1.495 | 1.49 | -0.235 | 30.7 | 29.9 |
| MedzR | 1.14 | 1.035 | 1.04 | -0.105 | 13.7 | 13.1 |
| Mromanino | 0.895 | 0.895 | 0.89 | 0 | 16.7 | 16.7 |
| mwtheus | 0.745 | 1.02 | 0.99 | 0.275 | 11.8 | 13.2 |
| nollan9 | 0.945 | 1.04 | 1.04 | 0.095 | 28.4 | 28.4 |
| Pauletovski | 1.395 | 1.245 | 1.21 | -0.15 | 30.1 | 29.4 |
| pedr0bear | 1.02 | 1.145 | 1.09 | 0.125 | 13.7 | 14.3 |
| polippera | 0.885 | 1.025 | 1.02 | 0.14 | 16.7 | 17.4 |
| R1tzx | 1.165 | 1.08 | 1.08 | -0.085 | 17.7 | 17.2 |
| rhandreco | 1.45 | 1.36 | 1.36 | -0.09 | 40.2 | 39.8 |
| Roxu__ | 1.26 | 1.255 | 1.29 | -0.005 | 22.3 | 22.2 |
| SnalpinhA | 1.025 | 1.195 | 1.19 | 0.17 | 13 | 13.7 |
| Snoop-D0gg | 0.975 | 0.875 | 0.88 | -0.1 | 20.7 | 20.4 |
| tohru_sc | 1.225 | 1.13 | 1.14 | -0.095 | 17.4 | 17 |
| umone1 | 0.995 | 0.9 | 0.88 | -0.095 | 17.5 | 17 |
| zorKk | 1.1 | 1.055 | 1.06 | -0.045 | 13.6 | 13.4 |

Junge: sem observação factual nas Stats e sem Rating Léo/KAST. O zero administrativo R1 é regra fantasy distinta. A decisão posterior aprovou restaurar/congelar o preço em14,4 com zero pontos; a aplicação continua reservada ao executor Pastola.

## Assistências — achado separado

14 dos58 registros diferem do scoreboard em assists, somando15: StatsCJ/demos351 versus scoreboard336. Kills948 e deaths943 coincidem. Não inferimos que a diferença seja flash, limpeza de round ou bug; a semântica precisa de auditoria própria. Os campos K/A/D e o snapshot Rating Léo não são alterados pelo candidato de rating. As antigas174 comparações declaradas FACEIT eram contra o snapshot StatsCJ: essa linhagem deve ser corrigida no entendimento da evidência, sem reescrever a auditoria histórica.

## Linhagem e datas

- Prévia Pastola: commits5ebbf64 e86303ef; `data/fantasy-round-preview-cj7-r1.json`, mode manual-reviewed, source URLs StatsCJ. Essa prévia pública é um checkpoint de duas MD2, não a importação integral final de três.
- Stats iniciais:873e757,19/10/2026. R1-3:222313d,20/10/2026 UTC. Capturas/hashes em `evidence/cj7-stats/r1-3/`.
- R1 homologada: versão1/lock1,59 registros (58mapa+Junge série0),30 preços. Documento `docs/fantasy/R1-HOMOLOGATION.md` registra payload SHA13519b1d5fc622c54e56726bbf3a649d3a581b37b8931da7d5c880f984c86514. Esse documento comprova o relato da execução; não armazenamos novo dump privado.
- R2 segue ABERTA,versão0/lock0,deadline25/10/2026 21:30UTC. Nenhuma ação foi feita na rodada.
- Para R1-1 e R1-2, resposta StatsCJ atual tem os mesmos bytes/hash importados. Para R1-3 o hash de transporte mudou, mas o JSON parseado do arquivo original `/tmp` é profundamente igual ao atual: nenhuma alteração de rating ou dado foi encontrada nessa diferença de formatação.
- A coluna Rating do Mercado usa `fantasy_players.rating` histórico (`modules/fantasy.js`), enquanto a pontuação homologada de Jogadores usa `fantasy_player_prices.rating`. Não confundir esse campo histórico com a nota R1.

## Candidato Stats preparado

`data/cj7-faceit-ratings.json` guarda58 mapas+29 séries e a proveniência oficial. `services/cj7-faceit-ratings.mjs` valida edição, URLs, datas,hash,participação e duplicatas; aplica os valores preservando o legado em `statscjRating`. Em `data/cj7-stats.json` só ratings e metadados específicos foram alterados; demais métricas/identidades permanecem iguais. A MD2 completa usa o valor oficial da série; filtro de mapa usa rating oficial do mapa; nenhuma agregação própria entre séries é criada; para esse recorte, consultar os valores oficiais de cada MD2 no histórico.

`normalizeMatch` agora mantém raw.rating StatsCJ como `statscjRating` e deixa rating oficial null até existir evidência. `scripts/import-cj7-stats.mjs` reaplica a projeção oficial após ingestão; `scripts/import-cj7-faceit-ratings.mjs` atualiza a captura revisada offline por sala. Reimportar não duplica player-map ou série e não volta a transformar StatsCJ em FACEIT. Nenhum desses caminhos toca fantasy, Supabase ou banco.

89 testes passaram, incluindo a distinção entre não participação factual, rating observado zero e agregado oficial pendente. Revisão independente: sem achados bloqueantes;7 testes direcionados executados pelo reviewer. O importador oficial foi repetido com hashes idênticos. O Rating Léo foi reproduzido com a referência física original explicitamente fornecida: SHA5bb600c4bfb2bd59390a29c6c19f5aea5d449939cde4a83cf0f97cabdc2cba7b preservado. A opção --reference exige o arquivo de hash auditado e igualdade de identidades/participação/KDA; não é um fallback por outro rating.

Não abrimos navegador nesta etapa, conforme a coordenação para não duplicar a captura paralela. QA visual e publicação do candidato dependem da revisão coordenada; não há nova publicação. Os relatórios de baseline continuam descrevendo o pacote dbd6d27 observado antes desta correção.

## Arquivos de comparação

- `evidence/cj7-stats/faceit-rating-correction/player-map-comparison58.csv` e.json: mapa,Steam,FACEITID registrado,StatsCJ importado/atual,Pastola homologado,FACEIT oficial,delta,Rating Léo separado e fonte.
- `evidence/cj7-stats/faceit-rating-correction/player-comparison30.csv` e.json:30 cadastro,29participantes,notas antes/depois,ambas granularidades e preços simulados. Campos ausentes são null/células vazias, não estimativas.
- `scoreboard-kda-differences.json`:14 diferenças de assistência.
- Handoff operacional local PASTOLA-HANDOFF.json, fora do Git, destinado ao executor separado; nenhum comando SQL ou reset é fornecido.

## Referência primária de definição

A [FAQ oficial FACEIT Rating](https://support.faceit.com/hc/en-us/articles/26530513602716-FACEIT-Rating-FAQ) descreve impacto contextual na chance de vencer e informa que os pesos exatos não são publicados. [Round Swing](https://support.faceit.com/hc/en-us/articles/27123235446428-FACEIT-Season-8-Understanding-Round-Swing) detalha essa base. Logo, não se deve reconstruir o FACEIT Rating a partir de KDA/ADR ou equipará-lo ao Rating Léo. Não autenticamos algoritmo do StatsCJ.


## Novo dry-run de referência — agregado oficial + ausência congelada

São29 notas oficiais de MD2 e o zero administrativo de Junge;29 notas mudam frente à R1 vigente.25 preços mudam, incluindo a restauração de Junge13,0→14,4; saldo da soma de preços 5.5. Esse é um cenário determinístico dos30 atletas, sem alterar tabelas. Pontuações de usuários, budgets, ledger e recuperação devem ser recalculados e revisados pelo executor Pastola. Os33 scores/nenhum budget negativo citados anteriormente pertenciam ao cenário anterior por mapas e não certificam este cenário novo.

Arquivo operacional local atualizado: PASTOLA-HANDOFF.json. Snapshots/campos e source URLs oficiais estão nos CSV/JSON; política anterior preservada apenas para comparação. Nenhuma publicação, reset ou SQL mutante foi executado.
