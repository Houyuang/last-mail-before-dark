// hazards.js — the course: a seeded pattern deck (GDD §7.2), the six
// shipped hazard behaviours under eleven skins (GDD §15), the three
// pickups, and the interaction pass (cracks, drag, gusts, near misses,
// clean gates) that main.js consumes each tick.
//
//   static solid   kite line / rock spire / lightning mast (skins)
//   moving crosser geese / diving gull / storm crow (skins)
//   soft drag band chimney smoke / rain curtain / hail band (skins)
//   gust column    vertical wind field, bends mote arcs
//   hanging hook   crane hook on a swaying cable
//   timed arc      lightning between mast tips: glow 0.6 s, live 0.5 s
'use strict';
const Hazards = (() => {
  const GATE_GAP = [null, null, [190, 230], [180, 210], [170, 200]]; // by zone (GDD §7.2)
  const PITCH = [45, 33, 26, 22];        // metres between patterns, by zone
  const ARC_PERIOD = 3.6, ARC_GLOW = 0.6, ARC_LIVE = 0.5;

  // ---------------- geometry helpers ----------------
  function boxDist(ex0, ey0, ex1, ey1, b) {
    const dx = Math.max(ex0 - (b.cx + b.hw), (b.cx - b.hw) - ex1);
    const dy = Math.max(ey0 - (b.cy + b.hh), (b.cy - b.hh) - ey1);
    if (dx <= 0 && dy <= 0) return 0;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  }
  function pointBoxDist(px, py, b) {
    const dx = Math.max((b.cx - b.hw) - px, px - (b.cx + b.hw), 0);
    const dy = Math.max((b.cy - b.hh) - py, py - (b.cy + b.hh), 0);
    return Math.hypot(dx, dy);
  }
  function pointSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const L2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / L2;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function segBoxDist(ax, ay, bx, by, b) {
    // 0 if either endpoint is inside; else the closest approach of the
    // segment to the box (endpoint-to-box and corner-to-segment checks).
    if (pointBoxDist(ax, ay, b) === 0 || pointBoxDist(bx, by, b) === 0) return 0;
    let d = Math.min(pointBoxDist(ax, ay, b), pointBoxDist(bx, by, b));
    const cs = [[b.cx - b.hw, b.cy - b.hh], [b.cx + b.hw, b.cy - b.hh],
                [b.cx - b.hw, b.cy + b.hh], [b.cx + b.hw, b.cy + b.hh]];
    for (const [cx, cy] of cs) d = Math.min(d, pointSegDist(cx, cy, ax, ay, bx, by));
    // segment may pass straight through the box without endpoints inside:
    // sample the midpoint band as a cheap catch-all
    for (const f of [0.25, 0.5, 0.75]) {
      d = Math.min(d, pointBoxDist(ax + (bx - ax) * f, ay + (by - ay) * f, b));
    }
    return d;
  }
  function circleBoxDist(cx, cy, r, b) { return Math.max(0, pointBoxDist(cx, cy, b) - r); }

  // ---------------- course generation ----------------
  function buildCourse(seed) {
    const rnd = mulberry32(seed || 20261128);
    const hazards = [], pickups = [];
    const H = (kind, x, extra) => { const e = Object.assign({ kind, x, hitDone: false, nmDone: false, phase: rnd() * 10 }, extra || {}); hazards.push(e); return e; };
    const moteArc = (x0, y0, x1, y1, n, bend) => {
      for (let i = 0; i < n; i++) {
        const f = n === 1 ? 0.5 : i / (n - 1);
        pickups.push({ kind: 'mote', x: lerp(x0, x1, f), y: lerp(y0, y1, f) + Math.sin(f * Math.PI) * (bend || 0), taken: false });
      }
    };
    const DECKS = [
      [['kite', 3], ['smoke', 3], ['geese', 2], ['bite', 2]],
      [['gate', 3], ['spire', 2], ['gull', 2], ['gust', 2], ['kite', 1], ['smoke', 1]],
      [['gate', 3], ['rain', 3], ['hook', 2], ['mast', 2], ['gust', 1], ['smoke', 1]],
      [['gate', 3], ['hail', 3], ['crow', 2], ['combo', 2], ['gust', 1], ['spire', 1]],
    ];
    function pickDeck(zone) {
      const deck = DECKS[zone];
      let total = 0; for (const [, w] of deck) total += w;
      let roll = rnd() * total;
      for (const [name, w] of deck) { roll -= w; if (roll <= 0) return name; }
      return deck[0][0];
    }

    const stampQuota = [1, 2, 2, 1];
    const stampsPlaced = [0, 0, 0, 0];
    let cursorM = 250, lastZone = 0, sinceBreather = 2, lastCanisterM = -999;

    while (cursorM < 4060) {
      const zone = Zones.zoneAt(cursorM);
      const x = cursorM * PX_PER_M;
      let type;
      if (zone !== lastZone || sinceBreather >= 3) type = 'breather';
      else type = pickDeck(zone);
      lastZone = zone;
      sinceBreather = type === 'breather' ? 0 : sinceBreather + 1;
      const laneC = 365;

      if (type === 'breather') {
        const y0 = 240 + rnd() * 220;
        moteArc(x, y0, x + 300, y0 + (rnd() * 120 - 60), 6, -26);
      } else if (type === 'gate') {
        const [g0, g1] = GATE_GAP[zone + 1] || GATE_GAP[2];
        const gapH = g0 + rnd() * (g1 - g0);
        const gapY = clamp(190 + rnd() * 350, LANE_TOP + gapH / 2 + 26, LANE_BOT - gapH / 2 - 26);
        const g = H('gate', x, { gapY, gapH, passed: false });
        moteArc(x - 110, gapY - 30, x + 130, gapY + 24, 5, 0);
        // a stamp skimming the top spire's lip, when the zone quota is open
        if (stampsPlaced[zone] < stampQuota[zone] && rnd() < 0.55) {
          pickups.push({ kind: 'stamp', x: x + 2, y: gapY - gapH / 2 + 20, taken: false });
          stampsPlaced[zone]++;
          g.hasStamp = true;
        }
      } else if (type === 'spire' || type === 'slalom') {
        const n = type === 'slalom' ? 3 : 1;
        let fromTop = rnd() < 0.5;
        for (let i = 0; i < n; i++) {
          const len = 170 + rnd() * 130;
          H('spire', x + i * 300, { fromTop, len });
          const safeY = fromTop ? 30 + len + 96 : 690 - len - 96;
          moteArc(x + i * 300 - 90, safeY + 26, x + i * 300 + 110, safeY - 20, 4, fromTop ? 12 : -12);
          fromTop = !fromTop;
        }
      } else if (type === 'kite') {
        const yTop = 118 + rnd() * 110;
        H('kite', x, { yTop });
        moteArc(x - 60, yTop - 52, x + 240, yTop - 30, 5, -14); // over the kite
      } else if (type === 'bite') {
        const y0 = 280 + rnd() * 160;
        moteArc(x, y0, x + 320, y0 + (rnd() * 80 - 40), 6, -18);
        H('kite', x + 130, { yTop: clamp(y0 - 120, 112, 300) });
      } else if (type === 'smoke') {
        H('soft', x, { sub: 'smoke', w: 78, y0: 462, y1: LANE_BOT });
        moteArc(x - 100, 428, x + 150, 408, 5, -12); // over the column
      } else if (type === 'rain' || type === 'hail') {
        const wBand = type === 'rain' ? 92 + rnd() * 48 : 160 + rnd() * 60;
        H('soft', x, { sub: type, w: wBand, y0: LANE_TOP, y1: LANE_BOT });
        const lineY = 280 + rnd() * 140;
        moteArc(x - 60, lineY, x + wBand + 60, lineY + (rnd() * 60 - 30), 5, 0); // the dash line
      } else if (type === 'geese') {
        const baseY = 190 + rnd() * 250;
        H('crosser', x + 500, { sub: 'geese', y: baseY, baseY });
        moteArc(x - 40, baseY > laneC ? baseY - 130 : baseY + 130, x + 320, baseY > laneC ? baseY - 110 : baseY + 110, 5, 0);
      } else if (type === 'gull') {
        H('crosser', x + 60, { sub: 'gull', y: 628, baseY: 628, state: 'perch', tState: 0, vy: 0 });
        moteArc(x - 80, 250, x + 260, 300, 5, -16); // the high line
      } else if (type === 'crow') {
        const fromTop = rnd() < 0.5;
        H('crosser', x + 420, { sub: 'crow', y: fromTop ? 120 : 610, baseY: fromTop ? 120 : 610, vy: fromTop ? 96 : -96 });
        moteArc(x - 40, laneC + (rnd() * 100 - 50), x + 300, laneC, 4, 0);
      } else if (type === 'combo') { // Zone 4: a gate, then a crow through its gap
        const [g0, g1] = GATE_GAP[4];
        const gapH = g0 + rnd() * (g1 - g0);
        const gapY = clamp(200 + rnd() * 330, LANE_TOP + gapH / 2 + 26, LANE_BOT - gapH / 2 - 26);
        H('gate', x, { gapY, gapH, passed: false });
        moteArc(x - 110, gapY - 26, x + 130, gapY + 20, 5, 0);
        H('crosser', x + 560, { sub: 'crow', y: gapY - 130, baseY: gapY - 130, vy: 60 });
      } else if (type === 'gust') {
        const up = rnd() < 0.5;
        const g = H('gust', x, { w: 120, dir: up ? 'up' : 'down' });
        const yIn = 300 + rnd() * 130;
        moteArc(x - 90, yIn, x + 210, yIn + (up ? -88 : 88), 5, up ? -20 : 20); // the arc bends with the wind
        if (stampsPlaced[zone] < stampQuota[zone] && rnd() < 0.6) {
          pickups.push({ kind: 'stamp', x: x + 60, y: 365, taken: false });
          stampsPlaced[zone]++;
          g.hasStamp = true;
        }
      } else if (type === 'hook') {
        const hookY = 182 + rnd() * 118;
        H('hook', x, { hookY });
        moteArc(x - 90, hookY + 92, x + 150, hookY + 76, 5, 10); // under the hook
      } else if (type === 'mast') {
        const topY = 398 + rnd() * 56;
        const pair = Math.floor(x);
        H('mast', x, { topY, pair });
        H('mast', x + 330, { topY: topY + (rnd() * 30 - 15), pair });
        moteArc(x - 80, topY - 74, x + 420, topY - 66, 6, -10); // over the tips
      }

      // Glow canister: ~1 per 180 m, off the mote line about half the time
      if (cursorM - lastCanisterM > 170 && rnd() < 0.9) {
        const offLine = rnd() < 0.5;
        pickups.push({ kind: 'canister', x: x + 190 + rnd() * 120, y: offLine ? 150 + rnd() * 120 : 300 + rnd() * 180, taken: false });
        lastCanisterM = cursorM;
      }
      cursorM += PITCH[zone] * (0.85 + rnd() * 0.3);
    }
    // Stamp top-up: the GDD promises exactly 6 per run — if the deck's
    // probabilistic placement left a zone short, hang the missing stamps
    // on that zone's existing gates (gap lip) or gust columns (centre).
    for (let z = 0; z < 4; z++) {
      const tryPlace = (e) => {
        if (stampsPlaced[z] >= stampQuota[z] || e.hasStamp) return;
        if (Zones.zoneAt(e.x / PX_PER_M) !== z) return;
        if (e.kind === 'gate') {
          pickups.push({ kind: 'stamp', x: e.x + 2, y: e.gapY - e.gapH / 2 + 20, taken: false });
        } else if (e.kind === 'gust') {
          pickups.push({ kind: 'stamp', x: e.x + 60, y: 365, taken: false });
        } else if (e.kind === 'soft' && e.sub === 'smoke') {
          pickups.push({ kind: 'stamp', x: e.x + 39, y: 545, taken: false }); // inside the column: dash-grab
        } else if (e.kind === 'kite') {
          pickups.push({ kind: 'stamp', x: e.x + 104, y: e.yTop - 18, taken: false }); // over the kite
        } else return;
        e.hasStamp = true; stampsPlaced[z]++;
      };
      for (const e of hazards) { if (e.kind === 'gate' || e.kind === 'gust') tryPlace(e); }
      for (const e of hazards) { if (e.kind === 'soft' || e.kind === 'kite') tryPlace(e); }
    }
    hazards.sort((a, b) => a.x - b.x);
    pickups.sort((a, b) => a.x - b.x);
    return { hazards, pickups };
  }

  // ---------------- per-frame hazard motion ----------------
  function update(course, dt, t, playerWorldX, playerY) {
    for (const e of course.hazards) {
      if (e.x < playerWorldX - 700 || e.x > playerWorldX + 2400) continue;
      if (e.kind === 'crosser') {
        if (e.sub === 'geese') {
          e.x -= 3 * PX_PER_M * dt;                    // 3 m/s toward the player
          e.y = e.baseY + Math.sin(t * 2.1 + e.phase) * 13;
        } else if (e.sub === 'crow') {
          e.x -= 5 * PX_PER_M * dt;                    // 5 m/s relative
          e.y += e.vy * dt;
        } else if (e.sub === 'gull') {
          if (e.state === 'perch' && e.x - playerWorldX < 420 && e.x > playerWorldX) {
            e.state = 'flare'; e.tState = 0.5;
          } else if (e.state === 'flare') {
            e.tState -= dt;
            if (e.tState <= 0) { e.state = 'dive'; e.diveY = playerY; }
          } else if (e.state === 'dive') {
            e.x -= (13.5 * PX_PER_M) * dt;             // dives past the plane's line
            e.y += clamp((e.diveY - e.y) * 2.4, -250, 250) * dt;
            if (e.x < playerWorldX - 260) e.state = 'gone';
          }
        }
      }
    }
  }

  // Arc state for a mast pair at course time t (shared phase per pair).
  function arcState(pair, t) {
    const ph = (t + (pair % 997) / 997 * ARC_PERIOD) % ARC_PERIOD;
    if (ph >= ARC_PERIOD - ARC_GLOW - ARC_LIVE && ph < ARC_PERIOD - ARC_LIVE) return 'glow';
    if (ph >= ARC_PERIOD - ARC_LIVE) return 'live';
    return 'idle';
  }

  // Distance from the player box to a solid hazard (0 = contact), and
  // the list of collision boxes for soft/gust fields. Returns null for
  // non-solid kinds.
  function solidDist(e, b, t) {
    switch (e.kind) {
      case 'gate': {
        const gt = e.gapY - e.gapH / 2, gb = e.gapY + e.gapH / 2;
        return Math.min(
          boxDist(e.x - 17, 30, e.x + 17, gt, b),
          boxDist(e.x - 17, gb, e.x + 17, 692, b));
      }
      case 'spire': {
        return e.fromTop
          ? boxDist(e.x - 18, 26, e.x + 18, 30 + e.len, b)
          : boxDist(e.x - 18, 690 - e.len, e.x + 18, 694, b);
      }
      case 'kite': {
        const ky = e.yTop + Math.sin(t * (Math.PI * 2 / 2.4) + e.phase) * 14;
        return segBoxDist(e.x + 104, ky + 12, e.x, 656, b);
      }
      case 'hook': {
        const sx = e.x + Math.sin(t * 0.9 + e.phase) * 10;
        return Math.min(
          segBoxDist(sx, 26, sx, e.hookY, b),
          boxDist(sx - 15, e.hookY - 2, sx + 15, e.hookY + 22, b));
      }
      case 'mast':
        return boxDist(e.x - 7, e.topY, e.x + 7, 692, b);
      case 'crosser': {
        if (e.sub === 'gull' && e.state === 'gone') return Infinity;
        if (e.sub === 'geese') {
          let d = Infinity;
          for (const [ox, oy] of [[0, 0], [-48, 17], [-48, -17]]) {
            d = Math.min(d, circleBoxDist(e.x + ox, e.y + oy, 15, b));
          }
          return d;
        }
        return circleBoxDist(e.x, e.y, e.sub === 'crow' ? 15 : 16, b);
      }
    }
    return null;
  }

  // The interaction pass. box: { cx, cy, hw, hh, dashing, invuln }.
  // Fires ev.crack / ev.pickup / ev.nearMiss / ev.cleanGate and returns
  // the field state at the plane: { inSoft, gustAy }.
  function interact(course, box, t, ev) {
    let inSoft = false, gustAy = 0;
    for (const e of course.hazards) {
      if (e.x + (e.w || 60) < box.cx - 340) continue;
      if (e.x > box.cx + 560) break;
      if (e.kind === 'gust') {
        if (box.cx + box.hw > e.x && box.cx - box.hw < e.x + e.w) {
          gustAy += e.dir === 'up' ? -240 : 240;
        }
        continue;
      }
      if (e.kind === 'soft') {
        if (!box.dashing &&
            box.cx + box.hw > e.x && box.cx - box.hw < e.x + e.w &&
            box.cy + box.hh > e.y0 && box.cy - box.hh < e.y1) inSoft = true;
        continue;
      }
      // gates: clean-pass detection as the plane's centre crosses
      if (e.kind === 'gate' && !e.passed && box.cx > e.x + 17) {
        e.passed = true;
        const gt = e.gapY - e.gapH / 2, gb = e.gapY + e.gapH / 2;
        if (!e.hitDone && box.cy > gt + 4 && box.cy < gb - 4) ev.cleanGate(e);
      }
      // the lightning arc between a mast pair is solid while live
      if (e.kind === 'mast') {
        const next = course.hazards.find((o) => o.kind === 'mast' && o.pair === e.pair && o.x > e.x);
        if (next && arcState(e.pair, t) === 'live') {
          const d = segBoxDist(e.x, e.topY, next.x, next.topY, box);
          if (d <= 0 && !box.invuln && !e.arcHit) { e.arcHit = true; ev.crack(e); }
          else if (d > 0 && d <= NearMiss.RANGE && !e.arcNm && !box.invuln) { e.arcNm = true; ev.nearMiss(e); }
        }
      }
      const d = solidDist(e, box, t);
      if (d === null) continue;
      if (d <= 0) {
        if (!box.invuln && !e.hitDone) { e.hitDone = true; ev.crack(e); }
      } else if (d <= NearMiss.RANGE && !e.nmDone && !box.invuln) {
        e.nmDone = true;
        ev.nearMiss(e);
      }
    }
    // pickups: motes & canisters get a 26 px magnet; stamps need a touch
    for (const p of course.pickups) {
      if (p.taken) continue;
      if (p.x < box.cx - 200) continue;
      if (p.x > box.cx + 200) break;
      const reach = p.kind === 'stamp' ? 8 : 32;
      if (Math.abs(p.x - box.cx) < box.hw + reach && Math.abs(p.y - box.cy) < box.hh + reach) {
        p.taken = true;
        ev.pickup(p);
      }
    }
    return { inSoft, gustAy };
  }

  // ---------------- drawing ----------------
  function drawBird(ctx, x, y, s, flap, color, angle) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle || 0); ctx.scale(s, s);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 6.4, 0, 0, Math.PI * 2); ctx.fill(); // body
    ctx.beginPath(); ctx.arc(13, -2.4, 4.6, 0, Math.PI * 2); ctx.fill();       // head
    ctx.beginPath(); // beak
    ctx.moveTo(17, -2.4); ctx.lineTo(23, -1.2); ctx.lineTo(17, 0); ctx.closePath();
    ctx.fillStyle = '#e8a33d'; ctx.fill();
    ctx.fillStyle = color;
    const w = Math.sin(flap) * 11; // wings
    ctx.beginPath();
    ctx.moveTo(-2, -2); ctx.lineTo(-10, -8 - w); ctx.lineTo(-16, -2 - w * 0.4); ctx.lineTo(-6, 1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); // tail fan
    ctx.moveTo(-13, 0); ctx.lineTo(-21, -3.4); ctx.lineTo(-21, 3.4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function spirePath(ctx, x, y0, y1, wHalf, seed, rim) {
    ctx.beginPath();
    ctx.moveTo(x - wHalf, y0);
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      ctx.lineTo(x - wHalf + (mhash(seed + i) - 0.5) * 7, y0 + (y1 - y0) * f);
    }
    for (let i = steps; i >= 0; i--) {
      const f = i / steps;
      ctx.lineTo(x + wHalf + (mhash(seed + i + 40) - 0.5) * 7, y0 + (y1 - y0) * f);
    }
    ctx.closePath();
  }
  function draw(ctx, course, scroll, t, zone) {
    const rim = Zones.LIST[zone].rim;
    for (const e of course.hazards) {
      const sx = e.x - scroll;
      if (sx < -420 || sx > W + 460) continue;
      if (e.kind === 'gate' || e.kind === 'spire') {
        const tops = e.kind === 'gate'
          ? [[30, e.gapY - e.gapH / 2], [e.gapY + e.gapH / 2, 692]]
          : e.fromTop ? [[26, 30 + e.len]] : [[690 - e.len, 694]];
        for (const [y0, y1] of tops) {
          spirePath(ctx, sx, y0, y1, 18, e.x * 0.01 + y0, rim);
          const grd = ctx.createLinearGradient(sx - 18, 0, sx + 18, 0);
          grd.addColorStop(0, MAT.rock.shade); grd.addColorStop(0.6, MAT.rock.base); grd.addColorStop(1, MAT.rock.light);
          ctx.fillStyle = grd; ctx.fill();
          ctx.strokeStyle = rim; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
          ctx.beginPath();
          if (y0 < 100) { ctx.moveTo(sx - 15, y1); ctx.lineTo(sx + 15, y1); }
          else { ctx.moveTo(sx - 15, y0); ctx.lineTo(sx + 15, y0); }
          ctx.stroke(); ctx.globalAlpha = 1;
        }
      } else if (e.kind === 'kite') {
        const ky = e.yTop + Math.sin(t * (Math.PI * 2 / 2.4) + e.phase) * 14;
        ctx.strokeStyle = 'rgba(20,16,12,0.75)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sx + 104, ky + 12); ctx.lineTo(sx, 656); ctx.stroke();
        ctx.fillStyle = '#2b2118'; ctx.fillRect(sx - 4, 640, 8, 20); // anchor post
        ctx.save(); // the kite itself: red diamond + tail
        ctx.translate(sx + 104, ky);
        ctx.rotate(Math.sin(t * 1.7 + e.phase) * 0.16);
        ctx.fillStyle = MAT.kiteRed.base;
        ctx.beginPath();
        ctx.moveTo(0, -16); ctx.lineTo(12, 0); ctx.lineTo(0, 17); ctx.lineTo(-12, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = MAT.kiteRed.light; ctx.fillRect(-1.4, -16, 2.8, 33);
        ctx.strokeStyle = 'rgba(20,16,12,0.6)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 17);
        for (let i = 1; i <= 4; i++) ctx.lineTo(Math.sin(i * 1.9 + t * 3) * 5, 17 + i * 6);
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'soft') {
        if (e.sub === 'smoke') {
          ctx.fillStyle = MAT.ironDark.base; // the chimney
          ctx.fillRect(sx + 16, 606, 44, 40);
          ctx.fillStyle = MAT.ironDark.light; ctx.fillRect(sx + 12, 600, 52, 8);
          for (let i = 0; i < 6; i++) { // rising puffs, deterministic by time
            const f = ((t * 34 + i * 31 + e.phase * 20) % 190) / 190;
            ctx.globalAlpha = 0.34 * (1 - f * 0.6);
            ctx.fillStyle = '#b9bcc4';
            ctx.beginPath();
            ctx.ellipse(sx + 38 + f * 26 + Math.sin(t + i * 2) * 4, 600 - f * 150, 15 + f * 17, 12 + f * 13, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else {
          const hail = e.sub === 'hail';
          ctx.fillStyle = hail ? 'rgba(196,208,220,0.13)' : 'rgba(30,52,84,0.34)';
          ctx.fillRect(sx, e.y0, e.w, e.y1 - e.y0);
          ctx.strokeStyle = hail ? 'rgba(226,236,244,0.65)' : 'rgba(140,190,235,0.5)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          const n = hail ? 34 : 20;
          for (let i = 0; i < n; i++) {
            const seed = i * 13 + Math.floor(e.x);
            const px = sx + mhash(seed) * e.w;
            const py = e.y0 + ((mhash(seed + 1) * 700 + t * (hail ? 520 : 380)) % (e.y1 - e.y0));
            ctx.moveTo(px, py);
            ctx.lineTo(px - 3, py + (hail ? 7 : 15));
          }
          ctx.stroke();
        }
      } else if (e.kind === 'gust') {
        ctx.fillStyle = e.dir === 'up' ? 'rgba(160,225,255,0.07)' : 'rgba(255,190,120,0.07)';
        ctx.fillRect(sx, LANE_TOP, e.w, LANE_BOT - LANE_TOP);
        ctx.fillStyle = e.dir === 'up' ? 'rgba(190,235,255,0.75)' : 'rgba(255,205,150,0.75)';
        for (let i = 0; i < 12; i++) { // debris streaming in the gust's direction
          const seed = i * 7 + Math.floor(e.x);
          const span = LANE_BOT - LANE_TOP;
          let f = (mhash(seed) + t * 0.55) % 1;
          const py = e.dir === 'up' ? LANE_BOT - f * span : LANE_TOP + f * span;
          const px = sx + mhash(seed + 2) * e.w;
          ctx.save();
          ctx.translate(px, py); ctx.rotate(e.dir === 'up' ? -0.4 : 0.4);
          ctx.fillRect(-4, -1.6, 8, 3.2);
          ctx.restore();
        }
        txt(ctx, e.dir === 'up' ? '▲ GUST' : '▼ GUST', sx + e.w / 2, LANE_TOP + 22,
            'bold 13px ui-monospace, Menlo, monospace', 'rgba(255,255,255,0.75)', 'center');
      } else if (e.kind === 'hook') {
        const swayX = sx + Math.sin(t * 0.9 + e.phase) * 10;
        ctx.fillStyle = MAT.ironDark.base; // crane jib tip at the top edge
        ctx.fillRect(swayX - 70, 0, 190, 22);
        ctx.strokeStyle = 'rgba(16,18,24,0.9)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(swayX, 20); ctx.lineTo(swayX, e.hookY); ctx.stroke();
        ctx.fillStyle = MAT.ironDark.light;
        ctx.fillRect(swayX - 7, e.hookY - 4, 14, 10); // block
        ctx.strokeStyle = MAT.ironDark.base; ctx.lineWidth = 4.4; // the hook curve
        ctx.beginPath(); ctx.arc(swayX + 2, e.hookY + 12, 9, -0.4, Math.PI * 1.25); ctx.stroke();
      } else if (e.kind === 'mast') {
        ctx.fillStyle = MAT.ironDark.base;
        ctx.fillRect(sx - 7, e.topY, 14, 692 - e.topY);
        ctx.strokeStyle = MAT.ironDark.light; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx - 7, e.topY + 30); ctx.lineTo(sx + 7, e.topY + 62);
        ctx.moveTo(sx + 7, e.topY + 30); ctx.lineTo(sx - 7, e.topY + 62);
        ctx.stroke();
        const st = arcState(e.pair, t);
        ctx.beginPath(); ctx.arc(sx, e.topY - 4, 5.4, 0, Math.PI * 2);
        ctx.fillStyle = st === 'idle' ? '#3a4152' : '#ffb03a';
        ctx.fill();
        if (st !== 'idle') {
          const g = ctx.createRadialGradient(sx, e.topY - 4, 1, sx, e.topY - 4, 26);
          g.addColorStop(0, 'rgba(255,176,58,0.6)'); g.addColorStop(1, 'rgba(255,176,58,0)');
          ctx.fillStyle = g; ctx.fillRect(sx - 26, e.topY - 30, 52, 52);
        }
        // the arc itself, drawn once per pair (from the left mast)
        const next = course.hazards.find((o) => o.kind === 'mast' && o.pair === e.pair && o.x > e.x);
        if (next && st === 'live') {
          const nx = next.x - scroll;
          ctx.strokeStyle = 'rgba(190,220,255,0.95)'; ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(sx, e.topY - 4);
          const segs = 7, bucket = Math.floor(t * 12);
          for (let i = 1; i < segs; i++) {
            const f = i / segs;
            ctx.lineTo(lerp(sx, nx, f), lerp(e.topY - 4, next.topY - 4, f) + (mhash(bucket * 31 + i) - 0.5) * 26);
          }
          ctx.lineTo(nx, next.topY - 4);
          ctx.stroke();
        }
      } else if (e.kind === 'crosser') {
        const flap = t * 13 + e.phase * 4;
        if (e.sub === 'geese') {
          for (const [ox, oy] of [[0, 0], [-48, 17], [-48, -17]]) {
            drawBird(ctx, sx + ox, e.y + oy, 1.05, flap + ox, '#2c2f38', 0);
          }
        } else if (e.sub === 'gull') {
          if (e.state === 'perch' || e.state === 'flare') {
            ctx.fillStyle = MAT.rockSea.base; // its rock
            ctx.beginPath(); ctx.ellipse(sx, 652, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
            drawBird(ctx, sx, e.y, 1.0, e.state === 'flare' ? Math.PI / 2 : 0.4, '#3d434f', 0);
          } else if (e.state === 'dive') {
            drawBird(ctx, sx, e.y, 1.0, flap, '#3d434f', clamp((e.diveY - e.y) * 0.002, -0.3, 0.5));
          }
        } else if (e.sub === 'crow') {
          drawBird(ctx, sx, e.y, 1.1, flap, '#14161c', clamp(e.vy * 0.0016, -0.35, 0.35));
        }
      }
    }
    // pickups
    for (const p of course.pickups) {
      if (p.taken) continue;
      const sx = p.x - scroll;
      if (sx < -60 || sx > W + 60) continue;
      const bob = Math.sin(t * 2.6 + p.x * 0.05) * 3;
      if (p.kind === 'mote') {
        const pulse = 0.8 + Math.sin(t * 5 + p.x * 0.11) * 0.2;
        const g = ctx.createRadialGradient(sx, p.y + bob, 1, sx, p.y + bob, 15 * pulse);
        g.addColorStop(0, 'rgba(255,205,92,0.85)'); g.addColorStop(1, 'rgba(255,205,92,0)');
        ctx.fillStyle = g; ctx.fillRect(sx - 16, p.y + bob - 16, 32, 32);
        ctx.fillStyle = '#ffd94d';
        ctx.save();
        ctx.translate(sx, p.y + bob); ctx.rotate(t * 1.4 + p.x);
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          ctx.lineTo(Math.cos(a) * 7.4, Math.sin(a) * 7.4);
          const a2 = a + Math.PI / 4;
          ctx.lineTo(Math.cos(a2) * 2.8, Math.sin(a2) * 2.8);
        }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'canister') {
        ctx.save();
        ctx.translate(sx, p.y + bob);
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 20);
        g.addColorStop(0, 'rgba(55,224,200,0.4)'); g.addColorStop(1, 'rgba(55,224,200,0)');
        ctx.fillStyle = g; ctx.fillRect(-20, -20, 40, 40);
        Shade.rect3(ctx, -6, -11, 12, 22, MAT.brass);
        ctx.fillStyle = '#37e0c8'; ctx.fillRect(-4, -2, 8, 11);
        ctx.fillStyle = MAT.brass.light; ctx.fillRect(-3, -15, 6, 4);
        ctx.restore();
      } else if (p.kind === 'stamp') {
        ctx.save();
        ctx.translate(sx, p.y + bob);
        ctx.rotate(Math.sin(t * 1.8 + p.x * 0.03) * 0.14);
        ctx.fillStyle = '#f6ecd2';
        ctx.fillRect(-13, -9, 26, 18);
        ctx.strokeStyle = MAT.planeTail.base; ctx.lineWidth = 2;
        ctx.strokeRect(-13, -9, 26, 18);
        ctx.strokeStyle = 'rgba(90,70,40,0.6)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-13, -9); ctx.lineTo(0, 1); ctx.lineTo(13, -9); ctx.stroke();
        ctx.restore();
      }
    }
  }

  return { buildCourse, update, interact, draw, solidDist, GATE_GAP, PITCH };
})();
