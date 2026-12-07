# Ducky

A top-down pixel duck pond live wallpaper and **Feeding Frenzy** arcade game for Windows 10 & 11, starring the **small yellow rubber duck**.

Built with pure Electron, HTML, CSS, and JavaScript — no frameworks, no build step, and no native modules. Every pixel of water, sand, Voronoi caustics, lily pads, ripples, bubbles, and all 14 duck varieties is drawn directly in code on low-resolution canvases scaled with `image-rendering: pixelated`.

## Features

- **Live Wallpaper Behind Desktop Icons**: Attaches behind Windows desktop icons using the `WorkerW` method (with automatic fallback to a non-focusable bottom-most window if WorkerW is unavailable). Clicks on your desktop pass straight through (`setIgnoreMouseEvents(true)`).
- **Bright Hawaii Turquoise Pond**: Warm sandy floor with soft darker patches, pre-rendered drifting Voronoi caustics, 5 swaying lily pads with notches & pink lotus flowers, rising bubbles, turn ripples, cursor-stop ripples, and sinking food pellets.
- **Small Yellow Duck & 14 Distinct Varieties**: Classic Yellow Ducky is the star of the pond (and always your playable character in Feeding Frenzy), joined by Royal Mallard, Snow Pekin, Sakura Pink, Tuxedo Duck, **Spider-Man Duck**, **Boss Duck (with black sunglasses)**, Metallic Gold, **Lover Duck (with red hearts)**, Mint Lagoon, Sunset Orenji, Starry Lavender, Cocoa Calm, and **Christmas Gazal / Reindeer Duck** — plus an optional spiky **Puffer Duck** that puffs up near your cursor or on strong bass hits.
- **Music-Reactive Beat Dances & Dancing Frog**: Listens to Windows loopback audio (nothing recorded or saved) with low-lag bass & spectral flux beat tracking and a 5-second quiet grace period. Performs 10 distinct formations (changing every 16 beats with a non-repeating shuffle): `Ring`, `Heart`, `Wave`, `Conga`, `Flower`, `March`, `Twins`, `Spiral`, `Starburst`, and `Scatter`. Plus, whenever music turns on, a **cute pixel frog** jumps out of the water onto a lily pad to swing, shake, spin around, and hop to the beat — then leaps back into the water and disappears when the music stops!
- **3 Selectable Atmosphere Themes**: Switch anytime from the duck tray icon (**Theme** submenu):
  - **Hawaii Lagoon (Default)**: bright turquoise water, warm sand floor, swaying green lily pads.
  - **Winter & Cold**: chilly frosty-blue water, snow-dusted lily pads, and gently falling snowflakes.
  - **Glowing Night**: deep dark midnight water with bioluminescent glowing lily pads and twinkling fireflies.
- **Feeding Frenzy Arcade Mode**: Full-screen eat-or-be-eaten game starring the small yellow duck, pixel crosshair, generous slurp bite, 7 size levels (+1 life per level up to 5, culminating in `POND BOSS`), fair resting hunters, crisp 3×5 pixel HUD, saved best score, and an original ~150 BPM Web Audio 8-bit chiptune soundtrack (`ESC` quits, `M` mutes).
- **Light on Battery & Self-Healing**: Adaptive FPS caps (12 fps calm / 8 on battery; 30 fps dancing / 20 on battery), full sleep on screen lock/display sleep/hidden window, CPU logging (`cpu-log.txt`), 20-second renderer watchdog, and automatic live updates without reinstalling.

## Running Ducky

```powershell
cd d:\Ducks-Project\ducky
npm install
npm start
```

### Useful Preview / Debug Flags
- `npx electron . --preview` — Run pond in a normal resizable window for quick visual inspection.
- `npx electron . --demo` — Start with Demo Dance enabled immediately.
- `npx electron . --game` — Open Feeding Frenzy right away.

## Packaging as a Windows App

```powershell
cd d:\Ducks-Project\ducky
npm run package
```

This creates a standalone Windows app in `dist/Ducky-win32-x64/Ducky.exe` (pass `-- --arm64` for ARM64 laptops) with the pixel yellow duck `.ico` icon.

> **First-run Windows SmartScreen notice:** Because the packaged `.exe` is unsigned, Windows Defender SmartScreen may show a warning the first time you run `Ducky.exe`. Click **"More info"**, then click **"Run anyway"**.

## Updating Without Reinstalling

Ducky uses `boot.js` to check `userData/code` on launch and automatically checks your Desktop folder `Desktop\Ducky` (including OneDrive-synced Desktops) every 5 minutes:

1. Keep your editable source files in `Desktop\Ducky`.
2. Edit any `.js`, `.html`, `.json`, `.png`, or `.ico` file and bump `"version"` in `package.json` (keeping `"name": "ducky"`).
3. Within 5 minutes (when Feeding Frenzy isn't running), Ducky stages, validates, installs the update into `userData/code`, and relaunches automatically. If an update ever fails to boot, `boot.js` falls back cleanly to the built-in version.

## System Tray Controls

Right-click the pixel yellow duck icon in the Windows notification area:
- **Music status** (`Listening`, `Quiet`, `Off`, or `No permission` with direct shortcut to Windows Sound Settings)
- **Dance to my music** / **Demo dance**
- **Play / Stop Feeding Frenzy**
- **Feed the ducks** (also double-click the tray icon)
- **How many ducks** (`6`, `10`, `16`, `24`)
- **Puffer duck** (`on/off`)
- **Battery saver** (`On battery`, `Always`, `Never`)
- **Start at login**
- **Version & Wallpaper attachment mode**
- **Quit**
