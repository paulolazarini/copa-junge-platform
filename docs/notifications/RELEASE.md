# Release conjunta: notificações + menu de conta

Estado deste candidato: integrado em worktree própria `portal-notifications-release`, sobre `b78adea0b624610d18a3511cc168fe5421f853c2`, que contém V2 Apostuca e a nova Pastola. Autorização de publicação exclusiva recebida do parent após a liberação da fila. Nenhuma branch de outra frente foi publicada ou editada.

Commits locais da release, em ordem: `dcb287a` (avisos privados), `27e4440` (central/eventos públicos), `22778ce` (menu revisado de `4756b1`) e `f03e3c2` (montagem efetiva no header). O commit final de evidências/pacote segue esses quatro. Os hashes originais `9894459`/`eab151a` continuam na branch isolada de desenvolvimento; não reaplicar ambos os conjuntos.

## Preservação da base

A resolução de conflitos preservou a mensagem e o bloqueio de manutenção da V2; acrescentou somente foco/link do aviso. Sprite foi regenerado mantendo `chart-column` e `chevron-down` existentes, mais `bell`. O header preserva Stats, patrocinadores, contexto Copa Junge/CJ League, times e autenticação, acrescentando o menu revisado e a montagem idempotente do sino no slot anterior ao avatar.

Comparação contra `b78adea`: nenhum diff nos 16 arquivos da publicação Pastola, nem em seus dados, migrações existentes, diretórios ou Scout. Não houve carga de commits antigos da branch de conta: somente o commit `4756b1` revisado, reconciliado na base atual.

## SQL autorizado e verificações

Pacote atômico gerado por `node scripts/prepare-portal-notifications-release.mjs`, a partir exatamente das duas migrações versionadas. Um único BEGIN/COMMIT engloba a instalação privada e global. Não contém backfill, alteração de flags, SMTP, credenciais, operações em apostas ou alteração das funções/regras originais de Apostuca/Pastola/Pick'ems. O schema `portal_private` não deve ser exposto pelo Data API.

SHA-256 do SQL revisado: `1da260487bd5f4d5f5dfc4ea559bfe82eff7be9bd3e804614bb1a5f03125a636`.

Preflight remoto somente leitura confirmou V4 instalada, seis propostas, Apostuca habilitada, nenhuma tabela de notificações anterior, schema portal ainda ausente e fontes Pastola/Pick'em presentes. Fingerprints de propostas/termos, ACLs, policies e funções existentes foram registrados para comparação após aplicar. Não foi inspecionado/registrado conteúdo privado de ofertas ou emails reais.

A nova tabela de avisos privados tem RLS de proprietário, exclui contas anônimas e permite ao cliente apenas SELECT e UPDATE de read_at. O feed público é SECURITY INVOKER e une somente avisos privados autorizados com eventos públicos, sem identidades/termos de terceiros. Produtores SECURITY DEFINER são triggers internos privados, sem EXECUTE a anon/authenticated. Marcadores públicos têm RLS por usuário; não há parâmetro de destinatário em RPCs. A revisão independente aprovou sem P0–P2; grants/policies originais não são modificados.

Advisors prévios tinham avisos existentes de tabelas internas com RLS sem policies, uma view Pick'em SECURITY DEFINER, `rls_auto_enable` executável e proteção de senha vazada desabilitada. São baseline anterior, fora do escopo; não foram alterados. Conferir que nenhuma nova advertência é adicionada após a migração.

## QA final

`release-tests.txt`: 148/148 verificações locais, incluindo V2, notificações, conta/logout, Pick'em, diretório, Pastola nova, compatibilidade entre migrações e pacote SQL atômico. Bancos PostgreSQL descartáveis, sem apostas reais. Compatibilidade confere fingerprints de ranking, preços, ledger, snapshots e registros Apostuca; nenhum backfill. Falta de fonte pública desfaz também a instalação privada.

`release-browser-evidence.json`: header real da release, sem injetar componentes; sessão isolada e init-script fixa apenas ambiente loopback. Cobertura de chegada sem F5, marcas lido/não lido, link/foco de proposta, troca de usuário, logout único pelo menu, exclusão mútua entre sino/avatar, Escape antes da navegação mobile, seis rotas e 320/390/768/1280px. Um timeout transitório de navegação ocorreu enquanto suítes pesadas de PostgreSQL rodavam no mesmo Mac; estado confirmado foi preservado e não houve ação comercial. O QA completo foi repetido isoladamente após essas suítes. Axe não encontrou violações; resultados incompletos, quando presentes, permanecem registrados. Não equivale a certificação de acessibilidade nem medição de CWV de produção.

## Próxima funcionalidade Apostuca: Valores fixos / ODDs

A frente `01a154a2-c1ad-7635-814e-f8991a53f036` prepara modos de criação em branch isolada. Não foi importada nem bloqueia este release.

- Preservar `apostuca_private.events` como única fonte do produtor, com `offer`, `counter`, `accept`, `cancel` após validação e na mesma transação da mudança. Não criar notificação no carregamento, callback do frontend ou transação separada.
- Preservar proposal_id/term_id e destinatário privado correto de cada versão; registrar p.creator_id/p.taker_id antes do evento de aceite. O trigger usa esses registros e deduplica evento/destinatário, não campos de odds/quantidades.
- Valores fixos/ODDs podem mudar a apresentação e o contrato dos termos sem copiar pagamentos, textos privados, emails ou contrapartes para o feed. Mensagens e links desta central são genéricos e continuam válidos.
- Não duplicar insert de notificações no RPC novo: o trigger já o faz. Caso um produtor/evento/ID seja renomeado, adaptar explicitamente migração e testes antes de publicar.
- Repetir testes de concorrência, retry com chave idempotente, contraproposta direcionada, aceite e cancelamento para ambos os modos, mantendo isolamento por conta.

## Publicação

Aplicar o SQL atômico uma vez pelo canal de migração, verificar dados/fingerprints/grants/RLS e só então enviar o fast-forward desta release para main. Após push, conferir deploy público nas rotas e recursos relevantes e fazer smoke somente leitura; nenhuma aposta real ou mensagem externa deve ser usada para QA. Registrar confirmação final de SHA/deploy/migração abaixo ou em `production-evidence.json`.

### Migração aplicada e verificada

`portal_persistent_internal_notifications`, versão `20261019190754`, foi aplicada **uma vez** após a autorização exclusiva de publicação. As seis propostas, os termos e os fingerprints de ACLs, policies e funções existentes permaneceram idênticos; Apostuca segue habilitada. As três tabelas novas têm RLS, sem SELECT anônimo ou DELETE autenticado; nenhum aviso foi criado retroativamente. Advisors após a migração são idênticos ao baseline, sem alertas novos. Metadados e links de remediação dos avisos preexistentes estão em `production-evidence.json`; nenhum ajuste de segurança fora do escopo foi feito.

O QA de navegador pós-rebase também concluiu com sucesso em execução isolada. Resultado atual: `release-browser-evidence.json` e 148/148 em `release-tests.txt`. O deploy público será conferido após enviar o fast-forward, com evidência no pacote final da entrega.
