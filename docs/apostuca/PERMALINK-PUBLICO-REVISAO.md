# Consulta pública individual — candidato conservador, não aplicado

Base main `4a1aa3aa9a4f3dc305bfccf77f24e456f99fdc65`. Mantém emails OFF, convites exclusivos e avatares. Pastucômetro e resultado bilateral não integram este pacote. Nenhum SQL remoto, push, deployment ou mensagem WhatsApp foi realizado.

SQL: `supabase/migrate-apostuca-public-proposal.sql`.
SHA256: `dde61cabf0d283d544473cdcb50674e54c5346f7b24bdaedbe98c59ce79f39d8`.
O candidato anterior `53cdf07` e hash `1380b1ab...` estão superados e não devem ser aplicados.

## Escopo e janela pública

O lookup por UUID remove somente o problema de deslocamento pelo teto de200 itens da listagem. Preserva exatamente o predicado existente: o prazo da partida para match, ou da proposta para free, deve ser estritamente posterior a `statement_timestamp() - interval '30 days'`. A data de criação não determina essa janela. Não abre histórico público sem limite temporal.

ID inválido, nulo, inexistente ou fora da janela recebe `proposal:null`. O frontend mostra sempre “Link não disponível publicamente” e a mesma orientação. Não informa se um item antigo existe. A projeção pública e o corte são iguais para visitante e autenticado, inclusive autor. Participantes continuam consultando seus registros antigos pelo estado autorizado já existente; o frontend prefere esse registro da conta e não chama a nova RPC quando ele está presente.

## Objetos e segurança

Cria apenas `apostuca_private.public_proposal(text)`, STABLE SECURITY DEFINER com `search_path=''`, e `public.apostuca_public_proposal(p_id text)`, STABLE SECURITY INVOKER com helper qualificado. Revoga EXECUTE de PUBLIC; concede somente anon/authenticated. Sem SELECT direto em tabela. UUID validada antes do cast, sem SQL dinâmico; no máximo um registro pela chave primária. Envelope `{enabled,server_now,proposal}` respeita manutenção.

Allowlist explícita de original/acordo, contexto e prazos públicos, username/avatar dos participantes e convidado. Não retorna Auth/email/UUID de pessoa, versões privadas, decisões, audiência nem histórico de negociação. `terms` contém só original/acordado, `parent_term_id`/decision são null, events vazio e flags de papel false com `public_only=true`. Convite é público com participação exclusiva; leitura não autoriza aceitar. Estados persistidos admitidos: open/accepted/cancelled. Se surgir visibilidade privada futura, revisar esta consulta.

Transação com timeouts5s/30s, pré-condição V6, guard contra reaplicação e notify PostgREST. Não altera tabelas, dados, índices, triggers, políticas RLS existentes, command/state, convites, notificações ou email. Sem backfill/resultado/liquidação. Cliente usa publishable key/sessão existente; command e lookup de usuários continuam exigindo autenticação. Versões de carregamento descartam respostas de conta anterior; rota alterada durante lookup reinicia consulta. Abertura de link não aceita nada.

## Testes locais

SQL descartável sintético:8/8, sem skips. Item deslocado por201 registros resolve; prazo29 dias continua público/expirado,31 dias e60 dias retornam null inclusive para autor. Autor preserva histórico antigo no state; terceiro não. Projeção idêntica visitante/autenticado, snapshots com email/id extra filtrados, ofertas privadas ausentes inclusive para envolvidos, original/agreed, cancelamento e convite exclusivo cobertos. ID inválido/nulo/inexistente, manutenção, grants, SELECT direto e comando anônimo negados, terceiro sem aceite e reapply guard cobertos. Fingerprints das dez tabelas, command/state e políticas existentes inalterados após instalar o DDL local.

Cliente/modelos13/13. Browser permalink:320/390/768/1280 sem overflow, erros JS, violações ou checks inconclusivos na área do card. Verifica maiúsculas, item deslocado, expirado sem ações, indisponibilidade uniforme, histórico próprio sem lookup e preferência pelo state. Share browser: mesmas larguras, mensagem editável, texto original/acordado, restrição exclusiva, cópia/fallback, teclado/foco. Zero comandos de proposta; nenhum WhatsApp aberto/enviado. Modal tem zero violações automáticas e um check inconclusivo por layout; não é certificação com leitor de tela. JSONs e capturas em `docs/apostuca/`.

Reproduzir SQL: `APOSTUCA_DB_AUDIT=/tmp/audit.jsonl node --test --test-concurrency=1 tests/apostuca/public-proposal.test.mjs`. Um cluster por vez; encerrado cluster próprio, auditoria final segments vazio. Fixture browser: `PORT=4357 node dev-server.mjs`, `APOSTUCA_SHARE_TEST=1 APOSTUCA_PUBLIC_LOOKUP_TEST=1 node tests/apostuca/offer-choice-ui-fixture.mjs`, então os scripts `public-proposal-browser.mjs` e `share-browser.mjs`.

## Antes de publicação

Revisão independente do diff completo concluída sem achados pendentes; relatório e follow-up em `REVISAO-INDEPENDENTE-WHATSAPP.md`. Esta preparação não autoriza aplicar o SQL. Após aprovação específica do arquivo/hash: confirmar base/schema V6 e função ausente, registrar fingerprints/grants, aplicar pelo mecanismo Supabase, verificar projeção/grants e invariantes por leitura. Só publicar frontend depois da RPC validada. QA de produção somente leitura, sem propostas/acordos reais de teste. Não reaproveitar autorizações de migrações anteriores. Desativação exige coordenar frontend e EXECUTE das duas funções sem apagar dados nem substituir command/state.
