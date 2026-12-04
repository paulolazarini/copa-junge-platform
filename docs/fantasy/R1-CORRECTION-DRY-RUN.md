> SUPERADO pela decisão explícita de 20/10/2026: usar agregado oficial da série e congelar preço por não participação. Consulte [novo dry-run](R1-OFFICIAL-SERIES-CORRECTION.md). Os números abaixo são somente o cenário anterior por mapa, não candidato de aplicação.

# Diagnóstico e dry-run da correção R1 — 20/10/2026

Status: preparação concluída; nenhuma mutação no banco, publicação, reset ou teste de alteração em time real. Base isolada `dbd6d27`. Checkout original preservado.

## Resultado calculado

- 57/58 ratings por mapa divergem; 29 identidades vinculadas por UUID FACEIT já cadastrado, apelido histórico exato, time e confronto; QGZERA excluído.
- 28 médias mudam; 25 preços mudam; 33/34 pontuações mudam.
- Patrimônio histórico muda para 32/34 participantes; patrimônio corrente para 31/34.
- Zero saldos negativos; todos os saldos conferem com saldo inicial + ledger. Zero resets necessários neste snapshot.
- R1 FINALIZADA v1, lock1,33snapshots/165escolhas,34scores,30preços; R2 ABERTA até25/10/2026 21:30UTC (18:30BRT). Elencos atuais:162posições.

## Fontes e semântica

`FANTASY_CJ7_SPEC.md` §5 e produção `fantasy_private.means`: média aritmética dos mapas quando disponíveis; consolidado entra uma única vez apenas quando a fonte só disponibiliza série. Capitão dobra pontos, nunca preço. Não usar o valor Todos os mapas como substituição silenciosa nem derivar fórmula FACEIT de rounds/KDA. O importador exige granularidade explícita.

Evidência oficial: `ratings_reference.json` Library `libfile_d023436aecf481919444be664dd81159`, `audit_report.md` Library `libfile_9d82bd2ea4f88191ab118ab92db5c70a`, ambos lidos integralmente e salvos na pasta protegida. Visões públicas FACEIT de 20/10/2026:

- https://www.faceit.com/pt/cs2/room/1-7629a8de-427a-45fa-a883-d12cfcd9fd65/scoreboard
- https://www.faceit.com/pt/cs2/room/1-60e17d36-0e3a-40d2-af02-0cfee29302d5/scoreboard
- https://www.faceit.com/pt/cs2/room/1-53532e21-cdad-42ab-9d65-acabe3c08549/scoreboard

O UUID individual não foi exposto no DOM. O cruzamento usa `data/player-identities.json` → FACEIT ID de `scout-cj7.json` → nickname canônico em fantasy_players e time/confronto; rogeriN-xddd corresponde ao alias histórico exato L1TTLE-xddd, UUID e2bd8811-4fee-4321-8a6a-035dee51d910. UUIDs de times validam que cada grupo liga a um único time fantasy. Sem fuzzy matching ou UUID de avatar.

## Comparativo de atletas

| Atleta | Média antes | Média após | Preço antes | Preço após |
|---|---:|---:|---:|---:|
| _hoTz | 0.7050 | 0.9150 | 11.6 | 12.7 |
| bobz1k4hs | 1.2300 | 1.2750 | 27.5 | 27.7 |
| caiosergioo | 1.3300 | 1.3100 | 14.9 | 14.9 |
| Cissuu | 0.8800 | 0.9300 | 13.2 | 13.5 |
| daftzera | 1.1600 | 1.2900 | 17.6 | 18.3 |
| dhigo92 | 1.0200 | 1.0900 | 15.6 | 15.9 |
| iAgoLas | 1.3050 | 1.3900 | 18.7 | 19.1 |
| imb4 | 1.2050 | 1.1500 | 17.3 | 17.0 |
| JubalecsTTV | 1.1350 | 1.1450 | 18.0 | 18.1 |
| jungee- | 0.0000 | 0.0000 | 13.0 | 13.0 |
| KgAdOo | 0.8350 | 1.0850 | 12.2 | 13.4 |
| L1TTLE-xddd | 0.9350 | 0.9850 | 13.7 | 14.0 |
| LBasqueira | 0.6800 | 0.8300 | 16.2 | 16.2 |
| Leo1800 | 0.8800 | 1.0200 | 12.3 | 13.0 |
| LEON1D4S | 1.7300 | 1.4950 | 30.7 | 29.9 |
| MedzR | 1.1400 | 1.0350 | 13.7 | 13.1 |
| Mromanino | 0.8950 | 0.8950 | 16.7 | 16.7 |
| mwtheus | 0.7450 | 1.0200 | 11.8 | 13.2 |
| nollan9 | 0.9450 | 1.0400 | 28.4 | 28.4 |
| Pauletovski | 1.3950 | 1.2450 | 30.1 | 29.4 |
| pedr0bear | 1.0200 | 1.1450 | 13.7 | 14.3 |
| polippera | 0.8850 | 1.0250 | 16.7 | 17.4 |
| R1tzx | 1.1650 | 1.0800 | 17.7 | 17.2 |
| rhandreco | 1.4500 | 1.3600 | 40.2 | 39.8 |
| Roxu__ | 1.2600 | 1.2550 | 22.3 | 22.2 |
| SnalpinhA | 1.0250 | 1.1950 | 13.0 | 13.7 |
| Snoop-D0gg | 0.9750 | 0.8750 | 20.7 | 20.4 |
| tohru_sc | 1.2250 | 1.1300 | 17.4 | 17.0 |
| umone1 | 0.9950 | 0.9000 | 17.5 | 17.0 |
| zorKk | 1.1000 | 1.0550 | 13.6 | 13.4 |

## Preservação econômica e ressalva de Junge

A correção existente ajusta preços históricos e reprocessa eliminações. Compras/vendas comuns permanecem pelos valores executados; `reconcile_balance` recompõe o saldo pelo ledger e só reverte ciclos posteriores se ele ficar negativo. Não há eliminações neste estado, portanto nenhuma correção de notas pode causar saldo negativo pelo fluxo vigente. Aumento do valor dos atletas já adquiridos aumenta também o patrimônio: não é incompatibilidade de budget. A R2 deve manter elenco, slots e capitão sem resets.

Junge permanece com o zero administrativo anterior, sem atribuir o complete. Há uma divergência de regra preexistente que precisa de decisão separada antes de afirmar preço congelado: ausência sem registro produz rating NULL e congela; o zero administrativo armazenado produz rating0 e depreciou14,4→13,0 na R1. Este dry-run mantém13,0; não corrige essa política silenciosamente.

## Backup e recuperação

Pasta local fora de qualquer Git: `/Users/paulolazarini/Documents/Codex/2026-10-20/task-6/private-backups`,0700; arquivos0600. Snapshot consistente de uma única instrução SQL,13:32:53.538451Z,18tabelas fantasy necessárias e33funções. Não inclui admins, Auth, tokens, senhas, chaves ou dump geral. `recovery-manifest.json` documenta contagens e SHA256.

Integridade:18/18conjuntos foram reconstruídos exatamente via `jsonb_populate_recordset(NULL::tabela,backup)` sob transação READ ONLY e comparados com o JSON original, incluindo tipos. Prévia anterior reproduziu exatamente os30preços e34scores/patrimônios homologados. Restauração completa de constraints/triggers/FKs e rollback transacional ainda não ensaiada: PostgreSQL16 local não inicializa devido a `shmget ... No space left on device` (limite SysV do Mac, não espaço em disco). Nenhuma configuração do Mac nem processos alheios foram alterados.

## Aplicação coordenada proposta — não executada

1. Parent confirma cenário por mapa e decide a ressalva Junge; manter payload candidato de59registros enquanto não houver decisão diferente. Guardar SHA256 do payload exato e motivo administrativo.
2. Repetir backup consistente e dry-run imediatamente antes da aplicação. R2 está aberta: não restaurar uma cópia antiga de elenco/ledger sobre operações novas. Resolver ensaio local de recuperação/rollback, ou registrar explicitamente limitação operacional.
3. Em sessão de administrador já existente e validada pelo servidor, abrir transação com lock_timeout curto, adquirir `fantasy_seasons CJ7 FOR UPDATE` (mesmo lock das trocas), conferir R1v1/lock1 e R2ABERTA/lock0, deadline e fingerprints do backup novo. Não criar conta, token ou permissão nem falsificar auth.uid.
4. Chamar apenas `public.fantasy_admin(correct,1,payload,chave_idempotente,motivo)`. Não reabrir R1, não importar/settle por atalhos. A chave deve codificar o hash do candidato; reuso só aceita a mesma request inteira e devolve o resultado anterior. A versão seguinte esperada é2.
5. Antes de COMMIT, conferir retorno contra prévia aprovada, R1v2,30novospreços/34novosscores/59novosresultados, versão1 intacta,33snapshots/165escolhas idênticos, saldo/ledger e roster/slots/capitão idênticos, R2 e deadline intactos, ausência de purchase_reversal e recalculating=false. Qualquer diferença: ROLLBACK automático; não alterar times para testar.
6. COMMIT só na coordenação do parent. Conferir RPCs públicas Rodadas/Ranking; nenhum deploy é necessário só para dados. Se houver ajuste de UI, tratar em release separada. Não modificar picks/Apostuca/notificações.

## Rollback sem exclusão permanente

Antes do commit: ROLLBACK da transação completa. Após commit: correção compensatória versionada pelo mesmo fluxo, com payloadoriginalv1, chave nova estável e motivo, criando nova revisão (v3) e preservando todas as revisões e snapshots. Refazer backup/preview e adquirir lock antes. Nunca restaurar tabelas inteiras sobre trocas R2 posteriores; elas são transações válidas a preservar. Como não há eliminações nem reversões neste cenário, compensação restaura preços e pontos sem tocar compras/vendas ordinárias. Caso essa premissa mude, parar e preparar reconciliação específica.

## Artefatos protegidos e execução reproduzível

`pastola-r1-baseline.json`, `pastola-schema-columns.json`, `ratings_reference.json`, `identity-proof.json`, `corrected-payload.json`, `canonical-select-results.json`, `dry-run-result.json`, `recovery-manifest.json`. Comparativos individuais de participantes ficam apenas na pasta protegida.

`node scripts/pastola-rating-dry-run.mjs /caminho/protegido --prepare` valida fontes/identidades e monta candidato. `--read-results` valida resultados de SELECT já capturados, reproduz baseline e gera relatório; sem flag tenta recuperação local PostgreSQL e prévias somente leitura. O script não tem rede nem execução de correção.
