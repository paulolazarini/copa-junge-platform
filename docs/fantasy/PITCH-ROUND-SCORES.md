# Nota individual da rodada no campinho

Ranking e Meu time reutilizam `modules/fantasy-pitch-round-score.mjs`. O selo fica abaixo do time real do atleta, sem cobrir foto ou nome. O campinho do Ranking só solicita notas depois de receber uma escalação pública válida. Os controles de acesso, confirmação, expiração de 30 segundos e descarte de respostas tardias continuam em vigor.

## Fonte e estados

- `fantasy_public_stats` e `fantasy_public_athlete_projection`, pelos clientes públicos existentes e sem sessão privada. Não há RPC, SQL ou migração nova.
- `buildPlayerRows` é o mesmo modelo de Jogadores. A nota parcial vem exclusivamente de `round_rating`. Para rodada finalizada, usa histórico `FINALIZADA` cuja versão corresponde à rodada, com rótulo **Homologada · Rn**.
- **A jogar**: `awaiting-game`. **Sem nota**: `awaiting-rating` ou histórico oficial ausente. **A apurar**: fonte ausente, inválida, indisponível ou identidade não resolvida. Nenhum desses estados vira zero.
- Zero explícito é preservado. Ausência confirmada aparece com **0,00 pts / Ausência · Rn** e descrição acessível completa.
- A nota do capitão permanece individual. A indicação 2× existente fica separada; somente os totais fornecidos pelo backend incorporam a multiplicação. Nenhum total, fórmula, preço ou valorização é recalculado neste módulo.

Meu time resolve identidade por `player_key`. O payload público congelado continua limitado a nickname, time real e capitão; a associação com o catálogo exige igualdade exata de nickname **e** time, com resultado único. Não são adicionados IDs, aliases ou dados privados ao payload público.

As leituras de notas são assíncronas e não bloqueiam a renderização da escalação ou do resumo. Falha mantém **A apurar**. O carregamento rejeita relógio público com diferença superior a 30 segundos; projeções inconsistentes, duplicadas ou com coleta posterior ao relógio público são rejeitadas. Não há promessa de atualização contínua: o carregamento acompanha a abertura do campinho no Ranking e a atualização do estado do Meu time.

## Validação local

Fixture sintética: `node tests/fantasy-lineup-browser.mjs` (porta 3195), sem banco, conta real ou produção. Inclui cinco atletas, nome longo, nota parcial, capitão, ausência zero, pendência de jogo e pendência de rating.

Suítes: `fantasy-pitch-round-score`, `fantasy-ranking-pitch`, `fantasy-user-ranking`, `fantasy-players`, `fantasy-view` e `table-controls`: 30 testes aprovados. Incluem descarte de nota tardia após recolher/expirar e nenhuma leitura de notas para escalação indisponível.

Inspeção em 320/390/820/1440px: cinco cards dentro do campo, badges legíveis, sem overflow do documento. No Meu time, cards têm largura limitada ao campo e botões empilhados em telas menores, com alvo mínimo de 44px. Expansão e ordenação por teclado preservam os cinco selos. Axe nos dois campinhos: nenhuma violação detectada (checagens incompletas de contraste sobre fundo exigem inspeção visual).

## Integração

Mudanças restritas aos módulos de Fantasy, seletores de campinho em `styles/fantasy.css`, fixture e testes. Não altera fotos, estilos globais de Times/Stats ou controles compartilhados. Depende dos serviços públicos e do gating já publicados, sem dependência de SQL novo. Publicação deve ser coordenada pelo responsável pela fila; este pacote é preparado localmente.

## Publicação e verificação em produção

Publicado em `ac4e161b27ac994bcaf945180ddecaefacb840d7`, Vercel `dpl_3vtvLGqCeodNTZeUUPZV1mV1z2o1` READY, domínio `https://www.copajunge.games/fantasy?area=ranking`. Cinco arquivos de UI conferidos byte a byte. QA público nas quatro larguras confirmou os cinco selos; LEON1D4S 1,73 individual e 2× separado, pedr0bear A jogar. Em MESS1ASF, jungee- 0,00 com Ausência, tohru_sc A jogar e outras três notas parciais. Fonte R1/CJ7 revisão 1, 2 confrontos/4 mapas, coleta 2026-10-19T16:15:08.973817Z, hash d096dccb8deea23a74678ddc13caebe5. Meu time com elenco segue validado por fixture sintética; produção foi visitada sem credenciais, sem criar/editar escalações.

Alerta COPAJUNGE-F (evento anterior à release, 20:47:53 UTC): navegação pública entre abas e saída/retorno não reproduziu erro no navegador. Entretanto executar `setArea` do código publicado com DOM desmontado reproduziu `Cannot set properties of null (setting 'hidden')`. Isso demonstra risco no ciclo de vida, sem provar a causa do evento histórico. Patch separado verifica identidade/conexão da raiz original em setArea, renderização, resposta assíncrona de estado/notas e continuação da inicialização. Testes executam as funções reais e cobrem desmontagem, raiz substituída, resposta tardia e navegação montada. Esse patch é preparado para revisão separada, sem publicação automática.


Revisão independente do patch de ciclo de vida: fechou também o caminho de instalação de timers após `await loadState()` com raiz substituída. `countdown` e feedback respeitam a montagem original. Seis testes de ciclo de vida cobrem resposta válida aceita, rejeição real de backend/clock, raiz desconectada/substituída e timer tardio; 43 regressões passaram. Não atribui causa ao evento histórico e não altera BFCache, SQL, credenciais ou dados.
