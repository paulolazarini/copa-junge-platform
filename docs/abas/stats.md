# Stats — Rating FACEIT oficial

Última revisão: 27/10/2026. Código consultado: árvore atual. Superfície: `/stats?season=COPA_JUNGE_7`, Times/Tabela. O Rating FACEIT é o único rating oficial exibido; Rating Léo/KAST estão desativados na interface.

## Propósito

Definir o procedimento de atualização estatística após o envio das demos de cada partida, sem inventar uma aba ou rota nova.

## Regras de produto confirmadas

Stats exibe o Rating FACEIT oficial e mantém os 30 oficiais cadastrados; completes não aparecem na projeção pública e nunca são atribuídos aos ausentes. Quem não participou no recorte fica com null/N/D e o rótulo “Sem participação”.

O pipeline de demos e o cálculo de KAST/Rating Léo continuam no repositório como dado técnico (`services/cj7-rating-leo.mjs`), mas `LEO_ENABLED=false`: nenhuma coluna, card, seção ou fonte de Rating Léo aparece em `/stats` nem na Home. KAST não é publicado como métrica de jogador.

Desconhecido é null. Completes são mantidos apenas na evidência técnica para reconstrução de combate/trade; só oficiais entram na projeção e agregados públicos.

## Comportamento implementado na base consultada

A Stats cobre as seis MD2 homologadas da fase de grupos, com 12 mapas e 30 participantes. A última sala da Rodada 2 (`1-e159c56d-af29-4e8b-bace-7a8ab0249c01`, Sem Xocah 1–1 PINA GAMING) entra na contagem mesmo sem mapas de demo locais; o rating oficial da série vem do scoreboard FACEIT.

A tabela tem 9 colunas e o card tem 6, apenas com métricas FACEIT (`modules/cj7-stats.js`, `src/lib/stats/present.mjs`). A ordenação padrão é `rating` descendente; o Rating Léo não participa da ordenação, dos filtros nem da fonte pública.

Rating FACEIT de uma MD2 completa é o valor oficial de “Todos os mapas”; filtro de um mapa usa o rating daquele mapa; várias MD2 ou fonte ausente devolvem null (`services/cj7-faceit-ratings.mjs:52-67`). Decisões históricas em aberto: [auditoria](../auditoria-regras-2026-10-21.md).

## Fontes e referências canônicas

- [Rota Stats](../../stats/index.html) e [controlador](../../modules/cj7-stats.js)
- [Fórmula e validador](../../services/cj7-rating-leo.mjs)
- [Adaptador auditado](../../services/cj7-rating-leo-import.mjs) e [importador](../../scripts/import-cj7-rating-leo.mjs)
- [Snapshot público](../../data/cj7-rating-leo.json)
- [Contrato e atualização específicos](../stats/CJ7-RATING-LEO.md)
- [Contrato dos demais complementos de demo](../stats/CJ7-DEMO-STATS-CONTRACT.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Receber as demos ao fim da partida e usar o pipeline já responsável pela extração; não iniciar extração paralela. Preservar originais, manifesto e hashes.
2. Confirmar associação oficial de série/mapa, identidades e participação por round; deduplicar por identidade e conteúdo, não apelido/nome de mapa.
3. Revisar o dry-run da revisão candidata: relógio/ordem causal, assistência por round, survival lógico, trade, placar, K/A/D, dano e cobertura.
4. Resolver ou registrar incertezas com motivos de null; preservar métricas FACEIT separadas das Demo. Completes ficam fora da serialização pública.
5. Validar fórmula auditada, agregado por player-round, idempotência e isolamento. Confirmar ponto de entrada, contrato, flag, revisão e rollback na release responsável.
6. Somente após integração, gates e autorização aplicável, ativar a revisão e verificar saída pública. Registrar revisão efetivamente publicada; documentação e dry-run não comprovam deploy.

## Validações

Trade: 4,999/5,000 s aceitos, 5,001 s rejeitado; outro round, suicídio, world e teamkill não completam T. Verificar OR triestado, morte decisiva antes de S, assistências não localizadas, zero rounds, cobertura parcial rotulada, reimportação idêntica e ausência de completes em busca/tabela/export/API. Exemplo canônico: K=20, A=5, D=15, 20 rounds, KAST=75 e dano=1.600 → Rating 1,3979793, exibição 1,40. Evidência de auditoria matemática CJ5 não certifica extração CJ7.

## Isolamento

Demos/Rating Léo não alimentam Pastola: sem efeitos em pontos, preços, valorização, mercado ou homologação. Preservar também Apostuca e autenticação. Isolamento deve ser demonstrado pela release com diffs/snapshots permitidos, sem copiar dados privados.

## Estados ausentes e pendências

A referência [CJ7_Demos_KAST_Rating_Leo_v1.md na Library](https://chatgpt.com/api/library/files/libfile_e03a798cabd4819193b6e81652b7b85f/download), v1.0 de 20/10/2026, foi lida integralmente pelo serviço. A materialização local falhou no download e a existência/leitura no Mac não foi confirmada; não há cópia canônica adicionada ao repositório.

A auditoria local posterior reconciliou351 assistências completas como347 live+4 cleanup; os eventos assister não substituem o contador. Sobrevivência apresenta14 diferenças no fim exato (o baseline13 usava fim+1tick). A troca simultânea continua T=null, mas K=true resolve seu round KAST. Clock, participação, placares e dano foram validados pelo extrator. A janela uniforme até round_end foi adotada somente no overlay: liveK/A/D/dano936/347/929/103121; FACEIT integral948/351/943/104048 preservado. Os dados públicos contêm apenas oficiais.

Contrato, flag LEO_ENABLED, revisão ativa, idempotência, isolamento e recuperação estão em [CJ7-RATING-LEO.md](../stats/CJ7-RATING-LEO.md). A fórmula e os inputs são testados separadamente; a auditoria matemática CJ5 não certifica a extração CJ7. A documentação Library foi lida, mas a falha de materialização continua declarada. A publicação deve ser confirmada por commit remoto, Vercel READY e conteúdo público, sem promover o resultado local a deploy concluído.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
