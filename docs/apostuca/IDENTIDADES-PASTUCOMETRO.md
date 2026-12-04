# Identidades do Pastucômetro — diagnóstico e candidato local

Status: fase1 preparada e revisada, sem SQL remoto, push ou publicação. Não é a implementação completa do fallback de cadastro. A fase2 abaixo depende de coordenação explícita com Auth.

## Causa observada

A identidade da conta vem de auth.users.raw_user_meta_data.username. Não há tabela canônica profiles no projeto consultado; nomes de times Fantasy são outra entidade e não devem ser usados como identidade da conta.

A criação de propostas/acordos captura identity_snapshot. Quando a conta ainda não tinha username, essa função gravou “Jogador CJ”. O Pastucômetro escolhe o snapshot do último acordo aceito, não o nome atual da conta. Assim, editar o perfil não corrige o medidor até existir outro acordo. Diagnóstico agregado, sem nomes/emails exportados:6 snapshots genéricos têm username atual válido;2 atores de acordos aceitos estão afetados. Todos os atores consultados já têm username atual válido. Existem20 contas realmente sem username válido no cadastro geral, distintas do diagnóstico dos snapshots.18 têm nome válido e não foram encontrados grupos de colisão case-insensitive no momento da consulta. Contagens refletem a leitura, não são pré-condições permanentes.

Portanto não cabe gerar fallback para corrigir essas duas pessoas, nem reescrever snapshots, termos, resultados ou histórico.

## Fase1: diff mínimo entregue

Arquivo de produto único: supabase/migrations/20261020033642_apostuca_meter_current_username.sql. Criado via CLI Supabase fixada2.81.3; não aplicado. SHA256: ef1a7fab1e10ace53c5e760a833aaa86cb8a4ec9af69c2a87b164bb428a58c6f.

Troca somente a definição existente apostuca_private.meter(text). No CTE people, resolve nome atual por auth.users.id igual ao UUID do participante. Aceita NFC/trim e2–24 letras/números/ponto/traço/sublinhado, como o perfil canônico. Não trunca strings inválidas. Nome atual válido tem prioridade; na ausência, conserva nome histórico válido; depois mantém o placeholder atual. Conta excluída/anônima não fornece nome atual. Avatar histórico é preservado.

Não lê email. Não escreve em Auth ou qualquer tabela. Não cria perfil, trigger, coluna, índice, RPC ou grant. A função continua privada SECURITY DEFINER/search_path vazio sob o proprietário anterior, atrás da mesma RPC pública SECURITY INVOKER. Não existe nova elevação ou acesso público a auth.users. UUID, public_id, riscos, contagem, saldo, filtros, ordenação e autorização não mudam. Dois UUIDs com o mesmo texto de nome continuam separados.

A guarda valida a definição completa anterior com md5(pg_get_functiondef)=cab0ce141ddeae462891501c2ab233cc, inclusive assinatura/atributos/corpo. Se qualquer regra concorrente mudou, ou se o patch já foi aplicado, recusa em transação em vez de sobrescrever. Não remover a guarda para forçar aplicação. Reavaliar/revisar sobre a definição nova se divergir.

Limite explícito: isto corrige somente os nomes do Pastucômetro. state(), permalink, convite e histórico continuam com os snapshots originais. O fallback persistente ainda não foi implementado. Não anunciar esta fase como correção global dos nomes de Apostuca.

## Testes e revisão

41 testes SQL sintéticos aprovados, sem skip: identidades, Pastucômetro, instalação integrada, permalink e convites.25 testes de cliente/normalização/recovery aprovados sobre a base Auth. Casos novos verificam fingerprints de14 tabelas antes/depois, Auth sem alterações, ACL/proprietário/atributos intactos, leitura guest igual à autenticada, ausência de email/metadata/AuthIDs, nomes escolhidos atuais, NFC, limites, nome inválido sem truncamento, placeholder sem email fallback, avatar histórico, conta excluída, autosuggest, identidade por UUID mesmo com textos iguais e renomeação após homologação mantendo valores±3/ledger. Um teste modifica regra de estado fora do CTE people e prova que a migração recusa sem sobrescrever.

Revisor independente identity_review: achado inicialP2 da guarda parcial corrigido; veredito final sem bloqueadores no escopo meter-only. Revisou código e logs41/41, sem executar PG ou acessar produção. Evidências sanitizadas em identity-evidence/. Clusters locais serializados e encerrados; audit start/stop comprova nenhum segmento próprio restante.

## Coordenação de base Auth

Base remota lida: a66e0b4bd0062a23ee283629b68b22d6a67ed92b. O bundle password-recovery foi verificado SHA2569a2bb247677ce4ca9b52bdf28edf6e9896fc64c6a2475c9278d8b3ec2d2c67ea e importado em fast-forward para f53b626b2214fc581ad0397ddfb04b2d9a2e5aad antes do commit deste candidato. Nenhuma edição nossa em index.html, modules/account.js, modules/auth-session ou modules/portal-header.js. O candidato deve seguir a correção Auth, nunca substituí-la. Não foi publicado.

## Fase2 proposta: fallback persistente, ainda não autorizado neste desenho

A aprovação de produto permite parte antes do@ e sufixo se colidir, nunca email completo público. Para torná-la segura com a edição atual da conta, é necessário coordenar com Auth um namespace canônico único e o comportamento de conflito ao editar um nome. Não basta preencher o medidor no cliente, sanitizar um email completo ou atualizar snapshots históricos.

Plano para revisão antes de implementar/aplicar:

1. Definir uma única tabela privada de nomes por UUID de conta com chave única case-insensitive sobre nome NFC e origem escolhida/gerada controlada pelo servidor. Nenhum email deve ser armazenado nela. Verificar novamente nomes escolhidos válidos/duplicados; qualquer duplicidade existente interrompe a preparação, sem renomear usuários. Reservar todos os nomes escolhidos antes de gerar os ausentes.
2. Gerar somente para conta ativa não anônima realmente sem nome canônico válido. Ler email somente no núcleo servidor; extrair apenas local-part, normalizar, converter caracteres não permitidos para sublinhado, limitar nome e reservar espaço para sufixo. Prefixo vazio/inutilizável usa base neutra. Saída final2–24 caracteres seguros; candidato livre preserva prefixo; colisão usa _2,_3,etc, reduzindo prefixo antes do sufixo. Nunca truncar de modo que remova o sufixo.
3. Usar uma trava transacional de namespace compartilhada entre geração e edição manual, mais índice único no banco como autoridade final. Testar duas contas mesmo prefixo/domínios distintos, mesmo prefixo longo, concorrência geração/geração e geração/edição, rollback/retry e nomes escolhidos que já contenham sufixos. A chave continua UUID, nunca nome.
4. Integrar geração na criação da conta e preenchimento dos legados, sem exigir nova aposta. Preservar nomes válidos já escolhidos; não recalcular fallback em mudança posterior de email. Permitir escolher outro nome válido depois. A atualização do username deve aparecer no fluxo atual de perfil/sessão, preservando todos os demais metadados. Colisão ao escolher nome precisa de mensagem apropriada no perfil, não troca silenciosa do nome escolhido.
5. O desenho envolve novo registro privado/índice de unicidade e um hook no ciclo Auth (ou alternativa canônica da frente Auth). Esses efeitos materiais e a política de conflito exigem coordenação/aprovação específica antes da implementação; nenhum trigger, índice ou escrita de username em auth.users foi preparado/aplicado nesta entrega. Não alterar senha, SMTP, app_metadata, roles ou configuração de segurança.
6. Para cards/seleção/convites da Apostuca, projetar rótulos atuais em campos de exibição separados, resolvidos no servidor pelos IDs já autorizados. Histórico e termos conservam provas originais. Aplicar as mesmas allowlists username/avatar e os limites/privacidade existentes; não expor lista de contas, email completo, local-part adicional, AuthIDs novos ou contrapropostas privadas. Integrar autosuggest com o namespace canônico e testar ambiguidades/convidado/avatar.

Não é necessário backfill de profiles para os casos observados; falta definir a identidade persistente para as20 contas sem nome e a integração Auth. Não transformar as contagens atuais em mutação de usuários reais durante QA.

## Publicação futura e rollback da fase1

Depois de Auth e autorização coordenada: renovar preflight somente leitura, conferir fingerprint completo e schema, salvar backup privado consistente da definição atual, conferir checksum deste SQL e executar apenas esta migração em uma transação. QA de produção será somente leitura. Nenhuma publicação está autorizada por este documento.

Rollback da fase1 é restaurar apenas a definição anterior comprovada de meter(text), conferindo que ela não recebeu mudança posterior. Não exige DROP de tabela, UPDATE de snapshot, alteração de termos ou reversão de saldo. Fase2 exigirá plano próprio aditivo e auditável.
