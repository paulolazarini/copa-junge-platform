# Ranking — identidade e destaque visual

## Frontend independente

Destaque dos ocupantes das posições canônicas 1–3, em intensidades decrescentes (inclusive posições compartilhadas por empate), independentemente da ordenação escolhida; posições, empates, pontuações e modo parcial/homologado continuam vindo do servidor. Não representa premiação. Nome e marcador de identidade aparecem no mesmo grupo horizontal: 32px no desktop, 24px no mobile, iniciais em superfície neutra e espaço reservado sem deslocar colunas.

O contrato público anterior não retornava avatar. A projeção mínima aprovada acrescenta `avatar_url` nullable; o componente mantém **iniciais** quando não houver foto pública válida. Rejeita URL fora do CDN Steam HTTPS, credenciais, query, fragmento, porta não padrão e formatos não raster. Imagem decorativa, lazy, referrer-policy no-referrer e fallback de iniciais em caso de erro. Nenhuma consulta ao perfil privado do visitante ou cruzamento de nick com atletas.

## Fontes inspecionadas e necessidade de mudança

- `services/fantasy-public.js` e `fantasy_private.partial_ranking()`: nove campos públicos por participante, sem avatar.
- `modules/fantasy.js`/`modules/account.js`: foto de Meu time vem de `user_metadata.steam_avatar_url` da sessão do próprio usuário. Isso não é um diretório público de participantes.
- `apostuca_private.identity_snapshot(uuid)`: grava username/avatar em contextos de propostas da Apostuca, helper privado sem EXECUTE de cliente. Essa exposição contextual não equivale à permissão para consultar avatar de todos os participantes Pastola. Não foi consumida como lookup alternativo.

## Escopo mínimo aprovado

Adicionar exclusivamente `avatar_url: string | null` à linha pública de `fantasy_public_ranking()`, preservando os nove campos existentes. A migração `20261019195654_fantasy_ranking_public_avatar.sql`, revisada independentemente, projeta somente a URL Steam de `auth.users.raw_user_meta_data->>'steam_avatar_url'`, ligada por `fantasy_teams.user_id` **no servidor**. Não retornar email, user_id, SteamID, metadata integral, URLs de perfil, storage privado, credenciais ou escolhas. Não conceder SELECT em auth.users, não alterar RLS das tabelas e não aceitar ID de outro usuário como argumento.

Sanitizar no servidor para CDN Steam HTTPS e imagem raster sem query/fragmento/credenciais/porta não padrão; qualquer valor fora da allowlist vira null. Metadata é editável pelo usuário: URL nunca participa de autorização. O helper permanece privado, com search_path vazio e wrapper público de leitura. Não usar um lookup genérico arbitrário por UUID. Se o usuário não tiver foto Steam válida, manter iniciais.

A projeção pública foi autorizada explicitamente. A migração foi criada e validada em PostgreSQL descartável, inclusive reaplicação e troca de nick; aplicada em produção pelo MCP oficial como versão `20261019200249` em 19/10/2026. O payload mantém 34 participantes, quatro fotos públicas válidas e os demais com iniciais. A remoção de `avatar_url` reproduz o hash anterior do ranking (`a18cbb14933639b0347019e207ec0816`), ignorando apenas `server_now`. Hashes de rodadas, preços, scores e times permaneceram iguais. Advisor sem novos alertas; achados anteriores de Pick’em, rls_auto_enable e proteção de senhas seguem fora deste escopo. Somente a URL pública sanitizada é exposta.

## Validação e rollback

Testar payload mínimo, URL válida/nula/maliciosa, ausência de acesso a metadata, RLS/grants/search_path e invariância de resultados/posições. No frontend: top3 por modo exibido, empate e ausência de projeção; nomes longos/acentos; imagens carregadas/falhas; teclado; 320/390/820/1440px. Fotos reais dependem da aplicação da projeção aprovada. Rollback frontend reverte somente o commit desta melhoria; não altera snapshots ou dados oficiais.

## Ordenação e remoção de duplicação

Cabeçalhos de Posição, Time, Pontos e Patrimônio são botões nativos, com aria-sort e chevron discreto. Padrão: posição canônica ascendente. Clique alterna ascendente/descendente; números são numéricos, nomes usam pt-BR e ausências ficam após números válidos nos dois sentidos. Empates usam posição canônica e nome estável. Atualização e troca de modo preservam a escolha do usuário; “Ordem do ranking” restaura o padrão. Nenhuma linha é renumerada e ordenação alternativa não transfere destaque a outros participantes.

A imagem Library `libfile_14836ed27bcc8191a64fa8dfe21cf78e` foi inspecionada e confirmou o bloco global antigo “Prévia da rodada”. A seção, tag script de bootstrap e referência de navegação foram retiradas; a inicialização automática no módulo compartilhado foi removida. A fonte JSON, buildRoundPreview, aba Jogadores e resumo privado permanecem. O aviso de apuração parcial do Ranking continua visível.
