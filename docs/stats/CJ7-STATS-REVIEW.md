# Revisão independente · Stats CJ7

Data: 19/10/2026. Revisor local distinto do autor: agente `independent_stats_review`, somente leitura. Escopo: commits `873e757` + `fe34d46`, branch `feat/cj7-stats`, sem checkout, edição ou push pelo revisor.

## Resultado

Nenhum bug bloqueante identificado. Um achado de baixa severidade: o guia de importação ainda dizia que utility/flash ficavam fora da UI, contradizendo os campos solicitados exibidos N/D no detalhe. A frase foi corrigida para separar entry%, clutch e assistências de flash (não exibidos/estimados) dos campos FK/FD, cegados e dano utilitário (detalhe com N/D quando ausentes). Nenhuma mudança nos cálculos foi necessária.

## Verificações do revisor

- 35 testes aprovados, incluindo identidade, agregações, aliases, importação repetida, N/D versus zero, MVPs, filtros e navegação compartilhada.
- 30 oficiais; 19 participantes; 38 jogador-mapas; 2 MD2; 4 mapas. Complete excluído sem transferência para Junge.
- KDR usa totais; ADR/rating ponderam rounds; HS pondera kills com rótulo de aproximação; MVPs somam contagens recebidas.
- Tabela/Times preservam filtros em estado compartilhado; expansões usam button com aria-expanded/aria-controls ou details.
- Evidência mobile 390 examinada: detalhe legível e contido. Revisor não abriu nova sessão de navegador nem reinspecionou a referência pública; examinou os arquivos/evidências existentes, sem alegar certificação de acessibilidade.
- git diff --check aprovado; worktree limpa ao encerrar sua análise.

## Checagem final pelo autor

Nova sessão própria de Chrome local no Mac. Em 320px, 30 jogadores e 10 cabeçalhos (jogador/time + 9 métricas primárias), document.scrollWidth=innerWidth=320. Busca junge mostrou 0 Partidas/Mapas e 0 nas métricas; Times preservou busca, apresentou 1 card e abriu o detalhe por Enter, com todos os avançados também 0 por ausência de participação. Em 390px, document.scrollWidth=innerWidth=390 e detalhe continuou aberto. Sem registros fictícios. Os testes Stats/navegação direcionados também foram repetidos: 14 aprovados (subconjunto dos 35).

Referência visual: inspecionada anteriormente no Chrome local antes da implementação; capturas ranking/Stats da Copa em cards e tabela estão em `evidence/cj7-stats/`. O seletor CJ7 da referência exibiu conteúdo CJ5, registrado como limitação. Não houve cópia de marca/ativos nem uso desses números como fatos CJ7. Nenhum bloqueio foi contornado.

## Integração e publicação

`git fetch origin main` confirmou `9ae8c2b2fdc744aec8827192afccb19aee47fa90`. Simulação `git merge-tree --write-tree HEAD origin/main` sem conflitos, tree `4e1e7295e28723933e8a23e6e86f14bf894e44cb`, igual à árvore de fe34d46: main ainda era ancestral. Sem alteração de branch/worktree. A simulação deverá ser repetida após Apostuca publicar; ainda não valida os commits futuros daquela frente ou do registro único de resultados.

Publicação autorizada, aguardando exclusivamente o sinal técnico do coordenador. Sem push/migração. Sem migração necessária. Pontos compartilhados: `modules/portal-header.js` e `vercel.json`; contrato com registro de resultados em `CJ7-STATS-IMPORT.md`. Outra worktree não foi modificada.

Riscos residuais: cobertura parcial; política de arredondamento HS da fonte não documentada; rating agregado não oficial; campos FK/FD/cegados/dano utilitário ausentes nos quatro mapas; status de edição herdado da base; conflitos futuros nas integrações paralelas. Esses limites são explícitos na UI/documentação.
