# Changelog

## Phase 2: combat (branch phase-2-combat, not published)
- The game is split into ES modules under `src/` (run it through a local server, not by opening the file).
- Strike switching during the windup, stun-lock protection, 3-2-1 start, bot opening delay.
- Difficulty retuned by simulation (`docs/BALANCE.md`).
- Result words, red hit arc, low-health edges, dimmed attacks, screen shake setting, clearer windups.
- Camera: portrait framing, smooth fall and winner view.
- Training round with eight steps; gamepad support with remapping.

## Phase 1 (2026-12-31)
- Fixed bugs B1–B10 (side strike charge, FFA slots, host change, broker traffic, 2v2 draw, markers, leftovers, FFA room list, forfeit text, room code collisions).
- Default button opacity 70% (saved values are kept).
- New menu order; clear message when WebGL is missing or lost.
- One key hint per action; sliders fill from the right.
- Layout editor refuses overlaps and covered health bars, mic or alert area.
- Empty room list button, large player count, «فارس آلي» for the bot, online menu note.
- Automated tests in `tests/`.
