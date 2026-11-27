// zones.js — the four legs of the journey (GDD §5). Each zone changes
// palette + one hazard family + one pressure behaviour; the verbs never
// change. Palettes here drive the plates, the post grade and the HUD rim.
'use strict';
const Zones = (() => {
  const LIST = [
    {
      name: 'SUNFIELD RUN', tod: 'LATE AFTERNOON',
      sub: 'The valley still believes in daylight',
      cruise: 11.0,                       // m/s (GDD §4)
      skyTop: '#f7b733', skyBot: '#fc4a1a',
      far: '#c96f2e', mid: '#8a5a24', near: '#5d4020',
      rim: '#ffd98a', grade: { mul: [255, 246, 224], over: [255, 176, 84], overA: 0.05, vig: 0.16 },
    },
    {
      name: 'BLUE HOUR CLIFFS', tod: 'BLUE HOUR',
      sub: 'The sea takes the light first',
      cruise: 12.0,
      skyTop: '#3a4a7f', skyBot: '#8e6bbf',
      far: '#4a4470', mid: '#37455e', near: '#232f42',
      rim: '#b9a7e8', grade: { mul: [238, 232, 255], over: [120, 96, 190], overA: 0.10, vig: 0.28 },
    },
    {
      name: 'NEON RAIN HARBOUR', tod: 'NIGHT',
      sub: 'Neon on wet stone, cranes asleep standing',
      cruise: 13.0,
      skyTop: '#0b2036', skyBot: '#123a4d',
      far: '#0e2c40', mid: '#0a1f30', near: '#06141f',
      rim: '#37e0c8', grade: { mul: [196, 216, 235], over: [16, 34, 66], overA: 0.14, vig: 0.38 },
    },
    {
      name: 'STORMBREAK', tod: 'PRE-DAWN',
      sub: 'First light, or none at all',
      cruise: 14.0,
      skyTop: '#10141c', skyBot: '#cfd8dc',
      far: '#39424e', mid: '#272f39', near: '#171d24',
      rim: '#cfd8dc', grade: { mul: [226, 233, 238], over: [70, 92, 110], overA: 0.10, vig: 0.34 },
    },
  ];
  function zoneAt(distM) { return clamp(Math.floor(distM / ZONE_M), 0, 3); }
  // 0..1 progress through the current zone (banner / plate crossfade).
  function zoneFrac(distM) { return (distM % ZONE_M) / ZONE_M; }
  return { LIST, zoneAt, zoneFrac };
})();
