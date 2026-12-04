# Fotos no autosuggest de convites

A busca já retorna `avatar` público. Este ajuste somente de frontend reaproveita esse campo e a validação de URL existente; não consulta Auth nem email e não altera SQL, identidade, seleção ou exclusividade.

Cada resultado mostra foto à esquerda, em círculo de28px. Foto ausente, URL inválida ou erro de carregamento usa as duas primeiras letras do username em maiúsculas no mesmo espaço. Avatar é decorativo (`aria-hidden`, imagem com alt vazio); o username continua dando nome acessível à opção. Classes/tokens existentes preservam contraste, foco ciano e alvo de toque46px.

Validação:11 testes leves passaram. Fixture estática de usuários sintéticos em loopback, sem PostgreSQL ou comandos de proposta, cobriu foto válida (avatar público padrão Steam), ausência, URL inválida e imagem quebrada. Setas/Enter preservam seleção da identidade exata; Escape fecha a lista antes do modal e devolve foco. Capturas320/390/768/1280 sem overflow, zero erros JavaScript e zero violações ou verificações inconclusivas na área do picker. Inspeção visual mobile/desktop confirmou alinhamento. Não houve teste com leitor de tela real.

Reproduzir: servidor `PORT=4357 node dev-server.mjs`; fixture `APOSTUCA_AVATAR_TEST=1 node tests/apostuca/offer-choice-ui-fixture.mjs`; teste `node tests/apostuca/invite-avatars-browser.mjs`. Encerrar ambos com Ctrl+C remove a configuração local. Evidências: `invite-avatar-browser-evidence.json` e `invite-avatar-screenshots/`.
