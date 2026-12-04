# CJ7 — resultado compartilhável e tendências

O site continua sendo HTML/CSS/JavaScript sem build, dependências ou contas de usuário.

**PR oficial em 2026-10-09:** a coluna **PR Comunidade** de `CJ Stats - Comunidade Final.pdf` passa a ser o PR oficial de todos os jogadores e capitães. A grafia segue o PDF: **L1TTLE-xddd** (Rogerin) substitui PiMPauMMMM no ID 7, com PR **0.986**, mantendo Pote 2; **Snoop-D0gg** e **Roxu__** também foram corrigidos. Roxu__ (1.259) passa ao Pote 1 e Snoop-D0gg (1.255) ao Pote 2/Potão, conforme o ranking atual. IDs, capitães e composições antigas permanecem iguais; os demais potes são preservados. Todos os resultados, inclusive links antigos, mostram nomes, PRs individuais e totais atuais. As escolhas antigas não são refeitas nem reordenadas.

**Antes de publicar:** execute somente [supabase/migrate-community-pr.sql](supabase/migrate-community-pr.sql) no SQL Editor do projeto existente. Ele substitui a necessidade dos scripts `migrate-pr-996.sql` e `unify-statistics.sql` nesta atualização. Funciona com o schema original ou já migrado, é transacional e repetível e não altera/apaga registros. Depois publique o `index.html` atualizado. Não reaplique os scripts antigos depois desta migração.

Se você já aplicou a primeira versão desta migração (v3), execute novamente o arquivo atualizado: ele acrescenta v4 para a troca dos potes Roxu/Snoop, mantendo válidos todos os drafts v3 existentes.

Novos drafts enviam `cj7-v4`. `cj7-v3` preserva os PRs da comunidade com os potes anteriores de Roxu/Snoop; os novos potes só se aplicam à versão v4. `cj7-v1` e `cj7-v2` conservam os PRs anteriores **somente para validar a ordem das escolhas antigas**. As tendências continuam reunindo todas as simulações, com os mesmos filtros Sorteio por PR/Ordem manual/Todas; sem filtro de versão.

Os pesos do sorteio inicial continuam **umone1 13%, iAgoLas 13%, daftzera 17,4%, LBasqueira 17,4%, JubalecsTTV 17,4% e imb4 21,7%**. A soma 99,9% é normalizada no sorteio, preservando as proporções e a redistribuição após cada capitão sorteado. Nas rodadas seguintes, a ordem usa a menor soma dos PRs atuais.

A barra fixa mantém quatro posições sob o capitão ativo, acompanha troca de turno, desfazer e histórico e usa duas colunas no celular. A altura medida por `ResizeObserver` mantém conteúdo e avisos acima da barra.

**Estado em 2026-10-06:** projeto Supabase configurado nos HTMLs. Tabela e estatísticas consultadas com sucesso pela API real; a amostra inicial foi confirmada vazia, e agora existem simulações feitas por pessoas. O banco rejeitou um draft incompleto e nenhum resultado de teste foi gravado. Falta publicar o `index.html` atualizado na Vercel e concluir o primeiro draft humano para verificar a gravação válida.

Os passos abaixo servem também para recriar ou migrar a configuração.

## Conectar um projeto Supabase

1. Crie um projeto Supabase e execute [supabase/schema.sql](supabase/schema.sql) e depois [supabase/migrate-community-pr.sql](supabase/migrate-community-pr.sql) no SQL Editor. Para o projeto existente, execute somente a migração; não reaplique o schema original após migrar.
2. No botão **Connect** do projeto, copie a URL do projeto e a chave **publishable**. As chaves também ficam em **Settings → API Keys** (a chave `anon` de projetos antigos também pode ser usada). Nunca coloque uma chave secret/service_role no HTML.
3. Em `index.html`, preencha apenas:

```js
const SUPABASE_CONFIG = {
    url: 'https://SEU-PROJETO.supabase.co',
    publishableKey: 'SUA-CHAVE-PUBLICAVEL'
};
```

4. Publique `index.html` na raiz do projeto estático que atende `https://simulador-cj7.vercel.app/`. Não há comando de build necessário. Se a URL mudar, atualize `PUBLIC_SITE_URL` no HTML.
5. Complete um draft: ele deve aparecer em `cj7_simulations`. Abra o link compartilhado em outro aparelho: a quantidade de registros deve permanecer igual. Abra Tendências e teste os filtros de ordem inicial e capitão.

A chave pública pode aparecer no frontend; o controle de acesso fica nas permissões e políticas RLS. Não há Supabase Auth, identificação de participantes ou chave secreta no site. O schema permite inserir drafts completos e ler resultados; visitantes não podem editar/excluir dados ou definir a data; a versão enviada deve corresponder às regras usadas pelo draft. O script valida os jogadores, potes, ordem das rodadas e soma de PR usada para definir os turnos.

## Compartilhamento curto

Novos links têm o formato `https://simulador-cj7.vercel.app/?s=IDENTIFICADOR` (58 caracteres no total). O identificador de 22 caracteres codifica reversivelmente o UUID existente; não contém os picks ou nomes. O resultado é buscado no Supabase em modo de leitura. Nenhuma alteração no schema é necessária.

Compartilhar e copiar ficam disponíveis depois que a simulação é salva. Se houver falha, é possível tentar novamente ou salvar PDF; o site não gera um link longo nem um link que aponte para um resultado inexistente.

Links anteriores `#s=...` continuam abrindo. Quando o registro correspondente é encontrado no banco e coincide com o resultado, o compartilhamento passa a usar o link curto. Um link antigo ainda não salvo pode ser lido e impresso, mas não acrescenta registros à amostra nem gera um link curto inexistente.

Sem banco conectado, funcionam draft, ordem manual, resultado, desfazer/histórico e PDF. Os novos links curtos precisam do Supabase.

A Vercel precisa receber o novo `index.html` para reconhecer `?s=...`. Os arquivos foram atualizados localmente; não houve publicação automática.

## Capitão sempre visível e histórico

Durante o draft, uma barra fixa no desktop e no celular mostra o nick de quem escolhe, a rodada e o pote. Oferece desfazer e acesso ao histórico. Tocar no capitão leva à equipe atual. A barra é ocultada ao terminar, ao consultar tendências e em resultados compartilhados; o espaço no rodapé e a posição dos avisos evitam encobrir conteúdo.

“Desfazer última escolha” e “Voltar aqui” restauram o prefixo de picks escolhido: jogadores disponíveis, elencos, PRs, rodada, fila e capitão da vez. A ordem inicial é preservada. As entradas futuras são removidas do histórico atual, e os horários das entradas mantidas são preservados. “Voltar ao início da rodada 1” conserva o sorteio e remove todas as escolhas.

Desfazer um resultado concluído retoma a simulação local. O resultado já salvo e seu link permanecem intactos; concluir novamente cria outra simulação. Abrir o link de outra pessoa mantém o modo de leitura e não oferece desfazer.

## Visão dos times mais prováveis

O dashboard exibe acima da barra de capitão, filtros e Atualizar um card para cada um dos seis capitães, com a formação completa mais frequente, percentual e número de ocorrências na amostra. Empates são indicados. O filtro PR/manual/todas se aplica ao resumo inteiro; selecionar um capitão muda apenas os detalhes inferiores.

São formações observadas, analisadas independentemente por capitão. Os mesmos jogadores podem aparecer em mais de um card; o resumo não afirma que esses seis times formam um único draft possível. A distribuição completa de jogadores e as três formações por capitão permanecem abaixo.

## Como os percentuais são calculados

- Cada **draft concluído** recebe um UUID. Repetir a gravação desse UUID não aumenta a amostra.
- Não há limite de uma simulação por pessoa: o app não identifica participantes. Uma mesma pessoa pode concluir vários drafts.
- Abrir, copiar e compartilhar um resultado nunca gera outra gravação.
- Frequência jogador/capitão = drafts da categoria em que o jogador entrou naquele time ÷ total de drafts completos da categoria.
- Frequência de formação = drafts com os mesmos quatro jogadores naquele time ÷ total de drafts completos da categoria. A ordem das duas escolhas do Potão não altera a composição.
- O painel separa sorteio por PR, ordem manual e todas as simulações. A categoria inicial é Sorteio por PR.
- Os percentuais são frequências dos palpites coletados. A amostra pode ser pequena ou representar preferências repetidas; não garante a formação do draft real.
- As agregações são calculadas no Postgres, sem depender do limite de linhas retornadas ao navegador.
- `cj7-v1` e `cj7-v2` preservam a validação histórica; `cj7-v3` usa o PR Comunidade como oficial com potes anteriores; `cj7-v4` aplica também os novos potes de Roxu/Snoop. As tendências agregam todas as versões; resultados antigos exibem os PRs atuais sem alterar suas composições ou versões salvas.

## Celular

Layouts para telas estreitas, jogadores em duas colunas, resultados e formações em uma coluna, seletores nativos, campos de 16 px para evitar zoom automático no iOS, controles com área mínima de 44 px, safe areas e suporte a movimento reduzido. Compartilhamento usa o menu nativo quando disponível e oferece cópia de link como alternativa. PDF usa a função de impressão do navegador.

A atualização de PRs foi conferida no Chrome em desktop e largura de 390 px: elenco e totais atuais em resultado antigo, nomes e PRs dos jogadores/capitães e pesos do sorteio. Não houve validação em celular físico; conferir Safari iOS e Chrome Android após publicar.

## Verificações

```sh
node test-draft.cjs
```

O check cobre regras do draft, ordem manual, links curtos/legados, validação de resultado, gravação idempotente no cliente, modo de leitura, estatísticas, erros de conexão, compartilhamento, barra flutuante, restauração de checkpoints e contratos CSS para celular. Inclui os PRs do PDF, IDs/pesos preservados, troca dos potes Roxu/Snoop e resultados históricos com PR oficial atual. A parte de rede usa respostas simuladas; não prova conectividade com um projeto Supabase hospedado.

O schema e [supabase/test.sql](supabase/test.sql) foram executados com PostgreSQL 16 em um banco temporário, removido após o teste. `test.sql` usa uma fixture de draft completo passada pela variável psql `simulation_json`, executa os testes no papel `anon` e faz rollback. As checagens incluem permissões, drafts inválidos, filtros, frequências, formações e duplicação de UUID.

A migração atual passou em PostgreSQL 16 temporário, a partir do schema original e do banco já migrado para PR 996. Executá-la duas vezes preservou todos os campos de registros v1/v2/v3 preexistentes. [supabase/test-community-pr.sql](supabase/test-community-pr.sql) usa fixtures v1/v2/v3/v4 geradas pelo check JavaScript e confere inserts, validação histórica, estatísticas combinadas, duplicação de UUID e proibição de update/delete. O teste antigo de PR 996 também passou após a nova migração. O banco temporário foi encerrado e removido; nenhum SQL foi aplicado no Supabase hospedado.

Referências oficiais: [Data API](https://supabase.com/docs/guides/api/quickstart), [acesso seguro](https://supabase.com/docs/guides/database/secure-data), [funções de banco](https://supabase.com/docs/guides/database/functions), [inserções idempotentes](https://postgrest.org/en/stable/references/api/tables_views.html).
