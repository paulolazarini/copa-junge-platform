import Image from "next/image";
import { ACTIVE_MAPS } from "@/lib/cj-data";

export function GlobalStatsView() {
  const days = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const hours = Array.from({ length: 24 }, (_, i) => i);

  // Mocked peak activity: nights (19h-23h) and weekends
  const getIntensity = (dayIdx: number, hour: number) => {
    if (hour >= 20 && hour <= 23) {
      return dayIdx >= 4 ? "bg-faceit" : "bg-faceit/70";
    }
    if (hour >= 18 && hour <= 24) {
      return "bg-faceit/40";
    }
    if (hour >= 14 && hour <= 18 && dayIdx >= 5) {
      return "bg-faceit/50";
    }
    if (hour >= 1 && hour <= 12) {
      return "bg-medium/40";
    }
    return "bg-faceit/20";
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Active Duty Maps */}
      <section className="flex flex-col gap-4">
        <div>
          <h2 className="font-display text-2xl text-ink">Mapas da Temporada</h2>
          <p className="text-xs text-ink-muted">
            Rotação competitiva ativa e taxa de vitórias consolidada da liga.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ACTIVE_MAPS.map((map) => (
            <article
              key={map.id}
              className="group relative flex flex-col justify-end overflow-hidden rounded-xl border border-border bg-card p-4 min-h-[160px] transition-all duration-200 hover:border-faceit/50"
            >
              <div className="absolute inset-0 -z-10 overflow-hidden">
                <Image
                  src={map.bg}
                  alt={map.name}
                  fill
                  className="object-cover opacity-35 transition-transform duration-300 group-hover:scale-105"
                  sizes="(max-width: 768px) 100vw, 25vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-card via-card/70 to-transparent" />
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-hud">
                  {map.short}
                </span>
                <h3 className="font-display text-2xl text-ink">{map.name}</h3>
                <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                  <span>Partidas competitivas</span>
                  <span className="font-semibold text-faceit">Ativo</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 7x24 Heatmap */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border/40 pb-4">
          <div>
            <h2 className="font-display text-2xl text-ink">Quando a Liga Joga</h2>
            <p className="text-xs text-ink-muted">
              Distribuição de partidas por dia da semana e faixa horária (0h às 23h).
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <span>Menos partidas</span>
            <span className="size-3 rounded bg-medium/40 border border-border" />
            <span className="size-3 rounded bg-faceit/20" />
            <span className="size-3 rounded bg-faceit/50" />
            <span className="size-3 rounded bg-faceit" />
            <span>Mais partidas</span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto pb-2">
          <div className="min-w-[640px] flex flex-col gap-1.5">
            {days.map((day, dIdx) => (
              <div key={day} className="flex items-center gap-2">
                <span className="w-10 text-xs font-semibold text-ink-muted">{day}</span>
                <div className="grid flex-1 grid-cols-24 gap-1">
                  {hours.map((h) => (
                    <div
                      key={h}
                      title={`${day} às ${h}h`}
                      className={`h-5 rounded-xs transition-opacity hover:opacity-100 ${getIntensity(dIdx, h)}`}
                    />
                  ))}
                </div>
              </div>
            ))}

            {/* Hours labels */}
            <div className="flex items-center gap-2 pt-1 text-[9px] text-ink-muted">
              <span className="w-10" />
              <div className="grid flex-1 grid-cols-24 gap-1 text-center">
                {hours.map((h) => (
                  <span key={h}>{h % 3 === 0 ? `${h}h` : ""}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
