'use strict';

// Cozy pixel-art house interior renderer for Ducky's Mouse House mode ("مود الفار").
// Supports two selectable themes inside Mouse House mode:
//   - 'day'   (Cozy Day House - default): sunlit window, warm living room & kitchen
//   - 'disco' (Disco Club Mode): closed window curtains, dark club room everywhere else,
//             spinning pixel Disco Ball that lowers smoothly from the ceiling on music,
//             sweeping colorful disco spotlights & glitter dots, plus glowing TV/stove/fridge in the dark!
// Also renders the Dual-Cone Party Tower Speaker + DJ Wall (hidden off-screen left when calm,
// pulled out by 2 mice when music starts, and returned off-screen left when music stops!).

window.DuckyMouseScene = (function () {
  function drawPixelCircle(ctx, cx, cy, rad, fillCol, ringCol) {
    const r2 = rad * rad;
    const innerR2 = (rad - 1.15) * (rad - 1.15);
    const ir = Math.ceil(rad);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          ctx.fillStyle = (ringCol && d2 >= innerR2) ? ringCol : fillCol;
          ctx.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
        }
      }
    }
  }

  function drawSoundArc(ctx, cx, cy, rad, col) {
    const steps = Math.max(12, Math.round(rad * 4));
    ctx.fillStyle = col;
    for (let i = 0; i <= steps; i++) {
      const ang = -0.82 + (i / steps) * 1.64;
      ctx.fillRect(Math.round(cx + Math.cos(ang) * rad), Math.round(cy + Math.sin(ang) * rad), 1, 1);
    }
  }

  // Pre-render the Dual-Cone Party Tower Speaker + DJ Wall onto an offscreen canvas
  // so drawDjRig() is a single instant ctx.drawImage() instead of ~900 fillRect() calls per frame!
  function buildDjRigSprite(active, frameIdx, totalFrames) {
    const W = 68;
    const H = 88;
    const rx = 20; // local origin matching old drawDjRig (rx, ry)
    const ry = 46;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const phase = totalFrames > 0 ? (frameIdx / totalFrames) : 0;
    const pump = active ? (0.5 + 0.5 * Math.sin(phase * Math.PI * 2)) : 0;

    // --- PART A: DUAL-CONE PARTY TOWER SPEAKER ---
    const sx = rx - 1;
    const sy = ry - 25;
    ctx.fillStyle = 'rgba(10, 6, 12, 0.42)';
    ctx.fillRect(sx - 10, sy - 15, 24, 34);
    ctx.fillStyle = '#12151c';
    ctx.fillRect(sx - 11, sy - 17, 22, 33);
    ctx.fillStyle = '#3d4558';
    ctx.fillRect(sx - 10, sy - 16, 20, 4);
    ctx.fillStyle = '#525c74';
    ctx.fillRect(sx - 9, sy - 15, 18, 2);
    ctx.fillStyle = '#1d222e';
    ctx.fillRect(sx - 10, sy - 12, 20, 27);
    ctx.fillStyle = '#252b3a';
    ctx.fillRect(sx - 9, sy - 11, 18, 25);
    ctx.fillStyle = '#9aa6be';
    ctx.fillRect(sx - 9, sy - 11, 2, 2);
    ctx.fillRect(sx + 7, sy - 11, 2, 2);
    ctx.fillRect(sx - 9, sy + 12, 2, 2);
    ctx.fillRect(sx + 7, sy + 12, 2, 2);

    drawPixelCircle(ctx, sx, sy - 6.5, 3.8 + pump * 0.35, '#161a24', active ? '#6cf2ff' : '#7b869e');
    drawPixelCircle(ctx, sx, sy - 6.5, 2.5, '#2c3344', null);
    drawPixelCircle(ctx, sx, sy - 6.5, 1.3, active ? '#e6fbff' : '#8e9ab2', null);

    drawPixelCircle(ctx, sx, sy + 4.8, 6.6 + pump * 0.85, '#141822', active ? '#ff4488' : '#8590a8');
    drawPixelCircle(ctx, sx, sy + 4.8, 4.9, '#2d3446', '#465068');
    drawPixelCircle(ctx, sx, sy + 4.8, 2.9, '#11141c', null);
    drawPixelCircle(ctx, sx - 0.6, sy + 4.2, 1.5, active ? '#ffd852' : '#707b94', null);

    ctx.fillStyle = '#0c0e14';
    ctx.fillRect(sx - 4, sy + 12, 8, 2);
    ctx.fillStyle = active ? '#3eff7a' : '#5c2830';
    ctx.fillRect(sx + 5, sy + 12, 2, 2);

    if (active) {
      const waveShift = pump * 3.2;
      drawSoundArc(ctx, sx + 8 + waveShift, sy + 1, 6.5, 'rgba(92, 245, 255, 0.94)');
      drawSoundArc(ctx, sx + 8 + waveShift, sy + 1, 11.0, 'rgba(255, 108, 210, 0.84)');
      drawSoundArc(ctx, sx + 8 + waveShift, sy + 1, 15.5, 'rgba(255, 232, 92, 0.70)');
    }

    // --- PART B: BIG DJ WALL & DUAL ROUND TURNTABLE BOOTH ---
    ctx.fillStyle = 'rgba(10, 6, 12, 0.42)';
    ctx.fillRect(rx - 11, ry - 5, 26, 40);
    ctx.fillStyle = '#161922';
    ctx.fillRect(rx - 13, ry - 7, 26, 40);
    ctx.fillStyle = '#2a3040';
    ctx.fillRect(rx - 11, ry - 5, 22, 36);

    ctx.fillStyle = '#12151e';
    ctx.fillRect(rx + 8, ry - 4, 4, 34);
    const eqColors = ['#ff3864', '#ff9824', '#ffe438', '#38e878', '#28d8ff', '#b854ff'];
    for (let i = 0; i < 6; i++) {
      const ey = Math.round(ry - 3 + i * 5.5);
      if (active) {
        const barW = 2 + Math.floor((Math.sin(phase * Math.PI * 2 + i * 1.2) * 0.5 + 0.5) * 2.5 + pump * 0.8);
        ctx.fillStyle = eqColors[i];
        ctx.fillRect(rx + 8, ey, Math.min(4, barW), 4);
      } else {
        ctx.fillStyle = '#363d4e';
        ctx.fillRect(rx + 8, ey, 2, 4);
      }
    }

    ctx.fillStyle = '#141720';
    ctx.fillRect(rx - 9, ry - 3, 14, 14);
    drawPixelCircle(ctx, rx - 2, ry + 4, 5.2, '#0e1016', '#3a4256');
    drawPixelCircle(ctx, rx - 2, ry + 4, 2.0, active ? '#ff4466' : '#788296', null);
    if (active) {
      const spA = phase * Math.PI * 2;
      ctx.fillStyle = '#98f5ff';
      ctx.fillRect(Math.round(rx - 2 + Math.cos(spA) * 3.5), Math.round(ry + 4 + Math.sin(spA) * 3.5), 2, 1);
    }

    ctx.fillStyle = '#1b1f2a';
    ctx.fillRect(rx - 9, ry + 12, 14, 4);
    ctx.fillStyle = active ? '#38ff88' : '#4a5264'; ctx.fillRect(rx - 7, ry + 13, 2, 2);
    ctx.fillStyle = active ? '#ffe438' : '#4a5264'; ctx.fillRect(rx - 3, ry + 13, 2, 2);
    ctx.fillStyle = active ? '#ff4488' : '#4a5264'; ctx.fillRect(rx + 1, ry + 13, 2, 2);

    ctx.fillStyle = '#141720';
    ctx.fillRect(rx - 9, ry + 17, 14, 14);
    drawPixelCircle(ctx, rx - 2, ry + 24, 5.2, '#0e1016', '#3a4256');
    drawPixelCircle(ctx, rx - 2, ry + 24, 2.0, active ? '#28d8ff' : '#788296', null);
    if (active) {
      const spB = -phase * Math.PI * 2;
      ctx.fillStyle = '#ffe478';
      ctx.fillRect(Math.round(rx - 2 + Math.cos(spB) * 3.5), Math.round(ry + 24 + Math.sin(spB) * 3.5), 2, 1);
    }

    return { canvas: c, ox: rx, oy: ry };
  }

  // Pre-render 12 spinning mirror-faceted pixel Disco Ball frames!
  function buildDiscoBallFrames() {
    const frames = [];
    const dim = 30;
    const cx = 15;
    const cy = 15;
    const R = 10;
    const tileCols = ['#ffffff', '#a8f6ff', '#ff8ce6', '#fff29c', '#8ea6c8', '#526282'];

    for (let f = 0; f < 12; f++) {
      const c = document.createElement('canvas');
      c.width = dim;
      c.height = dim;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      drawPixelCircle(ctx, cx, cy, 13, 'rgba(180, 238, 255, 0.24)', null);

      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy <= R * R) {
            const gx = Math.floor((dx + R + f) / 3);
            const gy = Math.floor((dy + R) / 3);
            const isGrout = ((dx + R + f) % 3 === 0) || ((dy + R) % 3 === 0);
            if (isGrout) {
              ctx.fillStyle = '#2c3448';
            } else if (dx * dx + dy * dy < 16 && dx < 2 && dy < 2) {
              ctx.fillStyle = '#ffffff';
            } else {
              ctx.fillStyle = tileCols[((gx * 3 + gy * 5) % tileCols.length + tileCols.length) % tileCols.length];
            }
            ctx.fillRect(cx + dx, cy + dy, 1, 1);
          }
        }
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 6, cy - 4, 3, 1); ctx.fillRect(cx - 5, cy - 5, 1, 3);
      ctx.fillRect(cx + 4, cy + 2, 3, 1); ctx.fillRect(cx + 5, cy + 1, 1, 3);
      frames.push(c);
    }
    return frames;
  }

  function createMouseScene() {
    // Pre-rendered cached sprites (built once at startup, drawn in <0.1ms per frame!)
    const djRigOff = buildDjRigSprite(false, 0, 1);
    const djRigOnFrames = [];
    for (let i = 0; i < 6; i++) djRigOnFrames.push(buildDjRigSprite(true, i, 6));
    const discoBallFrames = buildDiscoBallFrames();

    let W = 0;
    let H = 0;
    let houseCanvas = null;
    let time = 0;
    let mouseTheme = 'day'; // 'day' | 'disco'

    // Live interactive house state
    let fridgeOpen = 0;
    let fridgeTargetOpen = 0;
    let isCooking = true;
    let tvChannel = 0;
    let tvChangeTimer = 0;
    let smokeSpawnAcc = 0;
    let danceFlash = 0;
    let discoBallDrop = 0;     // 0 = hidden above ceiling, 1 = lowered over rug
    let discoActive = false;
    const holeOccupied = [true, true, true, true];

    // Computed layout anchors
    const anchors = {
      kitchenX: 290,
      wallH: 34,
      winX: 24,
      rug: { x: 96, y: 72, w: 148, h: 104, cx: 170, cy: 124 },
      tv: { x: 144, y: 14 },
      stove: { cntX: 298, cntY: 30, cntW: 112, cntH: 30, potX: 316, potY: 48, standX: 324, standY: 69 },
      fridge: { x: 390, y: 92, w: 30, h: 44, grabX: 372, grabY: 114, waitX: 332, waitY: 152 },
      djHidden: { x: -34, y: 118 },
      djStage: { x: 92, y: 124 },
      sofaTv: { x: 154, y: 188 },
      sofaRemote: { x: 186, y: 188 },
      sofaChew: { x: 113, y: 204 },
      chairChew: { x: 64, y: 156 },
      curtainChew: { x: 76, y: 46 },
      holes: [
        { x: 108, y: 33, exitX: 108, exitY: 48, side: 'top' },
        { x: 256, y: 33, exitX: 256, exitY: 48, side: 'top' },
        { x: 4,   y: 120, exitX: 20,  exitY: 120, side: 'left' },
        { x: 422, y: 186, exitX: 404, exitY: 186, side: 'right' }
      ]
    };

    // Pre-allocated pools (zero allocations in draw loop!)
    const MAX_SMOKE = 28;
    const smokePuffs = [];
    for (let i = 0; i < MAX_SMOKE; i++) {
      smokePuffs.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1.8, phase: 0 });
    }

    const MAX_CRUMBS = 28;
    const crumbs = [];
    for (let i = 0; i < MAX_CRUMBS; i++) {
      crumbs.push({ active: false, x: 0, y: 0, age: 0, maxAge: 20 });
    }

    const MAX_RINGS = 6;
    const rings = [];
    for (let i = 0; i < MAX_RINGS; i++) {
      rings.push({ active: false, x: 0, y: 0, r: 8, maxR: 80, speed: 110 });
    }

    const MAX_DUST = 24;
    const dust = [];
    for (let i = 0; i < MAX_DUST; i++) {
      dust.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.5, col: '#f4d48c' });
    }

    function computeAnchors(w, h) {
      const kitchenX = Math.round(w * 0.68);
      const wallH = Math.max(30, Math.round(h * 0.145));

      const rugW = Math.round(kitchenX * 0.52);
      const rugH = Math.round((h - wallH) * 0.51);
      const rugX = Math.round((kitchenX - rugW) * 0.56);
      const rugY = Math.round(wallH + (h - wallH - rugH) * 0.36);

      const tvX = Math.round(rugX + (rugW - 56) * 0.5);
      const tvY = Math.max(4, wallH - 22);

      const sofaW = Math.min(104, Math.max(82, Math.round(rugW * 0.65)));
      const sofaX = Math.round(rugX + (rugW - sofaW) * 0.5);
      const sofaY = Math.min(h - 38, rugY + rugH + Math.max(10, Math.round((h - (rugY + rugH) - 34) * 0.35)));

      const chX = Math.max(14, Math.round(rugX * 0.20));
      const chY = Math.round(wallH + (h - wallH) * 0.60);

      const winX = Math.max(16, Math.round(rugX * 0.24));

      const cntX = kitchenX + 8;
      const cntY = wallH - 4;
      const stovePotX = cntX + 18;
      const stovePotY = cntY + 18;

      const frW = 30;
      const frH = 44;
      const frX = w - frW - 6;
      const frY = Math.round(wallH + (h - wallH) * 0.30);

      anchors.kitchenX = kitchenX;
      anchors.wallH = wallH;
      anchors.winX = winX;
      anchors.sofa = { x: sofaX, y: sofaY, w: sofaW, h: 34 };
      anchors.chair = { x: chX, y: chY, w: 34, h: 36 };
      anchors.rug = { x: rugX, y: rugY, w: rugW, h: rugH, cx: rugX + Math.round(rugW * 0.5), cy: rugY + Math.round(rugH * 0.5) };
      anchors.tv = { x: tvX, y: tvY };
      anchors.stove = {
        cntX,
        cntY,
        cntW: Math.max(70, w - kitchenX - 16),
        cntH: 30,
        potX: stovePotX,
        potY: stovePotY,
        standX: stovePotX + 4,
        standY: cntY + 38
      };
      anchors.fridge = {
        x: frX,
        y: frY,
        w: frW,
        h: frH,
        grabX: frX - 16,
        grabY: frY + 22,
        waitX: Math.max(kitchenX + 26, frX - 54),
        waitY: Math.min(h - 28, frY + 58)
      };

      // DJ Wall + Dual-Cone Speaker hidden completely off-screen left when calm, pulled to rug left edge on music!
      anchors.djHidden = { x: -34, y: anchors.rug.cy - 4 };
      anchors.djStage = { x: Math.max(46, rugX - 6), y: anchors.rug.cy - 4 };

      anchors.sofaTv = { x: sofaX + Math.round(sofaW * 0.34), y: sofaY - 4 };
      anchors.sofaRemote = { x: sofaX + Math.round(sofaW * 0.66), y: sofaY - 4 };
      anchors.sofaChew = { x: sofaX - 8, y: sofaY + 12 };
      anchors.chairChew = { x: chX + 40, y: chY + 10 };
      anchors.curtainChew = { x: winX + 52, y: wallH + 12 };

      const h1x = Math.round((winX + 60 + tvX) * 0.5);
      const h2x = Math.round((tvX + 56 + kitchenX) * 0.5);
      anchors.holes = [
        { x: h1x, y: wallH - 1, exitX: h1x, exitY: wallH + 16, side: 'top' },
        { x: h2x, y: wallH - 1, exitX: h2x, exitY: wallH + 16, side: 'top' },
        { x: 4,   y: Math.round(h * 0.48), exitX: 20, exitY: Math.round(h * 0.48), side: 'left' },
        { x: w - 4, y: Math.round(h * 0.78), exitX: w - 20, exitY: Math.round(h * 0.78), side: 'right' }
      ];
    }

    function buildHouseCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const { kitchenX, wallH, winX, rug, tv, sofa, chair, stove, holes } = anchors;
      const isDisco = mouseTheme === 'disco';

      // 1) Living room oak floorboards
      for (let y = wallH; y < h; y += 8) {
        ctx.fillStyle = (Math.floor(y / 8) % 2 === 0) ? '#9c693c' : '#b27d4e';
        ctx.fillRect(0, y, kitchenX, 7);
        ctx.fillStyle = '#7e502a';
        ctx.fillRect(0, y + 7, kitchenX, 1);
        const offset = (Math.floor(y / 8) % 2) * 18;
        for (let x = offset; x < kitchenX; x += 36) ctx.fillRect(x, y, 1, 8);
      }

      // 2) Kitchen checkered tiles
      const tileS = 10;
      for (let y = wallH; y < h; y += tileS) {
        for (let x = kitchenX; x < w; x += tileS) {
          const even = ((Math.floor((x - kitchenX) / tileS) + Math.floor((y - wallH) / tileS)) % 2) === 0;
          ctx.fillStyle = even ? '#e8dcc2' : '#c9b392';
          ctx.fillRect(x, y, tileS, tileS);
        }
      }
      ctx.fillStyle = '#6c4220';
      ctx.fillRect(kitchenX - 2, wallH, 3, h - wallH);

      // 3) Walls + baseboard
      ctx.fillStyle = '#e8d4ac';
      ctx.fillRect(0, 0, kitchenX, wallH - 5);
      ctx.fillStyle = '#dec696';
      for (let x = 4; x < kitchenX; x += 10) ctx.fillRect(x, 0, 3, wallH - 5);

      ctx.fillStyle = '#cfe4d6';
      ctx.fillRect(kitchenX, 0, w - kitchenX, wallH - 5);
      ctx.fillStyle = '#bad6c4';
      for (let y = 6; y < wallH - 5; y += 6) ctx.fillRect(kitchenX, y, w - kitchenX, 1);

      ctx.fillStyle = '#6e4322';
      ctx.fillRect(0, wallH - 5, w, 5);
      ctx.fillStyle = '#8e5a30';
      ctx.fillRect(0, wallH - 5, w, 1);
      ctx.fillStyle = 'rgba(30, 16, 8, 0.25)';
      ctx.fillRect(0, wallH, w, 4);

      // 4) Window & Curtains — OPEN sunlit window in Day mode, PULLED CLOSED in Disco mode!
      const winY = 3, winW = 54, winH = Math.min(26, wallH - 8);
      ctx.fillStyle = '#5a3216';
      ctx.fillRect(winX - 9, winY - 2, winW + 18, 2); // curtain rod

      if (isDisco) {
        // Closed crimson velvet curtains shutting out all light!
        ctx.fillStyle = '#a82838';
        ctx.fillRect(winX - 7, winY, winW + 14, wallH + 4);
        for (let x = winX - 5; x < winX + winW + 5; x += 6) {
          ctx.fillStyle = '#c83c4c';
          ctx.fillRect(x, winY, 3, wallH + 3);
          ctx.fillStyle = '#761824';
          ctx.fillRect(x + 3, winY, 2, wallH + 3);
        }
        ctx.fillStyle = '#4a0e18';
        ctx.fillRect(winX + Math.floor(winW / 2), winY, 2, wallH + 4);
      } else {
        ctx.fillStyle = '#704422';
        ctx.fillRect(winX - 2, winY - 1, winW + 4, winH + 2);
        ctx.fillStyle = '#88d4f4';
        ctx.fillRect(winX, winY, winW, winH);
        ctx.fillStyle = '#d8f4ff';
        ctx.fillRect(winX + 8, winY + 5, 14, 4);
        ctx.fillRect(winX + 30, winY + 9, 12, 3);
        ctx.fillStyle = '#f8f0dc';
        ctx.fillRect(winX + Math.floor(winW / 2) - 1, winY, 2, winH);
        ctx.fillRect(winX, winY + Math.floor(winH / 2) - 1, winW, 2);

        for (const cx of [winX - 7, winX + winW - 6]) {
          ctx.fillStyle = '#c83c48';
          ctx.fillRect(cx, winY, 13, wallH + 4);
          ctx.fillStyle = '#e85a66';
          ctx.fillRect(cx + 2, winY, 3, wallH + 2);
          ctx.fillRect(cx + 8, winY, 3, wallH + 3);
          ctx.fillStyle = '#92222c';
          ctx.fillRect(cx + 5, winY, 2, wallH + 3);
          ctx.fillStyle = '#a87446';
          ctx.fillRect(cx + 3, winY + wallH + 2, 4, 3);
          ctx.fillRect(cx + 9, winY + wallH + 1, 3, 4);
        }
      }

      // 5) 4 Arched Mouse Holes / Burrows
      for (let i = 0; i < holes.length; i++) {
        const hl = holes[i];
        if (hl.side === 'top') {
          ctx.fillStyle = '#4c2b12';
          ctx.fillRect(hl.x - 9, hl.y - 11, 18, 12);
          ctx.fillStyle = '#18100c';
          ctx.fillRect(hl.x - 7, hl.y - 9, 14, 10);
          ctx.fillRect(hl.x - 5, hl.y - 11, 10, 3);
          ctx.fillStyle = '#ffd638';
          ctx.fillRect(hl.x + 10, hl.y + 2, 2, 2);
        } else if (hl.side === 'left') {
          ctx.fillStyle = '#4c2b12';
          ctx.fillRect(0, hl.y - 8, 7, 16);
          ctx.fillStyle = '#18100c';
          ctx.fillRect(0, hl.y - 6, 5, 12);
        } else {
          ctx.fillStyle = '#4c2b12';
          ctx.fillRect(w - 7, hl.y - 8, 7, 16);
          ctx.fillStyle = '#18100c';
          ctx.fillRect(w - 5, hl.y - 6, 5, 12);
        }
      }

      // 6) Persian Living Room Rug (THE DANCE FLOOR!)
      ctx.fillStyle = 'rgba(20, 10, 6, 0.25)';
      ctx.fillRect(rug.x + 2, rug.y + 2, rug.w, rug.h);
      ctx.fillStyle = '#f2e4c4';
      for (let y = rug.y + 2; y < rug.y + rug.h - 2; y += 3) {
        ctx.fillRect(rug.x - 3, y, 3, 1);
        ctx.fillRect(rug.x + rug.w, y, 3, 1);
      }
      ctx.fillStyle = '#9c2636'; ctx.fillRect(rug.x, rug.y, rug.w, rug.h);
      ctx.fillStyle = '#e6b852'; ctx.fillRect(rug.x + 4, rug.y + 4, rug.w - 8, rug.h - 8);
      ctx.fillStyle = '#7c1c2a'; ctx.fillRect(rug.x + 7, rug.y + 7, rug.w - 14, rug.h - 14);
      ctx.fillStyle = '#b43444'; ctx.fillRect(rug.x + 12, rug.y + 12, rug.w - 24, rug.h - 24);
      ctx.fillStyle = '#e8bd58'; ctx.fillRect(rug.cx - 16, rug.cy - 12, 32, 24);
      ctx.fillStyle = '#2c5c6e'; ctx.fillRect(rug.cx - 12, rug.cy - 8, 24, 16);
      ctx.fillStyle = '#f6d474'; ctx.fillRect(rug.cx - 6, rug.cy - 4, 12, 8);

      // 7) Retro TV Cabinet
      ctx.fillStyle = '#5c361a'; ctx.fillRect(tv.x, tv.y + 10, 56, 17);
      ctx.fillStyle = '#7e4c26'; ctx.fillRect(tv.x + 2, tv.y + 11, 52, 14);
      ctx.fillStyle = '#2a2e38'; ctx.fillRect(tv.x + 8, tv.y + 3, 40, 16);
      ctx.fillStyle = '#9aa2b2'; ctx.fillRect(tv.x + 42, tv.y + 6, 3, 3); ctx.fillRect(tv.x + 42, tv.y + 11, 3, 3);

      // 8) Cozy Plush Blue Sofa
      ctx.fillStyle = 'rgba(20, 10, 4, 0.35)';
      ctx.fillRect(sofa.x + 3, sofa.y + 3, sofa.w, sofa.h);
      ctx.fillStyle = '#225268'; ctx.fillRect(sofa.x, sofa.y, sofa.w, sofa.h);
      ctx.fillStyle = '#327490'; ctx.fillRect(sofa.x + 2, sofa.y + 2, sofa.w - 4, sofa.h - 4);
      const cushW = Math.floor((sofa.w - 24) / 3);
      for (let i = 0; i < 3; i++) {
        const cx0 = sofa.x + 10 + i * (cushW + 2);
        ctx.fillStyle = '#408eaa'; ctx.fillRect(cx0, sofa.y + 4, cushW, 18);
        ctx.fillStyle = '#56a6c2'; ctx.fillRect(cx0 + 2, sofa.y + 5, cushW - 4, 4);
      }
      ctx.fillStyle = '#285e76'; ctx.fillRect(sofa.x + 8, sofa.y + 23, sofa.w - 16, 9);
      ctx.fillStyle = '#f2dfa8'; ctx.fillRect(sofa.x + 1, sofa.y + 10, 4, 5);

      // 9) Terracotta Armchair
      ctx.fillStyle = 'rgba(20, 10, 4, 0.32)';
      ctx.fillRect(chair.x + 3, chair.y + 3, chair.w, chair.h);
      ctx.fillStyle = '#6c3c1e'; ctx.fillRect(chair.x, chair.y, chair.w, chair.h);
      ctx.fillStyle = '#c46a34'; ctx.fillRect(chair.x + 4, chair.y + 4, chair.w - 8, chair.h - 8);
      ctx.fillStyle = '#dc8248'; ctx.fillRect(chair.x + 6, chair.y + 6, chair.w - 14, chair.h - 12);
      ctx.fillStyle = '#f0d494'; ctx.fillRect(chair.x + chair.w - 4, chair.y + 6, 4, 4);

      // Side cheese stool
      const stX = Math.min(kitchenX - 28, sofa.x + sofa.w + 10);
      const stY = sofa.y + 6;
      ctx.fillStyle = '#5c3418'; ctx.fillRect(stX, stY, 22, 20);
      ctx.fillStyle = '#8c542c'; ctx.fillRect(stX + 2, stY + 2, 18, 16);
      ctx.fillStyle = '#f8f6f0'; ctx.fillRect(stX + 6, stY + 6, 10, 8);
      ctx.fillStyle = '#ffd42e'; ctx.fillRect(stX + 8, stY + 8, 5, 4);

      // 10) Kitchen Counter & Stove
      ctx.fillStyle = '#5e4634'; ctx.fillRect(stove.cntX, stove.cntY, stove.cntW, stove.cntH);
      ctx.fillStyle = '#d8d0c4'; ctx.fillRect(stove.cntX + 2, stove.cntY + 2, stove.cntW - 4, stove.cntH - 5);
      ctx.fillStyle = '#363c46'; ctx.fillRect(stove.cntX + 8, stove.cntY + 4, 42, 20);
      ctx.fillStyle = '#1e2228';
      ctx.fillRect(stove.cntX + 12, stove.cntY + 7, 12, 7); ctx.fillRect(stove.cntX + 32, stove.cntY + 7, 12, 7);
      ctx.fillRect(stove.cntX + 12, stove.cntY + 15, 12, 7); ctx.fillRect(stove.cntX + 32, stove.cntY + 15, 12, 7);
      if (stove.cntW >= 86) {
        ctx.fillStyle = '#c4864a'; ctx.fillRect(stove.cntX + 58, stove.cntY + 7, 22, 14);
        ctx.fillStyle = '#ffd432'; ctx.fillRect(stove.cntX + 61, stove.cntY + 10, 7, 6);
        ctx.fillStyle = '#ff6a28'; ctx.fillRect(stove.cntX + 71, stove.cntY + 11, 6, 4);
      }

      return c;
    }

    function setTheme(next) {
      const valid = next === 'disco' ? 'disco' : 'day';
      if (valid === mouseTheme) return;
      mouseTheme = valid;
      if (W > 0 && H > 0) {
        houseCanvas = buildHouseCanvas(W, H);
      }
    }

    function resize(w, h) {
      const nw = Math.max(120, Math.floor(w));
      const nh = Math.max(90, Math.floor(h));
      if (nw === W && nh === H && houseCanvas) return;
      W = nw;
      H = nh;
      computeAnchors(W, H);
      houseCanvas = buildHouseCanvas(W, H);
    }

    function spawnSmoke(x, y) {
      for (let i = 0; i < smokePuffs.length; i++) {
        const s = smokePuffs[i];
        if (!s.active) {
          s.active = true;
          s.x = x + (Math.random() - 0.5) * 5;
          s.y = y + (Math.random() - 0.5) * 2;
          s.vx = (Math.random() - 0.5) * 5;
          s.vy = -(10 + Math.random() * 10);
          s.life = 0;
          s.maxLife = 1.4 + Math.random() * 1.1;
          s.phase = Math.random() * Math.PI * 2;
          return;
        }
      }
    }

    function spawnDust(x, y, col) {
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        if (!d.active) {
          d.active = true;
          d.x = x;
          d.y = y;
          d.vx = (Math.random() - 0.5) * 16;
          d.vy = (Math.random() - 0.5) * 16;
          d.life = 0;
          d.maxLife = 0.35 + Math.random() * 0.25;
          d.col = col || '#f4d48c';
          return;
        }
      }
    }

    function spawnDiscoRing(x, y) {
      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        if (!rg.active) {
          rg.active = true;
          rg.x = x !== undefined ? x : anchors.rug.cx;
          rg.y = y !== undefined ? y : anchors.rug.cy;
          rg.r = 10;
          rg.maxR = Math.max(anchors.rug.w, anchors.rug.h) * 0.62;
          rg.speed = 100;
          return;
        }
      }
      danceFlash = 0.12;
    }

    function dropCheeseCrumbs(count) {
      const n = count || 10;
      const cx = anchors.rug.cx;
      const cy = anchors.rug.cy;
      let dropped = 0;
      for (let i = 0; i < crumbs.length && dropped < n; i++) {
        const cr = crumbs[i];
        if (!cr.active) {
          cr.active = true;
          cr.x = cx + (Math.random() - 0.5) * (anchors.rug.w * 0.82);
          cr.y = cy + (Math.random() - 0.5) * (anchors.rug.h * 0.74);
          cr.age = 0;
          cr.maxAge = 20 + Math.random() * 6;
          dropped++;
        }
      }
    }

    function setState(opts) {
      if (!opts) return;
      if (opts.fridgeOpen !== undefined) fridgeTargetOpen = opts.fridgeOpen ? 1 : 0;
      if (opts.isCooking !== undefined) isCooking = !!opts.isCooking;
      if (opts.discoActive !== undefined) discoActive = !!opts.discoActive;
      if (opts.zapTv) tvChannel = (tvChannel + 1) % 4;
      if (opts.holeOccupied) {
        for (let i = 0; i < 4; i++) holeOccupied[i] = !!opts.holeOccupied[i];
      }
    }

    function update(dt) {
      time += dt;
      if (danceFlash > 0) danceFlash = Math.max(0, danceFlash - dt * 0.7);

      // Smoothly open/close fridge door
      const doorRate = fridgeTargetOpen > fridgeOpen ? 5.5 : 4.2;
      fridgeOpen += (fridgeTargetOpen - fridgeOpen) * Math.min(1, dt * doorRate);
      if (Math.abs(fridgeTargetOpen - fridgeOpen) < 0.01) fridgeOpen = fridgeTargetOpen;

      // Smoothly lower/retract Disco Ball when Disco Mode & music play!
      const targetBall = (mouseTheme === 'disco' && discoActive) ? 1 : 0;
      discoBallDrop += (targetBall - discoBallDrop) * Math.min(1, dt * 3.0);
      if (Math.abs(targetBall - discoBallDrop) < 0.008) discoBallDrop = targetBall;

      tvChangeTimer += dt;
      if (tvChangeTimer > 4.2) {
        tvChangeTimer = 0;
        tvChannel = (tvChannel + 1) % 4;
      }

      if (isCooking) {
        smokeSpawnAcc += dt;
        if (smokeSpawnAcc >= 0.18) {
          smokeSpawnAcc = 0;
          spawnSmoke(anchors.stove.potX, anchors.stove.potY - 2);
        }
      }

      for (let i = 0; i < smokePuffs.length; i++) {
        const s = smokePuffs[i];
        if (!s.active) continue;
        s.life += dt;
        s.y += s.vy * dt;
        s.x += (s.vx + Math.sin(s.life * 4 + s.phase) * 6) * dt;
        if (s.life >= s.maxLife) s.active = false;
      }

      for (let i = 0; i < crumbs.length; i++) {
        const cr = crumbs[i];
        if (!cr.active) continue;
        cr.age += dt;
        if (cr.age >= cr.maxAge) cr.active = false;
      }

      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        if (!rg.active) continue;
        rg.r += rg.speed * dt;
        if (rg.r >= rg.maxR) rg.active = false;
      }

      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        if (!d.active) continue;
        d.life += dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.life >= d.maxLife) d.active = false;
      }
    }

    // Instant cached drawImage for the Dual-Cone Party Tower Speaker + DJ Wall!
    function drawDjRig(ctx, x, y, active, pulse) {
      if (x < -28) return;
      const rx = Math.round(x);
      const ry = Math.round(y);
      let sprite;
      if (!active) {
        sprite = djRigOff;
      } else {
        const idx = (Math.floor(time * 8 + (pulse || 0) * 2)) % djRigOnFrames.length;
        sprite = djRigOnFrames[idx];
      }
      ctx.drawImage(sprite.canvas, rx - sprite.ox, ry - sprite.oy);
    }

    function drawBackground(ctx) {
      if (!houseCanvas) return;
      ctx.drawImage(houseCanvas, 0, 0);

      // 1) Peeking eyes inside occupied burrows
      const holes = anchors.holes;
      const blink = Math.sin(time * 2.1) > -0.92;
      for (let i = 0; i < holes.length; i++) {
        if (!holeOccupied[i] || !blink) continue;
        const hl = holes[i];
        if (hl.side === 'top') {
          ctx.fillStyle = '#ffe878';
          ctx.fillRect(hl.x - 3, hl.y - 5, 1, 1);
          ctx.fillRect(hl.x + 1, hl.y - 5, 1, 1);
          ctx.fillStyle = '#ff7898';
          ctx.fillRect(hl.x - 1, hl.y - 3, 2, 1);
        } else if (hl.side === 'left') {
          ctx.fillStyle = '#ffe878';
          ctx.fillRect(2, hl.y - 2, 1, 1);
          ctx.fillRect(2, hl.y + 1, 1, 1);
        } else {
          ctx.fillStyle = '#ffe878';
          ctx.fillRect(W - 3, hl.y - 2, 1, 1);
          ctx.fillRect(W - 3, hl.y + 1, 1, 1);
        }
      }

      // 2) Animated TV screen
      const { tv } = anchors;
      const tvColors = ['#42c8f4', '#6ee098', '#c68eff', '#ffaa64'];
      ctx.fillStyle = tvColors[tvChannel % tvColors.length];
      ctx.fillRect(tv.x + 11, tv.y + 5, 29, 11);
      const tvBob = Math.round(Math.sin(time * 5) * 1.5);
      ctx.fillStyle = '#ffe038';
      ctx.fillRect(tv.x + 15 + tvBob, tv.y + 8, 7, 5);
      ctx.fillStyle = '#ff5872';
      ctx.fillRect(tv.x + 27 - tvBob, tv.y + 7, 8, 6);
      ctx.fillStyle = 'rgba(120, 224, 255, 0.14)';
      ctx.fillRect(tv.x + 6, tv.y + 27, 44, 15);

      // 3) Stove flame & bubbling pot
      const { stove } = anchors;
      if (isCooking) {
        const flicker = Math.sin(time * 18) > 0;
        ctx.fillStyle = flicker ? '#ff7420' : '#ff9c28';
        ctx.fillRect(stove.cntX + 11, stove.cntY + 14, 14, 9);
      }
      ctx.fillStyle = '#788496';
      ctx.fillRect(stove.cntX + 13, stove.cntY + 15, 10, 8);
      ctx.fillStyle = '#ffd248';
      ctx.fillRect(stove.cntX + 15, stove.cntY + 17, 6, 4);
      if (isCooking && Math.sin(time * 10) > 0) {
        ctx.fillStyle = '#fff5b0';
        ctx.fillRect(stove.cntX + 16 + (Math.floor(time * 4) % 3), stove.cntY + 18, 2, 1);
      }

      // 4) Dynamic Opening & Closing Refrigerator
      const fr = anchors.fridge;
      ctx.fillStyle = 'rgba(20, 12, 6, 0.30)';
      ctx.fillRect(fr.x - 2, fr.y + 3, fr.w + 2, fr.h);

      if (fridgeOpen > 0.05) {
        const lightW = Math.round(28 * fridgeOpen);
        ctx.fillStyle = `rgba(255, 242, 168, ${(0.38 * fridgeOpen).toFixed(2)})`;
        ctx.fillRect(fr.x - lightW, fr.y + 4, lightW + 2, fr.h - 8);
      }

      ctx.fillStyle = '#8aa8b4';
      ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
      ctx.fillStyle = '#eef8fc';
      ctx.fillRect(fr.x + 2, fr.y + 2, fr.w - 4, fr.h - 4);

      if (fridgeOpen > 0.12) {
        ctx.fillStyle = '#fff5c4';
        ctx.fillRect(fr.x + 3, fr.y + 5, 10, fr.h - 10);
        ctx.fillStyle = '#ffd632'; ctx.fillRect(fr.x + 4, fr.y + 8, 6, 5);
        ctx.fillStyle = '#62b8ff'; ctx.fillRect(fr.x + 4, fr.y + 17, 5, 6);
        ctx.fillStyle = '#ff5468'; ctx.fillRect(fr.x + 4, fr.y + 27, 6, 5);

        const swingAng = (Math.PI * 0.5) * (1 - fridgeOpen);
        const doorLen = 22;
        const dx = -Math.cos(swingAng) * doorLen;
        const dy = Math.sin(swingAng) * doorLen;
        ctx.strokeStyle = '#8aa8b4';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(fr.x + 1, fr.y + 1);
        ctx.lineTo(fr.x + 1 + dx, fr.y + 1 + dy);
        ctx.stroke();
        ctx.strokeStyle = '#f2fafd';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(fr.x + 1, fr.y + 1);
        ctx.lineTo(fr.x + 1 + dx, fr.y + 1 + dy);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#7c9aa6';
        ctx.fillRect(fr.x - 1, fr.y + 1, 3, fr.h - 2);
        ctx.fillStyle = '#d4e6ee';
        ctx.fillRect(fr.x - 2, fr.y + 14, 2, 12);
      }

      // 5) Dropped cheese crumbs
      for (let i = 0; i < crumbs.length; i++) {
        const cr = crumbs[i];
        if (!cr.active) continue;
        const px = Math.round(cr.x);
        const py = Math.round(cr.y);
        ctx.fillStyle = 'rgba(20, 12, 6, 0.35)';
        ctx.fillRect(px + 1, py + 2, 3, 2);
        ctx.fillStyle = '#ffd42e';
        ctx.fillRect(px, py, 3, 3);
        ctx.fillStyle = '#fff5a2';
        ctx.fillRect(px, py, 1, 1);
      }

      // 6) Bass disco rings on Persian rug
      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        if (!rg.active) continue;
        const frac = 1 - rg.r / rg.maxR;
        ctx.strokeStyle = `rgba(255, 226, 98, ${(frac * 0.72).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Math.round(rg.x), Math.round(rg.y), Math.round(rg.r), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Dark room overlay for Disco Mode (applied BEFORE neon DJ rig & disco lights so they glow vibrantly!)
    function drawDiscoDarkness(ctx) {
      if (mouseTheme !== 'disco') return;
      ctx.fillStyle = discoActive ? 'rgba(6, 5, 20, 0.66)' : 'rgba(6, 7, 22, 0.70)';
      ctx.fillRect(0, 0, W, H);

      // Localized warm glow pools in the dark room (TV, stove fire, open fridge!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const { tv, stove, fridge } = anchors;
      ctx.fillStyle = 'rgba(72, 212, 255, 0.30)';
      ctx.fillRect(tv.x + 11, tv.y + 5, 29, 11);
      ctx.fillStyle = 'rgba(72, 212, 255, 0.14)';
      ctx.fillRect(tv.x + 2, tv.y + 22, 52, 20);

      if (fridgeOpen > 0.1) {
        ctx.fillStyle = `rgba(255, 236, 142, ${(0.34 * fridgeOpen).toFixed(2)})`;
        ctx.fillRect(fridge.x - 28, fridge.y + 2, 42, fridge.h - 4);
      }
      if (isCooking) {
        ctx.fillStyle = 'rgba(255, 136, 42, 0.34)';
        ctx.fillRect(stove.cntX + 8, stove.cntY + 12, 20, 14);
      }
      ctx.restore();
    }

    // Sweeping Disco Ball lights + lowering spinning mirror pixel Disco Ball!
    function drawDiscoLightsAndBall(ctx) {
      if (mouseTheme !== 'disco' || discoBallDrop < 0.04) return;

      const rug = anchors.rug;
      const bx = rug.cx + 8;
      const by = Math.round(-16 + discoBallDrop * 52); // lowers smoothly from -16 to y=36!
      const alphaScale = discoBallDrop;

      // Sweeping colorful disco spotlight beams & glitter dots!
      if (discoBallDrop > 0.25) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alphaScale;

        const s1x = rug.cx - 30 + Math.sin(time * 1.4) * 18;
        const s1y = rug.cy - 10 + Math.cos(time * 1.1) * 14;
        const s2x = rug.cx + 12 + Math.cos(time * 1.2) * 16;
        const s2y = rug.cy + 6 + Math.sin(time * 1.5) * 12;
        const s3x = rug.cx + 42 + Math.sin(time * 1.0 + 2) * 16;
        const s3y = rug.cy - 16 + Math.cos(time * 1.3) * 14;
        const s4x = rug.cx - 10 + Math.cos(time * 1.6) * 20;
        const s4y = rug.cy + 30 + Math.sin(time * 1.1) * 10;

        const beams = [
          { col: 'rgba(255, 42, 184, 0.22)', spot: 'rgba(255, 72, 204, 0.30)', sx: s1x, sy: s1y, sr: 30 },
          { col: 'rgba(32, 238, 255, 0.20)', spot: 'rgba(56, 245, 255, 0.28)', sx: s2x, sy: s2y, sr: 34 },
          { col: 'rgba(255, 222, 56, 0.18)', spot: 'rgba(255, 232, 88, 0.26)', sx: s3x, sy: s3y, sr: 26 },
          { col: 'rgba(168, 72, 255, 0.18)', spot: 'rgba(182, 92, 255, 0.24)', sx: s4x, sy: s4y, sr: 24 }
        ];

        for (let i = 0; i < beams.length; i++) {
          const b = beams[i];
          ctx.fillStyle = b.col;
          ctx.beginPath();
          ctx.moveTo(bx, by + 6);
          ctx.lineTo(b.sx - b.sr * 0.65, b.sy);
          ctx.lineTo(b.sx + b.sr * 0.65, b.sy);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = b.spot;
          ctx.beginPath();
          ctx.ellipse(b.sx, b.sy, b.sr, b.sr * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Rotating mirror-ball pixel glitter dots across the dark room!
        const dotCols = ['#ff52c8', '#42f6ff', '#ffe858', '#68ff8a', '#c678ff', '#ffffff'];
        for (let i = 0; i < 40; i++) {
          const a = i * 2.399 + time * 0.55;
          const dist = 24 + (i * 19) % 185;
          const dx = Math.round(bx + Math.cos(a) * dist);
          const dy = Math.round(by + 40 + Math.sin(a) * (dist * 0.52));
          if (dx < 2 || dx > W - 3 || dy < 4 || dy > H - 3) continue;
          ctx.fillStyle = dotCols[i % dotCols.length];
          const sz = i % 4 === 0 ? 2 : 1;
          ctx.fillRect(dx, dy, sz, sz);
        }

        ctx.restore();
      }

      // Shiny ceiling hanger rod
      if (by > 10) {
        ctx.fillStyle = '#9aa8c4';
        ctx.fillRect(bx, 0, 2, by - 10);
        ctx.fillStyle = '#e8f2ff';
        ctx.fillRect(bx, 0, 1, by - 10);
      }

      // Single instant cached drawImage for the spinning pixel Disco Ball!
      const ballFrame = discoBallFrames[Math.floor(time * 6) % discoBallFrames.length];
      ctx.drawImage(ballFrame, bx - 15, by - 15);
    }

    function drawOverlay(ctx) {
      // Rising oven/stove cooking smoke puffs
      for (let i = 0; i < smokePuffs.length; i++) {
        const s = smokePuffs[i];
        if (!s.active) continue;
        const t = s.life / s.maxLife;
        const alpha = Math.sin(t * Math.PI) * 0.72;
        const rad = Math.round(2 + t * 3.5);
        const sx = Math.round(s.x);
        const sy = Math.round(s.y);
        ctx.fillStyle = `rgba(232, 238, 246, ${(alpha * 0.55).toFixed(2)})`;
        ctx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx - Math.max(1, rad - 1), sy - Math.max(1, rad - 1), Math.max(1, rad * 2 - 2), Math.max(1, rad * 2 - 2));
      }

      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        if (!d.active) continue;
        ctx.fillStyle = d.col;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 1);
      }

      if (danceFlash > 0.005) {
        ctx.fillStyle = `rgba(255, 232, 132, ${danceFlash.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    return {
      resize,
      setTheme,
      getTheme: () => mouseTheme,
      update,
      drawBackground,
      drawDjRig,
      drawDiscoDarkness,
      drawDiscoLightsAndBall,
      drawOverlay,
      setState,
      spawnSmoke,
      spawnDust,
      spawnDiscoRing,
      dropCheeseCrumbs,
      get anchors() { return anchors; },
      get crumbs() { return crumbs; },
      get fridgeOpen() { return fridgeOpen; }
    };
  }

  return {
    createMouseScene
  };
})();
