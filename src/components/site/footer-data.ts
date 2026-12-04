// Dados do footer (spec Design Bot 23/10/2026). Só rotas que existem em src/app
// (verificadas 200 no preview). Itens com placeholder na spec ficam de fora até
// haver fonte real: redes sociais, e-mail, CNPJ, termos, privacidade, "Como funciona".
export type FooterIcon =
  | "home" | "calendar" | "leaderboard" | "conference" | "combo-chart" | "shuffle"
  | "checked-checkbox" | "trophy" | "handshake" | "ticket" | "time-machine" | "gift"
  | "user-male-circle" | "help";

export interface FooterLink { label: string; href: string; icon: FooterIcon; description: string }
export interface FooterGroup { id: string; title: string; links: FooterLink[] }

export const FOOTER_GROUPS: FooterGroup[] = [
  { id: "competicao", title: "Competição", links: [
    { label: "Início", href: "/", icon: "home", description: "Hub com tudo da edição atual" },
    { label: "Partidas", href: "/partidas", icon: "calendar", description: "Agenda, resultados e partidas ao vivo" },
    { label: "Classificação", href: "/classificacao", icon: "leaderboard", description: "Tabela dos grupos e o caminho dos playoffs" },
    { label: "Times", href: "/times", icon: "conference", description: "Elencos e capitães de cada equipe" },
    { label: "Stats", href: "/stats", icon: "combo-chart", description: "Rating, K/D, ADR e destaques por jogador" },
    { label: "Rating Léo", href: "/rating-leo", icon: "combo-chart", description: "Rating das demos, armas, utilitárias e mapas" },
    { label: "Draft", href: "/draft", icon: "shuffle", description: "Simule o draft: potes, capitães e rodadas" },
  ] },
  { id: "jogue-junto", title: "Jogue junto", links: [
    { label: "Pick'em", href: "/pickem", icon: "checked-checkbox", description: "Palpite nos vencedores de cada rodada" },
    { label: "Pastola", href: "/fantasy", icon: "trophy", description: "Fantasy: escale 5, escolha o capitão e respeite o teto" },
    { label: "Apostuca", href: "/apostuca", icon: "handshake", description: "Apostas entre amigos (separado do Pick'em)" },
    { label: "Rifas", href: "/rifas", icon: "ticket", description: "Reserve números e acompanhe o sorteio" },
  ] },
  { id: "memoria", title: "Memória", links: [
    { label: "Histórico", href: "/historico", icon: "time-machine", description: "Edições e campeões anteriores" },
    { label: "Wrapped", href: "/wrapped", icon: "gift", description: "Sua retrospectiva da temporada" },
  ] },
  { id: "ajuda", title: "Ajuda e conta", links: [
    { label: "Minha conta", href: "/conta", icon: "user-male-circle", description: "Perfil, username e vínculo FACEIT" },
    { label: "Suporte", href: "/suporte", icon: "help", description: "Dúvidas, problemas e contato" },
  ] },
];

/** Sem URL oficial no repo: logo sem link (igual ao legado modules/cj7-sponsors.mjs). */
export interface Sponsor { name: string; alt: string; src: string; width: number; height: number; url?: string }
export const CJ7_SPONSORS: Sponsor[] = [
  { name: "ClansBR", alt: "ClansBR", src: "/assets/sponsors/cj7/clans-branco.png", width: 480, height: 125 },
  { name: "Flabicar Veículos", alt: "Flabicar Veículos", src: "/assets/sponsors/cj7/flabicar-verde.png", width: 480, height: 150 },
];

/** Mesma regra do legado (shouldShowCJ7Sponsors). */
export function shouldShowCJ7Sponsors(season: { key?: string; type?: string } | null | undefined): boolean {
  return season?.key === "COPA_JUNGE_7" && season?.type === "tournament";
}
