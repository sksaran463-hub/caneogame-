# Canoe Challenge — River Racing Adventure

A pure 2D top-down HTML5 Canvas whitewater canoe racing game built with HTML5, CSS3, Vanilla JavaScript, and the Canvas 2D Context. Navigate winding alpine rivers, time paddle strokes for speed bursts, ride directional water currents, dodge boulders and drifting timber, escape swirling whirlpools, and clear slalom checkpoints.

## Game Objective

- **Level 1 — River Training**: Navigate the 1,800 m training course, master paddle timing and steering around static river boulders and basic water currents, and cross the finish line to unlock Level 2.
- **Level 2 — Rapid Challenge**: Complete **dual objectives** within the **75-second** time limit:
  1. Clear all **6 slalom checkpoints** (`0/6` through `6/6`).
  2. Cross the **finish line** intact (`hull > 0%`) before time runs out.

## Technology Stack

- **HTML5** (`index.html`)
- **CSS3** (`style.css`)
- **Vanilla JavaScript (ES Modules)** (`main.js`, `js/*.js`, `assets/sound.js`)
- **HTML5 Canvas 2D Context** for all river, obstacle, hazard, particle, and canoe rendering
- **Web Audio API** procedural sound synthesizer (`assets/sound.js`)
- **Browser `localStorage`** for sound mute preference, Level 2 unlock state, best times, best scores, and best stroke accuracy
- **Vite** (`vite.config.ts`) for local development serving and production bundling

## Features

- Top-down 2D cedar canoe physics with speed-dependent steering, longitudinal/lateral water drag, keel carving, hull rocking, and wake trails
- Continuous **Paddle Timing Meter** (`PERFECT!` `+60 pts` with streak multipliers, `GOOD!` `+25 pts`, `MISS!` `+0 pts`) plus **Power Paddle** boost bursts on cooldown
- Directional **Current Zones** (downstream boost, cross-current, and counter-current) with animated water chevrons and HUD feedback
- Rotation-aware multi-point capsule collision detection for boulders, drifting logs, and bend-aware riverbanks
- Pooled particle engine (320 pre-allocated splash, droplet, ring, wake, and spark particles) plus high-speed bow spray and boost speed streaks
- Shoreline **500 m distance markers**, Level 2 next-checkpoint directional indicator arrow, and impact/low-hull danger vignette
- Procedural Web Audio synthesizer for river ambiance, paddle timing tiers, Power Paddle bursts & ready chimes, streak milestones, collisions, whirlpools, current zones, checkpoints, low-hull/low-time warnings, and win/incomplete/loss stingers
- Full game lifecycle: Main Menu, Level Selection, How to Play, Gameplay HUD, Pause (`ESC` or automatic pause on tab blur), Victory, Incomplete Objective (with **Continue** option when time and hull permit), Failure (Capsize or Timeout), post-race stroke breakdown, and Quick Restart (`R`)

## Level Descriptions

| Level | Name | Difficulty | Distance | Time Limit | Obstacles & Hazards | Objectives |
| --- | --- | --- | --- | --- | --- | --- |
| **Level 1** | River Training | Beginner | 1,800 m | Untimed | 19 static rocks, 5 beginner current zones (no logs, whirlpools, or checkpoints) | Cross finish line intact to unlock Level 2 |
| **Level 2** | Rapid Challenge | Medium | 2,200 m | 75 s | 23 static rocks, 11 drifting logs, 5 whirlpools, 6 checkpoints, 6 current zones | Collect 6/6 checkpoints and cross finish line before timer expires |

## Controls

### Keyboard Controls
- **`W`** or **`Arrow Up`**: Timed paddle forward (tap in the green center zone for `PERFECT!` / amber zone for `GOOD!`; hold to keep paddling)
- **`A`** or **`Arrow Left`**: Steer left
- **`D`** or **`Arrow Right`**: Steer right
- **`Space`**: Activate **Power Paddle** boost (when meter is `READY`)
- **`Esc`**: Pause / Resume gameplay
- **`R`**: Quick restart current level
- **`M`**: Toggle sound mute
- **`Enter`**: Quick start / resume / retry from menus and modals

### Touch Controls
On touch / coarse-pointer devices, on-screen controls appear automatically in the bottom corners:
- **Bottom-Left**: `Left` (turn left) and `Right` (turn right)
- **Bottom-Right**: `Power` (Power Paddle boost) and `Paddle` (timed forward stroke / hold to paddle)

## Getting Started

### How to Install
```bash
npm install
```

### How to Run Locally
```bash
npm run dev
```
Starts the Vite dev server on `http://localhost:3000`.

### How to Run Tests
```bash
npm test
```
Runs the Node unit test suite (`tests/game.test.mjs`).

### How to Lint / Type-Check
```bash
npm run lint
```
Runs `tsc --noEmit`.

### How to Build for Production
```bash
npm run build
```
Preview the production bundle locally with:
```bash
npm run preview
```

### Production Output Location
Production build files are emitted to:
```text
dist/
├── index.html
└── assets/
    ├── index-*.js
    └── index-*.css
```
Relative asset paths (`./assets/...`) are configured via `base: './'` in `vite.config.ts` so `dist/` works on both root domains and static subpath hosts.

## Project Folder Structure

```text
.
├── index.html          # Game entry HTML, menus, HUD, modals, touch controls
├── style.css           # Game stylesheet & responsive layouts (desktop & mobile)
├── main.js             # Bootstrap, input controller, camera & single rAF game loop
├── assets/
│   └── sound.js        # Procedural Web Audio API synthesizer & mute persistence
├── js/
│   ├── levels.js       # Two-level registry, deterministic PRNG builder & record storage
│   ├── river.js        # Catmull-Rom river spline, flow zones & Canvas 2D river renderer
│   ├── player.js       # Canoe controls, timing meter, physics state & PlayerRenderer
│   ├── obstacles.js    # Dynamic drifting logs, whirlpools, rocks & checkpoint gates
│   ├── physics.js      # Hydrodynamics, multi-point collisions & 320-slot particle pool
│   └── ui.js           # Menu, Level Select, HUD cache, Pause & Outcome modal controller
├── package.json        # Workspace scripts & dependencies
├── tsconfig.json       # TypeScript/JS lint configuration
├── vite.config.ts      # Vite build & dev server configuration
├── tests/
│   └── game.test.mjs   # Unit tests for timing, river spline, level builder & records
└── metadata.json       # App metadata
```

## Known Limitations

- Player progression (Level 2 unlock), best times, best scores, and mute preference are persisted locally in the browser via `localStorage` rather than a backend service.
- Audio playback requires an initial user click, keypress, or touch gesture per browser autoplay policy.
- Typography uses Google Fonts (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`) with system sans/monospace fallbacks when offline.
- `package.json` and `/src/` retain unused starter-template dependencies/files alongside the active `vite` and `typescript` tooling so existing workspace build/lint scripts continue operating cleanly.
