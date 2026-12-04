# Auditoria dos alertas históricos de UI — 20/10/2026

Base inspecionada: `a66e0b4bd0062a23ee283629b68b22d6a67ed92b`.
Branch candidata: `fix/ui-sentry-reliability`. Escopo: código atual, histórico Git e alertas fornecidos na tarefa. Não houve consulta autenticada ao Sentry nem alteração de status de issues. Esta auditoria não determina atividade atual, volume de usuários afetados ou ausência de novos erros.

## Matriz de evidências

| Família / issues | Evento fornecido | Classificação e evidência | Ação |
| --- | --- | --- | --- |
| B — `7798343952` | 18/10 05:37:32 UTC, `/player`, `URL is not a constructor`, onclick linha 39:381 | **Caminho corrigido anteriormente.** `b1000cb:player/index.html` contém o onclick de Entrar com `new URL` na linha 39. `971546d`, ancestral da base atual, remove esse onclick e conecta `player-auth.js`. O teste existente impede seu retorno. Não foi estabelecido por que `URL` não era construtor no runtime do evento. | Preservar a correção; nenhuma alteração nos módulos Auth. |
| 1/3/6 — `7788926365`, `7790060971`, `7790392263` | 12/10 23:42:57 local; 13/10 14:12:28 produção; 13/10 17:04:42 Vercel. `Invalid URL` / `undefined is not a valid URL`, dashboard `Array.find` | **Falha atual reproduzida da mesma família.** `portal-header.js` cria o botão Times com `data-portal-tab` e sem `href`. O binding amplo do dashboard também o seleciona; com temporadas carregadas, `new URL(link.href)` recebe `undefined` dentro de `find`. Execução independente do handler real em VM reproduziu `TypeError Invalid URL`; a âncora equivalente funcionou. Isso não demonstra que os três eventos históricos tiveram exatamente esse gatilho. | Restringir o binding a `a[data-portal-tab][href]`; extrair a temporada da URL uma vez. O botão continua sob o handler do menu compartilhado. |
| 2/8 — `7789215730`, `7792847414` | 13/10 03:53:46 `/fantasy`, `Skipping view transition because skipTransition() was called`; 14/10 20:05:30 `/historico`, `InvalidStateError ... ViewTransition opt-in disabled` | **Inconclusivo.** Há opt-in CSS `@view-transition` em algumas páginas atuais, incluindo Fantasy. Não foi encontrado código de aplicação que chame `startViewTransition`, `skipTransition` ou possua suas promises; tampouco um router JavaScript compartilhado com esse fluxo. `/historico` não contém esse opt-in. CSS e mensagens isoladas não identificam o produtor da rejeição nem provam a causa dos eventos. | Nenhuma supressão global, filtro por mensagem ou alteração da frente Fantasy. Obter evento completo com URL do script, stack, navegador/versão e release, e reproduzir no navegador antes de corrigir o proprietário da promise. |
| 4 — `7790107327` | 13/10 14:36:05 `/painel`, `Unexpected token else`, linha 1136:5 | **Correção anterior comprovada e rota removida.** `15b582b:painel/index.html` tem `else` excedente na linha 1136; parse dos scripts inline falha nesse commit e em `4fffc42`. `b4e7fce` remove explicitamente o bloco excedente e passa no parse. `4426b26` remove os arquivos de painel e seus rewrites. Ambos são ancestrais da base atual, cujo `vercel.json` não encaminha `/painel`. | Não recriar a rota retirada nem modificar páginas atuais por associação de nome. |
| 5 — `7790319678` | 13/10 16:25:17 `/`, `this.o.at is not a function`, frames em `web-vitals.js` | **Inconclusivo.** Não existe `web-vitals.js` no código de aplicação inspecionado. As páginas atuais fixam o bundle Sentry tracing em `11.7.0` com SRI; isso não identifica a origem, versão ou objeto `this.o` do evento histórico. `services/sentry-init.js` não chama `.at` e não foi demonstrado que causou o erro. | Preservar tracing, amostragem e sanitização existentes. Obter URL/conteúdo exatos do script do evento, sourcemap, release e user agent para avaliar incompatibilidade. Não adicionar polyfill ou desativar telemetria sem evidência. |

As datas/horas acima são as fornecidas; somente B veio explicitamente em UTC. Datas e ancestralidade não substituem identificação do release que produziu cada evento.

## Alteração e testes

`dashboard.js` passa a escutar apenas âncoras com endereço. Os metadados e o comportamento do botão Times no header permanecem sob responsabilidade de `initializeMenus`. Os links, incluindo “Todos os times”, continuam selecionando a temporada antes de ativar a aba; cliques modificados mantêm a navegação nativa. Não há mudança visual ou de tokens.

`tests/dashboard-navigation.test.mjs` executa o binding extraído do arquivo real em VM e cobre botão sem endereço, navegação por âncora, mudança de temporada, temporada atual/desconhecida, draft/community e cliques modificados. Antes da alteração: **1 falha, 4 passam**; depois: **5 passam**.

Validação direcionada: **19/19 testes passaram**, incluindo navegação, visibilidade de competição, edições, menu por ponteiro e conexão existente da autenticação do diretório. Parse de módulo de `dashboard.js` e `git diff --check` passaram.

```sh
node --test tests/dashboard-navigation.test.mjs tests/portal-*.test.mjs tests/competition-visibility.test.mjs tests/player-auth-wiring.test.mjs
node --check --input-type=module < dashboard.js
git diff --check
```

Revisão independente read-only: `sentry_independent_review`, sem achados bloqueantes; repetiu os oito testes de navegação/menu/player e confirmou o histórico das famílias B e 4. Stubs de VM não validam DOM real, foco, teclado, renderização ou integração com o SDK remoto.

### Complemento: testes sintéticos solicitados

`tests/sentry-ui-bootstrap.test.mjs` executa o bootstrap local real com `Array.prototype.at` removido no contexto isolado. O SDK é um test double mínimo que captura as opções de `init` e a solicitação da integração de tracing; o SDK remoto não é executado. Os quatro testes passaram; o conjunto direcionado ampliado passou **23/23**:

```sh
node --test tests/dashboard-navigation.test.mjs tests/sentry-ui-bootstrap.test.mjs tests/portal-*.test.mjs tests/competition-visibility.test.mjs tests/player-auth-wiring.test.mjs
```

- O bootstrap local inicializa a configuração de tracing com a amostragem existente, sem precisar de `Array.at`; os hooks de sanitização de evento, breadcrumb e span também funcionam nesse contexto. Isso não prova compatibilidade do SDK nem explica qual objeto era `this.o` no evento histórico.
- Eventos sintéticos com as mensagens históricas de transição atravessam `beforeSend` sem serem descartados. Erros comuns e a mensagem `this.o.at is not a function` também são preservados. Nenhuma falha foi ocultada e nenhuma métrica foi desativada.
- O teste de transição chama o hook com eventos sintéticos; não implementa uma transição, não reproduz uma promise nativa rejeitada e não comprova captura pelo SDK. Sem identificar o proprietário da promise, o rótulo “abort esperado” não pode ser estabelecido apenas pela mensagem.

Assim, **2/8 continuam inconclusivos por falta de reprodução nativa e de identificação do script/runtime original**; o navegador autorizado segue indisponível. **5 continua inconclusivo por falta do artefato/versão e runtime do evento, e de reprodução com o SDK real**; a leitura do bundle atual também não foi concluída por falha de acesso descrita abaixo. Esses limites são distintos da execução bem-sucedida do bootstrap local em VM.

A revisão independente também aprovou este complemento sem bloqueantes, repetindo **4/4** testes novos e confirmando os limites acima. O commit original da correção do dashboard permanece separado do complemento de testes/documentação.

## Bloqueios e limites

- **Navegador local:** o preflight anterior do agent-browser foi negado antes da navegação: `Socket directory '/Users/paulolazarini/.agent-browser' is not writable: Operation not permitted (os error 1)`. Não houve nova tentativa, troca de socket, mecanismo ou permissões nesta tarefa. O caminho oficial alternativo exige ferramenta Node REPL `js`, indisponível no catálogo desta sessão. Estado: validação real pendente; nenhuma captura visual nova.
- **Artefato externo:** leitura de `https://browser.sentry-cdn.com/11.7.0/bundle.tracing.min.js` por curl falhou na resolução DNS; nenhuma resposta HTTP/conteúdo foi obtido. Leitura pela ferramenta web também indisponível. Estado: download não concluído, não foi usado para atribuir causa. Mesmo seu sucesso não provaria a versão carregada pelo evento histórico.
- **Observabilidade:** os emails históricos não fornecem release, stack completa/URL de script e user agent suficientes para as famílias inconclusivas. Não se consultou a API Sentry nem se inferiu atividade atual.

## Integração e próximos passos

Sem migração, SQL, mudança de permissões ou credenciais. Sem push, deploy, envio de notificações ou fechamento de issues. Arquivos de Auth, Fantasy/Pastola, dados oficiais e configuração de telemetria não foram editados.

O risco residual da alteração é a integração da seleção de aba com o menu compartilhado no DOM real. Quando o navegador autorizado estiver disponível, validar abertura de Times por toque/teclado, “Todos os times”, troca de temporada e Ctrl/Cmd+clique. Para as famílias 2/8 e 5, continuar a partir dos eventos completos e artefatos correspondentes, sem atribuição especulativa a CSS, extensão ou SDK.
