# Apostuca — convite exclusivo em proposta pública

Preparação local para revisão. Usuário confirmou participação exclusiva do convidado e permanência do card na área pública, com o texto literal **Aguardando convidado aceitar aposta**. Nenhuma publicação, migração remota ou ativação de email faz parte desta entrega. O commit dos dois botões continua independente.

## Comportamento

- Campo opcional “Convidar usuário” na criação, com busca autenticada por username público, teclado, avatar e seleção explícita. Sem seleção, o fluxo continua aberto. Texto digitado sem escolher um resultado bloqueia o envio para evitar criar uma proposta aberta por engano.
- O convidado fica imutável depois da criação, inclusive antes de ofertas. A remoção no formulário só existe antes de registrar. Depois disso, o criador pode cancelar e criar outra proposta, preservando o histórico anterior.
- O card continua público. Antes do acordo, o lado direito mostra avatar/username e o rótulo **Convidado**, sem preencher o participante que aceitou. Visitantes e terceiros veem o card e não recebem botões de participação. Bloqueio equivalente ocorre no comando do servidor, sob o mesmo row lock das transições.
- No modo fixo, o convidado revisa/aceita ou contrapõe os valores. Em ODDs abertas, ainda precisa enviar uma quantidade em “Fazer proposta” ou editar termos em “Fazer contraproposta”. O criador revisa a versão privada. O estado só vira em andamento após um aceite válido e explícito.
- Ignorar o aviso não muda nada. “Recusar convite” exige confirmação, registra `invite_declined` e uma data de recusa, bloqueia negociações posteriores e preserva proposta/termos/eventos. O card permanece público como **Convite recusado**, sem virar um acordo ou cancelar histórico alheio. O criador ainda pode cancelar. Convite recusado não pode ser reaberto ou reenviado.
- Versões privadas continuam filtradas por autor/destinatário; só os termos acordados seguem a projeção pública já existente. Nenhum convite foi inferido de textos como `[APOSTA PRO ROXU]` nem aplicado a registros anteriores.

## Migração e segurança

`supabase/migrate-apostuca-exclusive-invites.sql` depende de V5 e notificações internas, é transacional, tem timeouts e guard contra reaplicação. Adiciona tabelas privadas `invitations` e `invite_limits`, índices, RLS e trigger de imutabilidade. Não concede leitura/escrita direta nessas tabelas a clientes. Não altera Auth, usernames/aliases, contratos numéricos, termos ou registros históricos.

O comando atual é preservado com acréscimos de validação de destino, elegibilidade e recusa. Autor sempre vem de `auth.uid()`. IDs de ator, snapshots ou participante submetidos pelo cliente continuam proibidos. `invitee_id` é apenas a referência de uma conta selecionada: o servidor revalida sua existência, username público não ambíguo, não anonimato e diferença do autor, e deriva o snapshot. Não reutiliza `terms.recipient_id` nem preenche `taker_id` no convite.

A RPC autenticada `apostuca_invite_users(p_query)` busca por prefixo normalizado (2–24 caracteres, `@` opcional), limita a8 resultados e retorna somente `{id,username,avatar}`. A referência UUID é necessária à seleção de conta, não dá autoridade de ator. Não retorna email, telefone ou metadata completo, nem abre acesso a `auth.users`. Usernames duplicados sem distinção de maiúsculas são excluídos para não escolher uma conta errada; nenhum nome existente é renomeado. A identidade pública vem da mesma fonte usada pelos cards Apostuca, não do nickname da equipe Pastola.

Limites técnicos iniciais, **para revisão antes de produção**:20 convites por autor em24h,3 para o mesmo par autor/convidado em24h e60s entre convites do mesmo par. Configuração fica exclusivamente em `invite_limits`. Advisory lock por autor cobre chaves diferentes concorrentes; chave idempotente já existente cobre replay. Não existe ação de reenvio, e a relação é única por proposta.

O produtor interno acrescenta `invite` e `invite_declined`, mantendo os eventos anteriores, RLS de destinatário, deduplicação e transação. Cancelamento também avisa o convidado sem ofertas anteriores. O sino global e fallback usam rótulos estáticos e link confiável para revisão. Abrir o aviso apenas marca leitura e abre o card; não aceita. **Nenhum email ou integração Resend é ativado**; futura integração deve tratar novos tipos explicitamente, sem incluir convites automaticamente em envios.

## Gates para uma futura release

1. Revisar a migração e os limites configuráveis, obter autorização específica e confirmar a main/produção atuais. Não usar as autorizações de migrações anteriores como permissão desta.
2. Confirmar V5/notificações presentes e convite ainda ausente. Aplicar a nova migração antes do frontend; comparar dados históricos, grants/RLS e funções existentes com snapshot sem criar convites reais para QA.
3. Publicar picker, serviço, rótulos do sino, card e CSS juntos. O formulário só mostra o campo quando `state.features.exclusive_invites` existe, portanto o backend antigo não recebe o novo campo.
4. QA de produção somente por leitura, sem criar/aceitar/recusar registros reais. Não restaurar funções anteriores sobre convites já existentes; uma correção deve preservar a restrição de participação e o histórico.

## Validação local

Use um cluster por vez, com auditoria `APOSTUCA_DB_AUDIT=/tmp/arquivo.jsonl`. Backend: `node --test --test-concurrency=1 tests/apostuca/exclusive-invites.test.mjs`. Cobertura: dados anteriores intactos, busca sem email, duplicidade/anonimato, autoconvite/IDs forjados, visibilidade pública e negociação privada, modos fixo/ODDs, recusa, imutabilidade/RLS, prazo, rollback do produtor, idempotência, quotas concorrentes e corrida aceite/recusa.

Browser: servidor em4357 e fixture com `APOSTUCA_INVITES_TEST=1 APOSTUCA_FIXED_TEST=1 PORTAL_NOTIFICATIONS_TEST=1 APOSTUCA_API_PORT=4358 APOSTUCA_WEB_ORIGIN=http://127.0.0.1:4357 node tests/apostuca/dev-fixture.mjs`; executar `node tests/apostuca/exclusive-invites-browser.mjs`. A fixture só usa contas `example.invalid`, relaxa limites apenas no banco descartável e não acessa produção. Encerrar com Ctrl+C executa cleanup e apaga apenas o config local temporário.

Pastucas são pontos fictícios, sem obrigação de entregar pastéis, dinheiro ou prêmio real. Este recurso não cria carteira, saldo, transferência ou conversão.

## Resultado de validação

Suíte serial: **141 testes aprovados**, zero falhas/skips, incluindo os11 testes da suíte ampliada de convites.13 clusters iniciados/encerrados na suíte, mais um na repetição final de navegador; nenhum segmento próprio restante. Busca anônima, teto de8 resultados, quota do autor com pares diferentes, quota por par e cooldown foram executados.

Navegador após fallback de avatar: cinco fluxos passaram,12 layouts em320/390/768/1280,13 capturas, zero overflow, zero erros JavaScript e zero violações automáticas;8 verificações incompletas do auditor exigem leitura humana, sem certificação automática de acessibilidade completa. O convite pelo sino não aceita automaticamente; ODDs ainda exigem quantidade; a recusa preserva histórico. Evidências em `exclusive-invites-browser-evidence.json`, `exclusive-invites-screenshots/` e logs/auditorias ao lado.

Integração final sobre o HEAD publicado `6602a84`: **158 testes aprovados**, zero falhas/skips. O fallback oculta avatares indisponíveis; “Remover convidado” permanece oculto até uma seleção real. A migração mantém o mesmo SHA256 validado.
