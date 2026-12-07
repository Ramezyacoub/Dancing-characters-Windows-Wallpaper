'use strict';

// Ducky - Feeding Frenzy arcade mode.
// Player controls the iconic small yellow duck following the pixel crosshair smoothly.
// Eat smaller ducks, avoid bigger hunters, climb 7 levels to become POND BOSS!
// HUD rendered in a crisp custom 3x5 pixel bitmap font.

(function () {
  const api = window.duckyAPI;
  const SceneMod = window.DuckyScene;
  const DuckMod = window.DuckyRenderer;
  const ChipMod = window.DuckyChip;

  const PIXEL_SCALE = SceneMod.PIXEL_SCALE;

  // 7 levels by size (pond pixels radius) and cumulative growth points required
  const LEVELS = [
    { level: 1, size: 9.5,  need: 0,    maxDucks: 20 },
    { level: 2, size: 12.0, need: 80,   maxDucks: 18 },
    { level: 3, size: 14.8, need: 200,  maxDucks: 16 },
    { level: 4, size: 18.0, need: 370,  maxDucks: 14 },
    { level: 5, size: 21.5, need: 600,  maxDucks: 12 },
    { level: 6, size: 25.5, need: 900,  maxDucks: 11 },
    { level: 7, size: 30.0, need: 1280, maxDucks: 9  } // POND BOSS!
  ];

  // Crisp 3x5 pixel font glyphs (each row is 3 bits wide)
  const FONT_3X5 = {
    'A': [0b010, 0b101, 0b111, 0b101, 0b101],
    'B': [0b110, 0b101, 0b110, 0b101, 0b110],
    'C': [0b011, 0b100, 0b100, 0b100, 0b011],
    'D': [0b110, 0b101, 0b101, 0b101, 0b110],
    'E': [0b111, 0b100, 0b110, 0b100, 0b111],
    'F': [0b111, 0b100, 0b110, 0b100, 0b100],
    'G': [0b011, 0b100, 0b101, 0b101, 0b011],
    'H': [0b101, 0b101, 0b111, 0b101, 0b101],
    'I': [0b111, 0b010, 0b010, 0b010, 0b111],
    'J': [0b001, 0b001, 0b001, 0b101, 0b010],
    'K': [0b101, 0b101, 0b110, 0b101, 0b101],
    'L': [0b100, 0b100, 0b100, 0b100, 0b111],
    'M': [0b101, 0b111, 0b111, 0b101, 0b101],
    'N': [0b110, 0b101, 0b101, 0b101, 0b101],
    'O': [0b010, 0b101, 0b101, 0b101, 0b010],
    'P': [0b110, 0b101, 0b110, 0b100, 0b100],
    'Q': [0b010, 0b101, 0b101, 0b111, 0b011],
    'R': [0b110, 0b101, 0b110, 0b101, 0b101],
    'S': [0b011, 0b100, 0b010, 0b001, 0b110],
    'T': [0b111, 0b010, 0b010, 0b010, 0b010],
    'U': [0b101, 0b101, 0b101, 0b101, 0b111],
    'V': [0b101, 0b101, 0b101, 0b101, 0b010],
    'W': [0b101, 0b101, 0b111, 0b111, 0b101],
    'X': [0b101, 0b101, 0b010, 0b101, 0b101],
    'Y': [0b101, 0b101, 0b010, 0b010, 0b010],
    'Z': [0b111, 0b001, 0b010, 0b100, 0b111],
    '0': [0b111, 0b101, 0b101, 0b101, 0b111],
    '1': [0b010, 0b110, 0b010, 0b010, 0b111],
    '2': [0b110, 0b001, 0b010, 0b100, 0b111],
    '3': [0b110, 0b001, 0b010, 0b001, 0b110],
    '4': [0b101, 0b101, 0b111, 0b001, 0b001],
    '5': [0b111, 0b100, 0b110, 0b001, 0b110],
    '6': [0b011, 0b100, 0b111, 0b101, 0b111],
    '7': [0b111, 0b001, 0b010, 0b010, 0b010],
    '8': [0b111, 0b101, 0b111, 0b101, 0b111],
    '9': [0b111, 0b101, 0b111, 0b001, 0b110],
    '+': [0b000, 0b010, 0b111, 0b010, 0b000],
    '-': [0b000, 0b000, 0b111, 0b000, 0b000],
    '!': [0b010, 0b010, 0b010, 0b000, 0b010],
    ':': [0b000, 0b010, 0b000, 0b010, 0b000],
    '/': [0b001, 0b001, 0b010, 0b100, 0b100],
    ' ': [0b000, 0b000, 0b000, 0b000, 0b000]
  };

  // Crisp 7x6 pixel heart bitmap
  const HEART_GRID = [
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...'
  ];

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const scene = SceneMod.createScene({ maxBubbles: 64, maxRipples: 48, maxPellets: 0, maxShockwaves: 4 });
  const chip = ChipMod.createChipEngine();

  let W = 0;
  let H = 0;
  let state = 'title'; // 'title' | 'playing' | 'gameover'

  let score = 0;
  let bestScore = 0;
  let growth = 0;
  let levelIdx = 0; // 0..6
  let lives = 3;
  let maxLives = 5;

  let bannerText = '';
  let bannerSub = '';
  let bannerTimer = 0;
  let simTime = 0;
  let titleDuckAngle = 0;

  // Player (ALWAYS the iconic small yellow rubber duck — variety 0!)
  const player = {
    x: 200,
    y: 120,
    vx: 0,
    vy: 0,
    angle: 0,
    size: LEVELS[0].size,
    targetSize: LEVELS[0].size,
    wingPhase: 0,
    mouthTimer: 0,
    invulnTimer: 0,
    slurpTimer: 0
  };

  // Mouse cursor in pond pixel coordinates
  const mouse = {
    x: 200,
    y: 120,
    active: false
  };

  // Pre-allocated NPC duck pool + slurp animations + floating score popups
  const MAX_NPCS = 24;
  const npcs = [];
  for (let i = 0; i < MAX_NPCS; i++) {
    npcs.push({
      active: false,
      variety: 1,
      size: 10,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      baseSpeed: 24,
      wingPhase: 0,
      isHunter: false,
      hunterState: 'patrol', // 'patrol' | 'chase' | 'rest'
      hunterTimer: 0,
      slurping: false,
      slurpT: 0
    });
  }

  const MAX_POPUPS = 16;
  const popups = [];
  for (let i = 0; i < MAX_POPUPS; i++) {
    popups.push({ active: false, x: 0, y: 0, text: '', color: '#fff7a8', life: 0 });
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function drawPixelText(text, x, y, scale, color, shadowColor) {
    const str = String(text).toUpperCase();
    const s = scale || 1;
    const step = 4 * s;

    if (shadowColor) {
      ctx.fillStyle = shadowColor;
      for (let i = 0; i < str.length; i++) {
        const glyph = FONT_3X5[str[i]];
        if (!glyph) continue;
        const gx = Math.round(x + i * step + s);
        const gy = Math.round(y + s);
        for (let r = 0; r < 5; r++) {
          const bits = glyph[r];
          if (bits & 4) ctx.fillRect(gx, gy + r * s, s, s);
          if (bits & 2) ctx.fillRect(gx + s, gy + r * s, s, s);
          if (bits & 1) ctx.fillRect(gx + s * 2, gy + r * s, s, s);
        }
      }
    }

    ctx.fillStyle = color || '#ffffff';
    for (let i = 0; i < str.length; i++) {
      const glyph = FONT_3X5[str[i]];
      if (!glyph) continue;
      const gx = Math.round(x + i * step);
      const gy = Math.round(y);
      for (let r = 0; r < 5; r++) {
        const bits = glyph[r];
        if (bits & 4) ctx.fillRect(gx, gy + r * s, s, s);
        if (bits & 2) ctx.fillRect(gx + s, gy + r * s, s, s);
        if (bits & 1) ctx.fillRect(gx + s * 2, gy + r * s, s, s);
      }
    }
  }

  function measurePixelText(text, scale) {
    const len = String(text).length;
    if (len === 0) return 0;
    const s = scale || 1;
    return len * 4 * s - s;
  }

  function drawCenteredText(text, y, scale, color, shadowColor) {
    const tw = measurePixelText(text, scale);
    drawPixelText(text, Math.round((W - tw) * 0.5), y, scale, color, shadowColor);
  }

  function drawHeart(x, y, filled) {
    for (let r = 0; r < HEART_GRID.length; r++) {
      const row = HEART_GRID[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== 'X') continue;
        // Shadow
        ctx.fillStyle = 'rgba(10, 48, 58, 0.55)';
        ctx.fillRect(x + c + 1, y + r + 1, 1, 1);
        // Heart fill
        if (filled) {
          ctx.fillStyle = (r === 1 && c === 1) ? '#ffd0d8' : '#ff4764';
        } else {
          ctx.fillStyle = 'rgba(20, 78, 92, 0.55)';
        }
        ctx.fillRect(x + c, y + r, 1, 1);
      }
    }
  }

  function spawnPopup(x, y, text, color) {
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.text = text;
        p.color = color || '#fff8a0';
        p.life = 0.85;
        return;
      }
    }
  }

  function countActiveNpcs() {
    let total = 0;
    let hunters = 0;
    for (let i = 0; i < npcs.length; i++) {
      if (!npcs[i].active) continue;
      total++;
      if (npcs[i].isHunter) hunters++;
    }
    return { total, hunters };
  }

  function spawnNpc(initialSpread) {
    let slot = null;
    for (let i = 0; i < npcs.length; i++) {
      if (!npcs[i].active) {
        slot = npcs[i];
        break;
      }
    }
    if (!slot) return;

    const counts = countActiveNpcs();
    const isBossLevel = levelIdx >= LEVELS.length - 1;
    // Fair difficulty: at most 4 hunters at once, never hunters once you hit POND BOSS!
    const wantHunter = !isBossLevel && counts.hunters < 4 && Math.random() < (counts.hunters < 2 ? 0.36 : 0.22);

    const pSize = player.size;
    let size;
    if (wantHunter) {
      // Hunters are only a bit bigger than player (1.15x to 1.45x, rarely slightly more)
      const mult = Math.random() < 0.08 ? (1.46 + Math.random() * 0.14) : (1.15 + Math.random() * 0.30);
      size = Math.min(40, pSize * mult);
    } else {
      // Edible smaller ducks (0.50x to 0.90x player size, floored cleanly at 8px)
      const minE = Math.max(8, pSize * 0.48);
      const maxE = Math.max(minE + 0.5, pSize * 0.88);
      size = minE + Math.random() * (maxE - minE);
    }

    // Pick a colorful non-player duck variety (varieties 1..13 so player's yellow duck pops clearly!)
    const variety = 1 + Math.floor(Math.random() * (DuckMod.VARIETIES.length - 1));

    let x, y, angle;
    if (initialSpread) {
      // Keep generous safe zone around center player at game start
      for (let attempt = 0; attempt < 12; attempt++) {
        x = 24 + Math.random() * Math.max(40, W - 48);
        y = 24 + Math.random() * Math.max(40, H - 48);
        if (Math.hypot(x - player.x, y - player.y) > (wantHunter ? 95 : 45)) break;
      }
      angle = Math.random() * Math.PI * 2;
    } else {
      // Spawn cleanly off-edge and swim into pond
      const side = Math.floor(Math.random() * 4);
      const pad = size + 10;
      if (side === 0) {
        x = -pad;
        y = 22 + Math.random() * Math.max(20, H - 44);
        angle = (Math.random() - 0.5) * 0.7;
      } else if (side === 1) {
        x = W + pad;
        y = 22 + Math.random() * Math.max(20, H - 44);
        angle = Math.PI + (Math.random() - 0.5) * 0.7;
      } else if (side === 2) {
        x = 22 + Math.random() * Math.max(20, W - 44);
        y = -pad;
        angle = Math.PI * 0.5 + (Math.random() - 0.5) * 0.7;
      } else {
        x = 22 + Math.random() * Math.max(20, W - 44);
        y = H + pad;
        angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.7;
      }
    }

    slot.active = true;
    slot.variety = variety;
    slot.size = size;
    slot.x = x;
    slot.y = y;
    slot.angle = angle;
    slot.baseSpeed = wantHunter ? (24 + Math.random() * 10) : (20 + Math.random() * 16);
    slot.vx = Math.cos(angle) * slot.baseSpeed;
    slot.vy = Math.sin(angle) * slot.baseSpeed;
    slot.wingPhase = Math.random() * Math.PI * 2;
    slot.isHunter = wantHunter;
    slot.hunterState = 'patrol';
    slot.hunterTimer = 1.5 + Math.random() * 2.0;
    slot.slurping = false;
    slot.slurpT = 0;
  }

  function showBanner(title, sub, dur) {
    bannerText = title;
    bannerSub = sub || '';
    bannerTimer = dur || 2.4;
  }

  function startNewGame() {
    state = 'playing';
    score = 0;
    growth = 0;
    levelIdx = 0;
    lives = 3;
    bannerTimer = 0;

    player.x = W * 0.5;
    player.y = H * 0.5;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.size = LEVELS[0].size;
    player.targetSize = LEVELS[0].size;
    player.mouthTimer = 0;
    player.invulnTimer = 0;
    player.slurpTimer = 0;

    if (!mouse.active) {
      mouse.x = W * 0.5 + 30;
      mouse.y = H * 0.5;
    }

    for (let i = 0; i < npcs.length; i++) npcs[i].active = false;
    for (let i = 0; i < popups.length; i++) popups[i].active = false;

    const initialCount = Math.min(14, LEVELS[0].maxDucks);
    for (let i = 0; i < initialCount; i++) {
      spawnNpc(true);
    }

    chip.startMusic();
    showBanner('LEVEL 1', 'EAT SMALLER DUCKS!', 1.8);
  }

  function triggerGameOver() {
    state = 'gameover';
    chip.stopMusic();
    chip.playGameOver();
    if (score > bestScore) {
      bestScore = score;
      if (api) api.saveBestScore(bestScore);
    }
  }

  function checkLevelUp() {
    while (levelIdx < LEVELS.length - 1 && growth >= LEVELS[levelIdx + 1].need) {
      levelIdx++;
      player.targetSize = LEVELS[levelIdx].size;
      lives = Math.min(maxLives, lives + 1);
      chip.playGrow();
      scene.spawnShockwave(player.x, player.y, 0.9);

      if (levelIdx === LEVELS.length - 1) {
        showBanner('POND BOSS', 'MAX SIZE +1 LIFE', 3.2);
      } else {
        showBanner(`LEVEL ${LEVELS[levelIdx].level}`, '+1 LIFE', 2.4);
      }

      // Re-evaluate existing hunters: ones now smaller than you become tasty snacks!
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.active && n.size <= player.targetSize * 0.98) {
          n.isHunter = false;
          n.hunterState = 'patrol';
        }
      }
    }
  }

  function updatePlaying(dt) {
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
    if (player.mouthTimer > 0) player.mouthTimer = Math.max(0, player.mouthTimer - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.slurpTimer > 0) player.slurpTimer = Math.max(0, player.slurpTimer - dt);

    // Smoothly grow player size on level up
    player.size += (player.targetSize - player.size) * Math.min(1, dt * 6);

    // Smooth cursor following
    const dx = mouse.x - player.x;
    const dy = mouse.y - player.y;
    const dist = Math.hypot(dx, dy);
    const maxSpeed = 128 + levelIdx * 8;

    if (dist > 1.5) {
      const desiredAngle = Math.atan2(dy, dx);
      player.angle = wrapAngle(player.angle + wrapAngle(desiredAngle - player.angle) * Math.min(1, dt * 13));
      const speed = Math.min(maxSpeed, dist * 6.5);
      player.vx = (dx / dist) * speed;
      player.vy = (dy / dist) * speed;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    } else {
      player.vx *= 0.7;
      player.vy *= 0.7;
    }

    player.x = Math.max(8, Math.min(W - 8, player.x));
    player.y = Math.max(8, Math.min(H - 8, player.y));
    player.wingPhase += dt * (4 + Math.hypot(player.vx, player.vy) * 0.14);

    // Maintain fair duck population (fewer, bigger ducks as you grow!)
    const targetPop = LEVELS[levelIdx].maxDucks;
    const counts = countActiveNpcs();
    if (counts.total < targetPop && Math.random() < dt * 3.8) {
      spawnNpc(false);
    }

    // Generous bite point slightly ahead of player's beak!
    const mouthX = player.x + Math.cos(player.angle) * (player.size * 0.72);
    const mouthY = player.y + Math.sin(player.angle) * (player.size * 0.72);
    const biteRadius = player.size * 0.92;

    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.active) continue;

      // Active slurp pull-in animation right into the yellow duck's beak!
      if (n.slurping) {
        n.slurpT += dt * 7.5;
        n.x += (mouthX - n.x) * Math.min(1, dt * 20);
        n.y += (mouthY - n.y) * Math.min(1, dt * 20);
        n.size = Math.max(5, n.size * (1 - dt * 5));
        if (n.slurpT >= 1) {
          n.active = false;
        }
        continue;
      }

      // Check if hunter (bigger than player) or prey (smaller than player)
      const isBigger = n.size > player.size * 1.03;
      n.isHunter = isBigger;

      const pdx = player.x - n.x;
      const pdy = player.y - n.y;
      const pDist = Math.hypot(pdx, pdy);

      let desiredAngle = n.angle;
      let speed = n.baseSpeed;

      if (isBigger) {
        // Fair hunter AI: chases for a few seconds (~2.8s), then rests (~3.2s)
        n.hunterTimer -= dt;
        if (n.hunterState === 'patrol') {
          if (pDist < 115 && n.hunterTimer <= 0) {
            n.hunterState = 'chase';
            n.hunterTimer = 2.4 + Math.random() * 1.2;
          }
        } else if (n.hunterState === 'chase') {
          desiredAngle = Math.atan2(pdy, pdx);
          speed = n.baseSpeed * 1.65;
          if (n.hunterTimer <= 0 || pDist > 165) {
            n.hunterState = 'rest';
            n.hunterTimer = 2.6 + Math.random() * 1.6;
          }
        } else if (n.hunterState === 'rest') {
          speed = n.baseSpeed * 0.55;
          if (n.hunterTimer <= 0) {
            n.hunterState = 'patrol';
            n.hunterTimer = 1.0;
          }
        }
      } else {
        // Smaller prey gently shy away if player rushes straight at them
        if (pDist < player.size * 2.4) {
          desiredAngle = Math.atan2(-pdy, -pdx);
          speed = n.baseSpeed * 1.25;
        }
      }

      // Slight gentle curve during normal patrol
      if (!isBigger || n.hunterState !== 'chase') {
        desiredAngle += Math.sin(simTime * 1.4 + i * 2.1) * 0.45 * dt;
      }

      const turnRate = isBigger && n.hunterState === 'chase' ? 3.8 : 2.2;
      n.angle = wrapAngle(n.angle + wrapAngle(desiredAngle - n.angle) * Math.min(1, turnRate * dt));
      n.vx = Math.cos(n.angle) * speed;
      n.vy = Math.sin(n.angle) * speed;
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      n.wingPhase += dt * (3.5 + speed * 0.12);

      // Despawn when swimming far off-screen
      const offPad = n.size + 36;
      if (n.x < -offPad || n.x > W + offPad || n.y < -offPad || n.y > H + offPad) {
        n.active = false;
        continue;
      }

      // Collision checks
      if (!isBigger) {
        // Generous bite check (distance from mouth OR player center)
        const dMouth = Math.hypot(n.x - mouthX, n.y - mouthY);
        const dBody = Math.hypot(n.x - player.x, n.y - player.y);
        if (dMouth < biteRadius + n.size * 0.55 || dBody < (player.size + n.size) * 0.72) {
          n.slurping = true;
          n.slurpT = 0;
          player.mouthTimer = 0.28;
          player.slurpTimer = 0.25;

          // Bigger edible ducks give more score & growth!
          const pts = Math.round(10 + n.size * 2.6);
          const growGain = Math.round(10 + n.size * 1.8);
          score += pts;
          growth += growGain;

          if (score > bestScore) {
            bestScore = score;
            if (api) api.saveBestScore(bestScore);
          }

          chip.playEat();
          scene.spawnRipple(n.x, n.y, 13, 20);
          scene.spawnBubble(mouthX, mouthY, 2);
          scene.spawnBubble(n.x, n.y, 1);
          spawnPopup(n.x, n.y - 6, `+${pts}`, '#fff8a0');
          checkLevelUp();
        }
      } else if (player.invulnTimer <= 0) {
        // Tighter, fairer hurt hitbox against bigger hunters
        const dHit = Math.hypot(n.x - player.x, n.y - player.y);
        if (dHit < (player.size + n.size) * 0.54) {
          lives--;
          player.invulnTimer = 1.9; // short blink of safety only after getting hurt
          chip.playHurt();
          scene.spawnRipple(player.x, player.y, 20, 26);
          spawnPopup(player.x, player.y - 8, 'OUCH!', '#ff6b7a');

          // Push hunter away into rest state so it doesn't camp you
          n.hunterState = 'rest';
          n.hunterTimer = 3.5;
          n.angle = Math.atan2(n.y - player.y, n.x - player.x);

          if (lives <= 0) {
            triggerGameOver();
            return;
          }
        }
      }
    }

    // Update floating popups
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      if (!p.active) continue;
      p.life -= dt;
      p.y -= 18 * dt;
      if (p.life <= 0) p.active = false;
    }
  }

  function drawCrosshair(x, y) {
    const cx = Math.round(x);
    const cy = Math.round(y);
    // High-contrast crisp pixel crosshair (dark rim + bright white/yellow ticks)
    ctx.fillStyle = 'rgba(12, 42, 54, 0.85)';
    ctx.fillRect(cx - 5, cy - 1, 4, 3);
    ctx.fillRect(cx + 2, cy - 1, 4, 3);
    ctx.fillRect(cx - 1, cy - 5, 3, 4);
    ctx.fillRect(cx - 1, cy + 2, 3, 4);

    ctx.fillStyle = '#fff9c4';
    ctx.fillRect(cx - 4, cy, 3, 1);
    ctx.fillRect(cx + 2, cy, 3, 1);
    ctx.fillRect(cx, cy - 4, 1, 3);
    ctx.fillRect(cx, cy + 2, 1, 3);
    ctx.fillStyle = '#ff7a18';
    ctx.fillRect(cx, cy, 1, 1);
  }

  function drawHud() {
    const padX = 8;
    const padY = 7;

    // Score top-left
    drawPixelText(`SCORE ${score}`, padX, padY, 2, '#ffffff', '#0b4a56');

    // Hearts right below score
    for (let i = 0; i < maxLives; i++) {
      drawHeart(padX + i * 10, padY + 14, i < lives);
    }

    // Level & Growth bar top-center
    const lvObj = LEVELS[levelIdx];
    const lvLabel = levelIdx === LEVELS.length - 1 ? 'LV 7 BOSS' : `LV ${lvObj.level}`;
    const barW = 76;
    const barH = 6;
    const barX = Math.round((W - barW) * 0.5);
    const barY = padY + 9;

    drawCenteredText(lvLabel, padY, 1, '#fff6a4', '#0b4a56');

    // Growth bar frame
    ctx.fillStyle = 'rgba(8, 54, 66, 0.72)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#126476';
    ctx.fillRect(barX, barY, barW, barH);

    let pct = 1;
    if (levelIdx < LEVELS.length - 1) {
      const startNeed = lvObj.need;
      const nextNeed = LEVELS[levelIdx + 1].need;
      pct = Math.max(0, Math.min(1, (growth - startNeed) / Math.max(1, nextNeed - startNeed)));
    }
    const fillW = Math.round(barW * pct);
    if (fillW > 0) {
      ctx.fillStyle = levelIdx === LEVELS.length - 1 ? '#ff9e2c' : '#ffe02e';
      ctx.fillRect(barX, barY, fillW, barH);
      ctx.fillStyle = '#fff8b8';
      ctx.fillRect(barX, barY, fillW, 2);
    }

    // Best score top-right
    const bestStr = `BEST ${bestScore}`;
    const bestW = measurePixelText(bestStr, 2);
    drawPixelText(bestStr, W - bestW - padX, padY, 2, '#ffe878', '#0b4a56');

    // Bottom hint: ESC QUIT M MUSIC
    const muteTag = chip.isMuted() ? 'M MUSIC OFF' : 'M MUSIC';
    const hint = `ESC QUIT  ${muteTag}`;
    drawCenteredText(hint, H - 10, 1, '#d8fbff', '#0b4a56');

    // Level-up / POND BOSS banner
    if (bannerTimer > 0 && bannerText) {
      const alpha = Math.min(1, bannerTimer * 1.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      const by = Math.round(H * 0.26);
      ctx.fillStyle = 'rgba(10, 56, 68, 0.72)';
      ctx.fillRect(Math.round(W * 0.5 - 78), by - 6, 156, bannerSub ? 32 : 22);
      drawCenteredText(bannerText, by, 2, '#ffe442', '#0a3e4c');
      if (bannerSub) {
        drawCenteredText(bannerSub, by + 15, 1, '#ffffff', '#0a3e4c');
      }
      ctx.restore();
    }
  }

  function drawTitleScreen() {
    // Semi-transparent panel over the live turquoise pond
    const pw = Math.min(W - 24, 210);
    const ph = 122;
    const px = Math.round((W - pw) * 0.5);
    const py = Math.round((H - ph) * 0.5);

    ctx.fillStyle = 'rgba(9, 62, 74, 0.72)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#8ef5ff';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);

    drawCenteredText('DUCKY', py + 11, 3, '#ffe234', '#5c3408');
    drawCenteredText('FEEDING FRENZY', py + 31, 2, '#ffffff', '#0a4452');

    // Showcase the iconic small yellow duck right on the title card!
    const wingBit = Math.sin(simTime * 7) > 0.2 ? 1 : 0;
    DuckMod.drawDuck(ctx, W * 0.5, py + 62, 16, Math.sin(simTime * 1.6) * 0.35, 0, wingBit, false);

    drawCenteredText('EAT SMALLER DUCKS AVOID BIG ONES', py + 84, 1, '#c8f8ff', '#0a4452');

    const blink = Math.floor(simTime * 2.5) % 2 === 0;
    drawCenteredText('CLICK OR SPACE TO PLAY', py + 97, 1, blink ? '#ffe852' : '#ffffff', '#0a4452');
    drawCenteredText(`BEST ${bestScore}   ESC QUIT  M MUSIC`, py + 110, 1, '#a6eff8', '#0a4452');
  }

  function drawGameOverScreen() {
    const pw = Math.min(W - 24, 198);
    const ph = 104;
    const px = Math.round((W - pw) * 0.5);
    const py = Math.round((H - ph) * 0.5);

    ctx.fillStyle = 'rgba(10, 44, 58, 0.82)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#ff98a4';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);

    drawCenteredText('GAME OVER', py + 12, 3, '#ff6478', '#3c1018');
    drawCenteredText(`SCORE ${score}`, py + 36, 2, '#ffffff', '#0a3a46');
    drawCenteredText(`BEST  ${bestScore}`, py + 52, 2, '#ffe442', '#0a3a46');
    drawCenteredText(`REACHED LEVEL ${LEVELS[levelIdx].level}`, py + 69, 1, '#bdf6ff', '#0a3a46');

    const blink = Math.floor(simTime * 2.5) % 2 === 0;
    drawCenteredText('CLICK OR SPACE TO RETRY', py + 82, 1, blink ? '#ffe852' : '#ffffff', '#0a3a46');
    drawCenteredText('ESC QUIT  M MUSIC', py + 93, 1, '#a6eff8', '#0a3a46');
  }

  function render() {
    if (W <= 0 || H <= 0) return;

    scene.drawBackground(ctx);

    // Shadows for all NPC ducks + player duck
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.active) continue;
      DuckMod.drawDuckShadow(ctx, n.x, n.y, n.size, n.angle);
    }
    if (state === 'playing') {
      DuckMod.drawDuckShadow(ctx, player.x, player.y, player.size, player.angle);
    }

    scene.drawWaterEffects(ctx);
    scene.drawLilyPads(ctx);

    // Draw smaller ducks first, then player, then bigger hunters on top so danger reads clearly!
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.active || n.isHunter) continue;
      const wBit = Math.sin(n.wingPhase) > 0.25 ? 1 : 0;
      DuckMod.drawDuck(ctx, n.x, n.y, n.size, n.angle, n.variety, wBit, false);
    }

    if (state === 'playing') {
      // Blink briefly only while invulnerable after getting hurt
      const visible = player.invulnTimer <= 0 || (Math.floor(player.invulnTimer * 14) % 2 === 0);
      if (visible) {
        const pwBit = Math.sin(player.wingPhase) > 0.25 ? 1 : 0;
        const mouthOpen = player.mouthTimer > 0;
        // Player is ALWAYS variety 0 — the iconic small yellow rubber duck!
        DuckMod.drawDuck(ctx, player.x, player.y, player.size, player.angle, 0, pwBit, mouthOpen);
      }
    }

    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.active || !n.isHunter) continue;
      const wBit = Math.sin(n.wingPhase) > 0.25 ? 1 : 0;
      const mouthOpen = n.hunterState === 'chase';
      DuckMod.drawDuck(ctx, n.x, n.y, n.size, n.angle, n.variety, wBit, mouthOpen);
    }

    scene.drawOverlay(ctx);

    // Floating score popups
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      if (!p.active) continue;
      drawPixelText(p.text, Math.round(p.x - 8), Math.round(p.y), 1, p.color, '#093c48');
    }

    if (state === 'playing') {
      drawHud();
    } else if (state === 'title') {
      drawTitleScreen();
    } else if (state === 'gameover') {
      drawHud();
      drawGameOverScreen();
    }

    // Always draw crisp pixel crosshair at cursor
    drawCrosshair(mouse.x, mouse.y);
  }

  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min(0.08, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;
    simTime += dt;

    scene.update(dt);

    if (state === 'playing') {
      updatePlaying(dt);
    } else {
      // Gentle background pond life on title/gameover screens
      titleDuckAngle += dt;
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (!n.active) continue;
        n.x += n.vx * dt * 0.5;
        n.y += n.vy * dt * 0.5;
        n.wingPhase += dt * 3.5;
        if (n.x < -30) n.x = W + 25;
        if (n.x > W + 30) n.x = -25;
        if (n.y < -30) n.y = H + 25;
        if (n.y > H + 30) n.y = -25;
      }
    }

    render();
    requestAnimationFrame(frame);
  }

  function resize() {
    const ww = window.innerWidth;
    const wh = window.innerHeight;
    if (ww < 16 || wh < 16) {
      setTimeout(resize, 50);
      return;
    }
    W = Math.max(120, Math.ceil(ww / PIXEL_SCALE));
    H = Math.max(90, Math.ceil(wh / PIXEL_SCALE));
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;
    scene.resize(W, H);

    if (!mouse.active) {
      mouse.x = W * 0.72;
      mouse.y = H * 0.64;
    }
  }

  // Input handlers
  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX / PIXEL_SCALE;
    mouse.y = e.clientY / PIXEL_SCALE;
    mouse.active = true;
  });

  window.addEventListener('mousedown', () => {
    if (state === 'title' || state === 'gameover') {
      startNewGame();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      chip.destroy();
      if (api) api.quitGame();
      else window.close();
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      chip.toggleMute();
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && (state === 'title' || state === 'gameover')) {
      e.preventDefault();
      startNewGame();
    }
  });

  window.addEventListener('resize', resize);
  window.addEventListener('beforeunload', () => chip.destroy());

  // Initialize
  resize();
  // Seed a few decorative swimming ducks behind title screen
  for (let i = 0; i < 8; i++) {
    spawnNpc(true);
  }

  if (api) {
    api.getGameSettings()
      .then((s) => {
        if (s) {
          bestScore = Number(s.bestScore) || 0;
          if (s.theme) scene.setTheme(s.theme);
        }
      })
      .catch(() => {});
  } else {
    const params = new URLSearchParams(window.location.search);
    const tParam = params.get('theme');
    if (tParam === 'winter' || tParam === 'night' || tParam === 'tropical') {
      scene.setTheme(tParam);
    }
    if (params.get('play') === '1') {
      bestScore = 420;
      startNewGame();
      score = 185;
      growth = 135;
      levelIdx = 1;
      player.size = LEVELS[1].size;
      player.targetSize = LEVELS[1].size;
      mouse.x = W * 0.62;
      mouse.y = H * 0.44;
      mouse.active = true;
      for (let k = 0; k < 20; k++) {
        scene.update(0.05);
        updatePlaying(0.05);
      }
    }
  }

  requestAnimationFrame(frame);

  // Hook for automated screenshot verification
  window.__duckyGameDebug = {
    start: startNewGame,
    getState: () => ({ state, score, bestScore, level: LEVELS[levelIdx].level, lives }),
    triggerBossBanner: () => {
      levelIdx = LEVELS.length - 1;
      player.size = LEVELS[levelIdx].size;
      player.targetSize = LEVELS[levelIdx].size;
      showBanner('POND BOSS', 'MAX SIZE +1 LIFE', 5);
    }
  };
})();
