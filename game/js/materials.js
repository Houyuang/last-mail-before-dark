// materials.js — shared constants, math helpers, the seeded RNG, and ONE
// unified shading model for the whole game (fixed light from the UPPER
// RIGHT, as in the turkey engine): every material is data — base / shade /
// light / optional emissive — and the Shade helpers apply it so no drawn
// object is ever a flat fill.
'use strict';

// World constants (GDD §4, §5, §11).
const W = 1280, H = 720;
const LANE_TOP = 90, LANE_BOT = 640;      // flight lane, px
const PLAYER_X = 300;                     // the plane's fixed screen x
const PX_PER_M = 34;                      // 1 m = 34 px of world scroll
const TOTAL_M = 4200, ZONE_M = 1050;      // 4 zones of 1,050 m

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
// Deterministic 0..1 hash of an integer — layout glitter that must not
// depend on Math.random (same seed -> same run, GDD §14).
const mhash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// Seeded PRNG for course generation.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAT = {
  planeBody: { base: '#e8a33d', shade: '#b97a24', light: '#ffd98a' },  // warm amber fuselage
  planeWing: { base: '#f3e5c3', shade: '#cdb488', light: '#fff6dd' },  // cream wings
  planeTail: { base: '#c23b2a', shade: '#93271a', light: '#e86a52' },  // red tail
  brass:     { base: '#c99635', shade: '#96691c', light: '#f2cd7e' },  // lantern brass
  rock:      { base: '#5a5f73', shade: '#373b4d', light: '#8b91a9' },  // spires / stacks
  rockSea:   { base: '#46586b', shade: '#2b3a4a', light: '#71879c' },
  ironDark:  { base: '#2b303d', shade: '#171a21', light: '#4a5265' },  // cranes, masts, hooks
  wood:      { base: '#8a6844', shade: '#654a2c', light: '#ab8757' },
  kiteRed:   { base: '#d94f30', shade: '#b23a20', light: '#f07850' },
  birdDark:  { base: '#23262e', shade: '#14161b', light: '#454b59' },  // geese / gulls / crows
  cloudDark: { base: '#3a4152', shade: '#232833', light: '#59637c' },  // the storm
  cloudLite: { base: '#6a748c', shade: '#49536a', light: '#98a4bd' },
};

const Shade = (() => {
  // Elliptical three-tone: base fill, shade mass lower-left, light mass
  // upper-right (soft, alpha), then a crisp rim arc on the upper-right edge.
  function ellipse3(ctx, x, y, rx, ry, mat, rot) {
    rot = rot || 0;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fillStyle = mat.base; ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.clip();
    ctx.beginPath(); ctx.ellipse(x - rx * 0.38, y + ry * 0.42, rx * 0.95, ry * 0.95, rot, 0, Math.PI * 2);
    ctx.fillStyle = mat.shade; ctx.globalAlpha = 0.55; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + rx * 0.42, y - ry * 0.45, rx * 0.8, ry * 0.8, rot, 0, Math.PI * 2);
    ctx.fillStyle = mat.light; ctx.globalAlpha = 0.5; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, -0.9, 0.7);
    ctx.strokeStyle = mat.light; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.8; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Rectangular three-tone with the same light logic.
  function rect3(ctx, x, y, w, h, mat) {
    ctx.fillStyle = mat.base; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = mat.shade; ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + h * 0.55, w, h * 0.45);
    ctx.fillRect(x, y, w * 0.3, h);
    ctx.fillStyle = mat.light; ctx.globalAlpha = 0.55;
    ctx.fillRect(x + w * 0.62, y, w * 0.38, h * 0.4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = mat.light; ctx.fillRect(x + w - 2, y, 2, h * 0.5);
  }
  return { ellipse3, rect3 };
})();

// HUD / overlay text with the GDD's 3 px dark outline (§11).
function txt(ctx, str, x, y, font, color, align) {
  ctx.font = font;
  ctx.textAlign = align || 'left';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8,6,10,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
}
