"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  getGeneralRewindData,
  getAllRewindPlayers,
  getPersonalRewindData,
  type GeneralRewindData,
  type PersonalRewindData
} from "@/lib/rewind/cj7-rewind-data";
import { useSession } from "@/lib/legacy/runtime";
import { RatingLeoChart, type RoundEvolution } from "@/components/rating-leo/RatingLeoChart";
import "@/styles/rewind.css";
import "@/styles/rating-leo.css";

interface SlideDef {
  id: string;
  tag: string;
  navTitle: string;
  accent: "orange" | "cyan" | "green" | "red" | "amber";
  kicker: string;
  title: string;
  subtitle?: string;
}

const GERAL_SLIDES_META: SlideDef[] = [
  { id: "abertura", tag: "FASE DE GRUPOS", navTitle: "Abertura CJ7", accent: "orange", kicker: "COPA JUNGE 7 • FASE DE GRUPOS", title: "CJ REWIND:\nOS NÚMEROS QUE MARCARAM OS GRUPOS", subtitle: "Cinco rodadas, seis equipes e dezenas de mapas homologados. Reviva os recordes e as atuações históricas da primeira fase da CJ7." },
  { id: "mvp", tag: "LÍDER DOS GRUPOS", navTitle: "Melhor Rating Geral", accent: "orange", kicker: "MELHOR RATING GERAL • FASE DE GRUPOS", title: "DOMÍNIO ABSOLUTO NO SERVIDOR", subtitle: "O atleta que ditou o ritmo dos confrontos e fechou a fase classificatória no topo do ranking individual." },
  { id: "best-map-pot", tag: "RECORDES EM 1 MAPA", navTitle: "Melhor em 1 Mapa (Pote)", accent: "green", kicker: "MELHOR RATING EM 1 MAPA • POR POTE", title: "ATUAÇÕES DE GALA EM MAPA ÚNICO", subtitle: "A maior performance individual registrada em um único mapa durante a Fase de Grupos, dividida por pote." },
  { id: "worst-map-pot", tag: "NOITE DIFÍCIL", navTitle: "Pior Rating 1 Mapa (Pote)", accent: "red", kicker: "PIOR RATING EM 1 MAPA • POR POTE", title: "UM MAPA PARA ESQUECER", subtitle: "O jogo em que nada encaixou. O mapa mais desafiador enfrentado por um atleta de cada pote na competição." },
  { id: "dream-team", tag: "DREAM TEAM CJ7", navTitle: "Seleção dos Grupos (P1–P5)", accent: "cyan", kicker: "MELHOR TIME HIPOTÉTICO • RATING FINAL DOS GRUPOS", title: "A SELEÇÃO IDEAL DE CADA POTE", subtitle: "Formação composta pelo jogador de maior rating acumulado em cada pote (P1 a P5)." },
  { id: "hs-percent", tag: "MIRA CIRÚRGICA", navTitle: "Precisão HS% (Kills/HS)", accent: "orange", kicker: "MAIOR HS% • PROPORÇÃO KILLS / HEADSHOTS", title: "SÓ NA CABEÇA", subtitle: "Atletas com maior precisão cirúrgica de mira na Fase de Grupos (mínimo de 5 mapas e 50 abates)." },
  { id: "volume-kills", tag: "VOLUME DE FOGO", navTitle: "Mais Kills vs. Menos Kills", accent: "orange", kicker: "VOLUME DE ABATES • FASE DE GRUPOS", title: "MÁQUINA DE KILLS VS. MODO FURTIVO", subtitle: "O topo e a base em eliminações absolutas registradas ao longo das 5 rodadas da Fase de Grupos." },
  { id: "longest-shortest", tag: "EXTREMOS DE PARTIDAS", navTitle: "Jogo Mais Longo vs. Curto", accent: "cyan", kicker: "EXTREMOS DE DURAÇÃO • PARTIDAS DOS GRUPOS", title: "DO OVERTIME INFINITO AO ATROPELO", subtitle: "A partida mais disputada até a exaustão contra a vitória mais avassaladora da primeira fase." },
  { id: "utility-damage", tag: "TACTICAL IMPACT", navTitle: "Utility Damage (UD Total)", accent: "green", kicker: "MAIOR UTILITY DAMAGE • JOGOS / UD TOTAL", title: "CHUVA DE HE E MOLOTOV", subtitle: "O atleta que mais desgastou os adversários com utilitários perfeitos nas 5 rodadas." },
  { id: "clutch-king", tag: "SANGUE FRIO", navTitle: "Clutch King (1vX)", accent: "cyan", kicker: "SUGESTÃO EXTRA 1 • SANGUE FRIO EM 1vX", title: "CLUTCH KING DOS GRUPOS", subtitle: "Os reis das situações de desvantagem numérica com vitórias decisivas de 1v1 e 1v2 nas demos." },
  { id: "maps-sides", tag: "METAGAME CJ7", navTitle: "Mapa Mais Jogado & CT/TR", accent: "orange", kicker: "SUGESTÃO EXTRA 2 • METAGAME DOS GRUPOS", title: "MAPA MAIS JOGADO & LADO DOMINANTE", subtitle: "O território favorito das equipes e o equilíbrio tático entre Ataque e Defesa." },
  { id: "pickem", tag: "PICK'EM CJ7", navTitle: "Pick'em: Acertos vs. Erros", accent: "cyan", kicker: "PICK'EM • FASE DE GRUPOS", title: "ORÁCULO VS. ZIKA DO PICK'EM", subtitle: "Os maiores estrategistas de palpites contra os que não acertaram nem a moeda." },
  { id: "pastola", tag: "FANTASY PASTOLA", navTitle: "Pastola: Maior vs. Menor", accent: "orange", kicker: "PASTOLA • PONTUAÇÃO ACUMULADA", title: "MITOS VS. ZERADOS DO PASTOLA", subtitle: "Os dirigentes que escalaram com perfeição contra os que amargaram a lanterna do fantasy." },
  { id: "pastuca-geral", tag: "ECONOMIA PASTUCA", navTitle: "Pastuca Geral: Topo vs. Fundo", accent: "amber", kicker: "PASTUCA GERAL • SALDO ACUMULADO", title: "MAGNATAS VS. FALIDOS DA CJ7", subtitle: "O saldo final em $PSTC consolidando fantasy, apostas e bônus na primeira fase." },
  { id: "pastuca-pastola", tag: "VALORIZAÇÃO PASTOLA", navTitle: "Pastuca no Pastola", accent: "green", kicker: "PASTUCA NO PASTOLA • VALORIZAÇÃO DE ELENCO", title: "TRADER DO MERCADO VS. MÃO DE ALFACE", subtitle: "Quem soube comprar na baixa e vender na alta no mercado de ações do Pastola." },
  { id: "apostola", tag: "APOSTOLA CJ7", navTitle: "Apostola: Ganhos vs. Perdas", accent: "orange", kicker: "APOSTOLA • PALPITES & ODDS", title: "REI DAS ODDS VS. DOADOR DA BANCA", subtitle: "O maior apostador com green na carteira contra quem financiou a alegria alheia." },
  { id: "poster-geral", tag: "CARD COMPARTILHÁVEL", navTitle: "Poster Resumo CJ7", accent: "orange", kicker: "RESUMO OFICIAL • COPA JUNGE 7", title: "POSTER DA FASE DE GRUPOS", subtitle: "Os números e campeões de estatística consolidados da primeira fase da CJ7." },
];

const PESSOAL_SLIDES_META: SlideDef[] = [
  { id: "p-capa", tag: "SUA JORNADA NA CJ7", navTitle: "Capa do seu Rewind", accent: "cyan", kicker: "CONTA FACEIT VINCULADA", title: "SUA JORNADA NA CJ7", subtitle: "Seus números exclusivos na Fase de Grupos da Copa Junge 7." },
  { id: "p-pico-piso", tag: "ALTOS E BAIXOS", navTitle: "Seus Mapas Extremos", accent: "green", kicker: "SEUS EXTREMOS EM 1 MAPA", title: "QUANDO VOCÊ CARREGOU VS. QUANDO SOFREU", subtitle: "Sua partida mais dominante contra o confronto onde o jogo não encaixou." },
  { id: "p-evolucao", tag: "SUA CONSTÂNCIA", navTitle: "Evolução por Rodada", accent: "orange", kicker: "RATING POR RODADA • R1 A R5", title: "SUA REGULARIDADE NO SERVIDOR", subtitle: "Acompanhe o seu Rating Léo por rodada e a trajetória da sua média acumulada nas 5 rodadas da CJ7." },
  { id: "p-dna", tag: "TELEMETRIA PESSOAL", navTitle: "Seu DNA de Combate", accent: "green", kicker: "SEU ESTILO DE JOGO NA CJ7", title: "ARQUÉTIPO: COMBATE", subtitle: "Como o algoritmo classificou seu impacto tático com base em HS%, clutches e utilitários." },
  { id: "p-mapa", tag: "TERRITÓRIO", navTitle: "Seu Mapa Favorito", accent: "cyan", kicker: "ONDE VOCÊ MAIS BRILHOU", title: "DONO DO MAPA", subtitle: "A arena onde seu aproveitamento e rating atingiram o ápice." },
  { id: "p-poster", tag: "CARD INDIVIDUAL", navTitle: "Poster Pessoal", accent: "orange", kicker: "SEU CARD OFICIAL", title: "COMPARTILHE SEU CJ REWIND", subtitle: "Seu poster consolidado pronto para envio nas redes e grupos." },
];

export function Cj7RewindApp() {
  const session = useSession();
  const generalData = useMemo<GeneralRewindData>(() => getGeneralRewindData(), []);
  const allPlayers = useMemo<PersonalRewindData[]>(() => getAllRewindPlayers(), []);

  // State
  const [mode, setMode] = useState<"geral" | "pessoal">("geral");
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [isShareView, setIsShareView] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [faceitProfile, setFaceitProfile] = useState<{
    faceit_player_id?: string;
    faceit_nickname?: string;
    faceit_avatar_url?: string;
  } | null>(null);
  const [isCheckingFaceit, setIsCheckingFaceit] = useState<boolean>(true);

  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const storyBodyRef = useRef<HTMLDivElement>(null);
  const exportFrameRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Check FACEIT status via backend store endpoint
  useEffect(() => {
    let isMounted = true;
    async function checkFaceitStatus() {
      if (!session?.access_token) {
        setIsCheckingFaceit(false);
        return;
      }
      setIsCheckingFaceit(true);
      try {
        const res = await fetch("/api/faceit/connect/status", {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            Accept: "application/json",
          },
        });
        if (res.ok && isMounted) {
          const data = await res.json();
          if (data?.linked && data.profile) {
            setFaceitProfile(data.profile);
          }
        }
      } catch (err) {
        console.warn("[rewind] erro ao consultar status faceit:", err);
      } finally {
        if (isMounted) setIsCheckingFaceit(false);
      }
    }
    checkFaceitStatus();
    return () => {
      isMounted = false;
    };
  }, [session?.access_token]);

  // Determine user's linked athlete automatically
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get("view");
    const shareParam = params.get("share");
    if (viewParam === "share" || shareParam === "card" || shareParam === "view") {
      setIsShareView(true);
    }

    const modeParam = params.get("mode");
    if (modeParam === "pessoal" || modeParam === "geral") setMode(modeParam);

    const slideParam = parseInt(params.get("slide") || "", 10);
    if (!Number.isNaN(slideParam) && slideParam >= 0) setSlideIdx(slideParam);

    if (shareParam === "1" && viewParam !== "share") setShareOpen(true);
  }, []);

  // Automatic athlete resolution: match logged-in FACEIT account to CJ7 athletes
  const { matchedAthlete, isFaceitLinked, faceitNick } = useMemo(() => {
    const meta = session?.user?.user_metadata;
    const nickFromApi = (faceitProfile?.faceit_nickname || "").trim();
    const nickFromMeta = (meta?.faceit_nickname || meta?.username || meta?.nickname || "").trim();
    const hasFaceit = Boolean(
      faceitProfile?.faceit_player_id ||
      faceitProfile?.faceit_nickname ||
      meta?.faceit_player_id ||
      meta?.faceit_nickname
    );

    // Support query param for direct verified share link if present
    let playerParam = "";
    if (typeof window !== "undefined") {
      playerParam = (new URLSearchParams(window.location.search).get("player") || "").trim();
    }

    const emailCandidate = (session?.user?.email?.split("@")[0] || "").trim();
    const candidates = [playerParam, nickFromApi, nickFromMeta, emailCandidate].filter(Boolean);

    let athlete: PersonalRewindData | null = null;
    let resolvedNick: string | null = null;

    for (const cand of candidates) {
      athlete = getPersonalRewindData(cand);
      if (athlete) {
        resolvedNick = athlete.name;
        break;
      }
    }

    const isPublicShared = Boolean(playerParam && athlete);

    return {
      matchedAthlete: athlete,
      isFaceitLinked: hasFaceit || isPublicShared,
      faceitNick: resolvedNick || nickFromApi || nickFromMeta || playerParam || null,
    };
  }, [session, faceitProfile]);

  const activePersonalData = matchedAthlete || allPlayers[0];

  const currentSlides = useMemo(() => {
    return mode === "geral" ? GERAL_SLIDES_META : PESSOAL_SLIDES_META;
  }, [mode]);

  const activeSlideMeta = currentSlides[slideIdx] || currentSlides[0];

  const goToSlide = useCallback((idx: number) => {
    const total = currentSlides.length;
    setSlideIdx(((idx % total) + total) % total);
  }, [currentSlides.length]);

  const nextSlide = useCallback(() => goToSlide(slideIdx + 1), [goToSlide, slideIdx]);
  const prevSlide = useCallback(() => goToSlide(slideIdx - 1), [goToSlide, slideIdx]);

  const switchMode = (newMode: "geral" | "pessoal") => {
    setMode(newMode);
    setSlideIdx(0);
    setAutoplay(false);
    if (typeof window !== "undefined") {
      const u = new URL(window.location.href);
      u.searchParams.set("mode", newMode);
      u.searchParams.set("slide", "0");
      window.history.replaceState(null, "", u.toString());
    }
  };

  // Autoplay
  useEffect(() => {
    if (!autoplay) return;
    const timer = setInterval(() => {
      goToSlide(slideIdx + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoplay, slideIdx, goToSlide]);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (shareOpen) {
        if (e.key === "Escape") setShareOpen(false);
        return;
      }
      if (e.key === "ArrowRight") nextSlide();
      if (e.key === "ArrowLeft") prevSlide();
      if (e.key === " ") {
        e.preventDefault();
        setAutoplay((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [shareOpen, nextSlide, prevSlide]);

  // Canonical Share URL
  const getShareUrl = useCallback(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://copajunge.games";
    const u = new URL(origin + "/rewind");
    u.searchParams.set("view", "share");
    u.searchParams.set("mode", mode);
    u.searchParams.set("slide", String(slideIdx));
    if (mode === "pessoal" && activePersonalData) {
      u.searchParams.set("player", activePersonalData.name.toLowerCase());
    }
    return u.toString();
  }, [mode, slideIdx, activePersonalData]);

  // Copy Direct Link
  const handleCopyLink = () => {
    const shareUrl = getShareUrl();
    navigator.clipboard.writeText(shareUrl).then(() => {
      showToast("Link de compartilhamento copiado para a área de transferência!");
    }).catch(() => {
      showToast("Não foi possível copiar o link.");
    });
  };

  // Native share or clipboard fallback
  const handleShareNativeOrCopy = async () => {
    const shareUrl = getShareUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `CJ Rewind · ${activeSlideMeta.title.replace(/\n/g, " ")}`,
          text: `Confira essa tela do CJ Rewind da Copa Junge 7 (${activeSlideMeta.title.replace(/\n/g, " ")}):`,
          url: shareUrl,
        });
        showToast("Compartilhado com sucesso!");
        return;
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Link da versão de compartilhamento copiado!");
    } catch {
      showToast("Não foi possível copiar o link.");
    }
  };

  // Download High-Res PNG (1080x1350)
  const handleDownloadPng = async () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context not available");

      // Draw Branded Background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 1350);
      bgGrad.addColorStop(0, "#13131A");
      bgGrad.addColorStop(0.5, "#0A0A0F");
      bgGrad.addColorStop(1, "#1F1F2E");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1080, 1350);

      // Accent top bar
      ctx.fillStyle = mode === "pessoal" ? "#0EA5E9" : "#D44400";
      ctx.fillRect(0, 0, 1080, 14);

      // Brand Header
      ctx.fillStyle = "#F8FAFC";
      ctx.font = "bold 38px 'Bebas Neue', 'Inter', sans-serif";
      ctx.fillText("COPA JUNGE 7 • CJ REWIND", 60, 90);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "600 22px 'Inter', sans-serif";
      const metaText = mode === "geral"
        ? `FASE DE GRUPOS • ${activeSlideMeta.tag}`
        : `MEU REWIND (@${activePersonalData.name.toUpperCase()}) • ${activeSlideMeta.tag}`;
      ctx.fillText(metaText, 60, 130);

      // Divider
      ctx.strokeStyle = "#2D2D3D";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 160);
      ctx.lineTo(1020, 160);
      ctx.stroke();

      // Inner Card Frame
      ctx.fillStyle = "#1F1F2E";
      ctx.roundRect(60, 200, 960, 960, 24);
      ctx.fill();
      ctx.strokeStyle = "#3D3D4D";
      ctx.stroke();

      // Kicker & Title
      ctx.fillStyle = mode === "pessoal" ? "#0EA5E9" : "#FF5500";
      ctx.font = "bold 24px 'Inter', sans-serif";
      ctx.fillText(activeSlideMeta.kicker, 100, 270);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 56px 'Bebas Neue', 'Inter', sans-serif";
      const titleLines = activeSlideMeta.title.split("\n");
      let currY = 340;
      titleLines.forEach((line) => {
        ctx.fillText(line, 100, currY);
        currY += 60;
      });

      // Highlight Metric
      if (mode === "geral") {
        if (slideIdx === 0) {
          ctx.fillStyle = "#0EA5E9";
          ctx.font = "bold 90px 'Bebas Neue', monospace";
          ctx.fillText(`${generalData.slide1.totalMaps} MAPAS`, 100, 520);
          ctx.fillStyle = "#F8FAFC";
          ctx.fillText(`${generalData.slide1.totalRounds} ROUNDS`, 560, 520);
          ctx.fillStyle = "#FF5500";
          ctx.fillText(`${generalData.slide1.totalKills.toLocaleString("pt-BR")} KILLS`, 100, 640);
          ctx.fillStyle = "#10B981";
          ctx.fillText(`${generalData.slide1.activeAthletes} ATLETAS`, 560, 640);
        } else if (slideIdx === 1) {
          ctx.fillStyle = "#FF5500";
          ctx.font = "bold 130px 'Bebas Neue', monospace";
          ctx.fillText(`${generalData.slide2.rating.toFixed(2)}`, 100, 560);
          ctx.fillStyle = "#94A3B8";
          ctx.font = "600 28px 'Inter', sans-serif";
          ctx.fillText(`MVP: ${generalData.slide2.name} (${generalData.slide2.team})`, 100, 630);
          ctx.fillText(`K/D: ${generalData.slide2.kd}  •  ADR: ${generalData.slide2.adr}  •  KAST: ${generalData.slide2.kast}%`, 100, 680);
        } else {
          ctx.fillStyle = "#F8FAFC";
          ctx.font = "500 32px 'Inter', sans-serif";
          ctx.fillText(activeSlideMeta.subtitle || "", 100, 520);
        }
      } else {
        // Personal metrics on export
        ctx.fillStyle = "#0EA5E9";
        ctx.font = "bold 120px 'Bebas Neue', monospace";
        ctx.fillText(`RATING ${activePersonalData.avgRating.toFixed(2)}`, 100, 540);
        ctx.fillStyle = "#94A3B8";
        ctx.font = "600 28px 'Inter', sans-serif";
        ctx.fillText(`Equipe: ${activePersonalData.teamName}  •  Pote ${activePersonalData.pot} (${activePersonalData.potRank})`, 100, 620);
        ctx.fillText(`K/D: ${activePersonalData.kd.toFixed(2)}  •  ADR: ${activePersonalData.adr.toFixed(1)}  •  HS%: ${activePersonalData.hsPct.toFixed(1)}%`, 100, 670);
        ctx.fillText(`Melhor Mapa: ${activePersonalData.bestMap.map.toUpperCase()} (${activePersonalData.bestMap.rating.toFixed(2)})`, 100, 720);
      }

      // Card Footer / Sponsors
      ctx.fillStyle = "#13131A";
      ctx.fillRect(60, 1060, 960, 100);
      ctx.fillStyle = "#0EA5E9";
      ctx.font = "bold 24px 'Inter', sans-serif";
      ctx.fillText("copajunge.games/rewind", 100, 1120);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "500 20px 'Inter', sans-serif";
      ctx.fillText("Patrocínio oficial: ClansBR • Flabicar Veículos", 540, 1120);

      // Bottom Global Footer
      ctx.fillStyle = "#64748B";
      ctx.font = "500 18px 'Inter', sans-serif";
      ctx.fillText("© 2026 Copa Junge 7 • Estatísticas Oficiais Homologadas", 60, 1280);

      // Trigger download
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.download = `cj7-rewind-${mode}-${slideIdx + 1}.png`;
      a.href = dataUrl;
      a.click();
      showToast("Download do PNG 1080×1350 iniciado!");
    } catch {
      showToast("Falha ao gerar o PNG da tela.");
    }
  };

  // Copy Image to Clipboard
  const handleCopyImage = async () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No context");

      // Draw background and basic card
      ctx.fillStyle = "#0A0A0F";
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = "#1F1F2E";
      ctx.roundRect(60, 100, 960, 1150, 24);
      ctx.fill();

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "bold 44px 'Bebas Neue', sans-serif";
      ctx.fillText("COPA JUNGE 7 • CJ REWIND", 100, 180);

      ctx.fillStyle = mode === "pessoal" ? "#0EA5E9" : "#FF5500";
      ctx.font = "bold 24px 'Inter', sans-serif";
      ctx.fillText(activeSlideMeta.kicker, 100, 260);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 56px 'Bebas Neue', sans-serif";
      ctx.fillText(activeSlideMeta.title.replace("\n", " "), 100, 340);

      if (mode === "geral") {
        ctx.fillStyle = "#0EA5E9";
        ctx.font = "bold 90px 'Bebas Neue', monospace";
        ctx.fillText(`MVP: ${generalData.slide2.name} (${generalData.slide2.rating.toFixed(2)})`, 100, 480);
      } else {
        ctx.fillStyle = "#0EA5E9";
        ctx.font = "bold 90px 'Bebas Neue', monospace";
        ctx.fillText(`@${activePersonalData.name.toUpperCase()} • RATING ${activePersonalData.avgRating.toFixed(2)}`, 100, 480);
      }

      ctx.fillStyle = "#94A3B8";
      ctx.font = "20px 'Inter', sans-serif";
      ctx.fillText("copajunge.games/rewind • Patrocínio: ClansBR & Flabicar Veículos", 100, 1180);

      canvas.toBlob((blob) => {
        if (!blob) throw new Error("Blob failed");
        navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => {
          showToast("Imagem copiada para a área de transferência!");
        }).catch(() => {
          showToast("Seu navegador não suporta cópia direta de imagem.");
        });
      }, "image/png");
    } catch {
      showToast("Não foi possível copiar a imagem.");
    }
  };

  /* ========================================================================
     SLIDE BODY RENDERERS (100% REAL DATA, ZERO MOCK)
     ======================================================================== */
  const renderSlideContent = () => {
    if (mode === "pessoal" && isCheckingFaceit && !matchedAthlete) {
      return (
        <div className="unlinked-box slide-enter" style={{ minHeight: "360px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: "36px", height: "36px", borderRadius: "50%", border: "3px solid rgba(255,255,255,0.15)", borderTopColor: "var(--color-hud-cyan)", animation: "spin 1s linear infinite" }} />
          <p style={{ marginTop: "16px", color: "var(--text-secondary)", fontSize: "14px" }}>
            Verificando sua conta FACEIT na Copa Junge 7...
          </p>
        </div>
      );
    }

    if (mode === "pessoal" && !matchedAthlete && !isFaceitLinked) {
      return (
        <div className="unlinked-box slide-enter">
          <span className="chip chip-cyan">FACEIT NECESSÁRIA</span>
          <h2 className="slide-title" style={{ fontSize: "38px" }}>
            DESBLOQUEIE SEU CJ REWIND INDIVIDUAL
          </h2>
          <p className="slide-subtitle">
            A visualização individual do Rewind é habilitada exclusivamente para atletas que conectaram a conta da FACEIT e jogaram a Fase de Grupos da Copa Junge 7. Os dados são carregados de forma 100% automática.
          </p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center", marginTop: "16px" }}>
            <Link href="/conta" className="btn btn-primary">
              Conectar conta FACEIT
            </Link>
            <button type="button" onClick={() => switchMode("geral")} className="btn btn-secondary">
              Ver Rewind Geral da CJ7
            </button>
          </div>
        </div>
      );
    }

    if (mode === "pessoal" && !matchedAthlete) {
      return (
        <div className="unlinked-box slide-enter">
          <span className="chip chip-orange">ATLETA NÃO LOCALIZADO</span>
          <h2 className="slide-title" style={{ fontSize: "38px" }}>
            SEM PARTIDAS NA FASE DE GRUPOS DA CJ7
          </h2>
          <p className="slide-subtitle">
            Sua conta FACEIT está conectada{faceitNick ? ` (${faceitNick})` : ""}, mas não encontramos partidas disputadas por você na Fase de Grupos da Copa Junge 7. O Rewind individual é exclusivo para os atletas que jogaram a edição.
          </p>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center", marginTop: "16px" }}>
            <button type="button" onClick={() => switchMode("geral")} className="btn btn-primary">
              Ver Rewind Geral da CJ7
            </button>
            <Link href="/stats" className="btn btn-secondary">
              Ver Estatísticas da Copa
            </Link>
          </div>
        </div>
      );
    }

    if (mode === "pessoal") {
      const p = activePersonalData;
      switch (slideIdx) {
        case 0: // Capa Pessoal
          return (
            <div className="slide-enter">
              <div className="slide-kicker stagger-1">CONTA FACEIT VINCULADA • @{p.name.toUpperCase()}</div>
              <h1 className="slide-title stagger-1">SUA JORNADA NA CJ7</h1>
              <p className="slide-subtitle stagger-2">
                Seus números exclusivos na Fase de Grupos defendendo o <strong>{p.teamName}</strong> (Pote {p.pot}).
              </p>
              <div className="kpi-grid stagger-3">
                <div className="kpi-box">
                  <div className="kpi-label">Seu Rating</div>
                  <div className="kpi-val tabular" style={{ color: "var(--color-hud-cyan)" }}>
                    {p.avgRating.toFixed(2)}
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Mapas</div>
                  <div className="kpi-val tabular">{p.totalMaps}</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Kills Totais</div>
                  <div className="kpi-val tabular">{p.kills}</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Ranking Pote {p.pot}</div>
                  <div className="kpi-val tabular" style={{ color: "var(--status-success)" }}>
                    {p.potRank}
                  </div>
                </div>
              </div>
            </div>
          );
        case 1: // Pico vs Piso
          return (
            <div className="slide-enter">
              <div className="slide-kicker stagger-1">SEUS EXTREMOS EM 1 MAPA</div>
              <h2 className="slide-title stagger-1">QUANDO VOCÊ CARREGOU VS. QUANDO SOFREU</h2>
              <div className="split-grid stagger-2">
                <div className="compare-card" style={{ borderColor: "rgba(16,185,129,0.45)" }}>
                  <span className="chip chip-green" style={{ alignSelf: "flex-start" }}>SEU MELHOR MAPA</span>
                  <div className="big-number green tabular">{p.bestMap.rating.toFixed(2)}</div>
                  <div style={{ fontWeight: 700 }}>
                    {p.bestMap.map.toUpperCase()} vs {p.bestMap.opp} ({p.bestMap.score})
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {p.bestMap.killsDeaths} K/D &bull; {p.bestMap.adr} ADR
                  </div>
                </div>
                <div className="compare-card" style={{ borderColor: "rgba(239,68,68,0.45)" }}>
                  <span className="chip chip-red" style={{ alignSelf: "flex-start" }}>SEU MAPA MAIS DIFÍCIL</span>
                  <div className="big-number red tabular">{p.worstMap.rating.toFixed(2)}</div>
                  <div style={{ fontWeight: 700 }}>
                    {p.worstMap.map.toUpperCase()} vs {p.worstMap.opp} ({p.worstMap.score})
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {p.worstMap.killsDeaths} K/D &bull; {p.worstMap.adr} ADR
                  </div>
                </div>
              </div>
            </div>
          );
        case 2: // Evolução por rodada (Gráfico de Rating Léo)
          return (
            <div className="slide-enter">
              <div className="slide-kicker stagger-1">RATING POR RODADA • R1 A R5</div>
              <h2 className="slide-title stagger-1">SUA REGULARIDADE NO SERVIDOR</h2>
              <p className="slide-subtitle stagger-1">
                Acompanhe o seu Rating Léo por rodada e a trajetória da sua média acumulada nas 5 rodadas da CJ7.
              </p>
              <div className="stagger-2" style={{ width: "100%", marginTop: "12px" }}>
                <RatingLeoChart
                  playerName={p.name}
                  evolution={(p.evolution as RoundEvolution[]) || []}
                />
              </div>
            </div>
          );
        case 3: // DNA de combate
          return (
            <div className="slide-enter">
              <div className="slide-kicker stagger-1">SEU ESTILO DE JOGO NA CJ7</div>
              <h2 className="slide-title stagger-1">ARQUÉTIPO: {p.archetype}</h2>
              <p className="slide-subtitle stagger-1">{p.archeDesc}</p>
              <div className="kpi-grid stagger-2">
                <div className="kpi-box">
                  <div className="kpi-label">HS% (Kills/HS)</div>
                  <div className="kpi-val tabular">{p.hsPct.toFixed(1)}%</div>
                  <div className="pot-sub tabular">{p.headshots} / {p.kills}</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">UD Total</div>
                  <div className="kpi-val tabular" style={{ color: "var(--status-success)" }}>
                    {p.totalUd.toLocaleString("pt-BR")}
                  </div>
                  <div className="pot-sub tabular">{p.avgUd.toFixed(1)} / jogo</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">ADR Médio</div>
                  <div className="kpi-val tabular">{p.adr.toFixed(1)}</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">K/D Ratio</div>
                  <div className="kpi-val tabular">{p.kd.toFixed(2)}</div>
                </div>
              </div>
            </div>
          );
        case 4: // Mapa Favorito
          return (
            <div className="slide-enter">
              <div className="slide-kicker stagger-1">ONDE VOCÊ MAIS BRILHOU</div>
              <h2 className="slide-title stagger-1">DONO DA {p.favoriteMap.map.toUpperCase()}</h2>
              <div className="hero-metric-card stagger-2">
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "38px" }}>
                    {p.favoriteMap.map.toUpperCase()}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
                    {p.favoriteMap.wins} vitórias em {p.favoriteMap.total} jogos &bull; {p.favoriteMap.avgRating.toFixed(2)} Rating médio no mapa
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="kpi-label">Win Rate</div>
                  <div className="big-number cyan tabular">{p.favoriteMap.winRate}%</div>
                </div>
              </div>
            </div>
          );
        case 5: // Poster Pessoal
        default:
          return (
            <div className="slide-enter">
              <div className="slide-kicker stagger-1">SEU CARD OFICIAL • @{p.name.toUpperCase()}</div>
              <h2 className="slide-title stagger-1">COMPARTILHE SEU CJ REWIND</h2>
              <div className="kpi-grid stagger-2">
                <div className="kpi-box">
                  <div className="kpi-label">Rating Geral</div>
                  <div className="kpi-val tabular" style={{ color: "var(--color-faceit-orange)" }}>
                    {p.avgRating.toFixed(2)}
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Melhor Mapa</div>
                  <div className="kpi-val tabular">{p.bestMap.rating.toFixed(2)}</div>
                  <div className="pot-sub">{p.bestMap.map.toUpperCase()}</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">HS%</div>
                  <div className="kpi-val tabular">{p.hsPct.toFixed(1)}%</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">UD Total</div>
                  <div className="kpi-val tabular">{p.totalUd}</div>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "14px 16px",
                  borderRadius: "12px",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginTop: "16px"
                }}
                className="stagger-3"
              >
                <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  Exporte este card com seu @handle e estatísticas oficiais.
                </span>
                <button className="btn btn-primary" type="button" onClick={() => setShareOpen(true)}>
                  Exportar meu Rewind
                </button>
              </div>
            </div>
          );
      }
    }

    // MODE 1: GERAL (17 SLIDES)
    switch (slideIdx) {
      case 0: // 1. Abertura CJ7
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">COPA JUNGE 7 • FASE DE GRUPOS</div>
            <h1 className="slide-title stagger-1">CJ REWIND:<br />OS NÚMEROS QUE MARCARAM OS GRUPOS</h1>
            <p className="slide-subtitle stagger-2">
              Cinco rodadas, seis equipes e dezenas de mapas homologados. Reviva os recordes e as atuações históricas da primeira fase da CJ7.
            </p>
            <div className="kpi-grid stagger-3">
              <div className="kpi-box">
                <div className="kpi-label">Mapas Disputados</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-hud-cyan)" }}>
                  {generalData.slide1.totalMaps}
                </div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Rounds Homologados</div>
                <div className="kpi-val tabular">{generalData.slide1.totalRounds}</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Abates Registrados</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-faceit-orange)" }}>
                  {generalData.slide1.totalKills.toLocaleString("pt-BR")}
                </div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Atletas Ativos</div>
                <div className="kpi-val tabular" style={{ color: "var(--status-success)" }}>
                  {generalData.slide1.activeAthletes}
                </div>
              </div>
            </div>
            <div className="split-grid stagger-4" style={{ marginTop: "16px" }}>
              <button className="btn btn-primary" type="button" onClick={nextSlide}>
                Começar retrospectiva
              </button>
              <button className="btn" type="button" onClick={() => switchMode("pessoal")}>
                Ver meu Rewind pessoal
              </button>
            </div>
          </div>
        );

      case 1: // 2. Melhor Rating Geral (MVP)
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">MELHOR RATING GERAL • FASE DE GRUPOS</div>
            <h2 className="slide-title stagger-1">DOMÍNIO ABSOLUTO NO SERVIDOR</h2>
            <div className="hero-metric-card stagger-2">
              <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                <Image
                  src={generalData.slide2.avatar}
                  alt={generalData.slide2.name}
                  width={68}
                  height={68}
                  className="rounded-full object-cover"
                  style={{ border: "2px solid var(--color-faceit-orange)" }}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "/assets/icons/user.svg";
                  }}
                />
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontFamily: "var(--font-display)", fontSize: "36px", letterSpacing: "0.03em", lineHeight: 1 }}>
                      {generalData.slide2.name}
                    </span>
                    <span className="chip chip-orange">#1 GERAL</span>
                  </div>
                  <div style={{ color: "var(--text-secondary)", fontSize: "14px" }}>
                    {generalData.slide2.team} &bull; {generalData.slide2.maps} mapas jogados
                  </div>
                </div>
              </div>
              <div style={{ textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
                <div className="kpi-label">Rating HLTV</div>
                <div className="big-number orange tabular">{generalData.slide2.rating.toFixed(2)}</div>
              </div>
            </div>
            <div className="kpi-grid stagger-3">
              <div className="kpi-box">
                <div className="kpi-label">K/D Ratio</div>
                <div className="kpi-val tabular">{generalData.slide2.kd.toFixed(2)}</div>
                <div className="pot-sub tabular">{generalData.slide2.kills} / {generalData.slide2.deaths}</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">ADR Médio</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-hud-cyan)" }}>
                  {generalData.slide2.adr.toFixed(1)}
                </div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">KAST%</div>
                <div className="kpi-val tabular">{generalData.slide2.kast.toFixed(1)}%</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Impact</div>
                <div className="kpi-val tabular">{generalData.slide2.impact.toFixed(2)}</div>
              </div>
            </div>
          </div>
        );

      case 2: // 3. Melhor Rating em 1 Mapa por Pote
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">MELHOR RATING EM 1 MAPA • POR POTE</div>
            <h2 className="slide-title stagger-1">ATUAÇÕES DE GALA EM MAPA ÚNICO</h2>
            <div className="pot-list stagger-2">
              {generalData.slide3_best.map((item) => (
                <div key={item.pot} className="pot-row">
                  <span className="pot-tag">{item.pot}</span>
                  <div>
                    <div className="pot-main-name">{item.player}</div>
                    <div className="pot-sub">
                      {item.team} vs {item.opp} &bull; {item.map.toUpperCase()} ({item.score}) &bull; {item.killsDeaths} K/D
                    </div>
                  </div>
                  <div className="pot-score tabular" style={{ color: "var(--status-success)" }}>
                    {item.rating.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 3: // 4. Pior Rating em 1 Mapa por Pote
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1" style={{ color: "var(--status-danger)" }}>
              PIOR RATING EM 1 MAPA • POR POTE
            </div>
            <h2 className="slide-title stagger-1">UM MAPA PARA ESQUECER</h2>
            <div className="pot-list stagger-2">
              {generalData.slide4_worst.map((item) => (
                <div key={item.pot} className="pot-row">
                  <span className="pot-tag">{item.pot}</span>
                  <div>
                    <div className="pot-main-name">{item.player}</div>
                    <div className="pot-sub">
                      {item.team} vs {item.opp} &bull; {item.map.toUpperCase()} ({item.score}) &bull; {item.killsDeaths} K/D
                    </div>
                  </div>
                  <div className="pot-score tabular" style={{ color: "var(--status-danger)" }}>
                    {item.rating.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 4: // 5. Seleção dos Grupos (Melhor time hipotético)
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">MELHOR TIME HIPOTÉTICO • RATING FINAL DOS GRUPOS</div>
            <h2 className="slide-title stagger-1">A SELEÇÃO IDEAL DE CADA POTE</h2>
            <p className="slide-subtitle stagger-1">
              Formação composta pelo jogador de maior rating acumulado em cada pote (P1 a P5). Rating médio do quinteto:{" "}
              <strong className="tabular" style={{ color: "var(--color-hud-cyan)" }}>
                {generalData.dreamAvg.toFixed(2)}
              </strong>.
            </p>
            <div className="dream-grid stagger-2">
              {generalData.slide5_selection.map((item) => (
                <div key={item.pot} className={`dream-card ${item.featured ? "featured" : ""}`}>
                  <span className={`chip ${item.featured ? "chip-orange" : "chip-cyan"}`}>{item.pot}</span>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "24px", letterSpacing: "0.03em", marginTop: "4px" }}>
                    {item.player}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{item.team}</div>
                  <div style={{ marginTop: "auto", paddingTop: "10px", borderTop: "1px solid var(--border-default)" }}>
                    <div className="kpi-label">Rating</div>
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "32px",
                        color: item.featured ? "var(--color-faceit-orange)" : "var(--text-primary)"
                      }}
                      className="tabular"
                    >
                      {item.rating.toFixed(2)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 5: // 6. Maior HS%
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">MAIOR HS% • PROPORÇÃO KILLS / HEADSHOTS</div>
            <h2 className="slide-title stagger-1">SÓ NA CABEÇA</h2>
            <div className="hero-metric-card stagger-2">
              <div>
                <span className="chip chip-orange">LÍDER EM PRECISÃO</span>
                <div style={{ fontFamily: "var(--font-display)", fontSize: "36px", marginTop: "4px" }}>
                  {generalData.slide6_hs.leader.name}
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  {generalData.slide6_hs.leader.team} &bull; {generalData.slide6_hs.leader.hs} tiros na cabeça em {generalData.slide6_hs.leader.kills} abates
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="kpi-label">Taxa de Headshot</div>
                <div className="big-number orange tabular">{generalData.slide6_hs.leader.pct.toFixed(1)}%</div>
              </div>
            </div>
            <div className="bar-chart-card stagger-3">
              <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "8px" }}>
                TOP 3 EM PRECISÃO CIRÚRGICA (MÍN. 50 ABATES)
              </div>
              {generalData.slide6_hs.top3.map((p, idx) => (
                <div key={p.name} className="bar-row">
                  <span className="bar-label">{idx + 1}. {p.name}</span>
                  <div className="bar-track">
                    <div className="bar-fill orange" style={{ width: `${p.pct}%` }} />
                  </div>
                  <span className="bar-val tabular">{p.pct.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>
        );

      case 6: // 7. Mais Kills vs Menos Kills
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">VOLUME DE ABATES • FASE DE GRUPOS</div>
            <h2 className="slide-title stagger-1">MÁQUINA DE KILLS VS. MODO FURTIVO</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card">
                <span className="chip chip-orange" style={{ alignSelf: "flex-start" }}>MAIS KILLS TOTAL</span>
                <div className="big-number orange tabular">{generalData.slide7_kills.most.kills}</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide7_kills.most.name}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide7_kills.most.team} &bull; {generalData.slide7_kills.most.maps} mapas
                  </div>
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-muted)", borderTop: "1px solid var(--border-default)", paddingTop: "8px" }}>
                  Média de <strong className="tabular" style={{ color: "var(--text-primary)" }}>{generalData.slide7_kills.most.avgPerMap}</strong> kills/jogo &bull; Rating {generalData.slide7_kills.most.rating.toFixed(2)}
                </div>
              </div>
              <div className="compare-card">
                <span className="chip chip-cyan" style={{ alignSelf: "flex-start" }}>MENOS KILLS (REGULAR)</span>
                <div className="big-number cyan tabular">{generalData.slide7_kills.least.kills}</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide7_kills.least.name}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide7_kills.least.team} &bull; {generalData.slide7_kills.least.maps} mapas
                  </div>
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-muted)", borderTop: "1px solid var(--border-default)", paddingTop: "8px" }}>
                  Média de <strong className="tabular" style={{ color: "var(--text-primary)" }}>{generalData.slide7_kills.least.avgPerMap}</strong> kills/jogo &bull; Rating {generalData.slide7_kills.least.rating.toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        );

      case 7: // 8. Jogo Mais Longo vs Jogo Mais Curto
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">EXTREMOS DE DURAÇÃO • PARTIDAS DOS GRUPOS</div>
            <h2 className="slide-title stagger-1">DO OVERTIME INFINITO AO ATROPELO</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card">
                <span className="chip chip-cyan" style={{ alignSelf: "flex-start" }}>JOGO MAIS LONGO</span>
                <div className="big-number cyan tabular">{generalData.slide8_matches.longest.rounds}</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "24px" }}>
                    {generalData.slide8_matches.longest.teamA} {generalData.slide8_matches.longest.scoreA} × {generalData.slide8_matches.longest.scoreB} {generalData.slide8_matches.longest.teamB}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Mapa: {generalData.slide8_matches.longest.map.toUpperCase()}
                  </div>
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-muted)", borderTop: "1px solid var(--border-default)", paddingTop: "8px" }}>
                  {generalData.slide8_matches.longest.subtitle}
                </div>
              </div>
              <div className="compare-card">
                <span className="chip chip-orange" style={{ alignSelf: "flex-start" }}>JOGO MAIS RÁPIDO</span>
                <div className="big-number orange tabular">{generalData.slide8_matches.shortest.rounds}</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "24px" }}>
                    {generalData.slide8_matches.shortest.teamA} {generalData.slide8_matches.shortest.scoreA} × {generalData.slide8_matches.shortest.scoreB} {generalData.slide8_matches.shortest.teamB}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Mapa: {generalData.slide8_matches.shortest.map.toUpperCase()}
                  </div>
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-muted)", borderTop: "1px solid var(--border-default)", paddingTop: "8px" }}>
                  {generalData.slide8_matches.shortest.subtitle}
                </div>
              </div>
            </div>
          </div>
        );

      case 8: // 9. Utility Damage
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">MAIOR UTILITY DAMAGE • JOGOS / UD TOTAL</div>
            <h2 className="slide-title stagger-1">CHUVA DE HE E MOLOTOV</h2>
            <div className="hero-metric-card stagger-2">
              <div>
                <span className="chip chip-green">MESTRE DAS GRANADAS</span>
                <div style={{ fontFamily: "var(--font-display)", fontSize: "36px", marginTop: "4px" }}>
                  {generalData.slide9_ud.leader.name}
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  {generalData.slide9_ud.leader.team} &bull; Média de {generalData.slide9_ud.leader.avgUd} de dano por mapa
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="kpi-label">Utility Damage Total</div>
                <div className="big-number green tabular">
                  {generalData.slide9_ud.leader.totalUd.toLocaleString("pt-BR")}
                </div>
              </div>
            </div>
            <div className="bar-chart-card stagger-3">
              <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "8px" }}>
                TOP 3 EM DANO COM UTILITÁRIOS
              </div>
              {generalData.slide9_ud.top3.map((p, idx) => (
                <div key={p.name} className="bar-row">
                  <span className="bar-label">{idx + 1}. {p.name} ({p.team})</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill green"
                      style={{ width: `${(p.totalUd / generalData.slide9_ud.leader.totalUd) * 100}%` }}
                    />
                  </div>
                  <span className="bar-val tabular">{p.totalUd}</span>
                </div>
              ))}
            </div>
          </div>
        );

      case 9: // 10. Clutch King
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">SUGESTÃO EXTRA 1 • SANGUE FRIO EM 1vX</div>
            <h2 className="slide-title stagger-1">CLUTCH KING DOS GRUPOS</h2>
            <p className="slide-subtitle stagger-1">
              Destaque oficial com contagem exata de 1v1 e 1v2 vencidos registrados nas demos.
            </p>
            <div className="hero-metric-card stagger-2">
              <div>
                <span className="chip chip-cyan">EMPATE NO TOPO</span>
                <div style={{ fontFamily: "var(--font-display)", fontSize: "34px", marginTop: "4px" }}>
                  rhandreco & Pauletovski
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  Natus Vintchere & REFX &bull; 9 situações de 1vX vencidas cada
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="kpi-label">Clutches Vencidos</div>
                <div className="big-number cyan tabular">9</div>
              </div>
            </div>
            <div className="kpi-grid stagger-3">
              {generalData.slide10_clutch.top3.map((p, idx) => (
                <div key={p.name} className="kpi-box">
                  <div className="kpi-label">#{idx + 1} &bull; {p.name}</div>
                  <div className="kpi-val tabular" style={{ color: "var(--color-hud-cyan)" }}>
                    {p.clutches}
                  </div>
                  <div className="pot-sub">{p.team} ({p.maps} mapas)</div>
                </div>
              ))}
            </div>
          </div>
        );

      case 10: // 11. Mapa Mais Jogado & CT vs TR
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">SUGESTÃO EXTRA 2 • METAGAME DOS GRUPOS</div>
            <h2 className="slide-title stagger-1">MAPA MAIS JOGADO &amp; LADO DOMINANTE</h2>
            <div className="hero-metric-card stagger-2">
              <div>
                <div style={{ fontFamily: "var(--font-display)", fontSize: "38px" }}>
                  {generalData.slide11_maps.mostPlayedMap.toUpperCase()}
                </div>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>
                  {generalData.slide11_maps.pickCount} vezes disputado em 30 confrontos ({generalData.slide11_maps.pickPct}% dos picks)
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="kpi-label">Lado Dominante (Anubis)</div>
                <div className="big-number orange tabular">
                  TR {generalData.slide11_maps.anubisTrPct}%
                </div>
              </div>
            </div>
            <div className="kpi-grid stagger-3">
              <div className="kpi-box">
                <div className="kpi-label">TR Rounds (Anubis)</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-faceit-orange)" }}>
                  {generalData.slide11_maps.anubisTrRounds}
                </div>
                <div className="pot-sub tabular">{generalData.slide11_maps.anubisTrPct}%</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">CT Rounds (Anubis)</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-hud-cyan)" }}>
                  {generalData.slide11_maps.anubisCtRounds}
                </div>
                <div className="pot-sub tabular">{generalData.slide11_maps.anubisCtPct}%</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Geral do Torneio CT%</div>
                <div className="kpi-val tabular" style={{ color: "var(--status-success)" }}>
                  {generalData.slide11_maps.overallCtPct}%
                </div>
                <div className="pot-sub">Todas as 30 partidas</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Geral do Torneio TR%</div>
                <div className="kpi-val tabular">
                  {generalData.slide11_maps.overallTrPct}%
                </div>
                <div className="pot-sub">Equilíbrio histórico</div>
              </div>
            </div>
          </div>
        );

      case 11: // 12. Pick'em
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">PICK'EM • FASE DE GRUPOS</div>
            <h2 className="slide-title stagger-1">ORÁCULO VS. ZIKA DO PICK'EM</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card" style={{ borderColor: "rgba(16,185,129,0.45)" }}>
                <span className="chip chip-green" style={{ alignSelf: "flex-start" }}>MAIORES ACERTOS</span>
                <div className="big-number green tabular">{generalData.slide12_pickem.leader.pct.toFixed(0)}%</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide12_pickem.leader.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide12_pickem.leader.hits} acertos em {generalData.slide12_pickem.leader.total} séries &bull; {generalData.slide12_pickem.leader.subtitle}
                  </div>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", paddingTop: "8px", borderTop: "1px solid var(--border-default)" }}>
                  Top 3: {generalData.slide12_pickem.top3.map((u) => `${u.handle} (${u.hits}/${u.total})`).join(" • ")}
                </div>
              </div>
              <div className="compare-card" style={{ borderColor: "rgba(239,68,68,0.45)" }}>
                <span className="chip chip-red" style={{ alignSelf: "flex-start" }}>MENORES ACERTOS (LANTERNA)</span>
                <div className="big-number red tabular">{generalData.slide12_pickem.worst.pct.toFixed(0)}%</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide12_pickem.worst.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide12_pickem.worst.hits} acertos em {generalData.slide12_pickem.worst.total} séries &bull; {generalData.slide12_pickem.worst.subtitle}
                  </div>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", paddingTop: "8px", borderTop: "1px solid var(--border-default)" }}>
                  Lanternas: {generalData.slide12_pickem.bottom3.map((u) => `${u.handle} (${u.hits}/${u.total})`).join(" • ")}
                </div>
              </div>
            </div>
          </div>
        );

      case 12: // 13. Pastola
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">PASTOLA • PONTUAÇÃO ACUMULADA</div>
            <h2 className="slide-title stagger-1">MITOS VS. ZERADOS DO PASTOLA</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card" style={{ borderColor: "rgba(255,85,0,0.45)" }}>
                <span className="chip chip-orange" style={{ alignSelf: "flex-start" }}>MAIORES PONTUADORES</span>
                <div className="big-number orange tabular">{generalData.slide13_pastola.leader.points.toFixed(2)}</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide13_pastola.leader.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Equipe {generalData.slide13_pastola.leader.teamName} &bull; {generalData.slide13_pastola.leader.subtitle}
                  </div>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", paddingTop: "8px", borderTop: "1px solid var(--border-default)" }}>
                  Top 3: {generalData.slide13_pastola.top3.map((u) => `${u.handle} (${u.points.toFixed(2)})`).join(" • ")}
                </div>
              </div>
              <div className="compare-card" style={{ borderColor: "rgba(239,68,68,0.45)" }}>
                <span className="chip chip-red" style={{ alignSelf: "flex-start" }}>MENORES PONTUADORES</span>
                <div className="big-number red tabular">{generalData.slide13_pastola.worst.points.toFixed(2)}</div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide13_pastola.worst.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Equipe {generalData.slide13_pastola.worst.teamName} &bull; {generalData.slide13_pastola.worst.subtitle}
                  </div>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", paddingTop: "8px", borderTop: "1px solid var(--border-default)" }}>
                  Lanternas: {generalData.slide13_pastola.bottom3.map((u) => `${u.handle} (${u.points.toFixed(2)})`).join(" • ")}
                </div>
              </div>
            </div>
          </div>
        );

      case 13: // 14. Pastuca Geral
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">PASTUCA GERAL • SALDO ACUMULADO</div>
            <h2 className="slide-title stagger-1">MAGNATAS VS. FALIDOS DA CJ7</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card" style={{ borderColor: "rgba(245,158,11,0.45)" }}>
                <span className="chip chip-amber" style={{ alignSelf: "flex-start" }}>MAIORES ACUMULADORES</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/pastuca.png" alt="Pastuca" style={{ width: "36px", height: "36px", objectFit: "contain" }} />
                  <div className="big-number amber tabular">{generalData.slide14_pastuca.leader.balance.toFixed(1)}</div>
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide14_pastuca.leader.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide14_pastuca.leader.subtitle} ({generalData.slide14_pastuca.leader.variation} PSTC)
                  </div>
                </div>
              </div>
              <div className="compare-card" style={{ borderColor: "rgba(239,68,68,0.45)" }}>
                <span className="chip chip-red" style={{ alignSelf: "flex-start" }}>MAIORES PERDEDORES</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/pastuca.png" alt="Pastuca" style={{ width: "36px", height: "36px", objectFit: "contain", opacity: 0.6 }} />
                  <div className="big-number red tabular">{generalData.slide14_pastuca.worst.balance.toFixed(1)}</div>
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide14_pastuca.worst.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide14_pastuca.worst.subtitle} ({generalData.slide14_pastuca.worst.variation} PSTC)
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 14: // 15. Pastuca no Pastola
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">PASTUCA NO PASTOLA • VALORIZAÇÃO DE ELENCO</div>
            <h2 className="slide-title stagger-1">TRADER DO MERCADO VS. MÃO DE ALFACE</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card" style={{ borderColor: "rgba(16,185,129,0.45)" }}>
                <span className="chip chip-green" style={{ alignSelf: "flex-start" }}>MAIOR ACÚMULO NO PASTOLA</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/pastuca.png" alt="Pastuca" style={{ width: "36px", height: "36px", objectFit: "contain" }} />
                  <div className="big-number green tabular">{generalData.slide15_valuation.leader.patrimony.toFixed(1)}</div>
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide15_valuation.leader.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide15_valuation.leader.subtitle}
                  </div>
                </div>
              </div>
              <div className="compare-card" style={{ borderColor: "rgba(239,68,68,0.45)" }}>
                <span className="chip chip-red" style={{ alignSelf: "flex-start" }}>MAIOR DESVALORIZAÇÃO</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/pastuca.png" alt="Pastuca" style={{ width: "36px", height: "36px", objectFit: "contain", opacity: 0.6 }} />
                  <div className="big-number red tabular">{generalData.slide15_valuation.worst.patrimony.toFixed(1)}</div>
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide15_valuation.worst.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    {generalData.slide15_valuation.worst.subtitle}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 15: // 16. Apostola
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">APOSTOLA • PALPITES &amp; ODDS</div>
            <h2 className="slide-title stagger-1">REI DAS ODDS VS. DOADOR DA BANCA</h2>
            <div className="split-grid stagger-2">
              <div className="compare-card" style={{ borderColor: "rgba(16,185,129,0.45)" }}>
                <span className="chip chip-green" style={{ alignSelf: "flex-start" }}>MAIORES GANHADORES</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/pastuca.png" alt="Pastuca" style={{ width: "36px", height: "36px", objectFit: "contain" }} />
                  <div className="big-number green tabular">{generalData.slide16_apostola.leader.profit}</div>
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide16_apostola.leader.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Lucro líquido no Apostola &bull; {generalData.slide16_apostola.leader.subtitle}
                  </div>
                </div>
              </div>
              <div className="compare-card" style={{ borderColor: "rgba(239,68,68,0.45)" }}>
                <span className="chip chip-red" style={{ alignSelf: "flex-start" }}>MAIORES PERDEDORES</span>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/pastuca.png" alt="Pastuca" style={{ width: "36px", height: "36px", objectFit: "contain", opacity: 0.6 }} />
                  <div className="big-number red tabular">{generalData.slide16_apostola.worst.loss}</div>
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "28px" }}>
                    {generalData.slide16_apostola.worst.handle}
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Prejuízo líquido no Apostola &bull; {generalData.slide16_apostola.worst.subtitle}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 16: // 17. Poster Resumo Final
      default:
        return (
          <div className="slide-enter">
            <div className="slide-kicker stagger-1">RESUMO OFICIAL • COPA JUNGE 7</div>
            <h2 className="slide-title stagger-1">POSTER DA FASE DE GRUPOS</h2>
            <div className="kpi-grid stagger-2">
              <div className="kpi-box">
                <div className="kpi-label">MVP dos Grupos</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-faceit-orange)" }}>
                  {generalData.slide17_poster.mvp.name}
                </div>
                <div className="pot-sub tabular">{generalData.slide17_poster.mvp.rating.toFixed(2)} Rating</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Seleção dos Grupos</div>
                <div className="kpi-val tabular" style={{ color: "var(--color-hud-cyan)" }}>
                  {generalData.slide17_poster.dreamTeamAvg.toFixed(2)}
                </div>
                <div className="pot-sub">Rating médio P1–P5</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Clutch King</div>
                <div className="kpi-val tabular" style={{ color: "var(--status-success)" }}>
                  {generalData.slide17_poster.clutchKing.count}
                </div>
                <div className="pot-sub">{generalData.slide17_poster.clutchKing.name}</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-label">Mapa Rei</div>
                <div className="kpi-val tabular">
                  {generalData.slide17_poster.mostPlayedMap.count}
                </div>
                <div className="pot-sub">{generalData.slide17_poster.mostPlayedMap.name.toUpperCase()}</div>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "14px 16px",
                borderRadius: "12px",
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                flexWrap: "wrap",
                gap: "10px",
                marginTop: "16px"
              }}
              className="stagger-3"
            >
              <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                Patrocínio oficial: <strong style={{ color: "var(--text-primary)" }}>ClansBR</strong> &bull;{" "}
                <strong style={{ color: "var(--text-primary)" }}>Flabicar Veículos</strong>
              </span>
              <button className="btn btn-primary" type="button" onClick={() => setShareOpen(true)}>
                Compartilhar este Poster
              </button>
            </div>
          </div>
        );
    }
  };

  if (isShareView) {
    return (
      <div className="rewind-share-view-root">
        <div className="rewind-share-card-container">
          <div className="export-frame rewind-share-standalone-frame" ref={exportFrameRef}>
            <div className="export-brand-bar">
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <Link href="/" aria-label="Início da Copa Junge">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/CJL-logo-color-s1.png" alt="CJ7" width={32} height={32} style={{ objectFit: "contain" }} />
                </Link>
                <strong style={{ color: "var(--text-primary)", letterSpacing: "0.06em", fontSize: "15px", fontFamily: "var(--font-display)" }}>
                  COPA JUNGE 7 &bull; CJ REWIND
                </strong>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className={`chip chip-${activeSlideMeta.accent}`} style={{ fontSize: "11px" }}>
                  {activeSlideMeta.tag}
                </span>
                {mode === "pessoal" && activePersonalData && (
                  <span className="chip chip-faceit" style={{ fontSize: "11px" }}>
                    @{activePersonalData.name.toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            {/* Slide Body */}
            <div id="exportCloneBody" style={{ padding: "8px 0" }}>
              {renderSlideContent()}
            </div>

            <div className="export-footer-bar">
              <span>copajunge.games/rewind</span>
              <span>
                Patrocínio oficial: <strong style={{ color: "var(--text-secondary)" }}>ClansBR</strong> &bull;{" "}
                <strong style={{ color: "var(--text-secondary)" }}>Flabicar Veículos</strong>
              </span>
            </div>
          </div>

          {/* Action Bar below the standalone card */}
          <div className="rewind-share-actions-bar">
            <Link
              href={`/rewind?mode=${mode}&slide=${slideIdx}${mode === "pessoal" && activePersonalData ? `&player=${activePersonalData.name.toLowerCase()}` : ""}`}
              className="btn btn-primary"
              onClick={() => setIsShareView(false)}
            >
              <span
                className="cj-icon cj-icon-sm"
                style={{
                  WebkitMaskImage: "url('https://img.icons8.com/ios/50/play--v1.png')",
                  maskImage: "url('https://img.icons8.com/ios/50/play--v1.png')"
                }}
                aria-hidden="true"
              />
              Abrir Rewind Interativo Completo
            </Link>

            {mode === "pessoal" && (
              <Link href="/rewind?mode=pessoal" className="btn btn-cyan" onClick={() => setIsShareView(false)}>
                Ver Meu Próprio Rewind
              </Link>
            )}

            <button className="btn" type="button" onClick={handleShareNativeOrCopy}>
              <span
                className="cj-icon cj-icon-sm"
                style={{
                  WebkitMaskImage: "url('https://img.icons8.com/ios/50/share.png')",
                  maskImage: "url('https://img.icons8.com/ios/50/share.png')"
                }}
                aria-hidden="true"
              />
              Compartilhar esta tela
            </button>
          </div>
        </div>

        {/* TOAST */}
        {toastMsg && (
          <div className="toast show" id="toast" role="status" aria-live="polite">
            <span
              className="cj-icon cj-icon-sm"
              style={{
                WebkitMaskImage: "url('/assets/icons8/checkmark.png')",
                maskImage: "url('/assets/icons8/checkmark.png')",
                color: "#10B981"
              }}
              aria-hidden="true"
            />
            <span>{toastMsg}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rewind-root min-h-screen pb-16">
      {/* TOP HEADER BAR */}
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="topbar-brand">
            <Link href="/" className="flex items-center gap-2 hover:opacity-90">
              <div>
                <strong style={{ display: "block", fontSize: "14px", letterSpacing: "0.06em", color: "var(--text-primary)" }}>
                  COPA JUNGE 7 &bull; CJ REWIND
                </strong>
                <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                  Retrospectiva Oficial da Fase de Grupos
                </span>
              </div>
            </Link>
          </div>

          <div className="mode-switcher" role="tablist" aria-label="Modo do Rewind">
            <button
              className={`mode-btn ${mode === "geral" ? "active" : ""}`}
              id="btnModeGeral"
              type="button"
              role="tab"
              aria-selected={mode === "geral"}
              onClick={() => switchMode("geral")}
            >
              Fase de Grupos (Geral)
            </button>
            <button
              className={`mode-btn ${mode === "pessoal" ? "active" : ""}`}
              id="btnModePessoal"
              type="button"
              role="tab"
              aria-selected={mode === "pessoal"}
              onClick={() => switchMode("pessoal")}
            >
              Meu Rewind (Individual)
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              className="btn btn-primary"
              id="btnShareTop"
              type="button"
              onClick={() => setShareOpen(true)}
              title="Compartilhar esta tela na íntegra"
            >
              <span
                className="cj-icon cj-icon-sm"
                style={{ WebkitMaskImage: "url('https://img.icons8.com/ios/50/share.png')", maskImage: "url('https://img.icons8.com/ios/50/share.png')" }}
                aria-hidden="true"
              />
              Compartilhar
            </button>
          </div>
        </div>
      </header>

      {/* MAIN STAGE */}
      <main className="shell">
        <section className="stage-layout">
          {/* STORY CARD */}
          <div className="story-shell" id="storyShell" data-accent={activeSlideMeta.accent}>
            {/* Progress Track */}
            <div
              className="progress-track"
              id="progressTrack"
              style={{ gridTemplateColumns: `repeat(${currentSlides.length}, minmax(0, 1fr))` }}
            >
              {currentSlides.map((_, idx) => {
                const cls = idx < slideIdx ? "done" : idx === slideIdx ? "active" : "";
                return (
                  <div
                    key={idx}
                    className={`progress-seg ${cls}`}
                    onClick={() => goToSlide(idx)}
                    title={`Ir para tela ${idx + 1}`}
                  >
                    <div className="progress-fill" />
                  </div>
                );
              })}
            </div>

            {/* Story Meta Header */}
            <div className="story-meta">
              <div className="story-meta-left">
                <span className={`chip chip-${activeSlideMeta.accent}`} id="slideTag">
                  {activeSlideMeta.tag}
                </span>
                <span className="story-counter tabular" id="slideCounter">
                  {String(slideIdx + 1).padStart(2, "0")} / {String(currentSlides.length).padStart(2, "0")}
                </span>
              </div>
              <div className="story-controls-mini">
                <button
                  className="icon-btn"
                  id="btnAutoplay"
                  type="button"
                  title={autoplay ? "Pausar reprodução automática" : "Ativar reprodução automática (5s)"}
                  aria-label="Alternar reprodução automática"
                  onClick={() => {
                    setAutoplay((prev) => !prev);
                    showToast(!autoplay ? "Reprodução automática ativada (5s por tela)" : "Reprodução automática pausada");
                  }}
                >
                  <span
                    className="cj-icon"
                    style={{
                      WebkitMaskImage: `url('https://img.icons8.com/ios/50/${autoplay ? "pause--v1" : "play--v1"}.png')`,
                      maskImage: `url('https://img.icons8.com/ios/50/${autoplay ? "pause--v1" : "play--v1"}.png')`
                    }}
                    aria-hidden="true"
                  />
                </button>
                <button
                  className="icon-btn"
                  id="btnShareMini"
                  type="button"
                  title="Compartilhar esta tela na íntegra"
                  aria-label="Compartilhar esta tela na íntegra"
                  onClick={() => setShareOpen(true)}
                >
                  <span
                    className="cj-icon"
                    style={{ WebkitMaskImage: "url('https://img.icons8.com/ios/50/share.png')", maskImage: "url('https://img.icons8.com/ios/50/share.png')" }}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Story Body */}
            <div className="story-body" id="storyBody" ref={storyBodyRef}>
              {renderSlideContent()}
            </div>

            {/* Story Footer Controls */}
            <div className="story-footer">
              <div className="nav-group">
                <button className="btn" id="btnPrev" type="button" onClick={prevSlide}>
                  <span
                    className="cj-icon cj-icon-sm"
                    style={{ WebkitMaskImage: "url('https://img.icons8.com/ios/50/back--v1.png')", maskImage: "url('https://img.icons8.com/ios/50/back--v1.png')" }}
                    aria-hidden="true"
                  />
                  Anterior
                </button>
                <button className="btn btn-cyan" id="btnNext" type="button" onClick={nextSlide}>
                  Próxima
                  <span
                    className="cj-icon cj-icon-sm"
                    style={{ WebkitMaskImage: "url('https://img.icons8.com/ios/50/forward--v1.png')", maskImage: "url('https://img.icons8.com/ios/50/forward--v1.png')" }}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <button className="btn btn-primary" id="btnShareFooter" type="button" onClick={() => setShareOpen(true)}>
                <span
                  className="cj-icon cj-icon-sm"
                  style={{ WebkitMaskImage: "url('https://img.icons8.com/ios/50/share.png')", maskImage: "url('https://img.icons8.com/ios/50/share.png')" }}
                  aria-hidden="true"
                />
                Compartilhar esta tela
              </button>
            </div>
          </div>

          {/* SIDE RAIL */}
          <aside className="side-rail">
            <div className="rail-title">
              <span id="railHeading">{mode === "geral" ? "ROTEIRO CJ7" : "MEU REWIND"}</span>
              <span className="chip" id="railCount">
                {currentSlides.length} TELAS
              </span>
            </div>
            <div className="rail-list" id="railList">
              {currentSlides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className={`rail-item ${idx === slideIdx ? "active" : ""}`}
                  onClick={() => goToSlide(idx)}
                >
                  <span className="rail-num tabular">{String(idx + 1).padStart(2, "0")}</span>
                  <span className="rail-text">{slide.navTitle}</span>
                </div>
              ))}
            </div>
          </aside>
        </section>
      </main>

      {/* SHARE MODAL */}
      {shareOpen && (
        <div
          className="modal-backdrop open"
          id="shareModal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shareModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareOpen(false);
          }}
        >
          <div className="modal-card">
            <div className="modal-head">
              <div>
                <h2 id="shareModalTitle" style={{ fontFamily: "var(--font-display)", fontSize: "28px", letterSpacing: "0.04em" }}>
                  COMPARTILHAR TELA DO REWIND
                </h2>
                <p style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                  Versão de compartilhamento focada exclusivamente na visualização desta tela.
                </p>
              </div>
              <button className="icon-btn" id="btnCloseModal" type="button" aria-label="Fechar modal" onClick={() => setShareOpen(false)}>
                <span
                  className="cj-icon"
                  style={{ WebkitMaskImage: "url('https://img.icons8.com/ios/50/delete-sign--v1.png')", maskImage: "url('https://img.icons8.com/ios/50/delete-sign--v1.png')" }}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* DIRECT SHARE LINK INPUT */}
            <div className="share-link-input-group">
              <input
                type="text"
                readOnly
                value={getShareUrl()}
                id="shareUrlInput"
                aria-label="Link da versão de compartilhamento"
                onClick={(e) => (e.target as HTMLInputElement).select()}
              />
              <button className="btn btn-primary" id="btnCopyDirectLink" type="button" onClick={handleCopyLink}>
                Copiar
              </button>
            </div>

            {/* EXPORT FRAME */}
            <div className="export-frame" id="exportFrame" ref={exportFrameRef}>
              <div className="export-brand-bar">
                <strong style={{ color: "var(--text-primary)", letterSpacing: "0.05em" }}>
                  COPA JUNGE 7 • CJ REWIND
                </strong>
                <span id="exportMetaLabel">
                  {mode === "geral"
                    ? `FASE DE GRUPOS • ${activeSlideMeta.tag}`
                    : `MEU REWIND (@${activePersonalData.name.toUpperCase()}) • ${activeSlideMeta.tag}`}
                </span>
              </div>

              <div id="exportCloneBody" style={{ padding: "8px 0" }}>
                {renderSlideContent()}
              </div>

              <div className="export-footer-bar">
                <span>copajunge.games/rewind</span>
                <span>
                  Patrocínio oficial: <strong style={{ color: "var(--text-secondary)" }}>ClansBR</strong> &bull;{" "}
                  <strong style={{ color: "var(--text-secondary)" }}>Flabicar Veículos</strong>
                </span>
              </div>
            </div>

            {/* MODAL ACTIONS */}
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "flex-end" }}>
              <a
                href={getShareUrl()}
                target="_blank"
                rel="noreferrer"
                className="btn"
                id="btnOpenShareView"
              >
                Abrir versão de compartilhamento
              </a>
              <button className="btn btn-cyan" id="btnShareNativeModal" type="button" onClick={handleShareNativeOrCopy}>
                Compartilhar via redes
              </button>
              <button className="btn btn-primary" id="btnDownloadPng" type="button" onClick={handleDownloadPng}>
                Baixar PNG (1080×1350)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toastMsg && (
        <div className="toast show" id="toast" role="status" aria-live="polite">
          <span
            className="cj-icon cj-icon-sm"
            style={{
              WebkitMaskImage: "url('/assets/icons8/checkmark.png')",
              maskImage: "url('/assets/icons8/checkmark.png')",
              color: "#10B981"
            }}
            aria-hidden="true"
          />
          <span id="toastText">{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
