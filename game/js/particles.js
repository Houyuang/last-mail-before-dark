// particles.js — pre-allocated particle pool driven by EMITTER CONFIGS
// (the turkey engine's data-driven approach): every effect is spawn shape,
// velocity ranges, gravity/drag, and colour/size/alpha over life.
//
//   spark:    mote collect bursts        puff:  smoke / cloud wisps
//   sparkle:  win-screen dawn glitter    chip:  debris from a crack
//   streak:   dash speed-lines           glow:  lantern halo motes
'use strict';
const Particles = (() => {
  const EMITTERS = {
    spark: {
      shape: 'circle', r: [255, 205, 92],
      vx: [-110, 110], vy: [-140, 60], grav: 200, drag: 0.94,
      life: [0.3, 0.6], size: [2, 4.6], sizeCurve: [1, 0.25], alphaCurve: [1, 0],
    },
    puff: {
      shape: 'circle', r: [168, 172, 184],
      vx: [-40, 30], vy: [-70, -18], grav: -46, drag: 0.97,
      life: [0.6, 1.2], size: [7, 15], sizeCurve: [0.7, 1.7], alphaCurve: [0.5, 0],
    },
    sparkle: {
      shape: 'circle', r: [255, 236, 170],
      vx: [-60, 60], vy: [-60, 130], grav: 60, drag: 0.985,
      life: [0.9, 1.9], size: [1.8, 3.6], sizeCurve: [1, 0.7], alphaCurve: [1, 0],
    },
    chip: {
      shape: 'rect', r: [120, 128, 150],
      vx: [-70, 140], vy: [-240, -60], grav: 640, drag: 0.99,
      life: [0.45, 0.8], size: [3, 7], vr: [-8, 8], sizeCurve: [1, 0.8], alphaCurve: [1, 0.3],
    },
    streak: {
      shape: 'line', r: [235, 244, 255],
      vx: [-950, -700], vy: [-14, 14], grav: 0, drag: 1.0,
      life: [0.16, 0.3], size: [26, 54], sizeCurve: [1, 0.6], alphaCurve: [0.75, 0],
    },
    glow: {
      shape: 'circle', r: [255, 176, 84],
      vx: [-26, 10], vy: [-34, 8], grav: -12, drag: 0.98,
      life: [0.5, 1.0], size: [2.4, 4.4], sizeCurve: [0.8, 1.3], alphaCurve: [0.8, 0],
    },
  };

  const MAX = 340;
  const pool = [];
  for (let i = 0; i < MAX; i++) {
    pool.push({ alive: false, cfg: null, x: 0, y: 0, vx: 0, vy: 0, life: 0, life0: 1,
                size: 3, rot: 0, vr: 0, r: 255, g: 255, b: 255 });
  }
  let cursor = 0;
  const rnd = (a, b) => a + Math.random() * (b - a); // cosmetic only — never gameplay

  function emit(kind, x, y, n, opts) {
    const cfg = EMITTERS[kind];
    if (!cfg) return;
    opts = opts || {};
    for (let k = 0; k < n; k++) {
      const p = pool[cursor]; cursor = (cursor + 1) % MAX;
      p.alive = true; p.cfg = cfg;
      p.x = x + (opts.spreadX ? rnd(-opts.spreadX, opts.spreadX) : 0);
      p.y = y + (opts.spreadY ? rnd(-opts.spreadY, opts.spreadY) : 0);
      p.vx = rnd(cfg.vx[0], cfg.vx[1]) + (opts.vx || 0);
      p.vy = rnd(cfg.vy[0], cfg.vy[1]) + (opts.vy || 0);
      p.life = p.life0 = rnd(cfg.life[0], cfg.life[1]);
      p.size = rnd(cfg.size[0], cfg.size[1]);
      p.rot = rnd(0, Math.PI * 2);
      p.vr = cfg.vr ? rnd(cfg.vr[0], cfg.vr[1]) : 0;
      const c = opts.rgb || cfg.r;
      p.r = c[0]; p.g = c[1]; p.b = c[2];
    }
  }

  function update(dt) {
    for (const p of pool) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy += p.cfg.grav * dt;
      const d = Math.pow(p.cfg.drag, dt * 60);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  function draw(ctx) {
    for (const p of pool) {
      if (!p.alive) continue;
      const f = p.life / p.life0;              // 1 -> 0 over life
      const cfg = p.cfg;
      const size = p.size * lerp(cfg.sizeCurve[1], cfg.sizeCurve[0], f);
      const alpha = lerp(cfg.alphaCurve[1], cfg.alphaCurve[0], f);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = 'rgb(' + p.r + ',' + p.g + ',' + p.b + ')';
      ctx.strokeStyle = ctx.fillStyle;
      if (cfg.shape === 'circle') {
        ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.fill();
      } else if (cfg.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-size / 2, -size / 2, size, size * 0.7);
        ctx.restore();
      } else if (cfg.shape === 'line') {
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + size, p.y + p.vy * 0.02); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function clear() { for (const p of pool) p.alive = false; }
  return { emit, update, draw, clear };
})();
