# Balance

Measured in the real game code with fixed seeds, bot logic against a scripted or bot player. These are simulations, not people: expect to adjust after play.

## Difficulty (`node tests/balance/run.mjs 50`)

Targets: seconds until an idle player falls, and the win rate of an average scripted player.

| Level | Target | Result |
|---|---|---|
| easy | 25 s, 80-95% | 25.3 s, 87% |
| normal | 14 s, 50-65% | 13.3 s, 59% |
| hard | 8 s, 25-40% | 8.1 s, 28% |

| Value (old -> new) | easy | normal | hard |
|---|---|---|---|
| parry | .22 -> .66 | .46 -> .57 | .68 -> .55 |
| perfect | .15 -> .27 | .32 -> .30 | .50 -> .34 |
| dodge | .04 -> .11 | .10 -> .12 | .16 -> .16 |
| gap (s) | 1.75 -> 3.15 | 1.10 -> 2.50 | .70 -> 1.18 |
| damage | .65 -> .43 | .90 -> .72 | 1.10 -> .99 |

Reason: the old values were far from the targets (easy 11 s, hard 0% wins).

## Weapons (`node tests/balance/weapons.mjs 200`)

The specification's damage values are starting points. With them the dagger won 15% and the halberd 72%. Only damage was changed (the longsword, ranges and windups are as specified):

| Weapon | sword | falchion | axe | mace | dagger | maul | greatsword | halberd |
|---|---|---|---|---|---|---|---|---|
| damage | .93 -> 1.0 | 1.0 -> 1.07 | 1.0 -> .84 | .79 -> .80 | .83 -> 1.41 | .97 -> .87 | 1.17 -> .97 | 1.07 -> .79 |

Targets: average at most 55%, any single matchup at most 65%. Result, 200 duels per pair: every average is at most 55%; one matchup is above 65% (war hammer against dagger, 69%); the dagger is the weakest (40%).

```
longsword average 53 best 62 {"sword":50,"falchion":55,"axe":51,"spear":52,"mace":61,"dagger":62,"maul":52,"greatsword":49,"halberd":48}
sword average 49 best 55 {"longsword":50,"falchion":48,"axe":45,"spear":55,"mace":50,"dagger":54,"maul":42,"greatsword":44,"halberd":53}
falchion average 49 best 61 {"longsword":45,"sword":53,"axe":40,"spear":55,"mace":48,"dagger":61,"maul":44,"greatsword":44,"halberd":50}
axe average 52 best 64 {"longsword":49,"sword":55,"falchion":60,"spear":52,"mace":58,"dagger":64,"maul":41,"greatsword":48,"halberd":45}
spear average 49 best 56 {"longsword":48,"sword":45,"falchion":45,"axe":49,"mace":45,"dagger":56,"maul":45,"greatsword":53,"halberd":51}
mace average 49 best 55 {"longsword":40,"sword":51,"falchion":53,"axe":42,"spear":55,"dagger":55,"maul":52,"greatsword":46,"halberd":46}
dagger average 40 best 47 {"longsword":39,"sword":47,"falchion":39,"axe":37,"spear":44,"mace":45,"maul":32,"greatsword":37,"halberd":38}
maul average 55 best 69 {"longsword":49,"sword":58,"falchion":56,"axe":60,"spear":55,"mace":48,"dagger":69,"greatsword":48,"halberd":52}
greatsword average 53 best 64 {"longsword":52,"sword":56,"falchion":56,"axe":53,"spear":47,"mace":54,"dagger":64,"maul":53,"halberd":44}
halberd average 53 best 62 {"longsword":52,"sword":48,"falchion":50,"axe":55,"spear":50,"mace":54,"dagger":62,"maul":49,"greatsword":56}
sword small vs longsword 49
sword medium vs longsword 48
sword large vs longsword 48
falchion small vs longsword 46
falchion medium vs longsword 54
falchion large vs longsword 48
mace small vs longsword 46
mace medium vs longsword 47
mace large vs longsword 44
dagger small vs longsword 44
dagger medium vs longsword 45
dagger large vs longsword 49
```

Shield rows are the one-handed weapon with a shield against a bare longsword. Shields were not tested against each other or against every weapon.

## Parry windows (seconds)
A normal parry lets 10% of the damage through. A heavy war hammer lets 20% through. A perfect parry lets none through. Perfect windows were narrowed. Riposte window is 1.15 s (was 0.8).

| Guard | Old perfect | New perfect |
|---|---|---|
| no shield | 0.30 | 0.18 |
| small | 0.28 | 0.16 |
| medium | 0.25 | 0.14 |
| large | 0.20 | 0.12 |

Low health (`src/data/tune.js`): below 10 HP, one strike per bout deals × 1.2 damage. No extra stagger and no narrower parry window.

## Maps
Obstacle symmetry and clear spawn points are unit tests. The 400-duel spawn-side comparison was not run.
