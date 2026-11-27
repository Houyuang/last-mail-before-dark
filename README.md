[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Houyuang/last-mail-before-dark/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Houyuang/last-mail-before-dark/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

# LAST MAIL BEFORE DARK

A 2D canvas flight game made for the [make.fun](https://make.fun/bounty/best-flight-game-20261126-0057) best flight game bounty. You pilot a canvas mail-plane carrying the valley's last vial of dawnlight 4,200 metres to a blacked-out lighthouse, while a living storm eats the sky behind you. The run crosses four zones that shift as you fly: Sunfield Run in late-afternoon gold, Blue Hour Cliffs at dusk, Neon Rain Harbour at night, and Stormbreak before dawn — where the lighthouse waits, dark.

## Controls

- **Flap:** hold W / Space to climb against gravity
- **Dive:** hold S — descend fast and convert altitude into +28% forward speed
- **Slipstream Dash:** Shift — a 0.42 s burst that passes through soft hazards (rain, smoke, hail); costs 30 Glow, refilled by Glow Canisters
- **M** mute, **P** pause, **R** restart

Chain Dawn Motes to raise a ×1–×5 combo multiplier, slip past hazards for near-miss bonuses, thread gates clean and collect all 6 Spare Stamps. Your lantern glass cracks on impact — 3 hearts. The storm gap is a rubber band: fly clean and it falls behind; get hit and it closes in. Reach the lighthouse and the leftover Glow converts to score on the itemised results screen.

## Run it

Serve the `game/` folder with any static file server and open `game/index.html` in a desktop browser — it plays fully offline, no build step. Or produce the packaged output (game + screenshots + `dossier.json`) with Node 22:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Tech

Zero dependencies. Everything runs on a plain HTML canvas: the plane, storm, hazards and effects are drawn in code over code-drawn parallax backdrop plates that crossfade between zones. Sound is synthesized at runtime (16 event voices plus per-zone generative music) — no audio files, no fonts, no network requests. The design document is `GDD.md`.
