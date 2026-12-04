# Hub CJ6

Última revisão: 20/10/2026. Base de código consultada: `5ee568c`. Superfície: `/?tab=cj6`.

## Propósito

Consultar a edição CJ6 com proveniência explícita.

## Regras de produto confirmadas

Sem fonte oficial verificável, não atribuir elenco, chaveamento, placar, campeão ou vice. Previews de UX são permitidos apenas com banner explícito de dados mockados.

## Comportamento implementado na base consultada

cj6-hub diferencia network, cache de network, fallback e pending_source; conteúdo sem origem aceita é ocultado ou identificado como preview. O inventário canônico de ausências está em DADOS_PENDENTES.

Presença no código não comprova publicação nem estado atual do servidor.

## Fontes e referências canônicas

- [modules/cj6-hub.js](../../modules/cj6-hub.js)
- [DADOS_PENDENTES.md](../../DADOS_PENDENTES.md)
- [services/api.js](../../services/api.js)
- [services/copa-history.js](../../services/copa-history.js)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Consultar DADOS_PENDENTES e identificar o campo que se pretende atualizar.
2. Obter fonte oficial CJ6 e comprovar correspondência de IDs e edição.
3. Validar proveniência e substituir somente o escopo comprovado pelo fluxo responsável.
4. Atualizar o inventário de pendências e revisar previews e dados reais separadamente.

## Validações

Testar ausência, mock_fallback, pending_source e cache sem origem comprovada; HTTP 200 não certifica o corpo nem relação com o torneio.

## Isolamento

Nunca completar CJ6 com elenco CJ7, exemplos de API ou estatísticas individuais sem vínculo oficial.

## Estados ausentes e pendências

As lacunas registradas são históricas; esta revisão não fez novas consultas ao torneio. Resolver por evidência, não por inferência de assets.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
