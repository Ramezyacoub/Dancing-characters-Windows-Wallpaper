'use strict';

// The duck pond simulation brain, calm wandering, cursor reactions, feeding,
// all 10 synchronized beat dances, puffer duck behavior, adaptive FPS cap,
// battery saver, sleep handling, and watchdog heartbeat.

(function () {
  const api = window.duckyAPI;
  const SceneMod = window.DuckyScene;
  const DuckMod = window.DuckyRenderer;
  const MusicMod = window.DuckyMusic;

  const PIXEL_SCALE = SceneMod.PIXEL_SCALE; // 1 pond pixel = 3 screen points
  const ALL_MOVES = [
    'Ring',
    'Heart',
    'Wave',
    'Conga',
    'Flower',
    'March',
    'Twins',
    'Spiral',
    'Starburst',
    'Scatter'
  ];

  const canvas = document.getElementById('pond');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const scene = SceneMod.createScene();
  const mouseWorld = window.DuckyMouseWorld ? window.DuckyMouseWorld.createMouseWorld() : null;
  const music = MusicMod.createMusicEngine((status) => {
    if (api) api.reportMusicStatus(status);
  });

  // App state
  let settings = {
    mode: 'duck', // 'duck' | 'mouse'
    danceToMusic: true,
    demoDance: false,
    duckCount: 10,
    pufferDuck: true,
    batterySaver: 'on-battery',
    theme: 'tropical',
    mouseTheme: 'day'
  };
  let power = {
    sleeping: false,
    onBattery: false,
    batterySaver: 'on-battery'
  };
  let gameActive = false;

  // Pond dimensions in low-res pond pixels
  let pondW = 0;
  let pondH = 0;
  let ready = false;

  // Flock state
  let ducks = [];
  let puffer = null;

  // Cute dancing frog state (ONLY appears when music plays: leaps from water onto lily pad,
  // dances/swings/shakes/spins humorously on the beat, then jumps back into water & disappears!)
  const frog = {
    state: 'hidden', // 'hidden' | 'jumping-in' | 'dancing' | 'jumping-out'
    padIdx: 0,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    jumpT: 0,
    angle: 0,
    baseAngle: 0,
    pose: 0,
    airHeight: 0,
    danceTimer: 0,
    routine: 0,      // 0: swing-wave, 1: crazy-shake, 2: spin-round, 3: boogie-hop
    hopBoost: 0,
    size: 9.5
  };

  // Cursor state (in pond pixel coordinates)
  const cursor = {
    x: -1000,
    y: -1000,
    vx: 0,
    vy: 0,
    speed: 0,
    lastMoveTime: -10,
    stoppedRippleDone: true
  };

  // Dance choreography state
  let moveDeck = [];
  let currentMove = 'Ring';
  let forcedMove = null;
  let beatsInMove = 0;
  let danceTime = 0;
  let beatPulse = 0;
  let starburstBlast = 0;
  let marchStep = 0;
  let danceBlend = 0; // smooth transition 0 (calm) .. 1 (dancing)

  // Timing & watchdog telemetry
  let frameCount = 0;
  let lastFrameTs = performance.now();
  let loopTimer = null;
  let simTime = 0;
  let measuredFps = 12;
  let fpsAccum = 0;
  let fpsFrames = 0;

  // Reusable helper math
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function lerpAngle(curr, target, t) {
    return curr + wrapAngle(target - curr) * t;
  }

  function shuffleDeck(avoidFirst) {
    const arr = ALL_MOVES.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    if (avoidFirst && arr[0] === avoidFirst && arr.length > 1) {
      const tmp = arr[0];
      arr[0] = arr[1];
      arr[1] = tmp;
    }
    return arr;
  }

  function nextDanceMove() {
    if (forcedMove) {
      currentMove = forcedMove;
      return;
    }
    if (moveDeck.length === 0) {
      moveDeck = shuffleDeck(currentMove);
    }
    currentMove = moveDeck.shift();
    beatsInMove = 0;
    starburstBlast = 0;
    marchStep = 0;
  }

  // Build flock of ducks: Classic Yellow Ducky (#0) is the main character & prominently represented,
  // alongside the full colorful cast of all 14 distinct rubber duck varieties!
  function syncFlockCount(count) {
    const target = Math.max(4, Math.min(32, count || 10));
    const numVarieties = DuckMod.VARIETIES.length;

    while (ducks.length < target) {
      const idx = ducks.length;
      // Ensure Classic Yellow Ducky is duck #0 and appears every 4th duck (~30% of pond),
      // while cycling cleanly through all 14 distinct varieties!
      let varietyIdx;
      if (idx === 0 || idx % 4 === 0) {
        varietyIdx = 0; // Classic Yellow Ducky (main character!)
      } else {
        varietyIdx = 1 + ((idx - 1) % (numVarieties - 1));
      }

      // Varied sizes: small cute ducklings, medium classic ducks, a couple of big calm ones
      let size;
      if (varietyIdx === 12) {
        size = 14 + Math.random() * 1.5; // Cocoa Calm is a big calm duck
      } else if (idx === 0) {
        size = 11.5; // Classic Yellow main duck
      } else if (idx % 5 === 2) {
        size = 9.0 + Math.random() * 1.4; // cute small duckling
      } else if (idx % 7 === 3) {
        size = 13.5 + Math.random() * 1.5; // plump larger duck
      } else {
        size = 10.5 + Math.random() * 2.2;
      }

      const margin = 28;
      const x = margin + Math.random() * Math.max(40, pondW - margin * 2);
      const y = margin + Math.random() * Math.max(40, pondH - margin * 2);
      const angle = Math.random() * Math.PI * 2;

      ducks.push({
        id: idx,
        variety: varietyIdx,
        size,
        x,
        y,
        vx: Math.cos(angle) * 14,
        vy: Math.sin(angle) * 14,
        angle,
        baseSpeed: 13 + Math.random() * 9 + (size < 10.5 ? 3 : 0),
        turnBias: (Math.random() - 0.5) * 0.7,
        wanderTimer: 1.5 + Math.random() * 4.0,
        pauseTimer: 0,
        followIdx: -1,
        wingPhase: Math.random() * Math.PI * 2,
        mouthTimer: 0,
        scareTimer: 0,
        rippleCooldown: 0,
        pulseBoost: 0
      });
    }

    if (ducks.length > target) {
      ducks.length = target;
    }
  }

  function ensurePuffer() {
    if (settings.pufferDuck && !puffer) {
      puffer = {
        x: pondW * 0.62,
        y: pondH * 0.58,
        angle: Math.random() * Math.PI * 2,
        speed: 10,
        size: 9.5,
        puff: 0,
        puffHold: 0,
        wanderTimer: 2.0,
        turnBias: 0.25
      };
    } else if (!settings.pufferDuck) {
      puffer = null;
    }
  }

  // Reusable out target object for dance formations (zero allocations!)
  const danceTarget = { x: 0, y: 0, angle: 0, useAngle: false };

  function computeDanceTarget(duck, idx, total, move, t, pulse, out) {
    const cx = pondW * 0.5;
    const cy = pondH * 0.5;
    const minDim = Math.min(pondW, pondH);
    const rx = pondW * 0.34;
    const ry = pondH * 0.34;
    const frac = idx / Math.max(1, total);

    out.useAngle = false;

    switch (move) {
      case 'Ring': {
        // Big clear circle around center, expanding slightly on every beat
        const radius = minDim * 0.32 + pulse * 6;
        const ang = frac * Math.PI * 2 + t * 0.72;
        out.x = cx + Math.cos(ang) * radius * 1.18;
        out.y = cy + Math.sin(ang) * radius * 0.92;
        out.angle = ang + Math.PI * 0.5;
        out.useAngle = true;
        break;
      }

      case 'Heart': {
        // Classic parametric heart shape traced together around center
        const u = frac * Math.PI * 2 + t * 0.58;
        const scale = (minDim * 0.021) * (1 + pulse * 0.08);
        const hx = 16 * Math.pow(Math.sin(u), 3);
        const hy = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u));
        out.x = cx + hx * scale;
        out.y = cy + hy * scale;
        break;
      }

      case 'Wave': {
        // Line up across pond and ripple like a stadium wave
        const span = pondW * 0.74;
        const lx = pondW * 0.13 + (total > 1 ? (idx / (total - 1)) * span : span * 0.5);
        const waveY = Math.sin(t * 4.4 - idx * 0.62) * (pondH * 0.22 + pulse * 8);
        out.x = lx;
        out.y = cy + waveY;
        break;
      }

      case 'Conga': {
        // Follow-the-leader snaking line winding across the whole pond
        const lag = idx * 0.32;
        const lt = t * 1.25 - lag;
        out.x = cx + Math.sin(lt * 0.85) * rx * 1.12;
        out.y = cy + Math.sin(lt * 1.7) * ry * 0.86;
        break;
      }

      case 'Flower': {
        // Blooming flower petals: loops out from center and back on the beat
        const petals = 5;
        const baseAng = frac * Math.PI * 2 + t * 0.42;
        const petalWave = Math.abs(Math.sin(t * 2.1 + idx * 0.65));
        const rad = minDim * (0.10 + petalWave * 0.30) + pulse * 5;
        const swirl = baseAng + Math.sin(t * 2.1 + idx * 0.65) * 0.35;
        out.x = cx + Math.cos(swirl) * rad * 1.15;
        out.y = cy + Math.sin(swirl) * rad * 0.92;
        break;
      }

      case 'March': {
        // Crisp formation rows that step forward on every beat
        const cols = Math.max(2, Math.ceil(Math.sqrt(total * 1.35)));
        const rows = Math.ceil(total / cols);
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const rowDir = row % 2 === 0 ? 1 : -1;
        const stepOffset = ((marchStep * 22 + pulse * 8) * rowDir);
        const spacingX = (pondW * 0.72) / Math.max(1, cols);
        const spacingY = (pondH * 0.60) / Math.max(1, rows);
        let mx = pondW * 0.14 + col * spacingX + stepOffset;
        const wrapW = pondW * 0.84;
        mx = ((mx - pondW * 0.08) % wrapW + wrapW) % wrapW + pondW * 0.08;
        const my = pondH * 0.22 + (row + 0.5) * spacingY;
        out.x = mx;
        out.y = my;
        out.angle = rowDir > 0 ? 0 : Math.PI;
        out.useAngle = true;
        break;
      }

      case 'Twins': {
        // Pairs that mirror each other symmetrically left & right
        const pairIdx = Math.floor(idx / 2);
        const isRight = idx % 2 === 1;
        const pairCount = Math.max(1, Math.ceil(total / 2));
        const pFrac = pairIdx / pairCount;
        const ang = t * 1.5 + pFrac * Math.PI * 2;
        const dx = pondW * (0.12 + 0.24 * (0.5 + 0.5 * Math.cos(ang))) + pulse * 5;
        const dy = Math.sin(ang) * pondH * 0.32;
        out.x = isRight ? cx + dx : cx - dx;
        out.y = cy + dy;
        break;
      }

      case 'Spiral': {
        // Spiral smoothly inward and outward
        const breathe = 0.5 + 0.5 * Math.sin(t * 1.45);
        const turns = 2.1;
        const ang = frac * Math.PI * 2 * turns + t * 1.35;
        const rad = minDim * (0.06 + (0.08 + frac * 0.32) * (0.38 + breathe * 0.62)) + pulse * 4;
        out.x = cx + Math.cos(ang) * rad * 1.15;
        out.y = cy + Math.sin(ang) * rad * 0.92;
        break;
      }

      case 'Starburst': {
        // Burst outward from center on big hits / beats, then regroup tightly
        const ang = frac * Math.PI * 2 + t * 0.28;
        const burst = Math.max(starburstBlast, pulse * 0.72);
        const rad = minDim * (0.08 + burst * 0.34);
        out.x = cx + Math.cos(ang) * rad * 1.18;
        out.y = cy + Math.sin(ang) * rad * 0.92;
        break;
      }

      case 'Scatter':
      default: {
        // Dart apart toward edges between beats and snap sharply back into cluster on the beat
        const snap = pulse; // 1 right on beat, decays to 0 before next beat
        const ang = frac * Math.PI * 2 + Math.floor(beatsInMove / 2) * 0.7;
        const outerR = minDim * 0.39;
        const innerR = minDim * 0.11;
        const rad = outerR * (1 - snap * 0.72) + innerR * (snap * 0.72);
        out.x = cx + Math.cos(ang) * rad * 1.2;
        out.y = cy + Math.sin(ang) * rad * 0.9;
        break;
      }
    }
  }

  function updateCalmDuck(d, idx, dt) {
    // 1) Look for nearby food pellets first
    const pellets = scene.pellets;
    let bestPellet = null;
    let bestDistSq = 125 * 125;

    for (let i = 0; i < pellets.length; i++) {
      const p = pellets[i];
      if (!p.active) continue;
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestPellet = p;
      }
    }

    let desiredAngle = d.angle;
    let desiredSpeed = d.baseSpeed;

    // 2) Cursor scatter check (ignore slow cursor, scatter if fast cursor passes nearby!)
    const cdx = d.x - cursor.x;
    const cdy = d.y - cursor.y;
    const cDist = Math.hypot(cdx, cdy);
    if (cursor.speed > 58 && cDist < 58) {
      d.scareTimer = 1.25;
      desiredAngle = Math.atan2(cdy, cdx);
      desiredSpeed = d.baseSpeed * 2.55;
      if (d.rippleCooldown <= 0) {
        scene.spawnRipple(d.x, d.y, 13, 18);
        scene.spawnBubble(d.x, d.y, 1);
        d.rippleCooldown = 0.45;
      }
    } else if (d.scareTimer > 0) {
      d.scareTimer -= dt;
      desiredSpeed = d.baseSpeed * (1 + d.scareTimer * 1.1);
    } else if (bestPellet) {
      // Race toward food pellet!
      const dx = bestPellet.x - d.x;
      const dy = bestPellet.y - d.y;
      desiredAngle = Math.atan2(dy, dx);
      desiredSpeed = d.baseSpeed * 1.95;

      // Eat if beak reaches pellet
      const beakX = d.x + Math.cos(d.angle) * (d.size * 0.72);
      const beakY = d.y + Math.sin(d.angle) * (d.size * 0.72);
      if (Math.hypot(bestPellet.x - beakX, bestPellet.y - beakY) < d.size * 0.55 + 3) {
        bestPellet.active = false;
        d.mouthTimer = 0.35;
        d.pulseBoost = 0.8;
        scene.spawnRipple(bestPellet.x, bestPellet.y, 12, 16);
        scene.spawnBubble(bestPellet.x, bestPellet.y, 2);
        scene.spawnBubble(bestPellet.x + 2, bestPellet.y - 1, 1);
      }
    } else {
      // Calm wandering in long curves, occasional pauses, occasional friendly following
      d.wanderTimer -= dt;
      if (d.wanderTimer <= 0) {
        d.wanderTimer = 2.0 + Math.random() * 4.5;
        if (Math.random() < 0.20) {
          d.pauseTimer = 1.0 + Math.random() * 2.2;
          d.followIdx = -1;
        } else if (Math.random() < 0.28 && ducks.length > 1) {
          const pick = Math.floor(Math.random() * ducks.length);
          d.followIdx = pick !== idx ? pick : -1;
        } else {
          d.followIdx = -1;
          d.turnBias = (Math.random() - 0.5) * 0.65;
        }
      }

      if (d.pauseTimer > 0) {
        d.pauseTimer -= dt;
        desiredSpeed = d.baseSpeed * 0.16;
      } else if (d.followIdx >= 0 && d.followIdx < ducks.length) {
        const leader = ducks[d.followIdx];
        const fdx = leader.x - Math.cos(leader.angle) * (leader.size * 1.8) - d.x;
        const fdy = leader.y - Math.sin(leader.angle) * (leader.size * 1.8) - d.y;
        const fdist = Math.hypot(fdx, fdy);
        if (fdist > 14 && fdist < 130) {
          desiredAngle = Math.atan2(fdy, fdx);
          desiredSpeed = Math.min(d.baseSpeed * 1.25, leader.baseSpeed * 1.08);
        } else {
          d.followIdx = -1;
        }
      } else {
        desiredAngle = d.angle + d.turnBias * dt;
      }
    }

    // Soft edge avoidance
    const margin = 22;
    let steerX = Math.cos(desiredAngle);
    let steerY = Math.sin(desiredAngle);
    if (d.x < margin) steerX += (margin - d.x) / margin * 1.6;
    if (d.x > pondW - margin) steerX -= (d.x - (pondW - margin)) / margin * 1.6;
    if (d.y < margin) steerY += (margin - d.y) / margin * 1.6;
    if (d.y > pondH - margin) steerY -= (d.y - (pondH - margin)) / margin * 1.6;

    // Gentle separation from overlapping neighbors
    for (let j = 0; j < ducks.length; j++) {
      if (j === idx) continue;
      const o = ducks[j];
      const sdx = d.x - o.x;
      const sdy = d.y - o.y;
      const minSep = (d.size + o.size) * 0.92;
      const d2 = sdx * sdx + sdy * sdy;
      if (d2 > 0.01 && d2 < minSep * minSep) {
        const dist = Math.sqrt(d2);
        const push = (minSep - dist) / minSep;
        steerX += (sdx / dist) * push * 1.4;
        steerY += (sdy / dist) * push * 1.4;
      }
    }

    const finalAngle = Math.atan2(steerY, steerX);
    const angleDiff = wrapAngle(finalAngle - d.angle);
    const turnRate = bestPellet || d.scareTimer > 0 ? 6.5 : 2.6;
    d.angle = wrapAngle(d.angle + angleDiff * Math.min(1, turnRate * dt));

    // Ripple on sharp turns
    if (Math.abs(angleDiff) > 0.72 && d.rippleCooldown <= 0) {
      scene.spawnRipple(d.x, d.y, 11, 14);
      d.rippleCooldown = 0.6;
    }

    const boost = 1 + d.pulseBoost * 0.6;
    d.vx = Math.cos(d.angle) * desiredSpeed * boost;
    d.vy = Math.sin(d.angle) * desiredSpeed * boost;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
  }

  function updateDancingDuck(d, idx, dt) {
    computeDanceTarget(d, idx, ducks.length, currentMove, danceTime, beatPulse, danceTarget);

    const dx = danceTarget.x - d.x;
    const dy = danceTarget.y - d.y;
    const dist = Math.hypot(dx, dy);

    // Smooth responsive steering into formation
    const moveSpeed = Math.min(135, dist * 4.2 + beatPulse * 24);
    if (dist > 1.5) {
      const targetAngle = Math.atan2(dy, dx);
      d.angle = lerpAngle(d.angle, targetAngle, Math.min(1, 9.0 * dt));
      d.vx = (dx / dist) * moveSpeed + Math.cos(d.angle) * beatPulse * 14;
      d.vy = (dy / dist) * moveSpeed + Math.sin(d.angle) * beatPulse * 14;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    } else if (danceTarget.useAngle) {
      d.angle = lerpAngle(d.angle, danceTarget.angle, Math.min(1, 7.0 * dt));
    }

    // Subtle beat pulse forward nudge
    if (beatPulse > 0.55) {
      d.x += Math.cos(d.angle) * beatPulse * 10 * dt;
      d.y += Math.sin(d.angle) * beatPulse * 10 * dt;
    }
  }

  function updatePuffer(dt, bassHit) {
    if (!puffer) return;
    const p = puffer;

    const cDist = Math.hypot(p.x - cursor.x, p.y - cursor.y);
    if (cDist < 42 || bassHit) {
      p.puffHold = Math.max(p.puffHold, bassHit ? 1.15 : 0.9);
      if (p.puff < 0.45) {
        scene.spawnRipple(p.x, p.y, 14, 18);
        scene.spawnBubble(p.x, p.y - 2, 2);
      }
    }

    if (p.puffHold > 0) {
      p.puffHold -= dt;
      p.puff = Math.min(1, p.puff + dt * 5.2);
    } else {
      p.puff = Math.max(0, p.puff - dt * 1.4);
    }

    p.wanderTimer -= dt;
    if (p.wanderTimer <= 0) {
      p.wanderTimer = 2.0 + Math.random() * 3.5;
      p.turnBias = (Math.random() - 0.5) * 0.8;
    }

    let angle = p.angle + p.turnBias * dt;
    const margin = 26;
    let sx = Math.cos(angle);
    let sy = Math.sin(angle);
    if (p.x < margin) sx += 1.4;
    if (p.x > pondW - margin) sx -= 1.4;
    if (p.y < margin) sy += 1.4;
    if (p.y > pondH - margin) sy -= 1.4;

    p.angle = lerpAngle(p.angle, Math.atan2(sy, sx), Math.min(1, 2.5 * dt));
    const sp = p.speed * (1 - p.puff * 0.55);
    p.x = Math.max(12, Math.min(pondW - 12, p.x + Math.cos(p.angle) * sp * dt));
    p.y = Math.max(12, Math.min(pondH - 12, p.y + Math.sin(p.angle) * sp * dt));
  }

  function updateFrog(dt, dancing, beatHit, bassHit) {
    const pads = scene.lilyPads;
    if (!pads || pads.length === 0) return;

    if (dancing) {
      if (frog.state === 'hidden') {
        // Pick a lily pad (preferring pads with open space like index 1, 4, 0, 2, 3)
        const order = [1, 4, 0, 2, 3];
        const chosen = order[Math.floor(Math.random() * order.length)] % pads.length;
        frog.padIdx = chosen;
        const pad = pads[chosen];
        // Launch from open water toward center side of the lily pad
        const toCenterAng = Math.atan2(pondH * 0.5 - pad.y, pondW * 0.5 - pad.x);
        const launchDist = pad.radius + 22;
        frog.startX = pad.x + Math.cos(toCenterAng) * launchDist;
        frog.startY = pad.y + Math.sin(toCenterAng) * launchDist;
        frog.x = frog.startX;
        frog.y = frog.startY;
        frog.angle = Math.atan2(pad.y - frog.startY, pad.x - frog.startX);
        frog.jumpT = 0;
        frog.airHeight = 0;
        frog.pose = 3;
        frog.routine = 0;
        frog.danceTimer = 0;
        frog.hopBoost = 0;
        frog.state = 'jumping-in';

        // Splash ripple & bubbles as frog leaps out of the water!
        scene.spawnRipple(frog.startX, frog.startY, 16, 20);
        scene.spawnBubble(frog.startX, frog.startY, 2);
        scene.spawnBubble(frog.startX + 3, frog.startY - 2, 1);
        scene.spawnBubble(frog.startX - 2, frog.startY + 2, 1);
      } else if (frog.state === 'jumping-out') {
        // Music came back mid-exit: hop right back onto the lily pad!
        frog.startX = frog.x;
        frog.startY = frog.y;
        frog.jumpT = 0;
        frog.state = 'jumping-in';
      }
    } else {
      // Music stopped: leap off the lily pad back into the water and disappear!
      if (frog.state === 'dancing' || frog.state === 'jumping-in') {
        const pad = pads[frog.padIdx % pads.length];
        const toCenterAng = Math.atan2(pondH * 0.5 - pad.y, pondW * 0.5 - pad.x) + (Math.random() - 0.5) * 0.6;
        const splashDist = pad.radius + 24;
        frog.startX = frog.x;
        frog.startY = frog.y;
        frog.endX = pad.x + Math.cos(toCenterAng) * splashDist;
        frog.endY = pad.y + Math.sin(toCenterAng) * splashDist;
        frog.angle = Math.atan2(frog.endY - frog.startY, frog.endX - frog.startX);
        frog.jumpT = 0;
        frog.pose = 3;
        frog.state = 'jumping-out';
        scene.spawnRipple(pad.x, pad.y, pad.radius + 8, 16);
      }
    }

    if (frog.state === 'hidden') return;

    const pad = pads[frog.padIdx % pads.length];

    if (frog.state === 'jumping-in') {
      frog.jumpT = Math.min(1, frog.jumpT + dt * 1.65);
      const ease = 1 - Math.pow(1 - frog.jumpT, 2);
      frog.x = frog.startX + (pad.x - frog.startX) * ease;
      frog.y = frog.startY + (pad.y - frog.startY) * ease;
      frog.airHeight = Math.sin(frog.jumpT * Math.PI) * 1.15;
      frog.pose = 3;
      frog.angle = Math.atan2(pad.y - frog.startY, pad.x - frog.startX);

      if (frog.jumpT >= 1) {
        frog.state = 'dancing';
        frog.airHeight = 0;
        frog.baseAngle = Math.atan2(pondH * 0.5 - pad.y, pondW * 0.5 - pad.x);
        frog.angle = frog.baseAngle;
        frog.pose = 1;
        // Cute bounce ripple around lily pad on touchdown!
        scene.spawnRipple(pad.x, pad.y, pad.radius + 7, 16);
      }
    } else if (frog.state === 'dancing') {
      frog.danceTimer += dt;
      frog.hopBoost = Math.max(0, frog.hopBoost - dt * 3.2);

      // Cycle funny dance routines every 4 beats!
      if (beatHit) {
        if (beatsInMove % 4 === 0) {
          frog.routine = (frog.routine + 1) % 4;
        }
        frog.hopBoost = Math.max(frog.hopBoost, 0.45);
      }
      if (bassHit) {
        frog.hopBoost = 1.0;
        scene.spawnBubble(pad.x + (Math.random() - 0.5) * 10, pad.y - 4, 2);
      }

      const t = frog.danceTimer;
      let ox = 0;
      let oy = 0;

      if (frog.routine === 0) {
        // Funny SWING & WAVE arms side to side!
        const sway = Math.sin(t * 7.5);
        ox = sway * 3.6;
        oy = Math.abs(sway) * -1.4;
        frog.angle = frog.baseAngle + sway * 0.55;
        frog.pose = sway >= 0 ? 1 : 2;
        frog.airHeight = frog.hopBoost * 0.55;
      } else if (frog.routine === 1) {
        // Hilarious rapid SHAKE / WIGGLE!
        const shake = Math.sin(t * 28.0);
        ox = shake * 2.2;
        oy = Math.cos(t * 22.0) * 1.5;
        frog.angle = frog.baseAngle + shake * 0.48;
        frog.pose = Math.floor(t * 10) % 2 === 0 ? 1 : 2;
        frog.airHeight = Math.max(0, Math.sin(t * 14) * 0.35) + frog.hopBoost * 0.4;
      } else if (frog.routine === 2) {
        // Joyful TURN ROUND / 360 SPIN on the lily pad!
        frog.angle = wrapAngle(frog.angle + dt * 10.5);
        ox = Math.cos(t * 6) * 2.0;
        oy = Math.sin(t * 6) * 2.0;
        frog.pose = Math.floor(t * 8) % 2 === 0 ? 1 : 2;
        frog.airHeight = frog.hopBoost * 0.65;
      } else {
        // Funny BOOGIE HOPS in place!
        const hop = Math.abs(Math.sin(t * 7.2));
        ox = Math.sin(t * 3.6) * 3.0;
        oy = 0;
        frog.angle = frog.baseAngle + Math.sin(t * 7.2) * 0.4;
        frog.airHeight = hop * 0.78 + frog.hopBoost * 0.35;
        frog.pose = hop > 0.52 ? 3 : (Math.sin(t * 3.6) >= 0 ? 1 : 2);
      }

      frog.x = pad.x + ox;
      frog.y = pad.y + oy;
    } else if (frog.state === 'jumping-out') {
      frog.jumpT = Math.min(1, frog.jumpT + dt * 1.65);
      const ease = frog.jumpT;
      frog.x = frog.startX + (frog.endX - frog.startX) * ease;
      frog.y = frog.startY + (frog.endY - frog.startY) * ease;
      frog.airHeight = Math.sin(frog.jumpT * Math.PI) * 1.1;
      frog.pose = 3;

      if (frog.jumpT >= 1) {
        // Splash back into water and vanish!
        scene.spawnRipple(frog.endX, frog.endY, 18, 22);
        scene.spawnBubble(frog.endX, frog.endY, 2);
        scene.spawnBubble(frog.endX + 3, frog.endY - 2, 2);
        scene.spawnBubble(frog.endX - 3, frog.endY + 1, 1);
        frog.state = 'hidden';
        frog.airHeight = 0;
      }
    }
  }

  function step(dt) {
    simTime += dt;

    // Cursor stop ripple detection
    cursor.speed *= Math.pow(0.05, dt);
    if (!cursor.stoppedRippleDone && simTime - cursor.lastMoveTime > 0.22 && cursor.x > 0 && cursor.y > 0) {
      scene.spawnRipple(cursor.x, cursor.y, 14, 14);
      cursor.stoppedRippleDone = true;
    }

    // Update music & beat clock
    const m = music.update(dt);
    const dancing = m.active;

    if (settings.mode === 'mouse' && mouseWorld) {
      danceBlend = dancing ? Math.min(1, danceBlend + dt * 3.0) : Math.max(0, danceBlend - dt * 2.5);
      const mouseActive = mouseWorld.step(dt, m, cursor);
      return dancing || mouseActive;
    }

    if (dancing) {
      danceBlend = Math.min(1, danceBlend + dt * 2.5);
      danceTime += dt;

      if (m.beat) {
        beatPulse = 1.0;
        beatsInMove++;
        marchStep++;
        if (currentMove === 'Starburst' && beatsInMove % 2 === 1) {
          starburstBlast = 1.0;
        }
        if (beatsInMove >= 16) {
          nextDanceMove();
        }
      }

      if (m.bassHit) {
        scene.spawnShockwave(pondW * 0.5, pondH * 0.5, m.bassStrength);
        starburstBlast = 1.0;
      }
    } else {
      danceBlend = Math.max(0, danceBlend - dt * 1.4);
    }

    beatPulse = Math.max(0, beatPulse - dt * 3.8);
    starburstBlast = Math.max(0, starburstBlast - dt * 1.9);

    scene.update(dt);

    // Update every duck
    for (let i = 0; i < ducks.length; i++) {
      const d = ducks[i];
      if (d.mouthTimer > 0) d.mouthTimer = Math.max(0, d.mouthTimer - dt);
      if (d.rippleCooldown > 0) d.rippleCooldown = Math.max(0, d.rippleCooldown - dt);
      if (d.pulseBoost > 0) d.pulseBoost = Math.max(0, d.pulseBoost - dt * 2.5);

      if (dancing) {
        updateDancingDuck(d, i, dt);
        d.wingPhase += dt * (9.5 + beatPulse * 10);
      } else {
        updateCalmDuck(d, i, dt);
        const speedMag = Math.hypot(d.vx, d.vy);
        d.wingPhase += dt * (2.6 + speedMag * 0.16);
      }

      // Clamp gracefully inside pond
      d.x = Math.max(8, Math.min(pondW - 8, d.x));
      d.y = Math.max(8, Math.min(pondH - 8, d.y));
    }

    updatePuffer(dt, m.bassHit);
    updateFrog(dt, dancing, m.beat, m.bassHit);
    return dancing;
  }

  function render() {
    if (!ready || pondW <= 0 || pondH <= 0) return;

    if (settings.mode === 'mouse' && mouseWorld) {
      mouseWorld.render(ctx, danceBlend > 0.3);
      frameCount++;
      return;
    }

    // 1. Pre-rendered warm sand floor + Hawaii turquoise water + Voronoi caustics
    scene.drawBackground(ctx);

    // 2. Soft duck shadows on the sand floor below the water
    for (let i = 0; i < ducks.length; i++) {
      const d = ducks[i];
      DuckMod.drawDuckShadow(ctx, d.x, d.y, d.size, d.angle);
    }

    // 3. Ripples, bass shockwaves, and floating food pellets
    scene.drawWaterEffects(ctx);

    // 4. Swaying pixel lily pads with notches & pink flowers (glowing at night, frosted in winter)
    scene.drawLilyPads(ctx);

    // 5. Puffer duck (if enabled)
    if (puffer) {
      DuckMod.drawPufferDuck(ctx, puffer.x, puffer.y, puffer.size, puffer.angle, puffer.puff);
    }

    // 6. All ducks (small yellow duck + colorful flock varieties)
    for (let i = 0; i < ducks.length; i++) {
      const d = ducks[i];
      const wingBit = Math.sin(d.wingPhase) > 0.25 ? 1 : 0;
      const mouthOpen = d.mouthTimer > 0;
      DuckMod.drawDuck(ctx, d.x, d.y, d.size, d.angle, d.variety, wingBit, mouthOpen);
    }

    // 6.5. Cute dancing frog on top of the lily pad (only visible when music is playing!)
    if (frog.state !== 'hidden') {
      DuckMod.drawFrog(ctx, frog.x, frog.y, frog.size, frog.angle, frog.pose, frog.airHeight);
    }

    // 7. Rising bubbles, winter snow / night fireflies, & soft bass flash
    scene.drawOverlay(ctx);

    frameCount++;
  }

  function getTargetFps(isDancing) {
    const lowPower =
      power.batterySaver === 'always' ||
      (power.batterySaver === 'on-battery' && power.onBattery);

    if (isDancing) {
      return lowPower ? 20 : 30;
    }
    return lowPower ? 8 : 12;
  }

  function isAsleep() {
    return power.sleeping || gameActive || document.hidden;
  }

  function scheduleNextTick(isDancing) {
    if (loopTimer !== null) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
    if (isAsleep()) return;

    const targetFps = getTargetFps(isDancing);
    const intervalMs = Math.max(16, Math.round(1000 / targetFps));
    loopTimer = setTimeout(tick, intervalMs);
  }

  function tick() {
    loopTimer = null;
    if (isAsleep()) return;

    const now = performance.now();
    const dt = Math.min(0.12, Math.max(0.008, (now - lastFrameTs) / 1000));
    lastFrameTs = now;

    // Measure live FPS
    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 1.0) {
      measuredFps = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
    }

    const isDancing = step(dt);
    render();
    scheduleNextTick(isDancing);
  }

  function wakeLoop() {
    if (!ready || isAsleep()) return;
    if (loopTimer === null) {
      lastFrameTs = performance.now();
      tick();
    }
  }

  function pauseLoop() {
    if (loopTimer !== null) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
  }

  function applyPowerAndMusic() {
    const pausedForSleep = isAsleep();
    music.configure({
      danceToMusic: settings.danceToMusic,
      demoDance: settings.demoDance,
      paused: pausedForSleep
    });
    if (pausedForSleep) {
      pauseLoop();
    } else {
      wakeLoop();
    }
  }

  function initSizeAndStart() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 16 || h < 16) {
      // Wait until the window has a real size before drawing
      setTimeout(initSizeAndStart, 60);
      return;
    }

    const nw = Math.max(64, Math.ceil(w / PIXEL_SCALE));
    const nh = Math.max(64, Math.ceil(h / PIXEL_SCALE));
    if (nw !== pondW || nh !== pondH) {
      pondW = nw;
      pondH = nh;
      canvas.width = pondW;
      canvas.height = pondH;
      ctx.imageSmoothingEnabled = false;
      scene.resize(pondW, pondH);
      if (mouseWorld) mouseWorld.resize(pondW, pondH);
    }

    if (!ready) {
      ready = true;
      scene.setTheme(settings.theme || 'tropical');
      moveDeck = shuffleDeck(null);
      nextDanceMove();
      syncFlockCount(settings.duckCount);
      ensurePuffer();
      if (mouseWorld) {
        mouseWorld.setTheme(settings.mouseTheme || 'day');
        mouseWorld.setCount(settings.duckCount);
      }
      applyPowerAndMusic();
      render();
    } else {
      // Re-render immediately after canvas resize so it never flashes blank/black
      render();
    }
  }

  // Handle direct mouse events too (when running in preview window mode)
  window.addEventListener('mousemove', (e) => {
    handleCursorPoint(e.clientX, e.clientY);
  });

  function handleCursorPoint(dipX, dipY) {
    const px = dipX / PIXEL_SCALE;
    const py = dipY / PIXEL_SCALE;
    const now = simTime;
    const dt = Math.max(0.016, now - cursor.lastMoveTime);
    if (cursor.x > -500) {
      const dist = Math.hypot(px - cursor.x, py - cursor.y);
      cursor.speed = Math.min(260, dist / dt);
    }
    cursor.x = px;
    cursor.y = py;
    cursor.lastMoveTime = now;
    cursor.stoppedRippleDone = false;
  }

  window.addEventListener('resize', () => {
    initSizeAndStart();
  });

  document.addEventListener('visibilitychange', () => {
    applyPowerAndMusic();
  });

  // Wire up Electron preload IPC
  if (api) {
    api.onCursor((pt) => {
      if (pt) handleCursorPoint(pt.x, pt.y);
    });

    api.onSettings((next) => {
      if (!next) return;
      settings = { ...settings, ...next };
      power.batterySaver = settings.batterySaver;
      if (settings.theme) {
        scene.setTheme(settings.theme);
      }
      if (ready) {
        syncFlockCount(settings.duckCount);
        ensurePuffer();
        if (mouseWorld) {
        mouseWorld.setTheme(settings.mouseTheme || 'day');
        mouseWorld.setCount(settings.duckCount);
      }
        render();
      }
      applyPowerAndMusic();
    });

    api.onFeed(() => {
      if (!ready) return;
      if (settings.mode === 'mouse' && mouseWorld) {
        mouseWorld.dropCheese();
      } else {
        scene.dropPellets(12);
      }
    });

    api.onDemoDance((flag) => {
      settings.demoDance = !!flag;
      applyPowerAndMusic();
    });

    api.onPowerState((p) => {
      if (!p) return;
      power = { ...power, ...p };
      applyPowerAndMusic();
    });

    api.onGameActive((active) => {
      gameActive = !!active;
      applyPowerAndMusic();
    });

    api.onForceMove((moveName) => {
      if (ALL_MOVES.includes(moveName)) {
        forcedMove = moveName;
        currentMove = moveName;
        beatsInMove = 0;
        starburstBlast = 1.0;
        settings.demoDance = true;
        applyPowerAndMusic();
      } else {
        forcedMove = null;
      }
    });

    // Heartbeat every 4 seconds for watchdog
    setInterval(() => {
      if (isAsleep()) return;
      api.sendHeartbeat({
        frameCount,
        mode: danceBlend > 0.3 ? 'dancing' : 'calm',
        fps: measuredFps,
        move: danceBlend > 0.3 ? currentMove : ''
      });
    }, 4000);

    api.getInitialState()
      .then((state) => {
        if (state && state.settings) {
          settings = { ...settings, ...state.settings };
        }
        if (state && state.power) {
          power = { ...power, ...state.power };
        }
        initSizeAndStart();
      })
      .catch(() => {
        initSizeAndStart();
      });
  } else {
    // Standalone browser test fallback (supports ?dance=Heart&feed=1&bass=1 for visual verification)
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    if (modeParam === 'mouse' || modeParam === 'duck') {
      settings.mode = modeParam;
    }
    const danceParam = params.get('dance');
    if (danceParam && (ALL_MOVES.includes(danceParam) || danceParam === 'Baladi')) {
      settings.demoDance = true;
      forcedMove = danceParam;
      currentMove = danceParam;
      if (mouseWorld && settings.mode === 'mouse') {
        mouseWorld.forceMove(danceParam);
      }
    }
    const countParam = parseInt(params.get('count'), 10);
    if (countParam >= 6 && countParam <= 24) {
      settings.duckCount = countParam;
    }
    const themeParam = params.get('theme');
    if (themeParam === 'winter' || themeParam === 'night' || themeParam === 'tropical') {
      settings.theme = themeParam;
    }
    const mthemeParam = params.get('mtheme');
    if (mthemeParam === 'disco' || mthemeParam === 'day') {
      settings.mouseTheme = mthemeParam;
    }
    initSizeAndStart();
    if (params.get('feed') === '1') {
      if (settings.mode === 'mouse' && mouseWorld) mouseWorld.dropCheese();
      else scene.dropPellets(12, pondW * 0.5, pondH * 0.5);
    }
    if (settings.mode === 'mouse' && !danceParam) {
      const steps = parseInt(params.get('steps'), 10) || 45;
      for (let k = 0; k < steps; k++) step(0.05);
      render();
    } else if (danceParam) {
      const steps = parseInt(params.get('steps'), 10) || 55;
      for (let k = 0; k < steps; k++) step(0.05);
      if (params.get('bass') === '1') {
        scene.spawnShockwave(pondW * 0.5, pondH * 0.5, 0.95);
        if (puffer) { puffer.puff = 1.0; puffer.puffHold = 2.0; }
      }
      render();
    }
  }

  // Expose minimal inspection hook for automated screenshot verification
  window.__duckyDebug = {
    setDemoDance(on, moveName) {
      settings.demoDance = !!on;
      forcedMove = moveName || null;
      if (moveName) {
        currentMove = moveName;
        beatsInMove = 0;
        starburstBlast = 0.85;
        beatPulse = 0.85;
      }
      applyPowerAndMusic();
    },
    feed() {
      scene.dropPellets(12, pondW * 0.5, pondH * 0.5);
    },
    triggerBass() {
      scene.spawnShockwave(pondW * 0.5, pondH * 0.5, 0.95);
      if (puffer) {
        puffer.puff = 1.0;
        puffer.puffHold = 1.5;
      }
    },
    getState() {
      return {
        pondW,
        pondH,
        duckCount: ducks.length,
        currentMove,
        frameCount,
        measuredFps,
        dancing: danceBlend > 0.3
      };
    }
  };
})();
