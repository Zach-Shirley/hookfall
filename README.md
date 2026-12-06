# Deep Sea Fishing

**Drop deep. Dodge everything. Reel up rich.**

A deep-sea fishing upgrade game for the browser, made for short sessions. Your hook sinks through seven ocean zones, and later through a second, richer ocean. On the way down you dodge every fish, because touching one turns the hook around. On the way up you grab as many as the hook can hold. Sell the catch, buy upgrades, and go deeper.

**Play it:** https://zach-shirley.github.io/hookfall/

(The repo is called `hookfall`, which was the working title.)

**Status:** Finished v1.0, playable start to finish. Installs as an app (PWA) and plays offline.

All rights reserved; source is public to read.

![The boat at dusk](docs/dock.png)

| On a phone | In the dark |
| --- | --- |
| ![Phone, shallow water](docs/phone.png) | ![Ember Vents at 700 m](docs/deep.png) |

## How to play in 30 seconds

1. **Cast.** The hook sinks on its own, and falls faster through open water. Steer it left and right by dragging, moving the mouse, or with ← → / A D. The hook follows your finger or pointer instantly.
2. **Dodge on the way down.** Touch anything and the hook turns around early. Press **Reel up** (or Space) to turn around whenever you like.
3. **Grab on the way up.** Touch as many fish as you can until the hook is full. Your catch hangs from the hook by its mouth. A counter and the depth sit right beside the hook. When the hook is full it zips to the surface in 2 seconds.
4. **Watch for jellies.** They have angry little faces. On the way up, a jelly stings and knocks your last catch off the hook.
5. **Sell and upgrade** at the harbour shop. Then cast again.

Keys: Space or Enter casts, Space or ↑ reels up, ← → steer, S opens the shop, P or Esc pauses.

## What's in it

- **Seven depth zones**, each with its own water colour, canyon walls, decorations and fish: Sunlit Shallows (0 m), Kelp Cathedral (60 m), Twilight Shelf (150 m), Midnight Trench (300 m), Ember Vents (500 m), Hadal Rift (800 m) and the Sunken City (1200–1600 m), whose glowing towers sit on the sea floor.
- **35 species to collect** in the Fishdex: 4 regular fish and 1 **legendary** per zone. Legendaries are big, fast and rare, and are worth 25 to 50 times a normal fish. Each zone also has a jelly to avoid.
- **The dark.** Below about 150 m the sea goes nearly pitch black. Without a Deep lantern you see a tiny dim circle at the hook, and glowing fish are faint smudges. Each lantern level lights a bigger, warmer circle and makes glowing fish shine.
- **Treasure chests** sink deeper in the water. They're worth more the deeper they sit, and golden chests are worth 4 times as much.
- **Billionaire Bay (the second ocean):** max your line and land the Tidelord Colossus, and a button on the dock lets you buy a superyacht. The first trip sells everything (coins go to 0) and your upgrades start again, at 24× the price. In return the Bay has 7 new zones, 35 new species, 7 new bosses and much richer fish, and the yacht always sells your catch for +100%. Some fish are **heavy** and take two spaces on the hook. You keep your Fishdex, achievements and records. Each ocean keeps its own upgrades, so you can sail back and forth.
- **Boss fish:** one per zone, with a crown and a red aura. They block the way down. On the way up a boss swims over to your bait, and a tap fight starts: tap fast (or press Space) to fill the bar before time runs out, or it breaks free (the haul tells you who got away). The deepest boss you haven't beaten always waits once your line reaches it. Bosses you've already beaten come back now and then, without a warning or a slowdown.
- **Daily challenge:** one goal a day (for example, catch 8 fish in a zone, a combo of ×5, or land a boss), scaled to your upgrades. Finishing on days in a row builds a streak worth up to +60%.
- **Combos:** hook fish in quick succession for a bonus that grows with the chain.
- **Logbook:** your records (deepest dive, best haul, best combo and more) plus 24 achievements that pay coins.
- **Deep runs stay worth it.** The longer your line, the sparser the shallow fish get. From 1000 m of line, the first 100 m is empty water.
- **Ten upgrades per ocean, 62 levels each:**
  - Line depth (50 m to 1600 m)
  - Hook size (3 to 35 spaces)
  - Fishing rod (six rods; each makes the hook slimmer, so it slips past fish on the way down)
  - Boat (six boats; your catch sells for up to +85%. Shop prices never change.)
  - Bubble shield (up to 4 bubbles; one pops instead of a bump or a sting, then the hook blinks and can't be hit for a second). The solid ring is your first bubble, and each wobbling ring is one more.
  - Lure magnet (longer reach)
  - Deep lantern (a circle of light in the pitch-black deep, from small to the whole screen)
  - Sonar (markers at the screen edge point to chests, legendaries and unbeaten bosses: the 3 most valuable on each edge, each with its depth)
  - Glow bait (fish sell for up to 70% more)
  - Lucky charm (5 levels: more chests, golden chests and legendaries)
- **Saves on your device** (localStorage): coins, upgrades for both oceans, Fishdex and records. Old saves that bought Reel speed get those coins back. There's a reset button on the title screen.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5461
npm test           # engine tests (vitest)
npm run build      # production build in dist/
```

To build for a sub-path, such as the Foundry Arcade hub at `/play/hookfall/`, use `BASE_PATH=/play/hookfall/ npm run build` or `npx vite build --base=/play/hookfall/`. On Git Bash, set `MSYS_NO_PATHCONV=1` first so the path isn't rewritten. The service worker uses paths relative to its own scope, so the same build works at `/` or under any base path.

## Hosting

- Live on GitHub Pages: `.github/workflows/pages.yml` runs the tests, builds with `BASE_PATH=/hookfall/` and deploys on every push to `main`.
- A Vercel project (`hookfall`, domain `hookfall-game.vercel.app`) is linked to the repo. It hasn't deployed yet because the team hit Vercel's free daily deploy limit. Use the Pages URL.

## How it's built

- Vite and TypeScript, drawing on a 2D canvas. There are no runtime dependencies.
- `src/engine.ts` runs one cast (spawning, the drop, collisions, the reel, the haul). It's pure logic with a seeded RNG, so tests can drive it.
- `src/data.ts` holds both oceans (zones, species, bosses, boats) and the upgrade tables. `setOcean()` switches the current ocean.
- `src/render.ts` draws everything with canvas paths: the dusk sky, the boat and fisher, the canyon walls, all 98 creatures, the superyacht, the Sunken City floor, a depth ruler, glow and lantern light, and effects (combos, flying coins). There are no image files apart from the app icon.
- `src/audio.ts` makes all the music and sound effects in code with Web Audio. The music is an original marimba-and-pad groove. It drops into a minor key and gets a low drone as you go deeper.
- `build/pwa-plugin.ts` writes a service worker that precaches every built file, so the game plays offline.

## Verification

- **Engine tests (30, vitest):**
  - Every zone has 3 fish, 1 jelly and 1 legendary, and deeper zones are always worth more.
  - The upgrade tables line up and get more expensive.
  - Casts always end back at the surface, and an empty ocean lets the hook reach the full line length.
  - Touching a fish turns the hook, and a shield absorbs the bump.
  - Catches stop at hook capacity, a jelly knocks a catch off, and the boat bonus is applied.
  - A steering bot finishes full-depth casts with every upgrade maxed.
  - Legendaries and chests show up over 200 seeded casts.
  - Glow bait, combo bonuses, the lucky charm and one-time achievement payouts all work.
  - Bosses spawn in range, tapping wins a fight, slacking lets the boss escape, and a jelly sting never costs you a boss.
  - The daily challenge is the same for everyone on a date, tracks progress, and builds or breaks a streak.
  - A full hook zips up in 2 seconds, beaten bosses give no warning, heavy fish take two spaces, the yacht adds +100%, sailing resets once and each ocean keeps its upgrades, old Reel speed coins are refunded, and the charm has 5 levels.
  - One fish pops only one bubble, the first 100 m is empty from 1000 m of line, and a top rod slips past a fish just off-centre.
- **Headless browser checks (Playwright):**
  - Desktop at 1280×800 and phone at 375×740: title, how-to, a cast, haul, shop and Fishdex.
  - A full 1200 m dive through all six zones, with and without the lantern.
  - No console errors, and no sideways scroll at 375 px.
- **Agent play-test:** an AI agent (Claude Sonnet) played the live Pages site with Playwright: the first-time flow, 8 casts, phone portrait and landscape, dark-zone dives, pause, reset, a reload and an offline reload. It saw no console errors. Fixed from its findings:
  - Space now casts from the haul screen.
  - The haul no longer says "51 m of 50 m".
  - The "Got it" and shop Cast buttons stay on screen in phone landscape.
  - The first upgrades are cheaper and shallow fish pay more, so the first upgrade comes by about cast 4.
  - New tips explain the line limit, chests and the dark.
  - The dark zones are less pitch-black, and the lantern is stronger.
  - The sonar markers are bigger.
- **Zach's play-test (pass 4):** reel speed made dodging harder, so it now only affects the reel. Bubbles now show as rings, with a second of immunity after one pops. Pointer steering has no smoothing. The shallows thin out on long lines. The boat says plainly that it raises sale value. Catches hang from the hook by the mouth. A fishing rod upgrade was added.
- **Agent play-test of pass 3:** the boss was hard to reach on the way up, so it now swims over to the bait. Fights were too easy, so they need more taps and the bar drains faster, with more time on big bosses. The boss warning moved up so it no longer hides the boss. The fight timer is thicker, and the meter sits lower so it clears the phone-landscape HUD. The haul now names a boss that broke free.
- **Zach's play-test (pass 5):** Reel speed was removed; a full hook now zips up in 2 seconds. The lantern now matters, because the deep is pitch black without it. Added Billionaire Bay as a second ocean. The lucky charm got a 5th level. Sonar markers no longer pile up, and each shows its depth. Beaten bosses no longer warn you or slow the drop. The catch count and depth now sit beside the hook, larger on desktop.
- **Not tested:** real phones and tablets, how sound balances on real speakers, real kids playing it, and long-term balance past the point where everything is maxed out.

## Known limitations

- Balance is tuned by hand and by simulation, not by real players yet. A bot that dodges well and buys the cheapest upgrade maxes the Deep Sea in 64 casts (about 28 minutes, all 7 bosses), then maxes Billionaire Bay in another 64 casts (about 28 minutes, 6 of 7 bosses) (`npx vite-node scripts/balance.ts`). Real players will take longer.
- There's no cloud save, so clearing site data wipes your progress.
- In the deepest zones without a lantern, the game is very dark on purpose.

## Story

Zach built Deep Sea Fishing as part of a one-night batch of original browser games for his portfolio and his Foundry Arcade hub. The brief was a short-session fishing upgrade game, the kind where every cast earns you something. It needed a plain name that says what it is, its own art and zones, and had to work for 11 to 13 year olds on a phone or a laptop.

## AI assistance and Zach's role

An AI coding agent (Claude, in Claude Code) wrote the code, art, music and tests. Zach set the brief and the standards: the core loop, the upgrade list, the treasure and legendaries, the depth zones, who it's for, the visual style (dark, cinematic and rounded, never blocky) and the publishing rules. An AI play-tester checked the live build, and its findings were fixed before release.

## Attribution

No third-party assets. All art is drawn in code, and all music and sound are made in code.
