'use strict';

// Organic pixel-art mouse & upright Egyptian Baladi dancer renderer for Ducky's Mouse House mode.
// All sprites are rasterized at crisp integer pixel resolution and cached in Maps so
// zero memory is allocated inside the animation loop.

window.DuckyMouseRenderer = (function () {
  const ANGLE_BINS = 48;    // 7.5 deg per bin for silky-smooth turning & reversals
  const BALADI_FRAMES = 24; // 24 smooth hip-shake & arm-swing frames

  const PALETTES = [
    {
      id: 'grey',
      body: [164, 172, 186],
      shade: [110, 118, 134],
      rim: [72, 78, 92],
      hi: [212, 218, 230],
      ear: [255, 168, 188],
      nose: [255, 104, 142],
      tail: [236, 154, 172]
    },
    {
      id: 'brown',
      body: [176, 128, 84],
      shade: [126, 84, 48],
      rim: [84, 52, 26],
      hi: [218, 176, 132],
      ear: [248, 166, 174],
      nose: [238, 98, 126],
      tail: [222, 146, 154]
    },
    {
      id: 'white',
      body: [242, 244, 248],
      shade: [198, 204, 218],
      rim: [142, 150, 168],
      hi: [255, 255, 255],
      ear: [255, 174, 196],
      nose: [255, 112, 150],
      tail: [242, 164, 180]
    },
    {
      id: 'cream',
      body: [236, 210, 162],
      shade: [188, 156, 104],
      rim: [134, 104, 62],
      hi: [255, 240, 206],
      ear: [250, 170, 180],
      nose: [244, 108, 136],
      tail: [232, 158, 168]
    },
    {
      id: 'dark',
      body: [96, 102, 116],
      shade: [62, 66, 78],
      rim: [38, 42, 50],
      hi: [142, 148, 164],
      ear: [236, 152, 172],
      nose: [246, 106, 138],
      tail: [204, 136, 150]
    }
  ];

  const ROLE_IDS = {
    normal: 0,
    chef: 1,
    remote: 2,
    cheese: 3,
    chew: 4,
    dj: 5
  };

  const mouseCache = new Map();
  const baladiCache = new Map();
  const MAX_CACHE = 4500;

  function distToSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function quantizeAngle(angle) {
    let norm = angle % (Math.PI * 2);
    if (norm < 0) norm += Math.PI * 2;
    return Math.round((norm / (Math.PI * 2)) * ANGLE_BINS) % ANGLE_BINS;
  }

  function renderMouseSprite(pal, sizePx, angleBin, role, tailBit) {
    const pad = 12;
    const dim = sizePx * 2 + pad;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const theta = (angleBin / ANGLE_BINS) * Math.PI * 2;
    const cosA = Math.cos(theta);
    const sinA = Math.sin(theta);
    const r = sizePx * 0.72;

    const c = document.createElement('canvas');
    c.width = dim;
    c.height = dim;
    const g = c.getContext('2d');
    const img = g.createImageData(dim, dim);
    const data = img.data;
    const occ = new Uint8Array(dim * dim);
    const tw = tailBit === 1 ? 0.24 : -0.24;

    function sample(lx, ly) {
      const aly = Math.abs(ly);

      // Role Props (chef hat + spoon, TV remote, stolen Swiss cheese, chew crumbs)
      if (role === 'chef') {
        const h1 = Math.hypot((lx - 0.10) / 0.34, ly / 0.36);
        const h2 = Math.hypot((lx - 0.02) / 0.28, (aly - 0.16) / 0.22);
        if (h1 <= 1.0 || h2 <= 1.0) {
          if (Math.hypot(lx - 0.15, ly + 0.08) < 0.16) return [255, 255, 255];
          if (h1 > 0.80) return [208, 218, 232];
          return [248, 250, 255];
        }
        if (distToSeg(lx, ly, 0.52, 0.44, 1.12, 0.48) <= 0.075) return [186, 118, 54];
        if (Math.hypot(lx - 1.18, ly - 0.48) <= 0.16) return [218, 148, 76];
      } else if (role === 'remote') {
        if (lx >= 0.58 && lx <= 1.24 && ly >= 0.22 && ly <= 0.56) {
          if (Math.hypot(lx - 1.14, ly - 0.39) < 0.075) return [255, 62, 78];
          if (Math.hypot(lx - 0.96, ly - 0.39) < 0.065) return [72, 228, 114];
          if (Math.hypot(lx - 0.78, ly - 0.39) < 0.065) return [255, 218, 64];
          return [32, 36, 46];
        }
        if (tailBit === 1 && Math.hypot(lx - 1.32, ly - 0.39) < 0.085) {
          return [255, 82, 92]; // blinking red IR signal dot!
        }
      } else if (role === 'cheese') {
        if (lx >= 0.76 && lx <= 1.28 && aly <= (1.32 - lx) * 0.72 + 0.12) {
          if (Math.hypot(lx - 0.96, ly - 0.08) < 0.075 || Math.hypot(lx - 1.10, ly + 0.09) < 0.065) {
            return [214, 146, 22];
          }
          return [255, 214, 46];
        }
      } else if (role === 'chew') {
        const crShift = tailBit === 1 ? 0.08 : -0.04;
        if (Math.hypot(lx - (1.18 + crShift), ly - 0.20) < 0.075) return [246, 214, 134];
        if (Math.hypot(lx - (1.26 - crShift), ly + 0.18) < 0.065) return [230, 178, 96];
      } else if (role === 'dj') {
        // Cool neon red/cyan DJ Headphones worn across the mouse's head & ears!
        if (lx >= 0.14 && lx <= 0.38 && aly <= 0.56) {
          return [26, 30, 40]; // sleek dark headband
        }
        if (lx >= 0.08 && lx <= 0.44 && aly >= 0.44 && aly <= 0.76) {
          if (lx >= 0.18 && lx <= 0.34 && aly >= 0.54 && aly <= 0.66) {
            return tailBit === 1 ? [92, 244, 255] : [255, 224, 72]; // pulsing neon LED accent!
          }
          return [255, 48, 88]; // bold crimson DJ earcups
        }
      }

      // Big round cute mouse ears with pink inner ears
      const ed = Math.hypot(lx - 0.26, aly - 0.44);
      if (ed <= 0.28) {
        if (ed <= 0.16 && lx > 0.22) return pal.ear;
        return ed > 0.22 ? pal.rim : pal.body;
      }

      // Plump pear-shaped mouse body + pointed snout
      let inBody = false;
      let edge = 0;
      if (lx >= -0.82 && lx <= 1.02) {
        let halfW;
        if (lx < -0.15) {
          const t = (lx + 0.82) / 0.67;
          halfW = 0.56 * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
        } else {
          const t = (lx + 0.15) / 1.17;
          halfW = 0.56 * Math.pow(Math.max(0, 1 - t), 0.72);
        }
        if (aly <= halfW && halfW > 0.02) {
          inBody = true;
          edge = aly / halfW;
        }
      }

      if (inBody) {
        if (lx > 0.84) return pal.nose;
        const eyeD = Math.hypot((lx - 0.54) / 0.10, (aly - 0.18) / 0.09);
        if (eyeD <= 1.0) {
          if (lx < 0.53 && aly < 0.19) return [255, 255, 255];
          return [20, 16, 16];
        }
        if (edge > 0.80) return pal.rim;
        if (edge > 0.60) return pal.shade;
        if (Math.hypot((lx + 0.16) / 0.36, (ly + 0.10) / 0.22) < 1.0) return pal.hi;
        return pal.body;
      }

      // Cute pink paws
      if (Math.hypot((lx - 0.44) / 0.14, (aly - 0.38) / 0.10) <= 1.0) {
        return pal.ear;
      }

      // Wiggly pink tail
      const t1 = distToSeg(lx, ly, -0.76, 0.0, -1.16, tw);
      const t2 = distToSeg(lx, ly, -1.16, tw, -1.52, -tw * 0.8);
      if (t1 <= 0.085 || t2 <= 0.068) {
        return lx < -1.32 ? [204, 118, 134] : pal.tail;
      }

      return null;
    }

    for (let py = 0; py < dim; py++) {
      for (let px = 0; px < dim; px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        const lx = (dx * cosA + dy * sinA) / r;
        const ly = (-dx * sinA + dy * cosA) / r;
        const col = sample(lx, ly);
        if (col) {
          const idx = (py * dim + px) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
          occ[py * dim + px] = 1;
        }
      }
    }

    for (let py = 1; py < dim - 1; py++) {
      for (let px = 1; px < dim - 1; px++) {
        const i = py * dim + px;
        if (occ[i]) continue;
        if (occ[i - 1] || occ[i + 1] || occ[i - dim] || occ[i + dim]) {
          const idx = i * 4;
          data[idx] = 36;
          data[idx + 1] = 26;
          data[idx + 2] = 24;
          data[idx + 3] = 225;
        }
      }
    }

    g.putImageData(img, 0, 0);
    return c;
  }

  // Render the upright Egyptian Baladi-dancing star mouse!
  // Stands on 2 feet like a human, shakes hips wearing a crimson & gold coin scarf, swings arms!
  function renderBaladiSprite(pal, sizePx, frameIdx) {
    const dim = sizePx * 2 + 12;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const r = sizePx * 0.85;

    const c = document.createElement('canvas');
    c.width = dim;
    c.height = dim;
    const g = c.getContext('2d');
    const img = g.createImageData(dim, dim);
    const data = img.data;
    const occ = new Uint8Array(dim * dim);

    const beatPhase = frameIdx / BALADI_FRAMES;
    const sway = Math.sin(beatPhase * Math.PI * 2);
    const hipX = sway * 0.26;      // bold hip shake left & right!
    const chestX = -sway * 0.08;
    const headX = sway * 0.06;
    const bounce = -Math.abs(sway) * 0.09;
    const leftArmHigh = sway >= 0;

    function sample(lx, ly) {
      const y = ly - bounce;

      // Round mouse ears
      const eL = Math.hypot(lx - (-0.34 + headX), y - (-0.72));
      const eR = Math.hypot(lx - (0.34 + headX), y - (-0.72));
      if (eL <= 0.22 || eR <= 0.22) {
        const ed = Math.min(eL, eR);
        if (ed <= 0.13) return pal.ear;
        return ed > 0.18 ? pal.rim : pal.body;
      }

      // Rounded front-facing happy mouse head
      const hd = Math.hypot((lx - headX) / 0.34, (y - (-0.48)) / 0.26);
      if (hd <= 1.0) {
        const eyeL = Math.hypot((lx - (-0.13 + headX)) / 0.065, (y - (-0.52)) / 0.075);
        const eyeR = Math.hypot((lx - (0.13 + headX)) / 0.065, (y - (-0.52)) / 0.075);
        if (eyeL <= 1.0 || eyeR <= 1.0) {
          if (y < -0.54) return [255, 255, 255];
          return [20, 16, 16];
        }
        if (Math.hypot(lx - (-0.21 + headX), y - (-0.42)) < 0.07 || Math.hypot(lx - (0.21 + headX), y - (-0.42)) < 0.07) {
          return [255, 148, 174];
        }
        if (Math.hypot((lx - headX) / 0.08, (y - (-0.43)) / 0.06) <= 1.0) return pal.nose;
        if (Math.abs(y - (-0.33)) < 0.035 && Math.abs(lx - headX) < 0.11) return [118, 36, 52];
        if (hd > 0.80) return pal.shade;
        if (y < -0.56) return pal.hi;
        return pal.body;
      }

      // Upper chest
      const chD = Math.hypot((lx - chestX) / 0.28, (y - (-0.12)) / 0.24);
      if (chD <= 1.0) {
        if (Math.hypot((lx - chestX) / 0.16, (y - (-0.10)) / 0.16) <= 1.0) return pal.hi;
        return chD > 0.78 ? pal.shade : pal.body;
      }

      // Shaking hips with red & gold coin Baladi hip scarf!
      const hipD = Math.hypot((lx - hipX) / 0.36, (y - 0.22) / 0.24);
      if (hipD <= 1.0) {
        if (y >= 0.08 && y <= 0.26) {
          if (y >= 0.20) {
            const cx0 = lx - hipX;
            if (Math.abs(cx0 + 0.22) < 0.055 || Math.abs(cx0) < 0.055 || Math.abs(cx0 - 0.22) < 0.055) {
              return [255, 222, 56];
            }
          }
          return [222, 34, 56];
        }
        if (Math.hypot((lx - hipX) / 0.20, (y - 0.28) / 0.14) <= 1.0) return pal.hi;
        return hipD > 0.80 ? pal.shade : pal.body;
      }

      // Expressive swinging human-like arms
      let lArm1, lArm2, lHand, rArm1, rArm2, rHand;
      if (leftArmHigh) {
        lArm1 = distToSeg(lx, y, -0.24 + chestX, -0.18, -0.54 + chestX, -0.26);
        lArm2 = distToSeg(lx, y, -0.54 + chestX, -0.26, -0.62 + chestX, -0.64);
        lHand = Math.hypot(lx - (-0.62 + chestX), y - (-0.70));
        rArm1 = distToSeg(lx, y, 0.24 + chestX, -0.16, 0.56 + chestX, -0.02);
        rArm2 = distToSeg(lx, y, 0.56 + chestX, -0.02, 0.72 + chestX, -0.14);
        rHand = Math.hypot(lx - (0.76 + chestX), y - (-0.18));
      } else {
        rArm1 = distToSeg(lx, y, 0.24 + chestX, -0.18, 0.54 + chestX, -0.26);
        rArm2 = distToSeg(lx, y, 0.54 + chestX, -0.26, 0.62 + chestX, -0.64);
        rHand = Math.hypot(lx - (0.62 + chestX), y - (-0.70));
        lArm1 = distToSeg(lx, y, -0.24 + chestX, -0.16, -0.56 + chestX, -0.02);
        lArm2 = distToSeg(lx, y, -0.56 + chestX, -0.02, -0.72 + chestX, -0.14);
        lHand = Math.hypot(lx - (-0.76 + chestX), y - (-0.18));
      }
      if (lHand <= 0.10 || rHand <= 0.10) return pal.ear;
      if (lArm1 <= 0.085 || lArm2 <= 0.08 || rArm1 <= 0.085 || rArm2 <= 0.08) return pal.body;

      // Two legs planted firmly on floor
      const legL = distToSeg(lx, ly, -0.18 + hipX * 0.4, 0.42, -0.22, 0.78);
      const legR = distToSeg(lx, ly, 0.18 + hipX * 0.4, 0.42, 0.22, 0.78);
      const footL = Math.hypot((lx - (-0.26)) / 0.16, (ly - 0.84) / 0.08);
      const footR = Math.hypot((lx - 0.26) / 0.16, (ly - 0.84) / 0.08);
      if (footL <= 1.0 || footR <= 1.0) return pal.ear;
      if (legL <= 0.095 || legR <= 0.095) return pal.shade;

      // Wagging tail
      const t1 = distToSeg(lx, y, 0.26 + hipX, 0.28, 0.62 + hipX, 0.18 - sway * 0.15);
      const t2 = distToSeg(lx, y, 0.62 + hipX, 0.18 - sway * 0.15, 0.80 + hipX, -0.02 - sway * 0.22);
      if (t1 <= 0.065 || t2 <= 0.055) return pal.tail;

      return null;
    }

    for (let py = 0; py < dim; py++) {
      for (let px = 0; px < dim; px++) {
        const lx = (px + 0.5 - cx) / r;
        const ly = (py + 0.5 - cy) / r;
        const col = sample(lx, ly);
        if (col) {
          const idx = (py * dim + px) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
          occ[py * dim + px] = 1;
        }
      }
    }

    for (let py = 1; py < dim - 1; py++) {
      for (let px = 1; px < dim - 1; px++) {
        const i = py * dim + px;
        if (occ[i]) continue;
        if (occ[i - 1] || occ[i + 1] || occ[i - dim] || occ[i + dim]) {
          const idx = i * 4;
          data[idx] = 36;
          data[idx + 1] = 24;
          data[idx + 2] = 22;
          data[idx + 3] = 230;
        }
      }
    }

    g.putImageData(img, 0, 0);
    return c;
  }

  function getMouseSprite(paletteIdx, size, angle, role, tailBit) {
    const pIdx = ((paletteIdx % PALETTES.length) + PALETTES.length) % PALETTES.length;
    const sPx = Math.max(8, Math.min(26, Math.round(size)));
    const aBin = quantizeAngle(angle);
    const rId = ROLE_IDS[role] || 0;
    const tBit = tailBit ? 1 : 0;
    const key = (pIdx << 16) | (rId << 13) | (sPx << 7) | (aBin << 1) | tBit;

    let sp = mouseCache.get(key);
    if (!sp) {
      if (mouseCache.size >= MAX_CACHE) {
        // Evict oldest 20% cleanly instead of clearing the entire cache!
        const delCount = Math.floor(MAX_CACHE * 0.2);
        const iter = mouseCache.keys();
        for (let i = 0; i < delCount; i++) {
          const k = iter.next().value;
          if (k !== undefined) mouseCache.delete(k);
        }
      }
      sp = renderMouseSprite(PALETTES[pIdx], sPx, aBin, role || 'normal', tBit);
      mouseCache.set(key, sp);
    }
    return sp;
  }

  function getBaladiSprite(paletteIdx, size, beatPhase) {
    const pIdx = ((paletteIdx % PALETTES.length) + PALETTES.length) % PALETTES.length;
    const sPx = Math.max(12, Math.min(34, Math.round(size)));
    let norm = beatPhase % 1;
    if (norm < 0) norm += 1;
    const fIdx = Math.floor(norm * BALADI_FRAMES) % BALADI_FRAMES;
    const key = (pIdx << 11) | (sPx << 5) | fIdx;

    let sp = baladiCache.get(key);
    if (!sp) {
      if (baladiCache.size >= 600) baladiCache.clear();
      sp = renderBaladiSprite(PALETTES[pIdx], sPx, fIdx);
      baladiCache.set(key, sp);
    }
    return sp;
  }

  function drawMouse(ctx, x, y, size, angle, paletteIdx, role, tailBit) {
    // Crisp floor shadow
    ctx.fillStyle = 'rgba(20, 12, 6, 0.28)';
    ctx.fillRect(Math.round(x - size * 0.45 + 1), Math.round(y - size * 0.25 + 2), Math.round(size * 0.9), Math.round(size * 0.55));
    const sp = getMouseSprite(paletteIdx, size, angle, role, tailBit);
    ctx.drawImage(sp, Math.round(x) - (sp.width >> 1), Math.round(y) - (sp.height >> 1));
  }

  function drawBaladiMouse(ctx, x, y, size, beatPhase, paletteIdx) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    // Warm golden spotlight glow on the Persian rug beneath the dancing star!
    ctx.fillStyle = 'rgba(255, 224, 96, 0.28)';
    ctx.beginPath();
    ctx.ellipse(rx, ry + Math.round(size * 0.72), Math.round(size * 0.90), Math.round(size * 0.32), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(20, 10, 6, 0.42)';
    ctx.beginPath();
    ctx.ellipse(rx, ry + Math.round(size * 0.74), Math.round(size * 0.52), Math.round(size * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();

    const sp = getBaladiSprite(paletteIdx, size, beatPhase);
    ctx.drawImage(sp, rx - (sp.width >> 1), ry - (sp.height >> 1));

    // Cheerful floating golden & pink dance sparkles!
    const sway = Math.sin(beatPhase * Math.PI * 2);
    ctx.fillStyle = '#ffe852';
    ctx.fillRect(rx - Math.round(size * 0.9), ry - Math.round(size * 0.65 - sway * 3), 2, 2);
    ctx.fillStyle = '#ff78b8';
    ctx.fillRect(rx + Math.round(size * 0.85), ry - Math.round(size * 0.50 + sway * 3), 2, 2);
  }

  return {
    PALETTES,
    drawMouse,
    drawBaladiMouse
  };
})();
