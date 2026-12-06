// Progress lives in localStorage under one key.
import { UPGRADES, OCEANS, OCEAN, setOcean, type Levels, type Upgrade } from './data';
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
  /** which ocean you're fishing in (0 Deep Sea, 1 Billionaire Bay) */
  ocean: number;
  /** upgrade levels for the oceans you're not in right now; `lv` is always the current ocean's */
  lvStash: Record<number, Levels>;
  /** oceans you have sailed to at least once */
  visited: number[];
}

const zeroLevels = () => Object.fromEntries(UPGRADES.map(u => [u.id, 0])) as Levels;
function cleanLevels(raw: unknown): Levels {
  const lv = zeroLevels();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const u of UPGRADES) {
    const v = r[u.id];
    if (typeof v === 'number' && v >= 0) lv[u.id] = Math.min(Math.floor(v), u.values.length - 1);
  }
  return lv;
}
// Reel speed was removed (a full hook now zips up on its own). Old saves get back what they spent on it.
const OLD_REEL_COSTS = [0, 40, 150, 400, 1800, 3950, 8100, 16200, 28800, 54000, 99000];
function reelRefund(raw: unknown) {
  const l = raw && typeof raw === 'object' ? Number((raw as Record<string, unknown>).reel) : 0;
  if (!(l > 0)) return 0;
  return OLD_REEL_COSTS.slice(1, Math.min(10, Math.floor(l)) + 1).reduce((a, c) => a + c, 0);
}

export function fresh(): Save {
  setOcean(0);
  const lv = zeroLevels();
  return { ocean: 0, lvStash: {}, visited: [0], coins: 0, lv, dex: {}, casts: 0, earned: 0, deepest: 0, chests: 0, seenHow: false, ach: [], bosses: {}, daily: null, streak: { last: '', count: 0 }, stats: { fish: 0, legends: 0, bestHaul: 0, bestCombo: 0 } };
}

export function load(): Save {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const s = JSON.parse(raw) as Partial<Save>;
    const ocean = s.ocean === 1 ? 1 : 0;
    setOcean(ocean);
    const stash: Record<number, Levels> = {};
    let refund = reelRefund(s.lv);
    for (const [k, v] of Object.entries(s.lvStash && typeof s.lvStash === 'object' ? s.lvStash : {})) {
      const i = Number(k);
      if (i >= 0 && i < OCEANS.length && i !== ocean) { stash[i] = cleanLevels(v); refund += reelRefund(v) * OCEANS[i].costMul; }
    }
    return {
      ...base,
      ...s,
      ocean,
      lvStash: stash,
      visited: Array.isArray(s.visited) ? s.visited.filter(v => v === 0 || v === 1) : [0],
      coins: Math.max(0, Math.floor(Number(s.coins) || 0)) + refund * (ocean === 1 ? OCEANS[1].costMul : 1),
      lv: cleanLevels(s.lv),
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
  return l + 1 < u.values.length ? u.costs[l + 1] * OCEANS[OCEAN].costMul : null;
}

/** Sail to another ocean. The first trip to a new ocean sells everything for the yacht: coins go to 0
 *  and that ocean's upgrades start from scratch. Each ocean keeps its own upgrade levels after that. */
export function sail(s: Save, to: number) {
  if (to === s.ocean || to < 0 || to >= OCEANS.length) return false;
  const first = !s.visited.includes(to);
  s.lvStash[s.ocean] = s.lv;
  s.lv = s.lvStash[to] ?? zeroLevels();
  delete s.lvStash[to];
  s.ocean = to;
  if (first) { s.visited.push(to); s.coins = 0; }
  s.daily = s.daily?.done ? s.daily : null; // an unfinished daily is re-rolled for the new ocean
  setOcean(to);
  persist(s);
  return first;
}

export function buy(s: Save, id: Upgrade['id']) {
  const c = nextCost(s, id);
  if (c == null || s.coins < c) return false;
  s.coins -= c;
  s.lv[id]++;
  persist(s);
  return true;
}
