import { describe, it, expect } from 'vitest';
import { Cast } from '../src/engine';
import { PPM, SPECIES, UPGRADES, ZONES, DEX, zoneAt, type Levels } from '../src/data';

const lv = (o: Partial<Levels> = {}): Levels => ({ line: 0, cap: 0, reel: 0, boat: 0, shield: 0, magnet: 0, lantern: 0, sonar: 0, ...o });
const maxLv = (): Levels => Object.fromEntries(UPGRADES.map(u => [u.id, u.values.length - 1])) as Levels;

function run(c: Cast, steer: (c: Cast) => number | null = () => null, maxT = 120) {
  let t = 0;
  while (c.phase !== 'done' && t < maxT) { c.update(1 / 60, steer(c), 0); t += 1 / 60; }
  return t;
}

describe('data', () => {
  it('every zone has 3 catchable species, 1 jelly and 1 legendary', () => {
    ZONES.forEach((_, zi) => {
      const s = SPECIES.filter(x => x.zone === zi);
      expect(s.filter(x => !x.hazard && !x.legendary)).toHaveLength(3);
      expect(s.filter(x => x.hazard)).toHaveLength(1);
      expect(s.filter(x => x.legendary)).toHaveLength(1);
    });
    expect(DEX).toHaveLength(24);
  });
  it('species ids are unique and deeper zones are worth more', () => {
    expect(new Set(SPECIES.map(s => s.id)).size).toBe(SPECIES.length);
    for (let z = 1; z < ZONES.length; z++) {
      const prev = Math.max(...SPECIES.filter(s => s.zone === z - 1 && !s.legendary).map(s => s.value));
      const cur = Math.min(...SPECIES.filter(s => s.zone === z && !s.hazard).map(s => s.value));
      expect(cur).toBeGreaterThan(prev);
    }
  });
  it('upgrade tables line up and costs rise', () => {
    for (const u of UPGRADES) {
      expect(u.costs).toHaveLength(u.values.length);
      for (let i = 2; i < u.costs.length; i++) expect(u.costs[i]).toBeGreaterThan(u.costs[i - 1]);
    }
    expect(UPGRADES.find(u => u.id === 'line')!.values.at(-1)).toBe(1200);
  });
  it('zoneAt maps depths', () => {
    expect(zoneAt(0)).toBe(0); expect(zoneAt(59)).toBe(0); expect(zoneAt(60)).toBe(1); expect(zoneAt(1199)).toBe(5);
  });
});

describe('cast', () => {
  it('a cast with no steering ends at the surface', () => {
    for (let seed = 1; seed < 20; seed++) {
      const c = new Cast(lv(), seed);
      run(c);
      expect(c.phase).toBe('done');
      expect(c.hook.y).toBe(0);
      expect(c.caught.length).toBeLessThanOrEqual(c.cap);
    }
  });
  it('with nothing in the water the hook reaches the end of the line', () => {
    const c = new Cast(lv({ line: 3 }), 5);
    c.fish = []; c.chests = [];
    run(c);
    expect(Math.round(c.deepest / PPM)).toBe(170);
  });
  it('touching a fish on the way down turns the hook', () => {
    const c = new Cast(lv({ line: 6 }), 7);
    const f = c.fish.find(x => !x.sp.legendary)!;
    c.fish = [f]; c.chests = [];
    f.speed = 0; f.x = W2(); f.baseY = f.y = 60 * PPM;
    run(c, () => W2());
    expect(c.deepest / PPM).toBeLessThan(65);
  });
  it('a bubble shield absorbs a bump', () => {
    const c = new Cast(lv({ line: 6, shield: 1 }), 7);
    const f = c.fish.find(x => !x.sp.legendary && !x.sp.hazard)!;
    c.fish = [f]; c.chests = [];
    f.speed = 0; f.x = W2(); f.baseY = f.y = 60 * PPM;
    run(c, () => W2());
    expect(c.shields).toBe(0);
    expect(Math.round(c.deepest / PPM)).toBe(410);
  });
  it('fish are caught on the way up, up to capacity, then the hook speeds up', () => {
    const c = new Cast(lv({ line: 4 }), 3);
    const sp = SPECIES.find(s => s.id === 'stripeling')!;
    c.fish = []; c.chests = [];
    for (let i = 0; i < 6; i++) c.fish.push({ sp, x: W2(), y: (40 + i * 20) * PPM, baseY: (40 + i * 20) * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0 });
    c.requestReel(); // turn right away? no: drop first
    const c2 = new Cast(lv({ line: 4 }), 3);
    c2.fish = c.fish.map(f => ({ ...f })); c2.chests = [];
    c2.hook.x = 30; // drop down the side, missing everything
    run(c2, cc => (cc.phase === 'drop' ? 30 : W2()));
    expect(c2.caught.length).toBe(3);
    const h = c2.haul();
    expect(h.total).toBe(12);
    expect(h.fishCount).toBe(3);
  });
  it('a jelly on the way up knocks a catch off', () => {
    const c = new Cast(lv({ line: 4, cap: 3 }), 3);
    const fishSp = SPECIES.find(s => s.id === 'stripeling')!;
    const jelly = SPECIES.find(s => s.id === 'sunjelly')!;
    const mk = (sp: typeof fishSp, m: number) => ({ sp, x: W2(), y: m * PPM, baseY: m * PPM, dir: 1 as const, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0 });
    c.fish = [mk(fishSp, 100), mk(jelly, 50)]; c.chests = [];
    run(c, cc => (cc.phase === 'drop' ? 30 : W2()));
    expect(c.caught.length).toBe(0);
  });
  it('boat bonus is applied to the haul', () => {
    const c = new Cast(lv({ boat: 2 }), 1);
    const sp = SPECIES.find(s => s.id === 'puffbelly')!;
    c.caught = [{ kind: 'fish', sp, fish: {} as never }, { kind: 'fish', sp, fish: {} as never }];
    const h = c.haul();
    expect(h.base).toBe(12); expect(h.bonus).toBe(3); expect(h.total).toBe(15);
  });
  it('max upgrades: a full-depth cast with a steering bot finishes and earns', () => {
    let earned = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const c = new Cast(maxLv(), seed);
      run(c, cc => {
        if (cc.phase !== 'drop') { // greedily chase the nearest fish above
          const t = cc.fish.filter(f => !f.caught && !f.sp.hazard && f.y < cc.hook.y && f.y > cc.hook.y - 200).sort((a, b) => b.y - a.y)[0];
          return t ? t.x : null;
        }
        return null;
      }, 200);
      expect(c.phase).toBe('done');
      earned += c.haul().total;
    }
    expect(earned).toBeGreaterThan(0);
  });
  it('legendaries and chests appear over many casts', () => {
    let legends = 0, chests = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const c = new Cast(maxLv(), seed);
      legends += c.fish.filter(f => f.sp.legendary).length;
      chests += c.chests.length;
      for (const ch of c.chests) { expect(ch.y).toBeLessThanOrEqual(c.maxY); expect(ch.y).toBeGreaterThan(0); }
    }
    expect(legends).toBeGreaterThan(100);
    expect(chests).toBeGreaterThan(60);
  });
});

function W2() { return 210; }
