# Changelog

## 2027-01-01

- Forest mud no longer stops a knight. Forest logs still knock a light knight down during a dash.
- Hit blood is a deep red, including the drops and the mark on the ground.
- The crouch (`انحناء`) action is removed: button, key X, gamepad mapping, bot use, and the network state.
- Rendering uses Babylon.js 9.40.0. Knights have a shaped helmet, pauldrons, breastplate, gauntlets, greaves, and sabatons, with a front tabard and no back cape. They stand more upright in guard.
- Changing map removes the old scenery. Volcano ash is drawn as points, and the gear preview shows the knight again.
- The offline cache is `fursan-v8`, so a saved copy is not mixed with this update. A stamped build still fills the file list.
- The extra rim light is gone: in this Three.js build it lit every mesh, so the left of the ground went white on every map. The forest floor, banks, and river take light again, with grass shadows, a soft wave, and a reflection. The end camera faces the winner; the loser lies flat behind them and the blood sits under the body. Fight buttons, the target ring, and the name tag hide for that scene. Volcano peaks are dark rock. A crouch drops the hips and the head. Team cloth keeps its colour and takes shading. Bracket names are larger and the last line meets the cup.
- An old button layout puts crouch in the free spot nearest dodge, checked against every button. The end scene follows the match result, including a team win and a draw. Blood clears when a match, rematch, or tournament bout starts. Losing a bout shows the bracket, then the defeat screen. The team-cloth material is freed when a knight changes look or leaves.
- The tournament draws a classic bracket with every name. A winner slides along the line and a loser is struck out. Winning it opens a page with the champion, «بطولة الساحة», and the cup, and saves «بطل بطولة الساحة» on that match in السجل.
- At the end of a match the winner stands with the weapon raised and the loser lies behind them. A cut leaves a little blood and a mark on the ground. Blocks do not. Blood is on by default and can be turned off in settings. It does not change damage.
- A crouch is answered with one overhead roll, not a new roll every step. A saved layout from before crouch keeps its buttons and gains a crouch spot beside the dodge. The hit pose is the last number on the knight packet, so an older client still plays.
- The rim light touches the knights only. Team cloth keeps its colour on every map, wraps the chest, and shows on the back, the skirt, and the plume. Volcano peaks are rock and sit on the rim. Banners, the desert columns, and the arena wall blocks sit on the ground. The forest floor, stream, and banks keep their own colours, so the sun does not bleach them, and the water keeps a low ripple.
- Phase 2 visuals. Each knight has a team-coloured cloth lining on the breastplate (blue for الأزرق, red for the opponent) that armour cosmetics do not cover.
- Every map has a cool rim light and a thinner, lighter fog, so a knight stays readable against the background. The forest no longer sits in a dark green haze.
- The city (village) lamps are one piece, the cobbles repeat smaller, and the houses vary in size and shape with lit windows. Outer houses have roofs and windows too.
- The forest stream has moving water, a sky reflection, and dirt banks. Rings, obstacles, ruins, and banner poles sit on the ground.
- The arena's bays, seats, walls, rubble, braziers, and banners sit on the ground. Sand repeats finer, and the banners read as stronger blue and red.
- Desert forts vary in size and sit on the dunes, with rocks along the rim and dust that follows the ground.
- Volcano ash repeats finer, the smoke sits on the ground, a warm rock lip lines the lava, and the big rocks sit on the rim instead of in the sky.
- The match clock is a compact pill with the two scores and a small «القائمة» button.
- The scene fills the viewport, including a camera cutout. Buttons keep their safe-area insets. Combat numbers are unchanged.
- Phase 1 combat feel. A block is free for 0.6 s, then stamina drains, faster on a larger shield, and the block drops at empty stamina. Stamina does not return while the block is held.
- Crouch (`انحناء`, key X) costs and lasts like a dodge. Side cuts miss; overhead and thrust still hit. Bots sometimes crouch and answer a crouch with an overhead.
- Hits stop for a moment (longer on a heavy hit), the camera shakes lightly when shake is on, blocks throw sparks, the blade leaves a brighter trail, and armour rings. The body reacts differently to a side cut, an overhead, a thrust, and a block. Online, the stop is only on the picture. Sounds draw from their own dice, so a voice or a clang does not change the fight.
- Knights stand in a bent guard, poses blend, and a wind-up shows its direction before the blade comes down.
- Map lighting keeps one environment-map generator for the session, so changing map does not compile that blur shader again.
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
