// Canvas renderer: dusk sky, the boat, a canyon of six depth zones, every creature, and the effects.
import { PPM, W, ZONES, zoneAt, BOATS, type Species } from './data';
import type { Cast, Fish, Chest } from './engine';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FLOOR = 1600 * PPM;

// ---------- small helpers ----------
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
function hex(c: string) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a: string, b: string, t: number) {
  const x = hex(a), y = hex(b);
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * t)},${Math.round(x[1] + (y[1] - x[1]) * t)},${Math.round(x[2] + (y[2] - x[2]) * t)})`;
}
function rgba(c: string, a: number) { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; }
export function waterAt(m: number) {
  if (m <= 0) return ZONES[0].water[0];
  if (m >= 1600) return ZONES[6].water[1];
  const z = ZONES[zoneAt(m)];
  return mix(z.water[0], z.water[1], (m - z.from) / (z.to - z.from));
}
function darkAt(m: number) {
  if (m <= 0) return 0;
  const zi = zoneAt(m), z = ZONES[zi], nz = ZONES[Math.min(ZONES.length - 1, zi + 1)];
  const t = (m - z.from) / (z.to - z.from);
  return z.dark + (nz.dark - z.dark) * Math.max(0, (t - 0.6) / 0.4);
}
function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

interface Fx { kind: 'text' | 'ring' | 'spark' | 'bubble' | 'splash' | 'flash'; x: number; y: number; vx: number; vy: number; t: number; life: number; text?: string; color: string; size: number }

export class Renderer {
  ctx: Ctx;
  s = 1; VW = W; VH = 700; ox = 0; dpr = 1;
  camY = -400;
  shake = 0;
  fx: Fx[] = [];
  snow: { x: number; y: number; r: number; p: number }[] = [];
  boatLevel = 0;
  rodLevel = 0;
  /** 0 Deep Sea, 1 Billionaire Bay: changes the sky and the boat */
  ocean = 0;
  t = 0;

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 140; i++) this.snow.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, p: 0.3 + Math.random() * 0.6 });
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    this.s = Math.min(w / W, h / 640);
    this.VW = w / this.s; this.VH = h / this.s;
    this.ox = (this.VW - W) / 2;
  }

  /** screen-space (CSS px) x to world x */
  toWorldX(cssX: number) { return cssX / this.s - this.ox; }
  dockCam() { return -this.VH * 0.56; }

  follow(cast: Cast | null, dt: number) {
    let target = this.dockCam();
    if (cast) {
      const frac = cast.phase === 'drop' ? 0.3 : cast.phase === 'turn' ? 0.45 : 0.64;
      target = Math.max(this.dockCam(), cast.hook.y - this.VH * frac);
    }
    const k = cast && cast.phase === 'drop' ? 9 : 5;
    this.camY += (target - this.camY) * Math.min(1, dt * k);
  }

  // ---------- effects ----------
  text(x: number, y: number, text: string, color = '#ffd166', size = 18) { this.fx.push({ kind: 'text', x, y, vx: 0, vy: -46, t: 0, life: 1.2, text, color, size }); }
  ring(x: number, y: number, color: string, size = 30) { this.fx.push({ kind: 'ring', x, y, vx: 0, vy: 0, t: 0, life: 0.5, color, size }); }
  sparks(x: number, y: number, color: string, n = 12) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 140; this.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.5 + Math.random() * 0.5, color, size: 1.5 + Math.random() * 2 }); }
  }
  bubbles(x: number, y: number, n = 3) {
    for (let i = 0; i < n; i++) this.fx.push({ kind: 'bubble', x: x + (Math.random() - 0.5) * 10, y, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 50, t: 0, life: 0.8 + Math.random() * 0.8, color: '#ffffff', size: 1.5 + Math.random() * 3 });
  }
  splash(x: number) {
    for (let i = 0; i < 18; i++) this.fx.push({ kind: 'splash', x, y: 0, vx: (Math.random() - 0.5) * 160, vy: -120 - Math.random() * 160, t: 0, life: 0.7, color: '#dff9ff', size: 1.5 + Math.random() * 2.5 });
  }
  flash(color: string) { this.fx.push({ kind: 'flash', x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0.35, color, size: 0 }); }

  // ---------- frame ----------
  draw(cast: Cast | null, dt: number, opts: { lantern: number; sonar: number; dockBob: boolean }) {
    this.t += dt;
    const { ctx, s, dpr } = this;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 30); sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; }
    const top = this.camY, bot = this.camY + this.VH;
    this.drawBackdrop(top, bot);
    ctx.save();
    ctx.translate(this.ox + sx, -top + sy);
    if (top < 0) this.drawSky(top);
    this.drawRays(top, bot);
    this.drawCaustics(top);
    this.drawSnow(top);
    this.drawParallax(top, bot);
    if (cast) for (const c of cast.chests) if (!c.caught && c.y > top - 40 && c.y < bot + 40) this.drawChest(c, 1);
    if (cast) for (const f of cast.fish) if (!f.caught && f.y > top - 200 && f.y < bot + 200) { drawFish(ctx, f.sp, f.x, f.y, f.dir, f.phase, f.scale, false); if (f.sp.boss) this.bossHud(f); }
    this.drawWalls(top, bot);
    if (bot > FLOOR - 200) this.drawFloor();
    const hook = cast ? cast.hook : { x: W / 2 + 64, y: 26 + Math.sin(this.t * 1.6) * 3 };
    this.drawLine(hook, cast);
    if (top < 60) this.drawBoat();
    if (top < 30) this.drawSurface(top);
    this.drawFx(dt, false);
    ctx.restore();

    // darkness and the lantern
    const midM = Math.max(0, (top + this.VH * 0.5) / PPM);
    // Without a lantern the deep is nearly pitch black: only a tiny dim circle at the hook, and glowing
    // fish show as faint smudges. Each lantern level widens a clear, warm circle of light.
    const lit = opts.lantern > 0;
    const dark = lit ? darkAt(midM) : Math.min(0.985, darkAt(midM) * 1.05);
    if (dark > 0.01) {
      const hx = (hook.x + this.ox + sx), hy = hook.y - top + sy;
      const r = lit ? opts.lantern : 58;
      const g = ctx.createRadialGradient(hx, hy, lit ? r * 0.4 : 12, hx, hy, r);
      g.addColorStop(0, `rgba(2,2,10,${lit ? 0 : dark * 0.35})`);
      g.addColorStop(1, `rgba(2,2,10,${dark})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, this.VW, this.VH);
      if (lit) {
        const warm = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.8);
        warm.addColorStop(0, 'rgba(255,200,120,0.14)'); warm.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = warm; ctx.fillRect(0, 0, this.VW, this.VH);
      }
    }
    // glow pass: bioluminescence shows through the dark
    ctx.save();
    ctx.translate(this.ox + sx, -top + sy);
    ctx.globalCompositeOperation = 'lighter';
    if (dark > 0.15 && cast) {
      ctx.globalAlpha = lit ? 1 : 0.2;
      for (const f of cast.fish) if (!f.caught && f.sp.glow && f.y > top - 120 && f.y < bot + 120) drawFish(ctx, f.sp, f.x, f.y, f.dir, f.phase, f.scale, true);
      for (const c of cast.chests) if (!c.caught && c.y > top - 40 && c.y < bot + 40) this.glowDot(c.x, c.y, c.gold ? '#ffd34d' : '#ffb35a', 34, lit ? 0.35 : 0.5);
      ctx.globalAlpha = 1;
      this.drawWallGlow(top, bot);
    }
    this.glowDot(hook.x, hook.y, '#ffffff', 16, 0.25 + dark * 0.4);
    ctx.globalCompositeOperation = 'source-over';
    this.drawFx(0, true);
    ctx.restore();

    if (cast) this.drawRuler(top, cast);
    if (cast?.fight) this.drawFight(cast);
    if (cast && opts.sonar > 0) this.drawSonar(cast, top, bot, opts.sonar);
    if (cast && cast.phase !== 'done') this.drawReadout(cast);
    this.drawVignette();
    // full-screen flashes
    for (const f of this.fx) if (f.kind === 'flash') { ctx.fillStyle = rgba(f.color, 0.35 * (1 - f.t / f.life)); ctx.fillRect(0, 0, this.VW, this.VH); }
  }

  private drawBackdrop(top: number, bot: number) {
    const { ctx } = this;
    const g = ctx.createLinearGradient(0, 0, 0, this.VH);
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const y = top + (bot - top) * (i / steps);
      g.addColorStop(i / steps, y < 0 ? '#2a0c22' : waterAt(y / PPM));
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.VW, this.VH);
  }

  private drawSky(top: number) {
    const { ctx } = this;
    const L = -this.ox - 10, R = W + this.ox + 10;
    const g = ctx.createLinearGradient(0, top, 0, 0);
    const bay = this.ocean === 1;
    if (bay) { g.addColorStop(0, '#0a1430'); g.addColorStop(0.45, '#23408a'); g.addColorStop(0.8, '#d88a5a'); g.addColorStop(1, '#ffd890'); }
    else { g.addColorStop(0, '#0c0414'); g.addColorStop(0.45, '#2c0a24'); g.addColorStop(0.8, '#8a1f36'); g.addColorStop(1, '#ff7a4a'); }
    ctx.fillStyle = g; ctx.fillRect(L, top, R - L, -top);
    // stars
    for (let i = 0; i < 60; i++) {
      const x = L + hash(i) * (R - L), y = top + hash(i + 99) * (-top) * 0.5;
      ctx.fillStyle = `rgba(255,240,230,${0.25 + 0.5 * Math.abs(Math.sin(this.t * 0.8 + i))})`;
      ctx.beginPath(); ctx.arc(x, y, hash(i + 7) * 1.3 + 0.3, 0, TAU); ctx.fill();
    }
    // setting sun
    const sx = W * 0.22, sy = -18;
    const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 260);
    halo.addColorStop(0, bay ? 'rgba(255,225,140,0.6)' : 'rgba(255,170,110,0.55)'); halo.addColorStop(1, bay ? 'rgba(255,200,90,0)' : 'rgba(255,90,80,0)');
    ctx.fillStyle = halo; ctx.fillRect(L, top, R - L, -top);
    const sun = ctx.createLinearGradient(0, sy - 46, 0, sy + 46);
    sun.addColorStop(0, bay ? '#fff6d0' : '#ffe2a8'); sun.addColorStop(1, bay ? '#ffc04a' : '#ff6a4a');
    ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(sx, sy, 46, 0, TAU); ctx.fill();
    // far islands
    ctx.fillStyle = bay ? '#141c3a' : '#1c0716';
    ctx.beginPath(); ctx.moveTo(L, 0);
    for (let x = L; x <= R; x += 20) ctx.lineTo(x, -8 - Math.max(0, noise(x / 140 + 3) - 0.45) * 90);
    ctx.lineTo(R, 0); ctx.closePath(); ctx.fill();
    // clouds
    ctx.fillStyle = bay ? 'rgba(255,240,220,0.16)' : 'rgba(255,130,120,0.12)';
    for (let i = 0; i < 6; i++) {
      const cx = L + ((hash(i + 40) * (R - L) + this.t * 6 * (0.5 + hash(i))) % (R - L + 200)) - 100, cy = top * (0.25 + hash(i + 3) * 0.35);
      rr(ctx, cx, cy, 90 + hash(i + 8) * 120, 10 + hash(i + 2) * 8, 10); ctx.fill();
    }
  }

  private drawSurface(top: number) {
    const { ctx } = this;
    const L = -this.ox - 10, R = W + this.ox + 10;
    // sun glitter on the water
    for (let i = 0; i < 26; i++) {
      const x = W * 0.22 + (hash(i) - 0.5) * 140 * (1 + i / 26), y = 3 + i * 1.6;
      ctx.fillStyle = `rgba(255,190,130,${0.5 * Math.abs(Math.sin(this.t * 2 + i))})`;
      rr(ctx, x, y, 10 + hash(i + 5) * 22, 1.6, 1); ctx.fill();
    }
    // waterline
    ctx.beginPath(); ctx.moveTo(L, 0);
    for (let x = L; x <= R; x += 10) ctx.lineTo(x, Math.sin(x / 34 + this.t * 2) * 2.2 + Math.sin(x / 13 - this.t * 3) * 0.8);
    ctx.strokeStyle = 'rgba(255,220,200,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    if (top > -40) {
      // under the surface: the bright ceiling
      const g = ctx.createLinearGradient(0, 0, 0, 30);
      g.addColorStop(0, 'rgba(200,255,255,0.35)'); g.addColorStop(1, 'rgba(200,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(L, 0, R - L, 30);
    }
  }

  private drawRays(top: number, bot: number) {
    if (top > 120 * PPM) return;
    const { ctx } = this;
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const x = (hash(i + 20) * (W + 200) - 100) + Math.sin(this.t * 0.3 + i) * 30;
      const w = 20 + hash(i) * 40;
      const len = 900 + hash(i + 3) * 500;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      const a = 0.09 + 0.05 * Math.sin(this.t * 0.7 + i * 2);
      g.addColorStop(0, `rgba(220,255,250,${a})`); g.addColorStop(1, 'rgba(220,255,250,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w + 160, len); ctx.lineTo(x + 100, len); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    void bot;
  }

  private drawSnow(top: number) {
    if (top + this.VH < 0) return;
    const { ctx } = this;
    const span = this.VH + 40;
    for (const p of this.snow) {
      const x = -this.ox + p.x * this.VW + Math.sin(this.t * 0.5 + p.y * 20) * 6;
      let y = ((p.y * span - top * p.p - this.t * 8 * p.p) % span + span) % span + top - 20;
      if (y < 0) continue;
      ctx.fillStyle = `rgba(230,250,255,${0.18 + p.p * 0.25})`;
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, TAU); ctx.fill();
    }
  }

  // far background silhouettes (scroll at half speed): kelp towers in the kelp zone, drifting fish shadows elsewhere
  private drawParallax(top: number, bot: number) {
    const { ctx } = this;
    const par = 0.5, step = 150;
    const s0 = Math.floor((top * par) / step) - 1, s1 = Math.ceil((bot * par) / step) + 1;
    for (let k = s0; k <= s1; k++) {
      const yy = top + (k * step - top * par);
      const m = yy / PPM;
      if (m < 4 || yy < top - 200 || yy > bot + 200) continue;
      const zi = zoneAt(m);
      const x = -this.ox + hash(k * 3.1) * this.VW;
      if (ZONES[zi].decor === 'kelp') {
        ctx.strokeStyle = 'rgba(8,40,30,0.45)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, yy + 170);
        ctx.bezierCurveTo(x + Math.sin(this.t + k) * 20, yy + 90, x - 20, yy + 40, x + Math.sin(this.t * 0.8 + k) * 14, yy - 40); ctx.stroke();
      } else if (hash(k * 7.7) < 0.35) {
        // a distant school drifting by
        ctx.fillStyle = 'rgba(0,10,30,0.18)';
        const drift = ((this.t * 12 * (hash(k) < 0.5 ? 1 : -1) + x) % (this.VW + 200) + this.VW + 200) % (this.VW + 200) - this.ox - 100;
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(drift + (hash(k + i) - 0.5) * 70, yy + (hash(k + i + 9) - 0.5) * 40, 9, 3.5, 0, 0, TAU); ctx.fill(); }
      }
    }
  }

  private edge(y: number, side: number) {
    const o = side * 1000;
    const base = -14 + 30 * noise(y / 110 + o) + 8 * noise(y / 27 + o + 50);
    return y >= 0 ? base : base - Math.pow(-y, 1.25) * 1.4;
  }

  private drawWalls(top: number, bot: number) {
    const { ctx } = this;
    const y0 = Math.max(top - 40, -260), y1 = bot + 40;
    if (y1 < y0) return;
    for (const side of [0, 1]) {
      const far = side === 0 ? -this.ox - 20 : W + this.ox + 20;
      const g = ctx.createLinearGradient(0, top, 0, bot);
      for (let i = 0; i <= 4; i++) { const yy = top + (bot - top) * i / 4; g.addColorStop(i / 4, yy < 0 ? '#1a0614' : ZONES[zoneAt(yy / PPM)].wall); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(far, y0);
      for (let y = y0; y <= y1; y += 14) { const e = this.edge(y, side); ctx.lineTo(side === 0 ? e : W - e, y); }
      ctx.lineTo(far, y1); ctx.closePath(); ctx.fill();
      // rim light
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 2; ctx.stroke();
      // decorations every 70px
      const s0 = Math.floor(y0 / 70), s1 = Math.ceil(y1 / 70);
      for (let k = s0; k <= s1; k++) {
        const y = k * 70 + hash(k + side * 77) * 40;
        if (y < 8) continue;
        const e = this.edge(y, side), x = side === 0 ? e : W - e, dir = side === 0 ? 1 : -1;
        this.decor(x, y, dir, zoneAt(y / PPM), k * 2 + side);
      }
    }
  }

  private decor(x: number, y: number, dir: number, zi: number, k: number) {
    const { ctx } = this;
    const h = hash(k * 1.37);
    switch (ZONES[zi].decor) {
      case 'coral': {
        const cols = ['#ff7a8a', '#ffb347', '#c77dff', '#ff5fa2'];
        const c = cols[k % 4];
        ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineCap = 'round';
        if (h > 0.45) {
          // branching coral
          ctx.lineWidth = 4;
          for (let i = 0; i < 3; i++) {
            const a = (-0.9 + i * 0.6) * dir, len = 16 + hash(k + i) * 10;
            const ex = x + dir * 6 + Math.sin(a) * len * dir, ey = y - Math.cos(a) * len;
            ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.quadraticCurveTo(x + dir * 8, y - len * 0.3, ex, ey); ctx.stroke();
            ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, TAU); ctx.fill();
          }
        } else {
          // brain-coral dome with a sea anemone
          ctx.beginPath(); ctx.ellipse(x + dir * 6, y, 13, 9, 0, Math.PI, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.4;
          for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + dir * 6, y, 4 + i * 3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
          ctx.strokeStyle = '#ffd6a8'; ctx.lineWidth = 2;
          for (let i = 0; i < 5; i++) { const sw = Math.sin(this.t * 2 + i + k) * 3; ctx.beginPath(); ctx.moveTo(x + dir * 20, y - 2); ctx.quadraticCurveTo(x + dir * (18 + i * 2), y - 10, x + dir * (14 + i * 3) + sw, y - 16); ctx.stroke(); }
        }
        break;
      }
      case 'kelp': {
        ctx.strokeStyle = h > 0.5 ? '#2f9e5a' : '#1f7a44'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        const sw = Math.sin(this.t * 1.2 + k) * 12;
        ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.bezierCurveTo(x + dir * 30, y, x + dir * (10 + sw), y - 40, x + dir * (30 + sw), y - 80); ctx.stroke();
        ctx.fillStyle = '#3fbf6a';
        for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.ellipse(x + dir * (14 + sw * i / 4 + i * 4), y - i * 22, 7, 3, dir * 0.6, 0, TAU); ctx.fill(); }
        break;
      }
      case 'crystal': {
        const c = h > 0.5 ? '#9fb6ff' : '#d39fff';
        ctx.fillStyle = rgba(c, 0.8);
        for (let i = 0; i < 3; i++) {
          const bx = x + dir * (4 + i * 7), len = 14 + hash(k + i) * 16;
          ctx.save(); ctx.translate(bx, y - i * 4); ctx.rotate(dir * (0.5 + i * 0.25));
          ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(0, -len); ctx.lineTo(3, 0); ctx.closePath(); ctx.fill(); ctx.restore();
        }
        break;
      }
      case 'bone': {
        if (h < 0.55) break;
        ctx.strokeStyle = 'rgba(220,214,200,0.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + dir * 2, y + i * 8, 14 - i * 1.5, dir > 0 ? -1.2 : Math.PI - 0.2, dir > 0 ? 0.2 : Math.PI + 1.2); ctx.stroke(); }
        break;
      }
      case 'vent': {
        if (h < 0.45) break;
        ctx.fillStyle = '#2a0e10';
        ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x + dir * 18, y + 6); ctx.lineTo(x + dir * 14, y - 6); ctx.lineTo(x, y - 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(255,${120 + Math.sin(this.t * 4 + k) * 40},60,0.8)`;
        ctx.beginPath(); ctx.arc(x + dir * 14, y, 3, 0, TAU); ctx.fill();
        if (Math.random() < 0.04) this.bubbles(x + dir * 16, y, 1);
        break;
      }
      case 'ruin': {
        // a broken column with a lit window
        ctx.fillStyle = '#2a4a4a';
        const hgt = 30 + h * 30;
        rr(ctx, x + dir * (2 + (dir < 0 ? 16 : 0)) - (dir < 0 ? 16 : 0), y - hgt, 16, hgt + 10, 3); ctx.fill();
        ctx.fillStyle = '#3a6060'; rr(ctx, x - (dir < 0 ? 22 : 0) + (dir > 0 ? 0 : 0), y - hgt - 5, 22, 6, 2); ctx.fill();
        ctx.fillStyle = `rgba(42,224,192,${0.55 + 0.25 * Math.sin(this.t * 1.5 + k)})`;
        rr(ctx, x + dir * 10 - 3, y - hgt * 0.6, 6, 9, 3); ctx.fill();
        break;
      }
      case 'rift': {
        ctx.strokeStyle = `rgba(200,80,255,${0.35 + 0.25 * Math.sin(this.t * 2 + k)})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - dir * 4, y - 20); ctx.lineTo(x + dir * 4, y - 6); ctx.lineTo(x - dir * 2, y + 6); ctx.lineTo(x + dir * 6, y + 20); ctx.stroke();
        break;
      }
    }
  }

  private drawWallGlow(top: number, bot: number) {
    const s0 = Math.floor(top / 70), s1 = Math.ceil(bot / 70);
    for (let k = s0; k <= s1; k++) for (const side of [0, 1]) {
      const y = k * 70 + hash(k + side * 77) * 40;
      const zi = zoneAt(y / PPM), d = ZONES[zi].decor;
      const h = hash((k * 2 + side) * 1.37);
      const e = this.edge(y, side), x = side === 0 ? e + 10 : W - e - 10;
      if (d === 'crystal') this.glowDot(x, y - 8, h > 0.5 ? '#9fb6ff' : '#d39fff', 26, 0.22);
      if (d === 'vent' && h >= 0.45) this.glowDot(x + (side ? -4 : 4), y, '#ff6a2a', 40, 0.35);
      if (d === 'ruin') this.glowDot(x, y - 25, '#2ae0c0', 34, 0.3);
      if (d === 'rift') this.glowDot(x - (side ? -4 : 4), y, '#c050ff', 30, 0.18);
    }
  }

  glowDot(x: number, y: number, color: string, r: number, a: number) {
    const { ctx } = this;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  drawChest(c: Chest, sc: number, x = c.x, y = c.y + Math.sin(c.phase * 1.5) * 3) {
    const { ctx } = this;
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.rotate(Math.sin(c.phase) * 0.06);
    if (sc === 1) { this.glowDot(0, 0, c.gold ? '#ffd34d' : '#ffb35a', 40, 0.3); }
    const wood = c.gold ? ['#ffe27a', '#d99a1a'] : ['#b8743a', '#6e3e1c'];
    const g = ctx.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, wood[0]); g.addColorStop(1, wood[1]);
    ctx.fillStyle = g; rr(ctx, -18, -4, 36, 18, 5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-18, -2); ctx.quadraticCurveTo(-18, -16, 0, -16); ctx.quadraticCurveTo(18, -16, 18, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.gold ? '#fff6c9' : '#ffd166';
    rr(ctx, -19, -4, 38, 3.5, 2); ctx.fill();
    rr(ctx, -4, -6, 8, 9, 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-12, 3, 1.5, 9); ctx.fillRect(11, 3, 1.5, 9);
    ctx.restore();
  }

  private drawLine(hook: { x: number; y: number }, cast: Cast | null) {
    const { ctx } = this;
    const tip = this.rodTip();
    ctx.strokeStyle = 'rgba(255,240,220,0.75)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    const midx = (tip.x + hook.x) / 2 + (cast ? Math.sin(this.t * 2) * 6 : 0);
    ctx.quadraticCurveTo(midx, Math.min(hook.y, 0) + (hook.y - tip.y) * 0.5, hook.x, hook.y - 8);
    ctx.stroke();
    // catches dangling under the hook
    // every catch hangs by its mouth from the hook, fanned out a little and swaying
    if (cast) {
      const n = cast.caught.length;
      const hx = hook.x - 4, hy = hook.y + 6; // the bend of the hook
      const swing = cast.phase === 'reel' ? 0.18 : 0.08;
      cast.caught.forEach((c, i) => {
        const fan = n > 1 ? ((i / (n - 1)) - 0.5) * Math.min(1.1, 0.16 * n) : 0;
        const ang = fan + Math.sin(this.t * 2.4 + i * 1.7) * swing + Math.sin(this.t * 7 + i) * 0.04;
        ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
        if (c.kind === 'fish') {
          const s = Math.min(1, 0.75 * Math.min(1, 46 / c.sp.len) + 0.2);
          ctx.rotate(-Math.PI / 2); // head up, body hanging down
          drawFish(ctx, c.sp, -c.sp.len * s * 0.44, 0, 1, this.t * 4 + i, s, false);
        } else {
          ctx.strokeStyle = 'rgba(255,240,220,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke();
          this.drawChest(c.chest, 0.6, 0, 18);
        }
        ctx.restore();
      });
    }
    // hook
    ctx.save(); ctx.translate(hook.x, hook.y);
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 2); ctx.arc(-5, 2, 5, 0, Math.PI * 0.95); ctx.stroke();
    ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(0, -11, 3.2, 0, TAU); ctx.fill();
    if (cast && cast.shields > 0) {
      // one solid bubble fixed to the hook, plus a looser, wobbling outer bubble for each extra shield
      const blink = cast.invuln > 0 ? 0.35 + 0.65 * Math.abs(Math.sin(this.t * 18)) : 1;
      ctx.strokeStyle = `rgba(160,240,255,${(0.6 + 0.15 * Math.sin(this.t * 5)) * blink})`; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, -2, 17, 0, TAU); ctx.stroke();
      ctx.fillStyle = `rgba(160,240,255,${0.08 * blink})`; ctx.fill();
      for (let i = 1; i < cast.shields; i++) {
        const r = 17 + i * 7, w = this.t * (2.2 + i * 0.7) + i * 2;
        const sx = Math.sin(w * 0.8) * (2 + i), sy = Math.cos(w * 0.6) * (1.5 + i);
        ctx.strokeStyle = `rgba(190,250,255,${(0.42 - i * 0.07) * blink})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(sx, -2 + sy, r * (1 + Math.sin(w) * 0.07), r * (1 - Math.sin(w) * 0.07), Math.sin(w * 0.5) * 0.4, 0, TAU); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${0.5 * blink})`; ctx.beginPath(); ctx.arc(sx - r * 0.5, -2 + sy - r * 0.55, 1.8, 0, TAU); ctx.fill();
      }
    } else if (cast && cast.invuln > 0) {
      ctx.strokeStyle = `rgba(160,240,255,${0.5 * Math.abs(Math.sin(this.t * 18))})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, -2, 17, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  rodTip() { return { x: W / 2 + 54, y: -54 + Math.sin(this.t * 1.3) * 2 }; }

  private drawBoat() {
    const { ctx } = this;
    const bay = this.ocean === 1;
    const lvl = bay ? 4 : this.boatLevel; // in the Bay you're always on the superyacht
    const bx = W / 2, by = Math.sin(this.t * 1.3) * 2;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(this.t * 1.1) * 0.025);
    const len = bay ? 140 + this.boatLevel * 5 : [70, 82, 96, 108, 122, 134][lvl];
    const hullCols = bay ? ['#fffaf0', '#b8964a'] : [['#7a4a2a', '#3e2414'], ['#d8584a', '#7a1e24'], ['#2a6f8a', '#123a4e'], ['#2a2440', '#120e22'], ['#f2efe8', '#8a8a96'], ['#1e3a5a', '#0a1428']][lvl];
    if (bay) {
      // upper deck and a gold stripe: the superyacht
      ctx.fillStyle = '#f4f0e6'; rr(ctx, -len * 0.4, -44, len * 0.5, 16, 7); ctx.fill();
      ctx.fillStyle = '#2a3a5a'; rr(ctx, -len * 0.36, -40, len * 0.42, 6, 3); ctx.fill();
      ctx.fillStyle = '#ffd34d'; rr(ctx, -len * 0.05, -54, 4, 12, 2); ctx.fill();
    }
    // reflection
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 6, len * 0.55, 6, 0, 0, TAU); ctx.fill();
    // cabin for bigger boats
    if (lvl >= 2) {
      ctx.fillStyle = lvl === 5 ? '#c8e8f0' : lvl === 4 ? '#d9d5cc' : '#e8dcc8';
      rr(ctx, -len * 0.42, -30, len * 0.36, 22, 6); ctx.fill();
      ctx.fillStyle = '#ffcf7a';
      for (let i = 0; i < 2 + (lvl > 2 ? 1 : 0); i++) { rr(ctx, -len * 0.39 + i * 11, -25, 7, 7, 2); ctx.fill(); }
      if (lvl >= 3) { ctx.fillStyle = '#e04a5a'; rr(ctx, -len * 0.3, -40, 6, 12, 2); ctx.fill(); }
    }
    if (lvl === 1 || lvl >= 4) {
      ctx.strokeStyle = '#d8cbb0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-len * 0.1, -10); ctx.lineTo(-len * 0.1, -70); ctx.stroke();
      if (lvl === 5) { const sg = ctx.createLinearGradient(0, -68, 0, -14); sg.addColorStop(0, 'rgba(95,242,224,0.95)'); sg.addColorStop(0.5, 'rgba(160,120,255,0.9)'); sg.addColorStop(1, 'rgba(255,120,180,0.9)'); ctx.fillStyle = sg; }
      else ctx.fillStyle = lvl === 4 ? 'rgba(255,240,230,0.9)' : 'rgba(255,220,200,0.85)';
      ctx.beginPath(); ctx.moveTo(-len * 0.1 - 2, -68); ctx.quadraticCurveTo(-len * 0.45, -40, -len * 0.1 - 2, -14); ctx.closePath(); ctx.fill();
    }
    // hull
    const g = ctx.createLinearGradient(0, -12, 0, 10); g.addColorStop(0, hullCols[0]); g.addColorStop(1, hullCols[1]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-len / 2, -12); ctx.lineTo(len / 2 + 6, -14);
    ctx.quadraticCurveTo(len / 2, 6, len / 2 - 14, 8); ctx.lineTo(-len / 2 + 10, 8); ctx.quadraticCurveTo(-len / 2 - 2, 4, -len / 2, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = bay ? '#ffd34d' : 'rgba(255,255,255,0.18)'; rr(ctx, -len / 2, bay ? -4 : -13, len + 6, 3, 2); ctx.fill();
    // stern lantern
    ctx.fillStyle = '#3a2a20'; ctx.fillRect(-len / 2 + 4, -30, 2, 18);
    ctx.fillStyle = '#ffcf6a'; ctx.beginPath(); ctx.arc(-len / 2 + 5, -32, 4, 0, TAU); ctx.fill();
    this.glowDot(-len / 2 + 5, -32, '#ffb34a', 30, 0.5);
    // the fisher: rounded figure in a hooded coat
    const fx = 22;
    ctx.fillStyle = '#ff5a5f';
    rr(ctx, fx - 9, -34, 18, 22, 8); ctx.fill();
    ctx.fillStyle = '#ffd7b5'; ctx.beginPath(); ctx.arc(fx + 1, -40, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d23a48'; ctx.beginPath(); ctx.arc(fx, -42, 8.5, Math.PI * 0.95, Math.PI * 2.1); ctx.fill();
    ctx.fillStyle = '#2a1a2a'; ctx.beginPath(); ctx.arc(fx + 4, -40, 1.2, 0, TAU); ctx.fill();
    // rod: colour and finish change with the rod tier
    const rodCol = ['#6a4a24', '#c8d0d8', '#1a1a22', '#a8b4c4', '#f2e8ff', '#ffd34d'][this.rodLevel] ?? '#2a1a14';
    ctx.strokeStyle = rodCol; ctx.lineWidth = 2.2 + this.rodLevel * 0.15; ctx.lineCap = 'round';
    if (this.rodLevel >= 4) this.glowDot(W / 2 + 54 - bx, -54 - by, this.rodLevel === 5 ? '#ffd34d' : '#e0c8ff', 16, 0.6);
    ctx.beginPath(); ctx.moveTo(fx + 4, -24); ctx.quadraticCurveTo(fx + 20, -48, W / 2 + 54 - bx, -54 - by); ctx.stroke();
    ctx.restore();
  }

  private drawFx(dt: number, glow: boolean) {
    const { ctx } = this;
    if (!glow) {
      for (const f of this.fx) {
        f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.kind === 'spark') { f.vx *= 0.94; f.vy *= 0.94; }
        if (f.kind === 'splash') { f.vy += 420 * dt; }
        if (f.kind === 'bubble' && f.y < 0) f.t = f.life;
      }
      this.fx = this.fx.filter(f => f.t < f.life);
    }
    for (const f of this.fx) {
      const k = 1 - f.t / f.life;
      if (glow) {
        if (f.kind === 'spark') this.glowDot(f.x, f.y, f.color, f.size * 4, 0.7 * k);
        continue;
      }
      if (f.kind === 'text') {
        ctx.font = `800 ${f.size}px ui-rounded, "Segoe UI", system-ui, sans-serif`; ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(10,10,30,${0.5 * k})`; ctx.fillText(f.text!, f.x + 1, f.y + 2);
        ctx.fillStyle = rgba(f.color, Math.min(1, k * 1.6)); ctx.fillText(f.text!, f.x, f.y);
      } else if (f.kind === 'ring') {
        ctx.strokeStyle = rgba(f.color, k); ctx.lineWidth = 3 * k;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1.4 - k * 0.8), 0, TAU); ctx.stroke();
      } else if (f.kind === 'bubble') {
        ctx.strokeStyle = `rgba(230,250,255,${0.6 * k})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(f.x + Math.sin(f.t * 8) * 2, f.y, f.size, 0, TAU); ctx.stroke();
      } else if (f.kind === 'splash' || f.kind === 'spark') {
        ctx.fillStyle = rgba(f.color, k); ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, TAU); ctx.fill();
      }
    }
  }

  // the Sunken City floor at the very bottom of the longest line
  private drawFloor() {
    const { ctx } = this;
    const L = -this.ox - 20, R = W + this.ox + 20, y = FLOOR + 14;
    ctx.fillStyle = '#0c2a2a';
    ctx.beginPath(); ctx.moveTo(L, y + 400);
    for (let x = L; x <= R; x += 16) ctx.lineTo(x, y + Math.sin(x / 40) * 4 + noise(x / 60) * 8);
    ctx.lineTo(R, y + 400); ctx.closePath(); ctx.fill();
    // towers of the city
    for (let i = 0; i < 9; i++) {
      const tx = -60 + i * 70 + hash(i) * 30, th = 60 + hash(i + 3) * 120, tw = 26 + hash(i + 6) * 20;
      ctx.fillStyle = '#123a3a'; rr(ctx, tx, y - th, tw, th + 10, 6); ctx.fill();
      ctx.beginPath(); ctx.arc(tx + tw / 2, y - th, tw / 2, Math.PI, 0); ctx.fill();
      for (let j = 0; j < 3; j++) if (hash(i * 7 + j) > 0.35) {
        ctx.fillStyle = `rgba(42,224,192,${0.4 + 0.3 * Math.sin(this.t * 1.2 + i + j)})`;
        rr(ctx, tx + tw / 2 - 3, y - th + 14 + j * 22, 6, 10, 3); ctx.fill();
      }
    }
  }

  // metre marks on the left edge so you always know how deep you are
  private bossHud(f: Fish) {
    const { ctx } = this;
    const y = f.y - f.sp.len * 0.42 - 18;
    ctx.font = '900 11px ui-rounded, "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,0,10,0.55)'; rr(ctx, f.x - 62, y - 11, 124, 18, 9); ctx.fill();
    ctx.fillStyle = '#ffd6dc'; ctx.fillText(`♛ ${f.sp.name.toUpperCase()}`, f.x, y + 2);
  }

  // tug-of-war meter for a boss fight, in screen space
  private drawFight(cast: Cast) {
    const fg = cast.fight!, { ctx } = this;
    const w = Math.min(320, this.VW - 40), x = (this.VW - w) / 2, y = this.VW > this.VH ? 104 : 96;
    const k = Math.min(1, fg.got / fg.need), tk = Math.max(0, fg.time / fg.max);
    ctx.fillStyle = 'rgba(20,4,16,0.75)'; rr(ctx, x - 10, y - 26, w + 20, 62, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,77,109,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = '900 14px ui-rounded, "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.fillText(`♛ ${fg.f.sp.name}`, this.VW / 2, y - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, x, y, w, 14, 7); ctx.fill();
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#5ff2e0'); g.addColorStop(1, '#ffd166');
    ctx.fillStyle = g; rr(ctx, x, y, Math.max(14, w * k), 14, 7); ctx.fill();
    ctx.fillStyle = tk < 0.3 ? '#ff4d6d' : 'rgba(255,214,220,0.8)'; rr(ctx, x, y + 19, w * tk, 8, 4); ctx.fill();
  }

  // shifting sunlight patterns near the surface
  private drawCaustics(top: number) {
    if (top > 90 * PPM) return;
    const { ctx } = this;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const y0 = top + ((i * 97 + this.t * 6) % (this.VH + 100)) - 50;
      if (y0 < 4) continue;
      const fade = Math.max(0, 1 - y0 / (90 * PPM));
      ctx.strokeStyle = `rgba(200,255,250,${0.07 * fade})`;
      ctx.beginPath();
      for (let x = -this.ox; x <= W + this.ox; x += 18) {
        const yy = y0 + Math.sin(x / 37 + this.t * 1.3 + i) * 7 + Math.sin(x / 13 - this.t * 2 + i * 2) * 3;
        if (x === -this.ox) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawRuler(top: number, cast: Cast) {
    const { ctx } = this;
    const step = 50 * PPM;
    ctx.font = '800 10px ui-rounded, "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'left';
    for (let y = Math.ceil(top / step) * step; y < top + this.VH; y += step) {
      if (y <= 0) continue;
      const sy = y - top, m = y / PPM;
      const atLimit = Math.abs(y - cast.maxY) < 1;
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(6, sy, 10, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillText(`${m} m`, 20, sy + 4);
      void atLimit;
    }
    // the end of the line
    const ly = cast.maxY - top;
    if (ly > 0 && ly < this.VH) {
      ctx.strokeStyle = 'rgba(95,242,224,0.5)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(this.ox, ly + 10); ctx.lineTo(this.ox + W, ly + 10); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(95,242,224,0.85)'; ctx.textAlign = 'right'; ctx.fillText('line ends', this.ox + W - 6, ly + 24);
    }
  }

  private drawSonar(cast: Cast, top: number, bot: number, level: number) {
    const { ctx } = this;
    type T = { x: number; y: number; icon: string; color: string; worth: number };
    const targets: T[] = [];
    for (const c of cast.chests) if (!c.caught) targets.push({ x: c.x, y: c.y, icon: '◆', color: c.gold ? '#ffd34d' : '#ffb35a', worth: c.value });
    if (level >= 2) for (const f of cast.fish) if (!f.caught && f.sp.legendary) targets.push({ x: f.x, y: f.y, icon: '★', color: '#ff9aff', worth: f.sp.value });
    for (const f of cast.fish) if (!f.caught && f.sp.boss && !cast.beaten(f)) targets.push({ x: f.x, y: f.y, icon: '♛', color: '#ff4d6d', worth: f.sp.value });
    // Off-screen markers sit in a row at the top or bottom edge. Only the 3 most valuable show on each
    // edge, spread apart so they never overlap, each with the depth it sits at.
    for (const above of [true, false]) {
      const group = targets.filter(t => (above ? t.y < top + 30 : t.y > bot - 30)).sort((a, b) => b.worth - a.worth).slice(0, 3);
      group.sort((a, b) => a.x - b.x);
      const gap = 60, minX = 28, maxX = this.VW - 28;
      const xs = group.map(t => Math.max(minX, Math.min(maxX, t.x + this.ox)));
      for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
      const over = xs.length ? xs[xs.length - 1] - maxX : 0;
      if (over > 0) for (let i = 0; i < xs.length; i++) xs[i] -= over;
      group.forEach((tg, i) => {
        const x = xs[i], y = above ? 112 : this.VH - 178; // clear of the top bar, and of the hint and reel button
        const pulse = 0.6 + 0.4 * Math.sin(this.t * 5 + i);
        ctx.fillStyle = 'rgba(8,4,18,0.6)'; ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(tg.color, 0.25 * pulse); ctx.fill();
        ctx.strokeStyle = rgba(tg.color, 0.95); ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = tg.color;
        ctx.beginPath();
        if (above) { ctx.moveTo(x, y - 34); ctx.lineTo(x - 9, y - 25); ctx.lineTo(x + 9, y - 25); }
        else { ctx.moveTo(x, y + 34); ctx.lineTo(x - 9, y + 25); ctx.lineTo(x + 9, y + 25); }
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.font = '800 15px ui-rounded, "Segoe UI", system-ui, sans-serif'; ctx.fillText(tg.icon, x, y - 3);
        ctx.fillStyle = '#ffffff'; ctx.font = '900 11px ui-rounded, "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`${Math.round(tg.y / PPM)} m`, x, y + 13);
      });
    }
  }

  /** catch count and depth right beside the hook, so you never have to look away from it */
  private drawReadout(cast: Cast) {
    const { ctx } = this;
    const big = this.VW > 640; // desktop and wide screens get a larger readout
    const hx = cast.hook.x + this.ox, hy = cast.hook.y - this.camY;
    const used = cast.used, cap = cast.cap;
    const fs = big ? 22 : 15, fs2 = big ? 14 : 11;
    const t1 = `🐟 ${used}/${cap}`, t2 = `${Math.round(cast.depthM)} m`;
    ctx.font = `900 ${fs}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
    const w = Math.max(ctx.measureText(t1).width, 40) + (big ? 26 : 18), h = fs + fs2 + (big ? 16 : 11);
    // sit on the side away from a nearby boss, otherwise on the roomier side of the column
    const boss = cast.fish.find(f => f.sp.boss && !f.caught && Math.abs(f.y - cast.hook.y) < 160);
    const right = boss ? boss.x < cast.hook.x : cast.hook.x < W * 0.6;
    const x = right ? hx + (big ? 36 : 28) : hx - (big ? 36 : 28) - w;
    const y = Math.max(60, Math.min(this.VH - 150, hy - h / 2 - 6));
    ctx.globalAlpha = cast.fight ? 0.35 : 1;
    ctx.fillStyle = 'rgba(10,4,20,0.62)'; rr(ctx, x, y, w, h, 12); ctx.fill();
    const col = used >= cap ? '#ff8aa0' : used >= cap - 1 ? '#ffd166' : '#ffffff';
    ctx.strokeStyle = used >= cap - 1 ? rgba(used >= cap ? '#ff4d6d' : '#ffd166', 0.7) : 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = col;
    ctx.fillText(t1, x + w / 2, y + fs + (big ? 4 : 2));
    ctx.font = `800 ${fs2}px ui-rounded, "Segoe UI", system-ui, sans-serif`; ctx.fillStyle = '#9fe8ff';
    ctx.fillText(t2, x + w / 2, y + fs + fs2 + (big ? 9 : 6));
    ctx.globalAlpha = 1;
  }

  private drawVignette() {
    const { ctx } = this;
    const g = ctx.createRadialGradient(this.VW / 2, this.VH / 2, Math.min(this.VW, this.VH) * 0.35, this.VW / 2, this.VH / 2, Math.max(this.VW, this.VH) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,10,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.VW, this.VH);
  }

  boatName() { return BOATS[this.boatLevel]; }
}

// ---------- creatures ----------
export function drawFish(ctx: Ctx, sp: Species, x: number, y: number, dir: number, phase: number, scale: number, glowOnly: boolean) {
  const L = sp.len;
  ctx.save();
  ctx.translate(x, y);
  if (sp.shape === 'jelly') ctx.scale(scale, scale); else ctx.scale(dir * scale, scale);
  if (glowOnly) { glowBits(ctx, sp, L, phase); ctx.restore(); return; }
  if (sp.boss) {
    const pulse = 0.3 + 0.12 * Math.sin(phase * 2);
    const a = ctx.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.85);
    a.addColorStop(0, rgba('#ff2a4a', pulse)); a.addColorStop(1, rgba('#ff2a4a', 0));
    ctx.fillStyle = a; ctx.fillRect(-L, -L, L * 2, L * 2);
  }
  if (sp.legendary) {
    const a = ctx.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.9);
    a.addColorStop(0, rgba(sp.accent, 0.4)); a.addColorStop(1, rgba(sp.accent, 0));
    ctx.fillStyle = a; ctx.fillRect(-L, -L, L * 2, L * 2);
    for (let i = 0; i < 5; i++) {
      const ang = phase * 0.6 + i * TAU / 5, rx = Math.cos(ang) * L * 0.62, ry = Math.sin(ang) * L * 0.36;
      ctx.fillStyle = rgba('#fff6c9', 0.5 + 0.5 * Math.sin(phase * 3 + i));
      star(ctx, rx, ry, 3.2);
    }
  }
  const body = ctx.createLinearGradient(0, -L * 0.3, 0, L * 0.3);
  body.addColorStop(0, sp.top); body.addColorStop(1, sp.belly);
  const wag = Math.sin(phase * 2.2);
  switch (sp.shape) {
    case 'fish': fishBody(ctx, sp, L, body, wag); break;
    case 'round': roundBody(ctx, sp, L, body, wag); break;
    case 'eel': eelBody(ctx, sp, L, phase); break;
    case 'ray': rayBody(ctx, sp, L, body, phase); break;
    case 'angler': anglerBody(ctx, sp, L, body, wag, phase); break;
    case 'squid': squidBody(ctx, sp, L, body, phase); break;
    case 'shark': sharkBody(ctx, sp, L, body, wag); break;
    case 'jelly': jellyBody(ctx, sp, L, phase); break;
  }
  if (sp.boss) {
    // a crown and an angry brow so it reads as the boss at a glance
    const hy = sp.shape === 'eel' ? -L * 0.09 : sp.shape === 'shark' ? -L * 0.16 : sp.shape === 'squid' ? -L * 0.2 : -L * 0.36;
    const hx = sp.shape === 'eel' ? L * 0.4 : sp.shape === 'squid' ? L * 0.2 : L * 0.12;
    ctx.save(); ctx.translate(hx, hy - 4);
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-11, -9); ctx.lineTo(-5, -4); ctx.lineTo(0, -12); ctx.lineTo(5, -4); ctx.lineTo(11, -9); ctx.lineTo(11, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(0, -4, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rad = i % 2 ? r * 0.4 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  ctx.closePath(); ctx.fill();
}

function eye(ctx: Ctx, x: number, y: number, r: number, glow?: string) {
  ctx.fillStyle = glow ? glow : '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#10121e'; ctx.beginPath(); ctx.arc(x + r * 0.2, y, r * 0.6, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(x + r * 0.4, y - r * 0.35, r * 0.25, 0, TAU); ctx.fill();
}

function outline(ctx: Ctx, sp: Species) {
  if (sp.legendary) { ctx.strokeStyle = 'rgba(255,240,180,0.9)'; ctx.lineWidth = 1.6; ctx.stroke(); }
}

function fishBody(ctx: Ctx, sp: Species, L: number, body: CanvasGradient, wag: number) {
  const h = L * 0.17;
  // tail
  ctx.fillStyle = sp.accent;
  ctx.beginPath(); ctx.moveTo(-L * 0.3, 0);
  ctx.quadraticCurveTo(-L * 0.45, -h * 0.3 + wag * 2, -L * 0.56, -h * 1.05 + wag * 3);
  ctx.quadraticCurveTo(-L * 0.46, wag * 2, -L * 0.56, h * 1.05 + wag * 3);
  ctx.quadraticCurveTo(-L * 0.45, h * 0.3 + wag * 2, -L * 0.3, 0); ctx.fill();
  // dorsal
  ctx.beginPath(); ctx.moveTo(L * 0.1, -h * 0.9); ctx.quadraticCurveTo(-L * 0.05, -h * 1.9, -L * 0.2, -h * 0.7); ctx.closePath(); ctx.fill();
  // body
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(L * 0.5, 0);
  ctx.bezierCurveTo(L * 0.38, -h * 1.15, -L * 0.18, -h * 1.15, -L * 0.36, 0);
  ctx.bezierCurveTo(-L * 0.18, h * 1.1, L * 0.38, h * 1.1, L * 0.5, 0); ctx.closePath(); ctx.fill();
  outline(ctx, sp);
  if (sp.stripes) {
    ctx.save(); ctx.clip();
    ctx.fillStyle = sp.accent;
    for (let i = 0; i < sp.stripes; i++) { const sx = L * 0.22 - i * L * 0.2; rr(ctx, sx - 2.5, -h * 1.2, 5, h * 2.4, 2.5); ctx.fill(); }
    ctx.restore();
  }
  // shine + fin + eye
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(L * 0.08, -h * 0.45, L * 0.22, h * 0.22, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba(sp.accent, 0.85); ctx.beginPath(); ctx.ellipse(L * 0.06, h * 0.3, L * 0.09, h * 0.28, 0.5 + wag * 0.2, 0, TAU); ctx.fill();
  eye(ctx, L * 0.3, -h * 0.18, Math.max(2.2, L * 0.055));
}

function roundBody(ctx: Ctx, sp: Species, L: number, body: CanvasGradient, wag: number) {
  const r = L * 0.39;
  ctx.fillStyle = sp.accent;
  ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(-r * 1.35, -r * 0.5 + wag * 2); ctx.lineTo(-r * 1.35, r * 0.5 + wag * 2); ctx.closePath(); ctx.fill();
  // spines
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r); ctx.lineTo(Math.cos(a) * r * 1.22, Math.sin(a) * r * 1.22); ctx.lineTo(Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r); ctx.fill(); }
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  outline(ctx, sp);
  if (sp.id === 'starspawn') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc((hash(i) - 0.5) * r * 1.4, (hash(i + 4) - 0.5) * r * 1.4, 0.8 + hash(i + 9), 0, TAU); ctx.fill(); }
  } else {
    ctx.fillStyle = rgba(sp.accent, 0.5);
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-r * 0.4 + i * r * 0.22, -r * 0.45 + (i % 2) * 6, 2, 0, TAU); ctx.fill(); }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(-r * 0.1, -r * 0.45, r * 0.5, r * 0.2, 0, 0, TAU); ctx.fill();
  // mouth
  ctx.strokeStyle = sp.id === 'gulper' ? '#ff9ab8' : 'rgba(60,30,10,0.7)'; ctx.lineWidth = sp.id === 'gulper' ? 3 : 1.6;
  ctx.beginPath(); ctx.arc(r * 0.72, r * 0.15, r * (sp.id === 'gulper' ? 0.32 : 0.14), Math.PI * 0.6, Math.PI * 1.4); ctx.stroke();
  eye(ctx, r * 0.42, -r * 0.25, Math.max(2.5, r * 0.2));
}

function eelBody(ctx: Ctx, sp: Species, L: number, phase: number) {
  const n = 16, pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const x = L * 0.5 - (i / n) * L; pts.push([x, Math.sin(phase * 2 - i * 0.55) * L * 0.06 * (i / n + 0.2)]); }
  const thick = (i: number) => L * 0.075 * (1 - (i / n) * 0.85);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - thick(i)) : ctx.moveTo(x, y - thick(i))));
  for (let i = n; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + thick(i));
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -L * 0.08, 0, L * 0.08); g.addColorStop(0, sp.top); g.addColorStop(1, sp.belly);
  ctx.fillStyle = g; ctx.fill(); outline(ctx, sp);
  ctx.strokeStyle = sp.accent; ctx.lineWidth = 1.6; ctx.beginPath();
  pts.forEach(([x, y], i) => { if (i > 1 && i < n - 1) (i === 2 ? ctx.moveTo(x, y - thick(i) * 0.4) : ctx.lineTo(x, y - thick(i) * 0.4)); }); ctx.stroke();
  eye(ctx, L * 0.42, pts[0][1] - 1, Math.max(2, L * 0.025));
}

function rayBody(ctx: Ctx, sp: Species, L: number, body: CanvasGradient, phase: number) {
  const f = Math.sin(phase * 1.4) * 0.35;
  ctx.strokeStyle = sp.accent; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-L * 0.25, 0); ctx.quadraticCurveTo(-L * 0.5, Math.sin(phase) * 8, -L * 0.72, Math.sin(phase + 1) * 6); ctx.stroke();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(L * 0.32, 0);
  ctx.quadraticCurveTo(L * 0.15, -L * 0.18, -L * 0.05, -L * 0.42 * (1 - f));
  ctx.quadraticCurveTo(-L * 0.12, -L * 0.15, -L * 0.28, 0);
  ctx.quadraticCurveTo(-L * 0.12, L * 0.15, -L * 0.05, L * 0.42 * (1 + f));
  ctx.quadraticCurveTo(L * 0.15, L * 0.18, L * 0.32, 0); ctx.closePath(); ctx.fill(); outline(ctx, sp);
  ctx.fillStyle = rgba(sp.accent, 0.6);
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.12, L * 0.05, 0, 0, TAU); ctx.fill();
  if (sp.legendary) { ctx.strokeStyle = rgba(sp.accent, 0.8); ctx.lineWidth = 1.4; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-L * 0.2, s * L * 0.3, -L * 0.05, s * L * 0.4 * (1 + s * f)); ctx.stroke(); } }
  eye(ctx, L * 0.22, -L * 0.04, Math.max(2, L * 0.03));
  eye(ctx, L * 0.22, L * 0.04, Math.max(2, L * 0.03));
}

function anglerBody(ctx: Ctx, sp: Species, L: number, body: CanvasGradient, wag: number, phase: number) {
  const rx = L * 0.42, ry = L * 0.3;
  ctx.fillStyle = sp.accent;
  ctx.beginPath(); ctx.moveTo(-rx * 0.8, 0); ctx.lineTo(-rx * 1.3, -ry * 0.6 + wag * 3); ctx.lineTo(-rx * 1.3, ry * 0.6 + wag * 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill(); outline(ctx, sp);
  // jaw
  ctx.fillStyle = '#0a0612';
  ctx.beginPath(); ctx.moveTo(rx * 1.02, -ry * 0.05); ctx.quadraticCurveTo(rx * 0.4, ry * 0.15, rx * 0.25, ry * 0.55); ctx.quadraticCurveTo(rx * 0.9, ry * 0.75, rx * 1.05, ry * 0.25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f0e8';
  for (let i = 0; i < 6; i++) { const tx = rx * (0.4 + i * 0.11), ty = ry * (0.4 - i * 0.07); ctx.beginPath(); ctx.moveTo(tx - 2, ty); ctx.lineTo(tx, ty - 5); ctx.lineTo(tx + 2, ty); ctx.fill(); }
  // lure
  const lx = rx * 1.25 + Math.sin(phase) * 3, ly = -ry * 1.35 + Math.cos(phase * 0.8) * 3;
  ctx.strokeStyle = sp.belly; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(rx * 0.1, -ry * 0.9); ctx.quadraticCurveTo(rx * 0.6, -ry * 1.9, lx, ly); ctx.stroke();
  ctx.fillStyle = sp.glow || sp.accent; ctx.beginPath(); ctx.arc(lx, ly, 3.5 + L * 0.02, 0, TAU); ctx.fill();
  eye(ctx, rx * 0.55, -ry * 0.35, Math.max(2, L * 0.035), sp.glow);
}

function squidBody(ctx: Ctx, sp: Species, L: number, body: CanvasGradient, phase: number) {
  // mantle points forward (+x), tentacles trail behind
  ctx.globalAlpha = sp.id === 'glasssquid' ? 0.78 : 1;
  ctx.strokeStyle = sp.accent; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const oy = (i - 2) * 3;
    ctx.beginPath(); ctx.moveTo(-L * 0.1, oy);
    ctx.quadraticCurveTo(-L * 0.35, oy + Math.sin(phase * 2 + i) * 6, -L * 0.55 - (i % 2) * 6, oy * 1.8 + Math.sin(phase * 2 + i + 1) * 8); ctx.stroke();
  }
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(L * 0.5, 0); ctx.quadraticCurveTo(L * 0.3, -L * 0.17, -L * 0.12, -L * 0.12); ctx.quadraticCurveTo(-L * 0.2, 0, -L * 0.12, L * 0.12); ctx.quadraticCurveTo(L * 0.3, L * 0.17, L * 0.5, 0); ctx.closePath(); ctx.fill();
  outline(ctx, sp);
  ctx.fillStyle = rgba(sp.accent, 0.7);
  ctx.beginPath(); ctx.moveTo(L * 0.5, 0); ctx.lineTo(L * 0.34, -L * 0.2); ctx.lineTo(L * 0.3, 0); ctx.lineTo(L * 0.34, L * 0.2); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  eye(ctx, -L * 0.06, -L * 0.03, Math.max(2.2, L * 0.05), sp.glow);
}

function sharkBody(ctx: Ctx, sp: Species, L: number, body: CanvasGradient, wag: number) {
  const h = L * 0.13;
  ctx.fillStyle = sp.top;
  // crescent tail
  ctx.beginPath(); ctx.moveTo(-L * 0.38, 0);
  ctx.quadraticCurveTo(-L * 0.48, -h * 0.8, -L * 0.56, -h * 2 + wag * 3);
  ctx.quadraticCurveTo(-L * 0.5, -h * 0.2, -L * 0.52, h * 1.3 + wag * 2);
  ctx.quadraticCurveTo(-L * 0.46, h * 0.4, -L * 0.38, 0); ctx.fill();
  // dorsal fin
  ctx.beginPath(); ctx.moveTo(L * 0.08, -h * 0.9); ctx.quadraticCurveTo(-L * 0.02, -h * 2.6, -L * 0.12, -h * 2.4); ctx.quadraticCurveTo(-L * 0.08, -h * 1.4, -L * 0.14, -h * 0.85); ctx.closePath(); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(L * 0.52, h * 0.1);
  ctx.quadraticCurveTo(L * 0.42, -h * 1.15, L * 0.1, -h * 1.05);
  ctx.quadraticCurveTo(-L * 0.25, -h * 0.9, -L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.2, h * 0.95, L * 0.15, h);
  ctx.quadraticCurveTo(L * 0.45, h * 0.8, L * 0.52, h * 0.1); ctx.closePath(); ctx.fill(); outline(ctx, sp);
  // pectoral fin
  ctx.fillStyle = sp.top;
  ctx.beginPath(); ctx.moveTo(L * 0.16, h * 0.6); ctx.quadraticCurveTo(L * 0.05, h * 2, -L * 0.04, h * 2.1); ctx.quadraticCurveTo(L * 0.02, h * 1.1, L * 0.02, h * 0.7); ctx.closePath(); ctx.fill();
  // gills
  ctx.strokeStyle = rgba(sp.accent, 0.8); ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(L * (0.27 - i * 0.04), -h * 0.4); ctx.quadraticCurveTo(L * (0.25 - i * 0.04), 0, L * (0.27 - i * 0.04), h * 0.4); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(L * 0.5, h * 0.3); ctx.quadraticCurveTo(L * 0.42, h * 0.55, L * 0.34, h * 0.45); ctx.stroke();
  eye(ctx, L * 0.38, -h * 0.35, Math.max(2, L * 0.025), sp.glow && sp.id !== 'ghostshark' ? sp.glow : undefined);
}

function jellyBody(ctx: Ctx, sp: Species, L: number, phase: number) {
  const p = Math.sin(phase * 2) * 0.12;
  const w = L * 0.5 * (1 + p), h = L * 0.42 * (1 - p);
  ctx.strokeStyle = rgba(sp.accent, 0.75); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const x0 = -w * 0.7 + i * w * 0.35;
    ctx.beginPath(); ctx.moveTo(x0, 0);
    ctx.bezierCurveTo(x0 + Math.sin(phase * 2 + i) * 5, L * 0.35, x0 - Math.sin(phase * 2 + i) * 6, L * 0.6, x0 + Math.sin(phase + i) * 4, L * (0.8 + (i % 2) * 0.15)); ctx.stroke();
  }
  const g = ctx.createRadialGradient(0, -h * 0.4, 2, 0, -h * 0.2, w * 1.1);
  g.addColorStop(0, rgba(sp.belly, 0.9)); g.addColorStop(1, rgba(sp.top, 0.55));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-w, 0); ctx.bezierCurveTo(-w, -h * 1.35, w, -h * 1.35, w, 0);
  ctx.quadraticCurveTo(w * 0.5, h * 0.25, 0, 0); ctx.quadraticCurveTo(-w * 0.5, h * 0.25, -w, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-w * 0.3, -h * 0.65, w * 0.25, h * 0.15, -0.4, 0, TAU); ctx.fill();
  // warning face: two little angry eyes so kids read "avoid"
  ctx.fillStyle = 'rgba(40,10,40,0.7)';
  ctx.beginPath(); ctx.arc(-w * 0.25, -h * 0.3, 1.8, 0, TAU); ctx.arc(w * 0.25, -h * 0.3, 1.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(40,10,40,0.7)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(-w * 0.4, -h * 0.5); ctx.lineTo(-w * 0.12, -h * 0.4); ctx.moveTo(w * 0.4, -h * 0.5); ctx.lineTo(w * 0.12, -h * 0.4); ctx.stroke();
}

function glowBits(ctx: Ctx, sp: Species, L: number, phase: number) {
  const c = sp.glow!;
  const dot = (x: number, y: number, r: number, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const pulse = 0.7 + 0.3 * Math.sin(phase * 2);
  switch (sp.shape) {
    case 'angler': dot(L * 0.42 * 1.25, -L * 0.3 * 1.35, L * 0.35, 0.9 * pulse); dot(L * 0.23, -L * 0.1, 8, 0.6); break;
    case 'jelly': dot(0, -L * 0.15, L * 0.8, 0.45 * pulse); break;
    case 'eel': for (let i = 0; i < 6; i++) dot(L * 0.4 - i * L * 0.15, 0, 10, 0.5 * pulse); break;
    case 'squid': dot(L * 0.1, 0, L * 0.5, 0.35 * pulse); dot(-L * 0.06, -L * 0.03, 6, 0.8); break;
    case 'round': for (let i = 0; i < 4; i++) dot(-L * 0.2 + i * L * 0.12, -L * 0.15 + (i % 2) * 6, 7, 0.6 * pulse); dot(L * 0.17, -L * 0.1, 6, 0.8); break;
    case 'ray': dot(0, 0, L * 0.45, 0.3 * pulse); break;
    default: for (let i = 0; i < 4; i++) dot(L * 0.2 - i * L * 0.16, L * 0.06, 7, 0.55 * pulse); dot(L * 0.33, -L * 0.04, 7, 0.8);
  }
  if (sp.legendary) dot(0, 0, L * 0.7, 0.35);
}
