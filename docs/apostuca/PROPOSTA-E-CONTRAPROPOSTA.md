# Apostuca — duas ações para ODDs abertas

Preparação local sobre a main, sem push ou migração. Referência visual inspecionada: `libfile_21ac8c5699c08191920caa34b82178d9`.

- **Fazer proposta** é a ação principal. Pede somente quantidade base; informa a ODD original e o lado do multiplicador em texto. A prévia calcula as duas pontuações fictícias com os nomes. O request existente `offer` envia somente `proposal_id` e `base`; o servidor V5 já herda ODD/orientação do original de forma autoritativa.
- **Fazer contraproposta** é a alternativa. Mantém o formulário editável de quantidade, ODD e orientação, preenchendo os termos originais. Usa o mesmo `offer` e envia os overrides existentes. Não altera o original.

Ambos exigem login e ciência explícita, invalidam a ciência após edição e rejeitam quantidades finais fracionárias sem arredondar. Nenhum dos dois aceita o acordo automaticamente: o criador ainda precisa revisar/aceitar a nova versão privada. Cancelamento, prazo, participantes, idempotência, versões de contrato, RLS, notificações e os registros existentes usam o backend já instalado. O modo fixo conserva “Revisar e aceitar” e “Enviar contraproposta”; os registros legados mantêm seu fluxo.

Nenhum SQL, RPC, evento ou contrato novo. Nenhuma mudança em header, shell, CSS compartilhado, marca ou ícone. Pastucas seguem pontos fictícios sem prêmio ou obrigação real. A frente de convites é somente estudo em `CONVITES-VIABILIDADE.md`, independente deste incremento.

## Evidências desta alteração

18 testes leves passaram: herança das duas orientações mesmo com campos extras forjados no formulário, original imutável, edição exata da contraproposta, rejeição de fração/modo inválido, Auth, cliente e modelo de notificações.

QA de navegador com fixture estática **somente em loopback**, dados sintéticos e captura dos requests, sem simular transições de backend: os dois botões abrem o login compartilhado para visitante; proposta tem apenas `base` editável, ODD/orientação originais e payload sem overrides; contraproposta edita ODD/base com orientação prefill e request separado; ciência limpa ao alterar; foco preso ao modal e devolvido ao botão por Escape; modo fixo mantém revisão 2/6. Zero erros JavaScript.

Capturas em320/390/768/1280: dois botões e os dois modais, sem overflow do documento/modal e alvos/controles >=44px. Zero violações automáticas. O auditor marcou contraste incompleto em um item nas larguras tablet/desktop da proposta simples e em um item por largura na contraproposta; não é certificação de acessibilidade completa. Imagens sintéticas em `offer-choice-screenshots/`; relatório `offer-choice-ui-browser-evidence.json`.

Tentativa adicional da suíte PostgreSQL serial:20 testes passaram e11 não iniciaram os clusters por `No space left on device` ao criar segmento SysV. Inventário tinha32 segmentos sem anexos e nenhum cluster ativo. O segmento novo `8912906`, criado pelo PID62522 às18:02:44, precedeu a tentativa; sua origem não foi atribuída a esta tarefa, portanto não foi removido. Não apresentar essa tentativa como regressão de contrato nem como sucesso: log `offer-choice-postgres-blocked.txt`. O SQL permanece idêntico ao backend V5 previamente validado/publicado, mas a revalidação de integração desta rodada está pendente de capacidade local.

Reproduzir sem PostgreSQL:

1. `PORT=4357 node dev-server.mjs`
2. `node tests/apostuca/offer-choice-ui-fixture.mjs`
3. `node tests/apostuca/offer-choice-ui-browser.mjs`
4. Encerrar fixture/servidor com Ctrl+C. Fixture apaga apenas seu config local; não acessa produção.

Para integração de banco após recuperar IPC: parar a fixture de UI, iniciar a fixture PostgreSQL habitual com `APOSTUCA_FIXED_TEST=1 PORTAL_NOTIFICATIONS_TEST=1 APOSTUCA_API_PORT=4358 APOSTUCA_WEB_ORIGIN=http://127.0.0.1:4357` e rodar `fixed-quantities-browser.mjs`/`open-odds-browser.mjs`, agora com seletores explícitos do tipo de oferta. Rodar testes SQL serialmente. Nenhuma limpeza global ou alteração de limites do sistema faz parte deste pacote.

## Bloqueio de banco resolvido — validação separada dos botões

Após liberação coordenada da vaga,93 testes Apostuca/notificações passaram serialmente, sem falhas ou skips. Os11 testes antes impedidos foram executados. Auditoria registra12 clusters descartáveis iniciados/encerrados e nenhum segmento próprio restante. O log de falha anterior permanece somente como histórico. Evidências: offer-choice-postgres-passed.txt e offer-choice-db-audit.jsonl. Nenhum SQL remoto foi executado.

## Integração para publicação — 19/10/2026

Integrado sobre `e1e5c0d9b397fdfbeab6adaecfa905d01cdc8451`, preservando campinho, status CJ7 e Pick’em. Suíte serial: **144 testes aprovados**, zero falhas/skips;14 clusters iniciados/encerrados, nenhum segmento próprio restante. Uma tentativa anterior concorreu por IPC e foi substituída integralmente por esta execução serial. A QA sintética dos dois botões foi repetida na main integrada em320/390/768/1280, sem erros JavaScript ou violações automáticas. Nenhum SQL, convites ou email faz parte da publicação.
