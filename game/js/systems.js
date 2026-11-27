// systems.js — the scoring & resource systems (GDD §4, §8), one small
// state machine per feature, driven by main.js:
//
//   Combo     Dawn Mote streaks: a 2.5 s window, every 2 motes raise the
//             multiplier x1..x5; a crack or a lapse resets it.
//   NearMiss  skimming a solid hazard within 26 px pays +150 and buys a
//             0.22 s beat of 0.35x slow motion (the per-hazard arming
//             lives in hazards.js; this holds the constants + count).
//   Glow      the dawnlight vial's charge: dash costs 30, canisters
//             refill +22, high lines in Zones 3-4 bleed 1/s to shear.
'use strict';

// ================= COMBO (GDD §8) =================
const Combo = (() => {
  const WINDOW = 2.5;
  const MAX_MULT = 5;
  const MOTES_PER_STEP = 2;

  function create() { return { streak: 0, mult: 1, timer: 0, best: 1 }; }
  // A mote was collected: extend the streak, return the multiplier this
  // mote scores at (the streak AFTER this mote counts, as in turkey v2).
  function onMote(c) {
    c.streak += 1;
    c.timer = WINDOW;
    c.mult = Math.min(MAX_MULT, 1 + Math.floor(c.streak / MOTES_PER_STEP));
    if (c.mult > c.best) c.best = c.mult;
    return c.mult;
  }
  function onDamage(c) { c.streak = 0; c.mult = 1; c.timer = 0; }
  // Returns true on the frame a streak of x3+ lapses (main plays the
  // STREAK LOST float + deflating sfx).
  function update(c, dt) {
    if (c.timer <= 0) return false;
    c.timer -= dt;
    if (c.timer <= 0) {
      const lost = c.mult >= 3;
      c.streak = 0; c.mult = 1; c.timer = 0;
      return lost;
    }
    return false;
  }
  function frac(c) { return c.timer > 0 ? c.timer / WINDOW : 0; }
  return { create, onMote, onDamage, update, frac, WINDOW, MAX_MULT };
})();

// ================= NEAR MISS (GDD §8) =================
const NearMiss = (() => {
  const RANGE = 26;          // px from a solid hazard's hitbox
  const POINTS = 150;
  const SLOW_SCALE = 0.35;
  const SLOW_TIME = 0.22;
  function create() { return { count: 0 }; }
  return { create, RANGE, POINTS, SLOW_SCALE, SLOW_TIME };
})();

// ================= GLOW (GDD §4) =================
const Glow = (() => {
  const MAX = 100, START = 80;
  const DASH_COST = 30;
  const CANISTER = 22;
  const SHEAR_DRAIN = 1.0;   // per second, Zones 3-4, above y 220

  function create() { return { value: START }; }
  function add(g, v) { g.value = clamp(g.value + v, 0, MAX); }
  function canDash(g) { return g.value >= DASH_COST; }
  function spendDash(g) { if (!canDash(g)) return false; g.value -= DASH_COST; return true; }
  // Headwind shear: camping the ceiling in the late zones bleeds Glow.
  function update(g, dt, zone, y) {
    if (zone >= 2 && y < 220) g.value = Math.max(0, g.value - SHEAR_DRAIN * dt);
  }
  return { create, add, canDash, spendDash, update, MAX, START, DASH_COST, CANISTER };
})();
