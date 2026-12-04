# Plano de ativação — executar somente após autorização específica

O Apostuca ainda não foi publicado nem migrado em produção. Fotos/contador de outra tarefa não autorizam publicar estes commits.

1. **Preparar:** selecionar os commits aprovados, registrar o deploy atual e obter backup/snapshot do banco pelo fluxo operacional existente. Verificar em leitura se `apostuca_private` e as RPCs já existem. Este é um SQL inicial: se o schema já existir, parar e comparar versões; não reaplicar ou apagar dados.
2. **Migrar com a feature fechada:** aplicar uma única vez `supabase/migrate-apostuca.sql`. O arquivo é transacional e cria `apostuca_private.settings.enabled=false`. Verificar grants/RLS e consultar `apostuca_state`, que deve retornar `enabled:false` sem propostas. Uma falha da transação não deve deixar aplicação parcial.
3. **Configuração e agenda:** preparar `apostuca/config.json` com a URL HTTPS e chave pública já usadas pelo projeto correto; nunca usar chave secreta/service role. Cadastrar somente os confrontos e horários confirmados pela organização, com dois resultados de vitória e fechamento anterior ao início. Não importar FACEIT automaticamente. Propostas livres não exigem agenda.
4. **Publicar código sob a flag fechada:** publicar somente os commits aprovados, incluindo rota `/apostuca`, cliente, estilos, header e configuração pública. Validar assets, rota, sessão e estado em leitura. Não criar/aceitar/contrapor propostas reais para smoke test. O cenário completo já foi exercitado no gateway local com fixtures.
5. **Abrir:** somente depois da validação e da autorização de abertura, executar `update apostuca_private.settings set enabled=true where id is true;`. Conferir `apostuca_state` e o menu/estado pela UI. A conta autenticada continua obrigatória para qualquer mutação.
6. **Observar:** conferir erros de API/autenticação e prazos, sem registrar tokens, senhas ou conteúdo sensível. O produto continua sem resultado automático, pagamento ou liquidação.

## Rollback não destrutivo

- Fechar imediatamente novas mutações com `update apostuca_private.settings set enabled=false where id is true;` e confirmar o estado fechado. Replays idempotentes de operações antigas podem retornar a resposta já gravada, sem executar uma nova mutação.
- Reverter o deploy estático para a versão anterior aprovada. Se necessário, retirar a configuração/entrada de navegação da versão publicada.
- Preservar schema, termos, decisões, participantes e auditoria. Não executar DROP, TRUNCATE, exclusão de contas nem reverter acordos aceitos.
- Corrigir em homologação e autorizar uma nova abertura separadamente. Prazos já vencidos permanecem vencidos.

## Evidência disponível

29 resultados de teste da feature, regressões direcionadas, matriz de navegador e sete cenários HTTP reais em stack local descartável Auth/GoTrue + PostgREST + Kong + PostgreSQL. Nenhuma validação foi feita usando conta real ou dados de produção. Ver `gateway-evidence.json`, `browser-evidence.json` e `REVIEW-FOLLOWUP.md`.
