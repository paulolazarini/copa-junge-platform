# Complemento de demos da CJ7 — contrato de integração

Preparação inicial a partir de `64b06586fa87e32fa5cdd6e1e1a701e9e0575026`, rebaseada sobre AuthOTP publicado `447b552ec88bb18e747482a2c03e1e70969b9fbf`, em `feat/stats-demo-supplements`. O snapshot local contém agora o candidato completo validado dos seis mapas R1, mais o contador engine em fonte/campo próprios, sem publicação. O checkpoint anterior de quatro mapas permanece recuperável no Git; a coordenação ainda não autorizou a release.

## Plano de arquivos e dependências

| Arquivo | Responsabilidade |
| --- | --- |
| `services/cj7-demo-stats.mjs` | Contrato normalizado, validação, whitelist oficial, comparação de fontes, upsert idempotente e cobertura por jogador/recorte. Não lê `.dem`. |
| `scripts/import-cj7-demo-stats.mjs` | Consome JSON da frente de extração/validação e produz candidato explicitamente indicado por `--output`. Pode combinar importação com `--existing`. |
| `data/cj7-demo-stats.json` | Snapshot de eventos/dano/duelos: seis mapas validados, integrado somente na branch local. Nunca mesclar suas métricas ao snapshot FACEIT. |
| `services/cj7-demo-engine-flashes.mjs`, `data/cj7-demo-engine-flashes.json` | Suplemento separado do contador engine, com validação própria, joins/proveniência do mesmo mapa e cobertura por jogador. |
| `modules/cj7-demo-stats-view.mjs` | Renderer puro do complemento, head-to-head por mapa, fonte e divergências. |
| `modules/cj7-stats.js` | Habilita primeiro a Stats FACEIT; carrega/valida o complemento em segundo plano e atualiza só suas seções, em Times e Tabela. Preserva filtros, expansões FACEIT, foco e ordenação atuais. |
| `styles/cj7-stats.css` | Layout local do complemento com tokens atuais, disclosure compartilhado e região de tabela nomeada com rolagem local. |
| `tests/cj7-demo-*.test.mjs`, `tests/fixtures/cj7-demo-synthetic.mjs` | Testes de contrato com fixtures sintéticas e integração com o artefato real; não importados pela aplicação. |

Fluxo: extração/validação externa → JSON normalizado → importador de complemento → snapshot demo → serviço somente-leitura + registro FACEIT → expansão Stats. O módulo de demo importa somente a constante da edição do serviço Stats; nenhum caminho leva a serviços de fantasy, notas, preços, snapshots de mercado ou homologação. Não há SQL, migração, acesso a credenciais, scraping no navegador ou nova dependência instalada.

## Schema normalizado v1

Os IDs Steam são **strings de 17 dígitos**; não converter em Number. `matchId` é o ID da sala FACEIT, não o nome do arquivo. O mapa precisa coincidir em **índice 1-based e nome `de_*`** com o snapshot FACEIT da mesma edição. A chave é `edition + matchId + mapIndex + map`; cada observação usa também `steamId64`. Nome/alias não participa do join.

```ts
type DemoStats = {
  schemaVersion: 1;
  edition: 'COPA_JUNGE_7';
  source: 'demo';
  updatedAt: string | null; // timestamp ISO; null somente no manifesto vazio
  maps: DemoMap[];
};
type Count = number | null; // inteiro seguro não negativo ou indisponível
type DemoMap = {
  matchId: string;
  mapIndex: number;
  map: string;
  round: number;
  validation: 'validated'; // atestado externo, não inferido pelo cliente
  definitions: {
    enemiesFlashed: 'enemy-flash-victim-events';
    utilityDamage: 'enemy-health-damage-he-molotov-incendiary';
    headToHead: 'enemy-kills-no-teamkills-no-suicides';
    blindThresholdSeconds: number; // explícito e igual entre mapas agregados
  };
  provenance: {
    demoSha256: string; // 64 hex minúsculos, calculado pela frente de extração
    parser: string;
    parserVersion: string;
    extractedAt: string;
    validatedAt: string;
  };
  players: {
    steamId64: string;
    enemiesFlashed: Count;
    utilityDamage: Count;
    reference?: {kills?: Count; deaths?: Count; assists?: Count};
    headToHead: null | {
      opponentSteamId64: string;
      kills: Count;
      deaths: Count;
    }[];
  }[];
};
```

As definições acima são o **contrato da camada Stats** usado pelo candidato validado. O contador engine tem definição e validação próprias descritas ao final; outros campos exigem revisão antes de qualquer integração. Não renomear resultados incompatíveis para passar na validação. A frente de extração deve confirmar como obteve contagens, filtrou adversários e aplicou o limiar; se fornecer outra definição, adaptar/revisar explicitamente antes de integrar. `validation: 'validated'` e o formato de um hash não provam, por si só, a integridade física do arquivo: conferência dos hashes e revisão dos resultados ficam na etapa externa.

- **Inimigos cegados:** ocorrências de cegamento de adversários com duração maior que `blindThresholdSeconds`, não jogadores únicos nem assistências de flash. Repetições contam ocorrências. Limiar diferente entre mapas é rejeitado para impedir soma de definições distintas.
- **Utility damage:** total de dano à vida em HP por HE, molotov e incendiária contra adversários, excluindo dano à armadura, ao próprio jogador e a aliados. Não derivar de ADR geral. Confirmar na extração o tratamento de dano excedente à vida restante antes de aceitar este contrato.
- **Head-to-head:** kills e deaths do jogador frente a cada adversário, sem teamkills/suicídios. Uma dupla é orientada: A.kills(B) deve coincidir com B.deaths(A) quando ambos os lados informam o valor. Não é duelo de abertura ou métrica de vantagem tática.
- **Reference:** K/D/A da demo são somente evidência de reconciliação. Diferenças frente à FACEIT geram `conflicts: [{metric,faceit,demo}]` na saída normalizada e aviso na UI; não sobrescrevem os valores FACEIT. Rating, ADR e outras propriedades inesperadas não são propagadas pelo normalizador.

## Roster, ausência e completude

O normalizador usa os 30 oficiais do snapshot Stats existente. Os oficiais presentes na demo precisam coincidir exatamente com os oficiais que participaram daquele mapa FACEIT. Um registro de Junge em mapa sem sua participação é rejeitado; não se transfere observação de complete ao titular. Os aliases de rogeriN/L1TTLE não alteram sua identidade Steam.

A extração pode fornecer participantes completos para validação. A saída pública remove todos os participantes fora do roster e também seus IDs dos duelos, sem publicar nicknames vindos da demo. QGZERA não entra na lista pública. `excludedPlayers` informa apenas a quantidade omitida e é preservado em reimportações normalizadas.

Quando `headToHead` for uma lista, deve conter todos os adversários oficiais daquele mapa, com `null` nos valores indisponíveis. Ausência de toda a medição usa `headToHead: null`. O normalizador rejeita pares duplicados, contra si/aliados, listas incompletas e valores recíprocos conflitantes. Os duelos contra completes são omitidos; por isso a tabela de adversários oficiais pode não somar às kills/deaths totais.

Zero de uma medição é aceito apenas quando observado e fornecido pela fonte. Campo ausente vira `null`, nunca zero. Jogador sem participação permanece internamente `null`, sem nenhuma observação atribuída; a UI preserva a regra existente de **zero apenas de apresentação**, com a nota “Sem participação no recorte. Zeros apenas de apresentação; nenhuma medição de demo foi atribuída.” Isso é distinto de quem jogou sem demo/medição disponível, que recebe N/D. Junge não recebe player-map, medição ou dado de complete.

Cobertura usa os registros FACEIT já filtrados por rodada/mapa. Cada métrica apresenta `mapas com medição / mapas jogados no recorte`. Só se somam contagens quando **todos** os mapas jogados no recorte têm a medição; cobertura parcial produz total N/D, mantendo valores por mapa disponíveis na expansão. Não há ponderação de contagens nem extrapolação. Filtros de busca/time apenas selecionam os mesmos jogadores; o complemento não muda o ranking ou o ordenador FACEIT.

O primeiro checkpoint de inventário tinha quatro arquivos válidos e dois SX/Gnus vazios. A extração posterior com demoparser2 0.42.0 produziu e validou os quatro mapas disponíveis; eles foram integrados localmente. Os nove participantes FACEIT de SemXocah/Gnus continuam com complemento N/D; Junge continua sem player-map e com zero apenas de apresentação. A coordenação informou depois que os arquivos faltantes foram corrigidos e entregou o candidato6/6 validado. Ele foi integrado posteriormente, conforme a seção final deste documento; não se inferiram medições antes desse handoff.

## Procedimento para cada dataset validado

1. Conferir SHA256 dos arquivos e artefatos da frente de extração, versão do parser, definição das métricas, identidade Steam e correspondência sala/mapa. Não reconstruir joins por nickname ou semelhança de placar.
2. Converter o artefato para o schema acima se necessário; mudanças semânticas exigem revisão do contrato, sem adivinhar campos.
3. Produzir candidato fora do snapshot público. Exemplo (caminhos ilustrativos):

```sh
node scripts/import-cj7-demo-stats.mjs \
  --input /tmp/cj7-demo-validated.json \
  --existing data/cj7-demo-stats.json \
  --output /tmp/cj7-demo-candidate.json
```

4. Revisar o relatório `{source,maps,playerMaps,conflicts}` e os conflitos detalhados por mapa/jogador no candidato. Repetir a importação com o candidato como `--existing` deve produzir os mesmos bytes. Uma chave já existente é substituída, não somada; outros mapas são preservados. O comando nunca consulta API nem parseia `.dem`.
5. Reexecutar os testes, revisar cobertura/ausências e confirmar que `data/cj7-stats.json` e todas as saídas Pastola continuam intocadas. O importador recusa esse snapshot FACEIT como `--output`.
6. Somente após revisão e coordenação de release, substituir o snapshot anterior pelo candidato aprovado e executar QA real em 320/390/768/1280, teclado, foco, contraste e região de rolagem. Preservar backup recuperável do snapshot anterior se já houver dados. Nenhuma publicação está autorizada nesta etapa.

## Verificação local e limites

```sh
node --test tests/cj7-demo-*.test.mjs tests/cj7-stats*.test.mjs
node --check --input-type=module < modules/cj7-stats.js
git diff --check
```

Os testes cobrem whitelist30, complete, identidade estável/aliases, Junge sem jogo, null/zero, total completo/parcial, recorte, cenário 4/6, schema/definição divergente, duelos inválidos, reimportação byte a byte, conflitos sem mutação FACEIT, escaping de nomes/metadados e semântica do markup. Dois testes executam os inicializadores reais em VM para verificar que requisição de demo pendente ou rejeitada não bloqueia a apresentação FACEIT nem os controles. Os testes de contrato usam fixtures sintéticas locais; os testes de integração R1 também verificam o artefato real aprovado e sua auditoria sanitizada.

Resultado da preparação inicial: **33/33 testes passaram**, parse dos módulos e `git diff --check` passaram. Revisão independente read-only concluída sem achados restantes no escopo: foram corrigidos o bloqueio pelo fetch opcional, a apresentação de zero somente para sem participação e a associação da cobertura dentro de `dd`. Essa primeira etapa ainda não tinha dados reais; a integração validada é descrita abaixo.

Sem novas capturas de tela: a ferramenta oficial do navegador permanece indisponível nesta sessão; o caminho anterior de agent-browser foi negado por permissão no diretório de socket e não foi repetido/contornado. Markup/CSS usam details/summary nativos, `.cj-disclosure`, foco e tokens atuais, com scroll local nomeado; isso não substitui validação de layout, foco ou acessibilidade no navegador real.


## Histórico: checkpoint local de quatro mapas

Candidato integrado byte a byte, SHA256 `f8fa636792b660c412a36b9ab9d71c666d8fd962001818646735c8b495183669`. Fontes: Ancient/Anubis de Natus × Pina e Cache/Anubis de Luminoia × Refluxo. Total: **4/6 mapas, 95 rounds, 40 player-maps de 20 oficiais, 200 duelos direcionados e 4.936 HP de utility damage**. As 120 comparações de reference K/D/A continuam iguais à FACEIT, sem conflito. Normalização e reimportação repetida produzem os mesmos bytes.

Os 40 valores de `enemiesFlashed` são null: a cobertura de eventos de cegamento é insuficiente. O contador engine disponível na extração tem semântica diferente e não foi publicado com o mesmo nome. A UI explicita essa distinção e a cobertura 4/6. FK/FD (incluindo quatro totais FD ambíguos), MVPs de rounds e demais métricas da extração permanecem fora do contrato público nesta integração; não preenchem campos FACEIT. O snapshot `data/cj7-stats.json` conserva SHA256 `97414e6e2632a93cd3b7c624724adcedac0e7bb08e183cf5bdbc9cce06d7b25e`, idêntico à base AuthOTP.

A revisão independente confirmou identidade do candidato, whitelist oficial, reciprocidade dos 200 duelos, ausência de métricas não autorizadas e preservação de Auth/Pastola/FACEIT. Pediu reconciliação de sete diferenças entre deaths totais e deaths H2H. A checagem local dos ledgers completos por vítima/mapa confirmou **cinco teamkills e duas mortes classificadas pela fonte como world**. Todas as 40 referências de deaths reconciliam; nenhum diagnóstico foi inferido a partir do nickname ou da diferença isolada. Não atribuímos causa mais específica a world. Kills H2H somam668; deaths totais675 incluem essas sete mortes sem adversário válido para o duelo. Aviso da UI foi ampliado para incluir mortes sem adversário.

A revisão independente também confirmou a reconciliação lendo os ledgers exportados; **38/38 testes passaram**, sem achados bloqueantes restantes. A auditoria sanitizada em `evidence/cj7-stats/demos-r1/source-audit.json` registra hashes dos artefatos aprovados, chaves, métricas, contagens de verificação declaradas pelo extrator e a reconciliação local. Não contém caminhos privados de entrada nem os eventos completos. O commit pré-importação recuperável é `05434d1006a5b81a0c0c2d1dc95d5945cd123103`; o bundle correspondente foi verificado. Para recuperar o estado anterior, restaurar apenas `data/cj7-demo-stats.json` desse commit, sem resetar o main/Auth.

**Status daquele checkpoint: suplantado pelo candidato6/6 abaixo, sem publicação intermediária.** O estado4/6 continua recuperável em `66cb03ac431234726ecc7b9a6082dd0954d5f136`.


## Integração completa R1 e contador engine separado

Candidato final aprovado: `cj7-demo-normalized-candidate.json`, SHA256 **`d47c0717a7dd4cda7e95d8bc0a63b5bcb9958657d400d64866f6a004655110bb`**, preservado byte a byte em `data/cj7-demo-stats.json`. Cobertura: **6/6 mapas, 136 rounds, 58 player-maps oficiais, 29 participantes, 280 pares direcionados, 6.621 HP utilitários**, sem observação atribuída a Junge. As **174 comparações K/D/A** são iguais à FACEIT. Os arquivos válidos de SX/Gnus substituíram a ausência anterior; nenhum complete entrou nos datasets públicos.

O suplemento `engine-flash-supplement.json` tem SHA256 **`e34e8fad90b3bc5e00102c7365f8b1f4a8f02d966150e53e9e76a1ac2ced5e2a`**. Seu campo de entrada `value` é normalizado explicitamente para **`engineEnemiesFlashed`** em **outro snapshot**, `data/cj7-demo-engine-flashes.json`, SHA256 **`76d6e1aeb371eacb29eabfa278e5dbc0dfad2a5c4c88f2c3ad23fc455e77d488`**. O contrato v1 mantém edition/source, `definitionId:'cs2-engine-m_iEnemiesFlashed'`, `property:'m_iEnemiesFlashed'`, `parserField:'enemies_flashed_total'`, `durationThresholdSeconds:null` e maps com a mesma chave/proveniência. Players contêm somente `{steamId64,engineEnemiesFlashed}`.

Definição pública: **Inimigos cegados — contador do jogo**. Contador acumulado no fim do mapa competitivo, com baseline zero e histórico monotônico verificados pelo extrator. O limiar de duração e a regra interna de repetições são desconhecidos; não representa necessariamente vítimas únicas, contagem de eventos player_blind ou assistências de flash. Essa definição aparece em tooltip e texto visível, no total e no detalhe de mapa. São **58 valores observados, soma367**, com cobertura2/2 por cada um dos29 participantes. Junge mantém null/nenhuma medição internamente e zero somente de apresentação, com nota explícita.

O validador do suplemento exige edição e definição exatas, chave de mapa validado, Steam oficial participante e hash/parser/versão/timestamp de extração do mesmo artefato. Rejeita chaves/participantes duplicados, valores negativos/fracionários, troca de definição e proveniência divergente. Completes são removidos, sem transferência ao titular. Null e cobertura parcial continuam disponíveis no contrato para futuras importações. Reimportações de ambos os arquivos são idempotentes; o merge também valida a definição do suplemento anterior, em vez de rebatizar valores de outra métrica.

```sh
node scripts/import-cj7-demo-stats.mjs \
  --input /tmp/cj7-demo-validated.json \
  --existing data/cj7-demo-stats.json \
  --output /tmp/cj7-demo-candidate.json \
  --engine-input /tmp/engine-flash-supplement.json \
  --engine-existing data/cj7-demo-engine-flashes.json \
  --engine-output /tmp/cj7-engine-candidate.json
```

A carga opcional do contador começa depois de disponibilizar as demais métricas de demo. Sua conclusão altera só textos do contador/cobertura e preserva os details e o foco existentes. Falha do complemento principal torna o contador indisponível, sem deixá-lo em carregamento infinito. Falha/pêndencia do suplemento não bloqueia FACEIT nem utility/head-to-head já carregados.

Os58 campos `enemiesFlashed` de eventos permanecem **null**, porque a cobertura de eventos é insuficiente. Não houve troca silenciosa por contador engine. FD ambíguos, motivo MVP, rating e demais métricas não aprovadas continuam fora desta integração; nenhum campo FACEIT foi preenchido com dados de demo.

Reconciliação completa dos ledgers: H2H oficial soma918 kills/deaths. Referências oficiais somam948 kills e943 deaths: diferença de30 kills contra complete e16 mortes para complete; as outras9 mortes são6 teamkills e3 world. Cada uma das58 referências foi reconciliada por Steam/mapa; nenhuma identidade ou medição de complete é publicada na auditoria sanitizada e não se atribui causa mais específica a world.

A auditoria registra os hashes dos artefatos e **184 arquivos** cujos caminhos contêm auth/fantasy/pastola, todos byte a byte idênticos à base AuthOTP447b552. A fonte FACEIT também preserva seu hash anterior. Não há migração, SQL, alteração de notas/preços/saldos/homologação ou publicação. O snapshot anterior4/6 é recuperável pelo commit66cb03a e seus bundles, sem reverter Auth.

**Status atual: candidato6/6 integrado localmente, sem autorização de publicação.** Testes/revisão finais e limitações de QA ficam em `evidence/cj7-stats/demos-r1/QA.md`. O QA posterior usou o runner já validado sob autorização explícita do parent:49 testes,44 verificações de navegador,16 capturas novas e4 scans axe sem violações automáticas. A correção de foco/rolagem da Tabela e os limites estão documentados no QA. Nenhuma publicação ou migração foi realizada.
