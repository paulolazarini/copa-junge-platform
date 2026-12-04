# Concluídas — publicação verificada

20/10/2026. Autorização posterior liberou integração, projeção pública mínima e publicação, com a fila reservada. Checkout original sujo preservado. Não houve mudança em Stats, Pastola, Auth, regras de resultado/liquidação, saldo ou ledger.

- URL: https://www.copajunge.games/apostuca?season=COPA_JUNGE_7&area=completed
- Frontend verificado: `118996d24670679270c942ed493fdfe7a961e545`, Vercel `dpl_4PBiUkef4sAPTGEGqrrWNFciDRLm`, produção **READY**, status GitHub/Vercel **success**. Commits posteriores de documentação/evidência preservam os mesmos assets de UI.
- Banco: PostgreSQL **17.11**, migração `20261020143817_apostuca_completed_read`, aplicada antes do frontend. SHA256: `783419eb847585f5899f514d4056a6d8dd9461a19787b6937ad5b7518e598551`.
- SQL correspondente: `supabase/migrations/20261020143817_apostuca_completed_read.sql`. Candidato revisado e rollback permanecem em `supabase/drafts`; não reaplicar a migração existente.

## Escopo e recuperação

A única divulgação adicional é `result: null | {status:'final',outcome}` para os acordos já visíveis pelas RPCs existentes. Não amplia audiência, janela/limite, acesso a tabelas brutas, motivos, rascunhos ou disputas privadas. Nenhum resultado foi criado/confirmado/cancelado para QA; nenhuma notificação/email extra foi enviada.

Antes da aplicação foram guardadas, fora do Git e com modo0600, as definições recuperáveis dos quatro núcleos/wrappers afetados e o inventário de segurança. O arquivo é `apostuca-production-backup.json`, ao lado da worktree. Não contém sessões, tokens, secrets ou linhas de apostas; definições e fingerprints permanecem locais. Backup e rollback são para o escopo de leitura; nunca apagar/restaurar resultados ou ledger como rollback desta UI.

Comparação antes/depois: fingerprints de propostas, termos, resultados e ledger iguais; ACL/owner/config dos núcleos e definições/assinaturas dos wrappers públicos iguais; ACL/RLS e policies das tabelas iguais. O helper é invoker e EXECUTE continua negado para anon/authenticated. [Comprovante resumido](completed-production-verification.json).

Rollback foi testado em PostgreSQL18.6 WASM com reaplicação e preservação de dados/ACL/RLS. Não foi executado em produção. Procedimento: [contrato e rollback](CONCLUIDAS-LEITURA.md).

## Contratos e QA real

- Produção17.11: EXPLAIN somente leitura validou os operadores/joins do helper. Contratos reais sob SQL roles anon e authenticated passaram em transação read-only; helper/tabela bruta continuam privados, dados legíveis antigos preservados e projeção comparada com a fonte final.
- REST/PostgREST público: state/permalink200, 12 propostas com projeção, token inválido401, helper sem endpoint público. [Resumo sem dados pessoais](completed-production-rest.json).
- Não foi usada uma sessão JWT válida de usuário real sobre REST; isso permanece limite de cobertura. A role authenticated foi exercitada diretamente no banco, sem login/alteração de conta.
- Vencedor de ambos os lados, empate e anulação: testados nas fixtures e SQL sintéticos. Na verificação real não havia resultado público homologado; Concluídas corretamente vazia. Nenhuma aposta real foi homologada para fabricar evidência.
- Browser real convidado: deep link, vazio, aba em andamento, canceladas, teclado, voltar/avançar e seasonCJ7; 320/390/768/1280 sem overflow e zero violações axe no conteúdo principal. [Resumo](completed-production-browser.json). Capturas de produção registram somente a aba vazia, sem dados de apostas: `completed-production-screenshots/`.
- Sete assets, incluindo ícone Pastuca e módulos preservados da Pastola/agenda, correspondem ao código revisado. Stats e Pastola200 por HTTP. [Hashes/smoke](completed-production-assets.json). Esse smoke não equivale a revalidar as regras de Stats/Pastola; seus arquivos não foram alterados.
- Security Advisors consultado após DDL; nenhuma entrada menciona o helper novo. Alertas de outras áreas não foram alterados nem incluídos como escopo desta entrega.

## Limites e ação rejeitada

A tentativa local PostgreSQL16 falhou antes de iniciar por quotaIPC do macOS. Não foram mudadas configurações do Mac ou removidos segmentos desconhecidos. Houve 24 testes leves e 6 SQL/WASM aprovados, além dos contratos reais de leitura acima.

O revisor automático **negou** um ensaio transacional que substituiria temporariamente funções em produção e terminaria em rollback, por adquirir locks/DDL durante QA anunciado como somente leitura. Esse ensaio não foi executado nem repetido. Foi substituído por verificações read-only; a migração persistente explicitamente autorizada foi aplicada separadamente via MCP `apply_migration` e confirmou sucesso. Nenhuma operação ficou com resultado incerto.

Não houve scan de runtime logs do Vercel nem certificação de leitor de tela/CWV. As verificações cobrem transporte público, contratos de role, conteúdo estático e UI de leitura, com as limitações declaradas.
