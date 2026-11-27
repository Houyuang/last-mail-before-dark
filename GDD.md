# LAST MAIL BEFORE DARK — Game Design Document

**Format:** single offline HTML-canvas game, vanilla JS modules, all art drawn in code over painted backdrop plates, synthesized sound only, zero external assets, playable from `file://`, deterministic.
**Genre translation:** the turkey runner's side-scrolling skeleton (fixed player x, scrolling world, distance journey, pursuer pressure, 3-hit failure, zone banners, narrative fail screen, results win screen) translated to flight: vertical movement, altitude, wind, and a storm front instead of a farmer.
**Target run length:** 5:30–6:45 for a standard player. One full journey, no levels menu.

---

## 1. Premise & Pillars

**Title:** LAST MAIL BEFORE DARK

**One-line premise:** You pilot a canvas mail-plane carrying the valley's last vial of dawnlight 4,200 metres to a blacked-out lighthouse, while a living storm eats the sky behind you.

**Stakes:** if the light arrives, the harbour wakes and the fishing fleet can sail; if the storm catches the plane, the coast stays dark. The finish line is visible from the menu: a dead lighthouse at the end of a 4,200 m route.

**Design pillars**

1. **A journey, not a loop.** Distance is the spine: 0 → 4,200 m, four zones, one destination, one ending. Every system reports back to distance (score, storm gap, zone banners).
2. **The storm is always in the room.** The pursuer is a wall of weather, readable at a glance: a gap meter, a rumbling edge of cloud at the left of the screen, and screen-space rain that thickens as it closes.
3. **Three verbs, one resource, no clutter.** Flap, Dive, Slipstream Dash — paid for by Glow. Nothing else to learn; depth comes from routing, combo streaks, and near misses.
4. **Fair but closing in.** Hazards are telegraphed, the hitbox is forgiving, and the storm rubber-bands within hard limits — but hits, hesitation, and greedy lines all feed the storm.

---

## 2. Core Loop (diagram in words)

```
        ┌──────────────────────────────────────────────────────────────┐
        │                                                              │
        ▼                                                              │
  FLY the gap ──► READ the next hazard line ──► CHAIN Dawn Motes       │
  (Flap / Dive)    (gates, spires, curtains)     (combo ×1–×5 builds)  │
        │                                              │               │
        ▼                                              ▼               │
  DASH through ──► NEAR MISS for bonus ──► STORM GAP shrinks/grows ────┘
  (spend Glow)      (risk = reward)         (hits feed it, clean lines starve it)
        │
        ▼
  ZONE GATE every 1,050 m ──► palette, hazards and pressure escalate
        │
        ▼
  4,200 m: LIGHTHOUSE ──► WIN + results breakdown
  Storm gap hits 0, or 3 hazard cracks at any point ──► FAIL narrative screen
```

Moment-to-moment (5–15 s): pick a line through the next hazard pattern → thread it, ideally clipping close for a near miss → grab the mote arc that rewards that line → decide whether the next pattern is a Dash pattern or a fly pattern → glance at the storm gap before committing.

Session loop: menu → 4 zones → win/fail screen → results → restart in one keypress.

---

## 3. Controls

| Input | Action |
|---|---|
| Hold **W / ↑ / Space** | **Flap** — climb (see §4) |
| Hold **S / ↓** | **Dive** — descend fast, gain forward speed |
| **Shift / J** (tap) | **Slipstream Dash** — burst, costs Glow |
| **P** | Pause |
| **M** | Mute |
| **R** | Restart run (from pause, fail, or win screen) |
| **Enter** | Start / confirm |

No mouse required. No touch controls in v1 (see §13 scope).

---

## 4. Player & Flight Model (numbers)

Canvas: 1280×720 internal. Player x is fixed at 300 px; the world scrolls. Flight lane: y 90–640 px (soft ceiling/floor: hitting either costs nothing but clamps velocity and plays a scrape tick at the floor only).

| Parameter | Value |
|---|---|
| Cruise forward speed | 11.0 m/s (Zone 1) → 12.0 / 13.0 / 14.0 m/s (Zones 2–4) |
| Distance scale | 1 m = 34 px of world scroll |
| Gravity (no input) | +360 px/s² downward; glide terminal fall +215 px/s |
| Flap lift | −560 px/s² while held; climb terminal −195 px/s |
| Dive acceleration | +700 px/s²; dive terminal +335 px/s |
| Dive speed bonus | +28% forward speed while Dive is held and the plane is descending fast (vertical velocity > +120 px/s) |
| Horizontal feel | no direct horizontal control; speed changes come from Dive, Dash, wind, and hazard drag |
| Player hitbox | 46×26 px centred on the fuselage (≈62% of the drawn sprite) — forgiving by design |
| Invulnerability after a hit | 1.2 s (plane flickers, controls stay live) |

**The 3 verbs**

1. **Flap** — the climb verb. Hold to rise; tapped rhythmically it holds altitude against gravity. This is the default state of play.
2. **Dive** — the speed/risk verb. Descending converts altitude into +28% forward speed and is the only way to duck under high hazards (crane hooks, kite lines, lightning masts) without a long climb around them. Diving also steepens mote arcs' value: low lines carry the richest mote chains.
3. **Slipstream Dash** — the escape verb. 0.42 s burst at +65% forward speed, plane becomes ghost-silhouetted and passes through *soft* hazards (rain curtains, smoke plumes, hail bands) unharmed. Does **not** pass solid hazards (spires, masts, hooks, birds). Cost: 30 Glow. Cooldown 0.9 s. A dash that ends inside a solid hazard still collides — the burst is a routing tool, not an i-frame.

**The 1 resource: Glow** (the dawnlight vial's charge)

- Range 0–100, start 80.
- Dash costs 30. No passive drain in Zones 1–2; Zones 3–4 headwind shear drains 1.0/s while above y 220 (high line) — pushing the player to vary altitude instead of camping the ceiling.
- Refill: Glow Canister pickup +22 (see §6). At Glow < 30 the HUD bar pulses amber and the lantern glow radius on the plane shrinks (pure readability cue, no extra penalty).
- Glow is also score currency at the finish: leftover Glow converts at the win screen (§9), so hoarding vs. dashing is a real end-of-run decision.

---

## 5. Zones

Route: 4,200 m total, 4 zones of 1,050 m. A zone banner (name + one-line flavour) shows for 2.2 s at each boundary; the backdrop plates crossfade over 120 m either side of the boundary.

| # | Zone (distance) | Time / palette | Backdrop plates & landmarks | Hazards introduced (cumulative) | Pressure & mood |
|---|---|---|---|---|---|
| 1 | **Sunfield Run** (0–1,050 m) | Late afternoon gold. Sky #f7b733 → #fc4a1a horizon, fields in ochre/olive, cream clouds | Windmills, haystacks, red barns, a river bend at 700 m | Kite lines, chimney smoke (soft), low geese | Storm is a grey smudge far left; warm marimba-pluck music, lazy wind. Tutorial density. |
| 2 | **Blue Hour Cliffs** (1,050–2,100 m) | Dusk violet. Sky #3a4a7f → #8e6bbf, sea below in deep teal | Sea stacks, a lighthouse-less headland, cliff cottages with first lit windows | Rock spires (gate pairs), diving gulls, **gust columns** (wind begins) | Storm wall now visibly tall; music adds a low pulse; first surge warning at 1,900 m. |
| 3 | **Neon Rain Harbour** (2,100–3,150 m) | Night. Sky #0b2036, signage magenta #ff4d8d and cyan #37e0c8, wet reflections | Cranes, container stacks, masts, a lit ferry crossing at 2,700 m | **Rain curtains** (soft, dash-through), crane hooks (high hazard), lightning masts | Rain streaks on screen; storm close enough to flicker lightning inside it; music turns minor, rain noise bed. |
| 4 | **Stormbreak** (3,150–4,200 m) | Pre-dawn charcoal and cyan. Sky #10141c → first pale band #cfd8dc at 3,900 m | Broken drones tangled in wires, the dead lighthouse growing from silhouette (3,600 m) to full frame (4,150 m) | **Hail bands** (soft, wide), storm crows (moving), combined gate patterns | Two scripted storm surges; music strips to heartbeat drum + motif; at 4,200 m the beam ignites — WIN. |

Zone identity rule: each zone changes **palette + one hazard family + one pressure behaviour**. Nothing else changes; the verbs never change.

---

## 6. Pickups

| Pickup | Look | Effect | Placement |
|---|---|---|---|
| **Dawn Mote** | 10 px amber spark with a soft halo | +100 pts × current combo multiplier; advances the combo streak (§8) | Arcs of 4–7 along the intended line of each hazard pattern; richest arcs on low/dive lines |
| **Glow Canister** | Brass vial, cyan liquid, bobbing | +22 Glow (cap 100); +50 pts | 1 per ~180 m, placed *off* the mote line about half the time — a routing choice, not a freebie |
| **Spare Stamp** | Cream envelope, red border | Collectible count only; +250 pts; shown on results screen | 6 total per run, one or two per zone, deliberately awkward lines (high over a spire, inside a gust column) |

Pickup magnet: motes and canisters within 26 px of the hitbox are collected (forgiving); stamps require a true touch.

---

## 7. Hazards & the Pressure System

### 7.1 Hazard catalogue

| Hazard | Type | Behaviour | Telegraph |
|---|---|---|---|
| Kite line | Solid, thin diagonal | Static; the kite bobs ±14 px on a 2.4 s sine | Kite visible 300 px before the line reaches the player |
| Chimney smoke | Soft | Column rising 160 px, drifting right; contact = drag (see §7.3), no crack | Chimney + first puff on screen well ahead |
| Low geese | Solid, moving | Flock of 3, flies right→left at 3 m/s relative, gentle sine | Honk SFX at spawn, enters from top-right |
| Rock spire pair | Solid, static | Top and bottom spires leaving a 190–230 px gap (Zone 2), 170–200 px (Zone 4) | Silhouette against sky from spawn |
| Diving gull | Solid, moving | Perches, then dives diagonally at the player's altitude band once within 420 px | Perched gull + a 0.5 s wing-flare before diving |
| Gust column | Field | 120 px wide column: upward +240 px/s² (up-gust) or downward (down-gust); bends mote arcs | Leaf/debris particles streaming inside the column, direction = gust direction |
| Rain curtain | Soft, wide | 90–140 px band; contact = heavy drag + screen rain burst | Visible from spawn; darker band with streaks |
| Crane hook | Solid, high | Hook + cable hanging from top of lane to y 180–300, sways ±10 px | Crane jib enters frame first |
| Lightning mast | Solid + timed | Mast is solid; every 3.6 s it arcs lightning to the next mast for 0.5 s — the arc is solid while live | Mast tip glows 0.6 s before each arc |
| Hail band | Soft, wide | 160–220 px band, heavier drag than rain, rattling SFX | Grey-white band, audible before arrival |
| Storm crow | Solid, moving | Crosses the lane diagonally at 5 m/s relative, one caw | Caw at spawn from the storm side |

### 7.2 Spawn & difficulty curve

Patterns, not random scatter: the generator deals from a pattern deck (single hazard / gate pair / slalom triple / pickup-line-with-bite / breather). A **breather** (motes only) is guaranteed after every 3rd pattern and after every zone gate.

| | Zone 1 | Zone 2 | Zone 3 | Zone 4 |
|---|---|---|---|---|
| Patterns per 100 m | 2.2 | 3.0 | 3.8 | 4.6 |
| Min horizontal gap between patterns | 150 m→*px-equivalent spacing: patterns are spaced 340–460 px apart in Z1, tightening to 260–340 px in Z4* | | | |
| Moving hazards share | 15% | 30% | 40% | 55% |
| Gate gap (spire pairs) | — | 190–230 px | 180–210 px | 170–200 px |
| Soft-hazard drag zones | smoke only | smoke | + rain | + hail |

Fairness rules (hard): no pattern may require both a full climb and a full dive within 120 px; every gate gap ≥ 170 px; a dash-length (0.42 s at dash speed ≈ 260 px) always fits between a soft hazard's exit and the next solid hazard's entry.

### 7.3 The Storm (antagonist / pressure system)

The storm is a wall of cloud occupying the left screen edge; its **gap** is measured in metres between the storm front and the plane.

- Start gap: 140 m. The storm's base speed is the player's cruise speed −0.5 m/s in Zone 1, −0.2 in Zone 2, exactly cruise in Zone 3, cruise +0.2 in Zone 4 — it only gains ground through player mistakes and scripted surges.
- **Rubber band (bounded):** if gap > 180 m, storm speed +4% until gap ≤ 180. If gap < 45 m, storm speed −6% until gap ≥ 55. It can never be fully outrun and never cheap-kills from behind a clean run.
- **Feeding the storm:** hazard crack = gap −18 m instantly (knockback shove). Soft-hazard contact (smoke/rain/hail, un-dashed) = drag: player forward speed −35% while inside, which lets the storm close naturally. Clean gate pass (through a spire pair untouched) = gap +4 m ("tailwind off the cliffs").
- **Surges (scripted):** at 1,900 m, 3,450 m and 3,900 m: 1.1 s warning (rumble + the wall flashes with lightning), then the storm closes 12 m over 3 s unless the player dashes at least once during the surge (a dash "punches through the gust front" and cancels the remaining closure).
- **Catch:** gap ≤ 0 = the storm swallows the plane → FAIL screen (§10), regardless of remaining hearts. The last 25 m of gap are signalled by rain on the lens, a rising rumble, and the storm's cloud fingers entering the play lane.

### 7.4 Failure model

- **3 Lantern Glass hearts.** A solid-hazard collision = 1 crack: screen shake, crack decal on the lantern, knockback (gap −18 m), 1.2 s invulnerability. Third crack = the lantern shatters → FAIL screen (storm catch not required).
- Soft hazards never crack; they drag (and thereby feed the storm).
- Floor/ceiling contact never cracks.

---

## 8. Combo & Near-Miss Systems (adapted from turkey v2)

**Combo streaks.** Collecting a Dawn Mote starts a 2.5 s streak window; each further mote refreshes it and every 2 motes raise the multiplier: ×1 → ×2 → ×3 → ×4 → ×5 (cap). Motes score 100 × multiplier. Taking a crack or letting the window lapse resets to ×1; a lapse at ×3+ plays a "STREAK LOST" float text. HUD shows the multiplier and a draining gold bar.

**Near misses.** Passing within 26 px of a solid hazard's hitbox (or a crow/gull) without colliding, once per hazard, triggers: **"CLOSE! +150"**, a 0.22 s slow-motion beat (0.35× time scale), and a brush SFX. Counted for the results screen. Dashing past counts; being invulnerable from a recent hit does not.

**Clean gates.** Passing a spire pair untouched: +150 pts and storm gap +4 m. Shown as a small "CLEAN" tick, no slow-mo (flow first).

---

## 9. Scoring

```
score = distance flown (1 pt per metre, max 4,200)
      + motes: 100 × combo multiplier each
      + canisters: 50 each
      + clean gates: 150 each
      + near misses: 150 each
      + spare stamps: 250 each
      + zone completions: 1,000 × zones finished (4 max)
WIN bonuses (win screen only):
      + hearts remaining × 1,000
      + Glow remaining × 10
      + time bonus: max(0, 420 − run seconds) × 20
```

Typical totals: a surviving standard run ≈ 28,000–38,000; a clean, greedy run ≈ 45,000+.

**Results breakdown (win and fail screens both show it):** Final score · Time · Distance (fail screen leads with "312 m short of the light") · Dawn Motes · Best combo · Near misses · Clean gates · Spare stamps · Hearts left (win only).

---

## 10. Screens

1. **Menu / cover** — title, the plane in profile with lantern lit, dead lighthouse right, storm wall far left, route ribbon "4,200 m to first light", *Enter to fly*, controls footnote. This is screenshot 1.
2. **How-to overlay** (first run, dismiss with Enter, re-openable from pause) — three verb icons + Glow bar, one line each.
3. **Gameplay HUD** — see §11.
4. **Zone banner** — 2.2 s, non-blocking.
5. **Pause** — resume / restart / mute / how-to.
6. **FAIL — narrative screen.** Two variants, same layout: storm catch → **"THE STORM TOOK THE MAIL"** over the plane silhouette tumbling into cloud, dawnlight vial dimming; third crack → **"THE LANTERN SHATTERED"** over the plane gliding down dark. Both carry the one-line epitaph ("The harbour stays dark tonight — 312 m short of the light.") and the full results breakdown. *R to fly again.*
7. **WIN — "THE LIGHT IS LIT."** The lighthouse beam sweeps on, the plane crosses it in silhouette, fleet lights blink on below; results breakdown panel with win bonuses itemised. *R to fly again.*

---

## 11. Art Direction & HUD

**Silhouette readability first.** The plane is a warm amber biplane (cream upper wing, brass lantern under the fuselage, red tail) with a 4 px near-black outline — the only warm object in Zones 3–4. Hazards are dark silhouettes with a 2 px zone-coloured rim light (violet in Z2, cyan in Z3, pale grey in Z4). Pickups glow (amber motes, cyan canisters) and are the only saturated small objects. Background plates sit at ≤40% contrast in the flight lane; detail lives above y 90 and below y 640.

**Parallax:** 3 plate layers (far sky/landmarks 0.25×, mid 0.55×, near silhouettes 0.85×) + the gameplay layer. Plates crossfade between zones over 120 m.

**Juice (feel budget, all cheap):** hitstop 60 ms on a crack; trauma-based screen shake (crack 0.5, near miss 0.15, surge warning rumble 0.2 sustained); dash speed-lines + FOV-style plate stretch (scale mid layer 1.03× for 0.2 s); mote collect = 6-particle spark burst; combo-up = pitch-rising chime + HUD pop; zone gate = banner + a ring pulse from the plane.

**HUD layout (1280×720, all text with 3 px dark outline, min font 20 px):**

- **Top-left:** distance bar — route line with 4 zone ticks and a lighthouse icon; plane marker moves along it; metres remaining under it.
- **Top-centre:** zone name + time-of-day label (small, fades after banner).
- **Top-right:** score; beneath it combo multiplier + streak bar when active.
- **Bottom-left:** 3 lantern-glass hearts; beside them the **storm gap meter** — a horizontal bar with a storm-face icon that slides toward a plane icon, metres labelled, pulses red under 45 m.
- **Bottom-right:** **Glow bar** (cyan) with dash-cost notch at 30; "DASH READY / NO GLOW" micro-label.
- **Right edge:** thin altitude ribbon with the plane's altitude tick and gate-gap hints when a spire pair is on screen (the pair's gap is highlighted on the ribbon).

Nothing else on screen. Every HUD element must be legible in the screenshot contact sheet at thumbnail size — that is an acceptance criterion, not a hope.

---

## 12. Sound (all synthesized, no files)

**Music mood per zone** (one looping generative bed, instruments swapped per zone): Z1 warm marimba plucks + soft wind; Z2 adds low pulse bass, plucks turn to piano; Z3 minor-key plucks, rain-noise bed, distant foghorn every 16 s; Z4 strips to heartbeat drum + the Z1 motif on a lone whistle as the lighthouse nears.

**SFX event list** (event → synth character):

| Event | Sound |
|---|---|
| Flap (per 0.28 s while held) | soft canvas *whump*, pitch falls as climb terminal nears |
| Dive engage | descending whistle, gain tied to dive speed |
| Dash | airy whoosh + paper tear edge |
| Mote collect | sine chime, pitch rises with combo tier (×1 C4 … ×5 C5) |
| Canister | low *glug* + cap clink |
| Stamp | paper *thwip* + sparkle |
| Near miss | brush swish + tiny high tick |
| Clean gate | two-note tailwind chime |
| Crack (hit) | glass crack + thud; third crack = shatter cascade |
| Streak lost | deflating two-note fall |
| Zone gate | warm brass-ish swell (sawtooth through lowpass) |
| Surge warning | sub rumble swell + lightning crackle |
| Storm proximity | continuous rumble loop, gain ∝ 1/gap; rain patter from gap < 60 m |
| Fail | motif collapses downward, vial dim = fading sine |
| Win | beam *hum* rising + arpeggio in the Z1 motif's key |
| UI | click / confirm blip |

---

## 13. The 4-Screenshot Plan (judge-facing)

The contact sheet must tell the whole arc at thumbnail size:

1. **Menu/cover** — title LAST MAIL BEFORE DARK, lit plane, dead lighthouse, storm wall, route ribbon "4,200 m to first light", controls footnote. Sells premise + destination in one frame.
2. **Core action — Zone 2 cliffs** — plane mid-dash through a spire gate, mote arc curving through the gap, combo ×3 and streak bar live, storm gap meter at ~120 m, hearts full. Sells verbs + systems, HUD fully readable.
3. **Escalation — Zone 3 Neon Rain Harbour** — plane clipping a crane hook with "CLOSE! +150" floating, rain curtain ahead, Glow bar low and pulsing, storm wall visibly eating the left fifth of the frame with lightning inside it. Sells pressure + risk/reward.
4. **Win + results — Stormbreak** — lighthouse beam lit and sweeping, plane silhouetted crossing the beam, "THE LIGHT IS LIT." with the itemised results breakdown (score, time, motes, best combo ×5, near misses, stamps). Sells completeness: the loop closes.

Shots are rendered by the game itself at scripted moments (deterministic seeds), 1280×720 JPEG ≤256 KiB each. The FAIL screen is described in §10 and reachable in play; the sheet spends its narrative slot on the win because the results breakdown is the stronger completeness proof.

---

## 14. Bot-Testability Note

A standard-player bot must be able to play this game from the same inputs a human has:

- **Reads:** player y / vertical velocity, Glow, storm gap, hearts; the next hazard's type, y-extent and x-distance; mote arc positions. (Exposed via the game's deterministic state snapshot — the same seam the turkey engine's test tooling used.)
- **Policy:** PD controller on altitude toward the centre of the next gate/gap; target mote arcs only when the detour is < 60 px vertical; dash when a soft hazard is within 150 px and Glow ≥ 30, or when storm gap < 35 m and a surge is active; never dash into a solid hazard's x-window.
- **Determinism:** fixed timestep (120 Hz sim, decoupled render), seeded pattern deck — the same seed produces the same run, so bot results are comparable across builds.
- **Acceptance bands (10 standard-bot runs, mixed seeds):** ≥1 win, ≥6 runs reaching Zone 3, ≥3 reaching Zone 4, 0 console errors in godmode full-run, and every losing run ends in a legitimate catch or third crack (no soft-locks, no unkillable states). A fresh-player bot (no dash, centre-seeking only) must reliably die — the storm is real.

---

## 15. Scope — What Ships Tonight (v1) vs. What Is Cut

**v1 (buildable in ~2.5 hours by one programmer also wearing the art/sound hats, by translating the turkey runner's engine shape — fixed-x scroller, state machine, plates, pattern spawner, pursuer meter, combo/near-miss systems — to altitude and wind):**

- Full 4,200 m route, 4 zones as palette/plate/hazard-mix variants on one engine.
- Flap / Dive / Dash + Glow exactly as specced; combo streaks and near misses as specced.
- 11 hazard types reduced to **6 shipped behaviours**: static solid (kite/spire/mast skins), moving crosser (geese/gull/crow skins), soft drag band (smoke/rain/hail skins), gust column, hanging hook, timed lightning arc — skins carry the zone variety, behaviours stay at 6.
- Storm pressure with rubber band, drag feeding, and 3 scripted surges.
- 3 pickups, 3 hearts, menu / how-to / pause / fail (both variants) / win + results.
- Synthesized SFX for the 16 listed events; one music bed with per-zone instrument swaps.
- 4 scripted screenshots per §13; bot smoke + standard-bot runs per §14.

**Explicitly cut (not in v1, not implied):**

- No boss fight with the storm; the storm is a system, never a character with phases.
- No upgrades, meta-progression, currency, or unlocks between runs.
- No branching routes or altitude-layer worlds; one lane, one route.
- No endless mode; the journey ends at 4,200 m.
- No dynamic weather simulation — wind is scripted gust columns and surges only.
- No touch/mobile controls, no gamepad remapping UI, no localisation.
- No animated cutscenes — fail/win screens are composed stills with light animation (beam sweep, tumbling silhouette).
- No multiplayer, leaderboards, or network anything (the file is fully offline).
- No level editor, no photo mode.

**Known v1 risk, accepted:** zone variety rests on plates, palettes, and hazard skins over 6 behaviours. If the game reads repetitive, the fix is a v2 behaviour (moving gate, wind tunnel), not more skins — noted now so it isn't relitigated mid-build.
