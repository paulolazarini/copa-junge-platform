# Especificação Técnica: Sistema de Emblemas Colecionáveis, Troféus e Moedas Evolutivas (CJ-EMBLEMS)

- **Autor**: CJ Designer (Design Engineering & UI/UX)
- **Destinatário da Implementação**: @CJ Bot & Engenharia do Portal Copa Junge
- **Status**: Pronto para Implementação
- **Escopo**: Frontend (`src/components/ui/user-badge.tsx`, `/conta`), Backend/Supabase (PostgreSQL Schemas, RPCs e Triggers), Design System (`styles/design-system.css`, `globals.css`, `DESIGN_SYSTEM.md`)
- **Edição Alvo**: Copa Junge 7 (CJ7) e Retrospectivo Histórico

---

## 1. Visão Geral e Objetivos do Produto

O **CJ-EMBLEMS** é o sistema canônico de gamificação e colecionáveis do portal da Copa Junge. Ele transforma a participação em torneios, os palpites do Pick'em, o desempenho nas apostas gastronômicas do Pastola e o histórico competitivo em insígnias de alto prestígio visual (estilo 3D Valve CS2 Major), atreladas à conta de cada usuário e exibidas no perfil (`/conta`), nos rankings e ao lado do nome do jogador.

### Princípios de Design Engineering
1. **Anti-Slop Visual**: Zero emojis para troféus ou conquistas. Todas as medalhas, pins e troféus são assets 3D renderizados em alta fidelidade com molduras táteis de metal escovado, chanfros realistas e iluminação de estúdio.
2. **Identidade Local**: Incorporação do folclore autêntico da Copa Junge — o pastel crocante no Pastola, o pedestal do campeão com a taça oficial e os escudos reais das equipes locais (ex: Refluxo).
3. **Padrão Valve CS2**: Moeda evolutiva dos Playoffs sincronizada com a barra de desafios, permitindo acompanhar em tempo real a evolução da medalha (Bronze $\rightarrow$ Prata $\rightarrow$ Ouro $\rightarrow$ Esmeralda $\rightarrow$ Diamante).
4. **Respeito à Nomenclatura**: O evento é oficialmente chamado de **Copa Junge 7** (ou CJ7), reservando o termo "Major" exclusivamente para a referência do padrão de design da Valve.

---

## 2. Taxonomia Oficial dos Colecionáveis

```mermaid
flowchart TD
    User["Conta do Usuário (Supabase Auth / Steam)"] --> Emblems{"Categorias de Colecionáveis"}
    
    Emblems -->|"1. Pastola (Apostuca)"| C_Pastola["Troféus de Pódio: Ouro (1º), Prata (2º), Bronze (3º)"]
    Emblems -->|"2. Pick'em Geral"| C_Pickem["Troféus de Pódio: Ouro (1º), Prata (2º), Bronze (3º)"]
    Emblems -->|"3. Moedas Pick'em"| C_Coins["Moeda de Grupos + Moeda Evolutiva Playoffs (Bronze a Diamante)"]
    Emblems -->|"4. Pins de Equipe"| C_Teams["Pins de Atleta: Refluxo, Gnus, Natus Vintchere, etc."]
    Emblems -->|"5. Legado Steam"| C_Steam["Anel de Campeão CJ, Medalha de Vice CJ, Pin Veterano"]
```

### 2.1. Troféus do Pastola (Apostuca)
Concedidos ao final da edição para os maiores pontuadores do Pastômetro (ranking de volume e acertos de apostas de pastéis):
- **Campeão do Pastola (`trophy-pastola-gold.png`)**: Ouro 24k com pastel dourado lapidado em relevo no brasão central e placa "CAMPEÃO PASTOLA - 1º LUGAR". *Tier: Ouro.*
- **Vice-Campeão do Pastola (`trophy-pastola-silver.png`)**: Prata esterlina polida com reflexos cromados frios e placa "VICE-CAMPEÃO PASTOLA - 2º LUGAR". *Tier: Prata.*
- **3º Lugar do Pastola (`trophy-pastola-bronze.png`)**: Bronze maciço com base em pedra ardósia e louros de bronze. *Tier: Bronze.*

### 2.2. Troféus do Pick'em Geral
Concedidos aos 3 primeiros colocados da classificação geral combinada do Pick'em (Fase de Grupos + Playoffs):
- **Campeão Geral Pick'em (`trophy-pickem-gold.png`)**: Taça dourada coroada com retículo tático de mira e globo de cristal. *Tier: Ouro.*
- **Vice-Campeão Geral Pick'em (`trophy-pickem-silver.png`)**: Taça prateada com insígnias táticas e base em granito escuro. *Tier: Prata.*
- **3º Lugar Geral Pick'em (`trophy-pickem-bronze.png`)**: Taça de bronze com detalhes em cobre escovado. *Tier: Bronze.*

### 2.3. Moeda de Participação da Fase de Grupos
- **Moeda de Grupos (`coin-pickem-group-stage.png`)**: Medalhão circular em metal bélico e latão envelhecido com grade tática de radar, borda serrilhada e gravação em relevo "COPA JUNGE · FASE DE GRUPOS".
- **Critério de Conquista**: Ativar o passe ou enviar os palpites das rodadas da Fase de Grupos antes do prazo oficial.

### 2.4. Moeda Evolutiva dos Playoffs (Requisitos Oficiais)
A moeda dos Playoffs evolui dinamicamente à medida que o jogador completa os **6 desafios canônicos** da Copa Junge 7:

| Desafio | Requisito Oficial da Copa Junge 7 | Gatilho de Validação |
| :---: | :--- | :--- |
| **D1** | Ative seu passe antes do início do torneio | `user_passes.is_active = true AND activated_at < season_start_date` |
| **D2** | Envie os palpites dos Grupos antes do início | `COUNT(pickem_entries) >= 5 AND submitted_at < group_start_date` |
| **D3** | Acerte 5 palpites na Fase de Grupos | `SUM(correct_group_picks) >= 5` |
| **D4** | Faça todos os 3 palpites dos Playoffs antes de começar | `COUNT(playoff_picks) = 3 (SF1, SF2, Final) AND submitted_at < playoff_start_date` |
| **D5** | Acerte os 2 vencedores das Semifinais | `sf1_pick == official_sf1_winner AND sf2_pick == official_sf2_winner` |
| **D6** | Acerte o Grande Campeão da Copa Junge 7 | `champion_pick == official_season_champion` |

#### Escala Canônica de Evolução da Moeda:
1. **Bronze (`coin-playoff-bronze.png`)**: Conclusão de **1 a 2 desafios**.
2. **Prata (`coin-playoff-silver.png`)**: Conclusão de **3 desafios**.
3. **Ouro (`coin-playoff-gold.png`)**: Conclusão de **4 desafios**.
4. **Esmeralda (`coin-playoff-emerald.png`)**: Conclusão de **5 desafios**.
5. **Diamante (`coin-playoff-diamond.png`)**: Conclusão de **todos os 6 desafios** (100% de conclusão / gabarito dos playoffs).

> [!IMPORTANT]
> **Regra de Automatização Mandatória dos Desafios (Read-Only / Telemetria)**:
> O checklist dos 6 desafios da Moeda da Copa Junge 7 é estritamente **read-only e automatizado**. O usuário **NUNCA pode marcar, desmarcar ou editar manualmente** os desafios. O status de cada desafio (`Pendente`, `Em andamento` ou `✓ Concluído`) é calculado exclusivamente pelo sistema a partir dos registros de palpites, prazos de envio e resultados oficiais das partidas. Na interface React/HTML, as linhas devem renderizar com `cursor: default`, sem tags `<input type="checkbox">` acionáveis pelo usuário final.

> [!TIP]
> **Regra de Interface para Cards e Botões de Ação (Pinned Buttons)**:
> Todo card com ações (como nos formulários de Perfil, Preferências de E-mail, Alteração de Senha e Conexões) deve utilizar flexbox em coluna com o conteúdo superior em `.card-content-top` (`flex: 1 1 auto`) e o botão de ação fixado na base com `.card-action-pinned` (`margin-top: auto; padding-top: 20px;`). Isso assegura alinhamento uniforme na base entre cards vizinhos no maior padding (24px) do card.

### 2.5. Pins de Atleta de Equipe (Team Legacy Pins)
Para valorizar a história e os elencos que construíram a Copa Junge:
- **Pin de Atleta da Equipe (`badge-team-refluxo.png` e afins)**: Pin metálico esmaltado de lapela com acabamento brilhante, bordas de metal escuro e o escudo da equipe que o jogador defendeu em edições oficiais.
- **Critério de Conquista**: O usuário tem sua Steam vinculada e seu `steam_id` consta na escalação confirmada da equipe naquela edição no banco de dados.

### 2.6. Títulos Oficiais & Legado Steam
- **Anel de Campeão Oficial CJ (`ring-champion-steam.png`)**: Anel maciço em ouro 24k com pedras preciosas ciano e gravação "CJ CHAMPION". Concedido aos jogadores que venceram uma edição oficial da Copa Junge.
- **Medalha de Vice-Campeão Oficial CJ (`medal-runnerup-steam.png`)**: Medalha pesada de prata suspensa em fita canônica listrada. Concedida aos finalistas/vice-campeões de edições oficiais.
- **Pin de Veterano Steam (`pin-veteran-steam.png`)**: Insígnia em titânio e fibra ótica ciano concedida a qualquer usuário com conta Steam verificada e vinculada ao portal.

---

## 3. Arquitetura de Dados (Supabase / PostgreSQL)

### 3.1. DDL das Tabelas

```sql
-- 1. Definições dos Emblemas Canônicos
CREATE TYPE emblem_category AS ENUM ('trophy', 'coin', 'team_pin', 'steam_legacy');
CREATE TYPE emblem_tier AS ENUM ('bronze', 'silver', 'gold', 'emerald', 'diamond', 'legendary');

CREATE TABLE public.emblem_definitions (
    id TEXT PRIMARY KEY,                       -- Ex: 'trophy_pastola_gold', 'coin_playoff_diamond'
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    category emblem_category NOT NULL,
    tier emblem_tier NOT NULL,
    asset_url TEXT NOT NULL,
    max_level INT DEFAULT 1,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Emblemas Conquistados pelos Usuários
CREATE TABLE public.user_emblems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    emblem_id TEXT NOT NULL REFERENCES public.emblem_definitions(id) ON DELETE CASCADE,
    season TEXT NOT NULL,                      -- Ex: 'COPA_JUNGE_7', 'HISTORICO', 'GERAL'
    current_tier emblem_tier NOT NULL,
    progress_level INT DEFAULT 1,              -- Para moedas: 1 a 6 (número de desafios cumpridos)
    is_equipped BOOLEAN DEFAULT false,         -- Se o jogador escolheu exibir no chip de perfil/ranking
    metadata JSONB DEFAULT '{}'::jsonb,        -- { team_id, steam_id, rank, score, completed_challenges }
    unlocked_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_user_emblem_season UNIQUE (user_id, emblem_id, season)
);

-- 3. Progresso dos Desafios do Pick'em por Usuário
CREATE TABLE public.pickem_challenge_progress (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    season TEXT NOT NULL,
    d1_pass_activated BOOLEAN DEFAULT false,
    d2_group_picks_submitted BOOLEAN DEFAULT false,
    d3_group_picks_correct_count INT DEFAULT 0,
    d4_playoff_picks_submitted BOOLEAN DEFAULT false,
    d5_semifinals_correct_count INT DEFAULT 0,
    d6_champion_correct BOOLEAN DEFAULT false,
    completed_challenges_count INT GENERATED ALWAYS AS (
        (CASE WHEN d1_pass_activated THEN 1 ELSE 0 END) +
        (CASE WHEN d2_group_picks_submitted THEN 1 ELSE 0 END) +
        (CASE WHEN d3_group_picks_correct_count >= 5 THEN 1 ELSE 0 END) +
        (CASE WHEN d4_playoff_picks_submitted THEN 1 ELSE 0 END) +
        (CASE WHEN d5_semifinals_correct_count >= 2 THEN 1 ELSE 0 END) +
        (CASE WHEN d6_champion_correct THEN 1 ELSE 0 END)
    ) STORED,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, season)
);
```

### 3.2. RPC de Recálculo e Evolução da Moeda do Pick'em

```sql
CREATE OR REPLACE FUNCTION public.fn_sync_pickem_coin_evolution(
    p_user_id UUID,
    p_season TEXT
)
RETURNS VOID AS $$
DECLARE
    v_completed INT;
    v_tier emblem_tier;
    v_emblem_id TEXT;
    v_asset TEXT;
BEGIN
    -- Obter total de desafios cumpridos
    SELECT completed_challenges_count INTO v_completed
    FROM public.pickem_challenge_progress
    WHERE user_id = p_user_id AND season = p_season;

    IF v_completed IS NULL OR v_completed < 1 THEN
        RETURN;
    END IF;

    -- Mapear tier de evolução
    IF v_completed >= 6 THEN
        v_tier := 'diamond';
        v_emblem_id := 'coin_playoff_diamond';
        v_asset := '/assets/emblems/coin-playoff-diamond.png';
    ELSIF v_completed = 5 THEN
        v_tier := 'emerald';
        v_emblem_id := 'coin_playoff_emerald';
        v_asset := '/assets/emblems/coin-playoff-emerald.png';
    ELSIF v_completed = 4 THEN
        v_tier := 'gold';
        v_emblem_id := 'coin_playoff_gold';
        v_asset := '/assets/emblems/coin-playoff-gold.png';
    ELSIF v_completed = 3 THEN
        v_tier := 'silver';
        v_emblem_id := 'coin_playoff_silver';
        v_asset := '/assets/emblems/coin-playoff-silver.png';
    ELSE
        v_tier := 'bronze';
        v_emblem_id := 'coin_playoff_bronze';
        v_asset := '/assets/emblems/coin-playoff-bronze.png';
    END IF;

    -- Upsert na tabela de emblemas do usuário
    INSERT INTO public.user_emblems (
        user_id,
        emblem_id,
        season,
        current_tier,
        progress_level,
        metadata
    ) VALUES (
        p_user_id,
        v_emblem_id,
        p_season,
        v_tier,
        v_completed,
        jsonb_build_object('challenges_completed', v_completed, 'max_challenges', 6)
    )
    ON CONFLICT (user_id, emblem_id, season) DO UPDATE
    SET current_tier = EXCLUDED.current_tier,
        progress_level = EXCLUDED.progress_level,
        metadata = EXCLUDED.metadata,
        updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## 4. Integração na Interface e Experiência do Usuário (UI/UX)

### 4.1. Nova Seção na Página Minha Conta (`/conta`)
No arquivo [`src/components/conta/AccountApp.tsx`](file:///Users/paulolazarini/Desktop/simulador-cj/src/components/conta/AccountApp.tsx), imediatamente após o card do perfil e antes das preferências de e-mail, deve ser montada a **Vitrine de Conquistas & Emblemas**:
1. **Header do Card**: Título `Vitrine de Emblemas Colecionáveis`, com pílula indicando o total de emblemas conquistados (ex: `7 colecionáveis`) e botão para selecionar o emblema em destaque.
2. **Carrossel / Grid de Insígnias (`<BadgeShowcase />`)**:
   - Abas de filtro: `Todos`, `Troféus & Pódios`, `Moedas Pick'em`, `Pins de Equipe`, `Legado Steam`.
   - Cards com a arte 3D do emblema, nome, pílula de raridade e indicação luminosa quando o emblema estiver equipado.
3. **Modal de Inspeção 3D**:
   - Ao clicar no colecionável, abre-se uma visualização de estúdio com a medalha ampliada, descrição completa da conquista, data de desbloqueio e o botão de ação rápida `Destacar no Perfil`.

### 4.2. Exibição de Prestígio no Ecossistema
- **Header Global & PortalAccountChip**: Ao lado do avatar do usuário logado, uma mini-insígnia de 24×24px (`EquippedBadgeSlot`) renderiza o emblema equipado com tooltip nativo.
- **Tabelas do Ranking Oficial & Pastola**: A linha do jogador no ranking ganha o ícone do emblema equipado ao lado do nickname, destacando campeões, mestres do Pick'em e veteranos.

---

## 5. Diretório Canônico dos Assets

Todos os arquivos de alta resolução gerados via OpenAI estão alocados em [`public/assets/emblems/`](file:///Users/paulolazarini/Desktop/simulador-cj/public/assets/emblems/):

| Arquivo | Descrição | Tier | Categoria |
| :--- | :--- | :---: | :---: |
| `trophy-pastola-gold.png` | 1º Lugar Geral do Pastola (Campeão) | Ouro | `trophy` |
| `trophy-pastola-silver.png` | 2º Lugar Geral do Pastola (Vice) | Prata | `trophy` |
| `trophy-pastola-bronze.png` | 3º Lugar Geral do Pastola | Bronze | `trophy` |
| `trophy-pickem-gold.png` | 1º Lugar Geral do Pick'em (Campeão) | Ouro | `trophy` |
| `trophy-pickem-silver.png` | 2º Lugar Geral do Pick'em (Vice) | Prata | `trophy` |
| `trophy-pickem-bronze.png` | 3º Lugar Geral do Pick'em | Bronze | `trophy` |
| `coin-pickem-group-stage.png` | Moeda de Participação da Fase de Grupos | Bronze/Latão | `coin` |
| `coin-playoff-bronze.png` | Moeda de Playoffs — Nível 1 (1–2 desafios) | Bronze | `coin` |
| `coin-playoff-silver.png` | Moeda de Playoffs — Nível 2 (3 desafios) | Prata | `coin` |
| `coin-playoff-gold.png` | Moeda de Playoffs — Nível 3 (4 desafios) | Ouro | `coin` |
| `coin-playoff-emerald.png` | Moeda de Playoffs — Nível 4 (5 desafios) | Esmeralda | `coin` |
| `coin-playoff-diamond.png` | Moeda de Playoffs — Nível 5 (6 desafios / 100%) | Diamante | `coin` |
| `badge-team-refluxo.png` | Pin Esmaltado de Atleta: Equipe Refluxo | Bronze/Escuro | `team_pin` |
| `ring-champion-steam.png` | Anel de Campeão Oficial CJ (Conexão Steam) | Lendário | `steam_legacy` |
| `medal-runnerup-steam.png` | Medalha de Finalista Oficial CJ (Conexão Steam) | Prata/Lendário | `steam_legacy` |
| `pin-veteran-steam.png` | Pin de Jogador Verificado / Veterano Steam | Titânio/Ciano | `steam_legacy` |

---

## 6. Checklist de Implementação para o @CJ Bot

- [ ] Executar migration SQL com as tabelas `emblem_definitions`, `user_emblems`, `pickem_challenge_progress` e RPC `fn_sync_pickem_coin_evolution`.
- [ ] Popular `emblem_definitions` com os 16 registros iniciais apontando para `/assets/emblems/*.png`.
- [ ] Importar o componente [`src/components/ui/user-badge.tsx`](file:///Users/paulolazarini/Desktop/simulador-cj/src/components/ui/user-badge.tsx) na rota `/conta`.
- [ ] Conectar os 6 desafios da imagem no listener de atualização de palpites e fechamento de partidas.
- [ ] Validar compatibilidade de tipos TypeScript (`npx tsc --noEmit`).
