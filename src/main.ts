import './style.css';
import { PPM, W, ZONES, DEX, SPECIES, UPGRADES, BOATS, value, zoneAt, type Species } from './data';
import { Cast, type Haul } from './engine';
import { Renderer, drawFish } from './render';
import { load, persist, buy, nextCost, wipe, fresh, type Save } from './save';
import * as audio from './audio';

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

type Screen = 'title' | 'dock' | 'cast' | 'haul' | 'shop' | 'dex' | 'how' | 'paused' | 'confirm';
let screen: Screen = 'title';
let returnTo: Screen = 'title';
const overlays = ['title', 'how', 'shop', 'dex', 'haul', 'paused', 'confirm'];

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
  const focus: Partial<Record<Screen, string>> = { title: 'play', how: 'how-close', haul: 'haul-cast', paused: 'resume', confirm: 'confirm-no' };
  const f = focus[s]; if (f) requestAnimationFrame(() => $(f).focus({ preventScroll: true }));
}

const fmt = (n: number) => n.toLocaleString('en-US');
function setCoins(n: number) { $('coins').textContent = fmt(Math.round(n)); }

function banner(text: string, sub = '') {
  const b = $('banner');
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
  R.boatLevel = save.lv.boat;
}
function renderTitle() {
  $('play').textContent = save.casts > 0 ? 'Continue fishing' : 'Start fishing';
  const found = DEX.filter(s => save.dex[s.id]).length;
  $('records').innerHTML = save.casts > 0
    ? `Deepest ${save.deepest} m · ${fmt(save.earned)} coins earned<br>Fishdex ${found}/${DEX.length} · ${save.casts} casts`
    : 'Progress saves on this device.';
  $('reset-btn').hidden = save.casts === 0;
}

// ---------- cast lifecycle ----------
function startCast() {
  audio.unlock();
  if (!save.seenHow) { save.seenHow = true; persist(save); returnTo = 'dock'; show('how'); pendingCast = true; return; }
  cast = new Cast(save.lv, (Date.now() ^ (save.casts * 2654435761)) >>> 0);
  cast.hook.x = W / 2 + 54;
  steerX = null;
  R.splash(cast.hook.x);
  audio.sfx('cast'); setTimeout(() => audio.sfx('splash'), 120);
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
  persist(save);
  R.splash(cast.hook.x);
  audio.sfx('splash');
  if (h.total > 0) setTimeout(() => audio.sfx('sell'), 250);
  audio.setDepth(0);
  // results
  const list = $('haul-list'); list.innerHTML = '';
  if (!h.lines.length) list.innerHTML = '<li><span class="n">Nothing on the hook this time.</span></li>';
  h.lines.forEach((l, i) => {
    const li = document.createElement('li');
    li.style.animationDelay = `${i * 60}ms`;
    if (l.legendary) li.className = 'legend'; else if (l.chest) li.className = 'chest';
    const icon = l.chest ? '🧰' : l.legendary ? '★' : '🐟';
    const isNew = l.id && newIds.includes(l.id) ? '<span class="new">NEW</span>' : '';
    li.innerHTML = `<span>${icon}</span><span class="n">${l.name}${l.count > 1 ? ` ×${l.count}` : ''}</span>${isNew}<span class="v">+${fmt(l.total)}</span>`;
    list.appendChild(li);
  });
  $('haul-total').innerHTML = `${h.bonus ? `Catch ${fmt(h.base)} + boat bonus ${fmt(h.bonus)}` : 'Sold at the harbour'}<b>+${fmt(h.total)}</b>`;
  const notes: string[] = [];
  if (h.deepest > prevDeep && save.casts > 1) notes.push(`New depth record: ${h.deepest} m!`);
  else if (cast.bottomed && save.lv.line < 11) notes.push(`Your line ran out at ${h.deepest} m. Buy Line depth in the shop to go deeper.`);
  else notes.push(`Reached ${h.deepest} m of ${value(save.lv, 'line')} m.`);
  if (newIds.length) notes.push(`${newIds.length} new for the Fishdex.`);
  $('haul-note').textContent = notes.join(' ');
  $('haul-title').textContent = h.legends.length ? 'Legendary haul!' : h.total >= 1000 ? 'Huge haul!' : h.fishCount === 0 && !h.chests ? 'Empty hook' : 'Your haul';
  $('haul-shop').innerHTML = anyAffordable() ? 'Shop <span style="color:var(--gold)">●</span>' : 'Shop';
  cast = null;
  setTimeout(() => { if (screen === 'cast') show('haul'); }, 650);
}

function handleEvents() {
  if (!cast) return;
  for (const e of cast.events) {
    switch (e.type) {
      case 'bump': audio.sfx('bump'); R.shake = 8; R.ring(e.x, e.y, '#ffffff'); R.bubbles(e.x, e.y, 6); toast('Bumped! Reeling in…'); turnedUi(); break;
      case 'turn': audio.sfx('bottom'); turnedUi(); break;
      case 'bottom': audio.sfx('bottom'); R.ring(e.x, e.y, '#5ff2e0', 40); toast(save.lv.line < 11 ? 'End of the line! Buy Line depth to go deeper' : 'End of the line!'); turnedUi(); break;
      case 'shield': audio.sfx('shield'); R.ring(e.x, e.y, '#a0f0ff', 30); R.bubbles(e.x, e.y, 8); toast('Shield popped!'); break;
      case 'catch': audio.sfx('catch', cast.caught.length - 1); R.text(e.x, e.y - 10, e.text!); R.sparks(e.x, e.y, e.sp!.accent, 8); newCheck(e.sp!); break;
      case 'legend': audio.sfx('legend'); R.text(e.x, e.y - 14, e.text!, '#fff3b0', 24); R.sparks(e.x, e.y, '#ffd166', 30); R.flash('#ffd166'); R.shake = 6; banner(e.sp!.name, 'Legendary catch'); break;
      case 'chest': audio.sfx('chest'); R.text(e.x, e.y - 14, e.text!, '#ffd166', 22); R.sparks(e.x, e.y, '#ffd166', 20); banner('Treasure!', 'Chest hooked'); break;
      case 'sting': audio.sfx('sting'); R.flash('#ff4d6d'); R.shake = 10; R.ring(e.x, e.y, '#ff4d6d', 36); break;
      case 'lost': R.text(e.x, e.y + 20, `${e.text} got away!`, '#ff8aa0', 15); toast(`Stung! ${e.text} got away`); break;
      case 'full': audio.sfx('full'); toast('Hook full! Zooming up'); break;
      case 'zone': { audio.sfx('zone'); const zi = ZONES.findIndex(z => z.name === e.text); banner(e.text!, `${ZONES[zi].from} m`); break; }
    }
  }
  cast.events.length = 0;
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
        audio.sfx('buy'); setCoins(save.coins); shownCoins = save.coins; R.boatLevel = save.lv.boat;
        if (u.id === 'boat') toast(`New boat: ${BOATS[save.lv.boat]}!`);
        renderShop();
        const again = [...grid.querySelectorAll<HTMLButtonElement>('.buy')][UPGRADES.indexOf(u)];
        again?.focus({ preventScroll: true });
      } else audio.sfx('deny');
    };
    card.appendChild(b);
    grid.appendChild(card);
  }
}

// ---------- fishdex ----------
function renderDex() {
  const found = DEX.filter(s => save.dex[s.id]).length;
  $('dex-count').textContent = `${found}/${DEX.length} found`;
  const list = $('dex-list'); list.innerHTML = '';
  ZONES.forEach((z, zi) => {
    const species = DEX.filter(s => s.zone === zi);
    const got = species.filter(s => save.dex[s.id]).length;
    const h = document.createElement('div'); h.className = 'dex-zone';
    h.innerHTML = `<span>${z.name} · ${z.from}–${z.to} m</span><span>${got}/${species.length}</span>`;
    list.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'dex-grid';
    for (const sp of species) {
      const n = save.dex[sp.id] || 0;
      const card = document.createElement('div');
      card.className = `dex-card${sp.legendary ? ' legend' : ''}${n ? '' : ' unknown'}`;
      const c = document.createElement('canvas'); c.width = 232; c.height = 128;
      paintDexFish(c, sp, n > 0);
      card.appendChild(c);
      const info = document.createElement('div');
      info.innerHTML = n
        ? `<b>${sp.legendary ? '★ ' : ''}${sp.name}</b><br><span>${fmt(sp.value)} coins · caught ${n}</span><p>${sp.blurb}</p>`
        : `<b>${sp.legendary ? '★ ???' : '???'}</b><br><span>${sp.legendary ? 'Legendary · very rare' : 'Not caught yet'}</span>`;
      card.appendChild(info);
      grid.appendChild(card);
    }
    list.appendChild(grid);
  });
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
    if (screen === 'cast' && cast && !paused) { e.preventDefault(); cast.requestReel(); }
    else if ((screen === 'dock' || screen === 'haul') && k === ' ') { e.preventDefault(); if (screen === 'haul') show('dock'); startCast(); }
    else return;
  } else if (k === 'Enter' && screen === 'dock') { e.preventDefault(); startCast(); }
  else if (k === 'Enter' && screen === 'haul' && document.activeElement === $('haul-cast')) { e.preventDefault(); show('dock'); startCast(); }
  else if (k === 'Escape' || k === 'p' || k === 'P') {
    if (screen === 'cast') pause(); else if (screen === 'paused') resume();
    else if (k === 'Escape' && (screen === 'shop' || screen === 'dex')) show('dock');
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
canvas.addEventListener('pointerdown', e => { touching = true; steerX = R.toWorldX(e.clientX); canvas.setPointerCapture?.(e.pointerId); });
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
$('haul-cast').onclick = () => { show('dock'); startCast(); };
$('haul-shop').onclick = () => show('shop');
$('reel-btn').onclick = () => cast?.requestReel();
$('pause').onclick = pause;
$('resume').onclick = resume;
$('quit').onclick = () => { cast = null; paused = false; audio.setDepth(0); toast('Line cut. Nothing sold.'); show('dock'); };
$('menu-btn').onclick = () => show('title');
$('reset-btn').onclick = () => show('confirm');
$('confirm-no').onclick = () => show('title');
$('confirm-yes').onclick = () => { wipe(); save = fresh(); persist(save); shownCoins = 0; setCoins(0); R.boatLevel = 0; show('title'); };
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
    $('catch').textContent = `${cast.caught.length}/${cast.cap}`;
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
R.boatLevel = save.lv.boat;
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
