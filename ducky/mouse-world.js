'use strict';

// Mouse House simulation brain for Ducky ("مود الفار"):
// - Calm mode: DJ Wall & Speaker are hidden off-screen to the left; mice hide in 4 burrows,
//   chew sofa/chair/curtains, cook at the smoky stove, sneak to open/close the fridge to steal
//   cheese, watch TV, and zap channels with the remote.
// - Music ON: 2 helper mice pull the hidden DJ Wall + Dual-Cone Tower Speaker out from the left,
//   the DJ Mouse (with neon headphones) hops behind the turntables, everyone drops their chores
//   and scurries at a smooth, readable speed to dance around the matched-size Baladi Star Mouse!
// - Music OFF: DJ lights turn off, 2 helper mice carry the DJ Wall & Speaker back off-screen
//   to the left until hidden, and everyone returns to their chores and burrows!

window.DuckyMouseWorld = (function () {
  const MOUSE_MOVES = ['Baladi', 'Ring', 'Baladi', 'Wave', 'Conga', 'Baladi', 'Starburst', 'Scatter'];

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function lerpAngle(curr, target, t) {
    return curr + wrapAngle(target - curr) * t;
  }

  function createMouseWorld() {
    const scene = window.DuckyMouseScene.createMouseScene();
    const Renderer = window.DuckyMouseRenderer;

    let W = 0;
    let H = 0;
    let mice = [];
    let desiredCount = 12;

    let currentMove = 'Baladi';
    let moveIdx = 0;
    let beatsInMove = 0;
    let forcedMove = null;
    let danceTime = 0;
    let beatPulse = 0;
    let smoothPulse = 0;
    let baladiPhase = 0;
    let wasDancing = false;
    let simTime = 0;

    // DJ Wall + Dual-Cone Tower Speaker state machine
    // 'hidden-left' -> 'fetching' -> 'pulling-in' -> 'active' -> 'returning-fetch' -> 'returning' -> 'hidden-left'
    const djRig = {
      state: 'hidden-left',
      x: -34,
      y: 120,
      vx: 0
    };

    const holeOccupied = [false, false, false, false];
    const danceTarget = { x: 0, y: 0, angle: 0, useAngle: false };

    function getJobAnchor(m) {
      const a = scene.anchors;
      switch (m.job) {
        case 'chef':
          return { x: a.stove.standX, y: a.stove.standY, angle: -Math.PI * 0.5 };
        case 'fridge':
          if (m.fridgePhase === 'steal') {
            return { x: a.fridge.grabX, y: a.fridge.grabY, angle: 0 };
          }
          return { x: a.fridge.waitX, y: a.fridge.waitY, angle: Math.PI * 0.85 };
        case 'tv':
          return { x: a.sofaTv.x, y: a.sofaTv.y, angle: -Math.PI * 0.5 };
        case 'remote':
          return { x: a.sofaRemote.x, y: a.sofaRemote.y, angle: -Math.PI * 0.5 - 0.14 };
        case 'chew-sofa':
          return { x: a.sofaChew.x, y: a.sofaChew.y, angle: 0 };
        case 'chew-chair':
          return { x: a.chairChew.x, y: a.chairChew.y, angle: Math.PI };
        case 'chew-curtain':
          return { x: a.curtainChew.x, y: a.curtainChew.y, angle: -Math.PI * 0.65 };
        case 'dj':
        case 'burrow': {
          const hl = a.holes[m.holeIdx % a.holes.length];
          return { x: hl.x, y: hl.y, angle: Math.atan2(hl.y - hl.exitY, hl.x - hl.exitX) };
        }
        default:
          return { x: m.roamX, y: m.roamY, angle: m.angle };
      }
    }

    function buildMice(count) {
      desiredCount = Math.max(11, Math.min(26, count || 12));
      const a = scene.anchors;
      mice = [];

      // Core cast (11 signature mice):
      // #0 Chef, #1 Fridge Raider, #2 TV Watcher & Baladi Star, #3 Remote Holder,
      // #4/#5/#6 Furniture Chewers, #7 DJ Mouse (left burrow!), #8/#9 the 2 DJ Carrier Mice, #10 Burrow Mouse
      const coreDefs = [
        { job: 'chef',         pal: 0, role: 'chef',   size: 11.2 },
        { job: 'fridge',       pal: 1, role: 'normal', size: 11.2 },
        { job: 'tv',           pal: 2, role: 'normal', size: 11.2 }, // Baladi Star (matched size!)
        { job: 'remote',       pal: 1, role: 'remote', size: 11.2 },
        { job: 'chew-sofa',    pal: 0, role: 'chew',   size: 10.5 },
        { job: 'chew-chair',   pal: 3, role: 'chew',   size: 10.5 },
        { job: 'chew-curtain', pal: 4, role: 'chew',   size: 10.5 },
        { job: 'dj',           pal: 0, role: 'dj',     size: 11.2, holeIdx: 2 }, // DJ Mouse emerges from left burrow!
        { job: 'burrow',       pal: 1, role: 'normal', size: 10.8, holeIdx: 0, carrierSlot: 0 }, // Carrier #1
        { job: 'burrow',       pal: 4, role: 'normal', size: 10.8, holeIdx: 1, carrierSlot: 1 }, // Carrier #2
        { job: 'burrow',       pal: 3, role: 'normal', size: 10.5, holeIdx: 3 }
      ];

      for (let i = 0; i < desiredCount; i++) {
        let def;
        if (i < coreDefs.length) {
          def = coreDefs[i];
        } else if (i % 2 === 0) {
          def = { job: 'burrow', pal: i % 5, role: 'normal', size: 10.5, holeIdx: i % 4 };
        } else {
          def = { job: 'roam', pal: i % 5, role: i % 3 === 0 ? 'cheese' : 'normal', size: 10.5 };
        }

        const isHiddenStart = def.job === 'burrow' || def.job === 'dj';
        const m = {
          id: i,
          job: def.job,
          palette: def.pal,
          baseRole: def.role,
          role: def.role,
          size: def.size,
          holeIdx: def.holeIdx !== undefined ? def.holeIdx : 0,
          carrierSlot: def.carrierSlot !== undefined ? def.carrierSlot : -1,
          hidden: isHiddenStart,
          x: a.rug.cx,
          y: a.rug.cy,
          vx: 0,
          vy: 0,
          angle: 0,
          renderWiggle: 0,
          turnSign: (i % 2 === 0) ? 1 : -1,
          // Noticeably calmer, natural scurrying speed so movements are clear and fun to watch!
          speed: 27 + (i % 4) * 2.5,
          tailPhase: Math.random() * Math.PI * 2,
          fridgePhase: 'steal',
          fridgeTimer: 3.4,
          remoteTimer: 2.5,
          chewTimer: 0,
          roamX: a.rug.cx + (Math.random() - 0.5) * 85,
          roamY: a.rug.cy + (Math.random() - 0.5) * 55,
          roamTimer: 2.5 + Math.random() * 3.5,
          scareTimer: 0,
          isBaladiStar: i === 2
        };

        const home = getJobAnchor(m);
        m.x = home.x;
        m.y = home.y;
        m.angle = home.angle;
        mice.push(m);
      }

      djRig.state = 'hidden-left';
      djRig.x = a.djHidden.x;
      djRig.y = a.djHidden.y;
      djRig.vx = 0;
    }

    function resize(w, h) {
      if (w === W && h === H && mice.length > 0) return;
      W = w;
      H = h;
      scene.resize(W, H);
      if (mice.length === 0) {
        buildMice(desiredCount);
      } else {
        const a = scene.anchors;
        djRig.y = a.djStage.y;
        if (djRig.state === 'hidden-left') djRig.x = a.djHidden.x;
        else if (djRig.state === 'active') djRig.x = a.djStage.x;

        for (let i = 0; i < mice.length; i++) {
          const m = mice[i];
          if (wasDancing) {
            if (m.isBaladiStar && currentMove === 'Baladi') {
              m.x = a.rug.cx + 12;
              m.y = a.rug.cy;
            }
          } else if (djRig.state === 'hidden-left') {
            const home = getJobAnchor(m);
            m.x = home.x;
            m.y = home.y;
            m.angle = home.angle;
          }
        }
      }
    }

    function setCount(count) {
      const mapped = count <= 6 ? 11 : (count <= 10 ? 12 : count);
      if (mapped !== desiredCount || mice.length === 0) {
        buildMice(mapped);
      }
    }

    function setTheme(themeName) {
      scene.setTheme(themeName);
    }

    // Smooth, flexible velocity-inertia steering with organic curved reversals.
    // Instead of snapping 180 deg or sliding backward tail-first, mice ease into a tight
    // curved U-turn along their turning nose and accelerate smoothly out of the reversal.
    function steerMouse(m, tx, ty, maxSpeed, dt, faceAngle, useFaceAngle, accelRate, turnRate) {
      const dx = tx - m.x;
      const dy = ty - m.y;
      const dist = Math.hypot(dx, dy);

      const accel = accelRate || 7.2;
      const turn = turnRate || 8.5;
      const velBlend = 1 - Math.exp(-accel * dt);
      const angBlend = 1 - Math.exp(-turn * dt);

      // Smooth blend between travel-facing (far) and formation-facing (near target)
      let faceBlend = 0;
      if (useFaceAngle) {
        if (dist <= 10) faceBlend = 1;
        else if (dist < 28) {
          const u = (dist - 10) / 18;
          faceBlend = 1 - (u * u * (3 - 2 * u)); // smoothstep 1 -> 0
        }
      }

      let desiredVx = 0;
      let desiredVy = 0;

      if (dist > 0.35) {
        const moveAng = Math.atan2(dy, dx);
        let diff = wrapAngle(moveAng - m.angle);

        // Break exact 180 deg reversal symmetry consistently per mouse so it curves cleanly
        if (Math.abs(diff) > 2.65) {
          diff = m.turnSign * Math.abs(diff);
        }

        const arriveSpeed = Math.min(maxSpeed, dist * 3.8);

        if (faceBlend > 0.55) {
          // Already settled in formation slot (e.g. Baladi ring): glide smoothly along target
          // while softly keeping face oriented to formation angle
          desiredVx = (dx / dist) * arriveSpeed;
          desiredVy = (dy / dist) * arriveSpeed;
          m.angle = wrapAngle(m.angle + wrapAngle(faceAngle - m.angle) * angBlend);
        } else {
          // Travelling or curving through a reversal: rotate smoothly and drive mostly along nose!
          m.angle = wrapAngle(m.angle + diff * angBlend);
          if (faceBlend > 0.01) {
            m.angle = wrapAngle(m.angle + wrapAngle(faceAngle - m.angle) * angBlend * faceBlend);
          }

          // Slow smoothly into tight turns (>90 deg) and accelerate flexibly out of the curve
          const absDiff = Math.abs(diff);
          const turnEase = 0.32 + 0.68 * Math.max(0, Math.cos(absDiff * 0.5));
          const sp = arriveSpeed * turnEase;

          // Blend nose-forward arc (gives supple curved U-turns!) with direct pull (prevents orbiting)
          const arcWeight = dist > 8 ? 0.72 : 0.25;
          const dirWeight = 1 - arcWeight;
          desiredVx = (Math.cos(m.angle) * arcWeight + (dx / dist) * dirWeight) * sp;
          desiredVy = (Math.sin(m.angle) * arcWeight + (dy / dist) * dirWeight) * sp;
        }
      } else if (useFaceAngle) {
        m.angle = wrapAngle(m.angle + wrapAngle(faceAngle - m.angle) * angBlend);
      }

      m.vx += (desiredVx - m.vx) * velBlend;
      m.vy += (desiredVy - m.vy) * velBlend;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      const curSpeed = Math.hypot(m.vx, m.vy);
      if (curSpeed > 2.5) {
        m.tailPhase += dt * (5.5 + curSpeed * 0.14);
      }
      return dist <= 5.5;
    }

    function getCarrierGrip(slot) {
      // Top & bottom grip positions along the DJ rig as the 2 mice haul it!
      const gy = slot === 0 ? (djRig.y - 22) : (djRig.y + 20);
      const gx = Math.max(8, djRig.x + (djRig.state === 'pulling-in' ? 15 : -15));
      return { x: gx, y: gy };
    }

    function updateDjRigAndCrew(dt, dancing) {
      const a = scene.anchors;
      const c0 = mice[8];
      const c1 = mice[9];
      const djMouse = mice[7];
      const turnEase = 1 - Math.exp(-7.5 * dt);

      if (dancing) {
        if (djRig.state === 'hidden-left' || djRig.state === 'returning-fetch' || djRig.state === 'returning') {
          djRig.state = 'fetching';
          djRig.y = a.djStage.y;
          // Wake carrier mice & DJ mouse immediately from burrows!
          for (const helper of [c0, c1, djMouse]) {
            if (helper && helper.hidden) {
              const hl = a.holes[helper.holeIdx % a.holes.length];
              helper.hidden = false;
              helper.x = hl.exitX;
              helper.y = hl.exitY;
              helper.vx = 0;
              helper.vy = 0;
              helper.angle = Math.atan2(a.djStage.y - hl.exitY, Math.max(12, djRig.x + 18) - hl.exitX);
              scene.spawnDust(hl.exitX, hl.exitY, '#e8d4a8');
            }
          }
        }
      } else {
        if (djRig.state === 'active' || djRig.state === 'pulling-in' || djRig.state === 'fetching') {
          if (djRig.x <= a.djHidden.x + 2) {
            djRig.state = 'hidden-left';
            djRig.x = a.djHidden.x;
            djRig.vx = 0;
          } else {
            djRig.state = 'returning-fetch';
          }
        }
      }

      if (djRig.state === 'fetching') {
        // 2 carrier mice curve smoothly to the left edge to grab the hidden DJ Wall & Speaker!
        const targetX = Math.max(12, djRig.x + 18);
        const r0 = c0 ? steerMouse(c0, targetX, djRig.y - 20, 48, dt, 0, true, 8.0, 9.0) : true;
        const r1 = c1 ? steerMouse(c1, targetX, djRig.y + 20, 48, dt, 0, true, 8.0, 9.0) : true;
        if (djMouse) {
          djMouse.renderWiggle = 0;
          steerMouse(djMouse, Math.max(14, djRig.x - 16), djRig.y + 8, 44, dt, 0, true, 7.5, 8.5);
        }
        if (c0) c0.renderWiggle = 0;
        if (c1) c1.renderWiggle = 0;
        if (r0 && r1) {
          djRig.state = 'pulling-in';
        }
      } else if (djRig.state === 'pulling-in') {
        // 2 carrier mice pull the big DJ Wall & Speaker smoothly from left edge to Persian rug!
        const distLeft = a.djStage.x - djRig.x;
        const targetVx = Math.min(36, Math.max(10, distLeft * 2.4));
        djRig.vx += (targetVx - djRig.vx) * (1 - Math.exp(-6.5 * dt));
        djRig.x = Math.min(a.djStage.x, djRig.x + djRig.vx * dt);
        djRig.y = a.djStage.y;
        const g0 = getCarrierGrip(0);
        const g1 = getCarrierGrip(1);
        const gripBlend = 1 - Math.exp(-12 * dt);
        if (c0) {
          c0.x += (g0.x - c0.x) * gripBlend;
          c0.y += (g0.y - c0.y) * gripBlend;
          c0.vx = djRig.vx;
          c0.vy = 0;
          c0.angle = lerpAngle(c0.angle, 0, turnEase);
          c0.renderWiggle = Math.sin(simTime * 10) * 0.08;
          c0.tailPhase += dt * 10;
        }
        if (c1) {
          c1.x += (g1.x - c1.x) * gripBlend;
          c1.y += (g1.y - c1.y) * gripBlend;
          c1.vx = djRig.vx;
          c1.vy = 0;
          c1.angle = lerpAngle(c1.angle, 0, turnEase);
          c1.renderWiggle = Math.sin(simTime * 10 + 1.5) * 0.08;
          c1.tailPhase += dt * 10;
        }
        if (djMouse) {
          djMouse.renderWiggle = 0;
          steerMouse(djMouse, Math.max(12, djRig.x - 18), djRig.y + 10, 44, dt, 0, true, 7.5, 8.5);
        }
        if (Math.random() < dt * 6) {
          scene.spawnDust(Math.max(4, djRig.x - 6), djRig.y + (Math.random() - 0.5) * 40, '#e8d4a8');
        }
        if (djRig.x >= a.djStage.x - 0.5) {
          djRig.x = a.djStage.x;
          djRig.vx = 0;
          djRig.state = 'active';
          scene.spawnDiscoRing(a.rug.cx + 12, a.rug.cy);
        }
      } else if (djRig.state === 'active') {
        // DJ Mouse stands right behind the glowing dual vinyl turntables spinning records!
        if (djMouse) {
          const arrived = steerMouse(djMouse, djRig.x - 18, djRig.y + 10, 46, dt, 0, true, 8.0, 9.0);
          if (arrived) {
            djMouse.angle = lerpAngle(djMouse.angle, 0, turnEase);
            djMouse.renderWiggle = Math.sin(danceTime * 7.5) * 0.20;
            djMouse.tailPhase += dt * (9 + beatPulse * 8);
          } else {
            djMouse.renderWiggle = 0;
          }
        }
      } else if (djRig.state === 'returning-fetch') {
        // Music stopped! 2 carrier mice walk back smoothly to grab the DJ rig & return it left!
        const r0 = c0 ? steerMouse(c0, djRig.x + 14, djRig.y - 20, 44, dt, Math.PI, true, 7.5, 8.5) : true;
        const r1 = c1 ? steerMouse(c1, djRig.x + 14, djRig.y + 20, 44, dt, Math.PI, true, 7.5, 8.5) : true;
        if (c0) c0.renderWiggle = 0;
        if (c1) c1.renderWiggle = 0;
        if (r0 && r1) {
          djRig.state = 'returning';
        }
      } else if (djRig.state === 'returning') {
        // 2 carrier mice smoothly push/pull the DJ Wall & Speaker back off-screen to the left!
        const distBack = djRig.x - a.djHidden.x;
        const targetVx = -Math.min(36, Math.max(10, distBack * 2.4));
        djRig.vx += (targetVx - djRig.vx) * (1 - Math.exp(-6.5 * dt));
        djRig.x = Math.max(a.djHidden.x, djRig.x + djRig.vx * dt);
        const gripBlend = 1 - Math.exp(-12 * dt);
        const cxGrip = Math.max(10, djRig.x + 14);
        if (c0) {
          c0.x += (cxGrip - c0.x) * gripBlend;
          c0.y += ((djRig.y - 20) - c0.y) * gripBlend;
          c0.vx = djRig.vx;
          c0.vy = 0;
          c0.angle = lerpAngle(c0.angle, Math.PI, turnEase);
          c0.renderWiggle = Math.sin(simTime * 10) * 0.08;
          c0.tailPhase += dt * 10;
        }
        if (c1) {
          c1.x += (cxGrip - c1.x) * gripBlend;
          c1.y += ((djRig.y + 20) - c1.y) * gripBlend;
          c1.vx = djRig.vx;
          c1.vy = 0;
          c1.angle = lerpAngle(c1.angle, Math.PI, turnEase);
          c1.renderWiggle = Math.sin(simTime * 10 + 1.5) * 0.08;
          c1.tailPhase += dt * 10;
        }
        if (djRig.x <= a.djHidden.x + 0.5) {
          djRig.x = a.djHidden.x;
          djRig.vx = 0;
          djRig.state = 'hidden-left';
        }
      }
    }

    function isCarrierBusy(m) {
      if (m.carrierSlot < 0) return false;
      return (
        djRig.state === 'fetching' ||
        djRig.state === 'pulling-in' ||
        djRig.state === 'returning-fetch' ||
        djRig.state === 'returning'
      );
    }

    function computeMouseDanceTarget(m, idx, total, move, t, pulse, out) {
      const rug = scene.anchors.rug;
      // Shift dance floor center slightly right (+12px) so DJ Wall + Speaker fit cleanly on left edge!
      const cx = rug.cx + 12;
      const cy = rug.cy;
      out.useAngle = false;

      if (move === 'Baladi') {
        if (m.isBaladiStar) {
          out.x = cx;
          out.y = cy;
          out.angle = Math.PI * 0.5;
          out.useAngle = true;
          return;
        }
        // Gather all dancers (excluding Baladi star & DJ Mouse at the turntables) in a circle around the star!
        let ringIdx = 0;
        let ringCount = 0;
        for (let i = 0; i < mice.length; i++) {
          if (mice[i].isBaladiStar || mice[i].job === 'dj') continue;
          if (i === idx) ringIdx = ringCount;
          ringCount++;
        }
        const ang = (ringIdx / Math.max(1, ringCount)) * Math.PI * 2 + t * 0.42;
        const rx = rug.w * 0.31 + pulse * 3;
        const ry = rug.h * 0.34 + pulse * 2.5;
        out.x = cx + Math.cos(ang) * rx;
        out.y = cy + Math.sin(ang) * ry;
        out.angle = ang + Math.PI;
        out.useAngle = true;
        return;
      }

      const frac = idx / Math.max(1, total);
      switch (move) {
        case 'Ring': {
          const ang = frac * Math.PI * 2 + t * 0.62;
          out.x = cx + Math.cos(ang) * (rug.w * 0.34 + pulse * 3.5);
          out.y = cy + Math.sin(ang) * (rug.h * 0.36 + pulse * 2.5);
          out.angle = ang + Math.PI * 0.5;
          out.useAngle = true;
          break;
        }
        case 'Wave': {
          // Gentle horizontal ribbon sway at wave crests so mice curve gracefully instead of snapping 180 deg!
          const span = rug.w * 0.88;
          const phase = t * 3.2 - idx * 0.65;
          out.x = cx - span * 0.5 + (total > 1 ? (idx / (total - 1)) * span : 0) + Math.cos(phase) * 7.5;
          out.y = cy + Math.sin(phase) * (rug.h * 0.32 + pulse * 4);
          break;
        }
        case 'Conga': {
          const lt = t * 1.0 - idx * 0.32;
          out.x = cx + Math.sin(lt * 0.9) * rug.w * 0.40;
          out.y = cy + Math.sin(lt * 1.8) * rug.h * 0.38;
          break;
        }
        case 'Starburst': {
          // Curved flower-petal swoop in and out rather than sharp straight radial reversals
          const swirl = Math.sin(t * 2.2 + idx * 0.5) * 0.32;
          const ang = frac * Math.PI * 2 + t * 0.42 + swirl;
          const rad = 0.16 + pulse * 0.24;
          out.x = cx + Math.cos(ang) * rug.w * rad;
          out.y = cy + Math.sin(ang) * rug.h * rad;
          break;
        }
        case 'Scatter':
        default: {
          // Smooth continuous orbital swoop in and out (zero discontinuous angle teleports!)
          const ang = frac * Math.PI * 2 + t * 0.55 + Math.sin(t * 1.8 + idx * 0.4) * 0.42;
          const rMult = 0.39 - pulse * 0.21;
          out.x = cx + Math.cos(ang) * rug.w * rMult;
          out.y = cy + Math.sin(ang) * rug.h * rMult;
          break;
        }
      }
    }

    function updateCalmMouse(m, dt, cursor) {
      const a = scene.anchors;

      if ((m.job === 'burrow' || m.job === 'dj') && m.hidden) {
        const hl = a.holes[m.holeIdx % a.holes.length];
        m.x = hl.x;
        m.y = hl.y;
        m.vx = 0;
        m.vy = 0;
        m.renderWiggle = 0;
        holeOccupied[m.holeIdx % 4] = true;
        return;
      }

      // Fast cursor scatter
      if (cursor && cursor.speed > 58) {
        const cdx = m.x - cursor.x;
        const cdy = m.y - cursor.y;
        const cDist = Math.hypot(cdx, cdy);
        if (cDist < 48) {
          m.scareTimer = 1.0;
          const fleeAng = Math.atan2(cdy, cdx);
          m.angle = lerpAngle(m.angle, fleeAng, 0.55);
          scene.spawnDust(m.x, m.y, '#e8d4a8');
        }
      }

      if (m.scareTimer > 0) {
        m.scareTimer -= dt;
        m.renderWiggle = 0;
        const sp = m.speed * 1.8;
        m.vx = Math.cos(m.angle) * sp;
        m.vy = Math.sin(m.angle) * sp;
        m.x = Math.max(12, Math.min(W - 12, m.x + m.vx * dt));
        m.y = Math.max(a.wallH + 6, Math.min(H - 12, m.y + m.vy * dt));
        m.tailPhase += dt * 11;
        return;
      }

      // Cheese crumbs attraction
      const crumbs = scene.crumbs;
      let bestCrumb = null;
      let bestDistSq = 88 * 88;
      if (m.job !== 'burrow' && m.job !== 'dj') {
        for (let i = 0; i < crumbs.length; i++) {
          const cr = crumbs[i];
          if (!cr.active) continue;
          const dx = cr.x - m.x;
          const dy = cr.y - m.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestCrumb = cr;
          }
        }
      }

      if (bestCrumb) {
        m.renderWiggle = 0;
        const arrived = steerMouse(m, bestCrumb.x, bestCrumb.y, m.speed * 1.35, dt, 0, false, 8.0, 9.0);
        if (arrived || Math.hypot(bestCrumb.x - m.x, bestCrumb.y - m.y) < 7) {
          bestCrumb.active = false;
          scene.spawnDust(bestCrumb.x, bestCrumb.y, '#ffe052');
        }
        return;
      }

      // Household chore state timers
      if (m.job === 'fridge') {
        m.fridgeTimer -= dt;
        if (m.fridgeTimer <= 0) {
          if (m.fridgePhase === 'steal') {
            m.fridgePhase = 'munch';
            m.role = 'cheese';
            m.fridgeTimer = 3.6 + Math.random() * 1.8;
          } else {
            m.fridgePhase = 'steal';
            m.role = 'normal';
            m.fridgeTimer = 3.2 + Math.random() * 1.6;
          }
        }
      } else if (m.job === 'roam') {
        m.roamTimer -= dt;
        if (m.roamTimer <= 0) {
          m.roamTimer = 3.0 + Math.random() * 3.5;
          m.roamX = a.rug.cx + (Math.random() - 0.5) * (a.rug.w * 1.15);
          m.roamY = a.rug.cy + (Math.random() - 0.5) * (a.rug.h * 0.85);
        }
      }

      const target = getJobAnchor(m);
      const dx = target.x - m.x;
      const dy = target.y - m.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 3.5) {
        m.renderWiggle = 0;
        const sp = m.speed * (m.job === 'burrow' || m.job === 'dj' ? 1.25 : 1.0);
        steerMouse(m, target.x, target.y, sp, dt, target.angle, m.job !== 'roam', 6.5, 7.5);
      } else {
        const settle = 1 - Math.exp(-10 * dt);
        m.x += (target.x - m.x) * settle;
        m.y += (target.y - m.y) * settle;
        m.vx *= Math.max(0, 1 - 10 * dt);
        m.vy *= Math.max(0, 1 - 10 * dt);
        if (m.job === 'burrow' || m.job === 'dj') {
          m.x = target.x;
          m.y = target.y;
          m.vx = 0;
          m.vy = 0;
          m.renderWiggle = 0;
          m.hidden = true;
          holeOccupied[m.holeIdx % 4] = true;
          return;
        }
        m.angle = lerpAngle(m.angle, target.angle, 1 - Math.exp(-8 * dt));

        if (m.job === 'chef') {
          m.role = 'chef';
          m.renderWiggle = Math.sin(simTime * 7.0) * 0.18;
          m.tailPhase += dt * 5;
        } else if (m.job === 'fridge') {
          m.role = (m.fridgePhase === 'steal' && m.fridgeTimer > 1.8) ? 'normal' : 'cheese';
          m.renderWiggle = Math.sin(simTime * 5.8) * 0.14;
          m.tailPhase += dt * 6;
        } else if (m.job === 'remote') {
          m.role = 'remote';
          m.renderWiggle = 0;
          m.remoteTimer -= dt;
          if (m.remoteTimer <= 0) {
            m.remoteTimer = 2.4 + Math.random() * 2.5;
            scene.setState({ zapTv: true });
          }
          m.tailPhase += dt * 4;
        } else if (m.job === 'chew-sofa' || m.job === 'chew-chair' || m.job === 'chew-curtain') {
          m.role = 'chew';
          m.renderWiggle = Math.sin(simTime * 13 + m.id) * 0.15;
          m.tailPhase += dt * 9;
          m.chewTimer -= dt;
          if (m.chewTimer <= 0) {
            m.chewTimer = 0.55 + Math.random() * 0.45;
            const col = m.job === 'chew-curtain' ? '#e85a66' : '#f4d48c';
            scene.spawnDust(m.x + Math.cos(target.angle) * 7, m.y + Math.sin(target.angle) * 7, col);
          }
        } else {
          m.renderWiggle = 0;
          m.tailPhase += dt * 3;
        }
      }
    }

    function step(dt, musicFrame, cursor) {
      simTime += dt;
      const dancing = !!(musicFrame && musicFrame.active);
      const a = scene.anchors;

      if (dancing && !wasDancing) {
        if (!forcedMove) {
          moveIdx = 0;
          currentMove = 'Baladi';
        }
        beatsInMove = 0;
        for (let i = 0; i < mice.length; i++) {
          const m = mice[i];
          if (m.hidden) {
            const hl = a.holes[m.holeIdx % a.holes.length];
            m.hidden = false;
            m.x = hl.exitX;
            m.y = hl.exitY;
            m.vx = 0;
            m.vy = 0;
            m.angle = Math.atan2(a.rug.cy - hl.exitY, a.rug.cx - hl.exitX);
            scene.spawnDust(hl.exitX, hl.exitY, '#e8d4a8');
          }
        }
      }
      wasDancing = dancing;

      if (dancing) {
        danceTime += dt;
        baladiPhase = (baladiPhase + dt * 1.4) % 1;

        if (musicFrame.beat) {
          beatPulse = 1.0;
          beatsInMove++;
          if (beatsInMove >= 16 && !forcedMove) {
            beatsInMove = 0;
            moveIdx = (moveIdx + 1) % MOUSE_MOVES.length;
            currentMove = MOUSE_MOVES[moveIdx];
          }
        }
        if (musicFrame.bassHit) {
          scene.spawnDiscoRing(a.rug.cx + 12, a.rug.cy);
        }
      }
      beatPulse = Math.max(0, beatPulse - dt * 3.8);
      smoothPulse += (beatPulse - smoothPulse) * (1 - Math.exp(-8.5 * dt));

      // Update DJ Wall + Speaker haul-in / active / return-to-left state machine!
      updateDjRigAndCrew(dt, dancing);

      holeOccupied[0] = false;
      holeOccupied[1] = false;
      holeOccupied[2] = false;
      holeOccupied[3] = false;

      let chefAtStove = false;
      let anyMouseNearFridge = false;
      let anyMovingFast = false;

      for (let i = 0; i < mice.length; i++) {
        const m = mice[i];

        // Skip mice currently hauling the DJ rig or operating the DJ decks
        if (isCarrierBusy(m)) continue;
        if (m.job === 'dj' && dancing) continue;

        if (dancing) {
          if (m.role === 'chew') m.role = 'normal';

          computeMouseDanceTarget(m, i, mice.length, currentMove, danceTime, smoothPulse, danceTarget);
          const maxSp = 54 + smoothPulse * 10;
          steerMouse(m, danceTarget.x, danceTarget.y, maxSp, dt, danceTarget.angle, danceTarget.useAngle, 6.2, 8.2);

          // Pure visual dance sway — never mutates physics m.angle so turns & reversals stay silky!
          if (!m.isBaladiStar || currentMove !== 'Baladi') {
            m.renderWiggle = Math.sin(danceTime * 7.5 + i * 1.1) * 0.11;
          } else {
            m.renderWiggle = 0;
          }
          m.tailPhase += dt * (4.0 + smoothPulse * 5.0);
        } else {
          updateCalmMouse(m, dt, cursor);
        }

        if (!m.hidden) {
          if (Math.hypot(m.vx, m.vy) > 6) {
            anyMovingFast = true;
          }
          if (m.job === 'chef' && !dancing && Math.hypot(m.x - a.stove.standX, m.y - a.stove.standY) < 16) {
            chefAtStove = true;
          }
          if (Math.hypot(m.x - a.fridge.grabX, m.y - a.fridge.grabY) < 36) {
            anyMouseNearFridge = true;
          }
        }
      }

      scene.setState({
        isCooking: chefAtStove,
        fridgeOpen: anyMouseNearFridge,
        discoActive: dancing && (djRig.state === 'active' || djRig.state === 'pulling-in'),
        holeOccupied
      });
      scene.update(dt);

      return dancing || djRig.state !== 'hidden-left' || anyMovingFast;
    }

    function drawMiceLayer(ctx, dancing) {
      let starToDrawLast = null;
      const rug = scene.anchors.rug;
      const cx = rug.cx + 12;
      const cy = rug.cy;

      for (let i = 0; i < mice.length; i++) {
        const m = mice[i];
        if (m.hidden) continue;

        if (dancing && currentMove === 'Baladi' && m.isBaladiStar) {
          if (Math.hypot(m.x - cx, m.y - cy) < 22) {
            starToDrawLast = m;
            continue;
          }
        }

        const tailBit = Math.sin(m.tailPhase) > 0 ? 1 : 0;
        const drawAngle = m.angle + (m.renderWiggle || 0);
        Renderer.drawMouse(ctx, m.x, m.y, m.size, drawAngle, m.palette, m.role, tailBit);
      }

      // Upright Baladi Star Mouse — MATCHED SIZE (constant crisp size 13 + smooth vertical beat bounce!)
      if (starToDrawLast) {
        Renderer.drawBaladiMouse(
          ctx,
          starToDrawLast.x,
          starToDrawLast.y - smoothPulse * 1.6,
          13,
          baladiPhase,
          starToDrawLast.palette
        );
      }
    }

    function render(ctx, dancing) {
      const isDisco = scene.getTheme() === 'disco';
      const djLit = dancing && djRig.state === 'active';

      scene.drawBackground(ctx);

      if (isDisco) {
        if (!dancing) {
          // Calm Disco Mode: mice & smoke drawn under dark club shadow (TV/fridge/stove glow cleanly!)
          scene.drawDjRig(ctx, djRig.x, djRig.y, false, 0);
          drawMiceLayer(ctx, false);
          scene.drawOverlay(ctx);
          scene.drawDiscoDarkness(ctx);
        } else {
          // Active Disco Party: darken room first, then shine sweeping Disco Ball spotlights,
          // glowing DJ Wall + Dual-Cone Speaker, and illuminated Baladi dancers right on top!
          scene.drawDiscoDarkness(ctx);
          scene.drawDiscoLightsAndBall(ctx);
          scene.drawDjRig(ctx, djRig.x, djRig.y, djLit, beatPulse);
          drawMiceLayer(ctx, true);
          scene.drawOverlay(ctx);
        }
      } else {
        // Cozy Day House Mode
        scene.drawDjRig(ctx, djRig.x, djRig.y, djLit, beatPulse);
        drawMiceLayer(ctx, dancing);
        scene.drawOverlay(ctx);
      }
    }

    return {
      resize,
      setCount,
      setTheme,
      step,
      render,
      dropCheese: () => scene.dropCheeseCrumbs(10),
      forceMove: (mv) => {
        forcedMove = mv || null;
        if (mv) currentMove = mv;
      },
      get currentMove() { return currentMove; },
      get djState() { return djRig.state; },
      get fridgeOpen() { return scene.fridgeOpen; },
      get mouseCount() { return mice.length; }
    };
  }

  return {
    createMouseWorld
  };
})();
