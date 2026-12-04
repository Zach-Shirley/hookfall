// How long the drop takes at full line, with and without fish in the way. Run: npx vite-node scripts/droptime.ts
import { Cast } from '../src/engine';
import { UPGRADES, type Levels } from '../src/data';
const lv = Object.fromEntries(UPGRADES.map(u => [u.id, u.values.length - 1])) as Levels;
for (const empty of [true, false]) {
  const c = new Cast(lv, 99);
  if (empty) c.fish = [];
  // with fish: they slow the fall as usual; immunity keeps them from turning the hook
  let t = 0;
  while (c.phase === 'drop' && t < 300) { if (!empty) c.invuln = 1e9; c.update(1 / 60, null, 0); t += 1 / 60; }
  console.log(empty ? 'empty ocean' : 'with fish', `${t.toFixed(1)} s to 1600 m`);
}
