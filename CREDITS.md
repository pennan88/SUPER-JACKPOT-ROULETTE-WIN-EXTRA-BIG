# Credits

Most of the casino is drawn by the game itself. These are the assets it downloads, where they came from and how they were changed for the web: cut down to far fewer triangles, merged, re-textured, and their pictures packed into fewer, smaller ones. Thank you to everybody who shares their work.

## People

| What | Where it is in the casino | Made by | Licence | Source |
|---|---|---|---|---|
| Universal Base Characters (Standard) | everybody: you, your friends, the staff, Dave (`assets/people/people.bin`, `m*.webp`, `f*.webp`): the male and female bodies, their heads and hairstyles, cut down to a few thousand triangles, re-textured into one picture each and re-rigged to one skeleton. Their clothes and shoes are the game's own, cut and hung on them. | Quaternius | CC0 | [quaternius.com](https://quaternius.com) |
| Universal Animation Library (Standard) | how they stand, walk, run, sit, talk and dance (in `people.bin`: seven of its moves, turned to fit) | Quaternius | CC0 | [quaternius.com](https://quaternius.com) |
| Your own two hands and arms | what you see in first person (`assets/people/hands.bin`), sculpted by `scripts/make-hands.mjs` | the game's own | – | – |

## The hall's finishes and its light

All of these are CC0 (public domain).

| Asset | Author | Source | Used as |
|---|---|---|---|
| HDRI *warm_bar* | Poly Haven | [polyhaven.com/a/warm_bar](https://polyhaven.com/a/warm_bar) | `assets/env/casino.hdr`: the casino's light and reflections (halved to 1024 × 512, white-balanced to a neutral warm, darker towards the floor, with the light boxes a casino hangs over its tables added) |
| Wall panels, walnut, leather, velvet and stone ("marble") PBR scans | Poly Haven | [polyhaven.com](https://polyhaven.com/textures) | `assets/textures/panels*, walnut*, leather*, velvet*, damask*, limestone*, stone*`: colour, normal and roughness/AO maps, cut to 1k or 512 and tinted to the casino's colours (the damask's gold pattern is the game's own, printed over the velvet) |
| Boards, brick and concrete (laid out by us, surfaced with the walnut, leather and plaster ("ceiling") scans) | Poly Haven, and the game | [polyhaven.com](https://polyhaven.com/textures) | `assets/textures/planks*, brick*, concrete*`: the rooms' walls and floors (the sports bar, the saloon, everything that's staff only, the garage) |
| The kitchen's tiles | the game | `scripts/make-kitchen-tiles.mjs` | `assets/textures/subway*, quarry*`: drawn from scratch, nobody's scan |
| Carpet013 | ambientCG | [ambientcg.com/view?id=Carpet013](https://ambientcg.com/view?id=Carpet013) | `assets/textures/carpet*`: the carpet's fibres (its bumps, and the weave under its pattern; the medallion pattern is the game's own). Also the felt's weave. |

## The casino's furniture

The hall's furniture (`assets/props/hall-props.glb`) is made from these, with thanks. Every one of
them was changed for the web: merged, cut down to far fewer triangles, rescaled, re-textured or its
pictures packed into one smaller picture.

| What | Where it is in the casino | Made by | Licence | Source |
|---|---|---|---|---|
| 787102 Montare Osgona chandelier | the crystal chandeliers in the hall, and a small one in the best hotel room (cut from 262k to 11k triangles, crystals made solid) | LIGHTSTAR GROUP | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Sketchfab](https://sketchfab.com/3d-models/787102-montare-osgona-chandelier-9cb5d13365904384a835e438e6cfebfc) |
| Slot-machine | the slot cabinets on the floor, in Dragon Rush's courtyard and down the getaway's aisle (the cabinet only: its pictures packed into one atlas, its own glass, reels and top light taken off; refinished by the game in lacquer and polished steel) | nermin | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Sketchfab](https://sketchfab.com/3d-models/slot-machine-b853ed93538a4405949800ab501606d8) |
| Leather texture | the bar stools' seats | Poly Haven | CC0 | [polyhaven.com](https://polyhaven.com) |

The people's clothes and shoes, the machines' glass and lit signs (Lucky 7s, Dragon Gold and the rest) and the bar stools' shape are our own work. So is the whole Dragon Rush machine (`assets/props/dragon-rush.bin`): the cabinet, the dragon and every jewel in it are carved by `scripts/carve-dragon-rush.mjs`, with no models or pictures from anywhere else. Everything else in the game is drawn or synthesised by the game itself.
