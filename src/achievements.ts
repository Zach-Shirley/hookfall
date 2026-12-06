// Logbook achievements: each pays coins once, the first time it is earned.
import { DEX_BY_OCEAN, OCEANS, UPGRADES } from './data';
import type { Save } from './save';

export interface Achievement { id: string; name: string; desc: string; reward: number; progress: (s: Save) => [number, number] }

const zoneDone = (s: Save) => Math.max(...OCEANS.flatMap((o, oi) => o.zones.map((_, zi) => { const sp = DEX_BY_OCEAN[oi].filter(x => x.zone === zi); return sp.filter(x => s.dex[x.id]).length / sp.length; })));
const DEX = DEX_BY_OCEAN[0], BAY = DEX_BY_OCEAN[1];
const legends = DEX.filter(s => s.legendary), bayLegends = BAY.filter(s => s.legendary);
const BOSSES = OCEANS[0].bosses, BAY_BOSSES = OCEANS[1].bosses;
const landed = (s: Save, list: { id: string }[]) => list.filter(b => s.bosses[b.id]).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_cast', name: 'Wet line', desc: 'Make your first cast', reward: 25, progress: s => [s.casts, 1] },
  { id: 'fish_50', name: 'Fifty fish', desc: 'Catch 50 fish', reward: 150, progress: s => [s.stats.fish, 50] },
  { id: 'fish_500', name: 'Fish market', desc: 'Catch 500 fish', reward: 3000, progress: s => [s.stats.fish, 500] },
  { id: 'deep_100', name: 'Into the kelp', desc: 'Reach 100 m', reward: 100, progress: s => [s.deepest, 100] },
  { id: 'deep_300', name: 'Midnight diver', desc: 'Reach 300 m', reward: 800, progress: s => [s.deepest, 300] },
  { id: 'deep_800', name: 'Hadal explorer', desc: 'Reach 800 m', reward: 8000, progress: s => [s.deepest, 800] },
  { id: 'deep_1600', name: 'City streets', desc: 'Touch the floor of the Sunken City (1600 m)', reward: 25000, progress: s => [s.deepest, 1600] },
  { id: 'combo_5', name: 'Combo ×5', desc: 'Hook 5 fish in a quick chain', reward: 400, progress: s => [s.stats.bestCombo, 5] },
  { id: 'combo_10', name: 'Combo ×10', desc: 'Hook 10 fish in a quick chain', reward: 4000, progress: s => [s.stats.bestCombo, 10] },
  { id: 'chest_10', name: 'Treasure hunter', desc: 'Hook 10 treasure chests', reward: 1500, progress: s => [s.chests, 10] },
  { id: 'haul_1000', name: 'Big haul', desc: 'Sell 1,000 coins in one cast', reward: 300, progress: s => [s.stats.bestHaul, 1000] },
  { id: 'haul_25000', name: 'Massive haul', desc: 'Sell 25,000 coins in one cast', reward: 10000, progress: s => [s.stats.bestHaul, 25000] },
  { id: 'legend_1', name: 'Legend hunter', desc: 'Catch a legendary fish', reward: 500, progress: s => [legends.filter(l => s.dex[l.id]).length, 1] },
  { id: 'legend_all', name: 'Myth collector', desc: `Catch all ${legends.length} legendaries`, reward: 50000, progress: s => [legends.filter(l => s.dex[l.id]).length, legends.length] },
  { id: 'boss_1', name: 'Boss fight', desc: 'Land your first boss fish', reward: 300, progress: s => [Object.keys(s.bosses).length, 1] },
  { id: 'boss_all', name: 'Ocean champion', desc: `Land all ${BOSSES.length} bosses`, reward: 80000, progress: s => [landed(s, BOSSES), BOSSES.length] },
  { id: 'daily_3', name: 'Regular', desc: 'Finish daily challenges 3 days in a row', reward: 1500, progress: s => [s.streak.count, 3] },
  { id: 'zone_full', name: 'Zone complete', desc: 'Find every species in one zone', reward: 1000, progress: s => [Math.floor(zoneDone(s) * 100), 100] },
  { id: 'dex_all', name: 'Ocean complete', desc: `Find all ${DEX.length} Deep Sea species`, reward: 100000, progress: s => [DEX.filter(x => s.dex[x.id]).length, DEX.length] },
  { id: 'bay_sail', name: 'Big money', desc: 'Sail your superyacht to Billionaire Bay', reward: 5000, progress: s => [s.visited.includes(1) ? 1 : 0, 1] },
  { id: 'bay_legend', name: 'Rich legend', desc: 'Catch a legendary fish in Billionaire Bay', reward: 40000, progress: s => [bayLegends.filter(l => s.dex[l.id]).length, 1] },
  { id: 'bay_boss_all', name: 'Bay champion', desc: `Land all ${BAY_BOSSES.length} Billionaire Bay bosses`, reward: 1000000, progress: s => [landed(s, BAY_BOSSES), BAY_BOSSES.length] },
  { id: 'bay_dex', name: 'Bay complete', desc: `Find all ${BAY.length} Billionaire Bay species`, reward: 1500000, progress: s => [BAY.filter(x => s.dex[x.id]).length, BAY.length] },
  { id: 'max_all', name: 'Fully rigged', desc: 'Max out every upgrade', reward: 20000, progress: s => [UPGRADES.filter(u => s.lv[u.id] === u.values.length - 1).length, UPGRADES.length] },
];

/** award anything newly earned; returns the new ones */
export function checkAchievements(s: Save) {
  const got: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    if (s.ach.includes(a.id)) continue;
    const [v, need] = a.progress(s);
    if (v >= need) { s.ach.push(a.id); s.coins += a.reward; s.earned += a.reward; got.push(a); }
  }
  return got;
}
