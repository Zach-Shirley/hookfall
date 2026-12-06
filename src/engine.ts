// One cast: the hook drops (dodge everything), turns, then reels up (grab everything).
// Pure logic with a seeded RNG so tests can drive it without a DOM.
import { PPM, W, SPECIES, ZONES, BOSSES, OCEANS, OCEAN, bossDepth, zoneAt, value, slots, type Levels, type Species } from './data';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Fish {
  sp: Species;
  x: number;
  y: number;
  baseY: number;
  dir: 1 | -1;
  speed: number;
  scale: number;
  phase: number;
  caught: boolean;
  calm: number; // seconds the hook ignores this fish (after a shield pop or a sting)
  flee: number; // seconds of panic speed
  hp: number; // bosses: hooks still needed to land it
}
export interface Chest { x: number; y: number; value: number; gold: boolean; caught: boolean; phase: number }
export type Catch = { kind: 'fish'; sp: Species; fish: Fish } | { kind: 'chest'; chest: Chest };
export type Phase = 'drop' | 'turn' | 'reel' | 'done';
export type EvType = 'boss' | 'bosshit' | 'fight' | 'escape' | 'combo' | 'bump' | 'shield' | 'bottom' | 'catch' | 'legend' | 'chest' | 'sting' | 'lost' | 'full' | 'zone' | 'turn';
export interface Ev { type: EvType; x: number; y: number; text?: string; sp?: Species }

export interface HaulLine { name: string; count: number; each: number; total: number; legendary?: boolean; boss?: boolean; chest?: boolean; id?: string }
export interface Haul { lines: HaulLine[]; base: number; baitBonus: number; comboBonus: number; bestCombo: number; bonus: number; total: number; deepest: number; fishCount: number; legends: string[]; bosses: string[]; escaped: string[]; chests: number }

const HEIGHT: Record<Species['shape'], number> = { fish: 0.34, round: 0.78, eel: 0.16, ray: 0.62, angler: 0.62, squid: 0.4, shark: 0.28, jelly: 0.95 };
export const DROP_SPEED = 300;
export const REEL_SPEED = 330;
export const ZIP_TIME = 2;
export const STEER = 540;
export const HOOK_R = 9;

export class Cast {
  rand: () => number;
  phase: Phase = 'drop';
  t = 0;
  hook = { x: W / 2, y: 0 };
  maxY: number;
  cap: number;
  shields: number;
  magnet: number;
  boat: number;
  fish: Fish[] = [];
  chests: Chest[] = [];
  caught: Catch[] = [];
  events: Ev[] = [];
  deepest = 0;
  turnT = 0;
  stun = 0;
  lastZone = 0;
  bottomed = false;
  bait: number;
  luck: number;
  combo = 0;
  bestCombo = 0;
  lastCatchT = -9;
  comboBonus = 0;
  bossWarned = new Set<Fish>();
  /** seconds of immunity left after a bubble pops */
  invuln = 0;
  /** drop speed multiplier: ramps up through open water, eases back near fish */
  fall = 1;
  rod: number;
  /** boss fight in progress: tap to fill `got` up to `need` before `time` runs out */
  /** names of bosses that won their fight this cast */
  escaped: string[] = [];
  fight: { f: Fish; need: number; got: number; time: number; max: number } | null = null;
  /** a full hook zips to the surface in ZIP_TIME seconds, from wherever it filled up */
  zip: { from: number; t: number } | null = null;

  constructor(public lv: Levels, seed: number, public defeated: string[] = [], private bossesOn = true) {
    this.rand = rng(seed);
    this.maxY = value(lv, 'line') * PPM;
    this.cap = value(lv, 'cap');
    this.rod = value(lv, 'rod') ?? 1;
    this.shields = value(lv, 'shield');
    this.magnet = value(lv, 'magnet');
    this.boat = value(lv, 'boat') + OCEANS[OCEAN].yacht; // the Bay's yacht always adds its own bonus
    this.bait = value(lv, 'bait') ?? 0;
    this.luck = value(lv, 'charm') ?? 0;
    this.spawn();
  }

  private pick(zone: number) {
    const pool = SPECIES.filter(s => s.zone === zone && s.weight > 0);
    let r = this.rand() * pool.reduce((a, s) => a + s.weight, 0);
    for (const s of pool) { r -= s.weight; if (r <= 0) return s; }
    return pool[0];
  }

  private add(sp: Species, x: number, y: number, dir: 1 | -1) {
    const scale = sp.legendary || sp.boss ? 1 : 0.88 + this.rand() * 0.24;
    this.fish.push({ sp, x, y, baseY: y, dir, speed: sp.speed * (0.8 + this.rand() * 0.4), scale, phase: this.rand() * 6.28, caught: false, calm: 0, flee: 0, hp: sp.hp ?? 1 });
  }

  private spawn() {
    const r = this.rand;
    const bottom = this.maxY + 160;
    const lineM = this.maxY / PPM;
    // long lines get calmer shallows: from 1000 m the first 100 m is empty (fixed, it never grows),
    // and water above half the line gets gently sparser the longer the line is
    let y = (lineM >= 1000 ? 100 : 16) * PPM;
    const thin = Math.max(0, Math.min(1, (lineM - 300) / 700));
    while (y < bottom) {
      const z = zoneAt(y / PPM);
      const sp = this.pick(z);
      const dir = r() < 0.5 ? 1 : -1;
      const x = -40 + r() * (W + 80);
      const n = sp.school ? 1 + Math.floor(r() * sp.school) : 1;
      for (let i = 0; i < n; i++) this.add(sp, x - dir * i * 30 + (r() - 0.5) * 10, y + (r() - 0.5) * 26, dir);
      const m = y / PPM, sparse = 1 + 0.8 * thin * Math.max(0, 1 - m / (lineM * 0.5));
      y += ((96 - z * 5) * (0.75 + r() * 0.5) + (n - 1) * 10) * sparse;
    }
    // legendaries: a chance for each zone the line reaches into
    const maxM = this.maxY / PPM;
    ZONES.forEach((zone, zi) => {
      const lo = Math.max(zone.from, 20), hi = Math.min(zone.to, maxM - 4);
      if (hi <= lo) return;
      const reach = (hi - lo) / (zone.to - Math.max(zone.from, 20));
      if (r() < 0.16 * reach + 0.04 + this.luck * 0.06) {
        const sp = SPECIES.find(s => s.zone === zi && s.legendary)!;
        this.add(sp, r() * W, (lo + r() * (hi - lo)) * PPM, r() < 0.5 ? 1 : -1);
      }
    });
    // bosses: the deepest boss you haven't beaten always waits; beaten ones come back sometimes
    const cands = ZONES.map((_, zi) => zi).filter(zi => bossDepth(zi) + 3 <= maxM);
    const fresh = cands.filter(zi => !this.defeated.includes(BOSSES[zi].id));
    const pickBoss: number[] = [];
    if (fresh.length && this.bossesOn) pickBoss.push(Math.max(...fresh));
    for (const zi of cands) if (!pickBoss.includes(zi) && this.defeated.includes(BOSSES[zi].id) && r() < 0.25 + this.luck * 0.05 && pickBoss.length < 2) pickBoss.push(zi);
    for (const zi of pickBoss) this.add(BOSSES[zi], 60 + r() * (W - 120), bossDepth(zi) * PPM, r() < 0.5 ? 1 : -1);
    // treasure
    const chests = r() < 0.42 + this.luck * 0.12 ? (r() < 0.22 + this.luck * 0.1 ? 2 : 1) : 0;
    for (let i = 0; i < chests; i++) {
      const cy = Math.max(15 * PPM, this.maxY * 0.4) + r() * (this.maxY * 0.6 - 12);
      const gold = r() < 0.12 + this.luck * 0.05;
      const m = cy / PPM;
      this.chests.push({ x: 40 + r() * (W - 80), y: Math.min(cy, this.maxY - 12), value: Math.round((30 + m * 3.2) * (0.8 + r() * 0.6) * (gold ? 4 : 1) * OCEANS[OCEAN].chestMul), gold, caught: false, phase: r() * 6 });
    }
  }

  /** hook spaces used: heavy fish take two */
  get used() { return this.caught.reduce((a, c) => a + (c.kind === 'fish' ? slots(c.sp) : 1), 0); }
  get full() { return this.used >= this.cap; }
  /** bosses you have already landed come back sometimes; they get no warning and don't slow the fall */
  beaten(f: Fish) { return !!f.sp.boss && this.defeated.includes(f.sp.id); }
  get depthM() { return Math.max(0, this.hook.y / PPM); }
  get shieldsMax() { return value(this.lv, 'shield'); }

  requestReel() { if (this.phase === 'drop') this.turn('turn'); }
  /** one tap during a boss fight */
  tug() {
    if (!this.fight) return;
    this.fight.got += 1;
    this.events.push({ type: 'bosshit', x: this.fight.f.x, y: this.fight.f.y, sp: this.fight.f.sp });
  }

  private turn(why: 'bump' | 'bottom' | 'turn') {
    this.phase = 'turn';
    this.turnT = 0.45;
    if (why === 'bottom') { this.bottomed = true; this.events.push({ type: 'bottom', x: this.hook.x, y: this.hook.y }); }
    else this.events.push({ type: why, x: this.hook.x, y: this.hook.y });
  }

  /** shrink < 1 makes the hit area smaller (the rod upgrade, on the way down) */
  private hits(f: Fish, extra: number, shrink = 1) {
    const half = (f.sp.len * f.scale) / 2 * shrink;
    const hh = half * HEIGHT[f.sp.shape];
    const r = HOOK_R * shrink;
    const dx = (this.hook.x - f.x) / (half + r + extra);
    const dy = (this.hook.y - f.y) / (hh + r + extra);
    return dx * dx + dy * dy < 1;
  }

  /** steerX: world x the player points at (or null); keyDir: -1/0/1 */
  update(dt: number, steerX: number | null, keyDir: number) {
    if (this.phase === 'done') return;
    this.t += dt;
    // fish swim
    for (const f of this.fish) {
      if (f.caught || f === this.fight?.f) continue;
      f.calm = Math.max(0, f.calm - dt);
      f.flee = Math.max(0, f.flee - dt);
      const sp = f.speed * (f.flee > 0 ? 3 : 1);
      f.x += f.dir * sp * dt;
      f.phase += dt * (f.sp.shape === 'jelly' ? 1.6 : 3);
      f.y = f.baseY + Math.sin(f.phase * 0.5) * (f.sp.shape === 'jelly' ? 10 : 4);
      // a boss above the reeling hook hunts the bait: it swims over to the line
      if (f.sp.boss && this.phase === 'reel' && !this.zip && !this.full && f.calm <= 0 && f.y < this.hook.y && this.hook.y - f.y < 360) {
        const dx = this.hook.x - f.x;
        f.x += Math.sign(dx) * Math.min(Math.abs(dx), Math.max(240, REEL_SPEED) * dt);
        f.dir = dx < 0 ? -1 : 1;
      }
      if (f.sp.legendary || f.sp.boss) {
        if ((f.x < 10 && f.dir < 0) || (f.x > W - 10 && f.dir > 0)) f.dir = (-f.dir) as 1 | -1;
      } else if (f.x < -90) f.x = W + 90; else if (f.x > W + 90) f.x = -90;
    }
    for (const c of this.chests) c.phase += dt;

    // steer
    const stunMul = this.stun > 0 ? 0.35 : 1;
    this.stun = Math.max(0, this.stun - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.fight) { /* the boss drags the hook */ }
    else if (steerX != null) this.hook.x = steerX; // pointer steering is instant: the hook goes where you point
    else this.hook.x += keyDir * STEER * dt;
    this.hook.x = Math.max(HOOK_R, Math.min(W - HOOK_R, this.hook.x));

    const z = zoneAt(this.depthM);
    if (z !== this.lastZone) {
      if (z > this.lastZone && this.phase === 'drop') this.events.push({ type: 'zone', x: this.hook.x, y: this.hook.y, text: ZONES[z].name });
      this.lastZone = z;
    }

    // warn when a boss is coming up below the hook
    if (this.phase === 'drop') for (const f of this.fish) {
      if (f.sp.boss && !f.caught && !this.beaten(f) && !this.bossWarned.has(f) && f.y > this.hook.y && f.y - this.hook.y < 520) {
        this.bossWarned.add(f);
        this.events.push({ type: 'boss', x: f.x, y: f.y, sp: f.sp, text: f.sp.name });
      }
    }

    if (this.phase === 'drop') {
      // free fall: nothing close below the hook, so it speeds up; fish ahead, so it slows back down
      const clear = !this.fish.some(f => !f.caught && f.calm <= 0 && !this.beaten(f) && f.y > this.hook.y - 20 && f.y - this.hook.y < 200 && Math.abs(f.x - this.hook.x) < f.sp.len * f.scale * 0.5 + 40);
      this.fall += ((clear ? 2.8 : 1) - this.fall) * Math.min(1, dt * (clear ? 2.2 : 6));
      this.hook.y = Math.min(this.maxY, this.hook.y + DROP_SPEED * this.fall * dt);
      this.deepest = Math.max(this.deepest, this.hook.y);
      for (const f of this.fish) {
        if (f.caught || f.calm > 0 || this.invuln > 0 || !this.hits(f, 0, this.rod)) continue;
        if (this.shields > 0) {
          this.shields--;
          this.invuln = 1.1;
          f.calm = 1.5; f.flee = 1.2; f.dir = this.hook.x < f.x ? 1 : -1;
          this.events.push({ type: 'shield', x: this.hook.x, y: this.hook.y });
        } else {
          f.flee = 0.8;
          this.turn('bump');
          return;
        }
      }
      if (this.hook.y >= this.maxY) this.turn('bottom');
    } else if (this.phase === 'turn') {
      this.turnT -= dt;
      if (this.turnT <= 0) this.phase = 'reel';
    } else if (this.phase === 'reel' && this.fight) {
      // boss fight: the boss thrashes sideways and drags the hook; taps reel it in, slack lets it recover
      const fg = this.fight, f = fg.f;
      fg.time -= dt;
      fg.got = Math.max(0, fg.got - dt * 1.6);
      f.x = Math.max(40, Math.min(W - 40, f.x + Math.sin(this.t * 2.6) * 130 * dt));
      f.dir = Math.cos(this.t * 2.6) > 0 ? 1 : -1;
      this.hook.x = f.x; this.hook.y = f.y + 4;
      if (fg.got >= fg.need) {
        this.fight = null;
        f.caught = true;
        this.caught.push({ kind: 'fish', sp: f.sp, fish: f });
        this.events.push({ type: 'legend', x: f.x, y: f.y, sp: f.sp, text: `+${f.sp.value}` });
        if (this.full) this.events.push({ type: 'full', x: this.hook.x, y: this.hook.y });
      } else if (fg.time <= 0) {
        this.fight = null;
        f.calm = 999; f.flee = 3; f.dir = this.hook.x < W / 2 ? 1 : -1;
        this.escaped.push(f.sp.name);
        this.events.push({ type: 'escape', x: f.x, y: f.y, sp: f.sp, text: f.sp.name });
      }
    } else if (this.phase === 'reel' && this.zip) {
      // hook full: a quick eased ride to the surface, no more catching
      const z = this.zip;
      z.t = Math.min(ZIP_TIME, z.t + dt);
      const k = z.t / ZIP_TIME, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.hook.y = z.from * (1 - e);
      if (z.t >= ZIP_TIME) { this.hook.y = 0; this.phase = 'done'; }
    } else if (this.phase === 'reel') {
      if (this.full) { this.zip = { from: this.hook.y, t: 0 }; return; }
      this.hook.y -= REEL_SPEED * stunMul * dt;
      {
        for (const f of this.fish) {
          if (f.caught || f.calm > 0 || !this.hits(f, f.sp.hazard ? 0 : this.magnet + (f.sp.boss ? 16 : 0))) continue;
          if (f.sp.hazard) {
            if (this.invuln > 0) continue;
            f.calm = 1.5;
            if (this.shields > 0) { this.shields--; this.invuln = 1.1; f.flee = 1; this.events.push({ type: 'shield', x: this.hook.x, y: this.hook.y }); continue; }
            this.stun = 0.6;
            this.events.push({ type: 'sting', x: this.hook.x, y: this.hook.y });
            let li = this.caught.length - 1;
            while (li >= 0) { const c = this.caught[li]; if (!(c.kind === 'fish' && c.sp.boss)) break; li--; } // a sting never costs you a boss
            const lost = li >= 0 ? this.caught.splice(li, 1)[0] : undefined;
            if (lost) {
              if (lost.kind === 'fish') { lost.fish.caught = false; lost.fish.calm = 3; lost.fish.flee = 2; lost.fish.baseY = this.hook.y + 30; lost.fish.x = this.hook.x; }
              else { lost.chest.caught = false; lost.chest.y = this.hook.y + 40; }
              this.events.push({ type: 'lost', x: this.hook.x, y: this.hook.y, text: lost.kind === 'fish' ? lost.sp.name : 'Chest' });
            }
            continue;
          }
          if (f.sp.boss) {
            const hp = f.sp.hp ?? 3, need = hp * 5, time = 5 + hp;
            this.fight = { f, need, got: 0, time, max: time };
            this.events.push({ type: 'fight', x: f.x, y: f.y, sp: f.sp, text: f.sp.name });
            return;
          }
          f.caught = true;
          this.caught.push({ kind: 'fish', sp: f.sp, fish: f });
          this.combo = this.t - this.lastCatchT < 1.1 ? this.combo + 1 : 1;
          this.lastCatchT = this.t;
          this.bestCombo = Math.max(this.bestCombo, this.combo);
          if (this.combo >= 2) {
            const b = Math.max(1, Math.round(f.sp.value * 0.05 * Math.min(this.combo - 1, 8)));
            this.comboBonus += b;
            this.events.push({ type: 'combo', x: f.x, y: f.y - 22, text: `Combo ×${this.combo}` });
          }
          this.events.push({ type: f.sp.legendary ? 'legend' : 'catch', x: f.x, y: f.y, sp: f.sp, text: `+${f.sp.value}` });
          if (this.full) { this.events.push({ type: 'full', x: this.hook.x, y: this.hook.y }); break; }
        }
        for (const c of this.chests) {
          if (this.full || c.caught) continue;
          const dx = this.hook.x - c.x, dy = this.hook.y - c.y, rr = 22 + HOOK_R + this.magnet;
          if (dx * dx + dy * dy < rr * rr) {
            c.caught = true;
            this.caught.push({ kind: 'chest', chest: c });
            this.events.push({ type: 'chest', x: c.x, y: c.y, text: `+${c.value}` });
            if (this.full) this.events.push({ type: 'full', x: this.hook.x, y: this.hook.y });
          }
        }
      }
      if (this.hook.y <= 0) { this.hook.y = 0; this.phase = 'done'; }
    }
  }

  haul(): Haul {
    const map = new Map<string, HaulLine>();
    const legends: string[] = [];
    const bosses: string[] = [];
    let chests = 0, fishCount = 0;
    for (const c of this.caught) {
      if (c.kind === 'fish') {
        fishCount++;
        if (c.sp.legendary) legends.push(c.sp.id);
        if (c.sp.boss) bosses.push(c.sp.id);
        const l = map.get(c.sp.id) || { name: c.sp.name, count: 0, each: c.sp.value, total: 0, legendary: c.sp.legendary, boss: c.sp.boss, id: c.sp.id };
        l.count++; l.total += c.sp.value; map.set(c.sp.id, l);
      } else {
        chests++;
        const key = `chest${chests}`;
        map.set(key, { name: c.chest.gold ? 'Golden chest' : 'Treasure chest', count: 1, each: c.chest.value, total: c.chest.value, chest: true });
      }
    }
    const lines = [...map.values()].sort((a, b) => b.total - a.total);
    const base = lines.reduce((a, l) => a + l.total, 0);
    const fishValue = lines.filter(l => !l.chest).reduce((a, l) => a + l.total, 0);
    const baitBonus = Math.round(fishValue * this.bait);
    const comboBonus = this.comboBonus;
    const bonus = Math.round((base + baitBonus + comboBonus) * this.boat);
    return { lines, base, baitBonus, comboBonus, bestCombo: this.bestCombo, bonus, total: base + baitBonus + comboBonus + bonus, deepest: Math.round(this.deepest / PPM), fishCount, legends, bosses, escaped: this.escaped, chests };
  }
}
