# Apostuca — proposta de implementação isolada

> Concluídas e destaque do vencedor: [guia da aba](../abas/apostuca.md) e [publicação verificada](CONCLUIDAS-PUBLICACAO.md). Leitura mínima aplicada antes do frontend sob autorização posterior. O restante desta primeira proposta é histórico.

> **Atualização:** a revisão final com propostas livres, política confirmada de empate/cancelamento, correções e novos testes está em [REVIEW-FOLLOWUP.md](REVIEW-FOLLOWUP.md). Essa revisão prevalece sobre decisões pendentes descritas nesta primeira entrega.

Preparada a partir do commit `511b65d`, na branch `feature/apostuca-proposal` de `/tmp/simulador-cj-apostuca`. O checkout original de `/Users/paulolazarini/Desktop/simulador-cj` foi somente lido. Não inclui alterações de retratos, agenda/FACEIT, CSS compartilhado ou exclusões de `.maestri`.

## Comportamento entregue

- Rota `/apostuca`, adicionada pelo controlador compartilhado ao menu Comunidade em todos os headers. Contexto fixado em Copa Junge 7; selecionar CJ League leva ao Ranking da liga.
- Asset exato da Pastola: `/assets/pastuca.png`. Tokens e `.shell` canônicos; modal compartilhado de login/cadastro/recuperação existente.
- Apostas em aberto, Apostas em andamento e Meu histórico. Criador à esquerda; aceitante à direita; placeholder antes do acordo. Avatar Steam com alternativa por inicial.
- Criação, aceite revisado, contraproposta, recusa, retirada e cancelamento antes do acordo. Login só é solicitado ao tentar uma ação protegida. A listagem consulta atualizações a cada 30 segundos quando visível e sem formulário ou histórico em interação.
- Link em Minha conta para o histórico de Apostucas da conta autenticada. Quantidades pertencem aos termos do acordo; não são saldo nem patrimônio.
- No contrato `pastries-no-deposit-v1`, o criador recebe a quantidade base se ocorrer seu resultado. Se ocorrer o resultado escolhido para o aceitante, o criador entrega `base × odd` ao aceitante. Exemplo confirmado: recebe 2 se vencer; entrega 3 se perder, com odd 1,5. Não existe entrega antecipada.
- Criação, detalhes, contraproposta e revisão do aceite mostram ambos os resultados, quantidades, usernames e quem entrega para quem. A autoria de uma contraproposta nunca inverte os papéis.
- Quantidades finais precisam ser inteiras. O cálculo usa decimal exato em BigInt/NUMERIC; entradas que gerariam frações são rejeitadas, nunca arredondadas. Limites técnicos: base e quantidade final até 1.000.000, odds positivas até 1.000.000 com até seis casas decimais.

## Banco e segurança

`supabase/migrate-apostuca.sql` é uma proposta transacional **não aplicada em produção**. A CLI Supabase não está instalada neste ambiente; foi seguido o padrão de SQL preparado já usado em `supabase/migrate-*.sql`. Somente a suíte local aplica o SQL num PostgreSQL efêmero, com papéis e `auth.uid()`/`auth.jwt()` simulados. Não foi consultado ou alterado um projeto Supabase real, nem executado advisor remoto.

A abertura vem desativada (`settings.enabled=false`); não há configuração de produção nem confrontos reais incluídos. Confrontos precisam ser cadastrados por operação administrativa confiável, com início, fechamento estritamente anterior ao início e resultados explícitos. Não há RPC administrativa pública nem importador FACEIT.

As sete tabelas estão no schema privado `apostuca_private`, com RLS e sem privilégios diretos de leitura/escrita para `anon` e `authenticated`. Políticas de propriedade adicionam defesa em profundidade. Os dois endpoints públicos são funções `SECURITY INVOKER`; os núcleos privados usam `SECURITY DEFINER`, `search_path` vazio e privilégios de execução explícitos, conforme o padrão privado/público do Pick'em. A única leitura pública filtra e projeta os campos da comunidade, ocultando IDs de contas, chaves de idempotência e contrapropostas de terceiros. O histórico integral de eventos é visível aos participantes do acordo.

Todas as mutações obtêm o ator de `auth.uid()` e conferem sua existência e o tipo de conta. IDs de usuário submetidos pelo cliente são rejeitados, assim como campos desconhecidos. Metadados de perfil só compõem a apresentação; não autorizam ações. Snapshots preservam criador, autor da contraproposta, aceitante e confronto. Os prazos continuam vindo da agenda autoritativa para que uma correção de horário feche os aceites corretamente.

O bloqueio de linha na proposta serializa aceites, contrapropostas e cancelamentos. O relógio é conferido **depois** dos bloqueios, inclusive do confronto. Chaves de idempotência são únicas por ator; uma repetição retorna a mesma resposta e reutilização para termos diferentes falha. A interface mantém chaves pendentes no `sessionStorage` para repetir uma operação incerta com a mesma chave, inclusive após recarregar a aba. Eventos, termos originais, decisões e termos aceitos permanecem no banco; não há RPC de alteração ou liquidação de um acordo.

O feed público retorna até 200 propostas recentes, enquanto registros ligados à conta autenticada continuam incluídos. Antes de escalar o histórico para volumes grandes, considerar paginação própria; nenhuma medição de carga de produção foi executada.

## Resultados não resolvidos e decisões restantes

A semântica 2 × 1,5 = 3 foi confirmada e implementada. A política também foi confirmada: empate, incluindo MD2 1–1, e cancelamento ficam sem vencedor e sem obrigação de entrega. Empate não é oferecido como resultado vencedor. Proposta livre inconclusiva segue a mesma ausência de obrigação. Não existe declaração automática de resultado, entrega, pagamento ou liquidação.

Permanecem para futura autorização de lançamento: eventual encerramento manual do registro e operação da agenda. Nenhuma dessas decisões impede revisar o registro de propostas agora. Publicação, configuração de produção, cadastro real e migração remota continuam pendentes de autorização separada.

## Reprodução local

Requer Node, PostgreSQL 16 e `agent-browser`, já presentes na máquina. Não instalar dependências de frontend.

```sh
node --test tests/apostuca/*.test.mjs
PORT=4317 node dev-server.mjs
node tests/apostuca/dev-fixture.mjs
```

Abrir `http://127.0.0.1:4317/apostuca`. A fixture cria um PostgreSQL com socket Unix temporário, expõe apenas a API em loopback `127.0.0.1:4318` e escreve a configuração local ignorada pelo Git. Usar exclusivamente `alfa@example.invalid`, `beta@example.invalid` ou `gama@example.invalid`, com senha `synthetic-test-only`. Interromper a fixture remove o banco e o arquivo de configuração local.

A fixture é um adaptador de testes, não um servidor implantável: mapeia tokens sintéticos para papéis PostgreSQL. A validação adicional de JWT/refresh por GoTrue/PostgREST/Kong locais está no script `tests/apostuca/run-gateway.mjs`; ver a revisão complementar. A plataforma hospedada continua fora do escopo desta validação.

No sandbox, PostgreSQL e servidores loopback precisaram de permissão ampliada por memória compartilhada/listen. As execuções foram autorizadas; nenhuma operação foi negada pelo revisor automático. O navegador usou uma sessão isolada e bloqueio de requests HTTPS remotos na verificação automatizada.

Após criar uma proposta sintética como alfa, enviar contraproposta como beta e aceitar como alfa na UI, executar:

```sh
node tests/apostuca/browser-layout.mjs
```

O script espera a sessão isolada `apostuca-local` já aberta na fixture com usuário alfa autenticado; pode-se usar `APOSTUCA_BROWSER_SESSION` para outra sessão. Ele verifica os quatro tamanhos, ausência de overflow, margens, alvos de botão, identidades, axe-core, Tab/Escape e redirecionamento para a liga.

## Evidências verificadas

- 16 testes da feature passaram: cálculo, cliente e PostgreSQL real isolado (inclui subtestes de segurança/concorrência).
- 49 testes passaram na execução combinada de cliente/cálculo e regressões direcionadas de sessão, navegação, Pick'em, rotas e diretório. Somados aos 10 casos da suíte PostgreSQL, são 59 resultados de teste sem falha; o contador inclui o teste agrupador de banco.
- Banco: sem aceitar a própria proposta, injeção de IDs bloqueada, contraproposta privada, termos originais preservados, identidade e confronto preservados, recusa/retirada/cancelamento, dois aceitantes em corrida com um único vencedor, repetição concorrente idempotente e expiração enquanto aguarda bloqueio.
- Navegador: login compartilhado, criação sintética, contraproposta como segundo usuário, aceite pelo criador e mudança de aba verificadas manualmente. Papéis e textos conferidos nos resumos.
- `browser-evidence.json`: margens 40/24/12/12 px em 1280/768/390/320; nenhum scroll horizontal; botões da área com mínimo de 44 px; zero violações axe-core nos quatro tamanhos; foco contido no diálogo; Escape retorna ao botão de origem; CJ League abre Ranking no contexto `league`.
- Screenshots em `screenshots/`: aberto, criação, contraproposta, revisão de aceite e andamento. Arquivos `accepted-card-*` complementam as capturas mobile mostrando participantes e termos mais abaixo da dobra. As imagens contêm apenas usuários/confrontos sintéticos.
- `git diff --check` e sintaxe JavaScript aprovados. A medição local de Web Vitals retornou CLS 0 e TTFB 3,2 ms. LCP/FCP ficaram indisponíveis porque a sessão headless reportou `document.visibilityState=hidden`; o alvo de LCP < 2,5 s ainda precisa ser conferido em navegador visível/homologação. O gateway local Auth/GoTrue + PostgREST + Kong foi validado posteriormente: ver `REVIEW-FOLLOWUP.md` e `gateway-evidence.json`. Gateway hospedado e Core Web Vitals de produção não foram testados.

## Arquivos de integração

Compartilhados: `.gitignore`, `modules/portal-header.js`, `conta/index.html`, `vercel.json`. Não há edição de `styles/dashboard.css`, `modules/fantasy.js`, `modules/fantasy-view.js`, `scout.html` ou `scout/index.html`.

Novos: `apostuca/index.html`, `modules/apostuca.js`, `modules/apostuca-terms.mjs`, `services/apostuca.js`, `styles/apostuca.css`, `supabase/migrate-apostuca.sql`, `tests/apostuca/*` e este diretório de documentação/evidência. Ao integrar, preservar as alterações concorrentes existentes do projeto. Não publicar nem aplicar o SQL automaticamente.
