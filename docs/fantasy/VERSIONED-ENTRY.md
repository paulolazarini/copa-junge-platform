# Entry point versionado da Pastola — candidato local

> Registro histórico da primeira mitigação, publicada posteriormente. O candidato atual amplia a proteção para o grafo ESM e callbacks tardios: consulte [`LIFECYCLE-ASSET-AUDIT.md`](LIFECYCLE-ASSET-AUDIT.md). Não interpretar a limitação desta versão histórica como garantia de correção dos eventos.

## Escopo e motivo

Candidato baseado em main `4a1aa3aa9a4f3dc305bfccf77f24e456f99fdc65`, sem publicação. G/H continuam com causa não confirmada: não houve acesso autenticado aos metadados dos eventos. O stack informado corresponde a código histórico que acessa preview removido; a combinação HTML atual/JS histórico foi reproduzida separadamente. Isso não identifica o asset realmente carregado pelos eventos.

O projeto é estático, sem package.json, build/CI de assets ou padrão existente de hash de JS. `/fantasy` e `/fantasy/(.*)` apontam no Vercel para `fantasy/index.html`. Não há outro HTML Fantasy nem import do controlador por módulos/serviços; `services/fantasy.js` é um serviço distinto. Não foi encontrado service worker no repositório. Os GETs públicos inspecionados usavam `Cache-Control: public, max-age=0, must-revalidate`; HIT/Age não provam asset antigo.

## Mudança mínima

`modules/fantasy.js` continua sendo a fonte. `scripts/prepare-fantasy-entry.mjs` calcula SHA256 dos bytes e gera uma cópia em `modules/fantasy-entry-<16hex>.js`. O HTML troca seu único script do controlador pela URL com hash. A primeira cópia é `fantasy-entry-ef03f902cd830b72.js`, byte a byte igual à fonte atual. O runtime, inclusive guard de montagem, não muda.

A cópia fica no mesmo diretório: seus imports relativos resolvem às mesmas URLs de antes, compartilhando a identidade de serviços e módulos com Jogadores e Ranking. Não há wrapper que importe o controlador legado, entrada adicional, reload automático, edição de cache global ou catch que esconda erros. Nenhum arquivo Apostuca é alterado.

## Fluxo de manutenção

Depois de editar a fonte do controlador:

```sh
node scripts/prepare-fantasy-entry.mjs
node scripts/prepare-fantasy-entry.mjs --check
node --test tests/fantasy-entry.test.mjs
```

Revisar e incluir juntos fonte, novo asset e HTML. O gerador escreve o asset antes de mudar o HTML e conserva assets anteriores; não remover os anteriores em atualização rotineira, pois HTML previamente cacheado pode apontar para eles. `--check` não escreve e falha se fonte, hash ou HTML estiverem inconsistentes. Os testes também executam essa verificação. Não há hook automático de build/CI introduzido: é um passo manual explícito da entrega, consistente com o repositório estático.

## Verificação local

Revisão independente: sem bloqueios. 48 testes passaram nas suítes entrypoint, ciclo de vida, countdown, selos, campinho, ranking, jogadores, view, controles e marca. Três testes novos cobrem bytes/entrada única/imports, aliases canônicos e mudança de fonte que exige nova URL, retém a anterior e mantém geração idempotente.

QA em fixture sintética, sem banco, conta real ou telemetria externa:

- URL legada `/modules/fantasy.js` foi preenchida com JS histórico, com header `public,max-age=31536000,immutable`. Leitura confirmou acesso ao preview removido nesse código.
- Na navegação seguinte, HTML carregou apenas `fantasy-entry-ef03f902cd830b72.js`. Cinco notas apareceram e houve uma única leitura inicial de `fantasy_state`.
- `/fantasy`, `/fantasy/`, `/fantasy/index`, `/fantasy/index.html` e `/fantasy/exemplo` receberam, pela simulação das mesmas regras de rewrite, o HTML canônico. Em cada documento observado: uma carga do controlador com hash, zero cargas do controlador legado. As regras Vercel também são verificadas pelo teste estático; não houve deploy para testar edge aliases reais deste candidato.
- Clique em Ranking: um evento `cj7:fantasy-area`, uma área visível. Nenhuma evidência de inicialização duplicada.
- Resposta de estado atrasada1800ms, saída e retorno: cinco notas recuperadas. Nenhuma exceção observada no navegador.

Fixture temporária usada: `/tmp/pastola-versioned-entry-fixture.mjs`, porta3198, com ledger de requests e resposta sintética. Sessão e servidor encerrados ao concluir. Os GETs da URL legada no ledger incluem apenas o preenchimento controlado, anterior à navegação Fantasy.

## Limites explícitos

A nova navegação que obtiver o HTML candidato solicita outra URL do controlador; bytes antigos cacheados sob `/modules/fantasy.js` não satisfazem essa URL. Uma aba já aberta não ganha código novo e não será recarregada. HTML antigo já cacheado também não é invalidado por este patch. Não há garantia de resolução de G/H.

Versiona somente o controlador, não todo o grafo de dependências. Dependências compartilhadas conservam suas URLs e revalidação padrão, evitando duplicar sessões/listeners. Não é snapshot atômico de toda aplicação; futura mudança incompatível nos imports exige coordenação própria. A cópia gerada acrescenta cerca de42KB não comprimidos ao repositório por versão alterada, com carregamento de apenas uma cópia em cada documento.

Publicação depende de coordenação com o parent e o pacote Apostuca local `57ced7ccf05b`. Nenhum SQL, push, deploy, credencial, dado real ou configuração de emails foi alterado neste candidato.
