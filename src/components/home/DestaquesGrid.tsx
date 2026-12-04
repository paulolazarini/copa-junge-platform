import Image from "next/image";
import { Award } from "@/lib/cj-data";
import { Badge } from "@/components/ui/badge";

interface DestaquesGridProps {
  awards: Award[];
}

export function DestaquesGrid({ awards }: DestaquesGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {awards.map((award) => (
        <article
          key={award.id}
          className="relative flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-all duration-200 hover:-translate-y-1 hover:border-faceit/40"
        >
          {/* Card Header */}
          <div className="flex items-start justify-between gap-2 border-b border-border/40 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-hud">
                {award.category}
              </span>
              <h3 className="mt-0.5 text-base font-bold text-ink flex items-center gap-1.5">
                <span>{award.icon}</span> {award.title}
              </h3>
            </div>
            {award.knifeImg && (
              <div className="relative size-7 shrink-0">
                <Image
                  src={award.knifeImg}
                  alt="Medalha"
                  fill
                  className="object-contain"
                  sizes="28px"
                />
              </div>
            )}
          </div>

          {/* Leader Info */}
          <div className="my-4 flex items-center gap-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border">
              <Image
                src={award.leader.avatar}
                alt={award.leader.nickname}
                fill
                className="object-cover"
                sizes="48px"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h4 className="truncate text-base font-bold text-ink">
                  {award.leader.nickname}
                </h4>
                {award.leader.pot ? (
                  <Badge variant="outline" className="h-4 px-1 text-[9px] border-faceit/30 text-faceit">
                    Pote {award.leader.pot}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="h-4 px-1 text-[9px] border-hud/30 text-hud">
                    Capitão
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-ink-muted">
                {award.leader.subtext}
              </p>
            </div>
          </div>

          {/* Metric Box */}
          <div className="rounded-lg bg-medium/50 px-3 py-2 flex items-center justify-between">
            <span className="text-xs text-ink-muted">{award.leader.label}</span>
            <span className="font-display text-xl font-bold tabular-nums text-faceit">
              {award.leader.value}
            </span>
          </div>
        </article>
      ))}
    </div>
  );
}
