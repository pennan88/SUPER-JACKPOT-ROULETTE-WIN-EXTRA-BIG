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
  - Available: arcade, ball, brawl, compile, dream, drunk, drunkdial, floor, gameshow, goat, happenings, heist, house, music, pong, reels, rival, rodeo, rooms, stonks, strategy, style.
  - Run the ones for what you touched, and always `check-rooms.mjs` after touching `server/` or `js/online.js`.
- **In the browser:** run headless Chrome, and **keep the game muted**: `--mute-audio` and `localStorage['fr.muted'] = 'true'`.
- **Debug handles:**
  - `window.casino.go('blackjack')` walks you to a room;
  - `casino.here()` is the room you're in;
  - `casino.you` is the first-person controller (`.pos`, `.yaw`, `.pitch`, `.route`);
  - `casino.wings()`, `casino.booze`, `casino.waiter`, `casino.derby()`.
- **The user's computer lags under load.**
  - Don't run several headless browsers at once.
  - Subagents run **one at a time**. They write the code first and do **one** short headless test at the end, not screenshot loops.

## How the 3D casino fits together

- **`js/world.js`: one casino, one renderer.**
  - The roulette hall is the base scene. Each room is its own THREE scene (its own units), drawn into the hall through matrix `wing.M`, scaled so the room's `eye` height equals yours (`EYE_H`).
  - `addWing()` registers a room.
  - **Building rooms:** rooms are built near you or in idle time, and they stay built (venues reset when you're far away). A new room's shaders are compiled with `compileAsync` before it's drawn. Share the casino's reflection map with `roomEnv()`; never create a new PMREM per room.
  - **One line for the GPU:** anything made ready in the background (shaders, pictures, first draws) waits for `myTurn(who, rank)` or `inTurn()` in `js/compile.js`, a little at a time, and calls `leaveLine(who)` when it's done, so two of them never land in the same second. A shader waits with `toMake()` instead (or asks `roomToMake(rank)` before every single one): only so many are in the making at once, or they take every core and the casino stands still. Want a quiet moment as well? `quietTurn()`, never an idle callback of your own: a busy browser's come so far apart that you lose your place. What's for later (rank 0-1) waits till an event's over. A room or an event's scene goes through `readyRoom()` or `lookOver()` in `js/world.js`. Never ask the GPU something that waits in a frame (`getProgramInfoLog`, `getImageData`, a program that's still linking).
  - **Shader errors** aren't checked by default (asking waits for the GPU). Writing a shader? `localStorage['fr.shaderlog'] = 'true'` and reload.
  - **The game view:** `seat()` glides your eyes into a room's game camera (`room.camera`) while its game has you.
  - **Your body and others:** `frameHooks` runs after the camera moves (your body, other players).
  - **Effects over it all:** `overHooks` runs once the casino's drawn. `js/flair3d.js` draws wins, YOU DIED, medals and trophies there, from your eyes, in the same canvas. Never add a second canvas or WebGL context for an effect.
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
- **Shared blackjack:** in a room, `server/rooms.mjs` deals (`r.bj`, `POST /rooms/CODE/bj`, the snapshot's `bj`); js/blackjack.js `sync()` draws it and sends acts through `online.bj()`. Solo play is the local game. Join or leave a room with the table open (it's opened behind the loading curtain) and `relink()` turns it into the room's table or back, between hands.
- **Friends' roulette chips:** online.js `onGhosts` → table3d.js `setGhosts()`.
- **Friends' games:** each game's `shared()` (slots, rodeo) goes out as `state.game` (sanitized by `cleanGame` in `server/rooms.mjs`). others3d.js hands it to `room.watch(game, name, look)` of the room they're in: Dragon Rush shows their grid, the bull (rodeo3d.js) carries them.
- **`B`, third person:** `view.third` in you3d.js. Any game that takes you switches it off.
- **`js/phone3d.js`:** the phone (`T`, or `P`), out of your pocket and held in your left hand, with your right index finger tapping. The hands are your own (`body3d.js armsOf()`, one arm each, the sculpted ones of `hand-rig.js`), under the phone's own lights in the `own` material, never the `near` one (it'd put the fingers behind the phone in front of it). `HOLD` is how it's held, per body, with a case and without: change the hand or the handset's size and it needs measuring again. One clock runs it both ways (`u`, 0 in your pocket to 1 up): turn it round whenever you like. Drunk, it's harder to use: sway, lag, and taps land where the finger actually is.
- **`js/fpcontrols.js`:** WASD and Shift to run, mouse, drag or Q/E to look, the crosshair, and map routes.
- **`js/hall3d.js`, `js/scenery.js`:** the hall, the archways, the table, the slots and the lights.
  - Keep draw calls down: instance or merge repeated things, and don't add a light per object.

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
