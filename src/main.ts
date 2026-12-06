import './style.css';
import { PPM, W, ZONES, SPECIES, BOSSES, OCEANS, OCEAN, DEX_BY_OCEAN, bossDepth, UPGRADES, UPGRADE_BY_ID, BOATS, value, zoneAt, type Species } from './data';
const lineMaxed = () => save.lv.line >= UPGRADE_BY_ID.line.values.length - 1;
import { Cast, type Haul } from './engine';
import { Renderer, drawFish } from './render';
import { load, persist, buy, nextCost, wipe, fresh, sail, type Save } from './save';
import * as audio from './audio';
import { ACHIEVEMENTS, checkAchievements } from './achievements';
import { today, makeDaily, describe, trackDaily, bumpStreak, streakBonus, liveStreak } from './daily';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('scene');
const R = new Renderer(canvas);
let save: Save = load();
let cast: Cast | null = null;
let paused = false;
let steerX: number | null = null;
const keys = { left: false, right: false };
let lastHaul: Haul | null = null;
let shownCoins = save.coins;

type Screen = 'title' | 'dock' | 'cast' | 'haul' | 'shop' | 'dex' | 'how' | 'paused' | 'confirm' | 'voyage';
let screen: Screen = 'title';
let returnTo: Screen = 'title';
const overlays = ['title', 'how', 'shop', 'dex', 'haul', 'paused', 'confirm', 'voyage'];

function show(s: Screen) {
  screen = s;
  for (const id of overlays) $(id).hidden = id !== s;
  $('dock').hidden = s !== 'dock';
  $('castbar').hidden = s !== 'cast' && s !== 'paused';
  const casting = s === 'cast' || s === 'paused';
  $('depth-pill').hidden = !casting;
  $('catch-pill').hidden = !casting;
  $('shield-pill').hidden = !casting || value(save.lv, 'shield') === 0;
  $('pause').hidden = !casting;
  $('menu-btn').hidden = casting || s === 'title';
  if (s === 'dock') refreshDock();
  if (s === 'shop') renderShop();
  if (s === 'dex') renderDex();
  if (s === 'title') renderTitle();
  const focus: Partial<Record<Screen, string>> = { title: 'play', how: 'how-close', haul: 'haul-cast', paused: 'resume', confirm: 'confirm-no', voyage: 'voyage-no' };
  const f = focus[s]; if (f) requestAnimationFrame(() => $(f).focus({ preventScroll: true }));
}

const fmt = (n: number) => n.toLocaleString('en-US');
function setCoins(n: number) { $('coins').textContent = fmt(Math.round(n)); }

function banner(text: string, sub = '', high = false) {
  const b = $('banner');
  b.classList.toggle('high', high);
  b.innerHTML = sub ? `<small>${sub}</small>${text}` : text;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function toast(text: string) {
  const t = $('toast'); t.textContent = text;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}

function anyAffordable() { return UPGRADES.some(u => { const c = nextCost(save, u.id); return c != null && save.coins >= c; }); }
function refreshDock() {
  $('shop-dot').hidden = !anyAffordable();
  const line = value(save.lv, 'line');
  $('dock-info').textContent = `${BOATS[save.lv.boat]} · line ${line} m · hook holds ${value(save.lv, 'cap')}`;
  syncBoat();
  renderDaily();
  renderVoyage();
}
function syncBoat() { R.boatLevel = save.lv.boat; R.rodLevel = save.lv.rod ?? 0; R.ocean = OCEAN; }
// Billionaire Bay unlocks once the Deep Sea line is maxed and its last boss is landed
const FINAL_BOSS = OCEANS[0].bosses[OCEANS[0].bosses.length - 1];
const deepLineMaxed = () => (OCEAN === 0 ? save.lv : save.lvStash[0] ?? save.lv).line >= UPGRADE_BY_ID.line.values.length - 1 || save.visited.includes(1);
const bayUnlocked = () => save.visited.includes(1) || (deepLineMaxed() && !!save.bosses[FINAL_BOSS.id]);
function renderVoyage() {
  const b = $('voyage-btn');
  const showIt = OCEAN === 1 || deepLineMaxed();
  b.hidden = !showIt;
  if (!showIt) return;
  b.classList.toggle('locked', !bayUnlocked());
  b.innerHTML = OCEAN === 1 ? '⛵ Sail back to the Deep Sea'
    : bayUnlocked() ? `🛥️ Sail to Billionaire Bay${save.visited.includes(1) ? '' : ' <em>NEW</em>'}`
    : `🔒 Billionaire Bay · land the ${FINAL_BOSS.name} to unlock`;
}
function openVoyage() {
  if (OCEAN === 0 && !bayUnlocked()) { audio.sfx('deny'); toast(`Land the ${FINAL_BOSS.name} (1500 m) to unlock`); return; }
  const to = OCEAN === 0 ? 1 : 0, first = !save.visited.includes(to);
  $('voyage-title').textContent = to === 1 ? (first ? 'Buy a superyacht?' : 'Sail to Billionaire Bay?') : 'Sail back to the Deep Sea?';
  $('voyage-text').innerHTML = to === 1
    ? (first
      ? `You sell everything (all ${fmt(save.coins)} coins) for a superyacht and sail to <b>Billionaire Bay</b>: a richer ocean with new zones, bigger and heavier fish, and 7 new bosses.<br><br>Your upgrades start again from scratch there, but the yacht always sells your catch for <b>+100%</b>. You keep your Fishdex, achievements and records, and you can sail back to the Deep Sea with all its upgrades any time.`
      : 'Your Billionaire Bay upgrades are waiting on the yacht. Coins come with you.')
    : 'Your Deep Sea upgrades are waiting for you. Coins come with you.';
  $('voyage-yes').textContent = to === 1 && first ? 'Buy the yacht and set sail' : 'Set sail';
  show('voyage');
}
function doVoyage() {
  const to = OCEAN === 0 ? 1 : 0;
  const first = sail(save, to);
  shownCoins = save.coins; setCoins(save.coins);
  syncBoat();
  audio.sfx('legend');
  show('dock');
  banner(OCEANS[to].name, first ? 'Welcome aboard' : 'Set sail');
  checkAchievements(save); persist(save);
}
function ensureDaily() {
  const d = today();
  if (!save.daily || save.daily.date !== d || (!save.daily.done && (save.daily.ocean ?? 0) !== OCEAN)) { save.daily = makeDaily(d, save.lv); persist(save); }
  return save.daily;
}
function dailyHtml() {
  const d = ensureDaily();
  const pct = Math.round((d.progress / d.target) * 100);
  const live = liveStreak(save.streak, d.date);
  const reward = Math.round(d.reward * (1 + streakBonus(d.done ? live : live + 1)));
  const streak = live > 0 ? `<span class="streak">🔥 ${live} day${live > 1 ? 's' : ''}</span>` : '';
  return d.done
    ? `<div class="daily-top"><b>✅ Daily challenge done</b>${streak}</div><span class="daily-sub">New challenge tomorrow. Keep the streak going!</span>`
    : `<div class="daily-top"><b>🎯 Daily: ${describe(d)}</b>${streak}</div><div class="daily-row"><i class="daily-bar"><i style="width:${pct}%"></i></i><span>${fmt(d.progress)}/${fmt(d.target)}</span><em>+${fmt(reward)}</em></div>`;
}
function renderDaily() { const el = $('daily'); el.innerHTML = dailyHtml(); el.classList.toggle('done', !!save.daily?.done); }
function renderTitle() {
  $('play').textContent = save.casts > 0 ? 'Continue fishing' : 'Start fishing';
  const dex = shownDex(), found = dex.filter(s => save.dex[s.id]).length;
  $('records').innerHTML = save.casts > 0
    ? `Deepest ${save.deepest} m · ${fmt(save.earned)} coins earned<br>Fishdex ${found}/${dex.length} · ${save.casts} casts`
    : 'Progress saves on this device.';
  $('reset-btn').hidden = save.casts === 0;
}

// ---------- cast lifecycle ----------
function startCast() {
  audio.unlock();
  if (!save.seenHow) { save.seenHow = true; persist(save); returnTo = 'dock'; show('how'); pendingCast = true; return; }
  // a brand-new player gets 3 casts to learn the basics before the first boss shows up
  cast = new Cast(save.lv, (Date.now() ^ (save.casts * 2654435761)) >>> 0, Object.keys(save.bosses), save.casts >= 3 || OCEAN > 0);
  cast.hook.x = W / 2 + 54;
  steerX = null;
  R.splash(cast.hook.x);
  audio.sfx('cast'); setTimeout(() => audio.sfx('splash'), 120);
  fightUi(false); tugs = 0;
  $('hint').style.opacity = save.casts < 3 ? '1' : '0';
  $('hint').textContent = 'Dodge on the way down! Steer: drag, mouse or ← →';
  $('reel-btn').hidden = false;
  paused = false;
  show('cast');
}
let pendingCast = false;

function finishCast() {
  if (!cast) return;
  const h = cast.haul();
  lastHaul = h;
  const newIds: string[] = [];
  for (const c of cast.caught) if (c.kind === 'fish') { if (!save.dex[c.sp.id]) newIds.push(c.sp.id); save.dex[c.sp.id] = (save.dex[c.sp.id] || 0) + 1; }
  const prevDeep = save.deepest;
  save.coins += h.total; save.earned += h.total; save.casts++; save.chests += h.chests;
  save.deepest = Math.max(save.deepest, h.deepest);
  save.stats.fish += h.fishCount; save.stats.legends += h.legends.length;
  save.stats.bestHaul = Math.max(save.stats.bestHaul, h.total); save.stats.bestCombo = Math.max(save.stats.bestCombo, h.bestCombo);
  for (const b of h.bosses) save.bosses[b] = (save.bosses[b] || 0) + 1;
  const daily = ensureDaily();
  let dailyPaid = 0;
  if (trackDaily(daily, cast, h)) {
    save.streak = bumpStreak(save.streak, daily.date);
    dailyPaid = Math.round(daily.reward * (1 + streakBonus(save.streak.count)));
    save.coins += dailyPaid; save.earned += dailyPaid;
  }
  const earnedAch = checkAchievements(save);
  persist(save);
  if (h.total > 0) setTimeout(() => flyCoins(Math.min(14, 3 + Math.floor(Math.log2(h.total + 1)))), 200);
  R.splash(cast.hook.x);
  audio.sfx('splash');
  if (h.total > 0) setTimeout(() => audio.sfx('sell'), 250);
  audio.setDepth(0);
  // results
  const list = $('haul-list'); list.innerHTML = '';
  if (!h.lines.length && !h.escaped.length) list.innerHTML = '<li><span class="n">Nothing on the hook this time.</span></li>';
  for (const name of h.escaped) { const li = document.createElement('li'); li.className = 'escaped'; li.innerHTML = `<span class="n">♛ ${name} broke free</span><span class="v">win the tap fight next time</span>`; list.appendChild(li); }
  h.lines.forEach((l, i) => {
    const li = document.createElement('li');
    li.style.animationDelay = `${i * 60}ms`;
    if (l.boss) li.className = 'boss'; else if (l.legendary) li.className = 'legend'; else if (l.chest) li.className = 'chest';
    const icon = l.chest ? '🧰' : l.boss ? '👑' : l.legendary ? '★' : '🐟';
    const isNew = l.id && newIds.includes(l.id) ? '<span class="new">NEW</span>' : '';
    li.innerHTML = `<span>${icon}</span><span class="n">${l.name}${l.count > 1 ? ` ×${l.count}` : ''}</span>${isNew}<span class="v">+${fmt(l.total)}</span>`;
    list.appendChild(li);
  });
  const parts = [`Catch ${fmt(h.base)}`];
  if (h.baitBonus) parts.push(`bait +${fmt(h.baitBonus)}`);
  if (h.comboBonus) parts.push(`combo ×${h.bestCombo} +${fmt(h.comboBonus)}`);
  if (h.bonus) parts.push(`${OCEAN ? 'yacht' : 'boat'} bonus +${fmt(h.bonus)}`);
  $('haul-total').innerHTML = `${parts.length > 1 ? parts.join(' · ') : 'Sold at the harbour'}<b id="haul-num">+0</b>`;
  countUp($('haul-num'), h.total);
  const achBox = $('haul-ach'); achBox.innerHTML = '';
  for (const a of earnedAch) { const d = document.createElement('div'); d.className = 'ach-pop'; d.innerHTML = `🏆 <b>${a.name}</b><span>+${fmt(a.reward)}</span>`; achBox.appendChild(d); }
  if (dailyPaid) { const d = document.createElement('div'); d.className = 'ach-pop daily-pop'; d.innerHTML = `🎯 <b>Daily challenge done!${save.streak.count > 1 ? ` 🔥${save.streak.count}` : ''}</b><span>+${fmt(dailyPaid)}</span>`; achBox.prepend(d); }
  else if (!daily.done) { const d = document.createElement('div'); d.className = 'daily-mini'; d.textContent = `🎯 Daily: ${fmt(daily.progress)}/${fmt(daily.target)}`; achBox.appendChild(d); }
  if (earnedAch.length || dailyPaid) setTimeout(() => audio.sfx('daily'), 500);
  const notes: string[] = [];
  if (h.deepest > prevDeep && save.casts > 1) notes.push(`New depth record: ${h.deepest} m!`);
  else if (cast.bottomed && !lineMaxed()) notes.push(`Your line ran out at ${h.deepest} m. Buy Line depth in the shop to go deeper.`);
  else notes.push(`Reached ${h.deepest} m of ${value(save.lv, 'line')} m.`);
  if (newIds.length) notes.push(`${newIds.length} new for the Fishdex.`);
  $('haul-note').textContent = notes.join(' ');
  $('haul-title').textContent = h.bosses.length ? 'Boss haul!' : h.legends.length ? 'Legendary haul!' : h.total >= 1000 ? 'Huge haul!' : h.fishCount === 0 && !h.chests ? (h.escaped.length ? 'It got away!' : 'Empty hook') : 'Your haul';
  $('haul-shop').innerHTML = anyAffordable() ? 'Shop <span style="color:var(--gold)">●</span>' : 'Shop';
  cast = null;
  setTimeout(() => { if (screen === 'cast') show('haul'); }, 650);
}

function countUp(el: HTMLElement, total: number) {
  const t0 = performance.now(), dur = Math.min(1200, 400 + total / 20);
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / dur), v = Math.round(total * (1 - Math.pow(1 - k, 3)));
    el.textContent = `+${fmt(v)}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function flyCoins(n: number) {
  const target = document.querySelector('.hud .coin')!.getBoundingClientRect();
  const tx = target.left + 14, ty = target.top + 14;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div'); c.className = 'fly-coin';
    const sx = innerWidth / 2 + (Math.random() - 0.5) * 120, sy = innerHeight * 0.45 + (Math.random() - 0.5) * 60;
    c.style.left = `${sx}px`; c.style.top = `${sy}px`;
    document.body.appendChild(c);
    setTimeout(() => { c.style.transform = `translate(${tx - sx}px, ${ty - sy}px) scale(0.6)`; c.style.opacity = '0.2'; }, 30 + i * 45);
    setTimeout(() => { c.remove(); const p = document.querySelector('.hud .coin')!; p.classList.remove('bump'); void (p as HTMLElement).offsetWidth; p.classList.add('bump'); }, 650 + i * 45);
  }
}

function handleEvents() {
  if (!cast) return;
  for (const e of cast.events) {
    switch (e.type) {
      case 'bump': audio.sfx('bump'); R.shake = 8; R.ring(e.x, e.y, '#ffffff'); R.bubbles(e.x, e.y, 6); toast('Bumped! Reeling in…'); turnedUi(); break;
      case 'turn': audio.sfx('bottom'); turnedUi(); break;
      case 'bottom': audio.sfx('bottom'); R.ring(e.x, e.y, '#5ff2e0', 40); toast(!lineMaxed() ? 'End of the line! Buy Line depth to go deeper' : 'End of the line!'); turnedUi(); break;
      case 'shield': audio.sfx('shield'); R.ring(e.x, e.y, '#a0f0ff', 30); R.bubbles(e.x, e.y, 8); toast('Shield popped!'); break;
      case 'catch': audio.sfx('catch', cast.caught.length - 1); R.text(e.x, e.y - 10, e.text!); R.sparks(e.x, e.y, e.sp!.accent, 8); newCheck(e.sp!); break;
      case 'boss': audio.sfx('boss'); R.shake = 6; banner(e.text!, 'Boss ahead · dodge it!', true); break;
      case 'fight': audio.sfx('boss'); R.shake = 10; R.flash('#ff4d6d'); banner('TAP! TAP! TAP!', `${e.text} is on the line`); fightUi(true); break;
      case 'bosshit': { tugs++; audio.sfx(tugs % 4 === 0 ? 'bosshit' : 'tug'); R.shake = Math.max(R.shake, 3); if (tugs % 3 === 0) R.sparks(e.x, e.y, e.sp!.accent, 6); R.bubbles(e.x, e.y, 2); break; }
      case 'escape': audio.sfx('deny'); toast(`${e.text} broke free!`); fightUi(false); break;
      case 'legend': if (e.sp!.boss) { fightUi(false); audio.sfx('bossdown'); R.text(e.x, e.y - 14, e.text!, '#fff3b0', 26); R.sparks(e.x, e.y, '#ff4d6d', 40); R.sparks(e.x, e.y, '#ffd166', 30); R.flash('#ff4d6d'); R.shake = 12; banner(e.sp!.name, 'Boss landed!'); break; }
        audio.sfx('legend'); R.text(e.x, e.y - 14, e.text!, '#fff3b0', 24); R.sparks(e.x, e.y, '#ffd166', 30); R.flash('#ffd166'); R.shake = 6; banner(e.sp!.name, 'Legendary catch'); break;
      case 'chest': audio.sfx('chest'); R.text(e.x, e.y - 14, e.text!, '#ffd166', 22); R.sparks(e.x, e.y, '#ffd166', 20); banner('Treasure!', 'Chest hooked'); break;
      case 'sting': audio.sfx('sting'); R.flash('#ff4d6d'); R.shake = 10; R.ring(e.x, e.y, '#ff4d6d', 36); break;
      case 'lost': R.text(e.x, e.y + 20, `${e.text} got away!`, '#ff8aa0', 15); toast(`Stung! ${e.text} got away`); break;
      case 'combo': R.text(e.x, e.y, e.text!, '#5ff2e0', 16); R.ring(cast.hook.x, cast.hook.y, '#5ff2e0', 24); break;
      case 'full': audio.sfx('full'); toast('Hook full! Zipping up'); $('hint').style.opacity = '0'; break;
      case 'zone': { audio.sfx('zone'); const zi = ZONES.findIndex(z => z.name === e.text); banner(e.text!, `${ZONES[zi].from} m`); break; }
    }
  }
  cast.events.length = 0;
}
let tugs = 0;
function fightUi(on: boolean) {
  const b = $('reel-btn');
  b.hidden = !on;
  b.classList.toggle('tug', on);
  b.innerHTML = on ? 'TAP to reel it in!<small>Space · tap anywhere</small>' : '⤒ Reel up<small>Space</small>';
  $('hint').style.opacity = on ? '1' : '0';
  $('hint').textContent = on ? 'Tap as fast as you can before time runs out!' : '';
}
function turnedUi() {
  $('reel-btn').hidden = true;
  $('hint').textContent = 'Now grab everything on the way up!';
  if (save.casts < 3) $('hint').style.opacity = '1';
}
const tipped = new Set<string>();
function tips(c: Cast) {
  if (!tipped.has('chest') && save.chests === 0 && c.chests.some(ch => !ch.caught && ch.y > c.hook.y && ch.y - c.hook.y < 320)) {
    tipped.add('chest'); toast('Treasure chest below! Grab it on the way up');
  }
  if (!tipped.has('dark') && value(save.lv, 'lantern') === 0 && c.depthM > 200) {
    tipped.add('dark'); toast("It's getting dark. A Deep lantern lights the way");
  }
}
const seenThisCast = new Set<string>();
function newCheck(sp: Species) {
  if (!save.dex[sp.id] && !seenThisCast.has(sp.id)) { seenThisCast.add(sp.id); setTimeout(() => audio.sfx('new'), 150); R.text(cast!.hook.x, cast!.hook.y + 34, `New: ${sp.name}`, '#5ff2e0', 14); }
}

// ---------- shop ----------
function renderShop() {
  $('shop-coins').textContent = fmt(save.coins);
  $('shop-title').textContent = OCEAN ? 'Yacht shop' : 'Harbour shop';
  const grid = $('shop-grid'); grid.innerHTML = '';
  for (const u of UPGRADES) {
    const lvl = save.lv[u.id], max = u.values.length - 1, cost = nextCost(save, u.id);
    const can = cost != null && save.coins >= cost;
    const card = document.createElement('div');
    card.className = `card${can ? ' can' : ''}`;
    const now = u.label(u.values[lvl], lvl);
    const nxt = cost != null ? u.label(u.values[lvl + 1], lvl + 1) : '';
    card.innerHTML = `
      <div class="card-top"><div class="card-ico">${u.icon}</div><div><h3>${u.name}</h3><div class="lvl">Level ${lvl}/${max}</div></div></div>
      <div class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>
      <p>${u.desc}</p>
      <div class="now">${now}${nxt ? ` → <em>${nxt}</em>` : ''}</div>`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'buy' + (cost == null ? ' max' : '');
    b.innerHTML = cost == null ? 'Maxed out' : `<span class="coin-ico"></span>${fmt(cost)}`;
    b.disabled = !can;
    b.setAttribute('aria-label', cost == null ? `${u.name} maxed` : `Buy ${u.name} for ${cost} coins`);
    b.onclick = () => {
      if (buy(save, u.id)) {
        audio.sfx('buy'); setCoins(save.coins); shownCoins = save.coins; syncBoat();
        if (u.id === 'boat') toast(`New boat: ${BOATS[save.lv.boat]}!`);
        if (u.id === 'rod') toast(`New rod: ${UPGRADE_BY_ID.rod.label(value(save.lv, 'rod'), save.lv.rod)}`);
        renderShop();
        const again = [...grid.querySelectorAll<HTMLButtonElement>('.buy')][UPGRADES.indexOf(u)];
        again?.focus({ preventScroll: true });
      } else audio.sfx('deny');
    };
    card.appendChild(b);
    grid.appendChild(card);
  }
}

// ---------- logbook ----------
let dexTab: 'dex' | 'log' = 'dex';
function setTab(t: 'dex' | 'log') {
  dexTab = t;
  $('tab-dex').setAttribute('aria-selected', String(t === 'dex'));
  $('tab-log').setAttribute('aria-selected', String(t === 'log'));
  $('dex-list').hidden = t !== 'dex';
  $('log-list').hidden = t !== 'log';
  if (t === 'log') renderLog();
}
function renderLog() {
  const s = save.stats;
  const rec = [
    ['Bosses', `${BOSSES.filter(b => save.bosses[b.id]).length}/${BOSSES.length}${OCEAN ? ' (Bay)' : ''}`], ['Deepest', `${save.deepest} m`], ['Fish caught', fmt(s.fish)], ['Legendaries', fmt(s.legends)],
    ['Chests', fmt(save.chests)], ['Best haul', fmt(s.bestHaul)], ['Best combo', `×${s.bestCombo}`], ['Coins earned', fmt(save.earned)],
  ];
  const done = ACHIEVEMENTS.filter(a => save.ach.includes(a.id)).length;
  let html = `<div class="daily log-daily${save.daily?.done ? ' done' : ''}">${dailyHtml()}</div><div class="records-grid">${rec.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
  html += `<div class="dex-zone"><span>Achievements</span><span>${done}/${ACHIEVEMENTS.length}</span></div><div class="ach-list">`;
  for (const a of ACHIEVEMENTS) {
    const got = save.ach.includes(a.id);
    const [v, need] = a.progress(save);
    const pct = Math.min(100, Math.round((v / need) * 100));
    html += `<div class="ach${got ? ' got' : ''}"><div class="ach-ico">${got ? '🏆' : '🔒'}</div><div class="ach-body"><b>${a.name}</b><span>${a.desc}</span>${got ? '' : `<i class="ach-bar"><i style="width:${pct}%"></i></i>`}</div><div class="ach-rew">${got ? 'Done' : `+${fmt(a.reward)}`}</div></div>`;
  }
  $('log-list').innerHTML = html + '</div>';
}

// ---------- fishdex ----------
/** the species the Fishdex shows: the Deep Sea, plus the Bay once you've sailed there */
function shownDex() { return DEX_BY_OCEAN.filter((_, oi) => oi === 0 || save.visited.includes(oi)).flat(); }
function renderDex() {
  setTab(dexTab);
  const dex = shownDex(), found = dex.filter(s => save.dex[s.id]).length;
  $('dex-count').textContent = `${found}/${dex.length} found`;
  const list = $('dex-list'); list.innerHTML = '';
  const order = OCEAN === 1 ? [1, 0] : [0, 1];
  for (const oi of order) {
    const ocean = OCEANS[oi];
    if (oi > 0 && !save.visited.includes(oi)) {
      const h = document.createElement('div'); h.className = 'dex-ocean locked';
      h.innerHTML = `🔒 ${ocean.name} · max your line and land the ${FINAL_BOSS.name} to sail there`;
      list.appendChild(h); continue;
    }
    const oh = document.createElement('div'); oh.className = 'dex-ocean';
    oh.textContent = oi ? `🛥️ ${ocean.name}` : '🌊 Deep Sea';
    list.appendChild(oh);
  ocean.zones.forEach((z, zi) => {
    const species = [...DEX_BY_OCEAN[oi].filter(s => s.zone === zi), ocean.bosses[zi]];
    const got = species.filter(s => save.dex[s.id]).length;
    const h = document.createElement('div'); h.className = 'dex-zone';
    h.innerHTML = `<span>${z.name} · ${z.from}–${z.to} m</span><span>${got}/${species.length}</span>`;
    list.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'dex-grid';
    for (const sp of species) {
      const n = save.dex[sp.id] || 0;
      const card = document.createElement('div');
      card.className = `dex-card${sp.legendary ? ' legend' : ''}${sp.boss ? ' boss' : ''}${n ? '' : ' unknown'}`;
      const c = document.createElement('canvas'); c.width = 232; c.height = 128;
      paintDexFish(c, sp, n > 0);
      card.appendChild(c);
      const info = document.createElement('div');
      info.innerHTML = n
        ? `<b>${sp.boss ? '👑 ' : sp.legendary ? '★ ' : ''}${sp.name}</b><br><span>${fmt(sp.value)} coins${sp.heavy ? ' · heavy' : ''} · ${sp.boss ? 'landed' : 'caught'} ${n}</span><p>${sp.blurb}</p>`
        : sp.boss ? `<b>👑 Boss</b><br><span>Guards ${Math.round(Math.min(1590, z.from + (z.to - z.from) * 0.7))} m · win the tap fight to land it</span>`
        : `<b>${sp.legendary ? '★ ???' : '???'}</b><br><span>${sp.legendary ? 'Legendary · very rare' : 'Not caught yet'}</span>`;
      card.appendChild(info);
      grid.appendChild(card);
    }
    list.appendChild(grid);
  });
  }
}
function paintDexFish(c: HTMLCanvasElement, sp: Species, known: boolean) {
  const ctx = c.getContext('2d')!;
  const hf: Record<string, number> = { jelly: 1.5, round: 0.95, angler: 0.95, ray: 1.0, squid: 0.5, eel: 0.4, fish: 0.5, shark: 0.55 };
  const fit = Math.min(1.6, 92 / (sp.len * 1.15), 52 / (sp.len * hf[sp.shape]));
  ctx.save(); ctx.scale(2, 2);
  drawFish(ctx, sp, 60, sp.shape === 'jelly' ? 22 : 32, 1, 1.2, fit, false);
  ctx.restore();
  if (!known) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = '#1a0a1e'; ctx.fillRect(0, 0, c.width, c.height); ctx.globalCompositeOperation = 'source-over'; }
}

// ---------- input ----------
function steerDir() { return (keys.right ? 1 : 0) - (keys.left ? 1 : 0); }
window.addEventListener('keydown', e => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; steerX = null; }
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; steerX = null; }
  else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
    if (screen === 'cast' && cast && !paused) { e.preventDefault(); if (e.repeat && cast.fight) return; if (cast.fight) cast.tug(); else cast.requestReel(); }
    else if ((screen === 'dock' || screen === 'haul') && k === ' ') { e.preventDefault(); if (screen === 'haul') show('dock'); startCast(); }
    else return;
  } else if (k === 'Enter' && screen === 'dock') { e.preventDefault(); startCast(); }
  else if (k === 'Enter' && screen === 'haul' && document.activeElement === $('haul-cast')) { e.preventDefault(); show('dock'); startCast(); }
  else if (k === 'Escape' || k === 'p' || k === 'P') {
    if (screen === 'cast') pause(); else if (screen === 'paused') resume();
    else if (k === 'Escape' && (screen === 'shop' || screen === 'dex' || screen === 'voyage')) show('dock');
    else if (k === 'Escape' && screen === 'how') closeHow();
  } else if ((k === 's' || k === 'S') && screen === 'dock') show('shop');
  else return;
  if (k.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});
window.addEventListener('blur', () => { keys.left = keys.right = false; if (screen === 'cast') pause(); });
let touching = false;
canvas.addEventListener('pointerdown', e => { if (cast?.fight && !paused) { cast.tug(); return; } touching = true; steerX = R.toWorldX(e.clientX); canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (touching || e.pointerType === 'mouse') steerX = R.toWorldX(e.clientX); });
const up = () => { touching = false; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
window.addEventListener('resize', () => R.resize());

function pause() { if (!cast) return; paused = true; show('paused'); }
function resume() { paused = false; show('cast'); }
function closeHow() { if (pendingCast) { pendingCast = false; show('dock'); startCast(); } else show(returnTo); }

$('play').onclick = () => { audio.unlock(); audio.sfx('click'); show('dock'); };
$('how-btn').onclick = () => { returnTo = 'title'; show('how'); };
$('how-close').onclick = closeHow;
$('cast-btn').onclick = startCast;
$('shop-btn').onclick = () => { audio.sfx('click'); show('shop'); };
$('dex-btn').onclick = () => { audio.sfx('click'); show('dex'); };
$('shop-back').onclick = () => show('dock');
$('shop-cast').onclick = () => { show('dock'); startCast(); };
$('dex-back').onclick = () => show('dock');
$('tab-dex').onclick = () => setTab('dex');
$('tab-log').onclick = () => setTab('log');
$('haul-cast').onclick = () => { show('dock'); startCast(); };
$('haul-shop').onclick = () => show('shop');
$('reel-btn').onclick = () => { if (cast?.fight) cast.tug(); else cast?.requestReel(); };
$('pause').onclick = pause;
$('resume').onclick = resume;
$('quit').onclick = () => { cast = null; paused = false; audio.setDepth(0); toast('Line cut. Nothing sold.'); show('dock'); };
$('menu-btn').onclick = () => show('title');
$('reset-btn').onclick = () => show('confirm');
$('confirm-no').onclick = () => show('title');
$('confirm-yes').onclick = () => { wipe(); save = fresh(); persist(save); shownCoins = 0; setCoins(0); syncBoat(); show('title'); };
$('voyage-btn').onclick = () => { audio.sfx('click'); openVoyage(); };
$('voyage-yes').onclick = doVoyage;
$('voyage-no').onclick = () => show('dock');
function syncToggles() {
  const p = audio.getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music));
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx));
}
$('music-btn').onclick = () => { audio.unlock(); audio.setMusic(!audio.getPrefs().music); syncToggles(); };
$('sfx-btn').onclick = () => { audio.unlock(); audio.setSfx(!audio.getPrefs().sfx); syncToggles(); };
syncToggles();

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (cast && !paused) {
    cast.update(dt, steerX, steerDir());
    if (cast.phase !== 'done' && Math.random() < 0.3) R.bubbles(cast.hook.x, cast.hook.y - 6, 1);
    handleEvents();
    $('depth').textContent = String(Math.round(cast.depthM));
    $<HTMLElement>('depth-bar').style.width = `${Math.min(100, (cast.hook.y / cast.maxY) * 100)}%`;
    $('catch').textContent = `${cast.used}/${cast.cap}`;
    $('shields').textContent = String(cast.shields);
    audio.setDepth(cast.depthM);
    if (cast.phase === 'drop') tips(cast);
    if (cast.phase === 'done') { seenThisCast.clear(); finishCast(); }
  }
  // count coins up smoothly
  if (shownCoins !== save.coins) {
    const d = save.coins - shownCoins;
    shownCoins = Math.abs(d) < 1 ? save.coins : shownCoins + d * Math.min(1, dt * 5);
    setCoins(shownCoins);
  }
  R.follow(paused ? cast : cast, paused ? 0 : dt);
  R.draw(cast, paused ? 0 : dt, { lantern: value(save.lv, 'lantern'), sonar: value(save.lv, 'sonar'), dockBob: !cast });
  requestAnimationFrame(frame);
}
syncBoat();
setCoins(save.coins);
show('title');
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

// test hook for play-testers and scripts
(window as unknown as Record<string, unknown>).__hook = {
  get cast() { return cast; },
  get save() { return save; },
  get screen() { return screen; },
  start: startCast,
  give(n: number) { save.coins += n; persist(save); renderShop(); },
  data: { SPECIES, PPM, zoneAt },
};
