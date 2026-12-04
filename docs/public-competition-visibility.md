# Visibilidade pública da CJ League

`modules/competition-visibility.mjs` centraliza `CJ_LEAGUE_PUBLIC_ENABLED = false`. Para restaurar a liga, altere somente essa constante para `true`. Serviços, dados, mocks, IDs e telas existentes permanecem no repositório.

Enquanto desativada:

- O CSS compartilhado oculta os controles e seções da liga antes do boot. O módulo publica a flag no elemento `html`; a opção `true` restaura a apresentação original.
- Header e dashboard filtram temporadas da liga antes da seleção e carga. Links legados de ranking/destaques/global-stats, temporadas `SEASON_*` e aliases `view=ranking|clips|destaques` recebem contexto Copa Junge 7 sem perder parâmetros adicionais ou hash. A normalização é idempotente e também ocorre no retorno pelo histórico.
- A navegação entre Copas 1–7, seletor de edição, menu Outros, auth, sino, avatar e patrocinadores CJ7 continuam nos mesmos componentes.
- A página de partida não consulta mais a lista Season 2, nem inventa um ID de fallback. Partidas Copa são reconhecidas pela lista real da edição ou pelo arquivo de associações oficiais de streams. Respostas `mock_fallback` não são apresentadas nessa página.
- O perfil continua priorizando Scout CJ7; se esse arquivo falhar, não recorre ao endpoint Season 1 enquanto a liga estiver oculta.

Testes: `node --test tests/competition-visibility.test.mjs tests/portal-editions.test.mjs tests/portal-edition-popover.test.mjs tests/portal-menu-pointer.test.mjs tests/cj7-sponsors.test.mjs tests/account-signout.test.mjs tests/notifications/client-model.test.mjs`.
