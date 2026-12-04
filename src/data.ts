// Game data: depth zones, species, treasure and the upgrade tables. Pure data, no DOM.

export const PPM = 10; // world pixels per metre
export const W = 420; // width of the open-water column, in world pixels

export type Shape = 'fish' | 'round' | 'eel' | 'ray' | 'angler' | 'squid' | 'shark' | 'jelly';

export interface Species {
  id: string;
  name: string;
  zone: number;
  value: number;
  shape: Shape;
  len: number; // body length in world px
  speed: number; // px/s
  top: string; // back colour
  belly: string; // belly colour
  accent: string; // fins / stripes
  glow?: string; // bioluminescent colour (drawn above the dark)
  stripes?: number;
  school?: number; // spawns in groups of up to this many
  weight: number; // spawn weight inside its zone
  hazard?: boolean; // jellies: turn the hook on the way down, sting on the way up
  legendary?: boolean;
  blurb: string;
}

export interface Zone {
  name: string;
  from: number; // metres
  to: number;
  water: [string, string]; // gradient colours, top to bottom of the zone
  wall: string;
  dark: number; // 0..1 darkness without a lantern
  decor: 'coral' | 'kelp' | 'crystal' | 'bone' | 'vent' | 'rift';
}

export const ZONES: Zone[] = [
  { name: 'Sunlit Shallows', from: 0, to: 60, water: ['#2ec4d6', '#1784b4'], wall: '#0f5f7d', dark: 0, decor: 'coral' },
  { name: 'Kelp Cathedral', from: 60, to: 150, water: ['#1784b4', '#0d5a6e'], wall: '#0a3f48', dark: 0.08, decor: 'kelp' },
  { name: 'Twilight Shelf', from: 150, to: 300, water: ['#0d5a6e', '#1b2a66'], wall: '#14204a', dark: 0.3, decor: 'crystal' },
  { name: 'Midnight Trench', from: 300, to: 500, water: ['#1b2a66', '#070b24'], wall: '#0a0e26', dark: 0.72, decor: 'bone' },
  { name: 'Ember Vents', from: 500, to: 800, water: ['#120a1c', '#2a0a10'], wall: '#1e0a0e', dark: 0.8, decor: 'vent' },
  { name: 'Hadal Rift', from: 800, to: 1200, water: ['#14061f', '#05020a'], wall: '#0e0518', dark: 0.86, decor: 'rift' },
];

export function zoneAt(m: number) {
  for (let i = ZONES.length - 1; i >= 0; i--) if (m >= ZONES[i].from) return i;
  return 0;
}

export const SPECIES: Species[] = [
  // 0 Sunlit Shallows
  { id: 'glintfin', name: 'Glintfin', zone: 0, value: 2, shape: 'fish', len: 26, speed: 70, top: '#bff6ff', belly: '#ffffff', accent: '#6fe3ff', school: 4, weight: 5, blurb: 'Tiny and shiny. Always in a hurry, always in a crowd.' },
  { id: 'stripeling', name: 'Stripeling', zone: 0, value: 4, shape: 'fish', len: 34, speed: 50, top: '#ff8a3d', belly: '#ffe2c4', accent: '#ffffff', stripes: 3, weight: 4, blurb: 'Wears its stripes like a uniform.' },
  { id: 'puffbelly', name: 'Puffbelly', zone: 0, value: 6, shape: 'round', len: 34, speed: 32, top: '#ffd34d', belly: '#fff6c9', accent: '#e8a21b', weight: 3, blurb: 'Gulps water when nervous. It is always nervous.' },
  { id: 'sunjelly', name: 'Sun Jelly', zone: 0, value: 0, shape: 'jelly', len: 30, speed: 14, top: '#ff9ad5', belly: '#ffd6ef', accent: '#ff6fb8', hazard: true, weight: 1.2, blurb: 'Pretty, pink and stingy. Steer around it.' },
  { id: 'solarregal', name: 'Solar Regal', zone: 0, value: 160, shape: 'fish', len: 70, speed: 95, top: '#ffcf3a', belly: '#fff2b0', accent: '#ff7a1a', stripes: 2, legendary: true, weight: 0, blurb: 'Legend says it swallowed a sunbeam and never let go.' },

  // 1 Kelp Cathedral
  { id: 'kelpdart', name: 'Kelp Dart', zone: 1, value: 10, shape: 'fish', len: 32, speed: 95, top: '#7ee081', belly: '#e4ffd8', accent: '#2f9e5a', school: 3, weight: 4, blurb: 'Zips between the kelp faster than you can blink.' },
  { id: 'mossback', name: 'Mossback Grouper', zone: 1, value: 18, shape: 'fish', len: 56, speed: 30, top: '#5f7a3a', belly: '#c9d79a', accent: '#3d5221', weight: 3, blurb: 'Grumpy, heavy and covered in tiny plants.' },
  { id: 'ribboneel', name: 'Ribbon Eel', zone: 1, value: 24, shape: 'eel', len: 80, speed: 55, top: '#39d2b4', belly: '#bff7e8', accent: '#ffe066', weight: 2.5, blurb: 'Dances like a streamer in the current.' },
  { id: 'kelpjelly', name: 'Moss Jelly', zone: 1, value: 0, shape: 'jelly', len: 34, speed: 16, top: '#b6ff8a', belly: '#e8ffd6', accent: '#7ad65a', hazard: true, weight: 1.4, blurb: 'Hides in the green. Stings anything that bumps it.' },
  { id: 'verdanttyrant', name: 'Verdant Tyrant', zone: 1, value: 520, shape: 'shark', len: 110, speed: 85, top: '#2a8a4a', belly: '#c8f5c0', accent: '#a6ff4d', legendary: true, weight: 0, blurb: 'The kelp bows when it swims by.' },

  // 2 Twilight Shelf
  { id: 'lanternfin', name: 'Lanternfin', zone: 2, value: 32, shape: 'fish', len: 38, speed: 70, top: '#5a6cff', belly: '#c9d2ff', accent: '#9fe8ff', glow: '#9fe8ff', school: 3, weight: 4, blurb: 'Carries its own night-light everywhere.' },
  { id: 'duskray', name: 'Dusk Ray', zone: 2, value: 44, shape: 'ray', len: 70, speed: 45, top: '#3c3a7a', belly: '#b9b4ff', accent: '#ff7ad9', weight: 3, blurb: 'Glides like a cape with no superhero inside.' },
  { id: 'glasssquid', name: 'Glass Squid', zone: 2, value: 58, shape: 'squid', len: 46, speed: 60, top: '#bde8ff', belly: '#ffffff', accent: '#7fb8ff', glow: '#7fb8ff', weight: 2.5, blurb: 'You can see right through it. It finds that rude.' },
  { id: 'duskjelly', name: 'Violet Jelly', zone: 2, value: 0, shape: 'jelly', len: 40, speed: 18, top: '#b48cff', belly: '#e6d9ff', accent: '#8a5cff', glow: '#b48cff', hazard: true, weight: 1.6, blurb: 'Glows softly. Stings sharply.' },
  { id: 'twilightseraph', name: 'Twilight Seraph', zone: 2, value: 1500, shape: 'ray', len: 140, speed: 75, top: '#2b1d6e', belly: '#e3d6ff', accent: '#ffd36e', glow: '#ffd36e', legendary: true, weight: 0, blurb: 'Six wings, zero sound. Sailors call it the dusk angel.' },

  // 3 Midnight Trench
  { id: 'gulper', name: 'Gulper', zone: 3, value: 95, shape: 'round', len: 50, speed: 40, top: '#3a2a4a', belly: '#6a5480', accent: '#ff5f8a', glow: '#ff5f8a', weight: 3.5, blurb: 'Mostly mouth. The rest is also kind of mouth.' },
  { id: 'lureangler', name: 'Lure Angler', zone: 3, value: 150, shape: 'angler', len: 54, speed: 30, top: '#2a2438', belly: '#4a3f60', accent: '#7affd1', glow: '#7affd1', weight: 3, blurb: 'Fishes for fish with a fishing light. Respect.' },
  { id: 'ghostshark', name: 'Ghost Shark', zone: 3, value: 200, shape: 'shark', len: 96, speed: 75, top: '#c7d3e6', belly: '#f2f6ff', accent: '#8ea3c4', glow: '#dfe8ff', weight: 2, blurb: 'Pale as moonlight. Swims like a rumour.' },
  { id: 'nightjelly', name: 'Abyss Jelly', zone: 3, value: 0, shape: 'jelly', len: 46, speed: 20, top: '#5ff2ff', belly: '#c8fbff', accent: '#2bc8e8', glow: '#5ff2ff', hazard: true, weight: 1.8, blurb: 'A floating lamp with a very bad temper.' },
  { id: 'moonmaw', name: 'Moonmaw', zone: 3, value: 3600, shape: 'angler', len: 120, speed: 60, top: '#1a1630', belly: '#3a3060', accent: '#fff3b0', glow: '#fff3b0', legendary: true, weight: 0, blurb: 'Its lure is so bright, other fish think it is the moon.' },

  // 4 Ember Vents
  { id: 'cinderfin', name: 'Cinderfin', zone: 4, value: 260, shape: 'fish', len: 40, speed: 90, top: '#ff6a2a', belly: '#ffd08a', accent: '#ffb02a', glow: '#ff8a3a', school: 3, weight: 4, blurb: 'Basks in the vents. Warm to the touch.' },
  { id: 'magmaeel', name: 'Magma Eel', zone: 4, value: 380, shape: 'eel', len: 110, speed: 65, top: '#3a1010', belly: '#ff6a2a', accent: '#ffcf3a', glow: '#ff6a2a', weight: 3, blurb: 'Cracks of lava run down its back.' },
  { id: 'ironjaw', name: 'Ironjaw', zone: 4, value: 520, shape: 'shark', len: 100, speed: 55, top: '#4a3a3a', belly: '#9a7a6a', accent: '#ff4a2a', glow: '#ff4a2a', weight: 2, blurb: 'Armoured like a tank. Bites like one too.' },
  { id: 'emberjelly', name: 'Ember Jelly', zone: 4, value: 0, shape: 'jelly', len: 48, speed: 22, top: '#ff7a3a', belly: '#ffd0a0', accent: '#ff3a1a', glow: '#ff7a3a', hazard: true, weight: 2, blurb: 'A drifting coal. Do not hug.' },
  { id: 'pyrewyrm', name: 'Pyre Wyrm', zone: 4, value: 9000, shape: 'eel', len: 190, speed: 80, top: '#2a0606', belly: '#ff5a1a', accent: '#ffe24a', glow: '#ffb03a', legendary: true, weight: 0, blurb: 'Older than the vents it sleeps in.' },

  // 5 Hadal Rift
  { id: 'voiddrifter', name: 'Void Drifter', zone: 5, value: 720, shape: 'squid', len: 60, speed: 55, top: '#2a1a4a', belly: '#6a4aa0', accent: '#d07aff', glow: '#d07aff', weight: 3.5, blurb: 'Swims in slow spirals, humming to itself.' },
  { id: 'starspawn', name: 'Starspawn', zone: 5, value: 1050, shape: 'round', len: 56, speed: 45, top: '#120a2a', belly: '#2a1a5a', accent: '#ffffff', glow: '#a8c8ff', weight: 3, blurb: 'Its skin looks like the night sky. Count the stars.' },
  { id: 'hadaltitan', name: 'Hadal Titan', zone: 5, value: 1500, shape: 'shark', len: 130, speed: 50, top: '#1a1030', belly: '#4a3a70', accent: '#ff4ad0', glow: '#ff4ad0', weight: 2, blurb: 'Huge, slow and absolutely certain of itself.' },
  { id: 'riftjelly', name: 'Rift Jelly', zone: 5, value: 0, shape: 'jelly', len: 54, speed: 24, top: '#ff4ad0', belly: '#ffc8f0', accent: '#a020ff', glow: '#ff4ad0', hazard: true, weight: 2.2, blurb: 'Pulses in colours that have no names.' },
  { id: 'abyssalcrown', name: 'The Abyssal Crown', zone: 5, value: 24000, shape: 'angler', len: 170, speed: 65, top: '#0a0418', belly: '#2a1450', accent: '#ffe066', glow: '#ff9aff', legendary: true, weight: 0, blurb: 'The deepest thing anyone has ever reeled in. Probably.' },
];

export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map(s => [s.id, s]));
export const DEX = SPECIES.filter(s => !s.hazard);

// ---- upgrades ----
export interface Upgrade {
  id: 'line' | 'cap' | 'reel' | 'boat' | 'shield' | 'magnet' | 'lantern' | 'sonar';
  name: string;
  icon: string;
  values: number[];
  costs: number[]; // costs[i] buys level i (costs[0] unused)
  label: (v: number, lvl: number) => string;
  desc: string;
}

export const BOATS = ['Driftwood Dinghy', 'Coral Skiff', 'Tide Trawler', 'Moonrunner', 'Leviathan Yacht'];

export const UPGRADES: Upgrade[] = [
  { id: 'line', name: 'Line depth', icon: '🧵', values: [50, 80, 120, 170, 230, 310, 410, 530, 670, 830, 1010, 1200],
    costs: [0, 50, 140, 320, 700, 1400, 2800, 5200, 9500, 17000, 30000, 52000], label: v => `${v} m`, desc: 'How deep your hook can sink.' },
  { id: 'cap', name: 'Hook size', icon: '🪝', values: [3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26],
    costs: [0, 40, 110, 260, 600, 1200, 2500, 5000, 9500, 18000, 32000], label: v => `${v} fish`, desc: 'How many catches fit on the hook.' },
  { id: 'reel', name: 'Reel speed', icon: '⚡', values: [1, 1.15, 1.3, 1.45, 1.6, 1.8, 2, 2.25, 2.5],
    costs: [0, 60, 180, 450, 1000, 2200, 4500, 9000, 16000], label: v => `×${v.toFixed(2).replace(/0$/, '')}`, desc: 'Faster drop and faster reel-in.' },
  { id: 'boat', name: 'Boat', icon: '⛵', values: [0, 0.1, 0.25, 0.4, 0.6],
    costs: [0, 400, 3000, 15000, 45000], label: (v, l) => `${BOATS[l]} · +${Math.round(v * 100)}%`, desc: 'Bigger boat, better prices at market.' },
  { id: 'shield', name: 'Bubble shield', icon: '🫧', values: [0, 1, 2, 3],
    costs: [0, 250, 1500, 8000], label: v => (v ? `${v} per cast` : 'None'), desc: 'Pops instead of turning your hook or letting a jelly sting.' },
  { id: 'magnet', name: 'Lure magnet', icon: '🧲', values: [0, 8, 16, 26, 38],
    costs: [0, 150, 600, 2500, 9000], label: v => (v ? `+${v} reach` : 'None'), desc: 'Grab fish from further away on the way up.' },
  { id: 'lantern', name: 'Deep lantern', icon: '🏮', values: [0, 120, 170, 230, 320],
    costs: [0, 300, 1500, 6000, 20000], label: v => (v ? `${v} glow` : 'None'), desc: 'Lights up the dark zones below 150 m.' },
  { id: 'sonar', name: 'Sonar', icon: '📡', values: [0, 1, 2],
    costs: [0, 800, 6000], label: v => ['Off', 'Finds chests', 'Chests + legends'][v], desc: 'Arrows point to hidden treasure.' },
];

export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map(u => [u.id, u])) as Record<Upgrade['id'], Upgrade>;

export type Levels = Record<Upgrade['id'], number>;
export const value = (lv: Levels, id: Upgrade['id']) => UPGRADE_BY_ID[id].values[lv[id]];
