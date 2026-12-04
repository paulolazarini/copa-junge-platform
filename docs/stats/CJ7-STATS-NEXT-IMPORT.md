# Preparação da próxima importação Stats CJ7

Base inspecionada: `4a1aa3aa9a4f3dc305bfccf77f24e456f99fdc65`.
Sala solicitada: `1-7629a8de-427a-45fa-a883-d12cfcd9fd65`.
Status da preparação original: aguardava o artefato reconciliado. Artefato recebido e conferido em 20/10/2026; importação local candidata concluída sobre daafbdecf0ccfdcced783587348492b8f4c9228c. R1-3, lados LUMINOIA/REFLUXO, Cache 7–13/Anubis 16–13, dez oficiais confirmados por IDs em cada mapa. Os itens abaixo registram os gates da preparação; a auditoria efetiva está em CJ7-STATS-IMPORT.md e evidence/cj7-stats/r1-3/. Não houve consulta duplicada à FACEIT/StatsCJ, SQL, push ou deploy.

Este registro complementa `CJ7-STATS-IMPORT.md`; não substitui nem altera o checklist de resultados `../CJ7-FACEIT-RESULT-UPDATE-CHECKLIST.md`.

## Artefato necessário

A frente de resultados deve encaminhar o JSON bruto público de `https://www.statscj.com/api/faceit/match/1-7629a8de-427a-45fa-a883-d12cfcd9fd65/stats`, seu caminho local absoluto, SHA256 dos bytes e data de coleta. Se não houver resposta legítima acessível, registrar a negativa/falha e não fabricar uma resposta compatível.

Junto do bruto: edição/rodada e ID oficial da agenda; IDs estáveis dos dois times; relação entre lados A/B da resposta e lados da agenda; `finishedAt`; índice 1-based, nome e placar dos mapas; dez FACEIT IDs de cada mapa com os lados correspondentes. Somente os IDs oficiais confirmados em `player-identities.json` e no roster CJ7 serão mantidos. Aliases servem para conferir a identidade, nunca para transferir dados de um complete ao titular. A orientação da agenda pode ser inversa à da fonte: documentar a conversão, sem inverter silenciosamente nomes e placares.

Não acrescentar a sala à allowlist até esses itens estarem reconciliados. Não inferir uma MD2 finalizada pela mera existência de dois objetos de mapa; confirmar conclusão e placares. A normalização atual exige mapas presentes, mas não impõe exatamente dois mapas distintos; essa condição deve ser conferida no artefato e na reconciliação de resultados antes de executar o importador.

## Campos e disponibilidade

A lista abaixo descreve o contrato inspecionado e as duas salas já existentes. Não confirma campos da nova sala, cujo bruto ainda não foi recebido.

| Fonte | Tratamento |
|---|---|
| `playerId` FACEIT | Conversão para SteamID64 oficial por ID confirmado; nome recebido não resolve o join. |
| `kills`, `deaths`, `assists` | Inteiros não negativos; totais por soma. Ausente em mapa jogado mantém agregado N/D. |
| `adr` | Média ponderada pelos rounds de cada mapa. Não reconstruir dano absoluto a partir do ADR arredondado. |
| `rating` | Índice recebido por mapa; média ponderada pelos rounds. Não inventar rating nem chamá-lo de rating oficial do torneio. |
| `hsPercent` | Percentual aproximado ponderado por kills. Na fonte anterior era inteiro; não há headshots absolutos comprovados. |
| `mvps` | Armazenado como `mvpRounds`, soma de contagens. Revalidar sua semântica e consistência com rounds na nova resposta. |
| `kd` | Não somado nem promediado: KDR agregado = soma K / soma D; D=0 resulta N/D para quem jogou. |
| `firstKills`, `firstDeaths` | Só aceitar campos exatos e semântica confirmada. Não existiam nos mapas anteriores; não estimar. |
| `enemiesFlashed`, `utilityDamage` | Só aceitar contagem explícita de ocorrências e dano total HP. Não eram fornecidos anteriormente; não converter flash assists/utility ADR sem prova. |

`null` em um mapa efetivamente jogado significa indisponível; zero explícito significa zero observado. Jogador sem registros tem `hasParticipation=false`, contagem de partidas/mapas zero e métricas internas null; os zeros visuais são apenas a regra de apresentação atual. Isso não comprova ausência na rodada. Junge continua sem registros no snapshot anterior; não alterar esse estado sem participação confirmada por ID na nova fonte. Completes permanecem excluídos do dataset/UI públicos, sem nomes/IDs adicionais ao roster30.

## Agregação e idempotência

- Unidade persistida: edição + sala FACEIT + índice de mapa + SteamID64 oficial. A normalização rejeita participante repetido no mapa, inclusive dois FACEIT IDs que apontem para a mesma identidade oficial.
- `Partidas`: quantidade de salas distintas em que o jogador tem ao menos um mapa no recorte. `Mapas`: quantidade de player-maps. Uma MD2 de dois mapas corresponde a uma partida.
- `upsertMatch` substitui a sala inteira pela chave matchId dentro de COPA_JUNGE_7. Correção de fonte não acumula a versão antiga; reimportação dos mesmos bytes preserva hash e data de coleta.
- A contagem de exclusões existe por mapa. Kills ou MVPs dos oficiais não podem ser usados para reconstruir placar de time, porque completes foram removidos.
- Ponderações: ADR/rating por rounds; HS% por kills; KDR por totais K/D. Sem média simples das médias e sem arredondamento antes da agregação. Métrica ausente em qualquer mapa do recorte preserva N/D no agregado.

## Arquivos e consumidores

1. Após aprovação do artefato: adicionar somente o spec reconciliado em `data/cj7-stats-sources.json` e usar `scripts/import-cj7-stats.mjs` com o caminho do bruto. O importador atual escreve diretamente `data/cj7-stats.json`; não executá-lo para testar uma nova sala enquanto a reconciliação estiver pendente.
2. Stats e seus detalhes por jogador leem esse JSON local por `modules/cj7-stats.js`/`services/cj7-stats.mjs`. Cobertura, mapas/rodadas e métricas se atualizam a partir dos registros; fotos/temas são independentes e não precisam mudar.
3. Os links de Stats abrem `/player` por SteamID64. Isso não injeta as observações na base anual.
4. Dossiês/perfis e análises de times leem `scout-cj7.json`, seus `statsByTimeframe['1y']`/`tacticalReview`, e histórico por edição em `data/copa-junge-history.json`. A nova sala não autoriza somar resultados da CJ7 a esses agregados anuais nem recalcular arquétipos/rivalidades sem suas fontes. Se for necessário apresentar desempenho CJ7 nesses dossiês, fazê-lo como recorte separado, identificável e ligado ao snapshot Stats, preservando os números históricos e usando SteamID64 confirmado. Não há atualização automática desse consumidor hoje.
5. Agenda/classificação/registro de resultados pertencem à frente de resultados. Projeção Pastola, picks, preços, saldos e Apostuca pertencem a fluxos separados; nenhuma homologação ou fechamento é parte desta importação.

## Verificações após receber o artefato

- Confrontar IDs/lados e exatamente dois mapas distintos com o registro de resultados; verificar as somas e campos existentes sem fabricar ausentes.
- Confirmar roster30, excluir substitutos não revisados e validar qualquer exceção aprovada no manifesto por identidade estável, além de Steam/aliases e integridade dos player-maps. Não prever a nova contagem de participantes antes da análise.
- Normalizar em memória e conferir agregados/filtros. Importar apenas a revisão reconciliada; repetir a importação e confirmar arquivo byte a byte idêntico.
- Atualizar os testes de cobertura que hoje fixam duas salas/quatro mapas/38 player-maps/19 participantes com números comprovados. Manter os exemplos históricos isolados às salas de origem quando forem testar fórmulas; não transformar uma expectativa velha em valor factual da nova rodada.
- Testar Partidas=MD2 versus Mapas, correção/reimportação, todos os campos N/D/zero, ponderações e filtros da nova rodada/mapa. Abrir Stats localmente com quatro larguras preservando os retratos80px e cores já publicadas.
- Revisar diff e preparar commit local. Sem push, SQL ou deploy até sinal da coordenação.

Preparação validada: 25 testes existentes de Stats, perfis, visualização, retratos e reconciliação de resultados passaram. Esses testes usam o snapshot anterior e dados sintéticos em memória; nenhum resultado real foi alterado em QA. Árvore de dados/serviços/UI preservada nesta etapa.
