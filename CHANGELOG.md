# Changelog

## 2027-01-01
- Removed the comic crowd throws and on-screen splat from the arena and the city. Crowd cheers stay.
- Visual restyle toward grounded dark-fantasy realism: muted map palettes, worn PBR materials, ruined colosseum arena, warmer low-sun lighting, ACES + sRGB, and quieter HUD/VFX. Gameplay is unchanged.
- Capes and back cloth are gone. Hip armour is steel plate, and the tabard stays on the front only. The arena is an open ruined colosseum with arched bays, tiered seating, braziers, tattered banners, and haze. Trees have branches, city houses have roofs, doors, and windows. Player health is muted teal; enemy health stays deep red.
- Stylized-realism pass: lighter sand and cobble floors, clearer light on each map, worn steel, map ambience, and stronger start and victory screens. Flags, trees, smoke, and dust move. Gameplay numbers are unchanged.
- Volcano lava stays orange under the new tone mapping. Forest ruins are larger, the stream is darker, city paving is irregular stone, and the countdown banner asks the knight to stand ready.
- Forest trees read as layered crowns, ruins sit in view, sunlight shafts are stronger, knight steel is worn metal, foot dust shows on every floor, and volcano ash is round instead of square.
- Forest stream is dark water, desert forts read on the horizon, front tabards and back marks carry team colours, and the countdown stays up long enough to read. Capes stay off.
- Forest crowns read as leafy canopies, ruins sit closer to the ring, city banners are larger, and stream banks look wet. Capes stay off.

## 2026-12-31
- Weapon and shield numbers follow weight: heavier gear hits harder and pushes more, and walks, turns, dodges and recovers more slowly. Shields trade protection for speed.
- Bandaging no longer slows the knight: you heal while walking at normal speed.
- Online: a dropped player is frozen and the seat is held, then a bot takes it. After 45 seconds of 2v2 search the host can fill with bots. Impossible speed is refused. Match history compares players.
- Menus scroll on a short landscape screen, and Back stays visible.
- Draw calls with six knights were cut by merging meshes and instancing repeated arena pieces.
- Weapons and shields are open from the start. Skins unlock by rank or gold. Perfect parry windows are narrower. Low health strengthens normal strikes.
- Weapon traits, an eight-knight tournament, and a reactive crowd on the arena and in tournament bouts.
- Normal parry lets 10% of the damage through. A heavy war hammer lets 20% through. Below 10 health, one strike deals 20% more.
- Map effects: desert walking slows with heavier gear, forest logs and mud, and volcano heat that stops at 25 health.
- Combat logic no longer draws, plays sound, or writes the screen itself. Those requests go through hooks.
- `node tools/stamp.mjs` writes hashed file names into `dist/` so a new version is not mixed with an old cache.
- Map costumes, rank reward pieces, weapon stances, mastery colour, a farther camera with the large shield, a map loading bar, and brighter lighting.
- Online loadout packets carry the skin and the rank, so other players see map costumes and high-rank reward pieces. Unknown or rank-locked looks are refused.
- The graphics-error reload button no longer uses an inline click handler, which the page security policy was blocking.

## Phases 3-5 (branch phase-5-maps, published 2026-12-31)
- Server for accounts, friends, challenges, parties, matchmaking, results and TURN (off until `SERVER_URL` is set), with its screens.
- Mic button with five states, team-only voice in 2v2, per-player mute and volume; connection indicator and FPS option.
- Ten weapons and three carried shields with their own numbers, models and sounds; a normal block now lets some damage through.
- Skins and colours with a rotating preview, saved sets; ranks, statistics and match history.
- Five maps with obstacles, special elements and ambient sound; map selection.
- Offline copy with update button, back button, security policy, stricter checks on received strikes, three falls and victory poses, team symbols.

## Phase 2: combat (branch phase-2-combat, published 2026-12-31)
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
