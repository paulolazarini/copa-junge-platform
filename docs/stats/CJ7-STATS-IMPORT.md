# Stats CJ7: integração e importação revisada

Rota `/stats?season=COPA_JUNGE_7`, somente CJ7. Sem migração SQL, RPC, autenticação especial, chave FACEIT ou escrita em serviços externos. Este documento é o contrato de dependências da aba para o checklist FACEIT mantido pela outra frente; não substitui aquele checklist.

Estado do código em 21/10/2026, à frente das seções históricas abaixo. O agregado de Rating FACEIT não é mais `Σ(rating do mapa × rounds) / Σ rounds`. `services/cj7-faceit-ratings.mjs:52-67` usa o valor oficial de “Todos os mapas” na MD2 completa, o rating daquele mapa quando o filtro é um mapa, e null quando o recorte junta várias MD2 ou a fonte falta. Com `LEO_ENABLED=true`, a tabela tem 11 colunas e o card tem 8 (`modules/cj7-stats.js:29-30`): entram Rating Léo e KAST. Junge fica 0 nas métricas FACEIT de apresentação e N/D em Rating Léo e KAST (`modules/cj7-stats.js:17`). A fórmula, o `halfExpand` e o exemplo de LEON1D4S estão em [CJ7-RATING-LEO.md](CJ7-RATING-LEO.md). As seções que ainda falam em nove métricas, média ponderada de rating ou zero em todas as métricas de Junge registram a integração anterior.

## Correção de proveniência candidata —20/10/2026

O campo raw.rating da API StatsCJ não é o FACEIT Rating oficial. A auditoria confirmou57/58 valores de mapa divergentes. As instruções históricas abaixo descrevem a integração antiga e não autorizam reaproveitar esse campo como rating oficial. A especificação corretiva e o comparativo estão em [FACEIT-RATING-AUDIT-20261020.md](FACEIT-RATING-AUDIT-20261020.md).

Fonte autorizada agora: captura revisada do scoreboard FACEIT, com matchId, mapa, time, identidade estável, URL, data e hash de referência. data/cj7-faceit-ratings.json mantém29 agregados oficiais de MD2 e58 ratings por mapa. normalizeMatch deixa raw.rating em statscjRating; rating oficial fica null sem prova. import-cj7-stats.mjs reaplica a projeção revisada, e import-cj7-faceit-ratings.mjs aceita novo JSON oficial offline, com substituição idempotente por sala. Não há SQL ou escrita fantasy nesse caminho.

Usar diretamente o valor Todos os mapas da MD2; nunca reconstruí-lo por média dos números arredondados. Se ausente, manter pendente; mapas continuam para detalhes/auditoria. Para várias MD2 sem agregado oficial daquele recorte, não criar um total próprio: apresentar cada MD2 no histórico. O usuário também aprovou a regra geral de preço anterior preservado/zero pontos por não atuação confirmada (Junge restaurado para14,4); rating observado zero de quem jogou e dados faltantes não equivalem a ausência; essa aplicação e seus docs fantasy pertencem à frente Pastola, não a este importador.

## Referência e decisões

Referência inspecionada em Chrome local no Mac via `agent-browser`, sessão própria `cj7-stats-review`. Evidências em `evidence/cj7-stats/`: ranking, Stats da Copa em cards por time e tabela. Após selecionar Copa Junge 7, a referência exibiu conteúdo da CJ5; não usamos seus números como estatísticas CJ7. Usamos organização (duas visões, comparação, retrato e detalhes), sem copiar marca, CSS ou imagens. Retratos locais vêm do módulo oficial já publicado.

Página de dados com Design System canônico: variância 3, movimento 1, densidade 8. `design-taste-frontend` declara tabelas fora do escopo: aplicadas apenas suas regras pertinentes de preservação de marca; sem importar stack/estética externa. Busca `ui-ux-pro-max` de tabela confirmou rolagem local como tratamento mobile; recomendação genérica de landing da busca ampla foi descartada.

**Partidas** conta salas FACEIT/MD2 distintas em que o jogador possui pelo menos um mapa no recorte. **Mapas** conta mapas com participação. Uma MD2 com dois mapas é 1 partida e 2 mapas. A Stats da Copa da referência não esclareceu essa semântica: esta é a proposta explicitada na UI para revisão.

Conforme última orientação, sem participação exibe 0 em todas as métricas. Internamente mantém `hasParticipation=false`, `records=[]` e métricas de desempenho `null`. Não são criadas linhas player-map. Campo ausente em mapa efetivamente jogado fica `null`/N/D, não zero. Com cobertura parcial, nenhuma participação importada não significa ausência comprovada no torneio todo. Junge tem 0 partidas neste dataset; nenhuma estatística de QGZERA é transferida para ele. QGZERA não consta do dataset público.

## Dependências

- `data/cj7-stats-sources.json`: allowlist revisada de salas, edição, rodada e lados/time oficial.
- `data/player-identities.json`: IDs Steam estáveis, FACEIT IDs e aliases confirmados.
- `data/copa-junge-history.json`: vínculos do elenco CJ7 por edição/time/slot; o importador exige a prova desse vínculo no registro de identidade.
- `modules/cj7-player-photos.js`: seleção pública atual dos 30 oficiais, IDs e retratos. A importação confirma todos no registro e no histórico. Nenhum dado de desempenho do Scout/Fantasy é reutilizado.
- `scripts/import-cj7-stats.mjs`: processamento offline de respostas públicas locais. Allowlist, schema e time são conferidos; associação exclusivamente por FACEIT ID confirmado para Steam. Nickname recebido não resolve identidade. Divergência de time é rejeitada por padrão; uma substituição aprovada pode ser declarada por identidade canônica e lado somente no spec daquela sala, mantendo o jogador vinculado ao elenco oficial.
- `services/cj7-stats.mjs`: normalização, substituição idempotente de sala inteira, agregação e filtros puros.
- `data/cj7-stats.json`: único snapshot público da Stats; 30 oficiais, 5 salas, 10 mapas, 98 player-maps e cobertura de participantes derivada do snapshot. Só dados públicos selecionados, hashes SHA256 e datas de coleta. Fonte completa bruta fica fora do repositório e não é necessária ao navegador visitante.
- `stats/index.html`, `modules/cj7-stats.js`, `styles/cj7-stats.css`: UI; fetch de um JSON local, sem scraping ou dependência do endpoint remoto no visitante.
- `modules/portal-header.js`: insere o mesmo link Stats em todos os headers canônicos. `/stats` é rota CJ7, com links fixados nessa edição; selecionar CJ League redireciona ao Ranking da liga pelo fluxo compartilhado existente.
- `vercel.json`: rewrite `/stats` para `/stats/index`.

Não depende de Supabase, preços, picks, saldos, tabela/RPC fantasy nem de homologação de rodada. Nome Pastola preservado. Alterações de resultados/agenda/classificação pertencem à outra frente.

## Procedimento para próximos links

1. Confirmar edição CJ7, sala concluída, rodada e times/lados a partir dos links fornecidos. Revisar placares e mapas. Acrescentar a sala a `data/cj7-stats-sources.json` com os nomes oficiais de time usados no roster. Participante substituto exige aprovação explícita e spec limitado à sala, com SteamID64 canônico e time do lado em que jogou.
2. Consultar o endpoint público indicado `https://www.statscj.com/api/faceit/match/{matchId}/stats`, salvar a resposta JSON fora do repositório (ex.: `/tmp/sala.json`). Respeitar 403/503, login e desafios: registrar bloqueio e parar essa fonte; não usar bypass nem credencial de visitante.
3. Na raiz da worktree, executar:

   ```sh
   node scripts/import-cj7-stats.mjs '1-UUID-DA-SALA=/tmp/sala.json'
   ```

   Aceita várias salas no mesmo comando. Não faz fetch ou chamadas externas. Exige `success=true`, ID autorizado, 5 participantes por lado, placar final válido, identidade única por mapa e time oficial compatível, exceto substitutos declarados no spec da sala. A exceção valida a identidade canônica e time presente na sala; a estatística permanece no perfil do elenco oficial. Exclui completes pela ausência no roster oficial; apenas a contagem excluída é pública. Correções substituem a sala inteira (inclusive removendo mapas obsoletos), não acumulam. Reimportar a mesma resposta mantém hash, data e arquivo byte a byte. Slots de mapa são índices 1-based da resposta; não mesclar mapas de duas versões da sala.

4. Conferir `git diff -- data/cj7-stats.json`, cobertura e hashes. Mudança de elenco/IDs ou associação ambígua requer revisão da fonte canônica, nunca nickname parecido ou reassociação de complete.
5. Rodar `node --test tests/cj7-stats.test.mjs` e suítes de navegação se o header mudar. Abrir `/stats` local, filtrar a nova rodada/time/mapa e conferir os detalhes dos jogadores. Repetir importação e confirmar hash do arquivo inalterado.
6. Commit isolado e revisão antes de publicar. Não chamar RPC de encerramento/homologação.

## Métricas

Agregação sobre os player-maps selecionados: contadores K/D/A somados; K/D = soma K / soma D (denominador zero = N/D); ADR = Σ(ADR do mapa × rounds) / Σ rounds; rating médio = Σ(rating recebido do mapa × rounds) / Σ rounds. Não reconstruímos fórmula de rating e não apresentamos esse agregado como rating oficial de torneio. Arredondamento ocorre só na apresentação. Métrica ausente em qualquer mapa torna o agregado daquela métrica N/D, evitando denominadores parciais escondidos.

HS% aproximado = Σ(HS% arredondado da fonte × kills) / Σ kills. Não há contagem exata de HS na fonte; nenhuma é inventada. Se soma kills = 0, HS% é N/D para quem participou. Exibição sem participação continua 0 por regra de apresentação. Entry%, estatísticas de clutch e assistências de flash não possuem campos nas respostas e não são estimadas. Os campos solicitados FK/FD, inimigos cegados e dano de utilitários aparecem no detalhe como N/D por falta de fonte; detalhes abaixo.

## Cobertura, riscos e revisão

Os quatro mapas foram reconsultados no endpoint público e batem com Anubis 8–13/Nuke 13–7 (SemXocah × Gnus), Ancient 13–10/Anubis 13–10 (Natus × PINA). Não houve consulta ao hub indisponível nem tentativa de contornar FACEIT.

Limitações: amostra pequena e parcial; HS% tem erro de arredondamento herdado da fonte; rating agregado é média ponderada de índices de mapa. A semântica Partidas=MD2 está proposta para revisão. O header de `origin/main` ainda classifica a CJ7 como Não iniciada; não alteramos esse status, que pertence aos dados/resultados em outra frente. Revisar integração com as outras branches antes de merge.

Screenshots locais e registro de QA em `evidence/cj7-stats/`. Não houve publicação, notificações ou alteração em outras worktrees.


## Revisão de métricas e contrato com o registro único de resultados

Revisão de segunda passagem do commit `873e757`, sem editar outra worktree. Os dois JSONs originais consultados têm estes campos por jogador: `playerId`, `nickname`, `avatar`, `kills`, `deaths`, `assists`, `kd`, `adr`, `hsPercent`, `mvps`, `rating`. Foram examinadas todas as 40 observações brutas (incluindo os dois registros de complete excluídos); nenhuma possui headshots absolutos. `hsPercent` é inteiro nas 40. Não consultamos endpoint adivinhado, hub bloqueado ou credencial para tentar reconstruir o dado. `mvps` está disponível e agora é consumido como `mvpRounds`; entry e flash vistos na referência não existem nestas respostas. `kd` da fonte é descartado ao agregar: usamos totais K/D.

Exemplo real, LEON1D4S: 22 kills com HS%=27 no Anubis e 23 kills com HS%=35 no Nuke. O agregado é `(27×22 + 35×23)/45 = 31,088888…%`, exibido **31,1% aprox.** Nenhuma contagem de headshot é inferida. A fonte não documenta aqui sua política de arredondamento. Se arredondasse ao inteiro mais próximo, a incerteza de origem do agregado seria no máximo ±0,5 ponto percentual; se truncasse, seria menor que 1 ponto percentual, unilateral. Esses são limites condicionais, não garantias da fonte. O arredondamento de apresentação a uma casa decimal pode adicionar até 0,05 ponto percentual; não oferece precisão factual adicional. Percentual ausente em mapa jogado, kills ausentes ou soma kills=0 resultam em N/D, mantendo a distinção dos zeros de quem não participou.

A UI mantém `HS% aprox.` na tabela/cards/ordenador; tooltip declara explicitamente estimativa e fórmula. O texto explicativo está vinculado por `aria-describedby` aos cabeçalhos pertinentes. Partidas=salas/MD2 distintas está mantido, Mapas separado. Kills/deaths/assists/contagens são inteiros; rating/KD são exibidos com 2 casas, ADR/HS% com 1; nenhum valor é arredondado antes da agregação ou ordenação.

Contrato para a frente de resultados/agenda/classificação (`01a15189-3207-7642-bbac-c4575d201018`):

- `dataset`: `{schemaVersion:1, edition:'COPA_JUNGE_7', coverage:'partial', roster:[...], matches:[...], updatedAt:ISO8601}`.
- `roster`: `{id:SteamID64, steamId64, faceitIds:[], nickname, aliases:[], team, teamId, photo}`. `teamId` é o ID estável atual do histórico (capitão/slug), e não o nome de exibição. `playerId` em `maps[].players[]` referencia `roster[].id` (Steam), enquanto os `playerId` do endpoint original são FACEIT IDs. Essa diferença exige conversão explícita.
- `match`: `{matchId:FACEIT-room-ID, round:number, teams:[nomeA,nomeB], finishedAt:Unix-segundos, source:URL, faceitUrl:URL, maps:[], responseHash:SHA256, collectedAt:ISO8601}`. A ordem dos lados é preservada; não usar comparação de nickname para juntar dados.
- `map`: `{index:1-based, name:'de_*', score:[roundsA,roundsB], rounds:scoreA+scoreB, excludedCount:number, players:[{playerId:SteamID64,kills,deaths,assists,adr,hsPercent,rating,mvpRounds,firstKills,firstDeaths,enemiesFlashed,utilityDamage}]}`. Unicidade por edição + sala + índice de mapa + Steam. Metricas ausentes são `null`.
- Para o registro único futuro, usar `matchId`+edição como join, mapear `teams[]` para seus IDs estáveis (`teamId` via roster/manifest), preservar orientação A/B. A Stats não escreve classificação, agenda, placares homologados ou status. Não consumir seus somatórios de kills como placar de time: completes foram excluídos.
- O placar de série pode ser derivado dos placares dos mapas completos (R1 SemXocah/Gnus 1–1, Natus/PINA 2–0); o snapshot Stats não publica homologação. O registro único deverá fornecer seu próprio estado revisado/completo. Estatísticas continuarão apontando para as mesmas salas, evitando manter resultado editável em duas fontes. Semântica de `index` deve ser mantida ao converter para ID de mapa canônico.
- Arquivos partilhados alterados nesta branch: somente `modules/portal-header.js` (link Stats + classificação da rota como CJ7) e `vercel.json` (rewrite). Nenhum arquivo de agenda, CJ7 hub, classificação, fantasy, identidade, histórico ou migração foi alterado. Arquivos próprios: `services/cj7-stats.mjs`, `modules/cj7-stats.js`, `scripts/import-cj7-stats.mjs`, `styles/cj7-stats.css`, `stats/index.html`, `data/cj7-stats*.json`, `tests/cj7-stats.test.mjs`, este guia e evidências.

Risco resolvido: estimativa HS% possui rótulo, tooltip e explicação inequívocos; falta/zero de denominador é testada. Riscos residuais: política de arredondamento da fonte não documentada, cobertura parcial, rating agregado não oficial, status de edição herdado da base e merge dos dois pontos compartilhados. Sem migração. A revisão independente por outro revisor local foi concluída posteriormente, sem bug bloqueante; parecer e correção documental em `CJ7-STATS-REVIEW.md`. O gate pendente é atualizar/revalidar a integração quando chegar o sinal técnico de release.


## Ampliação solicitada: FK, FD, MVPs de rounds e KDR

- **MVPs de rounds**: fonte `mvps`, inteiro por jogador/mapa. Auditoria dos dois lados dos quatro mapas: somas dos MVPs de cada lado coincidem com seus rounds vencidos. Total bruto 87 MVPs = 87 rounds, sendo 84 de oficiais e 3 de complete excluído. Confirmação pela estrutura/consistência do placar, sem atribuir MVP de campeonato ou fantasy. Persistido como `mvpRounds`, agregado por soma, sem duplicar em reimportações.
- **FK/FD**: contagens de First Kills/First Deaths não existem em nenhuma das 40 observações brutas. `firstKills`/`firstDeaths` são `null` nos 38 player-maps oficiais. Não usamos firstKillRate do histórico/Scout para estimá-las, nem calculamos a partir de rating, kills ou wins. UI mostra N/D para os 19 participantes e 0 para os 11 sem participação. Importador reconhece apenas campos explícitos `firstKills` e `firstDeaths` se uma resposta legítima futura os fornecer e sua semântica for revisada; não tenta aliases de campo por adivinhação. Valida inteiros entre 0 e rounds do mapa. Ausência em qualquer mapa jogado torna o agregado N/D, sem soma parcial silenciosa.
- **ADR** já estava disponível: ponderação dos ADRs de mapa pelos rounds completos. Não há total de dano na resposta para recuperar precisão além dos ADRs fornecidos.
- **KDR** é o rótulo atual da coluna antes chamada K/D; `kd` técnico permanece somaK/somaD. Se D=0, N/D para quem jogou (incluindo K=0), sem infinito ou divisor artificial. Quem não participou continua com apresentação 0. Tooltip explicita a política.
- Escolha das primárias: participação (Partidas/Mapas), índice de desempenho recebido (Rating médio), combate básico (K/D/A e KDR), dano médio (ADR) e precisão (HS% aprox.). FK/FD indisponíveis não ocupam colunas principais; junto dos demais dados avançados ficam na expansão. Tabela mantém nove métricas primárias e jogador/time; MVPs/FK/FD e demais avançadas ficam na expansão. min-width 1260px dentro de região nomeada com rolagem local, sem alargar documento. Controle visível Times/Tabela preserva busca, filtros e ordenação. Nos Times, seis métricas principais ficam visíveis; deaths, assists e HS% ficam no grupo Totais e precisão de Mais estatísticas; MVPs de rounds, FK, FD, inimigos cegados e dano de utilitários formam o grupo avançado, por teclado/toque, evitando comprimir quatorze métricas num card estreito. Ordenador oferece os novos campos; N/D fica ao fim tanto crescente como decrescente. Tooltips definem as siglas, rounds MVP e ausência dos dados.
- Contagens finais não mudam: 30 oficiais, 19 participantes, 11 sem participação registrada, 2 MD2, 4 mapas e 38 player-maps. 14 métricas no serviço: 9 primárias na tabela e 5 avançadas na expansão, além da identificação do jogador/time. Sem migração e sem alteração em outra worktree.


## Refinamento: inimigos cegados e dano de utilitários no detalhe

`enemiesFlashed` e `utilityDamage` não existem nos quatro mapas originais. São persistidos como `null` e exibidos N/D para quem participou, 0 apenas para quem não participou. Não há chamadas a outra temporada, Scout ou histórico para preenchê-los. `enemiesFlashed` define contagem de ocorrências de inimigos cegados, não pessoas únicas nem assistências de flash; `utilityDamage` define dano total em HP, não utility ADR, dano de arma ou porcentagem. Nenhum é derivado do ADR geral. Importação só aceita esses campos exatos quando forem explicitamente fornecidos por fonte legítima com semântica revisada. Contagens são inteiros não negativos; podem ultrapassar quantidade de rounds. Totais são somados apenas com cobertura completa da métrica no recorte, preservando N/D se algum mapa jogado não informar. Não há médias avançadas inventadas.

A expansão da tabela contém o grupo Estatísticas avançadas · totais no recorte (MVP/FK/FD/inimigos cegados/dano HP), seguido de Histórico por mapa · valores da fonte. Cards Times mantêm seis métricas visíveis, grupo Totais e precisão e grupo avançado dentro de Mais estatísticas; o histórico de mapas tem seu próprio details. Os controles visíveis são Times e Tabela. A alternância preserva filtros/busca/ordenação; apenas estados de expansão são recriados. Repetir Tabela→Times→Tabela→Times foi validado com busca LEON1D4S, mapa Nuke e sort por MVPs. Um Nuke filtrado mostra MVPs=4 e demais avançadas sem fonte=N/D. Nenhuma expansão exige hover, controles nativos e botões respondem a Enter/Tab.

Status de release: push autorizado pelo usuário, aguardando sinal técnico do coordenador após a release Apostuca V2. Antes de publicar: atualizar a base limpa com o main novo e repetir testes dos conflitos compartilhados. Não é pedido de nova aprovação. Nenhum push feito nesta etapa.

## Visualização padrão e histórico de navegação

Os rótulos públicos são **KAST** e **HS%** em tabela, cards, seletor e detalhes. As versões de política permanecem no contrato técnico; o tooltip e a metodologia de HS% continuam declarando a aproximação da fonte.

A ordenação inicial é **Rating Léo decrescente**, com precisão numérica completa, N/D/ausentes ao fim e desempate por nickname, seguido do ID estável. Times continua sendo a visualização inicial; `view=table` abre a tabela com o mesmo padrão. Seleção manual de outra métrica/direção e filtros são preservados ao trocar abas, recarregar ou voltar via histórico da entrada. Limpar filtros restaura Rating Léo decrescente. Durante o carregamento assíncrono de Léo, os controles selecionados pelo usuário são respeitados e foco/expansões permanecem. Se o complemento estiver indisponível, os valores continuam N/D sem substituir por FACEIT.

Times é a primeira opção do controle e o padrão de `/stats?season=COPA_JUNGE_7`. A URL é a única fonte da preferência: não há leitura de preferência em localStorage/cookie. `view=table` abre Tabela explicitamente; `view=teams` abre Times (`view=team` também resolve Times). Valor ausente ou desconhecido usa Times.

Alternar a visualização grava uma entrada no histórico com o parâmetro `view`, preservando temporada, demais parâmetros e hash. Clicar na opção já ativa não cria outra entrada. Recarregar mantém a escolha explícita da URL; abrir novamente a URL sem `view` volta a Times. Voltar/Avançar restaura a visualização da URL via popstate, mantendo os filtros e busca atuais da página. Na atualização de links de perfil, os filtros passaram a ser guardados no history.state desta entrada. Recarga e retorno do perfil restauram os filtros válidos, sem cookie/localStorage; a visualização continua determinada pela URL. A mudança não altera dados, fórmulas, roster ou autenticação.


## Ações da linha, alinhamento e ícones

Nome/avatar ficam à esquerda. O nome é link nativo para a rota existente `/player?id=STEAMID64&edition=cj7&season=COPA_JUNGE_7`, com a identidade estável confirmada. Não usa nickname como ID, nem altera a tela do perfil. O botão separado na última coluna expande/recolhe e controla aria-expanded/aria-controls, com rótulo Mostrar/Recolher detalhes de jogador. Clicar no nome não dispara expansão; abrir em nova aba é comportamento nativo do link. Em Times, o nome usa o mesmo link e Mais estatísticas continua sendo details independente.

Métricas usam colunas de mesma largura, cabeçalhos/células centrados e números tabulares. A coluna de identidade e a de ação têm larguras próprias. Colgroup único alinha header/body; detalhe usa colspan de todas as onze colunas. Min-width 1260px fica restrito à região de rolagem nomeada. Header usa chart-column e expansão chevron-down do mesmo Lucide oficial/pinned, sprite regenerado pelo script. Ícone decorativo oculto de tecnologia assistiva; texto Stats preserva o nome acessível.

Validação da atualização de ações: 44 testes Node aprovados; Chrome local em 320/390/768/1280 sem overflow do documento. Navegação nativa para o perfil e nova aba, retorno com busca/mapa e teclado Tab/Enter conferidos. Axe 4.12: zero violações em Times e Tabela; contraste de selects com chevron/background exige inspeção manual. Rótulo oculto da coluna final tem containing block no th para não escapar da região rolável.


## Candidato de importação R1-3 — 20/10/2026

Sala `1-7629a8de-427a-45fa-a883-d12cfcd9fd65`, rodada 1: LUMINOIA × REFLUXO, Cache 7–13 e Anubis 16–13 na ordem recebida; série 1–1. Proveniência: resposta pública StatsCJ fornecida pela frente de resultados; FACEIT direta foi bloqueada por verificação de segurança e não foi contornada. Não equivale a verificação oficial direta nem a homologação da rodada.

Hashes dos arquivos recebidos conferidos: bruto `f33ff0a0e7a3e9519f56b8e45c99c914c33544708c15a5b006b74edbfe838179`; reconciliação `15c5523fea129eabc91c29806c856e2986bccb01483af6e7dd3caf889916139b`. Os 20 player-maps novos pertencem a 10 oficiais por IDs FACEIT→Steam e ao lado oficial correto. Não houve complete nesta sala. Roster e duas salas anteriores permanecem iguais. Snapshot candidato: 30 oficiais, 29 participantes, 58 player-maps, 3 MD2/6 mapas. Junge continua sem registros e com apresentação zero; nenhuma observação de QGZERA é transferida.

Os 20 registros têm kills/deaths/assists, ADR, rating, HS% inteiro e MVPs. FK/FD/inimigos cegados/dano de utilitários não existem e ficam null/N/D para participantes. MVPs novos somam 49, iguais aos 49 rounds; total oficial do snapshot 133. ADR e rating usam pesos 20/29 rounds, HS% usa kills, KDR usa totais. Importação repetida gerou arquivo byte a byte igual. O timestamp collectedAt desta sala é o da ingestão local pelo importador; createdAt do artefato reconciliado está preservado na auditoria e não implica nova consulta remota.

Detalhes e provas em `evidence/cj7-stats/r1-3/`. Este candidato não altera Scout anual, dossiês históricos, fotos, estilos, resultados/agenda, Pastola, Apostuca ou SQL. Os links de perfil e os detalhes por jogador da própria Stats continuam consumindo seus dados por identidade estável; exposição de um recorte CJ7 adicional nos dossiês anuais requer integração separada, sem somar torneio ao período 1y. Release de dados ainda depende da coordenação; nenhum push/deploy nesta etapa.

## Importação StatsCJ R2-1 — 26/10/2026

Resposta pública StatsCJ para a sala `1-8f78f554-9ccb-4355-8047-de13dfea8364`: Cache 13–10 e Anubis 13–6 na ordem REFLUXO/NATUS VINTCHERE, equivalente ao resultado 2–0 após inverter a ordem canônica do Pick’em. Dez identidades oficiais por mapa foram associadas por FACEIT ID validado. A participação de iAgoLas pelo lado Natus foi aprovada por Paulo como substituição, limitada a esta sala e ao SteamID64 `76561197975307019`; seu elenco oficial GNUS GLADIATORS permanece inalterado.

O snapshot local agora contém 30 oficiais, 4 salas, 8 mapas, 78 player-maps e 29 participantes. Cada mapa tem 10 registros; utilidade, inimigos cegados, aberturas e rating oficial ausentes na fonte permanecem null/N/D. Importação local, sem banco ou escrita externa; preview visual, push e deploy não foram feitos. Os testes de cobertura foram atualizados para manter os exemplos R1 isolados da nova rodada.

## Importação StatsCJ e demos R2-2 — 26/10/2026

Sala `1-63325c77-038d-4523-9bed-fa8913b6ba0a`, LUMINOIA × GNUS GLADIATORS: Anubis 13–10 e Ancient 7–13. A resposta StatsCJ foi conferida com as duas demos e os dez SteamID64 oficiais por mapa; nenhum conflito de placar, KDA ou MVP. O snapshot público contém 5 salas, 10 mapas, 98 player-maps e 29 participantes. Os oito mapas anteriores foram preservados.

As demos acrescentam 430 player-rounds auditados ao Rating Léo, com KAST conhecido em todos os rounds oficiais. O snapshot de Rating Léo guarda entradas auditadas, e o cálculo do valor é feito pelo serviço; o rating oficial FACEIT de R2 permanece indisponível. O contador de inimigos cegados segue disponível apenas nos seis mapas com a extração específica desse contador, sem preencher os demais por suposição. Dados brutos e artefatos de auditoria ficam fora do repositório.
