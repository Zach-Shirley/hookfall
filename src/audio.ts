// All sound is synthesised with Web Audio: no audio files.
// Music: an original, slow underwater groove. Bright marimba arpeggios at the surface; the deeper
// the hook goes, the darker the filter and the louder a low drone.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode, musicFilter: BiquadFilterNode, droneGain: GainNode;
const KEY = 'hookfall';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.3;
let depth = 0;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master); sfxBus.connect(verb);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0;
  musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 6000; musicFilter.Q.value = 0.7;
  musicBus.connect(musicFilter).connect(master); musicFilter.connect(verb);
  // drone: two detuned low saws through a dark filter
  droneGain = ctx.createGain(); droneGain.gain.value = 0;
  const df = ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 260;
  for (const f of [55, 55.4, 82.4]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(df); o.start(); }
  df.connect(droneGain).connect(musicBus);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}
/** metres below the surface: darkens the music */
export function setDepth(m: number) {
  depth = m;
  if (!ctx) return;
  const k = Math.min(1, m / 600);
  musicFilter.frequency.setTargetAtTime(6000 - k * 5200, ctx.currentTime, 0.4);
  droneGain.gain.setTargetAtTime(0.012 + k * 0.05, ctx.currentTime, 0.6);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// marimba: sine plus a fast-decaying fourth harmonic
function mallet(bus: AudioNode, t: number, f: number, vol: number, dur = 0.9) {
  tone(bus, t, f, vol, dur, 'sine');
  tone(bus, t, f * 3.98, vol * 0.18, dur * 0.2, 'sine');
}
function pad(t: number, f: number, vol: number, dur: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 1.004;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(g); o2.connect(g); g.connect(musicBus);
  o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
}
function noise(t: number, vol: number, dur: number, freq: number, type: BiquadFilterType = 'bandpass', bus: AudioNode = sfxBus) {
  const c = ctx!;
  const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(bus); n.start(t);
}

export type Sfx = 'cast' | 'splash' | 'bump' | 'shield' | 'bottom' | 'catch' | 'legend' | 'chest' | 'sting' | 'full' | 'sell' | 'buy' | 'deny' | 'click' | 'zone' | 'new' | 'boss' | 'bosshit' | 'bossdown' | 'daily' | 'whoosh' | 'tug';
const CATCH = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
export function sfx(kind: Sfx, n = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'cast': noise(t, 0.08, 0.35, 1800, 'highpass'); tone(sfxBus, t, 900, 0.03, 0.3, 'sine', 300); break;
    case 'splash': noise(t, 0.18, 0.5, 900); noise(t + 0.05, 0.08, 0.6, 2500); break;
    case 'bump': tone(sfxBus, t, 180, 0.2, 0.25, 'sine', 70); noise(t, 0.08, 0.15, 500); break;
    case 'shield': tone(sfxBus, t, 700, 0.08, 0.25, 'sine', 1400); tone(sfxBus, t + 0.05, 1200, 0.05, 0.2, 'sine', 2000); break;
    case 'bottom': tone(sfxBus, t, 110, 0.15, 0.5, 'triangle', 90); break;
    case 'catch': mallet(sfxBus, t, mtof(CATCH[Math.min(CATCH.length - 1, n)]), 0.12, 0.5); break;
    case 'legend': [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => mallet(sfxBus, t + i * 0.07, mtof(m), 0.11, 1.2)); break;
    case 'chest': [84, 88, 91].forEach((m, i) => mallet(sfxBus, t + i * 0.06, mtof(m), 0.1, 0.8)); noise(t, 0.05, 0.3, 6000); break;
    case 'sting': tone(sfxBus, t, 1400, 0.08, 0.15, 'square', 300); tone(sfxBus, t + 0.05, 200, 0.12, 0.3, 'sawtooth', 80); break;
    case 'full': [79, 84].forEach((m, i) => mallet(sfxBus, t + i * 0.1, mtof(m), 0.1, 0.6)); break;
    case 'sell': for (let i = 0; i < 6; i++) tone(sfxBus, t + i * 0.05, mtof(88 + (i % 3) * 3), 0.06, 0.18, 'triangle'); break;
    case 'buy': [76, 81, 88].forEach((m, i) => mallet(sfxBus, t + i * 0.06, mtof(m), 0.1, 0.5)); break;
    case 'deny': tone(sfxBus, t, 220, 0.08, 0.2, 'triangle', 160); break;
    case 'click': mallet(sfxBus, t, mtof(86), 0.06, 0.2); break;
    case 'zone': pad(t, mtof(55), 0.05, 2.2); pad(t, mtof(62), 0.04, 2.2); break;
    case 'boss': tone(sfxBus, t, 55, 0.25, 1.4, 'sawtooth', 40); tone(sfxBus, t, 82, 0.12, 1.2, 'triangle', 60); noise(t, 0.12, 1.2, 180, 'lowpass'); [62, 61, 62, 58].forEach((m, i) => tone(sfxBus, t + 0.25 + i * 0.22, mtof(m - 12), 0.08, 0.3, 'square')); break;
    case 'bosshit': tone(sfxBus, t, 130, 0.25, 0.3, 'sine', 50); noise(t, 0.14, 0.2, 700); tone(sfxBus, t + 0.02, 900, 0.05, 0.15, 'triangle', 500); break;
    case 'bossdown': noise(t, 0.2, 0.8, 300, 'lowpass'); [60, 64, 67, 72, 76, 79, 84, 88].forEach((m, i) => mallet(sfxBus, t + 0.1 + i * 0.07, mtof(m), 0.12, 1.4)); tone(sfxBus, t + 0.1, mtof(36), 0.2, 1.6, 'triangle'); break;
    case 'daily': [72, 76, 79, 84].forEach((m, i) => mallet(sfxBus, t + i * 0.09, mtof(m), 0.1, 0.9)); [84, 88, 91].forEach(m => mallet(sfxBus, t + 0.4, mtof(m), 0.06, 1.4)); break;
    case 'tug': tone(sfxBus, t, 220 + Math.random() * 60, 0.07, 0.08, 'triangle', 160); break;
    case 'whoosh': noise(t, 0.06, 0.35, 1200, 'bandpass'); break;
    case 'new': [79, 83, 86, 91].forEach((m, i) => mallet(sfxBus, t + i * 0.08, mtof(m), 0.09, 0.7)); break;
  }
}

// ---- music: 6/8 feel at 84 BPM, eighth-note steps, 4 bars per phrase ----
let timer = 0, step = 0, next = 0;
const S8 = 60 / 84 / 2;
// surface: D major colours. deep: D minor.
const BRIGHT = [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 67]];
const DARK = [[62, 65, 69, 72], [58, 62, 65, 69], [55, 58, 62, 65], [57, 60, 64, 67]];
const ARP = [0, 2, 1, 3, 2, 1, 0, 2, 3, 1, 2, 0];
function scheduleStep(t: number, s: number) {
  const deep = depth > 300;
  const prog = deep ? DARK : BRIGHT;
  const bar = Math.floor(s / 12) % 4, pos = s % 12, cycle = Math.floor(s / 48);
  const ch = prog[bar];
  if (pos === 0) { pad(t, mtof(ch[0] - 24), 0.07, S8 * 12); pad(t, mtof(ch[1] - 12), 0.035, S8 * 12); pad(t, mtof(ch[2] - 12), 0.03, S8 * 12); }
  if (pos === 0 || pos === 7) tone(musicBus, t, mtof(ch[0] - 24), 0.09, S8 * 3, 'sine');
  const arpVol = depth > 500 ? 0.018 : 0.035;
  if (!(deep && pos % 2 === 1)) mallet(musicBus, t, mtof(ch[ARP[pos] % 4] + 12), arpVol, 0.7);
  if (cycle % 2 === 1 && (pos === 3 || pos === 9)) mallet(musicBus, t, mtof(ch[3] + 24), 0.02, 1.4);
  if (pos === 6) noise(t, 0.02, 0.25, 4000, 'highpass', musicBus);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.3) { scheduleStep(next, step++); next += S8; }
  }, 50);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
