'use client';

/**
 * Controle de temporada/edição da barra principal — porta fiel de
 * populateSeasonSelect + setSeasonStatus (modules/portal-header.js):
 *   - <Select id="portal-season" class="input"> com optgroups
 *     "CJ League · temporadas" / "Copa Junge · edições" e rótulo
 *     "{nome} · {status}";
 *   - o label nativo permanece hidden (os seletores de edição vivem no
 *     portal-nav como no legado) e o select continua sendo a fonte da seleção;
 *   - badge #portal-season-status com classes season-active/season-finished.
 */

import { Select } from "@/components/ui/cj";
import type { CompetitionContext, PortalSeason } from './portal-data';
import { seasonContext, seasonStatusLabel } from './portal-data';

export interface PortalSeasonControlProps {
  booted: boolean;
  seasons: readonly PortalSeason[];
  seasonKey: string;
  context: CompetitionContext;
  onSelectSeason: (season: PortalSeason, options?: { tab?: string }) => void;
}

export function PortalSeasonControl({
  booted,
  seasons,
  seasonKey,
  context,
  onSelectSeason,
}: PortalSeasonControlProps) {
  const season = seasons.find(item => item.key === seasonKey) ?? null;
  const label = booted ? (context === 'tournament' ? 'Edição' : 'Temporada') : 'Temporada ou edição';

  return (
    <div className={`portal-season-control${booted ? ' has-edition-selector' : ''}`}>
      <label hidden>
        <span className="sr-only">{label}</span>
        <Select
          id="portal-season"
          className="input"
          disabled={!booted || seasons.length === 0}
          value={booted && season ? seasonKey : undefined}
          onChange={event => {
            const selected = seasons.find(item => item.key === event.currentTarget.value);
            if (selected) onSelectSeason(selected);
          }}
        >
          {booted && seasons.length ? (
            (['league', 'tournament'] as const).map(type => {
              const groupSeasons = seasons.filter(item => seasonContext(item) === type);
              if (!groupSeasons.length) return null;
              return (
                <optgroup
                  key={type}
                  label={type === 'league' ? 'CJ League · temporadas' : 'Copa Junge · edições'}
                >
                  {groupSeasons.map(item => (
                    <option key={item.key} value={item.key}>{`${item.name} · ${seasonStatusLabel(item.status)}`}</option>
                  ))}
                </optgroup>
              );
            })
          ) : (
            <option value="">Carregando temporadas…</option>
          )}
        </Select>
      </label>
      {/* Badge de status (#portal-season-status) removido do header por decisão de produto. */}
    </div>
  );
}
