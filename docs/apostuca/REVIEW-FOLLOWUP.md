# Revisão complementar — propostas livres e política confirmada

## Entrega e autorização

Continuação isolada de `99a86cc`, na mesma branch `feature/apostuca-proposal` em `/tmp/simulador-cj-apostuca`. Nenhuma escrita no checkout original, produção, push, publicação, aposta real ou uso da conta real mencionada no chat. Toda ação foi contra usuários `teste_alfa`/`teste_beta` no PostgreSQL efêmero.

## Escopo final implementado

- Tipo **Confronto**: agenda administrativa, dois resultados de vitória, fechamento anterior à partida. Empate não aparece como resultado vencedor nem é aceito via RPC.
- Tipo **Proposta livre**: não exige `match_id`. Enunciado obrigatório de 10–280 caracteres, critério verificável de 10–1000, prazo próprio obrigatório e contexto/rodada opcional de até 80. O backend permite um confronto de referência opcional; esse vínculo não substitui o prazo livre.
- Exemplo sintético: “Caiosergio será MVP da rodada 2”. O critério precisa dizer como confirmar ou não o enunciado. Não existe consulta automática, declaração de MVP ou liquidação.
- Criador recebe a base quando seu resultado/enunciado vence; entrega base × odd quando vence o outro lado. Quantidades finais inteiras, cálculo decimal exato e nenhuma entrega antecipada.
- Empate de confronto, incluindo MD2 1–1, e cancelamento: **sem vencedor e sem obrigação de entrega**. Em proposta livre, critério inconclusivo também significa ausência de vencedor/obrigação.
- Contrapropostas livres podem revisar enunciado, critério, contexto, quantidades e prazo. O prazo pode ser mantido ou antecipado, sem prorrogar o encerramento original. O original permanece intacto. O aceite seleciona uma versão exata; ator de contraproposta não se torna criador.
- Texto/critério/prazo, política de exceção e contrato ficam nos termos imutáveis `pastries-no-deposit-v3` / `draw-cancel-or-inconclusive-no-obligation-v1`. Modificação após aceite é bloqueada.
- Criador permanece à esquerda, aceitante à direita. Asset reutilizado sem alterações: `/assets/pastuca.png`, o mesmo da Pastola. Histórico ligado à conta via `/conta` → `/apostuca?area=mine`.

## Impacto na migração

O SQL preparado `supabase/migrate-apostuca.sql` agora contém tipo da proposta, `match_id` opcional, prazo independente, enunciado/critério/contexto e política/versionamento dos termos. Mantém sete tabelas privadas, RLS, nenhuma escrita direta para API e os dois wrappers públicos `SECURITY INVOKER`. O ator continua vindo de `auth.uid()`, com rejeição de campos de identidade submetidos.

É uma migração inicial, ainda não aplicada remotamente. Substitui a versão entregue em `99a86cc`; para um banco de testes efêmero que já usou a versão antiga, recriar a fixture. Não executar novamente em banco existente ou de produção. Abertura permanece desativada por padrão e nenhum confronto real é incluído.

## Achados corrigidos na revisão

1. O refresh compartilhado usava o projeto padrão mesmo quando o cliente recebia outra configuração. `sessionFetch` aceita agora configuração opcional, e Apostuca/Fantasy a encaminham. Clientes existentes sem esse parâmetro mantêm o comportamento anterior. Testes verificam renovação antecipada, 401 com replay do mesmo corpo/chave e token de refresh revogado, sempre no endpoint configurado.
2. O ambiente é resolvido antes da inicialização do header/monitor de sessão. Uma navegação local sem configuração não cai automaticamente no Supabase de produção. O cliente também rejeita requisições fora da origem configurada.
3. Um evento `close` atrasado podia zerar a ação de um diálogo já reaberto. O handler agora ignora o evento enquanto o diálogo estiver aberto. Renovação da mesma identidade também preserva o formulário; troca de conta continua limpando os dados anteriores.
4. Foco por Tab/Shift+Tab inclui `textarea`; Escape retorna ao controle de origem. Textarea herda a tipografia da UI, e botões desabilitados têm indicação visual.

Arquivos compartilhados adicionais, além da entrega inicial: `services/auth-session.js` (parâmetro opcional e dois encaminhamentos) e `services/fantasy.js` (um encaminhamento de configuração). Nenhuma edição no CSS global nem nos módulos de retratos.

## Validação concluída

- **29 resultados de teste da feature passaram**, com PostgreSQL 16 real e efêmero, papéis/API simulados e cliente HTTP mockado.
- **53 resultados passaram** na execução combinada de cliente/cálculo e regressões de sessão, Fantasy client, navegação, Pick'em, rotas e diretório.
- Novos casos incluem MD2 1–1/cancelamento não selecionáveis, política imutável, RLS exercitado com SELECT temporariamente concedido e revertido, perfil público limitado a username/avatar, corridas cancelamento × aceite, contraproposta × cancelamento, aceite × recusa, dois termos aceitos em corrida, proposta livre sem partida, prazo independente, texto modificado por contraproposta, bloqueio após aceite e entradas de HTML/SQL preservadas como dados.
- Navegador: criação livre, critério/prazo, contraproposta textual, revisão e aceite pelo criador passaram com usuários sintéticos. Os originais continuam no histórico.
- `browser-evidence.json` foi atualizado com o acordo livre. Em 1280/768/390/320: margens 40/24/12/12 px, sem overflow, botões da área com pelo menos 44 px e zero violações/incompletudes axe-core na área principal. Tab/Escape e troca para Ranking da CJ League passaram. O formulário livre foi verificado também quanto a textarea, prazo obrigatório, ausência de confronto obrigatório e ciclo de foco.
- Auditoria do diálogo livre: zero violações, com checagens de contraste incompletas no select compartilhado (chevron de fundo) e texto parcialmente fora da área visível do diálogo. Tokens e texto foram conferidos visualmente; não se afirma auditoria automatizada completa do diálogo.
- Janela Chrome **visível**: LCP 268 ms, FCP 268 ms e CLS 0,003159 na página local com a proposta livre renderizada. Uma amostra anterior retornou LCP 1084 ms e CLS 0. São medidas locais; não se afirma desempenho de produção.

## Gateway Supabase: validado em stack local descartável

O Docker Desktop 4.49.0 já estava instalado e foi aberto normalmente, sem instalação, prompt ou alteração de configuração de segurança/rede do host. As imagens necessárias estavam em cache; nenhuma imagem foi baixada.

`node tests/apostuca/run-gateway.mjs` monta somente o núcleo necessário: PostgreSQL 16, GoTrue v2.197.0, PostgREST 16.4 e Kong 2.8.1. O banco usa tmpfs, credenciais de teste geradas internamente e descartadas, rede interna do projeto para banco/Auth/REST e uma rede temporária adicional apenas para o gateway publicar `127.0.0.1:54371`. Nada fica acessível em interfaces públicas.

Os sete cenários passaram contra HTTP real:

1. Cadastro e login por senha pelo GoTrue, somente com identidades sintéticas.
2. Convidado sem permissão de mutação, identidade submetida rejeitada e impossibilidade de aceitar a própria proposta.
3. PostgREST rejeita assinatura alterada e JWT expirado. O caso de expiração usa um token deliberadamente expirado, assinado com a chave descartável deste teste; não usa chave de produção.
4. Replay da mesma chave retorna a mesma resposta; mudar termos com a mesma chave falha e texto aceito não pode ser alterado.
5. Dois aceitantes autenticados em corrida produzem um único aceite e evento de auditoria.
6. Schema privado e `auth.users` não são expostos no REST. A projeção pública mostra somente username/avatar e não inclui IDs de contas nem emails.
7. O cliente recupera a sessão via refresh real do GoTrue no ambiente configurado. Logout remove a sessão local e o refresh revogado deixa de funcionar.

`gateway-evidence.json` registra versões, cenários e limites. O script limpa containers, redes próprias, banco e arquivos com credenciais ao terminar; a limpeza foi confirmada e não há container Docker de teste restante. Não altera a configuração local da UI existente e não cria acesso persistente a conta real. O Docker Desktop permanece aberto.

O bootstrap fornece os helpers canônicos `auth.uid()`/`auth.jwt()` compatíveis com os claims JSON do PostgREST, após as migrações do GoTrue. Trata-se de validação local do núcleo Auth/REST/gateway; não equivale a ensaio de toda a plataforma hospedada, nem autoriza migração/publicação em produção.

## Library: envio autorizado e concluído

Foi solicitado salvar três screenshots sintéticos via helper oficial da Library. A primeira tentativa falhou em tools/list por DNS; a segunda, com rede autorizada, falhou por TLS antes de preparar uploads. O Python não possuía CA padrão encontrado; foi proposta configuração do bundle confiável existente `/etc/ssl/cert.pem`, mantendo verificação TLS.

Essa execução foi **negada pela revisão automática antes de iniciar**:

> A ação envia três screenshots do projeto para um destino externo não verificado; embora os dados sejam sintéticos, o conteúdo visual interno e seus derivados não têm destino explicitamente autorizado pelo usuário.

Depois dessa negação, nenhuma operação foi repetida até receber autorização explícita do usuário para enviar as três capturas fictícias do Mac à Biblioteca do ChatGPT. Com essa autorização, o envio foi permitido. O helper preparado informou indisponibilidade de `prepare_uploads` antes de reservar qualquer upload; os três arquivos novos foram então salvos em um único lote pelo fluxo suportado de criação de arquivos locais, sem duplicação. Os três resultados foram confirmados e a identidade Library foi persistida nos arquivos locais.

Foram enviados somente `free-counter-1280.png`, `free-accept-1280.png` e `accepted-card-390.png`, todos com usuários/confrontos fictícios. Código, patches, credenciais e outros arquivos não foram enviados. Não há ação pendente ou resultado incerto. IDs e legendas estão no manifesto privado de entrega `apostuca-delivery/library-images.json`, fora do repositório; os IDs serão devolvidos ao parent.
