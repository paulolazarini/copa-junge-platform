# Fantasy: ciclo de vida e compatibilidade de módulos

Candidato local, sem publicação, SQL ou alterações de conta, elenco, pontuação, preços, prazo, gates ou emails. Não fecha issues Sentry. As datas dos eventos não identificam os bytes executados; erros de localhost não são apresentados como falhas comprovadas em produção.

## Reprodução e correção

Os inicializadores reais de Players/Ranking da base `a66e0b4` foram executados em cópia descartável com respostas atrasadas. Os oito cenários de sucesso/falha após remover/substituir a raiz falharam: acesso a null em catch/finally ou escrita na nova montagem. Log local `/tmp/pastola-lifecycle-before-results.txt`. O patch passa nos mesmos cenários.

`fantasy-mount.mjs` associa callbacks à identidade de uma raiz, descarta resultados tardios, remove listeners/pollers ao desmontar e preserva o retorno BFCache. Players, Ranking e o controller usam esse ciclo para os timers. Erros de fornecedor numa montagem válida continuam visíveis. Compartilhamento verifica montagem após awaits, inclusive a rejeição nativa; ações delegadas de uma raiz antiga não enviam trades.

O teste de módulos reproduz os dois missing exports com consumidores novos e fornecedor legado. O snapshot ESM permite carregar os novos consumidores com o fornecedor correspondente, mesmo após carregar/cachear a URL legada, sem reload ou alteração de rascunho.

## Geração do grafo

`prepare-fantasy-entry.mjs` continua sendo o comando único de preparação/verificação. Agora todos os quatro scripts ESM da página e suas dependências relativas, inclusive o import lazy do header, são copiados byte a byte para `modules/fantasy-assets/<hash>/`. A árvore espelhada conserva imports relativos; cada dependência compartilhada tem uma só URL, evitando duas instâncias de header/modal/Auth na página. Assets anteriores publicados são preservados. Não muda cache global, API ou regras de roteamento.

Imports estáticos são lidos pelo parser JS nativo do Node, em subprocesso com `--experimental-vm-modules`, somente para parsing; nenhum código de frontend é avaliado. Não exige pacote ou software adicional. Imports dinâmicos atuais são literais. O gerador rejeita dependências absolutas, escapes do diretório espelhado e imports não suportados; builtins Node do fallback de testes do histórico não são assets web.

Após integrar alterações Auth/header/serviços, **regenerar o snapshot completo** antes da entrega. A lógica dos serviços compartilhados não é alterada por esta frente; as cópias geradas refletem seus bytes revisados. HTML antigo ou JS já executando não é atualizado retroativamente. Não há reload automático; uma navegação normal que receba o novo HTML usa o grafo coerente.

## Matriz de evidências

| Família | Evidência recebida | Situação no código/testes |
|---|---|---|
| A | Produção, 15/10 01:21:30 UTC, null em `fantasy-share-copy.addEventListener`, issue7793284127 | Controle/handler não existe no código atual. Avaliação dos módulos com raiz removida antes da execução passou na fixture; binds do controller agora exigem raiz montada. Não prova qual release originou A. |
| D | Localhost3000, 19/10 15:31:59 UTC, null.dataset no countdown, issue7800610990 | Guard de montagem e conjunto completo de targets já presentes; testes countdown cobrem ausência de DOM. Patch complementa descarte dos timers/retorno BFCache. Tag production do evento não transforma localhost em produção. |
| 9 | Localhost3005, 14/10 21:25:53 UTC, null.ownerDocument em replaceFantasyHtml→renderTeam, issue7792980972 | Renderizadores do controller passam a verificar identidade antes de procurar targets. Late state/share e substituição da raiz cobertos. Não introduz catch genérico no helper compartilhado. |
| 7 | Localhost43123, 14/10 19:15:57 UTC, undefined.round em handler, issue7792765374 | Exportações de compartilhamento exigem card/blob; retorno ausente do loader de notas não acessa `.round`. Sem artefato da linha histórica, causa exata permanece não confirmada. |
| E | Produção, 19/10 19:14:21 UTC, missing loadFantasyPublicRanking, issue7800972458 | Link-error reproduzido com provider legado; fechamento ESM versionado corrige o cenário misto testado. Release efetivo do evento não disponível. |
| J | 20/10 02:10:19 UTC, missing loadFantasyAthleteProjection, issue7801535743 | Mesmo mecanismo reproduzido e coberto. Evento anterior à mitigação do controlador publicada02:21 UTC; não é evidência de falha posterior. |
| G | 19/10 23:38:31 UTC, evento8707e9e8ebcc48acaf9801f79436be08, issue7801350959 | Investigação anterior reproduziu HTML sem preview + JS históricoa2978d, null.hidden54→626. Código atual não acessa o elemento removido; novo grafo elimina mistura dentro do snapshot novo. Bytes/release reais do evento não comprovados. |
| K | 20/10 02:10:19 UTC, evento fc8962d7174d4c67b93fc767dfb42a02, null fantasy-round-preview/hidden, issue7801535787 | Acesso histórico removido; guards atuais testados. Também anterior02:21 UTC. Não inferir mesma sessão/release de J nem resolução pelo horário. |
| F/H | Referidas na coordenação; payload individual indisponível neste checkpoint | Inconclusivas. Cobertura transversal de ciclo de vida não substitui stack, origem e versão de cada evento. Necessário receber evidência redigida para vinculação específica. |

## QA local

Fixture `tests/fantasy-lifecycle-browser.mjs`, somente loopback, dados sintéticos e sem banco/telemetria externa. Serviço legado carregado com cache longo antes do novo HTML; Players carregou30atletas usando quatro roots no mesmo snapshot. Com duas requisições de Players e uma de Ranking ainda pendentes, substituição da raiz preservou o texto e o campo preenchido da nova montagem depois de drenar as respostas, sem reload. Avaliação fria com raiz removida também passou. Nenhum erro JS observado nesses passos.

Revisão independente corrigiu três bordas: imports absolutos que escapariam da cópia, rejeição tardia de compartilhamento nativo e retorno BFCache do controller. Sem novo bloqueio estático identificado. Não houve acesso autenticado à Sentry nem busca/criação de credenciais.

## Candidato integrado

Base preservada: `0c73caa1d332f0030a1e2f294ff7cdad27435cd6`, incluindo recuperação de senha `f53b626b2214fc581ad0397ddfb04b2d9a2e5aad` e nomes atuais do Apostuca. Nenhum fonte canônico de Auth/Apostuca foi alterado. O snapshot regenerado `be25fbbe10083d10` contém `auth-recovery-route.js`; controlador `b0ae5ddd46264837`. Todos os quatro roots usam esse namespace, e `--check` confirma a igualdade com as fontes. O snapshot intermediário nunca publicado foi retirado do candidato; assets publicados anteriores permanecem.

Bundle da frente dashboard verificado por Git e SHA256 `f85a359a1f37a78fd6520acf7aad1adbf9b840f8f7e5de29b17413ac7fee2615`; commits originais `0a8a5f27173fcb27b80bdc73dcb96a2d5d571cf7` e `35b8233d0d2d8e263a21e0e15c85fee36e8e7c23` integrados em sequência. A matriz detalhada está em [auditoria dashboard/Sentry](../sentry-ui-audit-2026-10-20.md). Famílias 1/3/6 têm um gatilho atual reproduzido e corrigido: botão Times sem href tratado como link. B e4 têm correções históricas identificadas. Famílias2/8 (ViewTransition) e5 (web-vitals) permanecem inconclusivas; os testes sintéticos preservam seus eventos e não executam o SDK remoto.

Validação do candidato: **104 testes passaram, zero falhas/skips** em duas execuções: 90 de Fantasy/grafo/ciclo/dashboard/Sentry/Auth/recuperação, mais14 de menus, edições, isolamento competitivo e conexão Auth do diretório. `git diff --check` e verificação do snapshot passaram. Revisão independente final sem novo bloqueio, confirmando preservação dos fontes Auth/Apostuca e fechamento das três bordas anteriores.

Comandos reproduzíveis:

```sh
node scripts/prepare-fantasy-entry.mjs --check
node --test tests/fantasy-entry.test.mjs tests/fantasy-module-graph.test.mjs tests/fantasy-lifecycle.test.mjs tests/fantasy-public-lifecycle.test.mjs tests/fantasy-players.test.mjs tests/fantasy-user-ranking.test.mjs tests/fantasy-countdown.test.mjs tests/fantasy-pitch-round-score.test.mjs tests/dashboard-navigation.test.mjs tests/sentry-ui-bootstrap.test.mjs tests/password-recovery.test.mjs tests/auth-session.test.mjs
node --test tests/portal-*.test.mjs tests/competition-visibility.test.mjs tests/player-auth-wiring.test.mjs
git diff --check
```

Limites: QA real deste executor cobre a fixture localhost da Pastola, não o SDK Sentry remoto nem uma reprodução nativa de ViewTransition. A navegação dashboard foi validada em VM; toque/teclado do menu Times no dashboard integrado continua sendo verificação adicional recomendada. Sem consulta autenticada a Sentry, não há afirmação sobre frequência atual, ausência de novos alertas ou resolução global. Publicação permanece pendente de coordenação explícita do parent.

Repetição do QA no grafo integrado `be25fbbe10083d10`: serviço legado pré-carregado,30 jogadores renderizados;2 requisições de Players e1 de Ranking comprovadamente pendentes antes da substituição. Após drenar respostas, os textos da nova montagem, o rascunho e o marcador de mesmo documento permaneceram intactos. Avaliação fria com raiz ausente também passou. Comando `agent-browser errors` sem saída nos três cenários; não houve reload automático.
