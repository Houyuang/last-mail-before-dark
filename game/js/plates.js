// plates.js — the painted backdrop plates (GDD §5, §11): three parallax
// layers per zone (far 0.25x, mid 0.55x, near 0.85x), painted in code
// into offscreen canvases at load — zero external assets, deterministic
// (seeded per plate). Zones crossfade over 120 m either side of each
// boundary. Detail lives above the lane and below it; the flight lane
// itself stays low-contrast so hazards and pickups read first.
'use strict';
const Plates = (() => {
  const TILE = 2560;
  const FACTORS = [0.25, 0.55, 0.85];
  const plates = []; // plates[zone][layer] = canvas

  function mkCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function sil(ctx, color) { ctx.fillStyle = color; }

  // ---------- shared painters ----------
  function cloud(ctx, x, y, s, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (const [dx, dy, r] of [[0, 0, 34], [-30, 6, 24], [30, 5, 26], [-12, -12, 22], [16, -10, 20]]) {
      ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function windmill(ctx, x, base, s, body, blade) {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x - 9 * s, base); ctx.lineTo(x - 3 * s, base - 118 * s);
    ctx.lineTo(x + 3 * s, base - 118 * s); ctx.lineTo(x + 9 * s, base);
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.translate(x, base - 118 * s);
    ctx.strokeStyle = blade; ctx.lineWidth = 4 * s;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.5;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 44 * s, Math.sin(a) * 44 * s); ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, base - 118 * s, 6 * s, 0, Math.PI * 2);
    ctx.fillStyle = blade; ctx.fill();
  }
  function barn(ctx, x, base, s, wall, roof) {
    ctx.fillStyle = wall; ctx.fillRect(x, base - 62 * s, 104 * s, 62 * s);
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, base - 62 * s); ctx.lineTo(x + 52 * s, base - 96 * s); ctx.lineTo(x + 112 * s, base - 62 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,140,0.9)'; ctx.fillRect(x + 42 * s, base - 40 * s, 18 * s, 24 * s);
  }
  function litWindows(ctx, rng, x, y, w, h, n, color) {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      if (rng() < 0.35) continue;
      ctx.globalAlpha = 0.55 + rng() * 0.45;
      ctx.fillRect(x + rng() * (w - 6), y + rng() * (h - 8), 5, 7);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- per-zone painters: (ctx, rng, zone palette) ----------
  const PAINTERS = [
    // ===== Zone 1 — SUNFIELD RUN: late-afternoon gold =====
    [
      (c, r, z) => { // far: sky, sun, rolling hill band
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, z.skyTop); g.addColorStop(1, z.skyBot);
        c.fillStyle = g; c.fillRect(0, 0, TILE, H);
        const sg = c.createRadialGradient(1980, 300, 10, 1980, 300, 190);
        sg.addColorStop(0, 'rgba(255,244,200,0.95)'); sg.addColorStop(0.25, 'rgba(255,214,120,0.55)'); sg.addColorStop(1, 'rgba(255,214,120,0)');
        c.fillStyle = sg; c.fillRect(1790, 110, 380, 380);
        c.beginPath(); c.arc(1980, 300, 44, 0, Math.PI * 2); c.fillStyle = '#fff3c4'; c.fill();
        sil(c, z.far);
        c.beginPath(); c.moveTo(0, 560);
        for (let x = 0; x <= TILE; x += 160) c.lineTo(x, 560 - Math.sin(x * 0.004 + 1) * 46 - r() * 8);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        for (let i = 0; i < 7; i++) cloud(c, 140 + r() * 2300, 60 + r() * 130, 0.8 + r() * 0.9, '#fff1d6', 0.8);
      },
      (c, r, z) => { // mid: windmills, barns, haystacks on a field band
        sil(c, z.mid);
        c.beginPath(); c.moveTo(0, 618);
        for (let x = 0; x <= TILE; x += 200) c.lineTo(x, 618 - Math.sin(x * 0.003) * 22);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        windmill(c, 340, 622, 1.05, z.mid, '#e8d9b0');
        windmill(c, 1560, 630, 0.8, z.mid, '#e8d9b0');
        windmill(c, 2280, 618, 1.2, z.mid, '#e8d9b0');
        barn(c, 700, 636, 1, '#7a4a20', '#5d3416');
        barn(c, 1900, 642, 0.8, '#7a4a20', '#5d3416');
        c.fillStyle = '#a9853c';
        for (const hx of [1020, 1240, 2140]) { c.beginPath(); c.ellipse(hx, 640, 34, 20, 0, 0, Math.PI * 2); c.fill(); }
        // the river bend at ~700 m: a bright slash through the fields
        c.strokeStyle = 'rgba(150,205,235,0.75)'; c.lineWidth = 13;
        c.beginPath(); c.moveTo(880, 720); c.quadraticCurveTo(1010, 640, 940, 606); c.stroke();
      },
      (c, r, z) => { // near: furrowed fields, fence posts, foreground clouds
        sil(c, z.near);
        c.beginPath(); c.moveTo(0, 668);
        for (let x = 0; x <= TILE; x += 240) c.lineTo(x, 668 - Math.sin(x * 0.005 + 2) * 10);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const x = 60 + i * 215;
          c.beginPath(); c.moveTo(x, 672); c.lineTo(x - 60, 720); c.stroke();
          c.fillStyle = z.near; c.fillRect(x - 3, 640, 6, 34);
        }
        for (let i = 0; i < 4; i++) cloud(c, 240 + r() * 2100, 26 + r() * 40, 0.65 + r() * 0.5, '#ffe9c9', 0.55);
      },
    ],
    // ===== Zone 2 — BLUE HOUR CLIFFS: dusk violet over a teal sea =====
    [
      (c, r, z) => {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, z.skyTop); g.addColorStop(0.72, z.skyBot); g.addColorStop(1, '#274b5e');
        c.fillStyle = g; c.fillRect(0, 0, TILE, H);
        c.beginPath(); c.arc(420, 120, 30, 0, Math.PI * 2); c.fillStyle = 'rgba(240,238,255,0.9)'; c.fill();
        c.beginPath(); c.arc(408, 112, 26, 0, Math.PI * 2); c.fillStyle = z.skyTop; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
        for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.25 + r() * 0.5) + ')'; c.fillRect(r() * TILE, r() * 240, 2, 2); }
        sil(c, z.far); // distant headland
        c.beginPath(); c.moveTo(0, 600);
        for (let x = 0; x <= TILE; x += 220) c.lineTo(x, 600 - Math.sin(x * 0.0026 + 4) * 60);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        c.fillStyle = 'rgba(23,64,84,0.85)'; c.fillRect(0, 648, TILE, 72); // the sea
      },
      (c, r, z) => { // mid: sea stacks + cliff cottages with first lit windows
        for (const [sx, sw, sh] of [[300, 90, 210], [760, 60, 150], [1500, 110, 240], [2050, 70, 170], [2380, 54, 130]]) {
          sil(c, z.mid);
          c.beginPath();
          c.moveTo(sx - sw / 2, 690); c.lineTo(sx - sw * 0.28, 690 - sh);
          c.lineTo(sx + sw * 0.24, 690 - sh * 0.94); c.lineTo(sx + sw / 2, 690);
          c.closePath(); c.fill();
          c.strokeStyle = z.rim; c.globalAlpha = 0.5; c.lineWidth = 2;
          c.beginPath(); c.moveTo(sx - sw * 0.28, 690 - sh); c.lineTo(sx + sw * 0.24, 690 - sh * 0.94); c.stroke();
          c.globalAlpha = 1;
        }
        // headland with cottages, right of tile
        sil(c, z.mid);
        c.beginPath(); c.moveTo(1620, 720); c.lineTo(1760, 560); c.lineTo(2140, 540); c.lineTo(2300, 720); c.closePath(); c.fill();
        for (const [hx, hy, s] of [[1820, 566, 1], [1940, 556, 0.8], [2060, 552, 0.9]]) {
          c.fillStyle = '#1d2739'; c.fillRect(hx, hy, 54 * s, 36 * s);
          c.beginPath(); c.moveTo(hx - 4, hy); c.lineTo(hx + 27 * s, hy - 16 * s); c.lineTo(hx + 58 * s, hy); c.closePath(); c.fill();
          litWindows(c, r, hx + 6, hy + 8, 44 * s, 22 * s, 3, '#ffd98a');
        }
        c.strokeStyle = 'rgba(190,220,235,0.35)'; c.lineWidth = 2; // sea sparkle
        for (let i = 0; i < 22; i++) { const y = 656 + r() * 52; c.beginPath(); c.moveTo(r() * TILE, y); c.lineTo(r() * TILE + 26, y); c.stroke(); }
      },
      (c, r, z) => { // near: cliff edge + foam line
        sil(c, z.near);
        c.beginPath(); c.moveTo(0, 690);
        for (let x = 0; x <= TILE; x += 180) c.lineTo(x, 690 - Math.abs(Math.sin(x * 0.006)) * 16);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(230,242,248,0.5)'; c.lineWidth = 2.4;
        c.beginPath();
        for (let x = 0; x <= TILE; x += 180) { const y = 688 - Math.abs(Math.sin(x * 0.006)) * 16; x === 0 ? c.moveTo(x, y) : c.lineTo(x, y); }
        c.stroke();
        for (let i = 0; i < 5; i++) cloud(c, 200 + r() * 2200, 30 + r() * 46, 0.7 + r() * 0.5, '#57497a', 0.6);
      },
    ],
    // ===== Zone 3 — NEON RAIN HARBOUR: night, magenta & cyan =====
    [
      (c, r, z) => {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, z.skyTop); g.addColorStop(1, z.skyBot);
        c.fillStyle = g; c.fillRect(0, 0, TILE, H);
        for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.14 + r() * 0.4) + ')'; c.fillRect(r() * TILE, r() * 300, 2, 2); }
        const hg = c.createLinearGradient(0, 430, 0, 640); // city glow on the horizon
        hg.addColorStop(0, 'rgba(255,77,141,0)');
        hg.addColorStop(1, 'rgba(255,77,141,0.13)');
        c.fillStyle = hg; c.fillRect(0, 430, TILE, 210);
        sil(c, z.far);
        c.beginPath(); c.moveTo(0, 622);
        for (let x = 0; x <= TILE; x += 260) c.lineTo(x, 622 - (r() * 26));
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
      },
      (c, r, z) => { // mid: cranes, container stacks, a lit ferry, neon
        const crane = (x, s) => {
          c.strokeStyle = z.mid; c.lineWidth = 13 * s;
          c.beginPath(); c.moveTo(x, 660); c.lineTo(x, 300 * s + 130); c.stroke();
          c.lineWidth = 10 * s;
          c.beginPath(); c.moveTo(x - 30 * s, 300 * s + 130); c.lineTo(x + 300 * s, 268 * s + 130); c.stroke();
          c.strokeStyle = 'rgba(55,224,200,0.5)'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(x + 300 * s, 268 * s + 130); c.lineTo(x + 300 * s, 330 * s + 130); c.stroke();
        };
        sil(c, z.mid); c.fillRect(0, 640, TILE, 80);
        crane(420, 1); crane(1420, 0.85); crane(2180, 1.1);
        // container stacks
        const cols = ['#17384a', '#3d1f33', '#14424a', '#2c2c40'];
        for (const [sx, sy, sw] of [[120, 560, 210], [880, 584, 260], [1660, 552, 190], [2300, 590, 220]]) {
          for (let j = 0; j < 3; j++) {
            c.fillStyle = cols[(sx + j) % 4];
            c.fillRect(sx + (j % 2) * 8, sy - j * 26, sw, 24);
          }
        }
        // neon signs on warehouse faces
        for (const [sx, sy, col] of [[980, 470, '#ff4d8d'], [1760, 452, '#37e0c8'], [240, 486, '#37e0c8']]) {
          c.save();
          c.shadowColor = col; c.shadowBlur = 22;
          c.fillStyle = col; c.globalAlpha = 0.85;
          c.fillRect(sx, sy, 74, 15);
          c.restore();
        }
        // the lit ferry crossing (static per tile — it is always crossing)
        c.fillStyle = '#0d2436';
        c.beginPath(); c.moveTo(1120, 668); c.lineTo(1160, 640); c.lineTo(1330, 640); c.lineTo(1364, 668); c.closePath(); c.fill();
        c.fillRect(1196, 616, 130, 24);
        litWindows(c, r, 1168, 646, 190, 14, 9, '#ffd98a');
        litWindows(c, r, 1204, 620, 116, 14, 6, '#ffeec2');
        c.fillStyle = 'rgba(255,77,141,0.8)'; c.fillRect(1248, 600, 6, 16);
      },
      (c, r, z) => { // near: rooftops + wet street, neon reflections
        sil(c, z.near); c.fillRect(0, 676, TILE, 44);
        for (const [sx, sw, sh] of [[80, 150, 44], [560, 110, 64], [1180, 170, 50], [1830, 130, 70], [2290, 160, 46]]) {
          c.fillRect(sx, 676 - sh, sw, sh);
        }
        for (const [sx, col] of [[300, 'rgba(255,77,141,0.30)'], [1020, 'rgba(55,224,200,0.30)'], [1620, 'rgba(255,77,141,0.26)'], [2140, 'rgba(55,224,200,0.28)']]) {
          const g2 = c.createLinearGradient(0, 676, 0, 720);
          g2.addColorStop(0, col); g2.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g2; c.fillRect(sx, 676, 26, 44);
        }
        c.fillStyle = 'rgba(200,225,245,0.16)'; c.fillRect(0, 676, TILE, 3);
      },
    ],
    // ===== Zone 4 — STORMBREAK: charcoal, first pale band =====
    [
      (c, r, z) => {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, z.skyTop); g.addColorStop(0.78, '#2a3138'); g.addColorStop(1, z.skyBot);
        c.fillStyle = g; c.fillRect(0, 0, TILE, H);
        for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.1 + r() * 0.3) + ')'; c.fillRect(r() * TILE, r() * 200, 2, 2); }
        sil(c, z.far);
        c.beginPath(); c.moveTo(0, 612);
        for (let x = 0; x <= TILE; x += 200) c.lineTo(x, 612 - Math.sin(x * 0.003 + 1) * 38);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
      },
      (c, r, z) => { // mid: telegraph poles, sagging wires, broken drones
        sil(c, z.mid);
        c.beginPath(); c.moveTo(0, 640);
        for (let x = 0; x <= TILE; x += 240) c.lineTo(x, 640 - Math.sin(x * 0.004 + 3) * 18);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        const poles = [200, 760, 1320, 1880, 2400];
        c.strokeStyle = z.mid; c.lineWidth = 8;
        for (const px of poles) { c.beginPath(); c.moveTo(px, 648); c.lineTo(px, 430); c.stroke(); c.beginPath(); c.moveTo(px - 34, 448); c.lineTo(px + 34, 448); c.stroke(); }
        c.strokeStyle = 'rgba(10,12,16,0.8)'; c.lineWidth = 2.4;
        for (let i = 0; i < poles.length - 1; i++) {
          c.beginPath(); c.moveTo(poles[i] + 30, 448);
          c.quadraticCurveTo((poles[i] + poles[i + 1]) / 2, 512, poles[i + 1] - 30, 448); c.stroke();
        }
        // broken drones tangled in the wires
        for (const [dx, dy] of [[1030, 486], [2180, 478]]) {
          c.save(); c.translate(dx, dy); c.rotate(0.5);
          c.fillStyle = '#101319';
          c.fillRect(-16, -6, 32, 12);
          for (const [ax, ay] of [[-18, -10], [18, -10], [-18, 10], [18, 10]]) {
            c.beginPath(); c.ellipse(ax, ay, 9, 3.4, 0, 0, Math.PI * 2); c.fill();
          }
          c.restore();
          c.strokeStyle = 'rgba(10,12,16,0.7)'; c.lineWidth = 1.6;
          c.beginPath(); c.moveTo(dx, dy - 6); c.lineTo(dx - 24, 448 + 40); c.stroke();
        }
      },
      (c, r, z) => { // near: dark shore rocks + foam
        sil(c, z.near);
        c.beginPath(); c.moveTo(0, 684);
        for (let x = 0; x <= TILE; x += 150) c.lineTo(x, 684 - Math.abs(Math.sin(x * 0.008 + 1)) * 20);
        c.lineTo(TILE, H); c.lineTo(0, H); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(207,216,220,0.4)'; c.lineWidth = 2;
        c.beginPath();
        for (let x = 0; x <= TILE; x += 150) { const y = 682 - Math.abs(Math.sin(x * 0.008 + 1)) * 20; x === 0 ? c.moveTo(x, y) : c.lineTo(x, y); }
        c.stroke();
      },
    ],
  ];

  function paint() {
    for (let z = 0; z < 4; z++) {
      plates[z] = [];
      for (let l = 0; l < 3; l++) {
        const cv = mkCanvas(TILE, H);
        const c = cv.getContext('2d');
        const rng = mulberry32(7700 + z * 131 + l * 17);
        PAINTERS[z][l](c, rng, Zones.LIST[z]);
        plates[z][l] = cv;
      }
    }
  }
  paint();

  function drawTiles(ctx, cv, off) {
    ctx.drawImage(cv, off, 0);
    ctx.drawImage(cv, off + TILE, 0);
  }
  // Draw all layers for the zone at distM, crossfading into the next
  // zone across 120 m either side of the boundary (GDD §5).
  function draw(ctx, scroll, distM) {
    const za = Zones.zoneAt(distM);
    let zb = -1, fade = 0;
    if (za < 3) {
      const boundary = (za + 1) * ZONE_M;
      const d = distM - boundary; // -120..+120 inside the fade band
      if (d > -120) { zb = za + 1; fade = clamp((d + 120) / 240, 0, 1); }
    }
    for (let l = 0; l < 3; l++) {
      const off = -((scroll * FACTORS[l]) % TILE);
      drawTiles(ctx, plates[za][l], off);
      if (zb >= 0 && fade > 0) {
        ctx.save();
        ctx.globalAlpha = fade;
        drawTiles(ctx, plates[zb][l], off);
        ctx.restore();
      }
    }
  }

  // The destination. Dramatised horizon read (like the storm wall): it
  // swells from a silhouette 900 m out to full frame at the line. `lit`
  // ignites the beam; the menu uses it dead.
  function drawLighthouse(ctx, distM, lit, t) {
    const remaining = TOTAL_M - distM;
    if (remaining > 900) return;
    const p = 1 - Math.max(0, remaining) / 900;
    const s = 0.32 + p * 0.95;
    const x = W + 30 - p * (W * 0.46);
    const base = 678;
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);
    // tower: tapered, banded, on a rock
    ctx.fillStyle = '#12151c';
    ctx.beginPath(); ctx.ellipse(0, 6, 88, 16, 0, 0, Math.PI * 2); ctx.fill();
    const grd = ctx.createLinearGradient(-30, 0, 30, 0);
    grd.addColorStop(0, '#232833'); grd.addColorStop(0.55, '#313a48'); grd.addColorStop(1, '#171b23');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(-26, 0); ctx.lineTo(-15, -218); ctx.lineTo(15, -218); ctx.lineTo(26, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(207,216,220,0.20)';
    ctx.fillRect(-21, -168, 42, 20); ctx.fillRect(-18, -104, 36, 18);
    // gallery + lamp room
    ctx.fillStyle = '#0d0f14'; ctx.fillRect(-24, -238, 48, 20);
    ctx.fillStyle = lit ? '#ffe9a8' : '#39424e';
    ctx.fillRect(-13, -262, 26, 24);
    ctx.fillStyle = '#0d0f14';
    ctx.beginPath(); ctx.moveTo(-18, -262); ctx.lineTo(0, -282); ctx.lineTo(18, -262); ctx.closePath(); ctx.fill();
    if (lit) {
      const gg = ctx.createRadialGradient(0, -250, 2, 0, -250, 90);
      gg.addColorStop(0, 'rgba(255,233,168,0.85)'); gg.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = gg; ctx.fillRect(-90, -340, 180, 180);
    }
    ctx.restore();
    if (lit) { // the sweeping beam, drawn unscaled from the lamp
      const lampX = x, lampY = base - 250 * s;
      const ang = Math.sin(t * 0.55) * 0.85;
      ctx.save();
      ctx.translate(lampX, lampY);
      ctx.rotate(ang);
      const bg = ctx.createLinearGradient(0, 0, -760, 0);
      bg.addColorStop(0, 'rgba(255,240,190,0.34)');
      bg.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-760, -64); ctx.lineTo(-760, 64);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  return { draw, drawLighthouse, platesReady: () => true, FACTORS };
})();
