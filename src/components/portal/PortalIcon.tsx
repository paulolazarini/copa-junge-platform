'use client';

/**
 * Ícones do header na porta React: SVG lucide-react com a mesma classe .cj-icon
 * e tokens do legado (modules/icons.js usava PNG Icons8 via CSS mask — ver
 * "PORT ADDITIONS" em src/styles/portal-header.css). A marca Pastuca mantém o
 * bitmap canônico (/assets/pastuca.png) como no legado.
 */

import { type LucideIcon } from 'lucide-react';

export interface PortalIconProps {
  icon: LucideIcon;
}

export function PortalIcon({ icon: Icon }: PortalIconProps) {
  return <Icon className="cj-icon" aria-hidden="true" focusable="false" />;
}

/** Pastola: pastuca de cartola (assets/pastuca.png + cartola), @1x/@2x/@3x. */
export function PortalPastucaIcon() {
  return (
    <span className="cj-icon portal-pastuca-icon portal-pastola-icon" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/icons/pastola-cartola.png" srcSet="/assets/icons/pastola-cartola.png 1x, /assets/icons/pastola-cartola@2x.png 2x, /assets/icons/pastola-cartola@3x.png 3x" alt="" width={28} height={24} />
    </span>
  );
}

/** Apostuca: "Pastuca x Pastuca" (asset do Pastuca espelhado, fundo transparente, @2x/@3x). */
export function PortalApostucaIcon() {
  return (
    <span className="cj-icon portal-pastuca-icon portal-apostuca-icon" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/icons/pastuca-vs-pastuca.png" srcSet="/assets/icons/pastuca-vs-pastuca.png 1x, /assets/icons/pastuca-vs-pastuca@2x.png 2x, /assets/icons/pastuca-vs-pastuca@3x.png 3x" alt="" width={44} height={24} />
    </span>
  );
}

/** Rifas: Icons8 Fluency Systems Regular "ticket" como máscara (herda currentColor). */
export function PortalTicketIcon() {
  return <PortalIcons8Icon name="ticket" />;
}

/** Ícone Icons8 Fluency Systems Regular (PNG 96px em /assets/icons8) como máscara: herda currentColor e o tamanho de .cj-icon. */
export function PortalIcons8Icon({ name }: { name: string }) {
  const url = `url(/assets/icons8/${name}.png)`;
  return <span className="cj-icon portal-mask-icon" aria-hidden="true" style={{ backgroundColor: "currentColor", WebkitMaskImage: url, maskImage: url, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }} />;
}
