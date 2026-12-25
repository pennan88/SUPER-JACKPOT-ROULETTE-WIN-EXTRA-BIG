# CLAUDE.md

Super Jackpot Roulette is a browser casino game, played in **first-person 3D**. You walk round one big casino in your own body. Every game is a room off the hall that you walk into, sit down at or stand at, and play from your own eyes.

## The rule: everything is first-person 3D, and it works flawlessly

- **Everything is in the casino.** Every game, event, character and screen is part of the walkable 3D casino, seen through your own eyes. There are no flat 2D screens, no full-screen overlays that replace the world, and no portals or loading screens between places.
- **Touch it, convert it.** If you change a file or feature that isn't first-person 3D yet, you convert it to first-person 3D in the same change. This is not optional and not "a later ticket". Converting means:
  - it becomes a room of the casino, or an object or person in it;
  - it uses the patterns below.
- **Think how it works in real life.**
  - At a table you walk up and sit on a stool.
  - At a slot machine you sit in front of the cabinet, with the reels at eye level.
  - At beer pong you stand at your end of the table.
  - You pay for the bull at a booth, then climb on.
  - Controls are built into the furniture (a table rail, a button deck, a booth counter), not floating in the air.
  - People face where they walk.
- **It works flawlessly.**
  - No console errors.
  - No regressions in the game, standalone or in the casino.
  - No freezes. Never compile shaders or build big things on the frame you walk past something.
  - Multiplayer friends see each other wherever they are.
  - Test it (see below) before you call it done.

**Not first-person 3D yet: convert when you touch them.**
- Anything else that opens as an overlay or a `dialog` instead of a place or object in the casino: the 🕹️ arcade, the dream, the drinks menu, and so on.
- The 🤖 regulars from the room server don't walk round the casino yet.

## Running it

- **Stack:** vanilla JS ES modules, three.js 0.160 from a CDN importmap in `index.html`. No build step and no npm install.
- **Dev server:** `node scripts/dev-server.js`, on port 5173 by default (set `PORT=…` for another). It also mounts the 👯 Friends room server from `server/rooms.mjs`.
  - It loads the room server once, so restart it after changing `server/`.
  - `.claude/launch.json` has it as `roulette`.
- **Line endings:** most files are CRLF. Keep them that way.

## Checks

- **Logic checks:** `node scripts/check-<name>.mjs`.
  - Available: arcade, ball, brawl, chips, compile, dream, drunk, drunkdial, felt, floor, gameshow, goat, happenings, heist, house, music, pong, quality, reels, rival, rodeo, rooms, stonks, strategy, style.
  - Run the ones for what you touched, and always `check-rooms.mjs` after touching `server/` or `js/online.js`.
- **In the browser:** run headless Chrome, and **keep the game muted**: `--mute-audio` and `localStorage['fr.muted'] = 'true'`.
- **Debug handles:**
  - `window.casino.go('blackjack')` walks you to a room;
  - `casino.here()` is the room you're in;
  - `casino.you` is the first-person controller (`.pos`, `.yaw`, `.pitch`, `.route`);
  - `casino.graphics()` is how much fancy light you're getting and why, `casino.graphics('auto' | 'high' | 'medium' | 'low')` sets it (and saves it, like the phone does);
  - `casino.picture` is what the frame goes through: `.on(false)`, `.bloom(false)`, `.ao(false)`, `.aces(false)`, `.show('ao' | 'bloom')` for just that, `.tune` (how much of each), `.state()`, `await .cost()` (GPU ms);
  - `casino.wings()`, `casino.booze`, `casino.waiter`, `casino.derby()`;
  - `casino.surface.skin(false)`, `.rim(false)`, `.wear(false)`, `.all(true)`, `.state()`: skin, edges and wear, before and after.
- **The user's computer lags under load.**
  - Don't run several headless browsers at once.
  - Subagents run **one at a time**. They write the code first and do **one** short headless test at the end, not screenshot loops.

## How the 3D casino fits together

- **`js/world.js`: one casino, one renderer.**
  - The roulette hall is the base scene. Each room is its own THREE scene (its own units), drawn into the hall through matrix `wing.M`, scaled so the room's `eye` height equals yours (`EYE_H`).
  - `addWing()` registers a room.
  - **Building rooms:** rooms are built near you or in idle time, and they stay built (venues reset when you're far away). A new room's shaders are compiled with `compileAsync` before it's drawn. Share the casino's reflection map with `roomEnv()`; never create a new PMREM per room.
  - **One line for the GPU:** anything made ready in the background (shaders, pictures, first draws) waits for `myTurn(who, rank)` or `inTurn()` in `js/compile.js`, a little at a time, and calls `leaveLine(who)` when it's done, so two of them never land in the same second. A shader waits with `toMake()` instead (or asks `roomToMake(rank)` before every single one): only so many are in the making at once, or they take every core and the casino stands still. Want a quiet moment as well? `quietTurn()`, never an idle callback of your own: a busy browser's come so far apart that you lose your place. What's for later (rank 0-1) waits till an event's over. A room or an event's scene goes through `readyRoom()` or `lookOver()` in `js/world.js`. Never ask the GPU something that waits in a frame (`getProgramInfoLog`, `getImageData`, a program that's still linking).
  - **What things are made of (`js/surface3d.js`):** skin that lets light in, an edge of the light behind things, and wear are all in three's own standard shader, so every `MeshStandardMaterial` has them.
    - A new material says what it is with `surface(material, 'leather', { much, rim, … })`; the finishes in `decor3d.js`, `bumpy()`, bare metal and thin glass know already. A big flat sheet of bare metal (a counter, a fridge) wants `{ much: SHEET }`: worn like a brass knob, it looks dirty.
    - Never give a material an `onBeforeCompile` for this: it can't be merged or left out of sight then. `rim`, `soft`, `map` and `loose` are a shader of their own, so only say them when the material's made.
    - A chip is `clay({ map, … })`, all of them: the felt's own stacks wear it from the start, so the first one you lay has its shader already. A picture on it once per chip (`map.repeat.y`) says where each one's rounded edge is.
    - What's in here is in nearly every shader there is, and a new player waits for all of them: one `noise3` at most, and as little as you can in `RE_Direct_Surf` (it's done once for every lamp).
    - The point lamps go round in a real loop (`oneLamp()`), not written out eight times the way three.js does it. That's in every lit shader in the casino, and it's most of what makes them quick to make: keep it. A material with a `customProgramCacheKey` of its own that never wears says `surface(m, 'none')`: no noise in it at all.
    - Skin is known by how shiny it is (`SKIN` and `OWN_SKIN` in `body3d.js`), and its metal number is how thin it is. Don't give cloth those two numbers. On your own arm, `OWN_SKIN` off the page is a tattoo: only what's inked is drawn, in the arm's own colour (`under()`).
  - **Shader errors** aren't checked by default (asking waits for the GPU). Writing a shader? `localStorage['fr.shaderlog'] = 'true'` and reload.
  - **The game view:** `seat()` glides your eyes into a room's game camera (`room.camera`) while its game has you.
  - **Your body and others:** `frameHooks` runs after the camera moves (your body, other players).
  - **Effects over it all:** `overHooks` runs once the casino's drawn. `js/flair3d.js` draws wins, YOU DIED, medals and trophies there, from your eyes, in the same canvas. Never add a second canvas or WebGL context for an effect.
  - **On its way to your eyes:** `js/picture3d.js` is the one chain the casino's frame goes through: the glow (bloom), the dark in the corners (ambient occlusion), then your drunk eyes. Another effect over the whole picture goes in there, never in a pass or a copy of its own. What's laid over the casino by its depth goes in `lensHooks`; `overHooks` come after it all, on the canvas.
    - While the casino's being drawn, "the canvas" (`setRenderTarget(null)`) is the picture's glass. Put back what `getRenderTarget()` gave you and it all just works.
    - **What glows:** `toneMapped: false` on something solid says it shines by itself. Paper, print, chips and cards that use it for readable colours say `userData: { shine: 0 }`; a light that's tone mapped says `userData: { shine: 3 }` (1 a lit screen, 2 neon letters, 3 a lamp). Two glow a lot more than they look, and always say so: 5 a lantern, 6 a small bare bulb far off (`kit.add('lantern', …)`, `kit.add('bulb', …)`).
    - **What stands on the floor** gets a bit of dark round its foot by itself (`SHADE`), as long as it's solid and writes its depth. On tables it's only a hint of it: people have to read what's there.
    - **What `overHooks` draw** is in front of the picture and doesn't glow by itself. The JACKPOT! brings its own (`haloFor()` in `js/flair3d.js`), and asks `glowing()` if it may.
    - **The film curve (ACES)** is on every material as it's drawn, at its own room's exposure, not at the end of the chain. A `ShaderMaterial` of yours wants `#include <tonemapping_fragment>` and `<colorspace_fragment>`.
    - **The dial:** anything that costs GPU time follows `quality()` / `onQuality()` in `js/quality.js`, live: 2 all of it, 1 the cheap version, 0 nothing at all.
  - **Events:** the studio, the heist, the hotel and the kitchen are rooms too (`venue()` in `main.js`). You're walked into them, and when it's over you're standing in the room.
- **`js/room3d.js`: `immerse(room, el, opts)` makes a game's room walkable.**
  - `walk: { floor, eye, speed, run, back, bounds, colliders, seat }`.
  - `canWalk()`: false while a game is on, so you're held in the game view.
  - `panels`: the game's HTML consoles pinned into the room.
    - **Inside the room:** `world: true` (fixed in room coordinates, built into furniture) and `seated: true` (only there once you're at the game).
    - **Avoid:** floating consoles on a stand that follow you.
- **Seats and spots:** `walk.seat` takes one of two forms.
  - `[x, y, z]`: the top of a stool, where you sit.
  - `{ at: [x, y, z], stand: true, label, busy }`: a spot you stand at.

  You walk up, then click it or press `F`, and F again (once `canWalk()`) gets you up. The game's camera is the person's own eyes there. The models are blackjack (stools), Dragon Rush (a cabinet and stool), beer pong (a stand spot) and Ol' Payout (a booth, then the rider's eyes on the bull).
- **`js/kitchen3d.js` `Stage3D`:** the base for a room scene. With a wing it uses the casino's renderer via `take()`; standalone it makes its own. Keep both paths working. Somebody new turning up in a room later (a friend on the bull) goes in hidden and is shown once `ready(obj)` has compiled their shaders in the background.
- **`js/you3d.js`:** your own body under the camera. It sits on stools, stands at spots, and puts your hands where they go at each game (`LIE`: a new game you sit at wants a line there).
- **`js/hands3d.js`:** 🤲 your two hands in first person (a second puppet of your own body's arms, one draw: `body3d.js armsOf()`), and the same moves on everybody else (`Fighter`). `hands()` is the way in: `.pose('phone' | 'watch' | null)`, `.hold(obj, { hand, at, turn, size })`, `.play('drink' | 'use' | 'grab')`, `.rest('right', where, { world, lean, who })` every frame (it beats your lap: `lie()` leaves a hand that's `.placed()` alone), `.wrist` (a group on the back of your left wrist), `.ready(obj, …)` ahead of time so nothing compiles on the frame you first hold it. Never build a hand of your own. What they look like is a sculpture (`scripts/make-hands.mjs` → `assets/people/hands.bin`, bones in `js/hand-rig.js`, sewn on by `body3d.js ownArms()`): near your eyes only, everybody else keeps the small ones. `userData.grip` on a glass or bottle is how far up it your hand goes. From the console: `casino.hands`.
- **`js/style.js`, `js/style3d.js`:** 👗 the boutique, where your look is done (the phone's Style app only shows the way there and swaps saved looks). `settings.js` has the rules: `fit()` tries something on, `basket()` is what you haven't paid for, `buy()` is the one till, `wearing()` is what's on your body now (`look()` is what's yours, and what friends see).
  - Everything for sale is cut out of the real people and clothes (`body3d.js` `opts.only`) and sewn into three meshes. Something new in `CATALOG` or `BASE` needs a place in `stock()`: `check-style.mjs` says when a shelf's full.
  - Where it all stands is in `js/styleplan.js` (numbers only). `SOLIDS` in there is the furniture you can't point through: put up a new cabinet and it wants a box in it, or you can click what's behind.
  - The mirror draws only this room, only the bit of glass you can see, into a small target, and `casino.me3d.seen()` puts your head and arms on you for it. Nothing is drawn in it until the room is ready (`wing.warmReady`) and your own shaders for that room are in (`lit()` and `made()` in `js/style.js`).
  - From the console: `casino.style.stand('mirror')`, `.use('tux')`, `.use('till')`, `.state()`.
- **`js/others3d.js`:** the other 👯 Friends in your room as avatars, with name tags, walking, sitting and standing.
- **`js/brawl.js`:** 💥 punching (a click on nothing usable, or V), blocking (the right button, held: `main.js fp.onPress`), the golden gun and the hidden room it's in (`SECRET`, a wing with no archway: hall3d.js draws a wall panel that sinks), falling over and waking up.
  - Anything with people in it can join in: give `people()` in `main.js` a `{ name, root, wing?, k, hit(kind) }` (blackjack's `people()` and the waiter's `target()` are the models).
  - A friend's hit goes through the room server (`/hit`); a shot friend gets their bet back from main.js's `stake` ledger.
  - `whereAmI()` sends `pos: [x, y, z, yaw, 0 walking | 1 sat | 2 at a spot]` through `js/online.js`.
  - Blackjack gives a friend the stool they're on via `room.guestSeat(id, game, name)` / `guestGone()`. Other games can add the same interface.
- **A room with several stools:** `room.seats()` → `[{ at, taken, key }]` and `room.takeSeat(key)` (blackjack). world.js `seatPick` / `nearestSeat` / `sitDown` pick one, and the game moves its view there.
- **Chips on a table:** never pile them up yourself. `heap(amount, ways)` in `js/chips.js` makes low piles of any amount. At blackjack, `ways` comes with every spot in `SPOTS` (felt.js `waysOn()`: how high chips may stand there without hiding your cards), so a new spot for chips goes in felt.js. In a window taller than it's wide the middle stool has a layout of its own (`slim`), and a spot that's yours knows where it'd be now (`.again()`): turn the phone round and `relay()` in blackjack3d.js puts everything there. At roulette it's `pilesOn(key)` in `js/layout.js`: one pile on anything on the numbers, or it's in the next bet's chips.
- **Shared blackjack:** in a room, `server/rooms.mjs` deals (`r.bj`, `POST /rooms/CODE/bj`, the snapshot's `bj`); js/blackjack.js `sync()` draws it and sends acts through `online.bj()`. Solo play is the local game. Join or leave a room with the table open (it's opened behind the loading curtain) and `relink()` turns it into the room's table or back, between hands.
- **Friends' roulette chips:** online.js `onGhosts` → table3d.js `setGhosts()`.
- **Friends' games:** each game's `shared()` (slots, rodeo) goes out as `state.game` (sanitized by `cleanGame` in `server/rooms.mjs`). others3d.js hands it to `room.watch(game, name, look)` of the room they're in: Dragon Rush shows their grid, the bull (rodeo3d.js) carries them.
- **`B`, third person:** `view.third` in you3d.js. Any game that takes you switches it off.
- **`js/phone3d.js`:** the phone (`T`, or `P`), out of your pocket and held in your left hand, with your right index finger tapping. The hands are your own (`body3d.js armsOf()`, one arm each, the sculpted ones of `hand-rig.js`), under the phone's own lights in the `own` material, never the `near` one (it'd put the fingers behind the phone in front of it). `HOLD` is how it's held, per body, with a case and without: change the hand or the handset's size and it needs measuring again. One clock runs it both ways (`u`, 0 in your pocket to 1 up): turn it round whenever you like. Drunk, it's harder to use: sway, lag, and taps land where the finger actually is.
- **`js/fpcontrols.js`:** WASD and Shift to run, mouse, drag or Q/E to look, the crosshair, and map routes.
- **`js/hall3d.js`, `js/scenery.js`:** the hall, the archways, the table, the slots and the lights.
  - Keep draw calls down: instance or merge repeated things, and don't add a light per object.
- **`js/water3d.js`:** ⛲ the fountain. Where it is and how big: `FOUNTAIN` in `floorplan.js`. Its stone and brass (and the goat, `hall3d.js goat()`) go into the hall's kit; the water, the light it throws, the falls and the drops are a draw each, on one clock.
  - The light on the bottom, the columns and the stone is worked out from the same waves as the water (`net()` from `swell()`). Change the waves in `SWELL` and the light follows by itself.
  - A chip for luck is $1 through `pay()` in `main.js`, never more, and it never pays out.
  - The black stone is `mats.slab`: its painted shine (`envMapIntensity`) fades out as the mirror fades in. What's let into it (`STAR`, `HOOPS`) is drawn once as stone and worked out again in its shader, from the same numbers. Pale stone doesn't reflect: it only goes grey.
  - From the console: `casino.water.stand('n' | 'e' | 's' | 'w', how far)`, `.toss()`, `.on(false)`, `.caustics(false)`, `.reflection(false)`, `.state()` (what each reflection costs).
- **`js/reflect3d.js`:** 🪞 the one mirror. `lying({ y, seen, outline })` is a flat thing you see yourself in; they all share one camera and a picture every other frame (one a frame while you walk or turn, or somebody walks on a `trod` one, which then goes first and is never more than a frame old; never two), so don't give anything a mirror camera of its own.
  - What's in it: things on the `MIRROR` layer (`reflects(meshes)`), the herds near the fountain (`reflectHerds()` in `crowd3d.js`), whoever's walking close by, and you. `MOST` draws a picture, and nobody whose shaders haven't been drawn before: the mirror's never the first to ask for one.
  - `photograph()` and `pictureFrame()` draw into a target three.js takes for the screen, so the same shaders do for both. Draw the hall into some other kind of target one day, and this one has to match it.
- **`js/shadows3d.js`:** 🌗 the hall's one directional light and its soft shadows. Two pictures of the same light: the still one (the whole floor, drawn once) and the near one (round you, every frame).
  - **Something new that stands still in the hall** casts from the still picture: anything in the hall's `Kit` that stands on the floor does by itself, anything else goes in with `castStill(geometry)` or `castMany('stood' | 'sat' | 'machine' | 'stool', spots)`. Never give it `castShadow`: that's for what moves, and it's a draw every frame.
  - It patches three.js's shader chunks when the file's read, and a light's `shadow.radius` says how its shadow's drawn (1: three.js's own). The hall's second `DirectionalLight` gives no light, it carries the still picture: never hide or remove it (every shader in the hall over again). The shaders take the second sun that casts for that picture and work nothing out for it, so no other scene gets two that cast.
  - `casinoShade` goes into every lit shader in the casino, so whatever you put in it a new player waits for behind the curtain. One call per picture, and loops the compiler can't count beforehand (it writes the others all out, once per tap).
  - What never catches a shadow in the hall (crowds and anything else instanced, anything with bones, the people's own material) has none of it in its shader: `onBuild` in there. Want one of those to catch one? Take it out of that rule, or `receiveShadow` does nothing.
  - A room's own light only needs `castShadow`: `soften()` sees to its edge.
- **`js/shafts3d.js`:** 🔦 light in the air. `beams([{ from, to, r0, r1, color, k, fade, edge }])` is any number of them in one draw (`k` how bright, `edge` how clear its sides are: against something bright or gold it wants both), `smoke(zones, floor)` a thin layer over a stretch of carpet (its `color` and `k` are what you see on the screen, 0..1; `torn` how much clean carpet there is between the banks. Never let a pattern per pixel decide where a sheet lies: it's a mesh of dots on every chair leg). The hall's own (`late: true`) isn't there behind the curtain: `bringLater()` in `js/world.js` makes it ready once that's up, and then it fades in. That's the way for anything pretty in the hall that nobody needs to wait for. Out well over anybody's cards, never a veil. Both files follow `js/quality.js` live, with nothing to compile; `casino.fxLight.shadows()` / `.fog()` switch them for a before and after.

## Server and deploys

- **`server/rooms.mjs`:** the 👯 Friends room server, with no dependencies.
  - It **deploys to Azure automatically** when `server/` changes on master (`.github/workflows/deploy-rooms.yml`).
  - Keep it backward compatible with older clients.
  - Sanitize every field a browser sends.
- **The site:** static, served as-is on Vercel (`vercel.json`).

## Style

- **Comments:** short and friendly, saying *why*, in the game's own voice.
- **Code:** match the surrounding code, and don't add dependencies or a build step.
- **README.md:** keep the controls table and the file list up to date when you add or change something players or developers see.
