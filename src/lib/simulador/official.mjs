import registry from "../../../modules/cj7-match-results.js";
import { officialMapFromRegistry } from "./projection.mjs";

export function currentOfficialMap() {
  return officialMapFromRegistry(registry);
}
