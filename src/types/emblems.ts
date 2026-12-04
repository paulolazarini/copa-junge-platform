export type EmblemCategory =
  | "trophy_pastola"
  | "trophy_pickem"
  | "coin"
  | "team_pin"
  | "steam_legacy"
  | "trophy";

export type EmblemTier =
  | "bronze"
  | "silver"
  | "gold"
  | "emerald"
  | "diamond"
  | "legendary";

export interface EmblemDefinition {
  id: string;
  name: string;
  description: string;
  category: EmblemCategory;
  tier: EmblemTier;
  assetUrl: string;
  maxLevel?: number;
  isActive?: boolean;
  criteria?: string;
  season?: string;
}

export interface UserEmblem {
  id: string;
  userId: string;
  emblemId: string;
  season: string;
  currentTier: EmblemTier;
  progressLevel?: number;
  isEquipped?: boolean;
  isUnlocked?: boolean;
  metadata?: Record<string, unknown>;
  unlockedAt?: string;
  updatedAt?: string;
  definition?: EmblemDefinition;
}

export interface PickemChallengeProgress {
  userId: string;
  season: string;
  d1PassActivated: boolean;
  d2GroupPicksSubmitted: boolean;
  d3GroupPicksCorrectCount: number;
  d4PlayoffPicksSubmitted: boolean;
  d5SemifinalsCorrectCount: number;
  d6ChampionCorrect: boolean;
  completedChallengesCount: number;
  updatedAt?: string;
}

export interface TierConfig {
  label: string;
  border: string;
  glow: string;
  text: string;
  bg: string;
  pillBg: string;
  pillBorder: string;
}

export const TIER_CONFIG: Record<EmblemTier, TierConfig> = {
  bronze: {
    label: "Bronze",
    border: "#CD7F32",
    glow: "rgba(205, 127, 50, 0.35)",
    text: "#E6A05E",
    bg: "rgba(205, 127, 50, 0.15)",
    pillBg: "bg-[#CD7F32]/15",
    pillBorder: "border-[#CD7F32]/40",
  },
  silver: {
    label: "Prata",
    border: "#C0C0C0",
    glow: "rgba(192, 192, 192, 0.35)",
    text: "#E2E8F0",
    bg: "rgba(192, 192, 192, 0.15)",
    pillBg: "bg-[#C0C0C0]/15",
    pillBorder: "border-[#C0C0C0]/40",
  },
  gold: {
    label: "Ouro",
    border: "#FFD700",
    glow: "rgba(255, 215, 0, 0.4)",
    text: "#FDE047",
    bg: "rgba(255, 215, 0, 0.15)",
    pillBg: "bg-[#FFD700]/15",
    pillBorder: "border-[#FFD700]/40",
  },
  emerald: {
    label: "Esmeralda",
    border: "#10B981",
    glow: "rgba(16, 185, 129, 0.4)",
    text: "#6EE7B7",
    bg: "rgba(16, 185, 129, 0.15)",
    pillBg: "bg-[#10B981]/15",
    pillBorder: "border-[#10B981]/40",
  },
  diamond: {
    label: "Diamante",
    border: "#0EA5E9",
    glow: "rgba(14, 165, 233, 0.45)",
    text: "#7DD3FC",
    bg: "rgba(14, 165, 233, 0.15)",
    pillBg: "bg-[#0EA5E9]/15",
    pillBorder: "border-[#0EA5E9]/40",
  },
  legendary: {
    label: "Lendário",
    border: "#FF5500",
    glow: "rgba(255, 85, 0, 0.45)",
    text: "#FDBA74",
    bg: "rgba(255, 85, 0, 0.15)",
    pillBg: "bg-[#FF5500]/15",
    pillBorder: "border-[#FF5500]/40",
  },
};

export const CANONICAL_EMBLEMS: Record<string, EmblemDefinition> = {
  ring_champion_steam: {
    id: "ring_champion_steam",
    name: "Anel de Campeão Oficial CJ",
    description: "Anel maciço de ouro 24k com gemas ciano e gravação canônica dos campeões da Copa Junge.",
    category: "steam_legacy",
    tier: "legendary",
    assetUrl: "/assets/emblems/ring-champion-steam.png",
    criteria: "Conquistar o título de Campeão de uma edição oficial da Copa Junge com conta Steam vinculada.",
    season: "HISTÓRICO",
  },
  medal_runnerup_steam: {
    id: "medal_runnerup_steam",
    name: "Medalha de Vice-Campeão CJ",
    description: "Medalha pesada em prata esterlina com fita listrada em ciano e laranja FACEIT.",
    category: "steam_legacy",
    tier: "silver",
    assetUrl: "/assets/emblems/medal-runnerup-steam.png",
    criteria: "Alcançar a Grande Final (Vice-Campeão) de uma edição da Copa Junge com conta Steam vinculada.",
    season: "HISTÓRICO",
  },
  pin_veteran_steam: {
    id: "pin_veteran_steam",
    name: "Pin de Jogador Verificado",
    description: "Insígnia hexagonal em titânio e neon ciano com a engrenagem clássica da Steam.",
    category: "steam_legacy",
    tier: "diamond",
    assetUrl: "/assets/emblems/pin-veteran-steam.png",
    criteria: "Conectar com sucesso uma conta Steam válida e ativa ao portal Copa Junge.",
    season: "GERAL",
  },
  badge_team_refluxo: {
    id: "badge_team_refluxo",
    name: "Pin de Atleta: Refluxo",
    description: "Pin esmaltado em metal envelhecido com o escudo oficial e relâmpago da equipe Refluxo.",
    category: "team_pin",
    tier: "bronze",
    assetUrl: "/assets/emblems/badge-team-refluxo.png",
    criteria: "Haver integrado a escalação oficial da equipe Refluxo em edições da Copa Junge.",
    season: "CJ7",
  },
  badge_team_luminoia: {
    id: "badge_team_luminoia",
    name: "Pin de Atleta: Luminoia Gaming",
    description: "Pin metálico com o escudo oficial neon e coroa da equipe Luminoia Gaming.",
    category: "team_pin",
    tier: "bronze",
    assetUrl: "/assets/emblems/badge-team-luminoia.png",
    criteria: "Haver integrado a escalação oficial da equipe Luminoia Gaming na Copa Junge.",
    season: "CJ7",
  },
  badge_team_pina: {
    id: "badge_team_pina",
    name: "Pin de Atleta: Pina Gaming",
    description: "Pin em esmalte tático com o abacaxi de combate e escudo da Pina Gaming.",
    category: "team_pin",
    tier: "bronze",
    assetUrl: "/assets/emblems/badge-team-pina.png",
    criteria: "Haver integrado a escalação oficial da equipe Pina Gaming na Copa Junge.",
    season: "CJ7",
  },
  badge_team_gnus: {
    id: "badge_team_gnus",
    name: "Pin de Atleta: Gnus Gladiators",
    description: "Pin bélico com o elmo clássico de gladiador e brasão escarlate da Gnus Gladiators.",
    category: "team_pin",
    tier: "bronze",
    assetUrl: "/assets/emblems/badge-team-gnus.png",
    criteria: "Haver integrado a escalação oficial da equipe Gnus Gladiators na Copa Junge.",
    season: "CJ7",
  },
  badge_team_semxocah: {
    id: "badge_team_semxocah",
    name: "Pin de Atleta: Sem Xocah",
    description: "Pin eletrizante em titânio e laranja FACEIT com o raio dinâmico da equipe Sem Xocah.",
    category: "team_pin",
    tier: "bronze",
    assetUrl: "/assets/emblems/badge-team-semxocah.png",
    criteria: "Haver integrado a escalação oficial da equipe Sem Xocah na Copa Junge.",
    season: "CJ7",
  },
  badge_team_natus: {
    id: "badge_team_natus",
    name: "Pin de Atleta: Natus Vintchere",
    description: "Pin lendário em ouro e preto com o brasão de campeões da Natus Vintchere.",
    category: "team_pin",
    tier: "bronze",
    assetUrl: "/assets/emblems/badge-team-natus.png",
    criteria: "Haver integrado a escalação oficial da equipe Natus Vintchere na Copa Junge.",
    season: "CJ7",
  },
  trophy_pastola_gold: {
    id: "trophy_pastola_gold",
    name: "Campeão do Pastola",
    description: "Troféu monumental em ouro 24k com pastel lapidado em relevo no brasão central e placa comemorativa.",
    category: "trophy_pastola",
    tier: "gold",
    assetUrl: "/assets/emblems/trophy-pastola-gold.png",
    criteria: "1º Lugar Geral no ranking do Pastômetro da temporada.",
    season: "COPA_JUNGE_7",
  },
  trophy_pastola_silver: {
    id: "trophy_pastola_silver",
    name: "Vice-Campeão do Pastola",
    description: "Prata esterlina polida com reflexos cromados frios e acabamento de alta relojoaria.",
    category: "trophy_pastola",
    tier: "silver",
    assetUrl: "/assets/emblems/trophy-pastola-silver.png",
    criteria: "2º Lugar Geral no ranking do Pastômetro da temporada.",
    season: "COPA_JUNGE_7",
  },
  trophy_pastola_bronze: {
    id: "trophy_pastola_bronze",
    name: "3º Lugar do Pastola",
    description: "Bronze maciço com base em pedra ardósia e louros esculpidos.",
    category: "trophy_pastola",
    tier: "bronze",
    assetUrl: "/assets/emblems/trophy-pastola-bronze.png",
    criteria: "3º Lugar Geral no ranking do Pastômetro da temporada.",
    season: "COPA_JUNGE_7",
  },
  trophy_pickem_gold: {
    id: "trophy_pickem_gold",
    name: "Campeão Geral Pick'em",
    description: "Taça dourada coroada com retículo tático de mira e globo de cristal.",
    category: "trophy_pickem",
    tier: "gold",
    assetUrl: "/assets/emblems/trophy-pickem-gold.png",
    criteria: "1º Lugar na pontuação geral somada do Pick'em da Copa Junge 7.",
    season: "COPA_JUNGE_7",
  },
  trophy_pickem_silver: {
    id: "trophy_pickem_silver",
    name: "Vice-Campeão Pick'em",
    description: "Taça prateada com insígnias táticas e base em granito escuro.",
    category: "trophy_pickem",
    tier: "silver",
    assetUrl: "/assets/emblems/trophy-pickem-silver.png",
    criteria: "2º Lugar na pontuação geral somada do Pick'em da Copa Junge 7.",
    season: "COPA_JUNGE_7",
  },
  trophy_pickem_bronze: {
    id: "trophy_pickem_bronze",
    name: "3º Lugar Geral Pick'em",
    description: "Taça de bronze com detalhes em cobre escovado e brasão em relevo.",
    category: "trophy_pickem",
    tier: "bronze",
    assetUrl: "/assets/emblems/trophy-pickem-bronze.png",
    criteria: "3º Lugar na pontuação geral somada do Pick'em da Copa Junge 7.",
    season: "COPA_JUNGE_7",
  },
  coin_pickem_group_stage: {
    id: "coin_pickem_group_stage",
    name: "Moeda Fase de Grupos",
    description: "Medalhão circular em metal bélico e latão envelhecido com grade tática de radar, borda serrilhada e gravação em relevo Copa Junge · Fase de Grupos.",
    category: "coin",
    tier: "bronze",
    assetUrl: "/assets/emblems/coin-pickem-group-stage.png",
    criteria: "Ativar o passe ou enviar os palpites da Fase de Grupos antes do início da Rodada 1.",
    season: "COPA_JUNGE_7",
  },
  coin_playoff_bronze: {
    id: "coin_playoff_bronze",
    name: "Moeda Playoffs Bronze",
    description: "Bronze metálico polido com insígnia oficial da Copa Junge 7 e estrela de veterano.",
    category: "coin",
    tier: "bronze",
    assetUrl: "/assets/emblems/coin-playoff-bronze.png",
    criteria: "Completar de 1 a 2 desafios oficiais da Copa Junge 7.",
    season: "COPA_JUNGE_7",
  },
  coin_playoff_silver: {
    id: "coin_playoff_silver",
    name: "Moeda Playoffs Prata",
    description: "Prata esterlina fosca com borda chanfrada e reflexos frios de estúdio.",
    category: "coin",
    tier: "silver",
    assetUrl: "/assets/emblems/coin-playoff-silver.png",
    criteria: "Completar 3 desafios oficiais da CJ7 (inclui 5 acertos na fase de grupos).",
    season: "COPA_JUNGE_7",
  },
  coin_playoff_gold: {
    id: "coin_playoff_gold",
    name: "Moeda Playoffs Ouro",
    description: "Ouro amarelo reluzente com os louros da vitória e brasão da Copa Junge 7 em alto relevo.",
    category: "coin",
    tier: "gold",
    assetUrl: "/assets/emblems/coin-playoff-gold.png",
    criteria: "Completar 4 desafios oficiais (inclui envio dos palpites de playoffs).",
    season: "COPA_JUNGE_7",
  },
  coin_playoff_emerald: {
    id: "coin_playoff_emerald",
    name: "Moeda Playoffs Esmeralda",
    description: "Placa central de malaquita esmeralda lapidada com moldura dourada e aura verde.",
    category: "coin",
    tier: "emerald",
    assetUrl: "/assets/emblems/coin-playoff-emerald.png",
    criteria: "Completar 5 desafios oficiais (acertou ambos os finalistas das Semis).",
    season: "COPA_JUNGE_7",
  },
  coin_playoff_diamond: {
    id: "coin_playoff_diamond",
    name: "Moeda Playoffs Diamante",
    description: "Cristal facetado de diamante com prisma ciano brilhante e moldura de titânio. Conquista suprema!",
    category: "coin",
    tier: "diamond",
    assetUrl: "/assets/emblems/coin-playoff-diamond.png",
    criteria: "100% de precisão: completou todos os 6 desafios e cravou o Campeão da Copa Junge 7!",
    season: "COPA_JUNGE_7",
  },
};

export const INITIAL_USER_EMBLEMS: UserEmblem[] = [];
