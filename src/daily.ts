// Daily challenge: one goal per calendar day, picked from the date so everyone gets the same kind of
// task, and scaled to how far this player has upgraded. Finishing on consecutive days grows a streak.
import { ZONES, SPECIES, OCEAN, value, zoneAt, type Levels } from './data';
import { rng, type Cast, type Haul } from './engine';

export type DailyKind = 'zoneFish' | 'haul' | 'combo' | 'chests' | 'boss' | 'bottom' | 'legend';
export interface Daily { date: string; kind: DailyKind; target: number; zone: number; progress: number; done: boolean; reward: number; ocean?: number }
export interface Streak { last: string; count: number }

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function yesterday(date: string) { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - 1); return today(d); }
const nice = (n: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.max(10, Math.round(n / p) * p); };

export function makeDaily(date: string, lv: Levels): Daily {
  const seed = [...date].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const r = rng(seed);
  const lineM = value(lv, 'line');
  const deepZone = zoneAt(Math.max(0, lineM - 5));
  const zone = Math.max(0, deepZone - (r() < 0.5 ? 0 : 1));
  const zoneVal = Math.max(...SPECIES.filter(s => s.zone === deepZone && !s.legendary && !s.hazard).map(s => s.value));
  const cap = value(lv, 'cap');
  const kinds: DailyKind[] = ['zoneFish', 'haul', 'combo', 'chests', 'bottom', 'zoneFish', 'haul'];
  if (lineM >= 100) kinds.push('boss');
  if (lineM >= 170) kinds.push('legend');
  const kind = kinds[Math.floor(r() * kinds.length)];
  let target = 1;
  switch (kind) {
    case 'zoneFish': target = Math.max(4, Math.min(30, Math.round(cap * 1.6))); break;
    case 'haul': target = nice(zoneVal * cap * 0.55); break;
    case 'combo': target = Math.max(3, Math.min(9, Math.round(cap / 2))); break;
    case 'chests': target = 2; break;
    case 'bottom': target = 3; break;
    case 'boss': target = 1; break;
    case 'legend': target = 1; break;
  }
  const reward = nice(Math.max(60, zoneVal * cap * 0.9));
  return { date, kind, target, zone, progress: 0, done: false, reward, ocean: OCEAN };
}

export function describe(d: Daily) {
  switch (d.kind) {
    case 'zoneFish': return `Catch ${d.target} fish in the ${ZONES[d.zone].name}`;
    case 'haul': return `Sell ${d.target.toLocaleString('en-US')} coins in one cast`;
    case 'combo': return `Hook a combo of ×${d.target}`;
    case 'chests': return `Hook ${d.target} treasure chests`;
    case 'bottom': return `Reach the end of your line ${d.target} times`;
    case 'boss': return 'Land a boss fish';
    case 'legend': return 'Catch a legendary fish';
  }
}

/** update progress from a finished cast; returns true the moment it completes */
export function trackDaily(d: Daily, cast: Cast, h: Haul) {
  if (d.done) return false;
  switch (d.kind) {
    case 'zoneFish': d.progress += cast.caught.filter(c => c.kind === 'fish' && c.sp.zone === d.zone && !c.sp.boss).length; break;
    case 'haul': d.progress = Math.max(d.progress, h.total); break;
    case 'combo': d.progress = Math.max(d.progress, h.bestCombo); break;
    case 'chests': d.progress += h.chests; break;
    case 'bottom': if (cast.bottomed) d.progress++; break;
    case 'boss': d.progress += h.bosses.length; break;
    case 'legend': d.progress += h.legends.length; break;
  }
  if (d.progress >= d.target) { d.progress = d.target; d.done = true; return true; }
  return false;
}

/** streak after completing today's challenge; the bonus is +10% per day in a row, up to +60% */
export function bumpStreak(s: Streak, date: string): Streak {
  if (s.last === date) return s;
  return { last: date, count: s.last === yesterday(date) ? s.count + 1 : 1 };
}
/** the streak as it stands today: it only survives if the last finish was today or yesterday */
export function liveStreak(s: Streak, date: string) { return s.last === date || s.last === yesterday(date) ? s.count : 0; }
export const streakBonus = (count: number) => Math.min(0.6, Math.max(0, count - 1) * 0.1);
