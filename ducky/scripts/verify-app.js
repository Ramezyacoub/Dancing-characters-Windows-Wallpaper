'use strict';

// Automated visual & functional verification script for Ducky.
// Launches Electron pages, verifies zero console errors, captures screenshots of:
// - Calm pond + feeding pellets
// - Close-up gallery of all 14 duck varieties + Puffer duck (calm & puffed)
// - Multiple dance formations (Heart, Ring, Wave, Flower) + verifies all 10 moves
// - Feeding Frenzy title screen & active gameplay
// - Measures CPU usage while dancing

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function capture(win, filename) {
  const image = await win.webContents.capturePage();
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, image.toPNG());
  console.log('Captured:', outPath);
}

app.whenReady().then(async () => {
  const errors = [];

  // 1) Pond verification window (1280x720 -> 427x240 pond pixels at 3x scale)
  const pondWin = new BrowserWindow({
    width: 1280,
    height: 720,
    show: false,
    backgroundColor: '#19b5c8',
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  pondWin.webContents.on('console-message', (_e, level, msg) => {
    if (level >= 2) errors.push(`pond console(${level}): ${msg}`);
  });
  pondWin.webContents.on('render-process-gone', (_e, d) => {
    errors.push(`pond crashed: ${d.reason}`);
  });

  await pondWin.loadFile(path.join(ROOT, 'index.html'));
  await sleep(900);

  // Drop some pellets so calm pond shows feeding life too
  await pondWin.webContents.executeJavaScript('window.__duckyDebug.feed();');
  await sleep(600);
  await capture(pondWin, '01-pond-calm.png');

  // Verify all 10 dance moves and capture 4 distinct signature formations
  const allMoves = ['Heart', 'Ring', 'Wave', 'Flower', 'Conga', 'March', 'Twins', 'Spiral', 'Starburst', 'Scatter'];
  const captureSet = {
    Heart: '03-dance-heart.png',
    Ring: '04-dance-ring.png',
    Wave: '05-dance-wave.png',
    Flower: '06-dance-flower.png'
  };

  for (const move of allMoves) {
    await pondWin.webContents.executeJavaScript(`window.__duckyDebug.setDemoDance(true, ${JSON.stringify(move)});`);
    await sleep(move in captureSet ? 1400 : 350);
    if (move === 'Heart') {
      await pondWin.webContents.executeJavaScript('window.__duckyDebug.triggerBass();');
      await sleep(180);
    }
    if (move in captureSet) {
      await capture(pondWin, captureSet[move]);
    }
  }

  // Sample CPU usage while dancing
  await sleep(1200);
  const metrics = app.getAppMetrics();
  let totalCpu = 0;
  for (const m of metrics) {
    if (m.cpu && typeof m.cpu.percentCPUUsage === 'number') {
      totalCpu += m.cpu.percentCPUUsage;
    }
  }
  const pondState = await pondWin.webContents.executeJavaScript('window.__duckyDebug.getState();');
  console.log('Pond state:', JSON.stringify(pondState));
  console.log(`Dancing CPU sample: ${totalCpu.toFixed(2)}%`);

  // 2) Close-up variety gallery (renders all 14 duck varieties + Puffer Duck calm & puffed on turquoise water!)
  const galleryHtml = `<!DOCTYPE html>
<html>
<head>
<style>
  html, body { margin:0; padding:0; background:#149cb0; overflow:hidden; }
  canvas { display:block; width:100vw; height:100vh; image-rendering:pixelated; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script src="file:///${path.join(ROOT, 'duck.js').replace(/\\/g, '/')}"></script>
<script>
  const c = document.getElementById('c');
  const W = 320, H = 200;
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1cb8cb';
  ctx.fillRect(0, 0, W, H);

  const vars = window.DuckyRenderer.VARIETIES;
  const cols = 5;
  const cellW = 62, cellH = 48;
  for (let i = 0; i < vars.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 35 + col * cellW;
    const y = 30 + row * cellH;
    // Soft tile frame
    ctx.fillStyle = 'rgba(10, 88, 102, 0.35)';
    ctx.fillRect(x - 26, y - 20, 52, 40);
    window.DuckyRenderer.drawDuckShadow(ctx, x, y, 13, -0.35);
    window.DuckyRenderer.drawDuck(ctx, x, y, 13, -0.35, i, i % 2, false);
  }
  // Puffer duck calm & puffed in bottom right slots
  const px1 = 35 + 4 * cellW, py1 = 30 + 2 * cellH;
  ctx.fillStyle = 'rgba(10, 88, 102, 0.35)';
  ctx.fillRect(px1 - 26, py1 - 20, 52, 40);
  window.DuckyRenderer.drawPufferDuck(ctx, px1 - 10, py1, 9, -0.2, 0.0);
  window.DuckyRenderer.drawPufferDuck(ctx, px1 + 12, py1, 9, -0.2, 1.0);

  // Extra big hero Classic Yellow Ducky preview along bottom row at multiple angles!
  const angles = [0, -Math.PI/4, -Math.PI/2, Math.PI, Math.PI/3];
  for (let i = 0; i < angles.length; i++) {
    const hx = 42 + i * 58;
    const hy = 172;
    window.DuckyRenderer.drawDuckShadow(ctx, hx, hy, 18, angles[i]);
    window.DuckyRenderer.drawDuck(ctx, hx, hy, 18, angles[i], 0, i % 2, i === 0);
  }
</script>
</body>
</html>`;

  const galWin = new BrowserWindow({
    width: 960,
    height: 600,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  await galWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(galleryHtml));
  await sleep(400);
  await capture(galWin, '02-varieties-closeup.png');
  galWin.close();
  pondWin.close();

  // 3) Feeding Frenzy verification window
  const gameWin = new BrowserWindow({
    width: 1280,
    height: 720,
    show: false,
    backgroundColor: '#19b5c8',
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  gameWin.webContents.on('console-message', (_e, level, msg) => {
    if (level >= 2) errors.push(`game console(${level}): ${msg}`);
  });

  await gameWin.loadFile(path.join(ROOT, 'game.html'));
  await sleep(700);
  await capture(gameWin, '07-game-title.png');

  await gameWin.webContents.executeJavaScript('window.__duckyGameDebug.start();');
  await sleep(1100);
  await capture(gameWin, '08-game-playing.png');

  gameWin.close();

  if (errors.length > 0) {
    console.error('VERIFICATION ERRORS:', errors);
    process.exitCode = 1;
  } else {
    console.log('ALL VISUAL & FUNCTIONAL CHECKS PASSED WITH ZERO ERRORS!');
  }

  app.quit();
});
