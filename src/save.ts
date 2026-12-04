// Progress lives in localStorage under one key.
import { UPGRADES, type Levels, type Upgrade } from './data';
import type { Daily, Streak } from './daily';

const KEY = 'hookfall.save.v1';

export interface Save {
  coins: number;
  lv: Levels;
  dex: Record<string, number>; // species id -> times caught
  casts: number;
  earned: number;
  deepest: number; // metres
  chests: number;
  seenHow: boolean;
  ach: string[];
  bosses: Record<string, number>; // boss id -> times landed
  daily: Daily | null;
  streak: Streak;
  stats: { fish: number; legends: number; bestHaul: number; bestCombo: number };
}

export function fresh(): Save {
  const lv = Object.fromEntries(UPGRADES.map(u => [u.id, 0])) as Levels;
  return { coins: 0, lv, dex: {}, casts: 0, earned: 0, deepest: 0, chests: 0, seenHow: false, ach: [], bosses: {}, daily: null, streak: { last: '', count: 0 }, stats: { fish: 0, legends: 0, bestHaul: 0, bestCombo: 0 } };
}

export function load(): Save {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const s = JSON.parse(raw) as Partial<Save>;
    const lv = { ...base.lv };
    for (const u of UPGRADES) {
      const v = s.lv?.[u.id];
      if (typeof v === 'number' && v >= 0) lv[u.id] = Math.min(Math.floor(v), u.values.length - 1);
    }
    return {
      ...base,
      ...s,
      coins: Math.max(0, Math.floor(Number(s.coins) || 0)),
      lv,
      dex: typeof s.dex === 'object' && s.dex ? s.dex : {},
      ach: Array.isArray(s.ach) ? s.ach : [],
      bosses: typeof s.bosses === 'object' && s.bosses ? s.bosses : {},
      daily: s.daily && typeof s.daily === 'object' ? s.daily : null,
      streak: s.streak && typeof s.streak === 'object' ? s.streak : base.streak,
      stats: { ...base.stats, ...(typeof s.stats === 'object' && s.stats ? s.stats : {}) },
    };
  } catch {
    return base;
  }
}

export function persist(s: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: play on */ }
}

export function wipe() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function nextCost(s: Save, id: Upgrade['id']) {
  const u = UPGRADES.find(x => x.id === id)!;
  const l = s.lv[id];
  return l + 1 < u.values.length ? u.costs[l + 1] : null;
}

export function buy(s: Save, id: Upgrade['id']) {
  const c = nextCost(s, id);
  if (c == null || s.coins < c) return false;
  s.coins -= c;
  s.lv[id]++;
  persist(s);
  return true;
}
