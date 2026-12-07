'use strict';

// Top-down pixel rubber duck renderer and variety catalog for Ducky.
// Main character: the iconic small yellow rubber duck matching the user's reference sheet
// (pointed upturned tail, plump glossy body, tucked side wings that paddle, prominent round
// head with glossy highlight, dark eyes with white glint, cute bright orange flat beak).
// All sprites are rasterized directly at integer pixel resolution per angle/size/wing phase
// and cached so drawing inside the animation loop allocates zero memory and stays crisp!

window.DuckyRenderer = (function () {
  const ANGLE_BINS = 32; // 11.25 deg per bin — smooth motion with crisp pixel edges

  // 14 clearly distinct rubber duck varieties (Classic Yellow Ducky is #0, the main character!)
  const VARIETIES = [
    {
      id: 'classic',
      name: 'Classic Yellow',
      body: [255, 224, 38],
      shade: [236, 168, 16],
      rim: [192, 118, 10],
      head: [255, 230, 52],
      shine: [255, 252, 200],
      wing: [252, 206, 26],
      wingTip: [242, 154, 14],
      beak: [255, 118, 18],
      beakShade: [212, 74, 8],
      pattern: 'classic'
    },
    {
      id: 'mallard',
      name: 'Royal Mallard',
      body: [158, 108, 66],
      shade: [112, 72, 42],
      rim: [74, 46, 26],
      head: [28, 134, 82],
      shine: [130, 232, 168],
      wing: [128, 86, 52],
      wingTip: [52, 128, 228],
      beak: [242, 198, 42],
      beakShade: [196, 144, 18],
      pattern: 'neckring',
      accent: [248, 248, 250]
    },
    {
      id: 'pekin',
      name: 'Snow Pekin',
      body: [246, 248, 252],
      shade: [204, 214, 228],
      rim: [148, 164, 184],
      head: [254, 254, 255],
      shine: [255, 255, 255],
      wing: [232, 238, 246],
      wingTip: [255, 186, 78],
      beak: [255, 126, 28],
      beakShade: [214, 84, 14],
      pattern: 'shinebar',
      accent: [255, 240, 190]
    },
    {
      id: 'sakura',
      name: 'Sakura Pink',
      body: [255, 178, 206],
      shade: [236, 124, 164],
      rim: [188, 76, 118],
      head: [255, 194, 218],
      shine: [255, 236, 244],
      wing: [250, 152, 188],
      wingTip: [224, 78, 132],
      beak: [255, 138, 88],
      beakShade: [216, 92, 52],
      pattern: 'stripe',
      accent: [255, 228, 238]
    },
    {
      id: 'tuxedo',
      name: 'Tuxedo Duck',
      body: [46, 50, 62],
      shade: [26, 28, 36],
      rim: [14, 16, 22],
      head: [54, 58, 72],
      shine: [152, 164, 190],
      wing: [38, 42, 54],
      wingTip: [245, 248, 255],
      beak: [255, 128, 22],
      beakShade: [212, 82, 12],
      pattern: 'band',
      accent: [244, 248, 255]
    },
    {
      id: 'spiderman',
      name: 'Spider-Man Duck',
      body: [26, 92, 214],
      shade: [18, 62, 162],
      rim: [12, 38, 112],
      head: [232, 32, 42],
      headShade: [182, 18, 28],
      shine: [255, 134, 138],
      wing: [24, 82, 198],
      wingTip: [228, 34, 44],
      beak: [224, 38, 44],
      beakShade: [164, 18, 26],
      pattern: 'spiderman',
      accent: [232, 32, 42],
      web: [26, 20, 24]
    },
    {
      id: 'boss',
      name: 'Boss Duck',
      body: [36, 40, 50],
      shade: [22, 25, 34],
      rim: [12, 14, 20],
      head: [255, 224, 42],
      headShade: [232, 166, 16],
      shine: [255, 252, 204],
      wing: [42, 46, 58],
      wingTip: [255, 212, 54],
      beak: [255, 120, 20],
      beakShade: [210, 74, 10],
      pattern: 'boss',
      accent: [248, 250, 255],
      tie: [228, 36, 48]
    },
    {
      id: 'ogon',
      name: 'Metallic Gold',
      body: [248, 192, 42],
      shade: [204, 138, 14],
      rim: [152, 94, 8],
      head: [255, 214, 72],
      shine: [255, 252, 218],
      wing: [232, 168, 24],
      wingTip: [255, 240, 144],
      beak: [234, 106, 22],
      beakShade: [186, 68, 12],
      pattern: 'shinebar',
      accent: [255, 248, 188]
    },
    {
      id: 'lover',
      name: 'Lover Duck',
      body: [255, 232, 238],
      shade: [244, 182, 198],
      rim: [204, 116, 142],
      head: [255, 240, 244],
      headShade: [242, 186, 202],
      shine: [255, 255, 255],
      wing: [255, 210, 222],
      wingTip: [236, 44, 78],
      beak: [255, 104, 118],
      beakShade: [212, 58, 76],
      pattern: 'lover',
      heart: [234, 28, 62]
    },
    {
      id: 'mint',
      name: 'Mint Lagoon',
      body: [108, 234, 196],
      shade: [52, 188, 154],
      rim: [28, 136, 110],
      head: [132, 244, 210],
      shine: [216, 255, 244],
      wing: [82, 214, 178],
      wingTip: [255, 232, 106],
      beak: [255, 188, 42],
      beakShade: [214, 138, 18],
      pattern: 'net',
      accent: [32, 152, 128]
    },
    {
      id: 'sunset',
      name: 'Sunset Orenji',
      body: [255, 136, 36],
      shade: [224, 86, 18],
      rim: [172, 54, 12],
      head: [242, 96, 24],
      shine: [255, 224, 162],
      wing: [248, 114, 24],
      wingTip: [255, 226, 74],
      beak: [255, 206, 48],
      beakShade: [212, 152, 18],
      pattern: 'stripe',
      accent: [255, 214, 96]
    },
    {
      id: 'lavender',
      name: 'Starry Lavender',
      body: [188, 154, 246],
      shade: [142, 104, 208],
      rim: [98, 66, 158],
      head: [204, 174, 252],
      shine: [240, 230, 255],
      wing: [166, 130, 228],
      wingTip: [112, 62, 178],
      beak: [255, 168, 96],
      beakShade: [218, 118, 56],
      pattern: 'stars',
      accent: [255, 248, 178]
    },
    {
      id: 'cocoa',
      name: 'Cocoa Calm',
      body: [164, 108, 68],
      shade: [118, 72, 42],
      rim: [78, 44, 24],
      head: [178, 122, 80],
      shine: [232, 192, 152],
      wing: [142, 88, 52],
      wingTip: [92, 50, 26],
      beak: [246, 168, 52],
      beakShade: [198, 118, 22],
      pattern: 'net',
      accent: [98, 56, 30]
    },
    {
      id: 'reindeer',
      name: 'Christmas Gazal Duck',
      body: [174, 114, 62],
      shade: [132, 80, 40],
      rim: [86, 48, 22],
      head: [188, 126, 72],
      headShade: [142, 88, 44],
      shine: [236, 194, 144],
      wing: [158, 98, 52],
      wingTip: [38, 156, 76],
      beak: [242, 30, 40],
      beakShade: [182, 16, 24],
      pattern: 'reindeer',
      scarfRed: [224, 34, 46],
      scarfGreen: [34, 158, 72],
      gold: [255, 220, 68],
      antler: [110, 64, 30],
      antlerTip: [148, 92, 48]
    }
  ];

  // Sprite caches (LRU-bounded so memory stays tiny even across Feeding Frenzy size growth)
  const duckCache = new Map();
  const shadowCache = new Map();
  const pufferCache = new Map();
  const frogCache = new Map();
  const MAX_CACHE_ENTRIES = 2200;

  function inHeart(x, y, cx, cy, s) {
    const hx = (y - cy) / s;
    const hy = (x - cx) / s;
    const ax = Math.abs(hx);
    const v = ax * ax + (hy - Math.sqrt(ax) * 0.65) * (hy - Math.sqrt(ax) * 0.65);
    return v <= 0.72;
  }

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

  function quantizeSize(size) {
    // Round to nearest 1 px (min 8, max 46)
    return Math.max(8, Math.min(46, Math.round(size)));
  }

  function clamp255(v) {
    return v < 0 ? 0 : (v > 255 ? 255 : v | 0);
  }

  // Render a single crisp pixel-art top-down rubber duck sprite for a given variety, size, angle, wing phase
  function renderDuckSprite(variety, sizePx, angleBin, wingPhase, mouthOpen) {
    const pad = variety.pattern === 'reindeer' ? 10 : 6;
    const dim = sizePx * 2 + pad;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const theta = (angleBin / ANGLE_BINS) * Math.PI * 2;
    const cosA = Math.cos(theta);
    const sinA = Math.sin(theta);

    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(dim, dim);
    const data = img.data;

    // Wing flare for paddling animation (0 = tucked, 1 = slight gentle paddle out)
    const wingOut = wingPhase === 1 ? 0.055 : 0.0;
    const beakReach = mouthOpen ? 0.16 : 0.0;
    const r = sizePx * 0.86; // characteristic radius in sprite pixels

    const outlineR = 72, outlineG = 42, outlineB = 12;

    // Helper: evaluate if local normalized point (lx, ly) is inside duck silhouette
    // Facing +lx, tail at -lx, symmetric across ly
    function sampleDuck(lx, ly) {
      const aly = Math.abs(ly);

      // 1) Head circle (drawn on top of body, centered forward at lx = +0.28)
      const hdx = lx - 0.28;
      const hdy = ly;
      const headR = 0.43;
      const hDist = Math.sqrt(hdx * hdx + hdy * hdy);

      // 2) Beak (protruding front bill from lx = +0.56 to +0.98 + beakReach)
      const bdx = (lx - (0.74 + beakReach * 0.5)) / (0.27 + beakReach * 0.5);
      const bdy = ly / (0.20 + (lx > 0.65 ? (lx - 0.65) * 0.12 : 0));
      const inBeak = lx >= 0.52 && (bdx * bdx + bdy * bdy) <= 1.0;

      // 3) Plump teardrop body + pointed upturned rubber-duck tail at -lx
      // Taper width smoothly toward rear tail tip at lx = -0.96
      let inBody = false;
      let bodyEdge = 0;
      if (lx >= -0.98 && lx <= 0.58) {
        let halfW;
        if (lx < -0.18) {
          // Tail taper from lx = -0.18 (full plump) to -0.98 (cute pointed tail tip)
          const t = (lx + 0.98) / 0.80; // 0 at tip, 1 at widest back
          halfW = 0.62 * Math.pow(Math.max(0, t), 0.66);
        } else {
          // Rounded front chest
          const t = (lx + 0.18) / 0.76;
          halfW = 0.62 * Math.sqrt(Math.max(0, 1 - t * t * 0.92));
        }
        if (aly <= halfW && halfW > 0.02) {
          inBody = true;
          bodyEdge = aly / halfW;
        }
      }

      // 4) Side wings hugging left & right flanks (curved teardrop pads)
      const wCenterX = -0.14 - wingOut * 0.25;
      const wCenterY = 0.52 + wingOut;
      const wdx = (lx - wCenterX) / 0.40;
      const wdy = (aly - wCenterY) / 0.16;
      const inWing = (wdx * wdx + wdy * wdy) <= 1.0;

      // Special Accessory 1: Christmas Gazal / Reindeer branching antlers
      if (variety.pattern === 'reindeer') {
        const mainStem = distToSeg(lx, aly, 0.22, 0.30, 0.12, 0.84);
        const tine1 = distToSeg(lx, aly, 0.17, 0.54, 0.36, 0.70);
        const tine2 = distToSeg(lx, aly, 0.14, 0.68, -0.04, 0.86);
        const thick = 0.075;
        if ((mainStem <= thick || tine1 <= thick * 0.88 || tine2 <= thick * 0.88) && aly >= 0.28) {
          if (aly > 0.72 || tine1 <= thick * 0.65) return variety.antlerTip;
          return variety.antler;
        }
      }

      // Special Accessory 2: Boss Duck pitch-black glossy sunglasses
      if (variety.pattern === 'boss') {
        const inLens = lx >= 0.45 && lx <= 0.69 && aly >= 0.06 && aly <= 0.36;
        const inBridge = lx >= 0.52 && lx <= 0.62 && aly < 0.08;
        const inArm = distToSeg(lx, aly, 0.52, 0.35, 0.18, 0.42) <= 0.055;
        if (inLens || inBridge || inArm) {
          if (inLens && Math.abs((lx - 0.56) - (aly - 0.21) * 0.65) < 0.045 && aly > 0.13 && aly < 0.28) {
            return [226, 236, 250];
          }
          if (inLens && lx > 0.64) return [42, 46, 58];
          return [14, 16, 22];
        }
      }

      if (hDist > headR && !inBeak && !inBody && !inWing) {
        return null;
      }

      // Layer priority (top-down 3D depth):
      // Accessories > Head > Eyes > Beak > Wings > Body

      // --- HEAD LAYER ---
      if (hDist <= headR) {
        // Spider-Man iconic angular white mask eyes + web lines
        if (variety.pattern === 'spiderman') {
          const ex = lx - 0.52;
          const ey = aly - 0.18;
          const rotX = ex * 0.85 + ey * 0.52;
          const rotY = -ex * 0.52 + ey * 0.85;
          const ed = Math.sqrt((rotX / 0.15) * (rotX / 0.15) + (rotY / 0.10) * (rotY / 0.10));
          if (ed <= 1.0) {
            if (ed <= 0.64) return [252, 254, 255];
            return [18, 16, 22];
          }
          const wang = Math.atan2(hdy, hdx);
          const spoke = Math.abs(Math.sin(wang * 4));
          if ((spoke < 0.10 && hDist > 0.08) || Math.abs(hDist - 0.24) < 0.025) {
            return variety.web;
          }
        } else if (variety.pattern !== 'boss') {
          // Dark glossy eyes peeking symmetrically near front of head
          const ex = lx - 0.56;
          const ey = aly - 0.19;
          const eyeD = Math.sqrt((ex / 0.095) * (ex / 0.095) + (ey / 0.085) * (ey / 0.085));
          if (eyeD <= 1.0) {
            if (ex < -0.01 && ey < 0.01 && sizePx >= 11) {
              return [255, 255, 255];
            }
            return [22, 16, 12];
          }
        }

        // Cute red heart crown mark on Lover Duck
        if (variety.pattern === 'lover' && inHeart(lx, ly, 0.22, 0.0, 0.15)) {
          return variety.heart;
        }

        // Glossy top-down specular highlight on crown of head (matches reference image!)
        const shx = lx - 0.22;
        const shy = ly + 0.07;
        const shineD = Math.sqrt(shx * shx + shy * shy);
        if (variety.pattern !== 'lover' && shineD < 0.145) {
          return variety.shine;
        }
        if (variety.pattern !== 'lover' && shineD < 0.23) {
          return [
            clamp255((variety.head[0] + variety.shine[0]) * 0.5),
            clamp255((variety.head[1] + variety.shine[1]) * 0.5),
            clamp255((variety.head[2] + variety.shine[2]) * 0.5)
          ];
        }

        // Subtle curved 3D shading around head edge so head pops cleanly above body
        if (hDist > headR * 0.84) {
          return variety.headShade || variety.shade;
        }
        return variety.head;
      }

      // --- BEAK LAYER ---
      if (inBeak) {
        if (variety.pattern === 'reindeer') {
          if (Math.hypot(lx - 0.84, ly + 0.04) < 0.09) {
            return [255, 232, 232]; // glowing shiny Rudolph highlight
          }
          if (bdx * bdx + bdy * bdy > 0.68) return variety.beakShade;
          return variety.beak;
        }
        // Glossy specular ridge on center of orange bill
        if (lx > 0.72 && lx < 0.89 && aly < 0.065) {
          return [
            clamp255(variety.beak[0] + 42),
            clamp255(variety.beak[1] + 58),
            clamp255(variety.beak[2] + 52)
          ];
        }
        // Subtle darker rim on front/sides of beak
        if (bdx * bdx + bdy * bdy > 0.68) {
          return variety.beakShade;
        }
        return variety.beak;
      }

      // --- WINGS LAYER ---
      if (inWing && (!inBody || aly > 0.42)) {
        if (variety.pattern === 'reindeer' && lx < -0.20) {
          return lx < -0.34 ? variety.scarfRed : variety.wingTip;
        }
        // Contrasting wing tips toward rear of wing
        if (lx < -0.26) {
          return variety.wingTip;
        }
        if (wdy > 0.48) {
          return variety.rim;
        }
        return variety.wing;
      }

      // --- BODY & UPTURNED TAIL LAYER ---
      let col = variety.body;
      const p = variety.pattern;

      if (p === 'spiderman') {
        if (lx > -0.45 && aly < 0.34) {
          col = variety.accent;
          const spCore = Math.hypot((lx + 0.25) / 0.11, ly / 0.08) <= 1.0;
          const leg1 = distToSeg(lx, aly, -0.25, 0.05, -0.14, 0.20) <= 0.03;
          const leg2 = distToSeg(lx, aly, -0.25, 0.05, -0.36, 0.20) <= 0.03;
          if (spCore || leg1 || leg2) return variety.web;
        }
        if (lx < -0.58 && lx > -0.72 && aly < 0.30) col = variety.accent;
      } else if (p === 'boss') {
        if (hDist < headR + 0.22 && lx < 0.20 && aly < 0.28) {
          if (aly < 0.085 && lx < 0.02) return variety.tie;
          return variety.accent;
        }
        if (aly > 0.26 && aly < 0.34 && lx < -0.16 && lx > -0.66) {
          return [62, 68, 84];
        }
      } else if (p === 'lover') {
        if (inHeart(lx, ly, -0.34, 0.0, 0.27)) return variety.heart;
        if (inHeart(lx, aly, -0.58, 0.23, 0.13)) return variety.heart;
      } else if (p === 'reindeer') {
        if (hDist < headR + 0.20 && lx < 0.22) {
          if (aly < 0.09) return variety.gold;
          const stripe = Math.floor((ly + 1.0) * 7) % 2;
          return stripe === 0 ? variety.scarfRed : variety.scarfGreen;
        }
        if (lx < -0.20 && lx > -0.66 && aly < 0.34) {
          if (lx > -0.27 || lx < -0.59 || aly > 0.27) return [248, 250, 252];
          if (Math.hypot(lx + 0.43, ly) < 0.09) return variety.gold;
          return variety.scarfRed;
        }
      } else if (p === 'neckring') {
        if (hDist < headR + 0.20 && lx < 0.22) return variety.accent;
      } else if (p === 'band') {
        if (lx > -0.34 && lx < -0.04) col = variety.accent;
      } else if (p === 'stripe') {
        if (aly < 0.13 && lx < -0.10 && lx > -0.82) col = variety.accent;
      } else if (p === 'net') {
        const gx = Math.floor((lx + 1.2) * 8);
        const gy = Math.floor((ly + 1.2) * 8);
        if (((gx + gy) & 1) === 0 && lx < -0.12 && bodyEdge < 0.80) col = variety.accent;
      } else if (p === 'stars') {
        const d1 = Math.hypot(lx + 0.34, ly - 0.20);
        const d2 = Math.hypot(lx + 0.56, ly + 0.14);
        const d3 = Math.hypot(lx + 0.44, ly + 0.02);
        if (d1 < 0.08 || d2 < 0.08 || d3 < 0.07) return variety.accent;
      } else if (p === 'shinebar') {
        if (aly < 0.12 && lx < -0.14 && lx > -0.78) return variety.accent;
      }

      // Soft neck shadow immediately behind the round head (skip for boss collar & reindeer scarf)
      if (hDist < headR + 0.11 && lx < 0.30 && p !== 'boss' && p !== 'reindeer' && p !== 'neckring') {
        return variety.shade;
      }

      // Upturned pointed tail highlight (matches top-down reference image!)
      if (lx < -0.64 && aly < 0.16) {
        return p === 'reindeer' ? [246, 236, 218] : variety.shine;
      }

      // Curved 3D rim shading on outer body flanks
      if (bodyEdge > 0.82) {
        return variety.rim;
      }
      if (bodyEdge > 0.64) {
        return variety.shade;
      }

      // Subtle glossy highlight along center-left back
      if (lx < -0.22 && lx > -0.58 && ly < 0.04 && ly > -0.18 && p === 'classic') {
        return [
          clamp255((col[0] + variety.shine[0]) * 0.5),
          clamp255((col[1] + variety.shine[1]) * 0.5),
          clamp255((col[2] + variety.shine[2]) * 0.5)
        ];
      }

      return col;
    }

    // First pass: fill pixels
    const occupied = new Uint8Array(dim * dim);
    for (let py = 0; py < dim; py++) {
      for (let px = 0; px < dim; px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        // Rotate into duck local space
        const lx = (dx * cosA + dy * sinA) / r;
        const ly = (-dx * sinA + dy * cosA) / r;
        const col = sampleDuck(lx, ly);
        if (col) {
          const idx = (py * dim + px) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
          occupied[py * dim + px] = 1;
        }
      }
    }

    // Second pass: crisp 1-pixel warm outline around silhouette for pixel-art clarity
    for (let py = 1; py < dim - 1; py++) {
      for (let px = 1; px < dim - 1; px++) {
        const pIdx = py * dim + px;
        if (occupied[pIdx]) continue;
        if (
          occupied[pIdx - 1] ||
          occupied[pIdx + 1] ||
          occupied[pIdx - dim] ||
          occupied[pIdx + dim]
        ) {
          const idx = pIdx * 4;
          data[idx] = outlineR;
          data[idx + 1] = outlineG;
          data[idx + 2] = outlineB;
          data[idx + 3] = 215;
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // Render a cached soft shadow sprite matching the duck silhouette
  function renderShadowSprite(sizePx, angleBin) {
    const pad = 6;
    const dim = sizePx * 2 + pad;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const theta = (angleBin / ANGLE_BINS) * Math.PI * 2;
    const cosA = Math.cos(theta);
    const sinA = Math.sin(theta);
    const r = sizePx * 0.84;

    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(dim, dim);
    const data = img.data;

    for (let py = 0; py < dim; py++) {
      for (let px = 0; px < dim; px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        const lx = (dx * cosA + dy * sinA) / r;
        const ly = (-dx * sinA + dy * cosA) / r;
        // Soft teardrop oval shadow
        const sx = (lx + 0.05) / 0.86;
        const sy = ly / 0.62;
        const d2 = sx * sx + sy * sy;
        if (d2 <= 1.0) {
          const idx = (py * dim + px) * 4;
          data[idx] = 8;
          data[idx + 1] = 66;
          data[idx + 2] = 82;
          data[idx + 3] = d2 < 0.72 ? 66 : 34;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // Render the optional small round spiky/fluffy Puffer Duck!
  function renderPufferSprite(sizePx, angleBin, puffStage) {
    // puffStage: 0 (calm small round duckling), 1 (half puffed), 2 (full round spiky puff!)
    const scaleMult = 1 + puffStage * 0.34;
    const effR = Math.round(sizePx * scaleMult);
    const pad = 10;
    const dim = effR * 2 + pad;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const theta = (angleBin / ANGLE_BINS) * Math.PI * 2;
    const cosA = Math.cos(theta);
    const sinA = Math.sin(theta);

    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(dim, dim);
    const data = img.data;

    const r = effR * 0.78;
    const occupied = new Uint8Array(dim * dim);

    for (let py = 0; py < dim; py++) {
      for (let px = 0; px < dim; px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        const lx = (dx * cosA + dy * sinA) / r;
        const ly = (-dx * sinA + dy * cosA) / r;
        const dist = Math.sqrt(lx * lx + ly * ly);
        const ang = Math.atan2(ly, lx);

        // Cute spiky ruffled feathers radiating outward when puffed!
        const spikeAmp = puffStage === 0 ? 0.06 : (puffStage === 1 ? 0.18 : 0.30);
        const spikeWave = Math.pow(Math.max(0, Math.cos(ang * 10)), 2);
        const bodyR = 0.82 + spikeWave * spikeAmp;

        // Cute small orange beak at front
        const inBeak = lx >= 0.68 && lx <= 1.12 && Math.abs(ly) <= 0.19;

        let col = null;
        if (inBeak && dist > 0.72) {
          col = lx > 0.98 ? [216, 82, 16] : [255, 128, 28];
        } else if (dist <= bodyR) {
          // Big expressive startled eyes when puffed!
          const ex = lx - 0.42;
          const ey = Math.abs(ly) - 0.26;
          const eyeR = puffStage >= 1 ? 0.14 : 0.11;
          const ed = Math.hypot(ex, ey);
          if (ed <= eyeR) {
            if (puffStage >= 1 && ed > eyeR * 0.58) {
              col = [255, 255, 255]; // wide startled white ring
            } else if (ex < -0.02 && ey < 0.02) {
              col = [255, 255, 255];
            } else {
              col = [22, 16, 12];
            }
          } else if (dist > 0.84) {
            // Spiky cream-amber feather tips
            col = [255, 246, 184];
          } else if (Math.hypot(lx - 0.12, ly + 0.14) < 0.24) {
            // Glossy pale lemon highlight
            col = [255, 252, 214];
          } else if (dist > 0.66) {
            // Warm golden puffed belly shading
            col = [242, 184, 52];
          } else {
            // Sunny cream-yellow puffer duckling body
            col = [255, 234, 96];
          }
        }

        if (col) {
          const idx = (py * dim + px) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
          occupied[py * dim + px] = 1;
        }
      }
    }

    // Crisp 1-pixel warm outline
    for (let py = 1; py < dim - 1; py++) {
      for (let px = 1; px < dim - 1; px++) {
        const pIdx = py * dim + px;
        if (occupied[pIdx]) continue;
        if (occupied[pIdx - 1] || occupied[pIdx + 1] || occupied[pIdx - dim] || occupied[pIdx + dim]) {
          const idx = pIdx * 4;
          data[idx] = 88;
          data[idx + 1] = 52;
          data[idx + 2] = 14;
          data[idx + 3] = 215;
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function getDuckSprite(varietyIndex, size, angle, wingPhase, mouthOpen) {
    const vIdx = ((varietyIndex % VARIETIES.length) + VARIETIES.length) % VARIETIES.length;
    const sPx = quantizeSize(size);
    const aBin = quantizeAngle(angle);
    const wBit = wingPhase ? 1 : 0;
    const mBit = mouthOpen ? 1 : 0;
    const key = (vIdx << 14) | (sPx << 7) | (aBin << 2) | (wBit << 1) | mBit;

    let sprite = duckCache.get(key);
    if (!sprite) {
      if (duckCache.size >= MAX_CACHE_ENTRIES) {
        // Evict oldest quarter cleanly
        const delCount = Math.floor(MAX_CACHE_ENTRIES * 0.25);
        const iter = duckCache.keys();
        for (let i = 0; i < delCount; i++) {
          const k = iter.next().value;
          if (k !== undefined) duckCache.delete(k);
        }
      }
      sprite = renderDuckSprite(VARIETIES[vIdx], sPx, aBin, wBit, mBit === 1);
      duckCache.set(key, sprite);
    }
    return sprite;
  }

  function getShadowSprite(size, angle) {
    const sPx = quantizeSize(size);
    const aBin = quantizeAngle(angle);
    const key = (sPx << 6) | aBin;
    let sprite = shadowCache.get(key);
    if (!sprite) {
      if (shadowCache.size >= 800) shadowCache.clear();
      sprite = renderShadowSprite(sPx, aBin);
      shadowCache.set(key, sprite);
    }
    return sprite;
  }

  function getPufferSprite(size, angle, puffAmount) {
    const sPx = quantizeSize(size);
    const aBin = quantizeAngle(angle);
    const stage = puffAmount > 0.62 ? 2 : (puffAmount > 0.22 ? 1 : 0);
    const key = (sPx << 8) | (aBin << 2) | stage;
    let sprite = pufferCache.get(key);
    if (!sprite) {
      if (pufferCache.size >= 400) pufferCache.clear();
      sprite = renderPufferSprite(sPx, aBin, stage);
      pufferCache.set(key, sprite);
    }
    return sprite;
  }

  // Render the cute dancing pixel frog!
  // pose: 0 = perched/crouched, 1 = swing-left wave, 2 = swing-right wave + puff cheeks, 3 = leaping!
  function renderFrogSprite(sizePx, angleBin, pose) {
    const pad = 10;
    const dim = sizePx * 2 + pad;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const theta = (angleBin / ANGLE_BINS) * Math.PI * 2;
    const cosA = Math.cos(theta);
    const sinA = Math.sin(theta);
    const r = sizePx * 0.82;

    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(dim, dim);
    const data = img.data;

    const occupied = new Uint8Array(dim * dim);

    for (let py = 0; py < dim; py++) {
      for (let px = 0; px < dim; px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        const lx = (dx * cosA + dy * sinA) / r;
        const ly = (-dx * sinA + dy * cosA) / r;
        const aly = Math.abs(ly);

        let col = null;

        // Big goofy pop-out frog eyes near front-sides of head!
        const ex = lx - 0.44;
        const ey = aly - 0.32;
        const eyeDist = Math.hypot(ex, ey);
        if (eyeDist <= 0.22) {
          // Goofy playful pupil offset depending on dance pose!
          const lookY = pose === 1 ? -0.05 : (pose === 2 ? 0.05 : 0);
          const pd = Math.hypot(lx - 0.50, (ly > 0 ? ly - 0.32 : ly + 0.32) - lookY);
          if (pd <= 0.095) {
            col = [18, 18, 22]; // dark shiny pupil
          } else if (eyeDist <= 0.165) {
            col = [252, 255, 245]; // bright white sclera
          } else {
            col = [56, 198, 64]; // green eye rim
          }
        }

        // Cute rosy cheeks / happy puffed dance throat when swinging!
        if (!col && Math.hypot(lx - 0.56, aly - 0.16) <= (pose === 2 ? 0.13 : 0.09)) {
          col = [255, 138, 162];
        }

        // Plump green frog body (slightly stretched when leaping!)
        if (!col) {
          const bx = (lx + (pose === 3 ? 0.02 : 0.06)) / (pose === 3 ? 0.78 : 0.68);
          const by = ly / (pose === 3 ? 0.50 : 0.58);
          const bd = bx * bx + by * by;
          if (bd <= 1.0) {
            // Cute dark-green spots & glossy lime shine on frog's back!
            const spot1 = Math.hypot(lx + 0.16, aly - 0.22) < 0.12;
            const spot2 = Math.hypot(lx + 0.36, ly) < 0.10;
            const shine = Math.hypot(lx - 0.06, ly + 0.10) < 0.22;
            if (spot1 || spot2) {
              col = [36, 152, 52];
            } else if (shine) {
              col = [152, 248, 114];
            } else if (bd > 0.72) {
              col = [42, 168, 56];
            } else {
              col = [82, 222, 82];
            }
          }
        }

        // Expressive dancing arms & kicking webbed hind legs!
        if (!col) {
          let leftArm = 9, rightArm = 9, leftLeg = 9, rightLeg = 9;
          if (pose === 0) {
            // Perched cutely on lily pad
            leftArm = distToSeg(lx, ly, 0.24, -0.44, 0.54, -0.66);
            rightArm = distToSeg(lx, ly, 0.24, 0.44, 0.54, 0.66);
            leftLeg = distToSeg(lx, ly, -0.34, -0.44, -0.62, -0.68);
            rightLeg = distToSeg(lx, ly, -0.34, 0.44, -0.62, 0.68);
          } else if (pose === 1) {
            // Funny swing LEFT — left arm flung high out, right leg kicked!
            leftArm = distToSeg(lx, ly, 0.22, -0.42, 0.68, -0.92);
            rightArm = distToSeg(lx, ly, 0.20, 0.42, 0.38, 0.64);
            leftLeg = distToSeg(lx, ly, -0.34, -0.44, -0.58, -0.66);
            rightLeg = distToSeg(lx, ly, -0.32, 0.42, -0.78, 0.86);
          } else if (pose === 2) {
            // Funny swing RIGHT — right arm flung high out, left leg kicked!
            leftArm = distToSeg(lx, ly, 0.20, -0.42, 0.38, -0.64);
            rightArm = distToSeg(lx, ly, 0.22, 0.42, 0.68, 0.92);
            leftLeg = distToSeg(lx, ly, -0.32, -0.42, -0.78, -0.86);
            rightLeg = distToSeg(lx, ly, -0.34, 0.44, -0.58, 0.66);
          } else {
            // Full mid-air leap / jump pose — front paws stretched forward, back legs kicked way back!
            leftArm = distToSeg(lx, ly, 0.26, -0.38, 0.80, -0.74);
            rightArm = distToSeg(lx, ly, 0.26, 0.38, 0.80, 0.74);
            leftLeg = distToSeg(lx, ly, -0.38, -0.36, -1.06, -0.72);
            rightLeg = distToSeg(lx, ly, -0.38, 0.36, -1.06, 0.72);
          }

          if (leftArm <= 0.13 || rightArm <= 0.13 || leftLeg <= 0.16 || rightLeg <= 0.16) {
            // Bright chartreuse webbed toes at extremities
            if (Math.hypot(lx, ly) > 0.84) {
              col = [166, 246, 102];
            } else {
              col = [62, 198, 66];
            }
          }
        }

        if (col) {
          const idx = (py * dim + px) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
          occupied[py * dim + px] = 1;
        }
      }
    }

    // Crisp 1-pixel dark forest-green outline
    for (let py = 1; py < dim - 1; py++) {
      for (let px = 1; px < dim - 1; px++) {
        const pIdx = py * dim + px;
        if (occupied[pIdx]) continue;
        if (occupied[pIdx - 1] || occupied[pIdx + 1] || occupied[pIdx - dim] || occupied[pIdx + dim]) {
          const idx = pIdx * 4;
          data[idx] = 20;
          data[idx + 1] = 68;
          data[idx + 2] = 26;
          data[idx + 3] = 225;
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function getFrogSprite(size, angle, pose) {
    const sPx = quantizeSize(size);
    const aBin = quantizeAngle(angle);
    const pBits = pose & 3;
    const key = (sPx << 8) | (aBin << 2) | pBits;
    let sprite = frogCache.get(key);
    if (!sprite) {
      if (frogCache.size >= 400) frogCache.clear();
      sprite = renderFrogSprite(sPx, aBin, pBits);
      frogCache.set(key, sprite);
    }
    return sprite;
  }

  function drawFrog(ctx, x, y, size, angle, pose, airHeight) {
    const h = airHeight || 0;
    const drawSize = size * (1 + h * 0.38);
    // Soft shadow beneath frog (separates further while jumping in mid-air!)
    const sh = getShadowSprite(size * 0.78, angle);
    ctx.drawImage(
      sh,
      Math.round(x) - (sh.width >> 1) + 2,
      Math.round(y + h * 5) - (sh.height >> 1) + 2
    );
    const sp = getFrogSprite(drawSize, angle, pose);
    ctx.drawImage(
      sp,
      Math.round(x) - (sp.width >> 1),
      Math.round(y - h * 9) - (sp.height >> 1)
    );
  }

  function drawDuckShadow(ctx, x, y, size, angle) {
    const sh = getShadowSprite(size, angle);
    const hw = sh.width >> 1;
    const hh = sh.height >> 1;
    const offset = Math.max(2, Math.round(size * 0.22));
    ctx.drawImage(sh, Math.round(x) - hw + offset, Math.round(y) - hh + offset);
  }

  function drawDuck(ctx, x, y, size, angle, varietyIndex, wingPhase, mouthOpen) {
    const sp = getDuckSprite(varietyIndex, size, angle, wingPhase, mouthOpen);
    const hw = sp.width >> 1;
    const hh = sp.height >> 1;
    ctx.drawImage(sp, Math.round(x) - hw, Math.round(y) - hh);
  }

  function drawPufferDuck(ctx, x, y, size, angle, puffAmount) {
    const sh = getShadowSprite(size * (1 + puffAmount * 0.32), angle);
    ctx.drawImage(sh, Math.round(x) - (sh.width >> 1) + 3, Math.round(y) - (sh.height >> 1) + 3);
    const sp = getPufferSprite(size, angle, puffAmount);
    ctx.drawImage(sp, Math.round(x) - (sp.width >> 1), Math.round(y) - (sp.height >> 1));
  }

  return {
    VARIETIES,
    drawDuckShadow,
    drawDuck,
    drawPufferDuck,
    drawFrog,
    getDuckSprite
  };
})();
