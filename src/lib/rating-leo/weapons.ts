export type WeaponCategory = "rifles" | "pistols" | "smgs" | "heavy" | "utility";

export interface WeaponInfo {
  id: string;
  name: string;
  category: WeaponCategory;
  image: string;
}

export interface WeaponCardStat extends WeaponInfo {
  kills: number;
}

export interface WeaponKillRow {
  player: string;
  team: string;
  round: string; // e.g. "R1"
  weaponId: string;
  weaponName: string;
  weaponImage: string;
  category: WeaponCategory;
  kills: number;
}

export const WEAPON_CATEGORIES: { id: "all" | WeaponCategory; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "rifles", label: "Rifles" },
  { id: "pistols", label: "Pistolas" },
  { id: "smgs", label: "Submetralhadoras" },
  { id: "heavy", label: "Pesadas" },
  { id: "utility", label: "Utilidade/Faca" },
];

export const WEAPONS_CATALOG: Record<string, WeaponInfo> = {
  // Rifles
  weapon_ak47: { id: "weapon_ak47", name: "AK-47", category: "rifles", image: "/assets/weapons/weapon_ak47.png" },
  weapon_m4a1_silencer: { id: "weapon_m4a1_silencer", name: "M4A1-S", category: "rifles", image: "/assets/weapons/weapon_m4a1_silencer.png" },
  weapon_m4a1: { id: "weapon_m4a1", name: "M4A4", category: "rifles", image: "/assets/weapons/weapon_m4a1.png" },
  weapon_awp: { id: "weapon_awp", name: "AWP", category: "rifles", image: "/assets/weapons/weapon_awp.png" },
  weapon_galilar: { id: "weapon_galilar", name: "Galil AR", category: "rifles", image: "/assets/weapons/weapon_galilar.png" },
  weapon_famas: { id: "weapon_famas", name: "FAMAS", category: "rifles", image: "/assets/weapons/weapon_famas.png" },
  weapon_ssg08: { id: "weapon_ssg08", name: "SSG 08", category: "rifles", image: "/assets/weapons/weapon_ssg08.png" },
  weapon_aug: { id: "weapon_aug", name: "AUG", category: "rifles", image: "/assets/weapons/weapon_aug.png" },
  weapon_sg556: { id: "weapon_sg556", name: "SG 553", category: "rifles", image: "/assets/weapons/weapon_sg556.png" },
  weapon_g3sg1: { id: "weapon_g3sg1", name: "G3SG1", category: "rifles", image: "/assets/weapons/weapon_g3sg1.png" },
  weapon_scar20: { id: "weapon_scar20", name: "SCAR-20", category: "rifles", image: "/assets/weapons/weapon_scar20.png" },

  // Pistols
  weapon_usp_silencer: { id: "weapon_usp_silencer", name: "USP-S", category: "pistols", image: "/assets/weapons/weapon_usp_silencer.png" },
  weapon_glock: { id: "weapon_glock", name: "Glock-18", category: "pistols", image: "/assets/weapons/weapon_glock.png" },
  weapon_deagle: { id: "weapon_deagle", name: "Desert Eagle", category: "pistols", image: "/assets/weapons/weapon_deagle.png" },
  weapon_p250: { id: "weapon_p250", name: "P250", category: "pistols", image: "/assets/weapons/weapon_p250.png" },
  weapon_tec9: { id: "weapon_tec9", name: "Tec-9", category: "pistols", image: "/assets/weapons/weapon_tec9.png" },
  weapon_fiveseven: { id: "weapon_fiveseven", name: "Five-SeveN", category: "pistols", image: "/assets/weapons/weapon_fiveseven.png" },
  weapon_elite: { id: "weapon_elite", name: "Dual Berettas", category: "pistols", image: "/assets/weapons/weapon_elite.png" },
  weapon_cz75a: { id: "weapon_cz75a", name: "CZ75-Auto", category: "pistols", image: "/assets/weapons/weapon_cz75a.png" },
  weapon_hkp2000: { id: "weapon_hkp2000", name: "P2000", category: "pistols", image: "/assets/weapons/weapon_hkp2000.png" },
  weapon_revolver: { id: "weapon_revolver", name: "R8 Revolver", category: "pistols", image: "/assets/weapons/weapon_revolver.png" },

  // SMGs
  weapon_mp9: { id: "weapon_mp9", name: "MP9", category: "smgs", image: "/assets/weapons/weapon_mp9.png" },
  weapon_mac10: { id: "weapon_mac10", name: "MAC-10", category: "smgs", image: "/assets/weapons/weapon_mac10.png" },
  weapon_mp7: { id: "weapon_mp7", name: "MP7", category: "smgs", image: "/assets/weapons/weapon_mp7.png" },
  weapon_ump45: { id: "weapon_ump45", name: "UMP-45", category: "smgs", image: "/assets/weapons/weapon_ump45.png" },
  weapon_p90: { id: "weapon_p90", name: "P90", category: "smgs", image: "/assets/weapons/weapon_p90.png" },
  weapon_bizon: { id: "weapon_bizon", name: "PP-Bizon", category: "smgs", image: "/assets/weapons/weapon_bizon.png" },
  weapon_mp5sd: { id: "weapon_mp5sd", name: "MP5-SD", category: "smgs", image: "/assets/weapons/weapon_mp5sd.png" },

  // Heavy
  weapon_xm1014: { id: "weapon_xm1014", name: "XM1014", category: "heavy", image: "/assets/weapons/weapon_xm1014.png" },
  weapon_mag7: { id: "weapon_mag7", name: "MAG-7", category: "heavy", image: "/assets/weapons/weapon_mag7.png" },
  weapon_nova: { id: "weapon_nova", name: "Nova", category: "heavy", image: "/assets/weapons/weapon_nova.png" },
  weapon_negev: { id: "weapon_negev", name: "Negev", category: "heavy", image: "/assets/weapons/weapon_negev.png" },
  weapon_sawedoff: { id: "weapon_sawedoff", name: "Sawed-Off", category: "heavy", image: "/assets/weapons/weapon_sawedoff.png" },
  weapon_m249: { id: "weapon_m249", name: "M249", category: "heavy", image: "/assets/weapons/weapon_m249.png" },

  // Utility / Knife
  weapon_knife_t: { id: "weapon_knife_t", name: "Faca", category: "utility", image: "/assets/weapons/weapon_knife_t.png" },
  weapon_hegrenade: { id: "weapon_hegrenade", name: "HE Grenade", category: "utility", image: "/assets/weapons/weapon_hegrenade.png" },
  weapon_molotov: { id: "weapon_molotov", name: "Molotov", category: "utility", image: "/assets/weapons/weapon_molotov.png" },
  weapon_incgrenade: { id: "weapon_incgrenade", name: "Incendiária", category: "utility", image: "/assets/weapons/weapon_incgrenade.png" },
  weapon_taser: { id: "weapon_taser", name: "Zeus x27", category: "utility", image: "/assets/weapons/weapon_taser.png" },
};

// Aliases mapping demo string to canonical catalog key
const WEAPON_NAME_ALIASES: Record<string, string> = {
  "ak-47": "weapon_ak47",
  ak47: "weapon_ak47",
  weapon_ak47: "weapon_ak47",

  "m4a1-s": "weapon_m4a1_silencer",
  m4a1_s: "weapon_m4a1_silencer",
  m4a1_silencer: "weapon_m4a1_silencer",
  weapon_m4a1_silencer: "weapon_m4a1_silencer",
  // In CS2 demos, "M4A1" with silencer is usually extracted as "M4A1" while nonsilenced is "M4A4"
  m4a1: "weapon_m4a1_silencer",

  m4a4: "weapon_m4a1",
  weapon_m4a1: "weapon_m4a1",

  awp: "weapon_awp",
  weapon_awp: "weapon_awp",

  "galil ar": "weapon_galilar",
  galilar: "weapon_galilar",
  weapon_galilar: "weapon_galilar",

  famas: "weapon_famas",
  weapon_famas: "weapon_famas",

  "ssg 08": "weapon_ssg08",
  ssg08: "weapon_ssg08",
  weapon_ssg08: "weapon_ssg08",

  "usp-s": "weapon_usp_silencer",
  usp_silencer: "weapon_usp_silencer",
  weapon_usp_silencer: "weapon_usp_silencer",
  usp: "weapon_usp_silencer",

  "glock-18": "weapon_glock",
  glock: "weapon_glock",
  weapon_glock: "weapon_glock",

  "desert eagle": "weapon_deagle",
  deagle: "weapon_deagle",
  weapon_deagle: "weapon_deagle",

  p250: "weapon_p250",
  weapon_p250: "weapon_p250",

  "tec-9": "weapon_tec9",
  tec9: "weapon_tec9",
  weapon_tec9: "weapon_tec9",

  "five-seven": "weapon_fiveseven",
  "five-sevenn": "weapon_fiveseven",
  fiveseven: "weapon_fiveseven",
  weapon_fiveseven: "weapon_fiveseven",

  "dual berettas": "weapon_elite",
  elite: "weapon_elite",
  weapon_elite: "weapon_elite",

  "cz75 auto": "weapon_cz75a",
  "cz75-auto": "weapon_cz75a",
  cz75a: "weapon_cz75a",
  weapon_cz75a: "weapon_cz75a",

  p2000: "weapon_hkp2000",
  hkp2000: "weapon_hkp2000",
  weapon_hkp2000: "weapon_hkp2000",

  mp9: "weapon_mp9",
  weapon_mp9: "weapon_mp9",

  "mac-10": "weapon_mac10",
  mac10: "weapon_mac10",
  weapon_mac10: "weapon_mac10",

  mp7: "weapon_mp7",
  weapon_mp7: "weapon_mp7",

  "ump-45": "weapon_ump45",
  ump45: "weapon_ump45",
  weapon_ump45: "weapon_ump45",

  p90: "weapon_p90",
  weapon_p90: "weapon_p90",

  xm1014: "weapon_xm1014",
  weapon_xm1014: "weapon_xm1014",

  "mag-7": "weapon_mag7",
  mag7: "weapon_mag7",
  weapon_mag7: "weapon_mag7",

  nova: "weapon_nova",
  weapon_nova: "weapon_nova",

  negev: "weapon_negev",
  weapon_negev: "weapon_negev",

  knife: "weapon_knife_t",
  faca: "weapon_knife_t",
  knife_t: "weapon_knife_t",
  weapon_knife: "weapon_knife_t",
  weapon_knife_t: "weapon_knife_t",

  "he grenade": "weapon_hegrenade",
  hegrenade: "weapon_hegrenade",
  weapon_hegrenade: "weapon_hegrenade",

  molotov: "weapon_molotov",
  weapon_molotov: "weapon_molotov",

  "incendiary grenade": "weapon_incgrenade",
  incgrenade: "weapon_incgrenade",
  weapon_incgrenade: "weapon_incgrenade",

  "zeus x27": "weapon_taser",
  zeus: "weapon_taser",
  taser: "weapon_taser",
  weapon_taser: "weapon_taser",
};

export function getWeaponInfo(rawName: string): WeaponInfo {
  if (!rawName) {
    return { id: "unknown", name: "Desconhecida", category: "utility", image: "/assets/weapons/weapon_knife_t.png" };
  }
  const clean = rawName.trim().toLowerCase();
  const catKey = WEAPON_NAME_ALIASES[clean] || (WEAPONS_CATALOG[clean] ? clean : "");
  if (catKey && WEAPONS_CATALOG[catKey]) {
    return WEAPONS_CATALOG[catKey];
  }
  // Fallback: try prefixing weapon_
  const withPrefix = `weapon_${clean}`;
  if (WEAPONS_CATALOG[withPrefix]) {
    return WEAPONS_CATALOG[withPrefix];
  }
  // Generic fallback
  return {
    id: `weapon_${clean.replace(/[^a-z0-9]/g, "_")}`,
    name: rawName,
    category: "utility",
    image: "/assets/weapons/weapon_knife_t.png",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractWeaponKills(maps: any[]): WeaponKillRow[] {
  const mapRecords = new Map<string, WeaponKillRow>();

  // Map rounds config
  const MATCH_ROUNDS: Record<string, number> = {
    "53532e21-cdad-42ab-9d65-acabe3c08549": 1,
    "60e17d36-0e3a-40d2-af02-0cfee29302d5": 1,
    "7629a8de-427a-45fa-a883-d12cfcd9fd65": 1,
    "63325c77-038d-4523-9bed-fa8913b6ba0a": 2,
    "8f78f554-9ccb-4355-8047-de13dfea8364": 2,
    "e159c56d-af29-4e8b-bace-7a8ab0249c01": 2,
    "6e2591f3-3389-4ff8-8390-1e426e81ae91": 3,
    "d77157b1-7d59-42b5-9d16-29957c7a5bed": 3,
    "daf13184-ed64-41c5-848d-44d9b008515a": 3,
    "1f2c0a95-c6a2-443a-a31d-f0aabccdc5ae": 4,
    "4fbb9c20-a3a5-4a32-ab53-122bf20f32d3": 4,
    "e94efdd7-9e0d-4bd1-a25f-1e82c5949f66": 4,
    "777f2a37-f3ba-4e27-b6ff-af6420d47bf2": 5,
    "09bbe0be-bf52-4202-9027-a3b2672e388a": 5,
    "85f52785-8ee7-4d5c-a79b-7777f9fda77f": 5,
  };

  const getRound = (seed: any): number => {
    if (!seed) return 1;
    if (seed.round) return Number(seed.round);
    const rawId = String(seed.matchId || seed.sourceFile || "");
    const cleanId = rawId.replace(/^1-/, "").replace(/-\d+-\d+\.dem.*$/, "");
    if (MATCH_ROUNDS[cleanId]) return MATCH_ROUNDS[cleanId];
    for (const [key, val] of Object.entries(MATCH_ROUNDS)) {
      if (rawId.includes(key) || cleanId.includes(key)) {
        return val;
      }
    }
    return 1;
  };

  for (const m of Array.isArray(maps) ? maps : []) {
    const roundNum = getRound(m);
    const roundStr = `R${roundNum}`;

    const playersMap = new Map<string, { name: string; team: string }>();
    for (const p of Array.isArray(m.players) ? m.players : []) {
      const sid = String(p.steamId || "");
      if (sid) {
        playersMap.set(sid, {
          name: p.name || sid,
          team: p.teamName || "",
        });
      }
    }

    for (const wk of Array.isArray(m.weaponKills) ? m.weaponKills : []) {
      const sid = String(wk.steamId || "");
      const rawWeapon = String(wk.weapon || "");
      const kills = Number(wk.kills || 0);
      if (!sid || !rawWeapon || kills <= 0) continue;

      const pInfo = playersMap.get(sid) || { name: sid, team: "" };
      const wInfo = getWeaponInfo(rawWeapon);

      const key = `${pInfo.name}\t${pInfo.team}\t${roundStr}\t${wInfo.id}`;
      const existing = mapRecords.get(key);
      if (existing) {
        existing.kills += kills;
      } else {
        mapRecords.set(key, {
          player: pInfo.name,
          team: pInfo.team,
          round: roundStr,
          weaponId: wInfo.id,
          weaponName: wInfo.name,
          weaponImage: wInfo.image,
          category: wInfo.category,
          kills,
        });
      }
    }
  }

  return [...mapRecords.values()].sort((a, b) => b.kills - a.kills || a.player.localeCompare(b.player, "pt-BR"));
}

