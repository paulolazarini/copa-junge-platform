# Apostuca — viabilidade de convite por username

**Decisão posterior confirmada pelo usuário:** participação exclusiva do convidado, com card público e o texto “Aguardando convidado aceitar aposta”. A implementação preparada está descrita em `CONVITES-EXCLUSIVOS.md`; as alternativas abaixo são o registro do estudo anterior.

Inspeção apenas, sobre main `102655a`; nenhuma migração, convite real, envio ou publicação. Referência inspecionada: `libfile_865db0b22f348191ac70c125e1bc015d`. A imagem mostra valores fixos, criador @iAgolaS e `[APOSTA PRO ROXU]` no enunciado. Isso hoje é texto livre; não seleciona uma conta, não reserva a proposta e não gera notificação.

## Decisão de produto antes de implementar

| Opção | Quem pode participar | Efeito do convite |
| --- | --- | --- |
| Menção em proposta aberta | Qualquer usuário elegível, mantendo a regra atual | Avisa o selecionado e abre o card para revisão. Outra pessoa ainda pode chegar a um acordo. |
| Convite exclusivo | Somente criador e convidado podem negociar/aceitar | Reserva a participação para a conta selecionada. Exige novas verificações de autorização em todas as transições. Não implica proposta privada automaticamente. |

O padrão mais simples é **um usuário opcional mencionado na criação, com a proposta ainda aberta** e texto explícito sobre isso. Atende ao pedido de selecionar/notificar sem transformar convite em aceite. O exemplo também pode indicar expectativa de exclusividade: confirmar essa escolha antes da implementação; não presumir reserva nem privacidade. Não oferecer ambas as modalidades no primeiro incremento sem necessidade confirmada.

## O que já existe

- Criação autenticada e whitelist de payload em `supabase/migrate-apostuca-fixed-quantities.sql`; não existe campo de convite. `auth.uid()` deriva o autor; cliente não controla a identidade de criação.
- `terms.recipient_id` é o destinatário de uma **versão negociada privada**, não o convidado da proposta. O original V4/V5 deve ter `recipient_id=NULL`. Reaproveitar esse campo para convite viola a constraint e mistura o convite com termos/aceite.
- As ofertas já criam versões separadas, privadas para autor/destinatário, com idempotência, prazo e aceite atômico. O convidado continuaria usando os botões correspondentes ao tipo de proposta; clicar na notificação apenas abre a revisão.
- O trigger `apostuca_private.notify_event` observa somente `offer`, `counter`, `accept`, `cancel`; `create` não avisa ninguém. A tabela de avisos limita `kind` a esses quatro valores, deduplica `(event_id,recipient_id)` e usa RLS do destinatário.
- O sino global já agrega os avisos privados Apostuca e abre `?proposal=...`. Precisaria reconhecer o novo evento `invite` também nos rótulos do sino e no fallback local. Não reutilizar `offer` para um convite sem termos ofertados.
- `identity_snapshot` retorna só username/avatar, mas lê username do metadata Auth. Não encontrei RPC geral de busca pública de contas nem garantia de unicidade desse metadata nas migrações inspecionadas. O índice único de username da Pastola só cobre times Fantasy; não é diretório de todas as contas Apostuca.

## Incremento proposto, se confirmada a menção aberta

1. Campo opcional “Convidar usuário” no formulário de criação, com busca autenticada por username público e avatar. Usar combobox acessível com teclado/toque, opção selecionada clara e possibilidade de remover. Texto: “O usuário receberá um convite. Esta proposta continua aberta a outras pessoas.” Nunca extrair @ ou nomes do enunciado automaticamente.
2. RPC de busca pequena e limitada, derivada de uma fonte canônica de contas: retornar só uma referência pública estável, username e avatar permitido. Nunca retornar email, telefone, metadata completo ou abrir SELECT em `auth.users`. Verificar como usernames duplicados são tratados; não escolher a conta por texto/nickname isolado. Não restringir a quem tem time na Pastola.
3. Comando de criação recebe referência opcional do destinatário, revalida a conta no servidor e deriva snapshots/IDs internamente. Autor sempre vem de Auth. Rejeitar autoconvite, referência inválida/indisponível, campo forjado e destinatário duplicado. Persistir a relação de convite separada dos termos e de `taker_id`; sem backfill dos registros antigos.
4. Registrar `invite` e um aviso ao destinatário na mesma transação da criação. Falha do produtor reverte a transação inteira; replay da mesma chave não duplica evento/aviso. Reusar RLS e o agregador do sino, com unicidade por proposta/destinatário além da deduplicação por evento. Nenhum aceite automático, email ou ativação Resend neste incremento.
5. Um convite opcional por criação, sem botão de reenvio em loop. Aplicar limites configuráveis no servidor por autor e por par autor/destinatário, atomicamente também entre chaves diferentes; limitar/debounciar a busca. Confirmar limites operacionais, sem inventar números neste estudo. O destinatário pode dispensar o aviso sem aceitar, rejeitar termos ou cancelar a proposta.
6. Se outro participante fechar o acordo, o convite deixa de ser acionável e a revisão mostra o estado atual; não encaminhar para aceitar uma versão antiga. Cancelamento e prazo continuam fechando ações. Termos privados de outras pessoas continuam invisíveis ao convidado.

Se a escolha for **exclusivo**, além dos itens acima serão necessários bloqueios server-side de `offer`, contraproposta e aceite direto do original fixo para terceiros; checks de prazo/convite sob o mesmo row lock do aceite; projeção de elegibilidade e regras explícitas de recusa/expiração/liberação da reserva. Não basta esconder os botões. A visibilidade pública versus privada seria uma decisão adicional.

## Validação necessária para a futura implementação

Fixture isolada com três usuários sintéticos: busca sem email e sem enumeração irrestrita; aliases/duplicidade; autoconvite negado; só o destinatário lê/marca o aviso; criação com replay e chaves concorrentes; rollback do produtor; limites contra spam; conta inexistente; cancelamento/prazo; aceite por terceiro no modo aberto ou bloqueio no exclusivo; abertura de notificação sem aceite; modalidades fixa/ODDs e contrapropostas privadas preservadas. QA em320/390/768/1280 e teclado. Sem uso de propostas reais.

Pastucas são pontos fictícios sem prêmio ou obrigação real. Nenhuma carteira, conversão, transferência ou alteração de termos/identidades históricas está proposta.
