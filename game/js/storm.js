// storm.js — the antagonist (GDD §7.3): a living wall of weather behind
// the plane. Its GAP (metres between storm front and plane) is the run's
// second health bar: cracks and drag feed it, clean gates starve it, and
// three scripted surges try to close it by force. Rubber-banded within
// hard limits — it can never be fully outrun and never cheap-kills a
// clean run.
'use strict';
const Storm = (() => {
  const START_GAP = 140;
  const BASE_OFFSET = [-0.5, -0.2, 0.0, 0.2];  // storm speed vs cruise, by zone
  const SURGES = [1900, 3450, 3900];            // metres (GDD §7.3)
  const SURGE_WARN = 1.1, SURGE_TIME = 3.0, SURGE_CLOSE = 12; // m over the surge
  // The wall's screen position is a dramatised read of the gap (like the
  // turkey farmer's 330->76 px mapping): below 60 m the front pours into
  // the frame at 11 px per metre; above it, only the smudge shows.
  const WALL_PX_PER_M = 11;

  function create() {
    return {
      gapM: START_GAP,
      surgeIdx: 0,          // next surge to trigger
      surgePhase: 'none',   // none | warn | active
      surgeT: 0,
      surgeCancelled: false,
      lowLatch: false,      // rubber-band mercy latch (gap < 45 -> -6% until 55)
      flashT: 0,            // lightning-inside-the-wall timer (visual)
    };
  }

  // Instant feeds: a crack shoves the storm closer, a clean gate buys air.
  function feed(s, dm) { s.gapM = Math.max(0, s.gapM + dm); }

  // A dash during an active surge punches through the gust front and
  // cancels the surge's remaining closure (GDD §7.3).
  function notifyDash(s) {
    if (s.surgePhase === 'active') s.surgeCancelled = true;
  }

  // Advance the gap. env: { distM, playerSpeedMs, zone, cruiseMs }.
  // onEvent('surgeWarn'|'surgeStart') lets main fire sfx / rumble.
  function update(s, dt, env, onEvent) {
    // --- scripted surges ---
    if (s.surgePhase === 'none' && s.surgeIdx < SURGES.length && env.distM >= SURGES[s.surgeIdx]) {
      s.surgePhase = 'warn'; s.surgeT = SURGE_WARN; s.surgeCancelled = false;
      if (onEvent) onEvent('surgeWarn');
    } else if (s.surgePhase === 'warn') {
      s.surgeT -= dt;
      if (s.surgeT <= 0) { s.surgePhase = 'active'; s.surgeT = SURGE_TIME; if (onEvent) onEvent('surgeStart'); }
    } else if (s.surgePhase === 'active') {
      s.surgeT -= dt;
      if (s.surgeT <= 0) { s.surgePhase = 'none'; s.surgeIdx += 1; }
    }
    // --- base chase with bounded rubber band ---
    let stormSpeed = env.cruiseMs + BASE_OFFSET[env.zone];
    if (s.gapM > 180) stormSpeed *= 1.04;
    if (s.gapM < 45) s.lowLatch = true;
    if (s.lowLatch) {
      stormSpeed *= 0.94;
      if (s.gapM >= 55) s.lowLatch = false;
    }
    let closure = 0;
    if (s.surgePhase === 'active' && !s.surgeCancelled) closure = SURGE_CLOSE / SURGE_TIME;
    s.gapM += (env.playerSpeedMs - stormSpeed) * dt - closure * dt;
    if (s.gapM < 0) s.gapM = 0;
    if (s.flashT > 0) s.flashT -= dt;
    return s.gapM <= 0;
  }

  // Screen x of the storm front (can be far off-screen left).
  function wallX(s) { return PLAYER_X - s.gapM * WALL_PX_PER_M; }

  // 0..1 how present the storm is on screen / in the mix: drives rain
  // intensity, rumble gain and the left-edge darkening.
  function presence(s) { return clamp(1 - s.gapM / 110, 0, 1); }

  // ---------------- drawing ----------------
  // The wall: layered code-drawn cloud masses churning at the left edge,
  // lightning flickering inside it when it is close (or from Zone 3),
  // cloud fingers reaching into the lane inside the last 25 m.
  function draw(ctx, s, t, zone) {
    const edge = wallX(s);
    const pres = presence(s);
    // distant smudge: always a bruise on the left horizon, even at 140 m
    const sm = ctx.createLinearGradient(0, 0, 190, 0);
    sm.addColorStop(0, 'rgba(24,26,36,' + (0.34 + pres * 0.3).toFixed(3) + ')');
    sm.addColorStop(1, 'rgba(24,26,36,0)');
    ctx.fillStyle = sm;
    ctx.fillRect(0, 0, 190, H);
    if (edge < -340) return; // the wall itself is still over the horizon
    ctx.save();
    // body: three columns of churning cloud ellipses, seeded per blob so
    // the silhouette is stable, boiling via sin(t)
    for (let layer = 0; layer < 3; layer++) {
      const bx = edge - layer * 90;
      const mat = layer === 0 ? MAT.cloudDark : MAT.cloudLite;
      for (let i = 0; i < 9; i++) {
        const seed = layer * 31 + i * 7;
        const cy = 40 + i * 82 + Math.sin(t * 0.7 + seed) * 16;
        const rx = 120 + mhash(seed) * 130 - layer * 22;
        const ry = 74 + mhash(seed + 3) * 60;
        const cx = bx + Math.sin(t * 0.45 + seed * 1.3) * 12;
        ctx.globalAlpha = 0.92 - layer * 0.16;
        Shade.ellipse3(ctx, cx, cy, rx, ry, mat, 0);
      }
    }
    ctx.globalAlpha = 1;
    // lightning inside the wall: brief bright cores when close / late
    const flashy = (zone >= 2 || s.gapM < 70) && mhash(Math.floor(t * 2.2)) > 0.86;
    if (flashy || s.flashT > 0) {
      const fx = edge - 60 - mhash(Math.floor(t * 7)) * 120;
      const fy = 140 + mhash(Math.floor(t * 5) + 2) * 380;
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 130);
      g.addColorStop(0, 'rgba(210,225,255,0.55)');
      g.addColorStop(1, 'rgba(210,225,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 130, fy - 130, 260, 260);
    }
    // cloud fingers: inside the last 25 m the storm reaches for the plane
    if (s.gapM < 25) {
      const reach = (25 - s.gapM) / 25;
      ctx.fillStyle = 'rgba(30,34,46,0.62)';
      for (let i = 0; i < 4; i++) {
        const fy = 150 + i * 140 + Math.sin(t * 1.3 + i * 2.1) * 22;
        const len = reach * (150 + mhash(i * 11) * 130);
        ctx.beginPath();
        ctx.ellipse(edge + len * 0.38, fy, len * 0.55, 13 + reach * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Screen-space rain: streaks whose density follows storm presence
  // (Zone 3 adds its own ambient rain). Deterministic per-frame layout
  // from time buckets — no Math.random in the render path.
  function drawRain(ctx, s, t, zone) {
    let inten = presence(s) * 0.9 + (zone === 2 ? 0.3 : 0) + (s.gapM < 60 ? 0.25 : 0);
    if (s.surgePhase !== 'none') inten += 0.2;
    inten = clamp(inten, 0, 1);
    if (inten <= 0.02) return;
    const n = Math.floor(inten * 90);
    ctx.save();
    ctx.strokeStyle = 'rgba(190,214,235,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const seed = i * 17 + 5;
      const fall = (t * (620 + mhash(seed) * 260) + mhash(seed + 1) * 1400) % (H + 120);
      const x = (mhash(seed + 2) * (W + 160) + t * 60) % (W + 160) - 80;
      const y = fall - 60;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
    ctx.restore();
  }

  return { create, feed, notifyDash, update, wallX, presence, draw, drawRain,
           START_GAP, SURGES };
})();
