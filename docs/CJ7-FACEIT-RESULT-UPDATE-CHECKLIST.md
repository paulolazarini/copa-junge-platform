# Checklist de atualização de resultados FACEIT — CJ7

Use este procedimento para cada novo link de sala FACEIT da fase de grupos. O objetivo é registrar somente resultados públicos revisados, preservar palpites e apresentar qualquer apuração sem sugerir encerramento antes da confirmação oficial.

## Antes de editar

- [ ] Leia `AGENTS.md`, `CJ7_COMPETICAO.md`, `DESIGN_SYSTEM.md` e os testes relacionados.
- [ ] Leia `docs/stats/CJ7-STATS-IMPORT.md`, integrado ao `main` em `623cb44f547fec021c3b29a7c78d6a4ef6295dd2`. Ele documenta importador local sem migração, 2 salas MD2/4 mapas/19 participantes e os 30 jogadores oficiais. Não edite nem duplique esse pipeline ao atualizar agenda/classificação.
- [ ] Confirme o branch e a origem dos dados. Consulte a sala FACEIT e uma fonte de placar confiável; compare identidade da partida, equipes, mapas e placares. Se uma fonte falhar, não adivinhe nem complete dados ausentes.
- [ ] Confirme que a partida corresponde a um ID e horário já publicado em `CJ7_GROUP_MATCHES` / `CJ7Hub.groupMatches`. Não altere datas, adversários, IDs, prazos ou palpites.
- [ ] Confirme os nomes oficiais dos times como aparecem na UI (`CJ7Hub.teams` / `CJ7_COMPETICAO.md`), não só os nomes dos capitães; confira os lados na agenda, placares e páginas das equipes.
- [ ] Confira `CJ7MatchResults.officiallyClosedRounds` e uma confirmação explícita da organização. Resultados completos por si só não encerram a rodada.
- [ ] Inspecione `git status` e preserve alterações alheias.

## Registrar a série

- [ ] Adicione um registro completo em `modules/cj7-match-results.js`: edição `COPA_JUNGE_7`, ID oficial, número da rodada, equipes na orientação da agenda, ID e URLs da sala, URLs de fonte e os dois mapas com nome, identificador e placar de cada equipe.
- [ ] Reconcilie `data/cj7-stats.json` com a chave exata `edition + matchId` (ID da sala FACEIT). Mapeie `matches[].teams[]` para IDs estáveis por `roster[].teamId` e nome oficial, preserve a ordem A/B e o índice 1-based dos mapas ao comparar placares. Nunca junte por nickname. Stats fornece métricas públicas; o registro de resultados fornece estado revisado/completo e continua como fonte da agenda/classificação.
- [ ] Verifique que cada mapa tem placares inteiros não negativos e um vencedor; uma MD2 válida contém exatamente dois mapas distintos. Não inclua placar parcial como resultado concluído.
- [ ] Rode `node --test tests/cj7-match-results.test.mjs tests/cj7-community-odds.test.mjs tests/cj7-stats.test.mjs tests/pickem-core.test.mjs tests/pickem-client.test.mjs`.
- [ ] Atualize `CJ7_COMPETICAO.md` com um registro factual e links de fonte. Preserve a agenda publicada e deixe confrontos ainda sem fonte confiável como pendentes.
- [ ] Atualize `officiallyClosedRounds` somente após aviso explícito da organização para aquela rodada; registre a evidência no histórico/documentação.

## Dependências e verificações

| Área | Fonte / consumidor | Verificação |
|---|---|---|
| Agenda oficial e equipes | `modules/cj7-hub.js` (`ROUNDS`, `groupMatches`) | IDs, equipes, datas e orientação continuam iguais a `modules/pickem-core.mjs` (`CJ7_GROUP_MATCHES`). |
| Resultados públicos | `modules/cj7-match-results.js` | Cada edição + ID de sala aponta para uma partida existente; mapas, sala e orientação A/B reconciliam com `data/cj7-stats.json`; séries incompletas são ignoradas. |
| Agenda, equipes e raio-X | `modules/cj7-hub.js`, `modules/cj7-team-page.js` | Resultado aparece da perspectiva correta de cada equipe; os links externos abrem a sala registrada. |
| Pontuação e classificação | `modules/cj7-standings.js`, `modules/grupos-playoffs.js` | Um ponto por mapa; MD2 1–1 soma um ponto e um empate para cada time. Desempates/posições ficam provisórios quando a evidência necessária não existe. |
| Pick’ems | `modules/pickem-core.mjs`, `services/pickem.js` e armazenamento associado | Apenas conferir sincronismo de agenda e deadline. Não editar, reabrir, recategorizar nem liquidar palpites nesta atualização de resultados. |
| Estatísticas individuais | `docs/stats/CJ7-STATS-IMPORT.md`, `data/cj7-stats-sources.json` e `data/cj7-stats.json` | Join por edição + ID da sala; equipes via IDs estáveis do roster e índice de mapa 1-based. Não copiar Rating nem inventar partidas/participações. O pipeline local idempotente não usa migration/Supabase; não editar estatísticas nesta atualização de resultados. A aba Stats considera 30 jogadores oficiais, exclui “completes”, exibe zeros para métricas e `Partidas=0` quando não há participação sem criar registros de partidas. Junge tem 0 partidas no snapshot Stats; não atribuir estatísticas de QGZERA a Junge. `Partidas=MD2` e HS% aproximado continuam sob revisão separada; use o contrato documentado sem fechar essa revisão aqui. |
| Projeção Pastola | `data/fantasy-round-preview-cj7-r1.json` e `modules/fantasy-round-preview.mjs` | Conferir somente se necessário; pertence a fluxo separado. Não alterar ou duplicar sua projeção nessa atualização. |
| Apostuca | `docs/apostuca/`, módulos e tabelas próprios | Resultados da FACEIT não aceitam, cancelam, liquidam ou modificam acordos. Não automatizar qualquer ação sobre acordos reais. |

## Antes de concluir

- [ ] Inspecione diff para confirmar que Pick’ems, prazos e dados de Pastola/Apostuca não foram alterados.
- [ ] Execute a suíte indicada pelo `README.md`, lint/build aplicáveis e QA responsiva em 320, 390, tablet e desktop; confirme ausência de overflow horizontal fora de contêineres de tabela roláveis.
- [ ] Distinga no texto e na UI: resultado confirmado por partida, apuração parcial da rodada e fechamento oficial da rodada. Não anuncie classificação final antes do encerramento oficial.
- [ ] Prepare um commit local para revisão. Não publique nem faça push sem autorização específica.

Não há leitura ou escrita Supabase necessária para esta fonte estática de resultados. Se o projeto passar a persistir resultados no Supabase, coordene separadamente a tabela, permissões e política de escrita antes de editar dados; não reaproveite a tabela de Pick’ems.
