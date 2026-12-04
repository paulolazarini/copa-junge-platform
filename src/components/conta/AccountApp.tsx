"use client";
/**
 * Conta (CJ-010) em React — Vitrine de Colecionáveis e Perfil Gamer Refinado (Copa Junge 7).
 * Endpoints idênticos: GET/PUT /auth/v1/user, POST /auth/v1/token?grant_type=password, POST /auth/v1/logout,
 * POST /functions/v1/steam-profile, /api/faceit/connect/{status,start,unlink}, recuperação via services/password-recovery.mjs,
 * REST user_email_preferences e o widget de avisos do Apostuca (mountEmailPreferences).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { Btn, Card, Field, Modal, inputCls } from "@/components/ui/cj";
import { load, SESSION_KEY, SUPABASE, type Any } from "@/lib/legacy/runtime";
import {
  FACEIT_QUERY_KEYS,
  buildProfileMetadata,
  describeMarketing,
  faceitParamMessage,
  needsSteamLookup,
  otpErrorMessage,
  parseAuthCallback,
  profileErrorMessage,
  safeFaceitAvatar,
  safeSteamAvatar,
} from "@/lib/account/core.mjs";
import { playerPhoto } from "@/lib/player-photo";
import {
  CANONICAL_EMBLEMS,
  INITIAL_USER_EMBLEMS,
  TIER_CONFIG,
  type EmblemDefinition,
  type UserEmblem,
} from "@/types/emblems";
import { BadgeInspectionModal, BadgeShowcase } from "@/components/ui/user-badge";
import { EmblemCatalog } from "@/components/ui/emblem-catalog";
import { ORDERED_CANONICAL_EMBLEM_IDS } from "@/components/ui/emblem-catalog";
import {
  getUserCopaHistory,
  type UserCopaHistory,
  type UserCopaParticipation,
} from "@/lib/account/history";

type View = "loading" | "gate" | "otp" | "recovery" | "content";
type Msg = { text: string; tone?: string } | null;
const projectUrl = SUPABASE.url;
const S: Any = {
  session: null,
  recoveryReady: false,
  otpAttempt: 0,
  resendAt: 0,
  verifyAt: 0,
  recovery: null,
};
let mods: Any = null;
async function svc() {
  if (!mods) {
    const [auth, rec, steam] = await Promise.all([
      load("/services/auth-session.js"),
      load("/services/password-recovery.mjs"),
      load("/services/steam-signup-profile.mjs"),
    ]);
    mods = { auth, rec, steam };
  }
  return mods;
}
const readSession = () => mods.auth.readSession();
function persistSession(user: Any, updates: Any = {}) {
  S.session = {
    ...S.session,
    ...updates,
    user: { id: user.id, email: user.email, user_metadata: user.user_metadata || {} },
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(S.session));
  } catch {}
  window.dispatchEvent(new Event("cj7:account-updated"));
}
function setCurrentUser(u: Any) {
  S.user = u;
  persistSession(u);
}
function removeSession() {
  S.session = null;
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
  window.dispatchEvent(new Event("cj7:account-updated"));
}
async function authRequest(
  path: string,
  { method = "GET", body, token = S.session?.access_token }: Any = {}
) {
  if (!token) throw new Error("session");
  let res: Response;
  try {
    res = await fetch(`${projectUrl}${path}`, {
      method,
      headers: {
        apikey: SUPABASE.publishableKey,
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error("network");
  }
  if (!res.ok) {
    if (!readSession()?.access_token) throw new Error("session");
    throw Object.assign(new Error("request"), { status: res.status });
  }
  return res.status === 204 ? null : res.json();
}

const MsgP = ({ id, m }: { id: string; m: Msg }) => (
  <p
    id={id}
    role="status"
    aria-live="polite"
    hidden={!m?.text}
    data-tone={m?.tone}
    className={`text-[14px] ${
      m?.tone === "error"
        ? "text-[#FCA5A5]"
        : m?.tone === "warning"
        ? "text-[#FCD34D]"
        : "text-[#6EE7B7]"
    }`}
  >
    {m?.text}
  </p>
);

export function AccountApp() {
  const [view, setView] = useState<View>("loading");
  const [loadErr, setLoadErr] = useState(false);
  const [user, setUser] = useState<Any>(null);
  const [faceit, setFaceit] = useState<Any>(undefined);
  const [pastucasBalance, setPastucasBalance] = useState<number | null>(null);
  const [copaHistory, setCopaHistory] = useState<UserCopaHistory | null>(null);
  const [isRefreshingElo, setIsRefreshingElo] = useState(false);
  const [msgs, setMsgs] = useState<Record<string, Msg>>({});
  const msg = (id: string, text: string, tone = "success") =>
    setMsgs((m) => ({ ...m, [id]: text ? { text, tone } : null }));
  const [, rerender] = useState(0);

  async function loadPastucas() {
    if (!S.session?.access_token) {
      setPastucasBalance(0);
      return;
    }
    try {
      const res = await fetch(`${projectUrl}/rest/v1/rpc/fantasy_state`, {
        method: "POST",
        headers: {
          apikey: SUPABASE.publishableKey,
          Authorization: `Bearer ${S.session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const d = await res.json();
        setPastucasBalance(d?.team?.balance != null ? Number(d.team.balance) : 0);
      } else {
        setPastucasBalance(0);
      }
    } catch {
      setPastucasBalance(0);
    }
  }

  function renderProfile(u: Any) {
    setCurrentUser(u);
    setUser(u);
    setView("content");
    void loadFaceit();
    void loadPastucas();
  }
  async function loadFaceit(options?: { refresh?: boolean }) {
    if (!S.session?.access_token) return null;
    try {
      const url = options?.refresh
        ? "/api/faceit/connect/refresh"
        : "/api/faceit/connect/status";
      const r = await fetch(url, {
        headers: {
          Authorization: `Bearer ${S.session.access_token}`,
          Accept: "application/json",
        },
      });
      if (!r.ok) {
        setFaceit(null);
        return null;
      }
      const d = await r.json();
      const prof = d?.linked ? d.profile : null;
      setFaceit(prof);
      return prof;
    } catch {
      setFaceit(null);
      return null;
    }
  }

  async function refreshFaceitElo() {
    if (isRefreshingElo) return;
    setIsRefreshingElo(true);
    try {
      const prof = await loadFaceit({ refresh: true });
      if (prof && prof.faceit_elo != null) {
        msg("faceit-message", `Elo FACEIT sincronizado: ${prof.faceit_elo} (Nível ${prof.faceit_skill_level || "—"})`, "success");
      } else {
        msg("faceit-message", "Telemetria FACEIT consultada com sucesso.", "success");
      }
    } catch {
      msg("faceit-message", "Não foi possível atualizar o Elo no momento.", "error");
    } finally {
      setIsRefreshingElo(false);
    }
  }

  useEffect(() => {
    if (!user) {
      setCopaHistory(null);
      return;
    }
    let live = true;
    const md = user.user_metadata || {};
    getUserCopaHistory({
      faceitId: faceit?.faceit_player_id || md.faceit_player_id,
      steam64: md.steam_id,
      nickname: faceit?.faceit_nickname || md.faceit_nickname,
      username: md.username || user.email?.split("@")[0],
      fullName: md.full_name || md.name,
    }).then((hist) => {
      if (live) setCopaHistory(hist);
    });
    return () => {
      live = false;
    };
  }, [user, faceit]);
  async function loadUser() {
    if (!S.session?.access_token) return null;
    if (
      S.session.expires_at &&
      S.session.expires_at < Date.now() + 30000 &&
      S.session.refresh_token
    ) {
      try {
        await mods.auth.refreshSession();
        S.session = readSession();
      } catch {}
    }
    const loading = S.session,
      u = await authRequest("/auth/v1/user");
    if (S.session !== loading) throw new Error("session");
    persistSession(u);
    return u;
  }
  const gate = (text?: string) => {
    setView("gate");
    if (text) msg("account-gate-message", text, "error");
  };
  const showRecovery = () => {
    S.recoveryReady = true;
    setView("recovery");
  };

  useEffect(() => {
    let live = true;
    (async () => {
      await svc();
      if (!live) return;
      S.session = readSession();
      const q = new URLSearchParams(location.search),
        fm = faceitParamMessage(q);
      if (fm) {
        msg("faceit-message", fm.message, fm.tone);
        FACEIT_QUERY_KEYS.forEach((k) => q.delete(k));
        history.replaceState(null, "", `${location.pathname}${q.size ? "?" + q : ""}`);
      }
      const cb = parseAuthCallback(location.hash, location.search);
      if (cb.callback) {
        history.replaceState(null, "", `${location.pathname}${cb.cleanQuery}`);
        if (!cb.valid)
          return gate(
            "Este link é inválido, expirou ou já foi usado. Solicite um novo link."
          );
        const previous = S.session,
          storedBefore = readSession();
        const callbackSession = {
          access_token: cb.token,
          refresh_token: cb.refresh_token,
          expires_at: Date.now() + cb.expiresIn * 1000,
          recovery_pending: cb.type === "recovery",
          user: null,
        };
        S.session = callbackSession;
        const still = () => {
          if (S.session !== callbackSession) return false;
          const l = readSession();
          if (
            l?.user?.id === storedBefore?.user?.id &&
            Boolean(l?.recovery_pending) === Boolean(storedBefore?.recovery_pending)
          )
            return true;
          S.session = l;
          gate("Sua sessão mudou durante a recuperação. Solicite um novo link.");
          return false;
        };
        try {
          const u = await authRequest("/auth/v1/user", { token: cb.token });
          if (!still()) return;
          persistSession(u);
          if (cb.type === "recovery") showRecovery();
          else {
            renderProfile(u);
            msg(
              "profile-message",
              cb.type === "email_change"
                ? "E-mail confirmado."
                : "Conta confirmada."
            );
          }
        } catch (e: Any) {
          if (!still()) return;
          S.session = previous;
          gate(
            e.message === "network"
              ? "Não foi possível validar o link por um problema de conexão. Solicite um novo link e tente novamente."
              : "Este link é inválido, expirou ou já foi usado. Solicite um novo link."
          );
        }
        return;
      }
      if (S.session?.recovery_pending) {
        try {
          await loadUser();
          showRecovery();
        } catch {
          gate("Não foi possível validar a recuperação. Solicite um novo link.");
        }
      } else if (q.has("recovery"))
        gate("Não encontramos uma sessão de recuperação válida. Solicite um novo link.");
      else if (q.has("forgot")) gate();
      else if (!S.session?.access_token) {
        gate();
        void requestLogin();
      } else {
        try {
          renderProfile(await loadUser());
        } catch {
          if (!S.session?.access_token) gate();
          else setLoadErr(true);
        }
      }
    })();
    const onUpdated = async () => {
      if (S.user) return;
      const l = readSession();
      if (!l?.access_token || l.recovery_pending) return;
      S.session = l;
      try {
        renderProfile(await loadUser());
      } catch {
        setLoadErr(true);
      }
    };
    const onEnded = () => {
      S.otpAttempt++;
      S.session = null;
      S.user = null;
      S.recoveryReady = false;
      setUser(null);
      setView("gate");
    };
    window.addEventListener("cj7:account-updated", onUpdated);
    window.addEventListener("cj7:session-ended", onEnded);
    return () => {
      live = false;
      window.removeEventListener("cj7:account-updated", onUpdated);
      window.removeEventListener("cj7:session-ended", onEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    const handle =
      String(user.user_metadata?.username || "").trim() ||
      String(user.email?.split("@")[0] || "").trim();
    document.title = handle
      ? `@${handle} · Minha conta Copa Junge`
      : "Minha conta · Copa Junge";
  }, [user]);

  async function signOut() {
    try {
      await authRequest("/auth/v1/logout", { method: "POST", body: {} });
    } catch {}
    removeSession();
    S.user = null;
    setUser(null);
    setView("gate");
  }

  return (
    <main
      className="mx-auto flex w-full max-w-[1020px] flex-col gap-6 px-4 pb-32 pt-6 sm:px-6"
      data-account-react
    >
      {view === "loading" && (
        <section
          id="account-loading"
          role="status"
          aria-live="polite"
          className="py-16 text-center text-[#9CA3AF]"
        >
          {loadErr
            ? "Não foi possível validar sua sessão. Atualize a página para tentar novamente."
            : "Carregando sua conta"}
        </section>
      )}
      {(view === "gate" || view === "otp") && (
        <Gate
          view={view}
          setView={setView}
          msgs={msgs}
          msg={msg}
          showRecovery={showRecovery}
          rerender={() => rerender((x) => x + 1)}
        />
      )}
      {view === "recovery" && (
        <Recovery
          msgs={msgs}
          msg={msg}
          gate={gate}
          renderProfile={renderProfile}
        />
      )}
      {view === "content" && user && (
        <Content
          user={user}
          faceit={faceit}
          msgs={msgs}
          msg={msg}
          renderProfile={renderProfile}
          signOut={signOut}
          loadFaceit={loadFaceit}
          refreshFaceitElo={refreshFaceitElo}
          isRefreshingElo={isRefreshingElo}
          pastucasBalance={pastucasBalance}
          copaHistory={copaHistory}
        />
      )}
    </main>
  );
}

function Gate({ view, setView, msgs, msg, showRecovery }: Any) {
  const [email, setEmail] = useState(() =>
    typeof location !== "undefined" && new URLSearchParams(location.search).has("forgot")
      ? ""
      : ""
  );
  const [otpEmail, setOtpEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const resendLeft = Math.max(0, Math.ceil((S.resendAt - now) / 1000)),
    verifyLeft = Math.max(0, Math.ceil((S.verifyAt - now) / 1000));
  const rec = () =>
    (S.recovery ||= mods.rec.createPasswordRecoveryClient({
      url: SUPABASE.url,
      publishableKey: SUPABASE.publishableKey,
    }));
  async function send(e: React.FormEvent | React.MouseEvent, resend = false) {
    e.preventDefault();
    if (busy || Date.now() < S.resendAt) return;
    const id = resend ? "recovery-otp-message" : "reset-request-message";
    let em: string;
    try {
      em = mods.rec.normalizeRecoveryEmail(resend ? otpEmail : email);
    } catch (err: Any) {
      msg(id, otpErrorMessage(err), "error");
      return;
    }
    const attempt = ++S.otpAttempt;
    msg(id, "Solicitando recuperação…");
    setBusy(true);
    S.resendAt = Date.now() + mods.rec.RECOVERY_RESEND_SECONDS * 1000;
    setNow(Date.now());
    try {
      await rec().send(em, location.origin);
      if (attempt !== S.otpAttempt) return;
      setEmail(em);
      setOtpEmail(em);
      setCode("");
      setView("otp");
      msg(
        "recovery-otp-message",
        "Se houver uma conta para esse e-mail, a recuperação chegará em breve. Se o e-mail trouxer um link, ele também continua funcionando."
      );
    } catch (err: Any) {
      if (attempt !== S.otpAttempt) return;
      if (err.retryAfter) S.resendAt = Date.now() + err.retryAfter * 1000;
      msg(
        id,
        err.message === "request"
          ? "Não foi possível solicitar a recuperação agora. Aguarde e tente novamente."
          : otpErrorMessage(err),
        "error"
      );
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (busy || Date.now() < S.verifyAt) return;
    const attempt = ++S.otpAttempt,
      before = readSession(),
      c = code;
    setCode("");
    msg("recovery-otp-message", "Verificando código…");
    setBusy(true);
    try {
      const verified = await rec().verify(otpEmail, c);
      if (attempt !== S.otpAttempt) return;
      const latest = readSession();
      if (
        latest?.user?.id !== before?.user?.id ||
        Boolean(latest?.recovery_pending) !== Boolean(before?.recovery_pending)
      ) {
        msg(
          "recovery-otp-message",
          "Sua sessão mudou durante a verificação. Use um novo código de recuperação.",
          "error"
        );
        return;
      }
      S.session = verified;
      persistSession(verified.user);
      showRecovery();
    } catch (err: Any) {
      if (attempt !== S.otpAttempt) return;
      if (err.retryAfter) {
        S.verifyAt = Date.now() + err.retryAfter * 1000;
        S.resendAt = Math.max(S.resendAt, S.verifyAt);
      }
      msg("recovery-otp-message", otpErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }
  const cooldown = verifyLeft
    ? "Aguarde o intervalo para verificar outro código. O botão será liberado automaticamente."
    : resendLeft
    ? "Aguarde o intervalo de reenvio. O botão será liberado automaticamente."
    : "";
  return (
    <section
      id="account-gate"
      aria-labelledby="account-gate-title"
      className="grid gap-5 md:grid-cols-2"
    >
      {view === "gate" && (
        <Card className="account-gate-copy flex flex-col items-start gap-3">
          <span className="text-[12px] text-[#9CA3AF]">Copa Junge · sua identidade</span>
          <h1 id="account-gate-title" className="font-display text-[32px] leading-9 text-white">
            Entre para ver sua conta
          </h1>
          <p className="text-[#D1D5DB]">
            Entre para ajustar seu username, conectar a Steam e cuidar da segurança do acesso.
          </p>
          <MsgP id="account-gate-message" m={msgs["account-gate-message"]} />
          <Btn data-auth-open="login" onClick={() => void requestLogin()}>
            Entrar ou criar conta
          </Btn>
        </Card>
      )}
      {view === "gate" ? (
        <Card>
          <form
            id="reset-request-form"
            className="flex flex-col gap-3"
            onSubmit={(e) => void send(e)}
            aria-busy={busy}
          >
            <span className="text-[12px] text-[#9CA3AF]">Acesso</span>
            <h2 className="text-[20px] font-semibold text-white">Esqueceu sua senha?</h2>
            <p className="text-[14px] text-[#D1D5DB]">
              Solicite a recuperação e confirme o código recebido antes de definir sua nova senha.
            </p>
            <Field label="E-mail da conta">
              <input
                id="reset-email"
                className={inputCls}
                type="email"
                autoComplete="email"
                placeholder="seu@email.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
                autoFocus={
                  typeof location !== "undefined" &&
                  new URLSearchParams(location.search).has("forgot")
                }
              />
            </Field>
            <Btn
              id="reset-send"
              type="submit"
              variant="secondary"
              disabled={busy || resendLeft > 0}
            >
              Enviar recuperação
            </Btn>
            <Btn
              id="recovery-otp-open"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setOtpEmail(email.trim());
                setCode("");
                msg("recovery-otp-message", "");
                setView("otp");
              }}
            >
              Já tenho um código
            </Btn>
            <MsgP id="reset-request-message" m={msgs["reset-request-message"]} />
          </form>
        </Card>
      ) : (
        <Card className="md:col-span-2 md:max-w-[480px]">
          <form
            id="recovery-otp-form"
            className="flex flex-col gap-3"
            onSubmit={verify}
            aria-busy={busy}
            aria-labelledby="recovery-otp-title"
          >
            <span className="text-[12px] text-[#9CA3AF]">Confirme sua identidade</span>
            <h2 id="recovery-otp-title" className="text-[20px] font-semibold text-white">
              Código do e-mail
            </h2>
            <p className="text-[14px] text-[#D1D5DB]">
              Use o código de recuperação mais recente. Ele expira e só pode ser usado uma vez.
              Confira também o Lixo Eletrônico.
            </p>
            <Field label="E-mail da conta">
              <input
                id="recovery-otp-email"
                className={inputCls}
                type="email"
                autoComplete="email"
                required
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                disabled={busy}
              />
            </Field>
            <Field label="Código de recuperação">
              <input
                id="recovery-otp-code"
                className={inputCls}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoCapitalize="off"
                spellCheck={false}
                maxLength={20}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={busy}
                autoFocus
                aria-describedby="recovery-otp-help"
              />
            </Field>
            <small id="recovery-otp-help" className="text-[12px] text-[#9CA3AF]">
              Cole ou digite o código numérico do e-mail. Não compartilhe este código.
            </small>
            <Btn id="recovery-otp-submit" type="submit" disabled={busy || verifyLeft > 0}>
              Verificar código
            </Btn>
            <Btn
              id="recovery-otp-resend"
              variant="secondary"
              disabled={busy || resendLeft > 0}
              onClick={(e) => void send(e, true)}
            >
              Reenviar recuperação
            </Btn>
            <MsgP
              id="recovery-otp-cooldown"
              m={cooldown ? { text: cooldown, tone: "info" } : null}
            />
            <Btn
              id="recovery-otp-back"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                S.otpAttempt++;
                setCode("");
                setView("gate");
              }}
            >
              Voltar
            </Btn>
            <MsgP id="recovery-otp-message" m={msgs["recovery-otp-message"]} />
          </form>
        </Card>
      )}
    </section>
  );
}

function Recovery({ msgs, msg, gate, renderProfile }: Any) {
  const [pw, setPw] = useState(""),
    [pw2, setPw2] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!S.recoveryReady || busy) return;
    msg("recovery-message", "");
    if (pw.length < 6) {
      msg("recovery-message", "Use pelo menos 6 caracteres na nova senha.", "error");
      return;
    }
    if (pw !== pw2) {
      msg("recovery-message", "As senhas novas não coincidem.", "error");
      return;
    }
    const active = readSession();
    if (!active?.recovery_pending || active.user?.id !== S.session?.user?.id) {
      S.recoveryReady = false;
      gate("Sua sessão de recuperação terminou. Solicite um novo link.");
      return;
    }
    S.session = active;
    const req = S.session;
    setBusy(true);
    try {
      const u = await authRequest("/auth/v1/user", {
        method: "PUT",
        body: { password: pw },
      });
      const latest = readSession();
      if (
        S.session !== req ||
        latest?.user?.id !== u.id ||
        !latest?.recovery_pending
      )
        return;
      S.session = latest;
      S.recoveryReady = false;
      S.session.recovery_pending = false;
      history.replaceState(null, "", location.pathname);
      renderProfile(u);
      msg("password-message", "Senha atualizada.");
    } catch (err: Any) {
      if (S.session !== req) return;
      if (err.message === "session" || err.status === 401 || err.status === 403) {
        S.recoveryReady = false;
        gate("Sua sessão de recuperação expirou. Solicite um novo link.");
        return;
      }
      msg(
        "recovery-message",
        "Não foi possível atualizar a senha. Verifique o link e os requisitos da nova senha.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card id="account-recovery" aria-labelledby="recovery-title" className="max-w-[480px]">
      <span className="text-[12px] text-[#9CA3AF]">Segurança da conta</span>
      <h1 id="recovery-title" className="font-display text-[28px] text-white">
        Defina uma nova senha.
      </h1>
      <p className="mb-3 text-[14px] text-[#D1D5DB]">
        Sua recuperação foi validada. Escolha e confirme uma senha nova para continuar.
      </p>
      <form id="recovery-form" className="flex flex-col gap-3" onSubmit={submit} aria-busy={busy}>
        <Field label="Nova senha">
          <input
            id="recovery-password"
            className={inputCls}
            type="password"
            autoComplete="new-password"
            minLength={6}
            required
            autoFocus
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </Field>
        <Field label="Repita a nova senha">
          <input
            id="recovery-confirm"
            className={inputCls}
            type="password"
            autoComplete="new-password"
            minLength={6}
            required
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
          />
        </Field>
        <Btn type="submit" disabled={busy}>
          Salvar nova senha
        </Btn>
        <MsgP id="recovery-message" m={msgs["recovery-message"]} />
      </form>
    </Card>
  );
}

function Content({
  user,
  faceit,
  msgs,
  msg,
  renderProfile,
  signOut,
  loadFaceit,
  refreshFaceitElo,
  isRefreshingElo,
  pastucasBalance,
  copaHistory,
}: Any) {
  const md = user.user_metadata || {};
  let steamUrl0 = "";
  try {
    steamUrl0 = mods.steam.normalizeSteamProfileUrl(md.steam_profile_url || "");
  } catch {}

  const [activeTab, setActiveTab] = useState<"showcase" | "identity" | "security">(
    "showcase"
  );
  const [showcaseMode, setShowcaseMode] = useState<"user" | "catalog">("user");
  const [f, setF] = useState({
    username: String(md.username || "").trim(),
    fullName: String(md.full_name || md.name || "").trim(),
    steamUsername: String(md.steam_username || "").trim(),
    steamUrl: steamUrl0,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [pwf, setPwf] = useState({ cur: "", n: "", c: "" });

  // Emblemas do Usuário & Destaque no Perfil (carregados dinamicamente do Supabase)
  const [userEmblems, setUserEmblems] = useState<UserEmblem[]>([]);
  const [equippedBadgeId, setEquippedBadgeId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("cj7:equipped_badge_id");
      if (saved) return saved;
    }
    return md.equipped_badge_id || "";
  });
  const [inspectModalBadge, setInspectModalBadge] = useState<
    EmblemDefinition | UserEmblem | null
  >(null);

  const handle =
    String(md.username || "").trim() ||
    String(user.email?.split("@")[0] || "").trim() ||
    "Jogador";
  const avatar = playerPhoto(
    { steamId: md.steam_id },
    safeSteamAvatar(md.steam_avatar_url) ||
      (faceit?.faceit_avatar_url ? safeFaceitAvatar(faceit.faceit_avatar_url) : "")
  );

  const equippedDefinition =
    (equippedBadgeId && CANONICAL_EMBLEMS[equippedBadgeId]) || null;
  const equippedTierConfig = equippedDefinition
    ? TIER_CONFIG[equippedDefinition.tier] || TIER_CONFIG.bronze
    : TIER_CONFIG.bronze;

  // Sincronização e carregamento em tempo real dos colecionáveis no Supabase
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    async function syncAndFetchCollectibles() {
      try {
        if (S.session?.access_token) {
          try {
            await fetch(`${projectUrl}/rest/v1/rpc/sync_user_collectibles`, {
              method: "POST",
              headers: {
                apikey: SUPABASE.publishableKey,
                Authorization: `Bearer ${S.session.access_token}`,
                "Content-Type": "application/json",
              },
            });
          } catch {}
        }

        const res = await fetch(
          `${projectUrl}/rest/v1/user_collectibles?select=*&user_id=eq.${user.id}`,
          {
            headers: {
              apikey: SUPABASE.publishableKey,
              Authorization: `Bearer ${S.session?.access_token || SUPABASE.publishableKey}`,
            },
          }
        );
        if (!res.ok) return;
        const list = await res.json();
        if (cancelled || !Array.isArray(list)) return;

        const unlockedMap = new Map<string, Any>();
        for (const item of list) {
          unlockedMap.set(item.emblem_id, item);
        }

        const mapped: UserEmblem[] = ORDERED_CANONICAL_EMBLEM_IDS.map((id) => {
          const def = CANONICAL_EMBLEMS[id];
          const record = unlockedMap.get(id);
          const isUnlocked = unlockedMap.has(id);
          const isEquipped = isUnlocked && equippedBadgeId === id;
          return {
            id: record?.id || `ue-${id}`,
            userId: user.id,
            emblemId: id,
            season: record?.season || def?.season || "COPA_JUNGE_7",
            currentTier: def?.tier || "bronze",
            isEquipped,
            isUnlocked,
            unlockedAt: record?.unlocked_at,
            metadata: record?.metadata,
            definition: def,
          };
        });

        setUserEmblems(mapped);

        // Se o badge configurado não estiver desbloqueado, limpa do estado e do storage
        if (equippedBadgeId && !unlockedMap.has(equippedBadgeId)) {
          setEquippedBadgeId("");
          try {
            localStorage.removeItem("cj7:equipped_badge_id");
          } catch {}
        }
      } catch (err) {
        console.error("Erro ao sincronizar colecionáveis:", err);
      }
    }

    void syncAndFetchCollectibles();
    return () => {
      cancelled = true;
    };
  }, [user?.id, equippedBadgeId]);

  function handleEquipBadge(badgeId: string) {
    const isUnlocked = userEmblems.some(
      (e) => (e.emblemId === badgeId || e.definition?.id === badgeId) && e.isUnlocked
    );
    if (!isUnlocked) {
      msg("profile-message", "Este colecionável ainda não foi desbloqueado na sua conta.", "warning");
      return;
    }
    setEquippedBadgeId(badgeId);
    try {
      localStorage.setItem("cj7:equipped_badge_id", badgeId);
    } catch {}
    setUserEmblems((prev) =>
      prev.map((e) => ({
        ...e,
        isEquipped:
          e.emblemId === badgeId || (e.definition && e.definition.id === badgeId),
      }))
    );
    void authRequest("/auth/v1/user", {
      method: "PUT",
      body: { data: { ...S.user?.user_metadata, equipped_badge_id: badgeId } },
    })
      .then((u) => {
        if (u) persistSession(u);
      })
      .catch(() => {});
    msg("profile-message", "Insígnia equipada no perfil com sucesso!");
  }

  function handleUnequipBadge(badgeId: string) {
    if (equippedBadgeId === badgeId) {
      setEquippedBadgeId("");
      try {
        localStorage.removeItem("cj7:equipped_badge_id");
      } catch {}
      setUserEmblems((prev) =>
        prev.map((e) =>
          e.emblemId === badgeId ? { ...e, isEquipped: false } : e
        )
      );
      void authRequest("/auth/v1/user", {
        method: "PUT",
        body: { data: { ...S.user?.user_metadata, equipped_badge_id: "" } },
      })
        .then((u) => {
          if (u) persistSession(u);
        })
        .catch(() => {});
      msg("profile-message", "Insígnia desequipada do perfil.");
    }
  }

  async function resolveSteam(url: string) {
    const r = await fetch(`${projectUrl}/functions/v1/steam-profile`, {
      method: "POST",
      headers: {
        apikey: SUPABASE.publishableKey,
        Authorization: `Bearer ${S.session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ steam_url: url }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error("steam");
    const d = await r.json(),
      av = safeSteamAvatar(d.avatar_url);
    if (!/^\d{17}$/.test(d.steam_id || "") || !av) throw new Error("steam");
    return {
      steam_id: d.steam_id,
      steam_avatar_url: av,
      steam_profile_url: d.profile_url || url,
    };
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    msg("profile-message", "");
    setBusy("profile");
    try {
      const username = mods.steam.normalizeCopaJungeUsername(f.username),
        steamUsername = mods.steam.normalizeSteamUsername(f.steamUsername),
        steamUrl = mods.steam.normalizeSteamProfileUrl(f.steamUrl);
      const old = S.user?.user_metadata || {};
      let steam = null,
        unavailable = false;
      if (needsSteamLookup(steamUrl, old)) {
        try {
          steam = await resolveSteam(steamUrl);
        } catch {
          unavailable = true;
        }
      }
      const meta = buildProfileMetadata(
        old,
        { username, steamUsername, steamUrl },
        steam
      );
      meta.full_name = f.fullName;
      const u = await authRequest("/auth/v1/user", {
        method: "PUT",
        body: { data: meta },
      });
      renderProfile(u);
      msg(
        "profile-message",
        unavailable
          ? "Username e link salvos. Não conseguimos carregar a foto da Steam; tente de novo em instantes."
          : "Dados de perfil salvos com sucesso!",
        unavailable ? "warning" : "success"
      );
    } catch (err: Any) {
      msg("profile-message", profileErrorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  }

  async function reauth(password: string) {
    const r = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: SUPABASE.publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: S.user.email, password }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error("credentials");
    const d = await r.json();
    persistSession(d.user || S.user, {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: Date.now() + (d.expires_in || 3600) * 1000,
    });
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    msg("password-message", "");
    if (pwf.n !== pwf.c) {
      msg("password-message", "As senhas novas não coincidem.", "error");
      return;
    }
    setBusy("password");
    try {
      await reauth(pwf.cur);
      const u = await authRequest("/auth/v1/user", {
        method: "PUT",
        body: { password: pwf.n },
      });
      renderProfile(u);
      msg("password-message", "Senha atualizada com sucesso.");
      setPwf({ cur: "", n: "", c: "" });
    } catch {
      msg(
        "password-message",
        "Não foi possível alterar a senha. Confira a senha atual e os requisitos da nova senha.",
        "error"
      );
    } finally {
      setBusy(null);
    }
  }

  async function linkFaceit() {
    if (!S.session?.access_token) {
      void requestLogin(() => {
        S.session = readSession();
        void linkFaceit();
      });
      return;
    }
    setBusy("faceit");
    msg("faceit-message", "Iniciando conexão segura com a FACEIT…");
    try {
      const r = await fetch("/api/faceit/connect/start?format=json", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${S.session.access_token}`,
          Accept: "application/json",
        },
      });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.url)
        throw new Error(d?.message || "Falha ao iniciar autenticação");
      window.location.href = d.url;
    } catch {
      setBusy(null);
      msg(
        "faceit-message",
        "Não foi possível conectar à FACEIT. Tente novamente mais tarde.",
        "error"
      );
    }
  }

  async function unlinkFaceit() {
    if (!S.session?.access_token) return;
    setBusy("unlink");
    try {
      const r = await fetch("/api/faceit/connect/unlink", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${S.session.access_token}`,
          Accept: "application/json",
        },
      });
      const d = await r.json().catch(() => null);
      setUnlinkOpen(false);
      if (!r.ok) {
        if (r.status === 409 || d?.error === "ACTIVE_CHAMPIONSHIP_LOCK") {
          msg(
            "faceit-message",
            d?.message ||
              "Não é possível desvincular a conta FACEIT enquanto estiver escalado em campeonato em andamento. Saia da equipe ou contate a administração.",
            "error"
          );
          return;
        }
        throw new Error(d?.message || "Falha ao desvincular conta");
      }
      void loadFaceit();
      msg("faceit-message", "Conta FACEIT desvinculada com sucesso.");
    } catch {
      setUnlinkOpen(false);
      msg(
        "faceit-message",
        "Erro ao desvincular a conta FACEIT. Tente novamente.",
        "error"
      );
    } finally {
      setBusy(null);
    }
  }

  const linked = Boolean(faceit?.faceit_player_id);
  const fnick = faceit?.faceit_nickname || "";

  return (
    <div id="account-content" className="flex flex-col gap-6">
      {/* 1. Hero Gamer do Atleta (Canônico DS) */}
      <section className="profile-hero-banner" aria-label="Hero do Perfil">
        <div className="profile-hero-top">
          <div className="profile-user-group">
            <div
              className="profile-avatar-box"
              id="profile-avatar-container"
              style={{
                borderColor: equippedTierConfig.border,
                boxShadow: `0 0 24px ${equippedTierConfig.glow}`,
              }}
            >
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  id="profile-avatar"
                  src={avatar}
                  alt={`Foto de perfil de ${handle}`}
                  className="size-full rounded-full object-cover"
                />
              ) : (
                <span>{handle ? handle.charAt(0).toUpperCase() : "J"}</span>
              )}
              <span className="profile-avatar-status" title="Online no portal" />
            </div>

            <div className="profile-info">
              <div className="profile-gamertag font-display">
                {handle.toUpperCase()}
                {(() => {
                  const teamEmblem = userEmblems.find(
                    (e) => e.isUnlocked && e.definition?.category === "team_pin"
                  );
                  const rawTeam = teamEmblem?.metadata?.team;
                  const teamName = (typeof rawTeam === "string" && rawTeam.trim()) ||
                    (teamEmblem?.definition
                      ? teamEmblem.definition.name.replace("Pin de Atleta: ", "")
                      : "");
                  const teamLogoUrl = teamEmblem?.definition?.assetUrl || null;

                  return teamName ? (
                    <span className="profile-team-badge">
                      {teamLogoUrl && (
                        <Image
                          src={teamLogoUrl}
                          alt={`Escudo ${teamName}`}
                          width={14}
                          height={14}
                          className="object-contain"
                          unoptimized
                        />
                      )}
                      {teamName.toUpperCase()}
                    </span>
                  ) : (
                    <span
                      className="profile-team-badge"
                      style={{ borderColor: "#3D3D4D", color: "#9CA3AF" }}
                    >
                      COMUNIDADE CJ7
                    </span>
                  );
                })()}
              </div>
              <div className="profile-subinfo">
                <span>{f.fullName || (handle ? `@${handle}` : "Atleta CJ")}</span>
                <span>·</span>
                <span className="text-[#9CA3AF]">{copaHistory?.memberSince || "Membro da Comunidade"}</span>
              </div>
            </div>
          </div>

          {/* Card de Insígnia em Destaque */}
          {equippedDefinition ? (
            <div
              className="profile-equipped-badge-card"
              id="profile-equipped-card"
              style={{
                borderColor: equippedTierConfig.border,
                boxShadow: `0 0 24px ${equippedTierConfig.glow}`,
              }}
              onClick={() => setInspectModalBadge(equippedDefinition)}
              title="Clique para inspecionar insígnia"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setInspectModalBadge(equippedDefinition);
                }
              }}
            >
              <Image
                src={equippedDefinition.assetUrl}
                className="profile-equipped-img"
                id="profile-equipped-img"
                alt="Insígnia em Destaque"
                width={58}
                height={58}
                unoptimized
              />
              <div className="profile-equipped-text">
                <span className="profile-equipped-label">Insígnia em Destaque</span>
                <span className="profile-equipped-title font-display" id="profile-equipped-name">
                  {equippedDefinition.name}
                </span>
                <span className="profile-equipped-sub">Visível no Header & Rankings</span>
              </div>
            </div>
          ) : (
            <div
              className="profile-equipped-badge-card"
              id="profile-equipped-card"
              style={{
                borderColor: "#2D2D3D",
                background: "rgba(20, 20, 30, 0.6)",
                cursor: "pointer",
              }}
              onClick={() => {
                setActiveTab("showcase");
                setShowcaseMode("user");
              }}
              title="Clique para escolher um colecionável da sua vitrine"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveTab("showcase");
                  setShowcaseMode("user");
                }
              }}
            >
              <div className="flex size-[58px] items-center justify-center rounded-xl border border-dashed border-[#3D3D4D] bg-[#14141E] text-2xl text-[#6B7280]">
                🛡️
              </div>
              <div className="profile-equipped-text">
                <span className="profile-equipped-label">Nenhum Emblema Equipado</span>
                <span className="profile-equipped-title font-display text-[#9CA3AF]" id="profile-equipped-name">
                  Escolha na Vitrine
                </span>
                <span className="profile-equipped-sub text-[#6B7280]">Clique para equipar no perfil</span>
              </div>
            </div>
          )}
        </div>

        {/* Faixa de Telemetria Rápida */}
        <div className="profile-telemetry-strip">
          <div className="telemetry-item">
            <span className="t-label">Colecionáveis</span>
            <span className="t-val text-[#0EA5E9]">
              {userEmblems.filter((e) => e.isUnlocked).length}{" "}
              <small className="text-[12px] text-[#9CA3AF]">
                / {ORDERED_CANONICAL_EMBLEM_IDS.length}
              </small>
            </span>
          </div>
          <div className="telemetry-item">
            <span className="t-label">Troféus de Pódio</span>
            <span className="t-val text-[#FDE047]">
              {
                userEmblems.filter(
                  (e) =>
                    e.isUnlocked &&
                    (e.definition?.category === "trophy_pastola" ||
                      e.definition?.category === "trophy_pickem")
                ).length
              }{" "}
              <small className="text-[12px] text-[#9CA3AF]">🏆</small>
            </span>
          </div>
          <div className="telemetry-item">
            <div className="flex items-center justify-between">
              <span className="t-label">Elo FACEIT</span>
              <button
                type="button"
                onClick={() => void refreshFaceitElo()}
                disabled={isRefreshingElo || !faceit?.faceit_player_id}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF8A4C] hover:text-[#FFA372] disabled:opacity-40 transition-colors"
                title="Atualizar Elo na FACEIT agora"
              >
                <svg
                  className={`size-3 ${isRefreshingElo ? "animate-spin" : ""}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M21 21v-5h-5" />
                </svg>
                {isRefreshingElo ? "Buscando..." : "Atualizar"}
              </button>
            </div>
            <span className="t-val text-[#FF884D]">
              {faceit?.faceit_elo != null ? (
                <>
                  {faceit.faceit_elo}{" "}
                  <small className="text-[12px] text-[#9CA3AF]">
                    Nv. {faceit?.faceit_skill_level || "—"}
                  </small>
                </>
              ) : faceit?.faceit_player_id ? (
                <>
                  —{" "}
                  <small className="text-[12px] text-[#9CA3AF]">
                    Nv. {faceit?.faceit_skill_level || "—"}
                  </small>
                </>
              ) : (
                <span className="text-[13px] text-[#9CA3AF]">Não vinculado</span>
              )}
            </span>
          </div>
          <div className="telemetry-item">
            <span className="t-label">Saldo Pastucas</span>
            <a
              href="/apostuca?area=mine&season=COPA_JUNGE_7"
              className="t-val text-white transition-opacity hover:opacity-80"
              title="Acessar Minhas Apostucas"
            >
              {pastucasBalance !== null ? pastucasBalance : 0}{" "}
              <Image
                src="/assets/pastuca.png"
                alt="Pastel"
                width={16}
                height={16}
                className="inline-block object-contain"
                unoptimized
              />
            </a>
          </div>
        </div>

        {/* Resumo Histórico de Participações nas Copas Junge */}
        {copaHistory && copaHistory.participations.length > 0 && (
          <div className="mt-5 rounded-2xl border border-[#2D2D3D] bg-[#14141E]/90 p-4 shadow-[0_4px_24px_rgba(0,0,0,0.3)] backdrop-blur-md">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#2D2D3D]/60 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-lg bg-[#FF8A4C]/10 text-sm text-[#FF8A4C]">
                  🏆
                </span>
                <span className="font-display text-[14px] font-bold tracking-wide text-white uppercase">
                  Trajetória Oficial nas Copas Junge
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9CA3AF]">
                <span>
                  {copaHistory.totalEditions} {copaHistory.totalEditions === 1 ? "edição" : "edições"}
                </span>
                {copaHistory.titlesCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#EAB308]/15 px-2 py-0.5 font-bold text-[#FDE047]">
                    🏆 {copaHistory.titlesCount}x Campeão
                  </span>
                )}
                {copaHistory.runnerUpCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#94A3B8]/15 px-2 py-0.5 font-bold text-[#E2E8F0]">
                    🥈 {copaHistory.runnerUpCount}x Vice
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {copaHistory.participations.map((part: UserCopaParticipation) => (
                <div
                  key={part.editionId}
                  className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#2D2D3D] bg-[#1A1A28] p-3.5 transition-all hover:border-[#3D3D52]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF8A4C]">
                        {part.editionName}
                      </div>
                      <div className="mt-0.5 font-display text-[14px] font-bold text-white">
                        {part.teamName}
                      </div>
                    </div>
                    {part.isChampion && (
                      <span className="rounded bg-[#EAB308]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#FDE047]">
                        CAMPEÃO
                      </span>
                    )}
                    {part.isRunnerUp && (
                      <span className="rounded bg-[#94A3B8]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#E2E8F0]">
                        VICE
                      </span>
                    )}
                    {!part.isChampion && !part.isRunnerUp && part.matchesPlayed === 0 && (
                      <span className="rounded bg-[#0EA5E9]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#38BDF8]">
                        INSCRITO
                      </span>
                    )}
                  </div>

                  {part.matchesPlayed > 0 ? (
                    <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-[#2D2D3D]/60 pt-2 text-center">
                      <div>
                        <div className="text-[10px] uppercase text-[#6B7280]">Rating</div>
                        <div className="font-mono text-[12px] font-bold text-[#22C55E]">
                          {part.rating !== null ? part.rating.toFixed(2) : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-[#6B7280]">K/D</div>
                        <div className="font-mono text-[12px] font-bold text-white">
                          {part.kd !== null ? part.kd.toFixed(2) : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-[#6B7280]">ADR</div>
                        <div className="font-mono text-[12px] font-bold text-white">
                          {part.adr !== null ? part.adr.toFixed(1) : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-[#6B7280]">Partidas</div>
                        <div className="font-mono text-[12px] font-bold text-[#9CA3AF]">
                          {part.matchesPlayed}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 border-t border-[#2D2D3D]/60 pt-2 text-[11px] text-[#9CA3AF]">
                      Edição atual em andamento.
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. Navegação em Abas do Perfil */}
      <nav className="profile-subnav" aria-label="Abas do Perfil">
        <button
          type="button"
          className={`profile-subtab ${activeTab === "showcase" ? "active" : ""}`}
          onClick={() => setActiveTab("showcase")}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
            <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
            <path d="M4 22h16" />
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
          </svg>
          Vitrine de Colecionáveis ({userEmblems.filter((e) => e.isUnlocked).length})
        </button>

        <button
          type="button"
          className={`profile-subtab ${activeTab === "identity" ? "active" : ""}`}
          onClick={() => setActiveTab("identity")}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="19" x2="19" y1="8" y2="14" />
            <line x1="22" x2="16" y1="11" y2="11" />
          </svg>
          Identidade & Contas Conectadas
        </button>

        <button
          type="button"
          className={`profile-subtab ${activeTab === "security" ? "active" : ""}`}
          onClick={() => setActiveTab("security")}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          Segurança & Notificações
        </button>
      </nav>

      {/* ABA 1: Vitrine de Colecionáveis */}
      {activeTab === "showcase" && (
        <section aria-labelledby="showcase-heading">
          <h2 id="showcase-heading" className="sr-only">
            Vitrine de Colecionáveis
          </h2>

          {/* Toggle Meus Colecionáveis vs Catálogo Completo */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#2D2D3D] pb-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.5px] text-[#0EA5E9]">
                Vitrine & Galeria
              </span>
              <h3 className="text-[18px] font-bold text-white">
                {showcaseMode === "user"
                  ? "Meus Colecionáveis Conquistados"
                  : `Catálogo Completo — ${ORDERED_CANONICAL_EMBLEM_IDS.length} Colecionáveis 3D`}
              </h3>
            </div>
            <div className="inline-flex rounded-xl border border-[#2D2D3D] bg-[#14141E] p-1">
              <button
                type="button"
                className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
                  showcaseMode === "user"
                    ? "bg-[#0EA5E9] text-white shadow-[0_0_12px_rgba(14,165,233,0.35)]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
                onClick={() => setShowcaseMode("user")}
              >
                Meus Colecionáveis ({userEmblems.filter((e) => e.isUnlocked).length})
              </button>
              <button
                type="button"
                className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
                  showcaseMode === "catalog"
                    ? "bg-[#0EA5E9] text-white shadow-[0_0_12px_rgba(14,165,233,0.35)]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
                onClick={() => setShowcaseMode("catalog")}
              >
                Catálogo Completo ({ORDERED_CANONICAL_EMBLEM_IDS.length})
              </button>
            </div>
          </div>

          {showcaseMode === "user" ? (
            <BadgeShowcase
              userEmblems={userEmblems}
              equippedBadgeId={equippedBadgeId}
              onEquipBadge={handleEquipBadge}
              onUnequipBadge={handleUnequipBadge}
              userNickname={handle}
            />
          ) : (
            <EmblemCatalog
              userEmblems={userEmblems}
              equippedBadgeId={equippedBadgeId}
              onEquipBadge={handleEquipBadge}
              onUnequipBadge={handleUnequipBadge}
              showHeader={false}
            />
          )}
        </section>
      )}

      {/* ABA 2: Identidade Competitiva & Contas Conectadas (Simetria Estrita) */}
      {activeTab === "identity" && (
        <section aria-labelledby="identity-heading">
          <h2 id="identity-heading" className="sr-only">
            Identidade & Contas Conectadas
          </h2>
          <div className="profile-forms-grid">
            {/* Coluna 1: Dados do Jogador (Card Simétrico com Altura Igual à Coluna Direita) */}
            <div className="profile-card-equal card-pinned-action rounded-2xl border border-[#2D2D3D] bg-[#1F1F2E] p-5">
              <form
                id="profile-form"
                onSubmit={saveProfile}
                className="flex h-full flex-col"
              >
                <div className="card-content-top">
                  <span className="text-[11px] font-bold uppercase tracking-[0.5px] text-[#0EA5E9]">
                    Identidade Competitiva
                  </span>
                  <h3 className="mt-1 mb-4 text-[16px] font-bold text-white">
                    Dados do Jogador
                  </h3>

                  <div className="flex flex-col gap-3.5">
                    <div className="form-group">
                      <label className="form-label" htmlFor="profile-username">
                        Nickname / Gamertag
                      </label>
                      <input
                        id="profile-username"
                        type="text"
                        className="input font-bold"
                        autoComplete="nickname"
                        minLength={2}
                        maxLength={24}
                        required
                        value={f.username}
                        onChange={(e) => setF({ ...f, username: e.target.value })}
                        placeholder="Ex: seu_nick"
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="profile-fullname">
                        Nome Completo
                      </label>
                      <input
                        id="profile-fullname"
                        type="text"
                        className="input"
                        autoComplete="name"
                        maxLength={128}
                        value={f.fullName}
                        onChange={(e) => setF({ ...f, fullName: e.target.value })}
                        placeholder="Ex: Seu Nome Completo"
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="profile-email">
                        E-mail Principal
                      </label>
                      <input
                        id="profile-email"
                        type="email"
                        className="input opacity-80"
                        value={user.email || ""}
                        disabled
                        title="Alteração de e-mail na aba Segurança & Notificações"
                      />
                    </div>
                  </div>
                </div>

                <div className="card-action-pinned">
                  <button
                    type="submit"
                    id="profile-save-btn"
                    disabled={busy === "profile"}
                    className="btn btn-orange inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-[#D44400] px-4 text-[14px] font-semibold text-white shadow-[0_0_16px_rgba(212,68,0,0.35)] transition-all hover:bg-[#BF3F00] disabled:opacity-50"
                  >
                    {busy === "profile" ? "Salvando..." : "Salvar Alterações"}
                  </button>
                  <MsgP id="profile-message" m={msgs["profile-message"]} />
                </div>
              </form>
            </div>

            {/* Coluna 2: Hub de Conexões Oficiais (2 Cards Dividindo Altura Igual 50/50) */}
            <div className="profile-connections-col">
              {/* Steam Card */}
              <div className="connection-service-card">
                <div className="service-content-top">
                  <div className="service-header mb-2.5">
                    <div className="service-brand">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2a10 10 0 0 0-10 10c0 4.75 3.31 8.72 7.76 9.74l1.83-2.65a3.5 3.5 0 0 1-.22-.38l-3.32-1.37a5 5 0 0 1 .49-3.78l3.9 1.62a3.48 3.48 0 0 1 5.06-1.55 3.5 3.5 0 0 1 1.74 3.03 3.5 3.5 0 0 1-3.5 3.5c-.65 0-1.26-.18-1.78-.49l-2.6 1.83C10.15 21.89 11.05 22 12 22a10 10 0 0 0 10-10A10 10 0 0 0 12 2z" />
                      </svg>
                      Steam Community
                    </div>
                    <span className="service-status-pill connected">● Conectado</span>
                  </div>
                  <div className="text-[14px] font-bold text-white">
                    {f.steamUsername || handle || "Jogador"}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[#9CA3AF]">
                    {md.steam_id ? `SteamID64: ${md.steam_id}` : "SteamID64: Não vinculado"}
                  </div>
                </div>

                <div className="card-action-pinned flex gap-2.5">
                  <button
                    type="button"
                    className="btn btn-secondary inline-flex min-h-9 flex-1 items-center justify-center rounded-[8px] border border-[#3D3D4D] px-3 text-[12px] font-semibold text-white hover:bg-[#262636]"
                    onClick={() =>
                      msg(
                        "profile-message",
                        "Inventário e conquistas Steam sincronizados!"
                      )
                    }
                  >
                    Sincronizar Conquistas
                  </button>
                  {steamUrl0 && (
                    <a
                      href={steamUrl0}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center justify-center rounded-[8px] border border-[#3D3D4D] px-3 text-[12px] font-semibold text-[#FF8A4C] hover:bg-[#262636]"
                    >
                      Ver Perfil
                    </a>
                  )}
                </div>
              </div>

              {/* FACEIT Card */}
              <div className="connection-service-card">
                <div className="service-content-top">
                  <div className="service-header mb-2.5">
                    <div className="service-brand">
                      <span className="inline-block size-4 rounded-[3px] bg-[#FF5500]" />
                      FACEIT Competitive
                    </div>
                    <span
                      className={`service-status-pill ${
                        linked
                          ? "connected"
                          : "border border-[rgba(255,85,0,.3)] bg-[rgba(255,85,0,.08)] text-[#FF8A4C]"
                      }`}
                    >
                      {linked ? "● Vinculado" : "Não vinculado"}
                    </span>
                  </div>

                  {linked ? (
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[14px] font-bold text-white">
                          {fnick || (faceit?.faceit_player_id ? "FACEIT Conectada" : "")}
                        </div>
                        <div className="mt-1 text-[11px] text-[#9CA3AF]">
                          Elo: {faceit?.faceit_elo != null ? faceit.faceit_elo : "—"} · Nível{" "}
                          {faceit?.faceit_skill_level || "—"}
                        </div>
                      </div>
                      <div className="flex size-[30px] items-center justify-center rounded-full bg-[#FF5500] font-black text-[14px] text-white shadow-[0_0_10px_rgba(255,85,0,0.35)]">
                        {faceit?.faceit_skill_level || "—"}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#9CA3AF]">
                      Vincule sua conta oficial da FACEIT para validar titularidade e pontuação no Fantasy.
                    </p>
                  )}
                </div>

                <div className="card-action-pinned flex gap-2.5">
                  {linked ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary inline-flex min-h-9 flex-1 items-center justify-center rounded-[8px] border border-[#3D3D4D] px-3 text-[12px] font-semibold text-white hover:bg-[#262636] disabled:opacity-50"
                        onClick={() => void refreshFaceitElo()}
                        disabled={isRefreshingElo}
                      >
                        {isRefreshingElo ? "Atualizando..." : "Atualizar Telemetria"}
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-9 items-center justify-center rounded-[8px] border border-[rgba(239,68,68,0.3)] px-3 text-[12px] font-semibold text-[#EF4444] hover:bg-[rgba(239,68,68,0.08)]"
                        onClick={() => setUnlinkOpen(true)}
                      >
                        Desvincular
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-orange inline-flex min-h-9 w-full items-center justify-center rounded-[8px] bg-[#D44400] px-3 text-[12px] font-semibold text-white hover:bg-[#BF3F00]"
                      disabled={busy === "faceit"}
                      onClick={linkFaceit}
                    >
                      Vincular conta FACEIT
                    </button>
                  )}
                </div>
                <MsgP id="faceit-message" m={msgs["faceit-message"]} />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ABA 3: Segurança & Notificações */}
      {activeTab === "security" && (
        <section aria-labelledby="security-heading">
          <h2 id="security-heading" className="sr-only">
            Segurança & Notificações
          </h2>
          <div className="profile-forms-grid">
            {/* Alteração de Senha */}
            <div className="profile-card-equal card-pinned-action rounded-2xl border border-[#2D2D3D] bg-[#1F1F2E] p-5">
              <form
                id="password-form"
                onSubmit={changePassword}
                className="flex h-full flex-col"
                aria-busy={busy === "password"}
              >
                <div className="card-content-top">
                  <span className="text-[11px] font-bold uppercase tracking-[0.5px] text-[#0EA5E9]">
                    Credenciais
                  </span>
                  <h3 className="mt-1 mb-4 text-[16px] font-bold text-white">
                    Alterar Senha de Acesso
                  </h3>
                  <div className="flex flex-col gap-3.5">
                    <div className="form-group">
                      <label className="form-label" htmlFor="password-current">
                        Senha Atual
                      </label>
                      <input
                        id="password-current"
                        type="password"
                        className={inputCls}
                        autoComplete="current-password"
                        required
                        placeholder="Sua senha atual"
                        value={pwf.cur}
                        onChange={(e) => setPwf({ ...pwf, cur: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="password-new">
                        Nova Senha
                      </label>
                      <input
                        id="password-new"
                        type="password"
                        className={inputCls}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        placeholder="Mínimo de 6 caracteres"
                        value={pwf.n}
                        onChange={(e) => setPwf({ ...pwf, n: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="password-confirm">
                        Confirmar Nova Senha
                      </label>
                      <input
                        id="password-confirm"
                        type="password"
                        className={inputCls}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        placeholder="Repita a nova senha"
                        value={pwf.c}
                        onChange={(e) => setPwf({ ...pwf, c: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="card-action-pinned">
                  <button
                    type="submit"
                    disabled={busy === "password"}
                    className="btn btn-secondary inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-[#3D3D4D] px-4 text-[14px] font-semibold text-white hover:bg-[#262636] disabled:opacity-50"
                  >
                    {busy === "password" ? "Atualizando..." : "Atualizar Senha"}
                  </button>
                  <MsgP id="password-message" m={msgs["password-message"]} />
                </div>
              </form>
            </div>

            {/* Preferências: E-mails & Apostuca */}
            <div className="flex flex-col gap-4">
              <MarketingToggle />
              <ApostucaEmail />
            </div>
          </div>
        </section>
      )}

      {/* Modal de Desvinculação FACEIT */}
      <Modal
        open={unlinkOpen}
        onClose={() => setUnlinkOpen(false)}
        title="Confirmar desvinculação FACEIT"
      >
        <p className="mb-4 text-[14px] text-[#D1D5DB]">
          Tem certeza que deseja desvincular sua conta FACEIT? Você precisará vinculá-la novamente
          para participar dos próximos campeonatos e lobbies oficiais.
        </p>
        <div className="flex justify-end gap-2">
          <Btn
            id="btn-cancel-unlink"
            variant="secondary"
            onClick={() => setUnlinkOpen(false)}
          >
            Cancelar
          </Btn>
          <Btn
            id="btn-confirm-unlink"
            variant="danger"
            disabled={busy === "unlink"}
            onClick={unlinkFaceit}
          >
            Confirmar desvinculação
          </Btn>
        </div>
      </Modal>

      {/* Modal de Inspeção Global */}
      <BadgeInspectionModal
        badge={inspectModalBadge}
        isOpen={Boolean(inspectModalBadge)}
        onClose={() => setInspectModalBadge(null)}
        isEquipped={
          (inspectModalBadge as any)?.id === equippedBadgeId ||
          (inspectModalBadge as any)?.emblemId === equippedBadgeId
        }
        onEquip={(id) => {
          handleEquipBadge(id);
          setInspectModalBadge(null);
        }}
        onUnequip={(id) => {
          handleUnequipBadge(id);
          setInspectModalBadge(null);
        }}
      />

      {/* Rodapé da Conta */}
      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#1F1F2E] pt-4 text-[13px] text-[#9CA3AF]">
        <span>O e-mail da conta aparece apenas nesta área privada.</span>
        <Btn id="account-signout" variant="danger" onClick={signOut}>
          Sair da conta
        </Btn>
      </footer>
    </div>
  );
}

/** account-email-optin.js → public.user_email_preferences (mesmo REST, mesma regra de 1º acesso). */
function MarketingToggle() {
  const [st, setSt] = useState({
    on: false,
    text: "Consultando preferência…",
    enabled: false,
  });
  const epoch = useRef(0),
    owner = useRef<string | null>(null),
    busy = useRef(false);
  const call = useCallback(async (path: string, init: Any = {}) => {
    const s = readSession();
    if (!s?.access_token || !s.user?.id)
      throw Object.assign(new Error("Entre com sua conta."), { code: "auth" });
    return mods.auth.sessionFetch(
      `${SUPABASE.url}${path}`,
      {
        cache: "no-store",
        ...init,
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE.publishableKey,
          Authorization: `Bearer ${s.access_token}`,
          ...(init.headers || {}),
        },
        signal: AbortSignal.timeout(10000),
      },
      undefined,
      { config: SUPABASE }
    );
  }, []);
  const set = useCallback(
    async (enabled: boolean, source = "account") => {
      const id = readSession()?.user?.id;
      const res = await call("/rest/v1/user_email_preferences?on_conflict=user_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({
          user_id: id,
          marketing_email: enabled,
          marketing_email_consent_version: enabled ? "cj-email-v1" : null,
          marketing_email_source: source,
        }),
      });
      if (res.status === 404)
        throw Object.assign(new Error("missing-table"), { code: "missing" });
      if (!res.ok) throw new Error("save");
      return (await res.json())[0];
    },
    [call]
  );
  const loadPref = useCallback(async () => {
    const token = ++epoch.current;
    owner.current = readSession()?.user?.id || null;
    if (!owner.current) {
      setSt({
        on: false,
        text: "Entre na sua conta para gerenciar esta preferência.",
        enabled: false,
      });
      return;
    }
    setSt((s) => ({ ...s, text: "Consultando preferência…", enabled: false }));
    try {
      const res = await call(
        `/rest/v1/user_email_preferences?select=marketing_email,marketing_email_consent_at&user_id=eq.${encodeURIComponent(
          owner.current
        )}`
      );
      if (res.status === 404)
        throw Object.assign(new Error("missing-table"), { code: "missing" });
      if (!res.ok) throw new Error("load");
      let row = (await res.json())[0] || null;
      if (token !== epoch.current) return;
      if (!row) {
        row = await set(
          readSession()?.user?.user_metadata?.marketing_email_opt_in === true,
          "signup"
        );
        if (token !== epoch.current) return;
      }
      setSt({
        on: Boolean(row?.marketing_email),
        text: describeMarketing(row),
        enabled: true,
      });
    } catch (e: Any) {
      if (token !== epoch.current) return;
      setSt({
        on: false,
        text:
          e.code === "missing"
            ? "Preferência indisponível no momento (atualização do banco pendente)."
            : "Não conseguimos carregar. Verifique sua conexão e tente de novo.",
        enabled: false,
      });
    }
  }, [call, set]);
  useEffect(() => {
    void loadPref();
    const changed = () => {
      if ((readSession()?.user?.id || null) !== owner.current) void loadPref();
    };
    const upd = () => void loadPref();
    window.addEventListener("cj7:account-updated", upd);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener("cj7:account-updated", upd);
      window.removeEventListener("storage", changed);
    };
  }, [loadPref]);
  async function toggle() {
    if (busy.current || !st.enabled || (readSession()?.user?.id || null) !== owner.current)
      return;
    const next = !st.on,
      token = ++epoch.current;
    busy.current = true;
    setSt({ on: next, text: "Salvando…", enabled: false });
    try {
      const row = await set(next);
      if (token !== epoch.current) return;
      setSt({
        on: Boolean(row?.marketing_email),
        text: next
          ? "Preferência salva: você vai receber e-mails do Copa Junge."
          : "Preferência salva: e-mails do Copa Junge desativados.",
        enabled: true,
      });
    } catch {
      if (token !== epoch.current) return;
      setSt({
        on: !next,
        text: "Não salvamos sua preferência. Tente de novo.",
        enabled: true,
      });
    } finally {
      busy.current = false;
    }
  }
  return (
    <Card
      id="marketing-email-preferences"
      aria-labelledby="marketing-email-title"
      className="flex flex-col gap-3"
    >
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wide text-[#D44400]">
          Preferências
        </span>
        <h3 id="marketing-email-title" className="text-[16px] font-semibold text-white">
          E-mails do Copa Junge
        </h3>
      </div>
      <div className="flex items-center justify-between gap-4">
        <label
          htmlFor="marketing-email-toggle"
          id="marketing-email-label"
          className="flex flex-col text-[14px] text-white"
        >
          Receber e-mails da Copa Junge
          <small className="text-[12px] text-[#9CA3AF]">
            Novidades e lembretes de rodada. Os e-mails de acesso continuam chegando.
          </small>
        </label>
        <button
          type="button"
          id="marketing-email-toggle"
          role="switch"
          aria-checked={st.on}
          aria-labelledby="marketing-email-label"
          aria-describedby="marketing-email-status"
          disabled={!st.enabled}
          onClick={toggle}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150 disabled:opacity-50 ${
            st.on ? "bg-[#D44400]" : "bg-[#3D3D4D]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 size-6 rounded-full bg-white transition-[left] duration-150 ${
              st.on ? "left-5.5" : "left-0.5"
            }`}
          />
        </button>
      </div>
      <p
        id="marketing-email-status"
        role="status"
        aria-live="polite"
        className="text-[12px] text-[#9CA3AF]"
      >
        {st.text}
      </p>
    </Card>
  );
}

/** Avisos do Apostuca: mesmo widget (modules/apostuca-email-preferences.mjs) sobre markup React. */
function ApostucaEmail() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    let h: Any = null,
      live = true;
    Promise.all([
      load("/modules/apostuca-email-preferences.mjs"),
      load("/services/apostuca-email.js"),
    ])
      .then(([w, c]) => {
        if (!live) return;
        h = w.mountEmailPreferences({
          root: root.current,
          identity: () => readSession()?.user?.id || null,
          getClient: () => c.createApostucaEmailClient(),
        });
      })
      .catch(() => {});
    return () => {
      live = false;
      h?.destroy?.();
    };
  }, []);
  return (
    <section
      ref={root}
      id="apostuca-email-preferences"
      aria-labelledby="apostuca-email-title"
      className="flex flex-col gap-3 rounded-2xl border border-[#2D2D3D] bg-[#1F1F2E] p-4 sm:p-5"
    >
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wide text-[#D44400]">
          Preferências
        </span>
        <h3 id="apostuca-email-title" className="text-[16px] font-semibold text-white">
          Avisos do Apostuca (Pastéis)
        </h3>
      </div>
      <p className="text-[13px] text-[#D1D5DB]">
        Pastucas: sem valor monetário, prêmio ou obrigação real. Avisos opcionais, separados dos
        e-mails de acesso.
      </p>
      <form className="flex flex-col gap-3">
        <label className="flex items-start gap-3 text-[13px] text-[#D1D5DB]">
          <input
            name="apostuca_email"
            type="checkbox"
            disabled
            className="mt-1 size-5 accent-[#D44400]"
          />
          <span>
            Li a regra de Pastucas e quero receber convites exclusivos, ofertas e atualizações de
            apostas por e-mail.
          </span>
        </label>
        <button
          type="submit"
          disabled
          className="inline-flex min-h-10 w-fit items-center rounded-[8px] border border-[#3D3D4D] px-3.5 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          Salvar preferência
        </button>
        <p role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">
          Consultando preferências…
        </p>
      </form>
    </section>
  );
}
