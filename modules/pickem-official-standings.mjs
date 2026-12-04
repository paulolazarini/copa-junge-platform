import {CJ7_TEAMS} from './pickem-core.mjs';
const ids = new Set(CJ7_TEAMS.map(team => team.id));
export function validateOfficialGroupStandings(value) {
  return Array.isArray(value) && value.length === 6 && new Set(value).size === 6 && value.every(id => ids.has(id));
}
// Never derive the final classification from partial matches or complete missing places.
export function resolveOfficialGroupStandings(settings) {
  const value = settings?.group_standings;
  return validateOfficialGroupStandings(value) && Array.isArray(settings?.playoff_seeds) && settings.playoff_seeds.length === 4 && settings.playoff_seeds.every((id,index) => value[index] === id) ? [...value] : null;
}
