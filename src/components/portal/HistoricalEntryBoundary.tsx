import type { ReactNode } from "react";
import { CJ7_PINNED_ROUTES } from "../../../modules/cj7-pinned-routes.mjs";

const historicalEditions = [1, 2, 3, 4, 5, 6] as const;

export const historicalEntryBaseCss = `
[data-historical-status]{display:none!important}
[data-historical-status] [data-historical-link]{display:none!important}
`;

export const historicalEntryGuardCss = `
html[data-historical-entry] [data-historical-current]{display:none!important}
html[data-historical-entry] [data-historical-status]{display:grid!important}
`;

export const historicalEntryNoScriptCss = `
[data-historical-current]{display:block!important}
[data-historical-status]{display:none!important}
`;

export const historicalEntryHeadScript = `(()=>{const url=new URL(location.href);const pinned=${JSON.stringify(CJ7_PINNED_ROUTES)}[url.searchParams.get('tab')||''];if(pinned){const target=new URL(pinned,url);url.searchParams.forEach((value,key)=>{if(key!=='tab'&&!target.searchParams.has(key))target.searchParams.set(key,value)});target.searchParams.set('season','COPA_JUNGE_7');location.replace(target.pathname+target.search+(target.hash||url.hash));return}const path=location.pathname.replace(/\\/+$/,'')||'/';const match=['/','/classificacao','/partidas'].includes(path)&&/^COPA_JUNGE_([1-6])$/.exec(url.searchParams.get('season')||'');if(!match)return;document.documentElement.dataset.historicalEntry='cj'+match[1];url.pathname='/historico';url.searchParams.delete('tab');url.searchParams.delete('ed');url.searchParams.set('ed','cj'+match[1]);addEventListener('load',()=>location.replace(url.pathname+url.search+url.hash),{once:true})})()`;

export function setHistoricalEntryGuard(editionId: string | null) {
  if (typeof document === "undefined") return;
  if (editionId && /^cj[1-6]$/.test(editionId)) {
    document.documentElement.dataset.historicalEntry = editionId;
  } else {
    delete document.documentElement.dataset.historicalEntry;
  }
}

export function HistoricalEntryBoundary({ children }: { children: ReactNode }) {
  return (
    <>
      <section
        className="shell min-h-[50vh] place-items-center py-12"
        data-historical-status
        aria-labelledby="historical-entry-title"
      >
        <div className="w-full max-w-2xl rounded-xl border border-border bg-card p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-faceit">Arquivo da Copa Junge</p>
          <h1 id="historical-entry-title" className="mt-2 font-display text-3xl text-ink sm:text-4xl">
            Esta edição está no Histórico
          </h1>
          <p className="mt-3 text-[15px] leading-6 text-ink-muted">
            A página atual mostra a edição CJ7. Abra a edição selecionada no arquivo oficial.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {historicalEditions.map(edition => (
              <a
                key={edition}
                className="cj-btn-primary min-h-12 w-full text-center"
                data-historical-link={`cj${edition}`}
                href={`/historico?ed=cj${edition}&season=COPA_JUNGE_${edition}`}
              >
                Abrir Copa Junge {edition} no Histórico
              </a>
            ))}
          </div>
        </div>
      </section>
      <div data-historical-current>{children}</div>
    </>
  );
}

export const historicalEntryLinkStyles = historicalEditions.map(edition => ({
  id: `historical-entry-link-cj${edition}`,
  css: `html[data-historical-entry="cj${edition}"] [data-historical-link="cj${edition}"]{display:flex!important}`,
}));
