// audio.js — WebAudio synthesized sound, no audio assets (GDD §12).
// The 16 SFX events from the GDD's table, a generative music bed whose
// instruments swap per zone, and two continuous loops (storm rumble,
// rain patter) whose gains main.js steers by storm presence. Guarded:
// silent until first user gesture, silent forever if anything fails.
'use strict';
const AudioFX = (() => {
  let ctx = null, master = null, muted = false;
  let rumbleGain = null, patterGain = null, windGain = null;
  let zone = 0, musicOn = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      startLoops();
      return true;
    } catch (e) { return false; }
  }
  window.addEventListener('keydown', ensure, { once: true });
  window.addEventListener('mousedown', ensure, { once: true });

  function noiseBuffer(seconds) {
    const len = Math.max(1, (seconds * ctx.sampleRate) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function loopNoise(filterType, freq, gainNode) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.3); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
    src.connect(f); f.connect(gainNode); gainNode.connect(master);
    src.start();
  }
  function startLoops() {
    try {
      rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
      loopNoise('lowpass', 220, rumbleGain);                    // storm rumble
      patterGain = ctx.createGain(); patterGain.gain.value = 0;
      loopNoise('bandpass', 1900, patterGain);                  // rain patter
      windGain = ctx.createGain(); windGain.gain.value = 0.012;
      loopNoise('bandpass', 480, windGain);                     // lazy wind bed
    } catch (e) { /* loops are garnish */ }
  }

  function vary() { return 0.96 + Math.random() * 0.08; }
  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(24, freq * vary()), t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), t0 + dur);
      g.gain.setValueAtTime(gain || 0.04, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { /* never break the game for sound */ }
  }
  function noise(dur, gain, freq, type, delay) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + (delay || 0);
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur);
      const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq || 900;
      const g = ctx.createGain(); g.gain.value = gain || 0.08;
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }
  const NOTE = (semi) => 261.63 * Math.pow(2, semi / 12); // C4 = 0

  // ---------------- the 16 SFX events (GDD §12) ----------------
  function flap(climbRatio) { // canvas whump, pitch falls near climb terminal
    const f = 170 - clamp(climbRatio || 0, 0, 1) * 55;
    tone(f, 0.09, 'triangle', 0.05, f * 0.6);
    noise(0.07, 0.03, 520);
  }
  function dive() { tone(880, 0.38, 'sine', 0.035, 290); } // descending whistle
  function dash() { noise(0.22, 0.08, 1700, 'bandpass'); tone(240, 0.18, 'sawtooth', 0.018, 560); noise(0.1, 0.05, 3200, 'highpass', 0.03); }
  function mote(mult) { // chime climbs with combo tier: x1 C4 .. x5 C5
    const f = NOTE((mult - 1) * 3);
    tone(f, 0.14, 'sine', 0.045);
    tone(f * 2, 0.1, 'sine', 0.016, null, 0.02);
  }
  function canister() { tone(300, 0.16, 'sine', 0.05, 92); tone(2350, 0.05, 'square', 0.02, null, 0.09); }
  function stamp() { noise(0.08, 0.06, 2400, 'bandpass'); tone(NOTE(19), 0.12, 'sine', 0.03, null, 0.05); tone(NOTE(24), 0.14, 'sine', 0.024, null, 0.1); }
  function nearMiss() { noise(0.13, 0.055, 2800, 'highpass'); tone(1850, 0.035, 'square', 0.02); }
  function cleanGate() { tone(NOTE(16), 0.12, 'sine', 0.04); tone(NOTE(21), 0.18, 'sine', 0.04, null, 0.07); }
  function crack(final) {
    noise(0.09, 0.11, 3400, 'bandpass');            // glass crack
    tone(130, 0.16, 'sine', 0.08, 48);              // thud
    if (final) {                                     // shatter cascade
      for (let i = 0; i < 5; i++) tone(2100 - i * 260, 0.12, 'square', 0.026, null, 0.06 + i * 0.07);
      noise(0.4, 0.07, 2600, 'bandpass', 0.05);
    }
  }
  function streakLost() { tone(420, 0.13, 'triangle', 0.045, 300); tone(300, 0.2, 'triangle', 0.04, 190, 0.11); }
  function zoneGate() { // warm brass-ish swell: saws through an opening lowpass
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime;
      for (const f of [196, 294]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = f;
        fl.type = 'lowpass'; fl.frequency.setValueAtTime(300, t0);
        fl.frequency.exponentialRampToValueAtTime(1600, t0 + 0.4);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
        o.connect(fl); fl.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + 0.7);
      }
    } catch (e) { /* ignore */ }
  }
  function surgeWarn() { // sub rumble swell + lightning crackle
    tone(46, 1.1, 'sine', 0.12, 38);
    for (let i = 0; i < 4; i++) noise(0.05, 0.03, 3600, 'highpass', 0.15 + i * 0.22);
  }
  function fail() { // the motif collapses; the vial dims (fading sine)
    [7, 4, 0, -5].forEach((s, i) => tone(NOTE(s), 0.3, 'triangle', 0.05, null, i * 0.17));
    tone(520, 1.4, 'sine', 0.03, 40, 0.2);
  }
  function win() { // beam hum rising + the Z1 motif's arpeggio
    tone(82, 1.3, 'sawtooth', 0.03, 164);
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(NOTE(s), 0.22, 'sine', 0.04, null, 0.15 + i * 0.1));
  }
  function ui() { tone(1250, 0.035, 'square', 0.022); }
  function confirm() { tone(880, 0.07, 'sine', 0.035); tone(1320, 0.1, 'sine', 0.03, null, 0.06); }

  // ---------------- continuous loops, steered per frame ----------------
  // presence: 0..1 storm closeness; raining: patter audible (gap < 60 or
  // the harbour's own weather).
  function setStorm(presence, raining) {
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      if (rumbleGain) rumbleGain.gain.setTargetAtTime(presence * 0.20, t, 0.12);
      if (patterGain) patterGain.gain.setTargetAtTime(raining ? 0.035 + presence * 0.03 : 0, t, 0.2);
    } catch (e) { /* ignore */ }
  }

  // ---------------- generative music bed (GDD §12) ----------------
  // One 16-step loop; instruments swap per zone. Z1 marimba plucks, Z2
  // piano + low pulse, Z3 minor + foghorn, Z4 heartbeat + lone whistle.
  const MOTIF = [12, -1, 16, 19, 16, -1, 21, 19, 16, -1, 12, 16, 9, -1, 7, -1]; // semis over C4
  const MOTIF_MINOR = [9, -1, 12, 16, 12, -1, 19, 16, 12, -1, 9, 12, 7, -1, 4, -1];
  const BASS = [-24, -1, -1, -1, -19, -1, -1, -1, -17, -1, -1, -1, -19, -1, -1, -1];
  const STEP = 0.24;
  let stepIdx = 0, nextStepAt = 0, foghornAt = 0, heartAt = 0;

  function pluck(freq, t0, type, gain, dur) {
    try {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }
  function scheduleStep(i, t0) {
    const minor = zone === 2;
    const motif = minor ? MOTIF_MINOR : MOTIF;
    if (zone === 3) { // Stormbreak: heartbeat + a lone whistle, sparse
      if (i === 0 || i === 8) {
        const s = MOTIF[i === 0 ? 0 : 4];
        if (s >= 0) pluck(NOTE(s), t0, 'sine', 0.028, 0.7);
      }
      return;
    }
    const m = motif[i];
    if (m >= 0) {
      if (zone === 0) { pluck(NOTE(m), t0, 'triangle', 0.05, 0.22); pluck(NOTE(m) / 2, t0, 'sine', 0.02, 0.2); }
      else if (zone === 1) { pluck(NOTE(m), t0, 'triangle', 0.045, 0.34); pluck(NOTE(m) * 2, t0, 'sine', 0.008, 0.2); }
      else { pluck(NOTE(m), t0, 'triangle', 0.04, 0.3); } // harbour minor plucks
    }
    if (zone >= 1) {
      const b = BASS[i];
      if (b !== -1 && b != null && BASS[i] !== -1 && i % 4 === 0) pluck(NOTE(BASS[i]), t0, 'sine', 0.05, 0.5);
    }
  }
  function update() { // called every frame from main; schedules ahead
    if (!ctx || muted || !musicOn) return;
    try {
      const ahead = ctx.currentTime + 0.18;
      if (nextStepAt < ctx.currentTime) { nextStepAt = ctx.currentTime + 0.05; stepIdx = 0; }
      while (nextStepAt < ahead) {
        scheduleStep(stepIdx, nextStepAt);
        stepIdx = (stepIdx + 1) % 16;
        nextStepAt += STEP;
      }
      if (zone === 3) { /* (zone index 3 handled above; foghorn is zone 2 harbour) */ }
      if (zone === 2 && ctx.currentTime > foghornAt) { // distant foghorn every ~16 s
        foghornAt = ctx.currentTime + 16;
        tone(98, 1.4, 'sawtooth', 0.016, 92);
        tone(147, 1.4, 'sawtooth', 0.010, 140, 0.05);
      }
      if (zone === 3 && ctx.currentTime > heartAt) { // heartbeat drum
        heartAt = ctx.currentTime + 0.92;
        tone(88, 0.16, 'sine', 0.085, 40);
        tone(80, 0.13, 'sine', 0.06, 38, 0.19);
      }
      if (windGain) windGain.gain.setTargetAtTime(zone === 0 ? 0.012 : 0.006, ctx.currentTime, 0.4);
    } catch (e) { /* ignore */ }
  }

  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    get muted() { return muted; },
    setZone(z) { zone = z; },
    setPlaying(v) { musicOn = !!v; },
    setStorm, update,
    flap, dive, dash, mote, canister, stamp, nearMiss, cleanGate, crack,
    streakLost, zoneGate, surgeWarn, fail, win, ui, confirm,
  };
})();
