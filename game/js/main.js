// main.js — LAST MAIL BEFORE DARK: orchestration. States
// (menu/howto/play/pause/fail/win), a fixed-timestep sim (120 Hz,
// decoupled render, GDD §14), the chase economy (storm gap + lantern
// hearts), render passes in fixed order
//   plates -> lighthouse -> storm -> hazards -> plane -> particles
//   -> rain -> POST (grade + vignette + grain) -> HUD / screens
// plus the bot drivers and the deterministic screenshot mode
// (?shot=menu|gates|nearmiss|win&freeze=1).
'use strict';
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const params = new URLSearchParams(location.search);
  const SHOT = params.get('shot');
  const AUTOPLAY = params.has('autoplay');
  const BOT = params.get('bot'); // 'standard' | 'fresh' (absent = frame-perfect)
  const GODMODE = params.has('godmode');
  const FAST = Math.max(1, parseFloat(params.get('fast') || '1') || 1);
  const SEED = parseInt(params.get('seed') || '20261128', 10) || 20261128;

  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message || e.error)));

  // ---------------- post-process grades (per zone) ----------------
  function cloneGrade(g) { return { mul: g.mul.slice(), over: g.over.slice(), overA: g.overA, vig: g.vig }; }
  let gradeCur = cloneGrade(Zones.LIST[0].grade);
  function updateGrade(dt) {
    const target = Zones.LIST[G.zone].grade;
    const k = 1 - Math.exp(-dt * 3.2);
    for (let i = 0; i < 3; i++) {
      gradeCur.mul[i] += (target.mul[i] - gradeCur.mul[i]) * k;
      gradeCur.over[i] += (target.over[i] - gradeCur.over[i]) * k;
    }
    gradeCur.overA += (target.overA - gradeCur.overA) * k;
    gradeCur.vig += (target.vig - gradeCur.vig) * k;
  }
  const rgbStr = (a) => 'rgb(' + (a[0] | 0) + ',' + (a[1] | 0) + ',' + (a[2] | 0) + ')';

  // ---------------- game state ----------------
  let course = Hazards.buildCourse(SEED);
  let plane = Plane.create();
  const G = {
    state: 'menu', scroll: 0, distM: 0, score: 0, hearts: 3, zone: 0,
    time: 0, stateT: 0, runTime: 0, hitStop: 0, trauma: 0, slowT: 0,
    bannerT: 0, bannerZone: 0, zonesFinished: 0,
    combo: Combo.create(), nearMiss: NearMiss.create(),
    glow: Glow.create(), storm: Storm.create(),
    motes: 0, canisters: 0, stamps: 0, cleanGates: 0, hitsTaken: 0,
    popups: [], inSoft: false, gustAy: 0,
    failReason: null, winBonus: null, howtoSeen: false, howtoFrom: 'menu',
    surgeShake: 0, fast: FAST,
  };
  const menuStorm = Storm.create(); menuStorm.gapM = 135; // menu smudge
  let shotBeamT = null; // shot mode only: forces the lighthouse beam angle

  let best = { score: 0, dist: 0 };
  try {
    const raw = localStorage.getItem('lmbdBest');
    if (raw) { const b = JSON.parse(raw); if (b && isFinite(b.score)) best = { score: b.score | 0, dist: b.dist | 0 }; }
  } catch (e) { /* best stays in memory only */ }
  function saveBest() {
    const s = Math.floor(G.score), d = Math.floor(G.distM);
    if (s > best.score) best.score = s;
    if (d > best.dist) best.dist = d;
    try { localStorage.setItem('lmbdBest', JSON.stringify(best)); } catch (e) { /* ignore */ }
  }
  function popup(x, y, text, color) {
    G.popups.push({ x, y, text, color: color || '#ffd94d', life: 0.95, vy: -44 });
    if (G.popups.length > 14) G.popups.shift();
  }
  function showBanner(zone) { G.bannerZone = zone; G.bannerT = 2.2; }

  function reset(toPlay) {
    course = Hazards.buildCourse(SEED);
    plane = Plane.create();
    G.scroll = 0; G.distM = 0; G.score = 0; G.hearts = 3; G.zone = 0;
    G.runTime = 0; G.stateT = 0; G.hitStop = 0; G.trauma = 0; G.slowT = 0;
    G.zonesFinished = 0;
    G.combo = Combo.create(); G.nearMiss = NearMiss.create();
    G.glow = Glow.create(); G.storm = Storm.create();
    G.motes = 0; G.canisters = 0; G.stamps = 0; G.cleanGates = 0; G.hitsTaken = 0;
    G.popups.length = 0; G.inSoft = false; G.gustAy = 0;
    G.failReason = null; G.winBonus = null; G.surgeShake = 0;
    Particles.clear();
    gradeCur = cloneGrade(Zones.LIST[0].grade);
    AudioFX.setZone(0);
    showBanner(0);
    G.state = toPlay ? 'play' : 'menu';
  }

  function doFail(reason) {
    if (G.state !== 'play') return;
    G.state = 'fail'; G.failReason = reason; G.stateT = 0;
    Input.take('any'); Input.take('confirm');
    G.trauma = Math.min(1, G.trauma + 0.6);
    saveBest();
    AudioFX.fail();
    AudioFX.setPlaying(false);
  }
  function doWin() {
    if (G.state !== 'play') return;
    G.zonesFinished += 1; G.score += 1000; // the fourth zone, finished
    const hb = G.hearts * 1000;
    const gb = Math.floor(G.glow.value) * 10;
    const tb = Math.max(0, 420 - G.runTime) * 20;
    G.winBonus = { hearts: hb, glow: gb, time: Math.floor(tb) };
    G.score += hb + gb + tb;
    G.state = 'win'; G.stateT = 0;
    Input.take('any'); Input.take('confirm');
    saveBest();
    AudioFX.win();
    AudioFX.setPlaying(false);
    Particles.emit('sparkle', PLAYER_X + 120, plane.y - 40, 40, { spreadX: 160, spreadY: 90 });
  }

  // ---------------- interaction events ----------------
  let lastDashSeen = -Infinity;
  const planeEv = {
    flap(r) { AudioFX.flap(r); },
    dive() { AudioFX.dive(); },
    scrape() { AudioFX.ui(); },
  };
  const collideEv = {
    crack(e) {
      if (GODMODE || G.state !== 'play') return;
      if (plane.invT > 0) return; // one crack per contact, however many shapes overlap
      G.hearts -= 1;
      G.hitsTaken += 1;
      if (G.combo.mult >= 3) popup(G.scroll + PLAYER_X, plane.y - 66, 'STREAK LOST', '#c9c2b4');
      Combo.onDamage(G.combo);
      Storm.feed(G.storm, -18);
      G.hitStop = 0.06;
      G.trauma = Math.min(1, G.trauma + 0.5);
      plane.invT = 1.2;
      AudioFX.crack(G.hearts <= 0);
      Particles.emit('chip', PLAYER_X + 10, plane.y + 18, 9);
      Particles.emit('puff', PLAYER_X, plane.y, 5);
      if (G.hearts <= 0) doFail('shatter');
    },
    pickup(p) {
      const sx = p.x, sy = p.y;
      if (p.kind === 'mote') {
        const mult = Combo.onMote(G.combo);
        const gained = 100 * mult;
        G.score += gained; G.motes += 1;
        popup(sx, sy - 18, '+' + gained + (mult > 1 ? ' x' + mult : ''), '#ffd94d');
        AudioFX.mote(mult);
        Particles.emit('spark', sx - G.scroll, sy, 6);
      } else if (p.kind === 'canister') {
        Glow.add(G.glow, Glow.CANISTER);
        G.score += 50; G.canisters += 1;
        popup(sx, sy - 18, '+GLOW', '#37e0c8');
        AudioFX.canister();
        Particles.emit('spark', sx - G.scroll, sy, 6, { rgb: [55, 224, 200] });
      } else if (p.kind === 'stamp') {
        G.score += 250; G.stamps += 1;
        popup(sx, sy - 18, 'STAMP +250', '#ffe9b0');
        AudioFX.stamp();
        Particles.emit('spark', sx - G.scroll, sy, 7, { rgb: [246, 236, 210] });
      }
    },
    nearMiss(e) {
      G.nearMiss.count += 1;
      G.score += NearMiss.POINTS;
      G.slowT = NearMiss.SLOW_TIME;
      G.trauma = Math.min(1, G.trauma + 0.15);
      popup(G.scroll + PLAYER_X + 30, plane.y - 58, 'CLOSE! +' + NearMiss.POINTS, '#ff6b9d');
      AudioFX.nearMiss();
    },
    cleanGate(e) {
      G.cleanGates += 1;
      G.score += 150;
      Storm.feed(G.storm, +4);
      popup(e.x + 20, e.gapY - e.gapH / 2 - 14, 'CLEAN +150', '#9fe8ff');
      AudioFX.cleanGate();
    },
  };

  // ---------------- update: play ----------------
  function updatePlay(dt) {
    G.time += dt;
    G.runTime += dt;
    if (Combo.update(G.combo, dt)) { // a x3+ streak lapsed
      popup(G.scroll + PLAYER_X, plane.y - 66, 'STREAK LOST', '#c9c2b4');
      AudioFX.streakLost();
    }
    if (Input.take('pause')) { G.state = 'pause'; return; }
    if (Input.take('restart')) { reset(true); return; }

    // dash: an edge since last frame, Glow-gated, storm-notified
    if (Input.dashPressedAt !== lastDashSeen) {
      lastDashSeen = Input.dashPressedAt;
      if (Glow.canDash(G.glow) && Plane.tryDash(plane)) {
        Glow.spendDash(G.glow);
        Storm.notifyDash(G.storm);
        AudioFX.dash();
        G.trauma = Math.min(1, G.trauma + 0.08);
        for (let i = 0; i < 7; i++) Particles.emit('streak', PLAYER_X - 60, plane.y + (Math.random() * 44 - 22), 1);
      }
    }

    // forward speed: cruise x dive bonus x dash x soft drag (GDD §4, §7.3)
    const zoneInfo = Zones.LIST[G.zone];
    let mult = 1;
    if (plane.dashT > 0) mult *= Plane.DASH_MULT;
    if (Plane.diveBonus(plane, Input.dive)) mult *= 1.28;
    if (G.inSoft) mult *= 0.65;
    const speedMs = zoneInfo.cruise * mult;
    const prevDist = G.distM;
    G.scroll += speedMs * PX_PER_M * dt;
    G.distM = G.scroll / PX_PER_M;
    G.score += G.distM - prevDist; // 1 pt per metre (GDD §9)

    Plane.update(plane, dt, { flap: Input.flap, dive: Input.dive }, G.gustAy, planeEv);
    if (GODMODE) { plane.invT = 999; if (G.storm.gapM < 40) G.storm.gapM = 40; }

    const worldX = G.scroll + PLAYER_X;
    Hazards.update(course, dt, G.time, worldX, plane.y);
    const res = Hazards.interact(course, {
      cx: worldX, cy: plane.y, hw: Plane.HB.hw, hh: Plane.HB.hh,
      dashing: plane.dashT > 0, invuln: plane.invT > 0,
    }, G.time, collideEv);
    G.inSoft = res.inSoft;
    G.gustAy = res.gustAy;
    if (G.state !== 'play') return; // a crack may have ended the run

    Glow.update(G.glow, dt, G.zone, plane.y);

    const caught = Storm.update(G.storm, dt, {
      distM: G.distM, playerSpeedMs: speedMs, zone: G.zone, cruiseMs: zoneInfo.cruise,
    }, (evName) => {
      if (evName === 'surgeWarn') { AudioFX.surgeWarn(); G.surgeShake = 1.1; G.storm.flashT = 1.1; }
      if (evName === 'surgeStart') G.surgeShake = Math.max(G.surgeShake, 0.6);
    });
    if (G.surgeShake > 0) { G.surgeShake -= dt; G.trauma = Math.max(G.trauma, 0.18); }
    if (caught) { doFail('storm'); return; }

    const z = Zones.zoneAt(G.distM);
    if (z !== G.zone) {
      G.zonesFinished += 1; G.score += 1000; // the zone behind us, finished
      G.zone = z;
      showBanner(z);
      AudioFX.zoneGate();
      AudioFX.setZone(z);
      Particles.emit('sparkle', PLAYER_X + 40, plane.y, 16, { spreadX: 60, spreadY: 60 });
    }

    for (let i = G.popups.length - 1; i >= 0; i--) {
      const p = G.popups[i];
      p.life -= dt; p.y += p.vy * dt;
      if (p.life <= 0) G.popups.splice(i, 1);
    }
    if (Math.random() < dt * 5) Particles.emit('glow', PLAYER_X + 8, plane.y + 24, 1);

    if (G.distM >= TOTAL_M) doWin();
  }

  function updateMenu(dt) {
    G.time += dt;
    G.scroll += 130 * dt;
    if (G.scroll > 2400) G.scroll = 0;
    plane.y = 330 + Math.sin(G.time * 0.8) * 16;
    plane.propPhase += dt * 15;
    if (Input.take('any') || Input.take('confirm')) {
      AudioFX.unlock(); AudioFX.confirm();
      if (!G.howtoSeen) { G.howtoFrom = 'menu'; G.state = 'howto'; Input.take('any'); Input.take('confirm'); }
      else { reset(true); AudioFX.setPlaying(true); }
    }
  }
  function updateHowto(dt) {
    G.time += dt;
    if (Input.take('confirm') || Input.take('any')) {
      AudioFX.confirm();
      G.howtoSeen = true;
      if (G.howtoFrom === 'pause') G.state = 'pause';
      else { reset(true); AudioFX.setPlaying(true); }
    }
  }
  function updatePause(dt) {
    if (Input.take('pause') || Input.take('confirm')) { G.state = 'play'; return; }
    if (Input.take('restart')) { reset(true); return; }
    if (Input.take('howto')) {
      G.howtoFrom = 'pause'; G.state = 'howto';
      Input.take('any'); Input.take('confirm');
    }
  }
  function updateEnd(dt) {
    G.time += dt;
    G.stateT += dt;
    if (G.state === 'fail' && G.failReason === 'shatter') {
      plane.y = Math.min(566, plane.y + 30 * dt); // gliding down dark
      plane.tilt = Math.min(0.34, plane.tilt + dt * 0.3);
    }
    if (G.state === 'win') {
      plane.y = 330 + Math.sin(G.time * 0.9) * 10;
      plane.propPhase += dt * 15;
      if (Math.random() < dt * 6) Particles.emit('sparkle', 200 + Math.random() * 900, 120 + Math.random() * 420, 1);
    }
    if (G.stateT > 0.6 && (Input.take('restart') || Input.take('any') || Input.take('confirm'))) {
      reset(true); AudioFX.setPlaying(true);
    }
  }

  // ---------------- bot drivers (GDD §14) ----------------
  // The bot flies from the same snapshot a human sees: plane y/vy, Glow,
  // storm gap, hearts, and the next hazard's shape. The standard bot
  // re-decides every 0.2 s with a jittered target; the fresh bot only
  // seeks the lane centre and never dashes.
  function nextTargetY() {
    const worldX = G.scroll + PLAYER_X;
    let bestDx = Infinity, target = null;
    for (const e of course.hazards) {
      const dx = e.x - worldX;
      if (dx < -60) continue;
      if (dx > 950) break;
      let ty = null;
      if (e.kind === 'gate') ty = e.gapY;
      else if (e.kind === 'spire') ty = e.fromTop ? 30 + e.len + 84 : 690 - e.len - 84;
      else if (e.kind === 'kite') ty = e.yTop - 58;
      else if (e.kind === 'hook') ty = e.hookY + 92;
      else if (e.kind === 'mast') ty = e.topY - 82;
      else if (e.kind === 'crosser') {
        if (Math.abs(e.y - plane.y) < 110) ty = clamp(plane.y + (plane.y <= e.y ? -140 : 140), 150, 590);
      }
      if (ty !== null && dx < bestDx) { bestDx = dx; target = ty; }
    }
    if (target !== null) return target;
    // no hazard near: ride the next mote arc if the detour is cheap
    for (const p of course.pickups) {
      if (p.taken || p.kind !== 'mote') continue;
      const dx = p.x - worldX;
      if (dx < 0) continue;
      if (dx > 760) break;
      if (Math.abs(p.y - plane.y) < 60) return p.y;
      break;
    }
    return 365;
  }
  function botDashWanted() {
    const worldX = G.scroll + PLAYER_X;
    if (G.glow.value < Glow.DASH_COST || plane.dashCd > 0) return false;
    if (G.storm.gapM < 35 && G.storm.surgePhase === 'active') return true;
    let softSoon = false;
    for (const e of course.hazards) {
      const dx = e.x - worldX;
      if (dx < -40) continue;
      if (dx > 320) break;
      if (e.kind === 'soft' && dx < 160 && dx > -20) softSoon = true;
      if (dx < 300) { // never dash into a solid hazard's window
        const d = Hazards.solidDist(e, { cx: worldX + 130, cy: plane.y, hw: Plane.HB.hw, hh: Plane.HB.hh }, G.time);
        if (d !== null && d < 60) return false;
      }
    }
    return softSoon;
  }
  function pdControl(targetY, gain, dead) {
    // vy is positive DOWN: too much vy (falling / not climbing enough)
    // needs Flap; too little (climbing too fast) needs Dive.
    const desiredVy = clamp((targetY - plane.y) * gain, -185, 320);
    Input.setFlap(plane.vy > desiredVy + dead);
    Input.setDive(plane.vy < desiredVy - dead);
  }
  const stdBot = { nextThink: 0, target: 365, count: 0 };
  function driveBot() {
    if (BOT === 'fresh') {
      pdControl(365, 3.0, 42);
      Input.setDive(false); // the fresh pilot never dives, never dashes
      return;
    }
    if (BOT === 'standard') {
      if (G.time >= stdBot.nextThink) {
        stdBot.nextThink = G.time + 0.2; // ~0.2 s human reaction cadence
        stdBot.count += 1;
        stdBot.target = nextTargetY() + (mhash(stdBot.count * 7 + SEED) - 0.5) * 26;
        if (botDashWanted()) Input.pressDash();
      }
      pdControl(stdBot.target, 4.2, 24);
      return;
    }
    // frame-perfect driver (autoplay without a bot name, incl. godmode)
    pdControl(nextTargetY(), 4.6, 14);
    if (botDashWanted()) Input.pressDash();
  }

  // ---------------- render ----------------
  let grainPat = null;
  function drawGrain() {
    if (!grainPat) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g2 = c.getContext('2d');
      const img = g2.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g2.putImageData(img, 0, 0);
      grainPat = ctx.createPattern(c, 'repeat');
    }
    if (!grainPat) return;
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.globalCompositeOperation = 'overlay';
    ctx.translate(37, 53);
    ctx.fillStyle = grainPat;
    ctx.fillRect(-37, -53, W + 74, H + 106);
    ctx.restore();
  }
  function applyPost() {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = rgbStr(gradeCur.mul);
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = gradeCur.overA;
    ctx.fillStyle = rgbStr(gradeCur.over);
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.restore();
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.88);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,' + gradeCur.vig.toFixed(3) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    drawGrain();
  }
  function bar(x, y, w, h, frac, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1.5, y + 1.5, Math.max(0, (w - 3) * clamp(frac, 0, 1)), h - 3);
  }
  function drawPopups() {
    ctx.save();
    ctx.textAlign = 'center';
    for (const p of G.popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.45));
      txt(ctx, p.text, p.x - G.scroll, p.y, 'bold 20px ui-monospace, Menlo, monospace', p.color, 'center');
    }
    ctx.restore();
  }
  function drawBanner() {
    if (G.bannerT <= 0 || G.state !== 'play') return;
    const info = Zones.LIST[G.bannerZone];
    const a = Math.min(1, G.bannerT / 0.45, (2.2 - G.bannerT) / 0.35 + 0.12);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.fillStyle = 'rgba(10,8,14,0.52)';
    ctx.fillRect(0, 158, W, 116);
    txt(ctx, info.name, W / 2, 218, '900 50px Georgia, serif', '#ffcf5e', 'center');
    txt(ctx, info.sub, W / 2, 254, '20px ui-monospace, Menlo, monospace', '#fff7e8', 'center');
    ctx.restore();
  }

  // ---------------- HUD (GDD §11) ----------------
  function drawHUD() {
    // top-left: the route — distance bar, zone ticks, lighthouse, metres left
    ctx.fillStyle = 'rgba(10,8,14,0.55)';
    ctx.fillRect(16, 14, 424, 56);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(28, 32, 376, 5);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(28, 32, 376 * clamp(G.distM / TOTAL_M, 0, 1), 5);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 1; i < 4; i++) ctx.fillRect(28 + 376 * (i / 4) - 1, 28, 2, 13);
    // lighthouse glyph at the end of the route
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(404, 22, 5, 15);
    ctx.fillRect(402.5, 19, 8, 4);
    const mx = 28 + 376 * clamp(G.distM / TOTAL_M, 0, 1);
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath(); ctx.moveTo(mx, 27); ctx.lineTo(mx - 5, 19); ctx.lineTo(mx + 5, 19); ctx.closePath(); ctx.fill();
    txt(ctx, Math.max(0, Math.ceil(TOTAL_M - G.distM)) + ' m to first light', 28, 62,
        'bold 20px ui-monospace, Menlo, monospace', '#fff7e8');
    // top-centre: zone + time of day (fades once the banner is done)
    ctx.save();
    ctx.globalAlpha = G.bannerT > 0 ? 0.95 : 0.55;
    const zi = Zones.LIST[G.zone];
    txt(ctx, zi.name, W / 2, 40, 'bold 20px ui-monospace, Menlo, monospace', '#fff7e8', 'center');
    txt(ctx, zi.tod, W / 2, 64, '15px ui-monospace, Menlo, monospace', 'rgba(255,247,232,0.85)', 'center');
    ctx.restore();
    // top-right: score, combo beneath
    txt(ctx, 'SCORE ' + String(Math.floor(G.score)).padStart(6, '0'), W - 28, 44,
        'bold 24px ui-monospace, Menlo, monospace', '#fff7e8', 'right');
    if (G.combo.streak > 0) {
      txt(ctx, 'COMBO x' + G.combo.mult, W - 28, 74, 'bold 20px ui-monospace, Menlo, monospace',
          G.combo.mult >= 3 ? '#ffb03a' : '#ffd94d', 'right');
      bar(W - 178, 82, 150, 8, Combo.frac(G.combo), '#ffb03a');
    }
    // bottom-left: lantern-glass hearts + the storm gap meter
    for (let i = 0; i < 3; i++) {
      const hx = 40 + i * 36, hy = H - 40;
      ctx.beginPath(); ctx.arc(hx, hy, 12, 0, Math.PI * 2);
      ctx.fillStyle = i < G.hearts ? '#ffb03a' : 'rgba(40,36,34,0.85)';
      ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = MAT.brass.shade; ctx.stroke();
      if (i >= G.hearts) { // the crack, drawn on the dead glass
        ctx.strokeStyle = 'rgba(230,230,230,0.75)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(hx - 7, hy - 7); ctx.lineTo(hx, hy); ctx.lineTo(hx - 3, hy + 7);
        ctx.moveTo(hx, hy); ctx.lineTo(hx + 7, hy - 3);
        ctx.stroke();
      }
    }
    const gx = 158, gw = 290, gy = H - 48;
    ctx.fillStyle = 'rgba(10,8,14,0.55)';
    ctx.fillRect(gx - 8, gy - 24, gw + 90, 46);
    const stormFrac = clamp(G.storm.gapM / 180, 0, 1);
    const danger = G.storm.gapM < 45;
    bar(gx, gy, gw, 13, 1 - stormFrac, danger && Math.floor(G.time * 4) % 2 === 0 ? '#e74c3c' : '#8b91a9');
    // storm face at the closing edge, plane icon at the safe end
    const fx = gx + gw * (1 - stormFrac);
    ctx.fillStyle = '#3a4152';
    ctx.beginPath(); ctx.arc(fx, gy + 6, 10, 0, Math.PI * 2); ctx.arc(fx - 8, gy + 9, 7, 0, Math.PI * 2); ctx.arc(fx + 8, gy + 9, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath(); ctx.moveTo(gx + gw + 2, gy + 6); ctx.lineTo(gx + gw - 8, gy + 1); ctx.lineTo(gx + gw - 8, gy + 11); ctx.closePath(); ctx.fill();
    txt(ctx, 'STORM ' + Math.max(0, Math.round(G.storm.gapM)) + ' m', gx, gy + 40,
        'bold 20px ui-monospace, Menlo, monospace', danger ? '#ff7a6b' : '#fff7e8');
    // bottom-right: Glow bar with the dash-cost notch
    const bx = W - 348, bw = 320, by = H - 48;
    ctx.fillStyle = 'rgba(10,8,14,0.55)';
    ctx.fillRect(bx - 8, by - 24, bw + 16, 46);
    const low = G.glow.value < Glow.DASH_COST;
    bar(bx, by, bw, 13, G.glow.value / 100, low && Math.floor(G.time * 4) % 2 === 0 ? '#ffb03a' : '#37e0c8');
    ctx.fillStyle = '#0b2036';
    ctx.fillRect(bx + bw * 0.3 - 1.5, by - 2, 3, 17); // the 30-Glow notch
    txt(ctx, 'GLOW', bx, by + 40, 'bold 20px ui-monospace, Menlo, monospace', '#fff7e8');
    txt(ctx, low ? 'NO GLOW' : 'DASH READY', bx + bw, by + 40, 'bold 20px ui-monospace, Menlo, monospace',
        low ? '#ffb03a' : '#7ee8c8', 'right');
    // right edge: altitude ribbon + the on-screen gate's gap bracket
    const rx = W - 16, rTop = 130, rBot = 590;
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(rx, rTop, 3, rBot - rTop);
    const yToR = (y) => rTop + (y - LANE_TOP) / (LANE_BOT - LANE_TOP) * (rBot - rTop);
    for (const e of course.hazards) {
      if (e.kind !== 'gate') continue;
      const sx = e.x - G.scroll;
      if (sx > -40 && sx < W + 40) {
        ctx.fillStyle = Zones.LIST[G.zone].rim;
        ctx.fillRect(rx - 3, yToR(e.gapY - e.gapH / 2), 9, Math.max(4, yToR(e.gapY + e.gapH / 2) - yToR(e.gapY - e.gapH / 2)));
        break;
      }
    }
    ctx.fillStyle = '#ffd94d';
    const py = yToR(plane.y);
    ctx.beginPath(); ctx.moveTo(rx + 9, py); ctx.lineTo(rx - 4, py - 5); ctx.lineTo(rx - 4, py + 5); ctx.closePath(); ctx.fill();
    if (AudioFX.muted) txt(ctx, 'MUTED', W - 28, H - 66, 'bold 15px ui-monospace, Menlo, monospace', '#ffd98a', 'right');
  }

  // ---------------- screens ----------------
  function panelBase(alpha) {
    ctx.fillStyle = 'rgba(10,8,14,' + alpha + ')';
    ctx.fillRect(0, 0, W, H);
  }
  function drawMenuOverlay(t) {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(20,10,4,0.42)');
    g.addColorStop(0.55, 'rgba(20,10,4,0.10)');
    g.addColorStop(1, 'rgba(20,10,4,0.46)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    txt(ctx, 'LAST MAIL BEFORE DARK', W / 2, 148, '900 74px Georgia, "Times New Roman", serif', '#fdf3d8', 'center');
    txt(ctx, 'T H E   L A S T   L I G H T   R U N', W / 2, 186, 'bold 21px Georgia, serif', '#ffcf5e', 'center');
    txt(ctx, "One vial of dawnlight. One blacked-out lighthouse. One storm, eating the sky.", W / 2, 232,
        '20px ui-monospace, Menlo, monospace', '#fff7e8', 'center');
    // the route ribbon: four zone beads to the lighthouse (starts right
    // of the plane so the profile never sits on a label)
    const ry = 300;
    ctx.strokeStyle = 'rgba(255,247,232,0.65)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(W / 2 - 240, ry); ctx.lineTo(W / 2 + 352, ry); ctx.stroke();
    const zoneNames = ['SUNFIELD', 'CLIFFS', 'HARBOUR', 'STORMBREAK'];
    for (let i = 0; i < 4; i++) {
      const zx = W / 2 - 240 + i * 176;
      ctx.beginPath(); ctx.arc(zx, ry, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffb03a'; ctx.fill();
      txt(ctx, zoneNames[i], zx, ry + 32, '14px ui-monospace, Menlo, monospace', 'rgba(255,247,232,0.9)', 'center');
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(W / 2 + 349, ry - 16, 7, 17);
    ctx.fillRect(W / 2 + 346, ry - 20, 13, 5);
    txt(ctx, '4,200 m TO FIRST LIGHT', W / 2, ry + 66, 'bold 22px ui-monospace, Menlo, monospace', '#ffe9b0', 'center');
    txt(ctx, 'HOLD W / SPACE — FLAP · HOLD S — DIVE · SHIFT — SLIPSTREAM DASH', W / 2, 452,
        '19px ui-monospace, Menlo, monospace', '#ffe9b0', 'center');
    txt(ctx, 'P pause · M mute · R restart', W / 2, 482, '17px ui-monospace, Menlo, monospace', 'rgba(255,247,232,0.85)', 'center');
    if (Math.floor(t * 1.6) % 2 === 0) {
      txt(ctx, 'PRESS ENTER TO FLY', W / 2, 552, 'bold 30px ui-monospace, Menlo, monospace', '#ffdf6b', 'center');
    }
    if (best.score > 0) {
      txt(ctx, 'BEST  ' + best.score + ' pts · ' + best.dist + ' m', W / 2, 592,
          '16px ui-monospace, Menlo, monospace', 'rgba(255,233,176,0.85)', 'center');
    }
    ctx.restore();
  }
  function drawHowto() {
    panelBase(0.78);
    txt(ctx, 'HOW TO FLY', W / 2, 150, '900 54px Georgia, serif', '#fdf3d8', 'center');
    const rows = [
      ['FLAP', 'HOLD  W / ↑ / SPACE', 'Climb. Tapped in rhythm, it holds your altitude against the sky.'],
      ['DIVE', 'HOLD  S / ↓', 'Descend fast — and falling fast is +28% speed. The low lines pay best.'],
      ['DASH', 'TAP  SHIFT / J', 'Slipstream burst. Costs 30 Glow. Passes through rain, smoke and hail.'],
    ];
    rows.forEach((r, i) => {
      const y = 226 + i * 74;
      txt(ctx, r[0], 240, y, 'bold 30px ui-monospace, Menlo, monospace', '#ffb03a');
      txt(ctx, r[1], 420, y, 'bold 21px ui-monospace, Menlo, monospace', '#fff7e8');
      txt(ctx, r[2], 420, y + 28, '17px ui-monospace, Menlo, monospace', 'rgba(255,247,232,0.85)');
    });
    // the Glow bar, drawn as its own lesson
    bar(420, 452, 320, 14, 0.8, '#37e0c8');
    ctx.fillStyle = '#0b2036'; ctx.fillRect(420 + 320 * 0.3 - 1.5, 450, 3, 18);
    txt(ctx, 'GLOW', 240, 466, 'bold 24px ui-monospace, Menlo, monospace', '#37e0c8');
    txt(ctx, 'The dawnlight vial\u2019s charge. Canisters refill it. The storm eats the sky behind you — feed it nothing.', 420, 494,
        '17px ui-monospace, Menlo, monospace', 'rgba(255,247,232,0.85)');
    txt(ctx, 'ENTER — FLY', W / 2, 592, 'bold 26px ui-monospace, Menlo, monospace', '#ffdf6b', 'center');
  }
  function resultsLines(win) {
    const L = [];
    L.push('Final score  ' + Math.floor(G.score));
    L.push('Time  ' + fmtTime(G.runTime) + '   ·   Distance  ' + Math.floor(G.distM) + ' m');
    L.push('Dawn Motes  ' + G.motes + '   ·   Best combo  x' + Math.max(1, G.combo.best));
    L.push('Near misses  ' + G.nearMiss.count + '   ·   Clean gates  ' + G.cleanGates);
    L.push('Spare stamps  ' + G.stamps + ' / 6');
    if (win && G.winBonus) {
      L.push('Hearts left  ' + G.hearts + '  (bonus +' + G.winBonus.hearts + ')');
      L.push('Glow bonus  +' + G.winBonus.glow + '   ·   Time bonus  +' + G.winBonus.time);
    }
    return L;
  }
  function fmtTime(s) {
    const m = Math.floor(s / 60), ss = Math.floor(s % 60);
    return m + ':' + String(ss).padStart(2, '0');
  }
  function drawResultsPanel(title, titleColor, epitaph, lines, alpha) {
    panelBase(alpha != null ? alpha : 0.55);
    txt(ctx, title, W / 2, 196, '900 66px Georgia, serif', titleColor, 'center');
    txt(ctx, epitaph, W / 2, 244, 'italic 21px Georgia, serif', '#fff7e8', 'center');
    txt(ctx, '— THE LAST MAIL, BY THE NUMBERS —', W / 2, 300, 'bold 17px ui-monospace, Menlo, monospace', '#ffd98a', 'center');
    lines.forEach((ln, i) => txt(ctx, ln, W / 2, 340 + i * 33, '21px ui-monospace, Menlo, monospace', '#fff7e8', 'center'));
    if (Math.floor(G.time * 1.6) % 2 === 0 || G.stateT > 1) {
      txt(ctx, 'R — FLY AGAIN', W / 2, 356 + lines.length * 33, 'bold 24px ui-monospace, Menlo, monospace', '#ffdf6b', 'center');
    }
  }
  function drawFailOverlay() {
    const short = Math.max(1, Math.ceil(TOTAL_M - G.distM));
    if (G.failReason === 'storm') {
      drawResultsPanel('THE STORM TOOK THE MAIL', '#ff7a6b',
        'The harbour stays dark tonight — ' + short + ' m short of the light.', resultsLines(false));
    } else {
      drawResultsPanel('THE LANTERN SHATTERED', '#ffb03a',
        'The harbour stays dark tonight — ' + short + ' m short of the light.', resultsLines(false));
    }
  }
  function drawWinOverlay() {
    // the fleet wakes: harbour lights blinking on along the bottom
    for (let i = 0; i < 16; i++) {
      const fx = 60 + i * 78 + mhash(i * 3) * 30;
      const on = Math.sin(G.time * 1.4 + i * 1.7) > -0.2;
      ctx.fillStyle = on ? 'rgba(255,217,138,0.9)' : 'rgba(255,217,138,0.25)';
      ctx.beginPath(); ctx.arc(fx, 688 + mhash(i * 7) * 14, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    drawResultsPanel('THE LIGHT IS LIT.', '#ffe9a8',
      'The beam sweeps on. Below, the fleet lights blink awake — the mail arrived.', resultsLines(true), 0.40);
  }
  function drawPauseOverlay() {
    panelBase(0.6);
    txt(ctx, 'PAUSED', W / 2, 240, '900 60px Georgia, serif', '#fdf3d8', 'center');
    txt(ctx, 'The plane holds its breath between heartbeats.', W / 2, 286, 'italic 20px Georgia, serif', '#fff7e8', 'center');
    txt(ctx, 'P / ENTER — resume      R — restart', W / 2, 348, '21px ui-monospace, Menlo, monospace', '#fff7e8', 'center');
    txt(ctx, 'M — mute      H — how to fly', W / 2, 384, '21px ui-monospace, Menlo, monospace', '#fff7e8', 'center');
    txt(ctx, Math.floor(G.distM) + ' m flown · storm ' + Math.round(G.storm.gapM) + ' m back', W / 2, 436,
        '19px ui-monospace, Menlo, monospace', 'rgba(255,247,232,0.8)', 'center');
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (G.trauma > 0.001) { // trauma^2 shake, as in the turkey engine
      const s = G.trauma * G.trauma;
      ctx.translate((Math.random() * 2 - 1) * 15 * s, (Math.random() * 2 - 1) * 11 * s);
      ctx.translate(W / 2, H / 2);
      ctx.rotate((Math.random() * 2 - 1) * 0.018 * s);
      ctx.translate(-W / 2, -H / 2);
    }
    if (G.state === 'menu' || G.state === 'howto' && G.howtoFrom === 'menu') {
      Plates.draw(ctx, G.scroll, 120);
      Plates.drawLighthouse(ctx, 3900, false, t);
      Storm.draw(ctx, menuStorm, t, 0);
      ctx.save();
      if (plane.invT > 0.2 && G.state === 'play') ctx.globalAlpha = 0.45;
      Plane.draw(ctx, plane, { t, glow01: 0.85, cracks: 0, dashing: false });
      ctx.restore();
    } else {
      Plates.draw(ctx, G.scroll, G.distM);
      if (G.zone === 3 || G.state === 'win') Plates.drawLighthouse(ctx, G.distM, G.state === 'win', shotBeamT !== null ? shotBeamT : t);
      Storm.draw(ctx, G.storm, t, G.zone);
      Hazards.draw(ctx, course, G.scroll, t, G.zone);
      ctx.save();
      if (plane.invT > 0.2 && G.state === 'play' && Math.floor(t * 18) % 2 === 0) ctx.globalAlpha = 0.45;
      Plane.draw(ctx, plane, {
        t, glow01: G.glow.value / 100, cracks: 3 - G.hearts,
        dashing: plane.dashT > 0,
      });
      ctx.restore();
      if (plane.dashT > 0 && Math.random() < 0.7) {
        Particles.emit('streak', PLAYER_X - 70, plane.y + (Math.random() * 40 - 20), 1);
      }
    }
    Particles.draw(ctx);
    if (G.state !== 'menu') Storm.drawRain(ctx, G.storm, t, G.zone);
    ctx.restore();
    applyPost();
    drawPopups();
    if (G.state === 'play' || G.state === 'pause') { drawHUD(); drawBanner(); }
    if (G.state === 'menu') drawMenuOverlay(t);
    if (G.state === 'howto') drawHowto();
    if (G.state === 'pause') drawPauseOverlay();
    if (G.state === 'fail') drawFailOverlay();
    if (G.state === 'win') drawWinOverlay();
  }

  // ---------------- screenshot mode (GDD §13) ----------------
  function setupShot(name) {
    document.title = 'SHOT:' + name;
    const findEnt = (kind, zMin, zMax, pred) => course.hazards.find((e) =>
      e.kind === kind && e.x / PX_PER_M >= zMin && e.x / PX_PER_M < zMax && (!pred || pred(e)));
    if (name === 'menu') {
      G.state = 'menu';
      // G3 re-shoot: phase the plates so no decorative cloud sits in the
      // top-right corner, and bring the menu storm in from its 135 m
      // smudge distance — at 26 m its layered wall mass (the frame-3
      // wall, distant) fills the left ~15% of the cover, as GDD §13.1
      // specs ("storm wall far left"). Shot staging only: menuStorm and
      // this scroll are never used by a live run.
      G.scroll = 1450;
      menuStorm.gapM = 26;
      plane.y = 330;
      render(1.35);
      return;
    }
    if (name === 'gates') {
      // G3 re-shoot: the deck's first Zone 2 gate (229 px gap over a
      // 116 px bottom stub, a plate stack pairing against it) cannot
      // stage as a gate. Pick the Zone 2 gate that can — no other
      // gate/spire inside the staged frame, geometry nearest spec —
      // then apply the minimal staging clamp into the GDD band: a
      // 204 px gap centred at 380 (spires 248 / 208 px, both full).
      // Shot staging only: setupShot never runs in a live game.
      let gate = null, bestScore = Infinity;
      for (const g of course.hazards) {
        if (g.kind !== 'gate') continue;
        const gm = g.x / PX_PER_M;
        if (gm < 1050 || gm >= 2100) continue;
        const clutter = course.hazards.some((o) => o !== g &&
          (o.kind === 'gate' || o.kind === 'spire') &&
          o.x - g.x > -380 && o.x - g.x < 1060);
        if (clutter) continue;
        const score = Math.abs(g.gapH - 205) + Math.abs(g.gapY - 385) / 3;
        if (score < bestScore) { bestScore = score; gate = g; }
      }
      gate = gate || findEnt('gate', 1050, 2100) || findEnt('gate', 0, 4200);
      gate.gapH = 204;
      gate.gapY = 380;
      G.state = 'play';
      G.scroll = Math.max(0, gate.x - PLAYER_X); // gate column on the plane: it sits mid-gap, dashing through
      G.distM = G.scroll / PX_PER_M;
      G.zone = Zones.zoneAt(G.distM);
      plane.y = gate.gapY;
      plane.dashT = 0.3;
      G.glow.value = 64;
      G.combo.streak = 5; G.combo.mult = 3; G.combo.best = 3; G.combo.timer = 2.0;
      G.storm.gapM = 120;
      G.score = 8640; G.hearts = 3;
      G.time = 2.0;
      for (let i = 0; i < 8; i++) Particles.emit('streak', PLAYER_X - 60 - i * 26, plane.y + (i % 3 - 1) * 16, 1);
      Particles.update(0.1);
    } else if (name === 'nearmiss') {
      const hook = findEnt('hook', 2100, 3150, (e) => {
        return course.hazards.some((o) => o.kind === 'soft' && o.sub === 'rain' && o.x > e.x + 200 && o.x < e.x + 820);
      }) || findEnt('hook', 2100, 3150) || findEnt('hook', 0, 4200);
      G.state = 'play';
      G.scroll = Math.max(0, hook.x - 470);
      G.distM = G.scroll / PX_PER_M;
      G.zone = Zones.zoneAt(G.distM);
      plane.y = hook.hookY + 37; // clipping the hook block's underside
      G.glow.value = 24;
      G.storm.gapM = 5; // the wall eats the left fifth of the frame
      G.score = 15230; G.hearts = 2;
      G.time = 3.0;
      popup(G.scroll + PLAYER_X + 30, plane.y - 58, 'CLOSE! +150', '#ff6b9d');
      G.popups[0].life = 99;
    } else if (name === 'win') {
      shotBeamT = 5.5; // beam swung level, raking back across the plane
      G.state = 'win'; G.stateT = 1.2;
      G.distM = TOTAL_M;
      G.scroll = TOTAL_M * PX_PER_M - 700;
      G.zone = 3;
      plane.y = 352;
      G.runTime = 372;
      G.motes = 214; G.cleanGates = 9; G.stamps = 4; G.hearts = 2;
      G.nearMiss.count = 7; G.combo.best = 5;
      G.glow.value = 46;
      G.winBonus = { hearts: 2000, glow: 460, time: 960 };
      G.score = 26940 + 2000 + 460 + 960;
      G.time = 4.2;
      Particles.emit('sparkle', PLAYER_X + 120, plane.y - 30, 26, { spreadX: 170, spreadY: 90 });
      Particles.update(0.2);
    }
    gradeCur = cloneGrade(Zones.LIST[G.zone].grade);
    render(1.35);
  }

  // ---------------- test seam (GDD §14) ----------------
  window.__game = {
    get state() { return G.state; },
    get failReason() { return G.failReason; },
    get distM() { return G.distM; },
    get zone() { return G.zone; },
    get hearts() { return G.hearts; },
    get score() { return G.score; },
    get glow() { return G.glow.value; },
    get gapM() { return G.storm.gapM; },
    get playerY() { return plane.y; },
    get playerVY() { return plane.vy; },
    get runTime() { return G.runTime; },
    get motes() { return G.motes; },
    get stamps() { return G.stamps; },
    get cleanGates() { return G.cleanGates; },
    get nearMisses() { return G.nearMiss.count; },
    get comboBest() { return G.combo.best; },
    get hits() { return G.hitsTaken; },
    get bot() { return BOT; },
    errors,
  };

  // ---------------- boot / main loop ----------------
  if (SHOT) {
    setupShot(SHOT);
    let tries = 0;
    const iv = setInterval(() => { // re-render once fonts/plates settle
      tries++;
      render(1.35);
      if (tries > 6) clearInterval(iv);
    }, 120);
  } else {
    if (AUTOPLAY) { reset(true); AudioFX.setPlaying(true); }
    const SIM_DT = 1 / 120; // fixed timestep, decoupled render (GDD §14)
    let last = performance.now(), acc = 0;
    function frame(nowMs) {
      const dtReal = Math.min(0.05, (nowMs - last) / 1000 || 0.016);
      last = nowMs;
      const t = nowMs / 1000;
      if (Input.take('mute')) AudioFX.toggleMute();
      if (G.state === 'play' && G.hitStop > 0) {
        G.hitStop -= dtReal; // hit-stop: the world freezes, render continues
        render(t);
        requestAnimationFrame(frame);
        return;
      }
      const slowScale = G.slowT > 0 ? NearMiss.SLOW_SCALE : 1;
      if (G.slowT > 0) G.slowT -= dtReal;
      if (G.state === 'menu') updateMenu(dtReal);
      else if (G.state === 'howto') updateHowto(dtReal);
      else if (G.state === 'pause') updatePause(dtReal);
      else if (G.state === 'fail' || G.state === 'win') updateEnd(dtReal);
      else if (G.state === 'play') {
        acc += dtReal * FAST * slowScale;
        let steps = 0;
        while (acc >= SIM_DT && steps < 64) {
          if (AUTOPLAY) driveBot();
          updatePlay(SIM_DT);
          acc -= SIM_DT;
          steps++;
          if (G.state !== 'play') { acc = 0; break; }
        }
        if (steps >= 64) acc = 0;
      }
      Particles.update(dtReal * slowScale * Math.min(FAST, 2));
      G.trauma = Math.max(0, G.trauma - dtReal * 1.7);
      if (G.bannerT > 0) G.bannerT -= dtReal;
      updateGrade(dtReal);
      if (G.state === 'play') {
        AudioFX.setStorm(Storm.presence(G.storm), G.storm.gapM < 60 || G.zone === 2);
        AudioFX.update();
      } else AudioFX.setStorm(0, false);
      render(t);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
})();
