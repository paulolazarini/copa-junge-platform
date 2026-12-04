"use client";

export interface PotBadgeProps {
  pote?: number | string | null;
  captain?: boolean;
  className?: string;
}

export function PotBadge({ pote, captain, className = "" }: PotBadgeProps) {
  if (captain) {
    return (
      <span
        className={`inline-flex items-center rounded-md bg-[rgba(255,85,0,.15)] px-1.5 py-0.5 text-[11px] font-bold text-[#FF8A4C] ${className}`}
        title="Capitão"
      >
        CAP
      </span>
    );
  }

  const p = Number(pote);
  if (!p || p < 1 || p > 5) return null;

  const styles: Record<number, string> = {
    1: "bg-[rgba(250,204,21,.15)] text-[#FACC15]", // Gold / Pote 1
    2: "bg-[rgba(14,165,233,.15)] text-[#38BDF8]",  // Cyan / Pote 2
    3: "bg-[rgba(168,85,247,.15)] text-[#C084FC]",  // Purple / Pote 3
    4: "bg-[rgba(34,197,94,.15)] text-[#4ADE80]",   // Green / Pote 4
    5: "bg-[rgba(244,63,94,.15)] text-[#FB7185]",   // Rose / Pote 5
  };

  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
        styles[p] || "bg-[#1F1F2E] text-[#D1D5DB]"
      } ${className}`}
      title={`Pote ${p}`}
    >
      P{p}
    </span>
  );
}
