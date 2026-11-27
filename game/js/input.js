// input.js — keyboard + mouse state for the three flight verbs, plus a
// programmatic API so the autoplay drivers (smoke suite, GDD §14) fly
// through exactly the same code paths as a human at the keys.
//
//   Flap  hold  W / ArrowUp / Space (mouse hold too)
//   Dive  hold  S / ArrowDown
//   Dash  tap   Shift / J
//   P pause · M mute · R restart · Enter confirm
'use strict';
const Input = (() => {
  const held = Object.create(null);
  let dashPressedAt = -Infinity;
  const edge = { pause: false, mute: false, restart: false, confirm: false, howto: false, any: false };

  function now() { return performance.now() / 1000; }
  function fire(name) { edge[name] = true; edge.any = true; }
  function pressDash() { dashPressedAt = now(); edge.any = true; }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) { held[e.code] = true; return; }
    held[e.code] = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyJ') pressDash();
    if (e.code === 'KeyP') fire('pause');
    if (e.code === 'KeyM') fire('mute');
    if (e.code === 'KeyR') fire('restart');
    if (e.code === 'KeyH') fire('howto');
    if (e.code === 'Enter') fire('confirm');
    edge.any = true;
  });
  window.addEventListener('keyup', (e) => { held[e.code] = false; });
  window.addEventListener('mousedown', () => { held['Mouse'] = true; edge.any = true; });
  window.addEventListener('mouseup', () => { held['Mouse'] = false; });
  window.addEventListener('blur', () => { for (const k in held) held[k] = false; });

  return {
    get flap() { return !!held['KeyW'] || !!held['ArrowUp'] || !!held['Space'] || !!held['Mouse']; },
    get dive() { return !!held['KeyS'] || !!held['ArrowDown']; },
    get dashPressedAt() { return dashPressedAt; },
    consumeDashPress() { dashPressedAt = -Infinity; },
    // one-shot edge flags, consumed by the game loop
    take(name) { const v = !!edge[name]; edge[name] = false; return v; },
    // programmatic API (bots / tests) — same paths as real keys
    setFlap(v) { held['KeyW'] = !!v; },
    setDive(v) { held['KeyS'] = !!v; },
    pressDash, fire,
  };
})();
