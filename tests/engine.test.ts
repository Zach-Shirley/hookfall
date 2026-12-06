import { describe, it, expect } from 'vitest';
import { Cast, ZIP_TIME } from '../src/engine';
import { PPM, SPECIES, UPGRADES, ZONES, DEX_BY_OCEAN, OCEANS, setOcean, zoneAt, type Levels } from '../src/data';
const DEX = DEX_BY_OCEAN[0];

const lv = (o: Partial<Levels> = {}): Levels => ({ line: 0, cap: 0, boat: 0, shield: 0, magnet: 0, lantern: 0, sonar: 0, bait: 0, charm: 0, rod: 0, ...o });
const maxLv = (): Levels => Object.fromEntries(UPGRADES.map(u => [u.id, u.values.length - 1])) as Levels;

function run(c: Cast, steer: (c: Cast) => number | null = () => null, maxT = 120) {
  let t = 0;
  while (c.phase !== 'done' && t < maxT) { c.update(1 / 60, steer(c), 0); t += 1 / 60; }
  return t;
}

describe('data', () => {
  it('every zone has at least 3 catchable species, 1 jelly and 1 legendary', () => {
    ZONES.forEach((_, zi) => {
      const s = SPECIES.filter(x => x.zone === zi);
      expect(s.filter(x => !x.hazard && !x.legendary).length).toBeGreaterThanOrEqual(3);
      expect(s.filter(x => x.hazard)).toHaveLength(1);
      expect(s.filter(x => x.legendary)).toHaveLength(1);
    });
    expect(ZONES).toHaveLength(7);
    expect(DEX).toHaveLength(35);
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
    expect(UPGRADES.find(u => u.id === 'line')!.values.at(-1)).toBe(1600);
  });
  it('zoneAt maps depths', () => {
    expect(zoneAt(0)).toBe(0); expect(zoneAt(59)).toBe(0); expect(zoneAt(60)).toBe(1); expect(zoneAt(1199)).toBe(5); expect(zoneAt(1599)).toBe(6);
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
    for (let i = 0; i < 6; i++) c.fish.push({ sp, x: W2(), y: (40 + i * 20) * PPM, baseY: (40 + i * 20) * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 });
    c.requestReel(); // turn right away? no: drop first
    const c2 = new Cast(lv({ line: 4 }), 3);
    c2.fish = c.fish.map(f => ({ ...f })); c2.chests = [];
    c2.hook.x = 30; // drop down the side, missing everything
    run(c2, cc => (cc.phase === 'drop' ? 30 : W2()));
    expect(c2.caught.length).toBe(3);
    const h = c2.haul();
    expect(h.base).toBe(15);
    expect(h.fishCount).toBe(3);
  });
  it('a jelly on the way up knocks a catch off', () => {
    const c = new Cast(lv({ line: 4, cap: 3 }), 3);
    const fishSp = SPECIES.find(s => s.id === 'stripeling')!;
    const jelly = SPECIES.find(s => s.id === 'sunjelly')!;
    const mk = (sp: typeof fishSp, m: number) => ({ sp, x: W2(), y: m * PPM, baseY: m * PPM, dir: 1 as const, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 });
    c.fish = [mk(fishSp, 100), mk(jelly, 50)]; c.chests = [];
    run(c, cc => (cc.phase === 'drop' ? 30 : W2()));
    expect(c.caught.length).toBe(0);
  });
  it('boat bonus is applied to the haul', () => {
    const c = new Cast(lv({ boat: 2 }), 1);
    const sp = SPECIES.find(s => s.id === 'puffbelly')!;
    c.caught = [{ kind: 'fish', sp, fish: {} as never }, { kind: 'fish', sp, fish: {} as never }];
    const h = c.haul();
    expect(h.base).toBe(16); expect(h.bonus).toBe(4); expect(h.total).toBe(20);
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
  }, 30000);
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

describe('pass 2', () => {
  it('glow bait raises fish value, not chest value; boat applies on top', () => {
    const c = new Cast(lv({ bait: 2, boat: 1 }), 1);
    const sp = SPECIES.find(s => s.id === 'puffbelly')!;
    c.caught = [{ kind: 'fish', sp, fish: {} as never }, { kind: 'chest', chest: { x: 0, y: 0, value: 100, gold: false, caught: true, phase: 0 } }];
    const h = c.haul();
    expect(h.base).toBe(108); expect(h.baitBonus).toBe(1); expect(h.bonus).toBe(11); expect(h.total).toBe(120);
  });
  it('quick catches build a combo bonus', () => {
    const c = new Cast(lv({ line: 4, cap: 6 }), 3);
    const sp = SPECIES.find(s => s.id === 'mossback')!;
    c.fish = []; c.chests = [];
    for (let i = 0; i < 5; i++) c.fish.push({ sp, x: W2(), y: (60 + i * 6) * PPM, baseY: (60 + i * 6) * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 });
    run(c, cc => (cc.phase === 'drop' ? 30 : W2()));
    expect(c.caught.length).toBe(5);
    expect(c.bestCombo).toBe(5);
    expect(c.haul().comboBonus).toBeGreaterThan(0);
  });
  it('a lucky charm brings more chests and legends', () => {
    let a = 0, b = 0;
    for (let s = 1; s <= 300; s++) {
      const x = new Cast(lv({ line: 8 }), s), y = new Cast(lv({ line: 8, charm: 3 }), s);
      a += x.chests.length + x.fish.filter(f => f.sp.legendary).length;
      b += y.chests.length + y.fish.filter(f => f.sp.legendary).length;
    }
    expect(b).toBeGreaterThan(a * 1.3);
  });
  it('achievements pay once', async () => {
    const { checkAchievements } = await import('../src/achievements');
    const { fresh } = await import('../src/save');
    const s = fresh(); s.casts = 1; s.deepest = 120;
    const got = checkAchievements(s);
    expect(got.map(g => g.id).sort()).toEqual(['deep_100', 'first_cast']);
    expect(s.coins).toBe(125);
    expect(checkAchievements(s)).toHaveLength(0);
  });
});

describe('pass 3: bosses and daily', () => {
  it('the deepest unbeaten boss always waits in range', () => {
    const c = new Cast(lv({ line: 4 }), 11); // 170 m reaches boss0 (42 m) and boss1 (123 m)
    const b = c.fish.filter(f => f.sp.boss);
    expect(b.map(f => f.sp.id)).toContain('boss1');
    const c2 = new Cast(lv({ line: 4 }), 11, ['boss0', 'boss1']);
    expect(c2.fish.filter(f => f.sp.boss && !['boss0', 'boss1'].includes(f.sp.id))).toHaveLength(0);
  });
  it('touching a boss on the way up starts a fight: tapping lands it, slacking lets it escape', async () => {
    const { BOSS_BY_ID } = await import('../src/data');
    const mk = () => {
      const c = new Cast(lv({ line: 3, cap: 5 }), 2);
      const sp = BOSS_BY_ID.boss0;
      c.fish = [{ sp, x: W2(), y: 40 * PPM, baseY: 40 * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: sp.hp! }];
      c.chests = []; c.phase = 'reel'; c.hook.y = 45 * PPM; c.hook.x = W2();
      return c;
    };
    // tapping 6 times a second wins
    const win = mk();
    let t = 0, next = 0;
    while (win.phase !== 'done' && t < 40) { if (win.fight && t >= next) { win.tug(); next = t + 1 / 6; } win.update(1 / 60, W2(), 0); t += 1 / 60; }
    expect(win.haul().bosses).toEqual(['boss0']);
    // never tapping: it escapes and the cast still ends
    const lose = mk();
    let sawFight = false; t = 0;
    while (lose.phase !== 'done' && t < 40) { if (lose.fight) sawFight = true; lose.update(1 / 60, W2(), 0); t += 1 / 60; }
    expect(sawFight).toBe(true);
    expect(lose.phase).toBe('done');
    expect(lose.haul().bosses).toEqual([]);
  });
  it('a jelly sting never knocks off a boss', async () => {
    const { BOSS_BY_ID } = await import('../src/data');
    const c = new Cast(lv({ line: 3 }), 2);
    const jelly = SPECIES.find(s => s.id === 'sunjelly')!;
    c.caught = [{ kind: 'fish', sp: BOSS_BY_ID.boss0, fish: { caught: true } as never }];
    c.fish = [{ sp: jelly, x: W2(), y: 30 * PPM, baseY: 30 * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 }];
    c.chests = []; c.phase = 'reel'; c.hook.y = 40 * PPM;
    run(c, () => W2());
    expect(c.caught).toHaveLength(1);
  });
  it('daily challenge is the same for a date, tracks progress and builds a streak', async () => {
    const { makeDaily, trackDaily, bumpStreak, streakBonus } = await import('../src/daily');
    const a = makeDaily('2026-12-05', lv({ line: 5, cap: 4 })), b = makeDaily('2026-12-05', lv({ line: 5, cap: 4 }));
    expect(a).toEqual(b);
    const d = { ...a, kind: 'chests' as const, target: 2, progress: 0, done: false };
    const fake = { caught: [], bottomed: false } as never;
    expect(trackDaily(d, fake, { chests: 1, bosses: [], legends: [], total: 0, bestCombo: 0 } as never)).toBe(false);
    expect(trackDaily(d, fake, { chests: 1, bosses: [], legends: [], total: 0, bestCombo: 0 } as never)).toBe(true);
    let s = bumpStreak({ last: '', count: 0 }, '2026-12-04');
    s = bumpStreak(s, '2026-12-05');
    expect(s.count).toBe(2);
    expect(bumpStreak(s, '2026-12-07').count).toBe(1);
    expect(streakBonus(2)).toBeCloseTo(0.1);
    const { liveStreak } = await import('../src/daily');
    expect(liveStreak({ last: '2026-12-01', count: 5 }, '2026-12-05')).toBe(0);
    expect(liveStreak({ last: '2026-12-04', count: 5 }, '2026-12-05')).toBe(5);
  });
});

describe("Zach's play-test changes", () => {
  it('one fish can only pop one bubble (immunity after a pop)', () => {
    const c = new Cast(lv({ line: 6, shield: 3 }), 7);
    const sp = SPECIES.find(s => s.id === 'mossback')!;
    // a long wall of fish right under the hook, all at one depth
    c.fish = [0, 1, 2].map(i => ({ sp, x: W2() + (i - 1) * 4, y: 60 * PPM, baseY: 60 * PPM, dir: 1 as const, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 }));
    c.chests = [];
    while (c.phase === 'drop' && c.hook.y < 80 * PPM) c.update(1 / 60, W2(), 0);
    expect(c.shields).toBe(2);
  });
  it('from 1000 m of line the first 100 m has no fish, and that never grows', () => {
    for (const line of [11, 13]) for (let seed = 1; seed < 20; seed++) {
      const c = new Cast(lv({ line }), seed);
      expect(c.fish.filter(f => !f.sp.legendary && f.baseY < 95 * PPM)).toHaveLength(0);
      expect(c.fish.some(f => f.baseY > 105 * PPM && f.baseY < 160 * PPM)).toBe(true);
    }
  });
  it('a better rod makes the hook slimmer on the way down', () => {
    const sp = SPECIES.find(s => s.id === 'mossback')!;
    const near = (rod: number) => {
      const c = new Cast(lv({ line: 6, rod }), 7);
      c.fish = [{ sp, x: W2() + 26, y: 60 * PPM, baseY: 60 * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 }]; c.chests = [];
      run(c, () => W2());
      return Math.round(c.deepest / PPM);
    };
    expect(near(0)).toBeLessThan(65);
    expect(near(5)).toBe(410);
  });
});

describe('pass 5: zip, lantern, Billionaire Bay', () => {
  it('reel speed is gone, and a full hook zips to the surface in 2 seconds from wherever it filled', () => {
    expect(UPGRADES.some(u => (u.id as string) === 'reel')).toBe(false);
    const c = new Cast(lv({ line: 6 }), 3);
    const sp = SPECIES.find(s => s.id === 'stripeling')!;
    c.chests = [];
    c.fish = [0, 1, 2].map(i => ({ sp, x: W2(), y: (300 - i * 10) * PPM, baseY: (300 - i * 10) * PPM, dir: 1 as const, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 }));
    c.hook.x = 30;
    let t = 0, fullAt = -1;
    while (c.phase !== 'done' && t < 60) { c.update(1 / 60, c.phase === 'drop' ? 30 : W2(), 0); t += 1 / 60; if (fullAt < 0 && c.zip) fullAt = t; }
    expect(c.caught).toHaveLength(3);
    expect(fullAt).toBeGreaterThan(0);
    expect(t - fullAt).toBeGreaterThan(ZIP_TIME - 0.1);
    expect(t - fullAt).toBeLessThan(ZIP_TIME + 0.1);
  });
  it('the lucky charm has 5 levels to buy', () => {
    expect(UPGRADES.find(u => u.id === 'charm')!.values).toHaveLength(6);
  });
  it('beaten bosses get no warning and do not slow the fall', () => {
    const boss = OCEANS[0].bosses[2];
    const mk = (defeated: string[]) => {
      const c = new Cast(lv({ line: 8 }), 5, defeated);
      c.chests = [];
      c.fish = [{ sp: boss, x: 380, y: 240 * PPM, baseY: 240 * PPM, dir: 1, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 4 }];
      c.hook.x = 30;
      while (c.phase === 'drop' && c.hook.y < 230 * PPM) c.update(1 / 60, 30, 0);
      return c;
    };
    expect(mk([]).bossWarned.size).toBe(1);
    expect(mk([boss.id]).bossWarned.size).toBe(0);
  });
  it('Billionaire Bay: a full second ocean with richer fish and heavy fish taking two spaces', () => {
    const bay = OCEANS[1];
    expect(bay.zones).toHaveLength(7);
    expect(bay.bosses).toHaveLength(7);
    expect(DEX_BY_OCEAN[1]).toHaveLength(35);
    const ids = OCEANS.flatMap(o => [...o.species, ...o.bosses].map(s => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    bay.zones.forEach((_, zi) => {
      const deep = OCEANS[0].species.filter(s => s.zone === zi && !s.hazard && !s.legendary);
      const rich = bay.species.filter(s => s.zone === zi && !s.hazard && !s.legendary);
      expect(Math.min(...rich.map(s => s.value))).toBeGreaterThan(Math.max(...deep.map(s => s.value)));
      expect(rich.some(s => s.heavy)).toBe(true);
    });
    setOcean(1);
    try {
      const c = new Cast(lv({ line: 4, cap: 1 }), 9); // hook holds 4
      expect(c.boat).toBe(1); // the yacht's +100%
      const heavy = bay.species.find(s => s.heavy && s.zone === 0)!;
      c.chests = [];
      c.fish = [0, 1, 2].map(i => ({ sp: heavy, x: W2(), y: (100 - i * 15) * PPM, baseY: (100 - i * 15) * PPM, dir: 1 as const, speed: 0, scale: 1, phase: 0, caught: false, calm: 0, flee: 0, hp: 1 }));
      c.hook.x = 30;
      run(c, cc => (cc.phase === 'drop' ? 30 : W2()));
      expect(c.caught).toHaveLength(2); // two heavy fish fill a 4-space hook
      const h = c.haul();
      expect(h.base).toBe(heavy.value * 2);
      expect(h.total).toBe((h.base + h.comboBonus) * 2);
    } finally { setOcean(0); }
  });
  it('sailing: the first trip sells everything, each ocean keeps its own upgrades', async () => {
    const { fresh, sail, nextCost } = await import('../src/save');
    const s = fresh(); s.coins = 5000; s.lv.line = 13; s.lv.cap = 7;
    expect(sail(s, 1)).toBe(true);
    expect(s.coins).toBe(0);
    expect(s.lv.line).toBe(0);
    expect(nextCost(s, 'line')).toBe(UPGRADES[0].costs[1] * 24);
    s.coins = 900; s.lv.cap = 2;
    expect(sail(s, 0)).toBe(false);
    expect(s.coins).toBe(900);
    expect(s.lv.line).toBe(13); expect(s.lv.cap).toBe(7);
    sail(s, 1);
    expect(s.lv.cap).toBe(2);
    setOcean(0);
  });
  it('old saves get their reel speed coins back', async () => {
    const { load } = await import('../src/save');
    const store: Record<string, string> = { 'hookfall.save.v1': JSON.stringify({ coins: 10, lv: { line: 2, reel: 3 } }) };
    (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: () => {}, removeItem: () => {} };
    const s = load();
    expect(s.coins).toBe(10 + 40 + 150 + 400);
    expect(s.lv.line).toBe(2);
    expect((s.lv as Record<string, number>).reel).toBeUndefined();
  });
});

function W2() { return 210; }
