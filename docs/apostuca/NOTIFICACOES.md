# Notificações internas persistentes do Apostuca

Entrega isolada sobre a V2 `69c485b2c37a11666b3c6b2512e86077fc81d0cf`, importada somente do pacote local fornecido. A worktree foi criada a partir da base conhecida `faf91142c3c691f713aba1fca9ed0c6eb67b44ae`, depois posicionada no contrato V2 para manter o commit desta entrega separado. Não houve push, SQL remoto, alteração de flags reais ou intervenção em outras worktrees. Integração/publicação aguardam o sinal do coordenador; a frente de recuperação da V2 permanece responsável pelo release anterior.

## Comportamento entregue

- Painel **Seus avisos** dentro de `/apostuca`, privado por conta, contador exato de não lidos, marcar lida/não lida e link para o item com foco e expansão do histórico/ofertas. Link copiado/nova aba também revela o item após autenticação.
- Oferta/contraproposta: apenas destinatário recebe aviso. Aceite: outro participante do acordo recebe. Cancelamento: participantes que tiveram termos naquela proposta, incluindo negociações encerradas, recebem individualmente; ator nunca recebe aviso da própria ação.
- Mensagem genérica por tipo e horário; nenhum email, identidade alheia, destinatário, motivo, quantidade, odd, enunciado ou termo privado é copiado para os avisos/API. IDs retornados são somente aviso e proposta vinculada. O detalhe continua dependendo da projeção/RLS existente da V2.
- Persistência transacional: trigger `AFTER INSERT` no registro de eventos já validado pelos comandos existentes. Qualquer falha na notificação aborta a ação; rollback não deixa aviso. `unique(event_id,recipient_id)` e a chave idempotente original evitam duplicação.
- Tabela privada com RLS de proprietário e bloqueio de contas anônimas. Clientes têm somente SELECT e UPDATE da coluna `read_at`. Sem grants de INSERT/DELETE ou UPDATE de destinatário/conteúdo. Funções públicas são SECURITY INVOKER; produtor SECURITY DEFINER fica no schema privado, sem EXECUTE de cliente e sem argumentos públicos.
- Consulta com cursor composto `(created_at,id)`, 30 por página, contador independente do limite, índices de caixa e não lidos. Burst sem sobreposição descarta páginas antigas e reinicia o cursor; `pageEpoch` impede resposta atrasada de recriar lacunas. Marcar avisos antigos atualiza o item confirmado.
- Polling em primeiro plano: 15 segundos mais jitter de até 15%, backoff de 30/60/120 segundos em erros (mais jitter), uma requisição de inbox por vez. Página oculta suspende consultas novas; retorno à visibilidade ou conexão tenta reconectar. Respostas anteriores à troca de conta/logout são ignoradas e o DOM privado é limpo imediatamente. Atualizações preservam foco e formulários de negociação abertos.
- Escopo desta entrega: caixa e contador na página Apostuca enquanto aberta. Não há push do navegador, service worker ou avisos fora do site. Não foi adicionada caixa global em outras rotas.

## Integração serializada (não executada em produção)

1. Confirmar o release recuperado da V2 e seus contratos de `apostuca_private.events`, `terms.recipient_id`, `proposals` e `legacy_command`. Não substituir o SQL de recuperação da outra frente por arquivos deste branch.
2. Integrar somente o commit de notificações, não reaplicar os commits-base da V2. O patch da entrega contém apenas diferenças desde `69c485b`.
3. Após sinal explícito do coordenador, aplicar `supabase/migrate-apostuca-notifications.sql` como mudança separada. A migração tem `BEGIN/COMMIT` e guard V2; replay falha antes de alterar tabela existente. Segue o padrão de SQL standalone dos outros upgrades Apostuca: CLI Supabase não está instalada nesta execução; não foi inventado registro timestamp de migration nem modificada a história remota.
4. Publicar frontend apenas depois de confirmar migração/RPCs no ambiente alvo. Não há alteração de `settings.enabled`, SMTP, flags ou agenda nesta migração.
5. Revisar grants/advisors no alvo e fazer smoke read-only com contas autorizadas. Não criar, aceitar, cancelar ou liquidar apostas reais como QA.

Não existe backfill: apenas eventos confirmados após a instalação geram avisos. Caso seja preciso recuar o frontend, preservar tabela, trigger e estado lido; isso evita perda de avisos. Remoção de dados/trigger ou backfill exigem plano separado. Com a migração ativa, uma indisponibilidade do produtor aborta a ação para garantir atomicidade; observar esse erro no rollout.

## Validação e evidências

- PostgreSQL 16 descartável com usuários `example.invalid`, sem endpoints remotos. Testes de grants/RLS, conta anônima, dedupe concorrente, disputa de aceites, cancelamento, rollback, falha do produtor, contratos legados, timestamps iguais e dependência V2. Relatório consolidado: `notification-tests.txt`.
- Cliente/poller: refresh Auth, respostas atrasadas, logout, visibilidade, reconexão, backoff limitado e single-flight. Regressões de Auth, Pick'em, ícones e menu preservadas.
- Navegador isolado e limitado a loopback: `notifications-browser.mjs`, `notification-browser-evidence.json`, screenshots em `notification-screenshots/`. Chegada real por polling sem reload; leitura persiste após nova navegação, link focaliza/expande; mais de 70 avisos sintéticos; ler/desler item >30; burst >30; conta sem avisos e logout.
- DOM controlado sem API: `notifications-ui-regressions.mjs` / `notification-ui-regressions.json`: burst durante paginação pendente, descarte de página antiga, recuperação de cursor, leitura de item antigo e falha de leitura sem confirmação otimista.
- Desktop/tablet/mobile: 1280/768/390/320px, sem overflow no documento, margens canônicas 40/24/12/12px e alvos >=44px. Teclado abre/fecha painel; links direcionam foco ao item. Contraste utiliza tokens existentes; sem novas animações.
- Axe 4.12.1 no painel: zero violações em todas as larguras. Há uma verificação incompleta de contraste em linhas ocultas pelo scroll local (detalhes em `notification-accessibility-detail.json`); a inspeção visual dos itens visíveis e cores canônicas foi feita. Isso não é uma certificação de acessibilidade do site inteiro. Não se mediram CWV de produção neste QA.
- Revisão independente por subagente, somente leitura: sem P0–P2 pendentes após correções de leitura antiga, paginação sob burst e links diretos; registro em `NOTIFICACOES-REVISAO.md`.

## Email e WhatsApp: dependências separadas

O renderer `email-disabled/template.mjs` e `preview.html` são somente prévia local, com `deliveryEnabled=false`; não há SDK, transporte, fila de envio, chamada Resend, link privado assinado, endereço destinatário, credencial, cron ou webhook conectado. A skill `email-best-practices` foi consultada para esse desenho; nenhuma mensagem foi enviada.

Segundo o contexto fornecido, Resend já atende Supabase Auth, o domínio `copajunge.games` é verificado e o conector permite envio. Isso não constitui permissão para o conteúdo Apostuca. A [AUP Resend](https://resend.com/legal/acceptable-use), consultada nesta execução, lista “Gambling services or products” como conteúdo proibido. O enquadramento de acordos com pastéis reais continua pendente de esclarecimento explícito do provedor. Não foi presumida exceção, nem usado outro remetente/canal para contornar a política. SMTP de Auth e credenciais existentes permanecem intactos.

Arquitetura futura, dependente de autorização do conteúdo e autorização específica de ativação:

1. Outbox privado independente, gravado na transação do evento com unicidade `(event_id,recipient_id,channel)`; leitura interna jamais implica envio ou opt-in.
2. Worker somente servidor resolve endereço atual/verificado do destinatário após verificar preferência/consentimento; endereços nunca vão ao frontend nem ao payload de notificações. Segredos via infraestrutura já aprovada, sem credenciais persistidas no repositório.
3. Idempotência no envio, lease e retries limitados; distinguir falha definitiva, desconhecida e transitória. Falha/email indisponível não desfaz acordos nem avisos internos. Não utilizar `read_at` como indicador de entrega por email.
4. Consentimento, supressões, bounces e complaints verificados antes de cada tentativa; webhooks autenticados/idempotentes e logs sem conteúdo privado. Template genérico leva ao login/caixa, sem ações de aposta por link.
5. Aprovação do provedor e do release antes de implementar fila/transporte. Nenhum WhatsApp automático ou contorno foi implementado; as restrições desse canal continuam sendo uma dependência externa.

Referência de segurança consultada: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). A obtenção do índice Markdown de changelog falhou neste ambiente (content-type via web, DNS pelo shell); a implementação usa Postgres/RPC já existente, sem nova dependência Supabase nem API de Realtime.
