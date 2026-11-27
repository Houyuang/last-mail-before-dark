// plane.js — the mail-plane: flight model (GDD §4) and the code-drawn
// warm-amber biplane. Three verbs only: Flap (climb), Dive (descend for
// speed), Slipstream Dash (a Glow-paid burst through soft weather). The
// hitbox is 46x26 px — about 62% of the sprite, forgiving by design.
'use strict';
const Plane = (() => {
  const GRAV = 360;          // px/s^2, no input
  const FLAP_LIFT = -560;    // px/s^2 while Flap held
  const DIVE_ACCEL = 700;    // px/s^2 while Dive held
  const TERM_FALL = 215;     // glide terminal
  const TERM_CLIMB = -195;   // flap terminal
  const TERM_DIVE = 335;     // dive terminal
  const DIVE_BONUS_VY = 120; // dive pays +28% speed past this fall rate
  const DASH_TIME = 0.42, DASH_CD = 0.9, DASH_MULT = 1.65;
  const HB = { hw: 23, hh: 13 }; // hitbox half-extents (46x26)

  function create() {
    return {
      y: 360, vy: 0, tilt: 0,
      dashT: 0, dashCd: 0, invT: 0,
      propPhase: 0, flapSfxT: 0, wasDive: false, scrapeT: 0,
    };
  }

  // Attempt a dash (cooldown gate only — Glow is main's to spend).
  function tryDash(p) {
    if (p.dashCd > 0 || p.dashT > 0) return false;
    p.dashT = DASH_TIME; p.dashCd = DASH_CD;
    return true;
  }
  function diveBonus(p, diveHeld) { return diveHeld && p.vy > DIVE_BONUS_VY; }

  // inp: { flap, dive }; gustAy: extra vertical accel from gust columns.
  // ev: { flap(ratio), dive(), scrape() } — sound hooks owned by main.
  function update(p, dt, inp, gustAy, ev) {
    let ay = GRAV;
    if (inp.dive) ay += DIVE_ACCEL;
    else if (inp.flap) ay += FLAP_LIFT;
    p.vy += ay * dt;
    if (inp.dive) p.vy = Math.min(p.vy, TERM_DIVE);
    else if (inp.flap) p.vy = Math.max(p.vy, TERM_CLIMB);
    else p.vy = Math.min(p.vy, TERM_FALL);
    if (gustAy) { // gusts may push past the terminals, softly capped
      p.vy += gustAy * dt;
      p.vy = clamp(p.vy, -330, 390);
    }
    p.y += p.vy * dt;
    // soft ceiling / floor: clamp, no damage; a scrape tick at the floor
    if (p.y < LANE_TOP) { p.y = LANE_TOP; p.vy = Math.max(p.vy, 0); }
    if (p.y > LANE_BOT) {
      if (p.vy > 60 && ev && p.scrapeT <= 0) { ev.scrape(); p.scrapeT = 0.3; }
      p.y = LANE_BOT; p.vy = Math.min(p.vy, 0);
    }
    if (p.scrapeT > 0) p.scrapeT -= dt;
    // flap whump every 0.28 s while held, pitch falling toward terminal
    if (inp.flap) {
      p.flapSfxT -= dt;
      if (p.flapSfxT <= 0) { p.flapSfxT = 0.28; if (ev) ev.flap(clamp(-p.vy / 195, 0, 1)); }
    } else p.flapSfxT = 0;
    if (inp.dive && !p.wasDive && ev) ev.dive();
    p.wasDive = inp.dive;
    if (p.dashT > 0) p.dashT -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.invT > 0) p.invT -= dt;
    p.propPhase += dt * (16 + (p.dashT > 0 ? 22 : 0));
    const tiltT = clamp(p.vy / 760, -0.40, 0.48);
    p.tilt += (tiltT - p.tilt) * Math.min(1, dt * 9);
  }

  // ---------------- drawing ----------------
  // Warm amber biplane in profile, brass lantern slung under the
  // fuselage (its glow radius tracks the Glow charge), red tail, cream
  // wings, near-black outline. The only warm object in Zones 3-4.
  function draw(ctx, p, o) {
    const t = o.t;
    ctx.save();
    ctx.translate(PLAYER_X, p.y);
    ctx.rotate(p.tilt);
    if (o.dashing) ctx.globalAlpha = Math.min(ctx.globalAlpha, 0.62);
    const OUT = 'rgba(12,9,6,0.92)';
    // --- tail (red) ---
    ctx.fillStyle = MAT.planeTail.base;
    ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-38, -6); ctx.lineTo(-56, -30); ctx.lineTo(-44, -32); ctx.lineTo(-26, -10);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); // stabilizer
    ctx.moveTo(-52, 6); ctx.lineTo(-30, 8); ctx.lineTo(-28, 14); ctx.lineTo(-50, 13);
    ctx.closePath(); ctx.fill();
    // --- fuselage (amber teardrop) ---
    const fg = ctx.createLinearGradient(0, -16, 0, 16);
    fg.addColorStop(0, MAT.planeBody.light); fg.addColorStop(0.45, MAT.planeBody.base); fg.addColorStop(1, MAT.planeBody.shade);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-56, 2);
    ctx.quadraticCurveTo(-30, -15, 8, -14);
    ctx.quadraticCurveTo(46, -12, 58, -2);
    ctx.quadraticCurveTo(60, 6, 44, 10);
    ctx.quadraticCurveTo(0, 17, -34, 12);
    ctx.quadraticCurveTo(-54, 9, -56, 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // --- wings (cream) + struts ---
    ctx.fillStyle = MAT.planeWing.base;
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.6;
    const wing = (x, y, w) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, 8, 4); else ctx.rect(x, y, w, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = MAT.planeWing.shade;
      ctx.fillRect(x + 3, y + 5, w - 6, 2.4);
      ctx.fillStyle = MAT.planeWing.base;
    };
    wing(-16, 10, 46);        // lower wing
    wing(-20, -34, 56);       // upper wing
    ctx.strokeStyle = 'rgba(30,20,10,0.85)'; ctx.lineWidth = 2.4;
    for (const sx of [-12, 22]) {
      ctx.beginPath(); ctx.moveTo(sx, -26); ctx.lineTo(sx + 3, 10); ctx.stroke();
    }
    // --- cockpit + pilot ---
    ctx.fillStyle = '#241a10';
    ctx.beginPath(); ctx.ellipse(-4, -15, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-4, -21, 6.4, 0, Math.PI * 2); ctx.fillStyle = '#2c2013'; ctx.fill();
    ctx.fillStyle = '#e8b48c'; ctx.fillRect(-6.4, -22.5, 4.6, 3.4); // a flash of face
    ctx.strokeStyle = '#f3e5c3'; ctx.lineWidth = 2;                 // scarf streaming
    ctx.beginPath();
    ctx.moveTo(-9, -19);
    ctx.quadraticCurveTo(-20, -17 + Math.sin(t * 9) * 2.4, -28, -13 + Math.sin(t * 9 + 1) * 3);
    ctx.stroke();
    // --- mail satchel (the cargo, cream with a red border) ---
    ctx.fillStyle = '#f6ecd2';
    ctx.strokeStyle = MAT.planeTail.base; ctx.lineWidth = 2;
    ctx.fillRect(-30, -6, 17, 12);
    ctx.strokeRect(-30, -6, 17, 12);
    // --- propeller ---
    const px = 62;
    ctx.save();
    ctx.translate(px, -2);
    ctx.fillStyle = 'rgba(210,214,220,0.20)';
    ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 27, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(p.propPhase) * 0.9);
    ctx.fillStyle = 'rgba(40,32,22,0.75)';
    ctx.fillRect(-1.8, -26, 3.6, 52);
    ctx.restore();
    ctx.beginPath(); ctx.arc(px, -2, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = MAT.brass.base; ctx.fill();
    // --- fixed gear ---
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(16, 14); ctx.lineTo(20, 24); ctx.moveTo(-6, 14); ctx.lineTo(-2, 24); ctx.stroke();
    ctx.fillStyle = '#1c1a18';
    ctx.beginPath(); ctx.arc(20, 26, 5.4, 0, Math.PI * 2); ctx.arc(-2, 26, 5.4, 0, Math.PI * 2); ctx.fill();
    // --- the lantern (brass + dawnlight glass) ---
    const lx = 8, ly = 24;
    const glowR = 20 + o.glow01 * 42;
    const gg = ctx.createRadialGradient(lx, ly, 1, lx, ly, glowR);
    gg.addColorStop(0, 'rgba(255,190,92,' + (0.34 + o.glow01 * 0.3).toFixed(3) + ')');
    gg.addColorStop(1, 'rgba(255,190,92,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(lx - glowR, ly - glowR, glowR * 2, glowR * 2);
    ctx.strokeStyle = MAT.brass.shade; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, 13); ctx.lineTo(lx, ly - 6); ctx.moveTo(14, 13); ctx.lineTo(lx, ly - 6); ctx.stroke();
    ctx.beginPath(); ctx.arc(lx, ly, 7.6, 0, Math.PI * 2);
    ctx.fillStyle = MAT.brass.base; ctx.fill();
    ctx.beginPath(); ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = o.cracks >= 3 ? '#5a5148' : '#ffd98a'; ctx.fill();
    if (o.cracks > 0) { // crack decals on the lantern glass, one per hit
      ctx.strokeStyle = 'rgba(20,16,10,0.85)'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(lx - 4, ly - 4); ctx.lineTo(lx, ly); ctx.lineTo(lx - 2, ly + 4);
      if (o.cracks > 1) { ctx.moveTo(lx, ly); ctx.lineTo(lx + 4.4, ly - 1.6); ctx.lineTo(lx + 3, ly + 3.6); }
      ctx.stroke();
    }
    ctx.restore();
  }

  return { create, update, draw, tryDash, diveBonus,
           GRAV, FLAP_LIFT, DIVE_ACCEL, DASH_TIME, DASH_CD, DASH_MULT, HB };
})();
