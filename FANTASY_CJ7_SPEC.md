# Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7 — especificação funcional

> **Status:** regras aprovadas em 12/10/2026; fonte de rating e ausência atualizadas por decisão explícita em 20/10/2026 (aplicação de produção coordenada separadamente)
> **Marca pública:** Pastola · **Subtítulo:** CINCO AO MESMO TEMPO · **Edição:** EDIÇÃO CJ7 · **Identificador técnico:** Fantasy CJ7
> **Competicao:** Copa Junge 7  
> **Elencos e calendario:** [`CJ7_COMPETICAO.md`](CJ7_COMPETICAO.md)  
> **Fonte estatistica inicial:** `scout-cj7.json`

Backlog executavel: [`FANTASY_CJ7_TICKETS.md`](FANTASY_CJ7_TICKETS.md).

## 1. Produto

Pastola (Fantasy CJ7) e um jogo gratuito de escalacao inspirado no ciclo de mercado do Cartola. Cada conta monta um elenco de cinco jogadores, escolhe um capitao e disputa uma unica liga classica durante sete rodadas.

O jogo premia a previsao de performance individual e a administracao de **pastucas**, a moeda virtual. Nao existem apostas, compra de moeda, premio em dinheiro, banco de reservas, ligas privadas ou mata-mata entre usuarios.

### Termos

| Termo | Definicao |
|---|---|
| Saldo | Pastucas ainda nao investidas. |
| Patrimonio | Saldo mais o preco corrente dos jogadores possuidos. |
| Elenco | Jogadores possuidos pelo usuario entre rodadas. |
| Escalacao | Cinco jogadores e um capitao definidos para a rodada. |
| Snapshot | Copia imutavel da escalacao valida no fechamento. |
| Rating da rodada | Media dos FACEIT Ratings validos do jogador na rodada. |
| Homologacao | Operacao administrativa que finaliza pontos, precos e ranking. |

## 2. Participacao

- O acesso reutiliza a autenticacao existente no portal.
- Cada conta vincula um username publico unico, sem diferenciar maiusculas de minusculas, e possui somente um time.
- E-mail, UUID e demais identificadores internos nunca aparecem publicamente.
- Ranking e escalacoes homologadas sao publicos.
- Um participante atrasado comeca na rodada seguinte, com zero ponto e 90 pastucas, comprando pelos precos vigentes.
- O jogo e gratuito e nao permite comprar, vender ou sacar pastucas.

## 3. Temporada

Existem sete rodadas: cinco da fase classificatoria, uma para as duas semifinais e uma para a final. Os confrontos e horarios seguem `CJ7_COMPETICAO.md`.

Quinto e sexto colocados reais sao eliminados depois da quinta rodada. Os perdedores das semifinais sao eliminados depois da sexta. Nao ha disputa de terceiro lugar.

Depois da ultima rodada elegivel, os jogadores do time eliminado saem do mercado e sao vendidos automaticamente pelo preco corrente.

## 4. Escalacao e mercado

- Todo novo time comeca com 90 pastucas. Na versao v3 da economia, os elencos existentes foram liquidados ao preco inicial vigente e todos os times receberam saldo de 90 pastucas.
- A escalacao tem exatamente cinco jogadores e um deles e capitao.
- Nao ha reserva, posicao obrigatoria, limite por pote ou limite por time real.
- Compras nunca podem ultrapassar o patrimonio disponivel.
- Jogadores permanecem no elenco entre rodadas e sao negociados pelo preco corrente.
- Rascunho incompleto pode ser salvo, mas marca zero ponto.
- Cada alteracao e persistida imediatamente no servidor.
- A ultima escalacao valida no fechamento entra automaticamente no snapshot.
- Menos de cinco jogadores ou ausencia de capitao produz zero ponto sem destruir saldo ou elenco.
- A escalacao valida anterior continua ativa se o usuario nao fizer alteracoes, salvo vendas automaticas por eliminacao.

O capitao multiplica por dois sua pontuacao. Como a faixa de ratings homologados e de 0,0 a 3,0, a pontuacao nao pode ser negativa. O multiplicador nao afeta rating, preco ou valorizacao.

## 5. Pontuacao

O resultado usa exclusivamente o **FACEIT Rating** individual. Vitoria do time, resultado da serie, pote, PR e popularidade nao concedem bonus.

```text
rating_rodada(jogador) = FACEIT Rating oficial de "Todos os mapas" da MD2 finalizada

pontuacao_usuario = soma(rating_rodada dos 5 jogadores)
                   + rating_rodada do capitao
```

- A nota oficial agregada da série entra diretamente uma vez por atleta/confronto; não calcular média simples ou ponderação dos mapas.
- Notas por mapa são detalhes de auditoria; não entram em pontos, valorização ou fallback.
- Sem agregado oficial de quem atuou: apuração pendente e homologação bloqueada; dado faltante não é nota zero ou ausência.
- Jogador que não atuou: ausência confirmada em `absent_players`, com jogador e justificativa, sem registro de rating. Marca zero ponto e preserva exatamente o preço anterior, sem valorização/desvalorização.
- Um rating oficial realmente zero de quem atuou continua sendo desempenho válido e segue a fórmula de preço; o número zero sozinho não comprova ausência.
- Partida cancelada: zero ponto e preco congelado para os afetados.
- Valores sao armazenados com quatro casas decimais e exibidos com duas.

## 6. Precificacao inicial

O preco inicial considera exclusivamente `simulatorPR`. Rating historico e quantidade de partidas nao entram nessa conta. O Rating FACEIT continua sendo usado na pontuacao das rodadas e na valorizacao posterior.

```text
projecao_PR = 0,111962 + 0,893872 * PR

preco_inicial = arredondar_0,1(
  limitar(12 + 52,7 * (projecao_PR - 0,80)^2, 6, 50)
)
```

A curva quadratica cobra progressivamente mais pelas estrelas e abre espaco para escolhas de custo-beneficio. O coeficiente 52,7 permite que rhandreco e os quatro Pote 5 mais baratos custem exatamente 90 pastucas. A versao da economia inicial e `cj7-economy-v3`.

### Tabela inicial

| Jogador | Time | Pote | Rating historico (nao usado no preco) | PR | Projecao PR | Preco | Manutencao |
|---|---|---:|---:|---:|---:|---:|---:|
| rhandreco | JubalecsTTV | 1 | 1,54 | 1,594 | 1,5368 | 40,6 | 1,52 |
| LEON1D4S | imb4 | 1 | 1,46 | 1,409 | 1,3714 | 29,2 | 1,36 |
| nollan9 | iAgoLas | 1 | 1,36 | 1,421 | 1,3822 | 29,9 | 1,37 |
| bobz1k4hs | LBasqueira | 1 | 1,35 | 1,387 | 1,3518 | 28,0 | 1,34 |
| Pauletovski | daftzera | 1 | 1,29 | 1,423 | 1,3839 | 30,0 | 1,37 |
| Snoop-D0gg | LBasqueira | 2 | 1,29 | 1,255 | 1,2338 | 21,9 | 1,22 |
| Roxu__ | umone1 | 1 | 1,26 | 1,259 | 1,2373 | 22,1 | 1,23 |
| tohru_sc | umone1 | 3 | 1,21 | 1,107 | 1,1015 | 16,8 | 1,10 |
| iAgoLas | iAgoLas | 2 | 1,16 | 1,140 | 1,1310 | 17,8 | 1,12 |
| polippera | imb4 | 2 | 1,16 | 1,144 | 1,1346 | 17,9 | 1,13 |
| LBasqueira | LBasqueira | 3 | 1,14 | 1,138 | 1,1292 | 17,7 | 1,12 |
| Mromanino | daftzera | 2 | 1,13 | 1,143 | 1,1337 | 17,9 | 1,13 |
| dhigo92 | umone1 | 3 | 1,11 | 1,071 | 1,0693 | 15,8 | 1,06 |
| imb4 | imb4 | 3 | 1,10 | 1,103 | 1,0979 | 16,7 | 1,09 |
| JubalecsTTV | JubalecsTTV | 2 | 1,09 | 1,146 | 1,1363 | 18,0 | 1,13 |
| daftzera | daftzera | 3 | 1,09 | 1,127 | 1,1194 | 17,4 | 1,11 |
| R1tzx | iAgoLas | 3 | 1,08 | 1,128 | 1,1202 | 17,4 | 1,11 |
| L1TTLE-xddd | JubalecsTTV | 4 | 1,07 | 0,986 | 0,9933 | 14,0 | 0,99 |
| umone1 | umone1 | 2 | 1,04 | 1,154 | 1,1435 | 18,2 | 1,14 |
| Cissuu | iAgoLas | 4 | 1,04 | 0,972 | 0,9808 | 13,7 | 0,98 |
| jungee- | imb4 | 4 | 0,93 | 1,010 | 1,0148 | 14,4 | 1,01 |
| caiosergioo | JubalecsTTV | 4 | 0,92 | 0,955 | 0,9656 | 13,4 | 0,96 |
| mwtheus | daftzera | 5 | 0,93 | 0,885 | 0,9030 | 12,6 | 0,90 |
| pedr0bear | daftzera | 4 | 0,90 | 0,953 | 0,9638 | 13,4 | 0,96 |
| KgAdOo | iAgoLas | 5 | 0,91 | 0,883 | 0,9013 | 12,5 | 0,90 |
| zorKk | JubalecsTTV | 5 | 0,91 | 0,887 | 0,9048 | 12,6 | 0,90 |
| MedzR | imb4 | 5 | 0,90 | 0,866 | 0,8861 | 12,4 | 0,89 |
| Leo1800 | umone1 | 5 | 0,88 | 0,858 | 0,8789 | 12,3 | 0,87 |
| SnalpinhA | LBasqueira | 5 | 0,87 | 0,846 | 0,8682 | 12,2 | 0,86 |
| _hoTz | LBasqueira | 4 | 0,86 | 0,888 | 0,9057 | 12,6 | 0,90 |

## 7. Analise de competitividade

A enumeracao exata das combinacoes de cinco jogadores produziu:

| Indicador | Resultado |
|---|---:|
| Combinacoes totais | 142.506 |
| Combinacoes de ate 90 | 70.913 (49,8% do total) |
| Combinacoes entre 89 e 90 | 4.597 (6,5% das viaveis) |
| Combinacoes entre 85 e 90 | 19.893 (28,1% das viaveis) |
| Combinacoes sem jogador do Pote 5 | 12.102 (17,1% das viaveis) |
| Menor elenco possivel | 62,0 |
| Maior elenco possivel | 157,7 |
| Maximo de Pote 1 em elenco inicial valido | 2 |
| Cinco Pote 1 mais baratos | 139,2 |

Com 90 pastucas, 82,9% das formacoes viaveis incluem pelo menos um jogador do Pote 5. A formacao rhandreco + SnalpinhA + Leo1800 + MedzR + KgAdOo custa exatamente 90 pastucas.

Antes da abertura, uma simulacao das sete rodadas deve verificar concentracao de escolha, crescimento patrimonial e sensibilidade usando distribuicoes de rating observadas. A formula nao muda durante rodada aberta.

## 8. Valorizacao

O atleta caro precisa de rating absoluto maior para valorizar:

```text
rating_manutencao(P) = 0,80 + raiz(max(P - 12, 0) / 55)
variacao_bruta = 5 * (rating_rodada - rating_manutencao(P))
limite_alta = min(1,5; 15% de P)
limite_baixa = min(1,5; 10% de P)
variacao = limitar(variacao_bruta, -limite_baixa, limite_alta)
novo_preco = arredondar_0,1(limitar(P + variacao, 6, 50))
```

| Preco | Rating para manter | Rating para alta maxima |
|---:|---:|---:|
| 13,0 | 0,93 | 1,23 |
| 20,0 | 1,18 | 1,48 |
| 30,0 | 1,37 | 1,67 |
| 40,6 | 1,52 | 1,82 |

Capitao e popularidade nao afetam a valorizacao. Jogador com não participação confirmada ou em partida cancelada tem preço anterior congelado e zero ponto; o rating ausente fica NULL na precificação. Ausência não deve ser importada como rating numérico zero.

## 9. Ranking

Ordem publica:

1. soma de pontos homologados, decrescente;
2. patrimonio corrente em pastucas, decrescente;
3. posicao compartilhada se ambos forem iguais.

Cada linha mostra username, pontos, patrimonio e posicao. Historico homologado permanece publico e auditavel.

## 10. Estados e concorrencia

```text
ABERTA -> FECHADA -> EM_APURACAO -> FINALIZADA
```

- O mercado fecha 30 minutos antes do primeiro confronto pelo horario do servidor.
- O fechamento cria snapshots imutaveis em transacao.
- Nenhuma mudanca e aceita depois do deadline.
- Nao ha pontos provisorios. A UI mostra `Em apuracao`.
- A rodada seguinte exige abertura administrativa depois da homologacao.
- Adiamento antes de qualquer jogo permite mudar deadline e reabrir.
- Depois do primeiro jogo, a rodada permanece congelada ate a partida adiada ou remocao administrativa.

## 11. Importacao, homologacao e correcao

O MVP recebe dados estruturados manualmente. O payload usa `rating_rule: faceit-series-v1`. Cada confronto identifica rodada, `match_key`, FACEIT ID, `source_url` oficial e registros com `granularity: serie`, jogador e o rating exibido em Todos os mapas. `map_details` guarda detalhes sem efeito financeiro. `absent_players` contém não participantes confirmados com justificativa, separados dos atletas com rating.

Validacoes obrigatorias:

- rodada, confronto e jogador compativeis;
- ausência de duplicidade de jogador/série e de sobreposição entre rating e ausência;
- rating numerico dentro da faixa de deteccao de erro;
- todos os atletas oficiais do confronto cobertos por rating agregado ou ausência confirmada; completes não são atribuídos aos ausentes;
- todos os confrontos resolvidos antes da homologacao.

Uma prévia mostra ratings oficiais de série, pontos, capitão, preços, variações, patrimônio e ranking. A finalizacao atomica e idempotente grava todos os efeitos uma unica vez.

Correcoes exigem justificativa, preservam a versao anterior e recalculam a rodada afetada e todas as posteriores. O mercado permanece fechado durante o recálculo.

## 12. Dados e seguranca

O Supabase e a fonte de verdade. `localStorage` guarda somente filtros ou rascunhos descartaveis.

| Entidade | Responsabilidade |
|---|---|
| `fantasy_seasons` | Moeda inicial e parametros versionados. |
| `fantasy_rounds` | Ordem, deadline, estado e versao. |
| `fantasy_players` | Atleta, time e elegibilidade. |
| `fantasy_player_prices` | Preco e variacao por rodada. |
| `fantasy_teams` | Conta, username, saldo e patrimonio. |
| `fantasy_rosters` | Elenco corrente e capitao. |
| `fantasy_snapshots` | Escalacao imutavel fechada. |
| `fantasy_snapshot_players` | Jogadores, precos e capitao do snapshot. |
| `fantasy_player_results` | Rating, granularidade, origem e versao. |
| `fantasy_user_round_scores` | Pontos e patrimonio por rodada. |
| `fantasy_settlements` | Idempotencia da homologacao e correcao. |
| `fantasy_audit_log` | Autor, horario e motivo de operacao administrativa. |

Todas as tabelas expostas usam RLS. O usuario altera apenas o proprio elenco em rodada aberta. Snapshot, resultado, preco, saldo e ranking nunca sao escritos diretamente pelo cliente.

Homologacao e operacoes administrativas rodam no servidor em transacao. Chaves privilegiadas nao chegam ao navegador. A autorizacao usa identidade validada no servidor, nunca username ou metadata editavel.

## 13. Interface

A rota `/fantasy` reutiliza o `portal-header` e possui **Meu Time, Mercado, Rodadas, Ranking e Regras**. Aberta: entrada em Meu Time. Fechada: entrada em Rodadas.

- Desktop: mercado a esquerda e elenco fixo a direita.
- Mobile: mercado em coluna unica e gaveta de elenco acionada por barra inferior.
- Mercado em tabela com avatar, jogador, time, pote, preco, variacao, rating, PR, manutencao e confronto.
- Busca por nickname, filtros por time, pote e preco e ordenacoes pertinentes.
- Capitao selecionado no elenco, com `2x` destacado.
- Estado visivel de escalacao valida ou incompleta.
- Deadline e contador baseados no servidor.
- Alvos de 44 por 44 pixels, foco visivel, teclado e WCAG AA.

Direcao: preservar `#0A0A0F`, `#13131A`, laranja FACEIT, ciano HUD, Bebas Neue e Inter. Calibracao: variacao 5/10, movimento 3/10 e densidade 8/10. Movimento serve somente a feedback e mudanca de estado.

## 14. Compartilhamento social

O compartilhamento e opcional e faz parte do MVP.

- Escalacao valida gera card antes ou depois do lock.
- Antes: `Previa da escalacao` e horario de geracao.
- Depois: `Escalacao oficial da rodada`, exclusivamente a partir do snapshot.
- Gerar antes do lock nao publica o time dentro do Fantasy.
- Exportacao PNG vertical, 1080 por 1350 pixels.
- Conteudo: marca, rodada, username, cinco jogadores, times, capitao `2x`, valor do elenco, saldo e deadline.
- Acoes: menu nativo, baixar imagem e copiar texto acessivel.
- Sem suporte a compartilhamento de arquivo, o download continua disponivel.
- Card posterior de resultado fica fora do MVP.

## 15. Plano de implementacao

1. **Contratos:** validar o payload real, exigir agregado oficial de série sem fallback, versionar e congelar parametros e simular sete rodadas.
2. **Engine e banco:** migrations, constraints, indices, RLS, funcoes transacionais e testes das formulas e idempotencia.
3. **Participante:** `/fantasy`, Meu Time, Mercado, contador, persistencia, responsividade e acessibilidade.
4. **Administracao:** importacao, validacao, previa, homologacao, auditoria e correcao encadeada.
5. **Transparencia:** Rodadas, Ranking, historico, Regras, precos, variacoes e manutencao.
6. **Compartilhamento:** card, download, Web Share API, copia textual e testes em Safari/iOS e Chrome/Android.
7. **Ensaio:** rodada ficticia integral, teste de concorrencia e limpeza controlada antes do lancamento.

## 16. Criterios de aceite

- Uma conta nao cria dois times.
- Nenhum elenco excede o patrimonio.
- Cliente nao altera saldo, preco, snapshot ou resultado.
- Requisicao depois do deadline e rejeitada pelo servidor.
- Cinco jogadores e capitao produzem snapshot imutavel.
- Escalacao incompleta marca zero.
- O rating oficial agregado da série entra uma vez; mapas não pontuam.
- Agregado oficial ausente mantém pendência; ausência confirmada gera zero ponto e preço congelado.
- Capitao dobra pontos, nunca valorizacao.
- Homologar duas vezes nao duplica efeito.
- Correcao recalcula dependencias posteriores.
- Eliminados sao vendidos e bloqueados.
- Ranking aplica pontos, patrimonio e empate compartilhado.
- RLS protege dados privados.
- Card representa corretamente rascunho ou snapshot.
- Fluxos funcionam em 375, 768, 1024 e 1440 pixels.
- Ensaio integral termina sem intervencao manual no banco.

## 17. Fora do MVP

Banco e substituicao, posicoes, limites por time ou pote, ligas privadas, mata-mata de usuarios, push, nome ou escudo personalizado, compra de moeda, integracao automatica com FACEIT e card social de resultado.

## 18. Riscos a validar

1. A API publica da FACEIT nao garante o nome exato do campo do novo FACEIT Rating nem granularidade por mapa em MD3. O importador exige o agregado oficial de Todos os mapas e não o reconstrói a partir de mapas ou KDA.
2. Avatares remotos podem bloquear Canvas por CORS. O card usa assets locais, imagens com CORS adequado ou fallback sem avatar.
3. Lock, snapshot e homologacao sao concorrentes e precisam ocorrer no servidor em transacoes.
4. A economia inicial passou na analise combinatoria, mas a simulacao de sete rodadas continua sendo gate de lancamento.
