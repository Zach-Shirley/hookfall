// Balance sim: a bot that dodges on the way down, chases fish on the way up and buys the cheapest
// upgrade it can afford. Prints how many casts it takes to max everything.
// Run: npx vite-node scripts/balance.ts
import { Cast } from '../src/engine';
import { UPGRADES, W, PPM, OCEANS, setOcean, type Levels } from '../src/data';

function steer(c: Cast) {
  const hx = c.hook.x;
  if (c.phase === 'drop') {
    // pick the column (of 15) with the most clear space below the hook
    const ahead = c.fish.filter(f => !f.caught && f.y > c.hook.y && f.y < c.hook.y + 160);
    let best = hx, bestScore = -1e9;
    for (let i = 0; i <= 14; i++) {
      const x = 15 + (i * (W - 30)) / 14;
      let score = -Math.abs(x - hx) * 0.3;
      for (const f of ahead) {
        const fx = f.x + f.dir * f.speed * ((f.y - c.hook.y) / 300);
        const d = Math.abs(fx - x);
        if (d < f.sp.len * f.scale * 0.7 + 14) score -= 400 / (1 + (f.y - c.hook.y) / 40);
      }
      if (score > bestScore) { bestScore = score; best = x; }
    }
    return best;
  }
  const t = c.fish.filter(f => !f.caught && !f.sp.hazard && f.y < c.hook.y && f.y > c.hook.y - 220).sort((a, b) => b.sp.value - a.sp.value)[0];
  const chest = c.chests.find(ch => !ch.caught && ch.y < c.hook.y && ch.y > c.hook.y - 220);
  return chest ? chest.x : t ? t.x : null;
}

for (let ocean = 0; ocean < OCEANS.length; ocean++) {
setOcean(ocean);
const mul = OCEANS[ocean].costMul;
const lv = Object.fromEntries(UPGRADES.map(u => [u.id, 0])) as Levels;
let coins = 0, casts = 0, seconds = 0;
const defeated: string[] = [];
const milestones: string[] = [];
while (casts < 400) {
  const c = new Cast(lv, casts * 7919 + 13, defeated);
  let t = 0;
  let tap = 0;
  while (c.phase !== 'done' && t < 300) { if (c.fight && t >= tap) { c.tug(); tap = t + 1 / 5; } c.update(1 / 30, steer(c), 0); t += 1 / 30; }
  seconds += t + 6; // plus time in menus
  casts++;
  const h = c.haul();
  for (const b of h.bosses) if (!defeated.includes(b)) defeated.push(b);
  coins += h.total;
  // buy cheapest affordable, repeatedly
  for (;;) {
    let pick: (typeof UPGRADES)[number] | null = null, cost = Infinity;
    for (const u of UPGRADES) { const l = lv[u.id]; if (l + 1 < u.values.length && u.costs[l + 1] * mul < cost) { cost = u.costs[l + 1] * mul; pick = u; } }
    if (!pick || cost > coins) break;
    coins -= cost; lv[pick.id]++;
    if (pick.id === 'line') milestones.push(`cast ${casts}: line ${pick.values[lv.line]} m (reached ${Math.round(c.deepest / PPM)} m)`);
  }
  if (UPGRADES.every(u => lv[u.id] === u.values.length - 1)) break;
}
console.log(milestones.join('\n'));
console.log(`bosses beaten: ${defeated.length}`);
console.log(`casts to max: ${casts}, about ${Math.round(seconds / 60)} min of play`);
}
