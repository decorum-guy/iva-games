# Physical games: renderer and input contract

All times are seconds; engine advances `arena.elapsed` before `step`. Inputs are normalised axes. Coordinates use X/Z ground and Y up. Rounds never permanently eliminate a player from the whole show.

| Game | Main controls | Readouts / rules |
|---|---|---|
| ricochet | WASD / stick; aim world X/Z; hold fire or `fire {x,z}`; `reload` near an ammo pedestal | `player.data.ammo` 0–3, `reload` remaining seconds. One-hit elimination. Two side mirrors each allow a bullet one bounce, including lethal self-hit. Pillars retract at 21s with 3s warning. Score survival seconds +15 per opponent. Last survivor receives remaining survival time. |
| full-house | `select {target:squadId}`, then `command {x,z}`; optional `command {target:'all',x,z}` | Three squads per player, 100HP; control rings captured after 1.8s unopposed. One point per controlled ring-second. Squads exchange damage in melee. Scenery warning begins 4s into each 8s cycle, falls at 6s, kills under its footprint. `data.selected[playerId]` and `data.squads` public. |
| chandeliers | `grapple {target:anchorId}` (within 4.6); `release`; axes pump swing | Start attached. Traverse three gates in order towards the far balcony, then finish. Gates at Z 1.5, −1.5, −4.1. Anchor shared load wears chains; strength <.3 is danger. Player data `anchor`, `gate`, `finished`, `grappleCooldown`. Falling ends this round. Score gates first, then finish time. |
| lift | `floor {value:0..4}` sets ordered destination; Up/Down (`moveZ=-1/+1`) override with manual throttle; hold brake (`held`) | Five real floors (Y 0..6.4), inertial cabin mass increases with cargo weight. Max weight6. Stop within .13 floor-height and speed<.28 for .8s to unload and board one passenger; keep waiting to board more. Shared passengers atomically claimed. Initial lobby has one guest per cabin. Fast boundary crash damages cabin and ejects cargo; three crashes end round. Data `target`, `cargo`, `weight`, `damage`, `delivered`. |
| billiards | Left/Right (`moveX`) sweeps own paddle; hold and release (`held`) for charged hit | Two lives; failed goal collapses support after second concession. Dead goals become reflective wall. Balls collide and speed up via charge. Player data `charge`, `boost`, `blocks`, `conceded`; physical score survival time +2/block, credited goals +4. |
| banquet | Choose dish `cup`, `plate`, `teapot`; click own table sector: `place {target:kind,x,z}` | Inventory6 cups/3 plates/1 teapot; each placement .6s cooldown. Must be in own sector, radius .7..3.35. Objects fall, stack, slide, collide, and alter the shared spring-table tilt. Last5 seconds lock placement. Only settled supported dishes score; cup value10+14×height above table, plate2, teapot4. Personal support at severe local tilt can collapse, halving final dish score. |

### Renderer entities

`mirror`, `pedestal`, `cover`, `bullet`; `squad`, `control-point`, `scenery`; `chandelier`, `rope`, `hoop`, `platform`; `rail`, `floor`, `cabin`, `passenger`; `goal`, `paddle`, `ball`; `table`, `cup`, `plate`, `teapot`.

Rope `data.toX/toY/toZ` gives other endpoint. Table `data.tiltX/tiltZ` are radians. Scenery `data.hidden` suppresses early geometry; `warning` shows footprint. Chandelier `data.strength/load/broken` drives chain warning and falling. Goal `data.closed/sectorAngle/health` describes reflective dead sectors. Entities with `interactive` use their id as action target; floor buttons can instead use numeric value. Gameplay entities are rebuilt from simulation each step; renderers must remove stale bullets/squads.

All data is public in these six games; no private plans or future random outcomes are exposed. Bots use the same movement/action contract and current public positions. Their policy is a simple labelled computer opponent, not a claim of human-level play.
