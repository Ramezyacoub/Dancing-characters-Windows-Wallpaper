'use strict';

// Shared pond scenery renderer for Ducky (used by both the wallpaper pond and Feeding Frenzy).
// Supports 3 themes selectable from the tray icon:
//   - 'tropical' (Hawaii Lagoon - default): bright turquoise water, warm sand floor, pink-blossom lily pads
//   - 'winter'   (Winter & Cold): frosty glacial blue water, snow-dusted lily pads, gently falling snowflakes
//   - 'night'    (Glowing Night): deep dark midnight water with bioluminescent glowing lily pads & firefly motes
// Everything is drawn in code on low-res canvases (1 pond pixel = 3 screen points) with
// pre-rendered backgrounds, pre-rendered Voronoi caustic frames, cached lily pads, and
// pre-allocated particle pools so zero objects are allocated inside the draw loop.

window.DuckyScene = (function () {
  const PIXEL_SCALE = 3;
  const CAUSTIC_TILE = 128;
  const CAUSTIC_FRAMES = 24;

  const THEME_BG_HEX = {
    tropical: '#19b5c8',
    winter: '#5fa8cc',
    night: '#08182e'
  };

  function hash2(x, y) {
    let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function smoothNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(x, y) {
    let val = 0;
    let amp = 0.55;
    let freq = 1;
    for (let i = 0; i < 3; i++) {
      val += smoothNoise(x * freq, y * freq) * amp;
      freq *= 2.05;
      amp *= 0.45;
    }
    return val;
  }

  // Pre-render seamlessly tileable Voronoi caustic frames for a given theme
  function buildCausticFrames(theme) {
    const frames = [];
    const numPts = 14;
    const seeds = [];
    for (let i = 0; i < numPts; i++) {
      seeds.push({
        bx: hash2(i * 3.1, 7.2) * CAUSTIC_TILE,
        by: hash2(i * 5.7, 11.9) * CAUSTIC_TILE,
        rx: 4 + hash2(i * 2.3, 19.1) * 7,
        ry: 4 + hash2(i * 4.9, 23.7) * 7,
        ph: hash2(i * 8.1, 3.3) * Math.PI * 2,
        dir: i % 2 === 0 ? 1 : -1
      });
    }

    const px = new Float32Array(numPts);
    const py = new Float32Array(numPts);

    for (let f = 0; f < CAUSTIC_FRAMES; f++) {
      const t = (f / CAUSTIC_FRAMES) * Math.PI * 2;
      for (let i = 0; i < numPts; i++) {
        const s = seeds[i];
        let x = s.bx + Math.cos(t * s.dir + s.ph) * s.rx;
        let y = s.by + Math.sin(t * s.dir + s.ph) * s.ry;
        x = ((x % CAUSTIC_TILE) + CAUSTIC_TILE) % CAUSTIC_TILE;
        y = ((y % CAUSTIC_TILE) + CAUSTIC_TILE) % CAUSTIC_TILE;
        px[i] = x;
        py[i] = y;
      }

      const c = document.createElement('canvas');
      c.width = CAUSTIC_TILE;
      c.height = CAUSTIC_TILE;
      const g = c.getContext('2d');
      const img = g.createImageData(CAUSTIC_TILE, CAUSTIC_TILE);
      const data = img.data;

      for (let y = 0; y < CAUSTIC_TILE; y++) {
        for (let x = 0; x < CAUSTIC_TILE; x++) {
          let d1 = 1e9;
          let d2 = 1e9;
          for (let i = 0; i < numPts; i++) {
            let dx = Math.abs(x - px[i]);
            let dy = Math.abs(y - py[i]);
            if (dx > CAUSTIC_TILE * 0.5) dx = CAUSTIC_TILE - dx;
            if (dy > CAUSTIC_TILE * 0.5) dy = CAUSTIC_TILE - dy;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < d1) {
              d2 = d1;
              d1 = d;
            } else if (d < d2) {
              d2 = d;
            }
          }

          const edge = d2 - d1;
          const idx = (y * CAUSTIC_TILE + x) * 4;
          if (edge < 2.6) {
            const strength = 1 - edge / 2.6;
            const bright = strength * strength;
            if (theme === 'winter') {
              data[idx] = 216 + Math.round(bright * 39);
              data[idx + 1] = 242 + Math.round(bright * 13);
              data[idx + 2] = 255;
              data[idx + 3] = Math.round(16 + bright * 58);
            } else if (theme === 'night') {
              data[idx] = 68 + Math.round(bright * 78);
              data[idx + 1] = 148 + Math.round(bright * 78);
              data[idx + 2] = 225 + Math.round(bright * 30);
              data[idx + 3] = Math.round(10 + bright * 34);
            } else {
              data[idx] = 152 + Math.round(bright * 90);
              data[idx + 1] = 246 + Math.round(bright * 9);
              data[idx + 2] = 255;
              data[idx + 3] = Math.round(14 + bright * 58);
            }
          } else if (edge < 5.2) {
            const soft = 1 - (edge - 2.6) / 2.6;
            if (theme === 'winter') {
              data[idx] = 205; data[idx + 1] = 236; data[idx + 2] = 252;
              data[idx + 3] = Math.round(soft * 12);
            } else if (theme === 'night') {
              data[idx] = 52; data[idx + 1] = 116; data[idx + 2] = 192;
              data[idx + 3] = Math.round(soft * 8);
            } else {
              data[idx] = 132; data[idx + 1] = 240; data[idx + 2] = 250;
              data[idx + 3] = Math.round(soft * 12);
            }
          } else {
            data[idx + 3] = 0;
          }
        }
      }

      g.putImageData(img, 0, 0);
      frames.push(c);
    }

    return frames;
  }

  // Pre-render the pond floor + water color for the selected theme
  function buildSandCanvas(w, h, theme) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    const data = img.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const patch = fbm(x * 0.015 + 3.7, y * 0.015 + 1.9);
        const ripple = Math.sin(x * 0.045 + y * 0.025 + patch * 4.2) * 0.5 + 0.5;
        const grain = (hash2(x, y) - 0.5) * 0.06;

        let shade = 0.72 + patch * 0.32 + ripple * 0.05 + grain;
        if (patch < 0.42) {
          shade -= (0.42 - patch) * 0.45;
        }
        shade = Math.max(0.42, Math.min(1.12, shade));

        const nx = (x / w) * 2 - 1;
        const ny = (y / h) * 2 - 1;
        const edgeDark = Math.max(0, (nx * nx + ny * ny) - 0.85) * 0.16;
        shade = Math.max(0.36, shade - edgeDark);

        let r, gr, b;
        if (theme === 'winter') {
          // Cold crystalline alpine pond floor under icy glacial blue water
          const floorR = 204 * shade;
          const floorG = 224 * shade;
          const floorB = 238 * shade;
          const waterR = 82;
          const waterG = 166;
          const waterB = 214;
          const wa = 0.58;
          r = floorR * (1 - wa) + waterR * wa;
          gr = floorG * (1 - wa) + waterG * wa;
          b = floorB * (1 - wa) + waterB * wa;
        } else if (theme === 'night') {
          // Deep dark midnight pond with subtle moonlit shimmer near center
          const moonGlow = Math.max(0, 1 - (nx * nx + ny * ny) * 0.65) * 0.24;
          const floorR = (26 + moonGlow * 28) * shade;
          const floorG = (52 + moonGlow * 52) * shade;
          const floorB = (88 + moonGlow * 72) * shade;
          const waterR = 7;
          const waterG = 18;
          const waterB = 40;
          const wa = 0.72;
          r = floorR * (1 - wa) + waterR * wa;
          gr = floorG * (1 - wa) + waterG * wa;
          b = floorB * (1 - wa) + waterB * wa;
        } else {
          // Hawaii Lagoon: warm sunlit golden sand through bright turquoise water
          const sandR = 232 * shade;
          const sandG = 210 * shade;
          const sandB = 156 * shade;
          const waterR = 22;
          const waterG = 204;
          const waterB = 222;
          const wa = 0.64;
          r = sandR * (1 - wa) + waterR * wa;
          gr = sandG * (1 - wa) + waterG * wa;
          b = sandB * (1 - wa) + waterB * wa;
        }

        r = Math.max(0, Math.min(255, Math.round(r / 3) * 3));
        gr = Math.max(0, Math.min(255, Math.round(gr / 3) * 3));
        b = Math.max(0, Math.min(255, Math.round(b / 3) * 3));

        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = gr;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    g.putImageData(img, 0, 0);
    return c;
  }

  // Pre-render a pixel lily pad ("laevigata") with notch, veins, shadow/glow, and optional lotus flower
  function buildLilyPadSprite(radius, notchAngle, hasFlower, flowerSeed, theme) {
    const isNight = theme === 'night';
    const isWinter = theme === 'winter';
    const margin = isNight ? 28 : 12; // extra canvas room for luminous night aura!
    const padSize = Math.ceil(radius * 2 + margin);
    const cx = Math.floor(padSize / 2);
    const cy = Math.floor(padSize / 2);

    const c = document.createElement('canvas');
    c.width = padSize;
    c.height = padSize;
    const g = c.getContext('2d');
    const img = g.createImageData(padSize, padSize);
    const data = img.data;

    function setPx(x, y, r, gr, b, a) {
      if (x < 0 || y < 0 || x >= padSize || y >= padSize) return;
      const idx = (y * padSize + x) * 4;
      if (a >= 255 || data[idx + 3] === 0) {
        data[idx] = r;
        data[idx + 1] = gr;
        data[idx + 2] = b;
        data[idx + 3] = a;
      } else {
        const sa = a / 255;
        const da = data[idx + 3] / 255;
        const outA = sa + da * (1 - sa);
        data[idx] = Math.round((r * sa + data[idx] * da * (1 - sa)) / outA);
        data[idx + 1] = Math.round((gr * sa + data[idx + 1] * da * (1 - sa)) / outA);
        data[idx + 2] = Math.round((b * sa + data[idx + 2] * da * (1 - sa)) / outA);
        data[idx + 3] = Math.round(outA * 255);
      }
    }

    // 1) Night bioluminescent water glow aura OR daytime underwater shadow
    if (isNight) {
      const glowR = radius + 12;
      for (let y = 0; y < padSize; y++) {
        for (let x = 0; x < padSize; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= glowR) {
            const falloff = Math.max(0, 1 - dist / glowR);
            const strength = falloff * falloff;
            // Magical bioluminescent aqua-emerald glow radiating into the dark water!
            if (hasFlower) {
              setPx(x, y, 64, 245, 224, Math.round(strength * 145));
            } else {
              setPx(x, y, 44, 232, 212, Math.round(strength * 130));
            }
          }
        }
      }
    } else {
      for (let y = 0; y < padSize; y++) {
        for (let x = 0; x < padSize; x++) {
          const dx = x - (cx + 3);
          const dy = y - (cy + 3);
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= radius) {
            let ang = Math.atan2(dy, dx) - notchAngle;
            while (ang > Math.PI) ang -= Math.PI * 2;
            while (ang < -Math.PI) ang += Math.PI * 2;
            if (Math.abs(ang) > 0.24) {
              setPx(x, y, 8, 62, 82, 62);
            }
          }
        }
      }
    }

    // 2) Draw the lily pad body with V-notch and theme-specific veins/frost/glow
    for (let y = 0; y < padSize; y++) {
      for (let x = 0; x < padSize; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const wobble = Math.sin(Math.atan2(dy, dx) * 5 + flowerSeed) * 0.6;
        const effR = radius + wobble;
        if (dist <= effR) {
          let ang = Math.atan2(dy, dx) - notchAngle;
          while (ang > Math.PI) ang -= Math.PI * 2;
          while (ang < -Math.PI) ang += Math.PI * 2;
          if (Math.abs(ang) < 0.24 && dist > 1.5) continue;

          const normR = dist / effR;
          const veinWave = Math.abs(Math.sin(ang * 7));
          let r, gr, b;

          if (isNight) {
            // Bioluminescent glowing lily pad! Bright neon-cyan rim & glowing teal veins!
            if (normR > 0.85) {
              r = 98; gr = 255; b = 232; // radiant glowing neon-aqua rim!
            } else if (normR < 0.24) {
              r = 166; gr = 255; b = 242; // glowing bright core!
            } else if (veinWave < 0.16 && normR < 0.85) {
              r = 76; gr = 248; b = 222; // glowing luminous leaf veins!
            } else if (normR > 0.65) {
              r = 28; gr = 178; b = 158;
            } else {
              r = 18; gr = 132; b = 122;
            }
          } else if (isWinter) {
            // Cold snow-frosted pine-green lily pad with crisp white snow patches on top rim!
            const snowNoise = hash2(x * 0.7 + flowerSeed, y * 0.7);
            const hasSnowCap = (dx + dy < -radius * 0.15 && normR > 0.55) || (normR > 0.84 && snowNoise > 0.35);
            if (hasSnowCap) {
              r = 236; gr = 248; b = 255; // crisp white snow frosting
            } else if (normR > 0.88) {
              r = 34; gr = 94; b = 104;
            } else if (normR < 0.22) {
              r = 156; gr = 216; b = 220;
            } else if (veinWave < 0.14 && normR < 0.84) {
              r = 112; gr = 186; b = 192;
            } else {
              r = 56; gr = 136; b = 134;
            }
          } else {
            // Classic tropical green lily pad
            r = 54; gr = 172; b = 78;
            if (normR > 0.88) {
              r = 32; gr = 124; b = 56;
            } else if (normR < 0.22) {
              r = 104; gr = 208; b = 98;
            } else if (veinWave < 0.14 && normR < 0.84) {
              r = 86; gr = 198; b = 94;
            } else if (dx + dy < -radius * 0.2) {
              r = 76; gr = 192; b = 90;
            } else if (dx + dy > radius * 0.35) {
              r = 42; gr = 148; b = 66;
            }
          }

          setPx(x, y, r, gr, b, 255);
        }
      }
    }

    // 3) Optional lotus flower (glowing lantern pink/gold at night, frosty ice-blossom in winter, pink in lagoon)
    if (hasFlower) {
      const fx = cx + Math.round(Math.cos(notchAngle + Math.PI) * radius * 0.24);
      const fy = cy + Math.round(Math.sin(notchAngle + Math.PI) * radius * 0.24);
      const fRadius = Math.max(4, Math.round(radius * 0.36));

      // Extra soft pink/gold halo around glowing flower at night
      if (isNight) {
        const haloR = fRadius + 6;
        for (let y = fy - haloR; y <= fy + haloR; y++) {
          for (let x = fx - haloR; x <= fx + haloR; x++) {
            const d = Math.hypot(x - fx, y - fy);
            if (d <= haloR) {
              const s = Math.pow(1 - d / haloR, 2);
              setPx(x, y, 255, 138, 224, Math.round(s * 120));
            }
          }
        }
      }

      for (let y = fy - fRadius - 1; y <= fy + fRadius + 1; y++) {
        for (let x = fx - fRadius - 1; x <= fx + fRadius + 1; x++) {
          const dx = x - fx;
          const dy = y - fy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const ang = Math.atan2(dy, dx) + flowerSeed;
          const petal = Math.abs(Math.cos(ang * 3.5));
          const maxR = fRadius * (0.65 + petal * 0.42);
          if (dist <= maxR) {
            if (isNight) {
              if (dist <= 1.8) {
                setPx(x, y, 255, 252, 168, 255); // glowing warm-gold lantern core
              } else if (dist < maxR * 0.62) {
                setPx(x, y, 255, 198, 245, 255); // radiant luminous pink-white inner petals
              } else {
                setPx(x, y, 255, 92, 204, 255);  // glowing neon magenta outer petals
              }
            } else if (isWinter) {
              if (dist <= 1.6) {
                setPx(x, y, 162, 232, 255, 255); // icy crystal cyan center
              } else if (dist < maxR * 0.6) {
                setPx(x, y, 248, 252, 255, 255); // snow-white inner petals
              } else {
                setPx(x, y, 186, 224, 248, 255); // frosty ice-blue outer petals
              }
            } else {
              if (dist <= 1.6) {
                setPx(x, y, 255, 224, 72, 255);
              } else if (dist < maxR * 0.6) {
                setPx(x, y, 255, 166, 204, 255);
              } else {
                setPx(x, y, 238, 108, 158, 255);
              }
            }
          }
        }
      }
    }

    g.putImageData(img, 0, 0);
    return c;
  }

  function createScene(options) {
    const opts = options || {};
    const maxBubbles = opts.maxBubbles || 48;
    const maxRipples = opts.maxRipples || 40;
    const maxPellets = opts.maxPellets || 36;
    const maxShockwaves = opts.maxShockwaves || 6;

    let theme = opts.theme || 'tropical';
    let causticFrames = buildCausticFrames(theme);

    let width = 0;
    let height = 0;
    let sandCanvas = null;
    let lilyPads = [];
    let time = 0;
    let flashAlpha = 0;

    // Pre-allocated particle pools (zero allocation inside draw/update!)
    const bubbles = [];
    for (let i = 0; i < maxBubbles; i++) {
      bubbles.push({ active: false, x: 0, y: 0, vy: 0, phase: 0, life: 0, maxLife: 1, r: 1 });
    }

    const ripples = [];
    for (let i = 0; i < maxRipples; i++) {
      ripples.push({ active: false, x: 0, y: 0, r: 2, maxR: 16, speed: 14, alpha: 0.7 });
    }

    const shockwaves = [];
    for (let i = 0; i < maxShockwaves; i++) {
      shockwaves.push({ active: false, x: 0, y: 0, r: 6, maxR: 200, speed: 160, alpha: 0.8 });
    }

    const pellets = [];
    for (let i = 0; i < maxPellets; i++) {
      pellets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, depth: 0, age: 0, maxAge: 14 });
    }

    // Pre-allocated falling snowflakes pool for Winter & Cold theme!
    const MAX_SNOW = 85;
    const snowflakes = [];
    for (let i = 0; i < MAX_SNOW; i++) {
      snowflakes.push({
        x: Math.random() * 500,
        y: Math.random() * 300,
        vy: 14 + Math.random() * 20,
        vx: -4 - Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
        sway: 6 + Math.random() * 10,
        size: Math.random() < 0.58 ? 1 : (Math.random() < 0.78 ? 2 : 3),
        alpha: 0.65 + Math.random() * 0.35
      });
    }

    // Pre-allocated glowing night fireflies / water motes pool for Glowing Night theme!
    const MAX_FIREFLIES = 24;
    const fireflies = [];
    for (let i = 0; i < MAX_FIREFLIES; i++) {
      fireflies.push({
        x: Math.random() * 500,
        y: Math.random() * 300,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 10,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.2,
        warm: i % 3 !== 0 // warm gold & glowing cyan mix
      });
    }

    function initWeatherPositions(w, h) {
      for (let i = 0; i < snowflakes.length; i++) {
        snowflakes[i].x = Math.random() * w;
        snowflakes[i].y = Math.random() * h;
      }
      for (let i = 0; i < fireflies.length; i++) {
        fireflies[i].x = Math.random() * w;
        fireflies[i].y = Math.random() * h;
      }
    }

    function spawnLilyPads(w, h) {
      const prevLen = lilyPads.length;
      const anchors = [
        { rx: 0.12, ry: 0.18, r: 15, flower: true },
        { rx: 0.87, ry: 0.20, r: 17, flower: false },
        { rx: 0.14, ry: 0.82, r: 16, flower: true },
        { rx: 0.86, ry: 0.80, r: 14, flower: true },
        { rx: 0.52, ry: 0.12, r: 13, flower: false }
      ];

      lilyPads = [];
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        const notchAngle = hash2(i * 4.1, 2.7) * Math.PI * 2;
        const sprite = buildLilyPadSprite(a.r, notchAngle, a.flower, i * 1.9, theme);
        lilyPads.push({
          bx: Math.round(w * a.rx),
          by: Math.round(h * a.ry),
          x: Math.round(w * a.rx),
          y: Math.round(h * a.ry),
          radius: a.r,
          hasFlower: a.flower,
          phase: i * 1.37,
          speed: 0.55 + (i % 3) * 0.18,
          ampX: 2.2,
          ampY: 1.6,
          sprite
        });
      }
      if (prevLen === 0 && w > 0 && h > 0) {
        initWeatherPositions(w, h);
      }
    }

    function setTheme(nextTheme) {
      const valid = (nextTheme === 'winter' || nextTheme === 'night') ? nextTheme : 'tropical';
      if (valid === theme) return;
      theme = valid;
      if (typeof document !== 'undefined' && document.body) {
        document.body.style.backgroundColor = THEME_BG_HEX[theme];
      }
      causticFrames = buildCausticFrames(theme);
      if (width > 0 && height > 0) {
        sandCanvas = buildSandCanvas(width, height, theme);
        spawnLilyPads(width, height);
        initWeatherPositions(width, height);
      }
    }

    function resize(w, h) {
      const nw = Math.max(1, Math.floor(w));
      const nh = Math.max(1, Math.floor(h));
      if (nw === width && nh === height && sandCanvas) return;
      width = nw;
      height = nh;
      sandCanvas = buildSandCanvas(width, height, theme);
      spawnLilyPads(width, height);
      initWeatherPositions(width, height);
    }

    function spawnBubble(x, y, radius) {
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!b.active) {
          b.active = true;
          b.x = x;
          b.y = y;
          b.vy = -(7 + Math.random() * 9);
          b.phase = Math.random() * Math.PI * 2;
          b.life = 0;
          b.maxLife = 1.6 + Math.random() * 2.2;
          b.r = radius || (Math.random() < 0.72 ? 1 : 2);
          return;
        }
      }
    }

    function spawnRipple(x, y, maxR, speed) {
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        if (!rp.active) {
          rp.active = true;
          rp.x = x;
          rp.y = y;
          rp.r = 2;
          rp.maxR = maxR || 15;
          rp.speed = speed || 16;
          rp.alpha = 0.65;
          return;
        }
      }
    }

    function spawnShockwave(x, y, strength) {
      const cx = x !== undefined ? x : width * 0.5;
      const cy = y !== undefined ? y : height * 0.5;
      const maxR = Math.hypot(width, height) * 0.58;
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (!sw.active) {
          sw.active = true;
          sw.x = cx;
          sw.y = cy;
          sw.r = 6;
          sw.maxR = maxR;
          sw.speed = 155 + (strength || 1) * 45;
          sw.alpha = 0.75;
          break;
        }
      }
      flashAlpha = Math.min(0.22, 0.12 + (strength || 0.5) * 0.08);
    }

    function dropPellets(count, centerX, centerY) {
      const n = count || 10;
      const cx = centerX !== undefined ? centerX : width * (0.28 + Math.random() * 0.44);
      const cy = centerY !== undefined ? centerY : height * (0.28 + Math.random() * 0.44);
      let dropped = 0;
      for (let i = 0; i < pellets.length && dropped < n; i++) {
        const p = pellets[i];
        if (!p.active) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.random() * Math.min(width, height) * 0.16;
          p.active = true;
          p.x = Math.max(14, Math.min(width - 14, cx + Math.cos(ang) * dist));
          p.y = Math.max(14, Math.min(height - 14, cy + Math.sin(ang) * dist));
          p.vx = (Math.random() - 0.5) * 4;
          p.vy = (Math.random() - 0.5) * 4;
          p.depth = 0;
          p.age = 0;
          p.maxAge = 16 + Math.random() * 6;
          spawnRipple(p.x, p.y, 10, 14);
          dropped++;
        }
      }
    }

    function update(dt) {
      time += dt;
      if (flashAlpha > 0) {
        flashAlpha = Math.max(0, flashAlpha - dt * 0.75);
      }

      for (let i = 0; i < lilyPads.length; i++) {
        const lp = lilyPads[i];
        lp.x = lp.bx + Math.sin(time * lp.speed + lp.phase) * lp.ampX;
        lp.y = lp.by + Math.cos(time * lp.speed * 0.8 + lp.phase) * lp.ampY;
      }

      if (width > 0 && Math.random() < dt * 2.4) {
        spawnBubble(10 + Math.random() * (width - 20), 10 + Math.random() * (height - 20), 1);
      }

      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!b.active) continue;
        b.life += dt;
        b.y += b.vy * dt;
        b.x += Math.sin(b.life * 4.5 + b.phase) * 3.5 * dt;
        if (b.life >= b.maxLife || b.y < -4) {
          b.active = false;
        }
      }

      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        if (!rp.active) continue;
        rp.r += rp.speed * dt;
        if (rp.r >= rp.maxR) {
          rp.active = false;
        }
      }

      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (!sw.active) continue;
        sw.r += sw.speed * dt;
        if (sw.r >= sw.maxR) {
          sw.active = false;
        }
      }

      for (let i = 0; i < pellets.length; i++) {
        const p = pellets[i];
        if (!p.active) continue;
        p.age += dt;
        p.depth = Math.min(1, p.age / p.maxAge);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.2, dt);
        p.vy *= Math.pow(0.2, dt);
        if (p.age >= p.maxAge) {
          p.active = false;
        }
      }

      // Theme atmospheric updates (zero allocations!)
      if (theme === 'winter' && width > 0 && height > 0) {
        for (let i = 0; i < snowflakes.length; i++) {
          const sf = snowflakes[i];
          sf.y += sf.vy * dt;
          sf.x += (sf.vx + Math.sin(time * 1.6 + sf.phase) * sf.sway) * dt;
          if (sf.y > height + 3) {
            sf.y = -3;
            sf.x = Math.random() * width;
          }
          if (sf.x < -4) sf.x = width + 3;
          if (sf.x > width + 4) sf.x = -3;
        }
        // Occasional crisp frost ripple where snow touches water
        if (Math.random() < dt * 1.4) {
          spawnRipple(12 + Math.random() * (width - 24), 12 + Math.random() * (height - 24), 7, 10);
        }
      } else if (theme === 'night' && width > 0 && height > 0) {
        for (let i = 0; i < fireflies.length; i++) {
          const ff = fireflies[i];
          ff.x += (ff.vx + Math.sin(time * 0.9 + ff.phase) * 5) * dt;
          ff.y += (ff.vy + Math.cos(time * 0.7 + ff.phase) * 5) * dt;
          if (ff.x < 4) { ff.x = 4; ff.vx = Math.abs(ff.vx); }
          if (ff.x > width - 4) { ff.x = width - 4; ff.vx = -Math.abs(ff.vx); }
          if (ff.y < 4) { ff.y = 4; ff.vy = Math.abs(ff.vy); }
          if (ff.y > height - 4) { ff.y = height - 4; ff.vy = -Math.abs(ff.vy); }
        }
      }
    }

    function drawBackground(ctx) {
      if (!sandCanvas) return;
      ctx.drawImage(sandCanvas, 0, 0);

      const frameIdx = Math.floor(time * 4.5) % CAUSTIC_FRAMES;
      const tile = causticFrames[frameIdx];
      const ox = Math.floor((time * 3.2) % CAUSTIC_TILE);
      const oy = Math.floor((time * 2.1) % CAUSTIC_TILE);

      for (let y = -oy; y < height; y += CAUSTIC_TILE) {
        for (let x = -ox; x < width; x += CAUSTIC_TILE) {
          ctx.drawImage(tile, x, y);
        }
      }
    }

    function drawWaterEffects(ctx) {
      const rippleRgb = theme === 'night' ? '120, 248, 232' : (theme === 'winter' ? '230, 248, 255' : '204, 252, 255');
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        if (!rp.active) continue;
        const frac = 1 - rp.r / rp.maxR;
        ctx.strokeStyle = `rgba(${rippleRgb}, ${(frac * rp.alpha).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(Math.round(rp.x) + 0.5, Math.round(rp.y) + 0.5, Math.round(rp.r), 0, Math.PI * 2);
        ctx.stroke();
      }

      const swRgb = theme === 'night' ? '110, 255, 235' : '225, 255, 255';
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (!sw.active) continue;
        const frac = 1 - sw.r / sw.maxR;
        ctx.strokeStyle = `rgba(${swRgb}, ${(frac * sw.alpha).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Math.round(sw.x) + 0.5, Math.round(sw.y) + 0.5, Math.round(sw.r), 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < pellets.length; i++) {
        const p = pellets[i];
        if (!p.active) continue;
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        const alpha = 1 - p.depth * 0.55;
        ctx.fillStyle = `rgba(10, 72, 82, ${(alpha * 0.45).toFixed(2)})`;
        ctx.fillRect(px + 1, py + 2, 2, 2);
        ctx.fillStyle = `rgba(196, 128, 44, ${alpha.toFixed(2)})`;
        ctx.fillRect(px, py, 2, 2);
        ctx.fillStyle = `rgba(252, 214, 126, ${alpha.toFixed(2)})`;
        ctx.fillRect(px, py, 1, 1);
      }
    }

    function drawLilyPads(ctx) {
      for (let i = 0; i < lilyPads.length; i++) {
        const lp = lilyPads[i];
        const hw = Math.floor(lp.sprite.width / 2);
        const hh = Math.floor(lp.sprite.height / 2);
        if (theme === 'night') {
          // Gentle breathing bioluminescent glow pulse at night!
          const pulse = 0.88 + 0.12 * Math.sin(time * 2.2 + lp.phase);
          ctx.globalAlpha = pulse;
          ctx.drawImage(lp.sprite, Math.round(lp.x) - hw, Math.round(lp.y) - hh);
          ctx.globalAlpha = 1;
        } else {
          ctx.drawImage(lp.sprite, Math.round(lp.x) - hw, Math.round(lp.y) - hh);
        }
      }
    }

    function drawOverlay(ctx) {
      // Rising bubbles
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!b.active) continue;
        const alpha = Math.min(1, (1 - b.life / b.maxLife) * 1.4);
        const bx = Math.round(b.x);
        const by = Math.round(b.y);
        if (b.r <= 1) {
          ctx.fillStyle = `rgba(220, 254, 255, ${(alpha * 0.78).toFixed(2)})`;
          ctx.fillRect(bx, by, 1, 1);
        } else {
          ctx.fillStyle = `rgba(170, 245, 255, ${(alpha * 0.55).toFixed(2)})`;
          ctx.fillRect(bx, by, 2, 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(2)})`;
          ctx.fillRect(bx, by, 1, 1);
        }
      }

      // Winter falling pixel snowflakes!
      if (theme === 'winter') {
        for (let i = 0; i < snowflakes.length; i++) {
          const sf = snowflakes[i];
          const sx = Math.round(sf.x);
          const sy = Math.round(sf.y);
          if (sf.size === 1) {
            ctx.fillStyle = `rgba(240, 250, 255, ${sf.alpha.toFixed(2)})`;
            ctx.fillRect(sx, sy, 1, 1);
          } else if (sf.size === 2) {
            ctx.fillStyle = `rgba(218, 242, 255, ${(sf.alpha * 0.85).toFixed(2)})`;
            ctx.fillRect(sx, sy, 2, 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${sf.alpha.toFixed(2)})`;
            ctx.fillRect(sx, sy, 1, 1);
          } else {
            // Crisp tiny pixel snowflake '+' star
            ctx.fillStyle = `rgba(205, 236, 255, ${(sf.alpha * 0.7).toFixed(2)})`;
            ctx.fillRect(sx - 1, sy, 3, 1);
            ctx.fillRect(sx, sy - 1, 1, 3);
            ctx.fillStyle = `rgba(255, 255, 255, ${sf.alpha.toFixed(2)})`;
            ctx.fillRect(sx, sy, 1, 1);
          }
        }
      } else if (theme === 'night') {
        // Twinkling bioluminescent night fireflies / water glow motes!
        for (let i = 0; i < fireflies.length; i++) {
          const ff = fireflies[i];
          const glow = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time * ff.speed + ff.phase));
          const fx = Math.round(ff.x);
          const fy = Math.round(ff.y);
          if (ff.warm) {
            ctx.fillStyle = `rgba(255, 232, 110, ${(glow * 0.35).toFixed(2)})`;
            ctx.fillRect(fx - 1, fy - 1, 3, 3);
            ctx.fillStyle = `rgba(255, 250, 185, ${glow.toFixed(2)})`;
            ctx.fillRect(fx, fy, 1, 1);
          } else {
            ctx.fillStyle = `rgba(82, 255, 232, ${(glow * 0.35).toFixed(2)})`;
            ctx.fillRect(fx - 1, fy - 1, 3, 3);
            ctx.fillStyle = `rgba(205, 255, 250, ${glow.toFixed(2)})`;
            ctx.fillRect(fx, fy, 1, 1);
          }
        }
      }

      // Soft bass hit light flash
      if (flashAlpha > 0.005) {
        const flashRgb = theme === 'night' ? '92, 242, 230' : '200, 255, 255';
        ctx.fillStyle = `rgba(${flashRgb}, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
    }

    return {
      PIXEL_SCALE,
      resize,
      setTheme,
      getTheme: () => theme,
      update,
      drawBackground,
      drawWaterEffects,
      drawLilyPads,
      drawOverlay,
      spawnBubble,
      spawnRipple,
      spawnShockwave,
      dropPellets,
      get pellets() { return pellets; },
      get lilyPads() { return lilyPads; },
      get width() { return width; },
      get height() { return height; }
    };
  }

  return {
    PIXEL_SCALE,
    THEME_BG_HEX,
    createScene
  };
})();
