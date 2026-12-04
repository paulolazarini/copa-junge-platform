# Concluídas — contrato mínimo de leitura e rollback

Contrato revisado em 20/10/2026. Após autorização posterior, leitura aplicada como `20261020143817_apostuca_completed_read` em PostgreSQL17.11 e frontend publicado READY; [comprovante](CONCLUIDAS-PUBLICACAO.md). O procedimento de pré-voo/rollback abaixo permanece como referência operacional, não autorização para repetir DDL. Base revisada: `c07af43`, incluindo a projeção de identidades `20261020041322_apostuca_current_display.sql`.

## Atual versus proposto

| Fonte atual | Acesso / campos relevantes | Mudança proposta |
|---|---|---|
| `apostuca_private.results` | Tabela privada com RLS, sem leitura bruta de cliente; `status` real `pending`, `disputed`, `final`; outcome homologado `creator`, `taker`, `draw`, `cancelled`, `inconclusive` | Nenhuma escrita, coluna, grant ou policy alterada |
| `public.apostuca_state()` → núcleo privado `state()` | Visitantes/contas; proposta traz `state`, participantes já resolvidos, termo original/acordado e campos allowlisted; não traz resultado | Cada proposta já visível recebe o campo `result` abaixo |
| `public.apostuca_public_proposal(text)` → núcleo privado | Mesmo recorte público por ID, com janela vigente; sem justificativas privadas | Mesmo campo `result`, depois dos filtros existentes |
| `public.apostuca_results_overview()` | Autenticado, só resultados dos próprios acordos; `proposal_id`, `status`, `outcome` | Nenhuma mudança; continua fornecendo pending/disputed somente aos participantes |
| `public.apostuca_result_detail(uuid)` e comando/fila existentes | Participantes ou Admin conforme autorização existente; justificativas e ações privadas | Nenhuma mudança |

Campo adicional proposto:

```json
{"result": null}
```

ou, exclusivamente após homologação do termo acordado:

```json
{"result": {"status": "final", "outcome": "creator"}}
```

`outcome` usa o enum existente; pode ser `creator`, `taker`, `draw`, `cancelled` ou `inconclusive`. A UI marca somente o lado `creator`/`taker`, junto ao username/avatar da própria proposta. Não precisa de winner ID, username novo, timestamp, saldo ou quantidade adicional. `proposed_outcome` nunca é usado como vencedor. Pendência, disputa e ausência de resultado produzem `null` na projeção pública, sem revelar nem mesmo seu status privado.

Esta é exposição adicional **dos campos de desfecho final** a pessoas que já podem ver o acordo, necessária ao pedido de vencedor público. Não ampliar quais acordos são visíveis, quais identidades podem lê-los, a janela de 30 dias, o limite de 200 do feed, acesso a razões/negociações/tabelas brutas ou ações de mutação. A confirmação do responsável autorizou preparar esse rascunho mínimo; a aplicação coordenada foi autorizada e concluída, sem exposição além desses dois campos.

## Segurança e comportamento preservado

`apostuca_private.completed_result(uuid)` é helper privado, `SECURITY INVOKER`, `STABLE`, `search_path=''`, sem EXECUTE para `public`, `anon` ou `authenticated`. Só é invocado dentro dos núcleos de leitura existentes, sob o mesmo owner. Retorna exatamente `status` e `outcome` quando `p.state='accepted'`, `r.status='final'` e `r.term_id=p.agreed_term_id`.

O patch substitui um marcador único nas definições dos dois núcleos, preservando todo o resto, inclusive filtros, ACL, owner, RLS e identidade. Antes disso, verifica owner e hash completo de `prosrc` esperado. Divergência ou reaplicação aborta a transação. Não cria RPC pública, grants de tabela, policy, dependência de ledger, escrita de resultado ou backfill.

Os 30 dias são contados do `closes_at`, conforme a base, não da homologação. Participantes mantêm histórico conforme a autorização existente. O permalink continua com seu recorte público e participantes usam seu histórico autorizado. A aba não promete arquivo público ilimitado.

## Pré-voo e integração coordenada

1. Guardar as definições de `apostuca_private.state()` e `apostuca_private.public_proposal(text)`, seus wrappers públicos, owners/ACL/configuração, RLS e fingerprints dos dados. Isso é planejamento; nenhuma exportação remota foi executada nesta tarefa.
2. Conferir versão, source/hash esperado e ausência de instalação parcial. Não reaplicar migrações antigas, nem editar guards para forçar uma base divergente. Os SQLs são drafts fora de `supabase/migrations`, não entram em instalação automática.
3. Conferir a versão real e os contratos de ambiente. Nesta publicação, produção é PostgreSQL17.11: EXPLAIN de leitura, contratos anon/authenticated sob SQL e REST público/negativo401 foram verificados. A prova WASM abaixo complementa essa evidência, sem equivaler a login JWT real.
4. Revisar explicitamente a exposição mínima dos campos finais. Após autorização específica, aplicar somente o candidato de leitura em uma transação, verificar as RPCs com visitante/participante/terceiro e comparar ACL/RLS/fingerprints. Nenhum aceite, cancelamento ou resultado real deve ser produzido no QA.
5. Só publicar o frontend depois de confirmar a nova leitura. Sem campo `result` e sem overview privada autorizada, as áreas dependentes exibem indisponibilidade explícita; não fingem dados disponíveis nem conclusão inferida. Publicar antes da leitura deixaria a experiência pública indisponível.

Hashes SHA256 dos candidatos revisados:

- `supabase/drafts/apostuca-completed-read.sql`: `783419eb847585f5899f514d4056a6d8dd9461a19787b6937ad5b7518e598551`
- `supabase/drafts/apostuca-completed-read-rollback.sql`: `d16d507a02b06aeac7cdd69cafac676f08b050155e14f725062294ed619b282c`

## Rollback

Reverter primeiro o frontend dependente da projeção; coordenar a janela para que visitantes não encontrem a classificação indisponível. Depois, somente mediante autorização, executar o rascunho de rollback correspondente. Ele verifica o hash da versão candidata, remove o marcador aditivo dos dois núcleos e só então remove o helper privado, tudo em uma transação, sem `CASCADE`. Se a função divergir ou surgirem dependências, aborta para inspeção.

O rollback restaura os corpos originais e preserva owners/ACL. Não apaga resultados, propostas, termos, eventos, histórico, lançamentos, saldos ou dados de conta. Não reverte decisões homologadas. A suíte validou fingerprints, permissões e a possibilidade de reaplicar o candidato depois do rollback em banco sintético.

## Verificação de acesso e limites

`tests/apostuca/completed-projection.test.mjs` monta o schema/RPC real do repositório com contas e acordos exclusivamente sintéticos. Verifica bilateral/Admin, não exposição de pending/disputed/razões, feed/permalink, janela e retenção, ACL/RLS sem mudanças, bloqueio de helper/tabela bruta/detalhe de terceiro, fingerprints de propostas/termos/resultados/ledger/Auth, manutenção, guards, rollback e reaplicação.

A tentativa nativa PostgreSQL16 foi bloqueada pela quota IPC do macOS antes de iniciar o cluster. Não houve aplicação SQL nativa, remoção de IPC desconhecido ou ajuste de limites. Para continuar, foi usada a [API oficial de PostgreSQL em WASM do PGlite](https://pglite.dev/docs/api), em memória, sem porta ou serviço externo. O runtime `@electric-sql/pglite@0.5.10` foi instalado em `/tmp`, com scripts de instalação desativados e sem dependência no app. O worker é somente um adaptador síncrono para reutilizar as mesmas assertions; os comandos e permissões são executados pelo PostgreSQL, não simulados em JavaScript.

Resultado: **6/6 testes passaram**, PostgreSQL18.6 WASM, zero falhas/ignorados. [Log](completed-sql-wasm-tests.txt). Esse teste não certifica concorrência de processos, transporte JWT/PostgREST ou o binário PostgreSQL16. Esses testes isolados não alteraram banco real. A aplicação real posterior foi autorizada e registrada no comprovante de publicação.

Reprodução nativa, em série:

```sh
APOSTUCA_COMPLETED_DB=1 node --test --test-concurrency=1 tests/apostuca/completed-projection.test.mjs
```

Alternativa WASM opcional (instale o pacote fixado em um diretório temporário fora do repo):

```sh
APOSTUCA_COMPLETED_DB=1 APOSTUCA_PGLITE_MODULE=file:///tmp/apostuca-completed-pglite/node_modules/@electric-sql/pglite/dist/index.js node --test --test-concurrency=1 tests/apostuca/completed-projection.test.mjs
```

Sem `APOSTUCA_COMPLETED_DB=1`, o teste SQL é explicitamente ignorado; a suíte leve não tenta iniciar banco. Nenhum desses comandos deve apontar para serviço remoto.
