# Revisão independente de notificações

Revisor: subagente `review_notifications`, tarefa somente leitura na worktree isolada. Nenhum acesso de produção, push ou mensagem entre threads.

Achados iniciais e correções verificadas:

- P2: item após a primeira página mantinha `read_at` antigo após RPC confirmada. Corrigido com atualização local confirmada, preservando erro sem marcação otimista.
- P2: lote com mais de 30 avisos sem sobreposição podia deixar lacuna irrecuperável. Corrigido descartando tail/cursor antigo e reiniciando paginação a partir do novo head.
- P2: página antiga em trânsito durante reinício podia restaurar tail incorreto. Corrigido com `pageEpoch`, incluindo descarte de resultado, catch e finally antigos.
- P3: link direto inicial selecionava histórico sem revelar o item. Corrigido com foco, expansão e scroll após primeira carga.
- Falha inicial de teste de conta anônima era parsing de saída `set_config` do harness. Corrigida a asserção; o teste voltou a executar os asserts posteriores de lido/não lido.

Conclusão final do revisor: **sem findings P0–P2 pendentes**. Leitura antiga, recuperação de burst, descarte de páginas e link direto confirmados em revisão. Cliente + poller 9/9 na repetição do revisor; backend 7/7 na execução anterior. `git diff --check` limpo. Renderer de email continua local e desativado.

Depois da revisão, a frente principal validou esses casos também no DOM com mock determinístico e no navegador com API/PostgreSQL descartáveis. Resultados em `notification-ui-regressions.json` e `notification-browser-evidence.json`. Guard explícito V2 e cobertura de contrato legado/timestamps empatados foram acrescentados, sem alterar o produtor de eventos/contratos V2 existentes; validação final em `notification-tests.txt`.
