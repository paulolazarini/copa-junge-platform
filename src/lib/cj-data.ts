import scoutData from "../../public/data/scout-cj7.json";
import { playerPhoto } from "./player-photo";

export interface PlayerStats {
  position: number;
  rankingPoints: number;
  peakRankingPoints: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  kd: number;
  adr: number;
  rating: number;
  headshotPercentage: number;
  currentStreak: number;
  longestWinStreak: number;
  activeSeasonsCount: number;
}

export interface TacticalStats {
  firstKills: number;
  firstDeaths: number;
  firstKillRate: number;
  clutch1v1: number;
  clutchWins: number;
  clutchAttempts: number;
  clutchRate: number;
  utilityDamage: number;
  flashSuccesses: number;
  pentaKills: number;
  knifeKills: number;
}

export interface PlayerMapStat {
  id: string;
  name: string;
  short: string;
  matches: number;
  wins: number;
  losses: number;
  winRate: number;
  avgRating: number;
  avgAdr: number;
}

export interface Participant {
  id: string;
  name: string;
  statsNickname: string;
  role: "captain" | "player";
  pote: number | null;
  simulatorPR: number;
  country: string;
  avatar: string;
  steam64: string;
  faceit: { elo: number; level: number };
  statsCJ: PlayerStats;
  tactical: TacticalStats;
  maps: Record<string, PlayerMapStat>;
}

export interface Award {
  id: string;
  title: string;
  category: string;
  icon: string;
  knifeImg: string | null;
  leader: {
    nickname: string;
    avatar: string;
    pot: number | null;
    value: string;
    label: string;
    subtext: string;
  };
}

const PLAYER_PHOTO_MAP: Record<string, string> = {
  umone1: "/assets/players/umone1.jpg",
  iagolas: "/assets/players/iagolas.jpg",
  daftzera: "/assets/players/daftzera.jpg",
  lbasqueira: "/assets/players/lbasqueira.jpg",
  jubalecsttv: "/assets/players/jubalecsttv.jpg",
  imb4: "/assets/players/imb4.jpg",
  rhandreco: "/assets/players/rhandreco.jpg",
  nollan9: "/assets/players/nollan9.jpg",
  leon1d4s: "/assets/players/leon1d4s.jpg",
  pauletovski: "/assets/players/pauletovski.jpg",
  bobz1k4hs: "/assets/players/bobz1k4hs.jpg",
  roxu__: "/assets/players/roxu__.jpg",
  "snoop-d0gg": "/assets/players/snoop-d0gg.jpg",
  "l1ttle-xddd": "/assets/players/l1ttle-xddd.jpg",
  polippera: "/assets/players/polippera.jpg",
  mromanino: "/assets/players/mromanino.jpg",
  r1tzx: "/assets/players/r1tzx.jpg",
  tohru_sc: "/assets/players/tohru_sc.jpg",
  dhigo92: "/assets/players/dhigo92.jpg",
  "jungee-": "/assets/players/jungee-.jpg",
  cissuu: "/assets/players/cissuu.jpg",
  caiosergioo: "/assets/players/caiosergioo.jpg",
  pedr0bear: "/assets/players/pedr0bear.jpg",
  _hotz: "/assets/players/_hotz.jpg",
  zorkk: "/assets/players/zorkk.jpg",
  kgadoo: "/assets/players/kgadoo.jpg",
  mwtheus: "/assets/players/mwtheus.jpg",
  medzr: "https://distribution.faceit-cdn.net/images/9c381c8b-efb2-4d2c-9bf5-c6fe84620600.jpg",
  leo1800: "/assets/players/leo1800.jpg",
  snalpinha: "/assets/players/snalpinha.jpg",
};

export function getPlayerPhoto(name: string, fallbackAvatar?: string): string {
  return playerPhoto(name, PLAYER_PHOTO_MAP[name.toLowerCase().trim()] || fallbackAvatar);
}

export function getAllParticipants(): Participant[] {
  return (scoutData.participants as unknown as Participant[]) || [];
}

export function getPodiumPlayers(): Participant[] {
  const participants = getAllParticipants();
  return [...participants]
    .sort((a, b) => (b.statsCJ?.rankingPoints || 0) - (a.statsCJ?.rankingPoints || 0))
    .slice(0, 3);
}

export function getAwards(): Award[] {
  const players = getAllParticipants();
  if (!players.length) return [];

  const top = (fn: (p: Participant) => number) =>
    [...players].sort((a, b) => fn(b) - fn(a))[0];

  const artilheiro = top((p) => p.statsCJ.matchesPlayed * (p.statsCJ.kd > 0 ? p.statsCJ.kd : 1));
  const dano = top((p) => p.statsCJ.adr);
  const hs = top((p) => p.statsCJ.headshotPercentage);
  const clutch = top((p) => p.tactical.clutchWins);
  const faca = top((p) => p.tactical.knifeKills);
  const ace = top((p) => p.tactical.pentaKills);
  const guerreiro = top((p) => p.statsCJ.matchesPlayed);
  const utility = top((p) => p.tactical.utilityDamage);
  const flash = top((p) => p.tactical.flashSuccesses);

  return [
    {
      id: "artilheiro",
      title: "Artilheiro da Temporada",
      category: "ELIMINAÇÕES & EFICIÊNCIA",
      icon: "🎯",
      knifeImg: "/assets/knives/1st.png",
      leader: {
        nickname: artilheiro.name,
        avatar: getPlayerPhoto(artilheiro.name, artilheiro.avatar),
        pot: artilheiro.pote,
        value: `${artilheiro.statsCJ.kd.toFixed(2)} K/D`,
        label: `${artilheiro.statsCJ.matchesPlayed} jogos`,
        subtext: "Maior eficiência de abates",
      },
    },
    {
      id: "mestre-dano",
      title: "Mestre do Dano",
      category: "IMPACTO CONSTANTE",
      icon: "💥",
      knifeImg: null,
      leader: {
        nickname: dano.name,
        avatar: getPlayerPhoto(dano.name, dano.avatar),
        pot: dano.pote,
        value: `${dano.statsCJ.adr.toFixed(1)} ADR`,
        label: `${dano.statsCJ.matchesPlayed} partidas`,
        subtext: "Média altíssima de dano por round",
      },
    },
    {
      id: "hs-king",
      title: "Headshot King",
      category: "MIRA CIRÚRGICA",
      icon: "👑",
      knifeImg: null,
      leader: {
        nickname: hs.name,
        avatar: getPlayerPhoto(hs.name, hs.avatar),
        pot: hs.pote,
        value: `${hs.statsCJ.headshotPercentage.toFixed(1)}% HS`,
        label: `${hs.statsCJ.matchesPlayed} jogos`,
        subtext: "Precisão letal de primeiro tiro",
      },
    },
    {
      id: "clutch-master",
      title: "Clutch Master",
      category: "FRIEZA SOB PRESSÃO",
      icon: "🛡️",
      knifeImg: "/assets/knives/2nd.png",
      leader: {
        nickname: clutch.name,
        avatar: getPlayerPhoto(clutch.name, clutch.avatar),
        pot: clutch.pote,
        value: `${clutch.tactical.clutchWins} Clutches`,
        label: `${clutch.tactical.clutch1v1} em 1v1`,
        subtext: "Conversão decisiva no pós-plant",
      },
    },
    {
      id: "faca-ouro",
      title: "Faca de Ouro",
      category: "HUMILHAÇÃO COMPETITIVA",
      icon: "🔪",
      knifeImg: "/assets/knives/1st.png",
      leader: {
        nickname: faca.name,
        avatar: getPlayerPhoto(faca.name, faca.avatar),
        pot: faca.pote,
        value: `${faca.tactical.knifeKills} Facadas`,
        label: "Abates no ferro",
        subtext: "Coragem e audácia em combate",
      },
    },
    {
      id: "ace-master",
      title: "Ace Master",
      category: "EXTERMÍNIO COMPLETO",
      icon: "⭐",
      knifeImg: null,
      leader: {
        nickname: ace.name,
        avatar: getPlayerPhoto(ace.name, ace.avatar),
        pot: ace.pote,
        value: `${ace.tactical.pentaKills} Aces`,
        label: "Pentakills confirmados",
        subtext: "Limpou o round sozinho",
      },
    },
    {
      id: "guerreiro",
      title: "Guerreiro da Season",
      category: "DEDICAÇÃO & RESILIÊNCIA",
      icon: "⚔️",
      knifeImg: null,
      leader: {
        nickname: guerreiro.name,
        avatar: getPlayerPhoto(guerreiro.name, guerreiro.avatar),
        pot: guerreiro.pote,
        value: `${guerreiro.statsCJ.matchesPlayed} Jogos`,
        label: `${guerreiro.statsCJ.wins}V - ${guerreiro.statsCJ.losses}D`,
        subtext: "Atleta com maior presença em campo",
      },
    },
    {
      id: "utility-king",
      title: "Mago das Granadas",
      category: "SUPORTE ESTRATÉGICO",
      icon: "💣",
      knifeImg: null,
      leader: {
        nickname: utility.name,
        avatar: getPlayerPhoto(utility.name, utility.avatar),
        pot: utility.pote,
        value: `${utility.tactical.utilityDamage.toLocaleString("pt-BR")} UD`,
        label: "Dano utilitário acumulado",
        subtext: "HEs e molotovs cirúrgicas",
      },
    },
    {
      id: "flash-master",
      title: "Rei da Flashbang",
      category: "CONTROLE DE VISÃO",
      icon: "⚡",
      knifeImg: null,
      leader: {
        nickname: flash.name,
        avatar: getPlayerPhoto(flash.name, flash.avatar),
        pot: flash.pote,
        value: `${flash.tactical.flashSuccesses.toLocaleString("pt-BR")} Flashes`,
        label: "Cegueiras em adversários",
        subtext: "Abertura facilitada para a equipe",
      },
    },
  ];
}

export const ACTIVE_MAPS = [
  { id: "de_mirage", name: "Mirage", short: "MIR", bg: "/assets/maps/bgs/de_mirage.jpg" },
  { id: "de_inferno", name: "Inferno", short: "INF", bg: "/assets/maps/bgs/de_inferno.jpg" },
  { id: "de_nuke", name: "Nuke", short: "NUK", bg: "/assets/maps/bgs/de_nuke.jpg" },
  { id: "de_ancient", name: "Ancient", short: "ANC", bg: "/assets/maps/bgs/de_ancient.jpg" },
  { id: "de_anubis", name: "Anubis", short: "ANB", bg: "/assets/maps/bgs/de_anubis.jpg" },
  { id: "de_dust2", name: "Dust II", short: "D2", bg: "/assets/maps/bgs/de_dust2.jpg" },
  { id: "de_cache", name: "Cache", short: "CCH", bg: "/assets/maps/bgs/de_cache.jpg" },
];

export const CJ7_ROUND_LABELS = ['18 e 19 out', '25 e 26 out', '08 e 09 nov', '15 e 16 nov', '22 e 23 nov'] as const;

export const CJ7_GROUP_MATCHES = [
  { id: 'r1-1', round: 1, home: 'imb4', away: 'iagolas', scheduledAt: '2026-10-18T19:00:00-03:00' },
  { id: 'r1-2', round: 1, home: 'lbasqueira', away: 'jubalecsttv', scheduledAt: '2026-10-18T21:00:00-03:00' },
  { id: 'r1-3', round: 1, home: 'umone1', away: 'daftzera', scheduledAt: '2026-10-19T21:00:00-03:00' },
  { id: 'r2-1', round: 2, home: 'jubalecsttv', away: 'daftzera', scheduledAt: '2026-10-25T19:00:00-03:00' },
  { id: 'r2-2', round: 2, home: 'iagolas', away: 'umone1', scheduledAt: '2026-10-25T21:00:00-03:00' },
  { id: 'r2-3', round: 2, home: 'imb4', away: 'lbasqueira', scheduledAt: '2026-10-26T21:00:00-03:00' },
  { id: 'r3-1', round: 3, home: 'lbasqueira', away: 'umone1', scheduledAt: '2026-11-08T19:00:00-03:00' },
  { id: 'r3-2', round: 3, home: 'iagolas', away: 'daftzera', scheduledAt: '2026-11-08T21:00:00-03:00' },
  { id: 'r3-3', round: 3, home: 'imb4', away: 'jubalecsttv', scheduledAt: '2026-11-09T21:00:00-03:00' },
  { id: 'r4-1', round: 4, home: 'lbasqueira', away: 'daftzera', scheduledAt: '2026-11-15T19:00:00-03:00' },
  { id: 'r4-2', round: 4, home: 'imb4', away: 'umone1', scheduledAt: '2026-11-15T21:00:00-03:00' },
  { id: 'r4-3', round: 4, home: 'iagolas', away: 'jubalecsttv', scheduledAt: '2026-11-16T21:00:00-03:00' },
  { id: 'r5-1', round: 5, home: 'jubalecsttv', away: 'umone1', scheduledAt: '2026-11-22T19:00:00-03:00' },
  { id: 'r5-2', round: 5, home: 'imb4', away: 'daftzera', scheduledAt: '2026-11-22T21:00:00-03:00' },
  { id: 'r5-3', round: 5, home: 'iagolas', away: 'lbasqueira', scheduledAt: '2026-11-23T21:00:00-03:00' },
];

export const CJ7_PLAYOFFS = [
  { id: 'semifinal1', label: 'Semifinal 1', date: '2026-11-29', time: '19:00', home: '2º colocado', away: '3º colocado' },
  { id: 'semifinal2', label: 'Semifinal 2', date: '2026-11-30', time: '21:00', home: '1º colocado', away: '4º colocado' },
  { id: 'final', label: 'Final CJ7', date: '2026-12-06', time: '21:00', home: 'Vencedor Semifinal 1', away: 'Vencedor Semifinal 2' },
];
export { CJ7_TEAMS } from "@/components/portal/portal-data";

export const CJ7_OFFICIAL_ROSTERS: Record<string, string[]> = {
  jubalecsttv: ['JubalecsTTV', 'rhandreco', 'L1TTLE-xddd', 'caiosergioo', 'zorKk'],
  iagolas: ['iAgoLas', 'nollan9', 'R1tzx', 'Cissuu', 'KgAdOo'],
  imb4: ['imb4', 'LEON1D4S', 'polippera', 'jungee-', 'MedzR'],
  daftzera: ['daftzera', 'Pauletovski', 'Mromanino', 'pedr0bear', 'mwtheus'],
  lbasqueira: ['LBasqueira', 'bobz1k4hs', 'Snoop-D0gg', '_hoTz', 'SnalpinhA'],
  umone1: ['umone1', 'Roxu__', 'tohru_sc', 'dhigo92', 'Leo1800'],
};

export function getCJ7TeamRoster(teamId: string): Participant[] {
  const normId = teamId.toLowerCase();
  const playerNames = CJ7_OFFICIAL_ROSTERS[normId] || [];
  const participants = getAllParticipants();
  const playerMap = new Map(participants.map((p) => [p.name.toLowerCase(), p]));

  return playerNames
    .map((name) => playerMap.get(name.toLowerCase()))
    .filter((p): p is Participant => Boolean(p));
}
