# Judge log

## [heist-show] round 1: fix-all
- Why: Both events now work first-person with every control built into a prop and no HTML buttons. But five of QA's six findings are must-fix. Each is a new hitch where origin/master had none (venue-heist.json and venue-show.json: 0 long tasks), something unreadable, or something blocking the view. The worst is the 673/740 ms cold heist walk-in, which is far over the 250 ms line.
- Let through (known issues):
  - Laser-run draw calls are 64 (earlier 36). That is trivial next to the casino's 430-650, lasers p95 is 2.0-2.4 ms, and heist walk draws went down (566-640 vs 682).
  - Mouse is free during both events (point and click props, no locked crosshair), the same model as the kitchen and hotel.
  - Unused `.hs-*` / `.gs-*` overlay CSS left in style.css (cosmetic dead code).
  - flair3d.js pump long tasks after the curtain (131/114/176 ms) come from integration's flair-fx, not this task.
  - Standalone (place=null) mode was not reachable from the UI and was not tested.
- Sent back to fix:
  - Heist walk-in freeze: cold 673 + 740 ms; warm reload 162/82/51 and 122/86 ms. The cause is synchronous program links (getProgramInfoLog) because the room is drawn before compileAsync/warmUp finishes.
  - gameshow3d.js:107 idle paint (wheelFace + crowdSheet in one callback): 70-78 ms on every load, after the curtain.
  - Game show walk-in: cold 125 ms; warm second visit 51/52 ms from the gameshow.js 1400 ms setTimeout studio build plus the next render.
  - Speech bubbles unreadable: about 45x18 px on a 1077x774 view (studio and heist). The studio bubble overlaps the APPLAUSE sign.
  - Crew whiteboard easel stays in the laser corridor and covers about a quarter of the view, and the arm clips into it.

## [room-prebuild] round 3: fix-some
- Why: On a warm shader cache the branch does its job: first visits have no long tasks and steady state is unchanged. On a cold load (a new player's first session) two things are worse than the original. First, the late prebuild keeps working in the background for 28-104 s after the curtain lifts, in repeated 100-160 ms chunks plus one 569 ms freeze while the player stands at the table. The baseline has no long tasks after the curtain. Second, cold load reached 11.77 s against the 10 s limit. The cold first-visit hitches that remain (blackjack 300 ms, rodeo 293 ms) are one-time and much better than the original's 520 ms and 1242 ms, so they are let through.
- Let through (known issues):
  - Cold first visits after prebuilt().done: blackjack 300/300/148 ms, rodeo 293 ms. They happen once per new player (baseline: blackjack 520/220/193, rodeo 1242/487/411). Slots and pong are clean, warm first visits are clean, second visits are clean.
  - Warm load is slower: 'Take my money' at 7.0/7.4/7.1 s against the baseline's 4.2 s. That is under the task's 10 s limit, and it pays for removing the 2 s Dragon Rush and 0.86 s blackjack freezes.
  - flair3d.js pump() idle chunks of 52-87 ms after the curtain. This code came from swarm/integration, not this task, so it goes to whoever owns flair3d.
  - The flat dark-green header band in the receipt, sink, heist and hotel views is pre-existing page layout outside this task.
- Sent back to fix:
  - No stutter after the curtain on a cold load. Use QA's steps: qa/tools/edge-restart.sh 9201 qa/profile-5201 (fresh profile, --disable-gpu-shader-disk-cache), then setup-cold.mjs <url> cold, then qa/tools/enter-idle.js, and stand still for 30 s. Today there are 12-13 long tasks of 50-162 ms (world.js idleMoment and lookRound steps: hall, blackjack, pong, studio, rodeo, slots and heist '(warmed)' L), plus LoAF no-script frames of 569/186/181/168 ms. The 569 ms frame lands at +542 ms after entering. Target: no task over ~50 ms (a stray one up to ~100 ms is OK). Finish the hall's own look round before the curtain, because the player is standing in the hall. After the curtain, background work must stay under ~8 ms of script per chunk, counting the work in the promise that idleMoment() resolves. A step that cannot be cut that small (a single shader compile or first draw) must not run in the background. Leave it to that room's first visit, which is waivable and already far better than the original.
  - Cold load under 10 s. Today 'Take my money' appears at 9.84 s and 11.77 s (sjr:ready 8.2 s / 9.0 s; baseline 8.74 s). The 1.6-2.7 s gap between sjr:ready and the button suggests work is still blocking the main thread after the deadline (pre-curtain long tasks reach 3168/3747 ms). Nothing large may start once CURTAIN is reached. The fix for the hall look round must not push cold load past 10 s.

## [drinks-vip] round 2: fix-some
- Why: The task is almost done. The drinks menu is a 3D book, the waiter delivers, bottles are paid up front, every drunk level (LEGENDARY included) is reachable, passing out happens in the world, and bug #8 is fixed. Two cheap, well-diagnosed problems are left, both in the task's own core flow, and this is only round 2 of 4. The booth walk hitch happens on every fresh page, warm reloads included. The original game had no walk in this flow, and the task's acceptance criterion is "no long task > 50 ms". The menu click also poking Dave is a misdirected click in the ordering flow. The Dragon Rush cost is pre-existing and not this task's.
- Let through (known issues):
  - Cold session, walking back from the booth to the table (casino.go('roulette') after the moet and dom parties): one 774 ms long task, plus 70 and 63 ms; drawsMax 902. Cause: three getProgramInfoLog stalls (249, 250 and 165 ms) from the Dragon Rush (slots) MeshPhysical/MeshStandard programs on the first view east. It is the pre-existing slots first-view cost (baseline 2060 ms on the first walk into slots) and did not reproduce after a warm reload. Owner: slots / room-prebuild.
  - Load after the curtain: cold had 115, 63 and 73 ms (shadow-map and uniform stalls in the first hall frames). One warm reload had 120 ms and 56 ms, and two had none. A 77-132 ms LoAF from the vip.js idle menu build had under 50 ms of script. Noisy, shared machine.
  - Friends (others3d) see you standing at the booth, not sitting. Cosmetic.
- Sent back to fix:
  - Freeze on the first escorted walk to the booth. Warm reloads had 114 ms; 84 + 71 ms; and cold had 130 + 53 ms. Expected: <= 50 ms. The cause is the blackjack (and rodeo) wing programs linking on first draw while the route draws those wings (drawn blackjack+rodeo from 0.2 to 1.0 s). warmHall() only covers the hall scene.
  - A click on the 3D drinks menu in your hands also pokes table-Dave behind it. For example, clicking Dirty Martini at (440,397) fired "Stop poking me..." on the same click. The cause is dave.js's own pointerup raycast, which has no occlusion check.

## [derby-goat] round 3: fix-some
- Why: The performance work is done and good. The derby is a real room drawn by the casino renderer, odds come from a worker, the derby's own shaders are warm before first sight, there are no new WebGL contexts and no canvas growth, the far statue adds about 15 draws, and warm sessions and visits 2-3 have no long tasks in the derby flows. SPEC 21 #7 is fixed and check-goat covers it. Two small, well-diagnosed problems are left, both in the task's own flow and both cheap. One is a functional regression: the Goat app's "race your goat" silently does nothing after a finished race, where swarm/integration always lined your goat up. The other is a dark block across the player's line of sight while watching the race. Both are must-fix by the rules, so they go back for round 4. Everything else can be waived.
- Let through (known issues):
  - First cold walk to and from the derby: long tasks of 922/238/97 ms (second cold session 1038/265/74). QA puts all 30 newly linked programs in the slots and pong rooms (plus rodeo and blackjack), whose archways first come into view on the way to the east wall. This is pre-existing first-view cost (baseline: slots 2060 ms, blackjack 860 ms) and belongs to those rooms' tasks / room-prebuild, not the derby.
  - Load after the curtain: 96, 78 and 55 ms (the hall's first frames). Other branches on integration show 60-777 ms here. Cold load 8191 ms (baseline 8735), warm reload 3722 ms. Not derby code.
  - The possible 200 ms right after 'WINS IT' in race 1, and 76 ms on leaving after race 1: the coder attributes these to flair3d's lazy level-up setup (outside this task). One-time.
  - Minor (QA): Space pressed before the odds arrive shows no "bookie's still doing sums" toast (the disabled START and the board header say it). F pressed within ~1.5 s of stepping back is swallowed (generic world.js seat easing). The standalone (non-casino) derby path is kept but cannot be reached in normal play, so it is untested.
  - Cosmetic: from far off the statue shows plain saddles without numbers. Dave and the name tags pop in about 3 m before the archway.
- Sent back to fix:
  - Goat app "race your goat" after a finished race (openDerby({enterGoat:true}) / casino.derby()). Steps: at the counter, enter your goat, bet, Space, wait for the result. casino.go('roulette'), then casino.derby(), arrive, F. The counter shows Next race; after Space you get 'Clear 🐐 Enter Toast · $50 🏁 START' with no '.gt-lane.you' row and no toast. Cause: the room persists and phase stays 'done'; greet() in js/derby.js (~line 752) only enters the goat when phase === 'bet' and clears `wanted` anyway. Fix: in greet()/want(), if phase === 'done' call next() first, or keep `wanted` until the next field is drawn. Expected: your goat is lined up in the next field.
  - Dark block on the counter mid-race: the chalkboard lean block in js/goat3d.js line 647, pbox(0.62, 0.2, 0.06, 0x2a1a10, 12, 1.12, -5.45), welded into the static mesh. It sits in your line of sight and covers the goats in lanes 1-2 (qa/shots/derby-r4-midrace.jpg, centre-bottom, the white goat in lane 1 is behind it). Lower or remove it, make it a light chalk tray, or hide it with the chalkboard. Expected: nothing dark between your eyes and the pack while you watch from the rail.

## [slots] round 3: accept
- Why: The task is done. Dragon Rush's menus, paytable and bonus screens are in-world objects. Free spins now give XP and spin events. There is one canvas (baseline 2), 448 draw calls against about 600 on integration, zero console errors, and simulate-slots RETURN of 99.4 % and 96.8 % on two runs. The walk-in shader first-use hitch from round 3 is fixed. What is left is the original 2060 ms first walk-in freeze, now split into small idle slices that land just over the 50 ms line: 2-4 hitches of 52-78 ms once per page load, plus a warm-up slice that is usually 60-97 ms. None of that repeats during play, and all of it is far below the original freeze. This is round 3 of 4, and the user said not to get stuck on hitches.
- Let through (known issues):
  - prepaint idle chain (slots3d.js prepaint(), `next` at ~2807). paintBuy (step #38, the 1024x1024 buy menu) takes 50-56 ms on 4 of 6 cold loads and 37-43 ms warm. The 190px emoji glyph batches (steps #5-#8, slots3d.js:2762-2769) take 52-78 ms on cold loads. This is pure CPU canvas painting, once per page load, in the hall or on the walk to Dragon Rush. Cold hall totals after the curtain were [], [59,72,52], [52,60,61], [71,64,65,53] and [54,62]; the baseline hall had none, but the baseline's first walk-in froze for 2060 ms. Future fix: one emoji per step, and paintBuy split into pieces the way epicSteps is.
  - prepareEpics (slots3d.js:2613, scheduled from slots.js:118, 5 s after the build). One epicSteps piece per idle callback takes 50-63 ms on cold loads. It is CPU only and runs once per load.
  - warmShaders idle slice (slots3d.js:181-215). Usually 60-97 ms, with one warm-reload sample of 247 ms (getProgramInfoLog blocked 238 ms on a basic/uv program linked 587 ms earlier). With a 15 s hall wait, 1 of 7 warm reloads had a 66-67 ms slice. The code already skips programs that are not isReady() before getUniforms, so the stall is probably inside r.compile() or the clip() blank render. It happens once per load, before the first visit.
  - simulate-slots RETURN swings between about 95 % and 109 % from run to run, because 300k spins is too few to smooth out the rare huge free-spin wins. Integration does the same, and the math is identical.
  - Integration issues QA saw on the walk are not this task's: a hall object compiled on the frame (world.js:575, up to 631 ms cold), the flair3d pump at 51-65 ms, the phone's first open at 551 ms with 2 new contexts, and roulette draws above the baseline.
- Sent back to fix: none

## [blackjack] round 3: accept
- Why: The task's goals are met and measured: at most 359 draw calls in a full split/double/side-bet hand (steady 261-294; the baseline had 742), in-world texts, correct signs (high limit min $500, no max), a quiet ban far away, a real Marco perk, steady p95 4.5-6.2 ms (baseline 21.8), 0 new GL contexts, 1 canvas, 0 console errors, smoke tests and check scripts pass. Both remaining failures are one-time shader first-use hitches that are better than or equal to the original. The escort freeze is the world.js hall/roulette compile on the first cold walk back, which already cost 745 ms on a plain walk back in round 2 (bj5205r2-coldreturn.json), so the escort does not add it. This is round 3 of 4, and the user said not to get stuck on hitches.
- Let through (known issues):
  - Cold first walk into blackjack (fresh GPU process, --disable-gpu-shader-disk-cache): one long task of 162 / 289 / 164 ms on arrival (getProgramInfoLog/getShaderInfoLog on first draw of the room's plain MeshStandardMaterial: avatar skin, 120a10 meshes), even though it was linked at load and table.hot was true. Baseline first visit: 520, 220, 193, 121, 117 ms (p95 62.1). Second and third visits: 0 long tasks. Warm reload first visit: 0 long tasks.
  - Pit boss escort walk back to roulette: cold 713 + 128 + 124 + 67 ms; warm 132 + 57 ms (one warm run had 106 ms). These are synchronous first-use compiles of the hall's and roulette's own programs in world.js (MeshPhysical PHYSICAL 257+257 ms, sprite 98 ms, standard+uv 166 ms). A plain cold walk back from blackjack already had 745 ms in round 2, so this predates the task. Rare flow (only when caught counting cards). Owner: world.js / room-prebuild (warm the hall and roulette programs for the return walk).
  - Unattributed 106 ms long task during one warm ban hand (dealer phase, no GL call over 15 ms); did not reproduce in 6 other hands; likely CPU contention from the parallel tester.
  - Standing at the roped-off arch during the ban repeats the "pit boss is watching the door" toast every ~6 s instead of showing an in-world sign. Far away there is no toast, so SPEC bug #4 as written is fixed. Minor.
  - The HTML .bj-title card overlaps the top-right controls panel while seated (shots/bj5205r4-after-split.jpg). Pre-existing, cosmetic.
  - "Achievement unlocked: Counted Out" shows up twice (~2.6 s apart) in QA's toast log in both ban runs. goals.js guards the unlock with earned[], and the log comes from a MutationObserver on #toast, so this is most likely a harness artifact. Worth a glance in a future pass.
  - Pre-existing outside this task: flair3d warm-up/celebrate, the phone's WebGL contexts, and 64-163 ms tasks after the casino curtain on a cold entry (integration shows the same).
- Sent back to fix: none

## [phone] round 3: fix-some
- Why: The phone is now what the task asked for: held in your hand and drawn by the one renderer, with 0 new WebGL contexts, a constant canvas count, a clean open/close, the Map fixed in every room and 0 console errors. Most of what is left is one-time first-use cost and is far better than the original first phone open (827/220/134 ms plus 2 new contexts). One item is not first use. The phone's own idle warm-up (screen3d.js firstDraws forcing `sm.needsUpdate = true` before every 4-object batch) makes hitches while the player just stands in the hall after the curtain, where origin/master had none (baseline longTasksAfterCurtainGone10s: []). It comes in repeated bursts on every load. That is a new hitch, worse than the original, so it can't be waived.
- Let through (known issues):
  - Map first open compiles about 20 programs: warm 59 ms (run 1), 216/126/99 ms (run 2), none (run 3); cold 234/132/95/87/80 ms. It happens once per session and is still well under the original first phone open (827 ms + 2 contexts, and the old map had its own renderer).
  - Reels first open: 58/51 ms with 3-5 shader links (warm, run 1). Clean on run 3.
  - Goat first open: one 36 ms link, task 67 ms (warm, run 1). Clean on run 3.
  - Store first tap 51 ms (max frame 67), Goals first tap 67 ms (max 83), warm run 1. Both 0 ms on run 3.
  - The goat pen and the Rot stage are still built new on every open (coder's known gap). QA saw no long task from them on later opens.
  - While the phone is up the casino's shadows hold still (coder's known gap, a cosmetic trade for draw calls).
  - The waiter's speech bubble uses the cached canvas rect, so it no longer follows the CSS head-bob or the drunk sway (up to 7 px). Cosmetic.
  - The built-in Messages/Cab/Food/Camera pages are not laid out ahead of time. QA measured no hitch from them.
- Sent back to fix:
  - Idle warm-up hitches while standing still after the curtain (screen3d.js:127 firstDraws < screen3d.js:208 frameHook < renderWorld). Warm reloads: [129, 94, 85], [54, 53] (42 ms of the 53 ms task in firstDraws; the 54 ms task is buildPhone phone.js:268 'slowly' > PhoneOverlay phone3d.js:322), [] (clean). Cold loads: 85, 95, 91, 68, 195, 67, 132, 63, 235, 72 ms and 76, 97, 204, 110, 172, 53, 130, 107, 53 ms. Each burst is 3 gl.getProgramInfoLog links of 44-58 ms in one frame. Fix: stop forcing the shadow pass in firstDraws. A forced pass also redraws every shadow caster in the casino on each batch. Never do more than one program link per frame (check renderer.info.programs.length after each batch and stop when it grows). One shadow-program link on an app's first open is acceptable. Target, measured with QA's enter tool (stand still 40 s after the curtain): warm reloads have no task over 50 ms from the phone warm-up (a lone ~55 ms one is tolerated), and cold loads have no task over about 100 ms and no repeating bursts.

## [overlays] round 3: fix-some
- Why: The design work is done and good. The ad plays on a trolley TV in the hall, TRADING HALTED is on the LED board, ON FIRE is a table effect, the happenings are props and people in the hall, and parking is a place you walk to. The jokes and numbers are kept. There is no full-screen layer, no new GL context, 1 canvas (baseline 2), 0 console errors, and load is faster than the baseline. Two things are worse than the original game and must go back. Entering the casino now hitches on every warm load: 366+148, 201, 123+74, 64 and 57 ms. The baseline had none, and the integration-only control had 72+53, 86+94, none and none. The cause is this task's own props3d firstUse, which still blocks 22-83 ms in getProgramInfoLog after the curtain. The ad (casino.broke(); casino.ad()) froze for 739 ms on 1 of 3 warm runs, which is worse than rounds 2 (393) and 3 (732). The original DOM ad had no freeze. The cause is the forced head turn to the trolley, which sweeps across hall wings that were never drawn (first draws and shadow-pass programs in drawWing). The first-trigger happening hitches are one-time and only one page in two, so they are let through. The next round is the last, so the fixes should be simple: remove work and avoid it, rather than build more warm-up machinery.
- Let through (known issues):
  - First trigger of a happening in a warm session: fire 102 ms on one page and none on another (a 96 ms LoAF with no single slow GL call). Pigeon 259+79+64 ms on one page; the 259 ms task has no script attribution. A smoke page had pigeon with none. Blackout, happy, stack, crash, ON FIRE and parking were all clean. This happens once per page and is inconsistent, with possible contention on the shared machine.
  - The ad trolley can take up to 12 s to appear if the warm-up is slow. A toast says it is on its way.
  - Without KHR_parallel_shader_compile or fences, warming falls back to first draw (the baseline behaviour).
  - Integration itself has 50-94 ms post-curtain hitches on 2 of 4 warm loads. They are not this task's.
- Sent back to fix:
  - Entering hitch (warm and cold). Steps: setup-glslow5208.mjs + enter-loaf5208.js, one headless Edge reloaded muted, click Take my money, then watch long tasks for 12 s after html loses 'ld-on'. Today warm loads 2-6 give [366,148], [201], [123,74], [64], [57], and the cold load gives 273 ms plus 9 more tasks of 52-115 ms. Attribution: onFirstUse < getUniforms < firstUse (js/props3d.js:193) < step (js/props3d.js:132) < RouletteWheel.frame, which blocks 22-83 ms in getProgramInfoLog/getShaderInfoLog. Fences plus isReady() do not make getUniforms non-blocking in Edge/ANGLE. Fix: never call getUniforms/firstUse after the curtain. Do it behind the loading curtain or not at all, and let the first draw do it. Expected: warm loads no worse than the integration control (no task >= 100 ms; most loads clean), and nothing over 150 ms on a cold load from props3d.
  - Ad freeze (739 ms). Steps: qa/tools run5208.sh ovad5208.js, 3 fresh warm pages with a 12 s settle, then casino.broke(); casino.ad(). Run 1 had [739,261,52]: a 250 ms uniformMatrix4fv in WebGLShadowMap.render, and getProgramInfoLog for 282, 262 and 161 ms in setProgram < renderScene < drawWing (js/world.js:496). These are first draws of hall wings while the sponsors turn your head (js/ads.js:338 turnTo toward PARK, and the yaw ease at ~473). warmTurn() does not cover shadow-depth programs or the first draw of a wing. Fix: do not sweep the player's view across wings that have not been drawn. Roll the trolley in where the player is already looking, or skip or limit the turn when the wings it crosses are not w.drawn yet. Expected: 0 long tasks >= 100 ms on all 3 runs (ideally none over 50 ms), with the trolley, the countdown and CLAIM ($100) still working.

## [dream] round 2: accept
- Why: The task's goal is met. The dream is now a first-person place drawn by the casino renderer, with 0 new WebGL contexts and 1 canvas. check-dream passes, bug #20 is fixed (stake 2 + floor(n/2), numbers 26+ hit the $500 cap, 0 pays $100), there are 0 console errors, and steady state is smooth. The smoke tests are all OK. The only thing left is a one-time wake hitch of about 100 ms, once per blackout (a rare flow), far below the original's dream (714/576/456/514/672 ms freezes plus its own WebGL context). It did not shrink from round 2, so another round chasing it has poor returns. Per the user's rule, it is waived.
- Let through (known issues):
  - Warm-session wake hitch: one long task of 85-124 ms (124, 118, 85, 109, 116 over 5 warm reloads) in the rAF next to 'waking'. It is primeWorld's final full drawFrame: first-use getUniforms on a few programs (~10 ms), lineUp 12.7 ms self, render-list sort 8 ms, uniform upload ~10 ms, shadow map 4.6 ms. A settleGPU slice is still running at that moment. Once per dream. The original game had 456-714 ms tasks in this flow.
  - Cold (no shader disk cache) dream: 93 ms under the white, 120 ms in the hotel 1.4 s after waking, warp max frame 67 ms. The original cold dream had 714/576/456/514/672 ms.
  - Cosmetic: a 15 px dark strip down the right edge during the dream (canvas 1101 px in a 1116 px viewport), caused by html { scrollbar-gutter: stable }. One-line fix for later: html:has(> body.dreaming) { scrollbar-gutter: auto }.
  - The white flash on waking can stay up ~0.3-1 s warm (up to ~8 s on a very cold machine) while the hotel's shaders are got ready.
  - Not this branch: slots3d.js idle builds of 53-57 ms during the dream in 3 of 6 runs (integration's Dragon Rush code). Phone first open is 650 ms + 2 contexts (pre-existing, matches baseline 727 ms).
- Sent back to fix: none

## [kitchen-hotel] round 2: accept
- Why: The design goal is met. The receipt is now in the world (it prints from a till on the kitchen counter, with a card reader beside it), there is no separate renderer and no new WebGL context, 1 canvas, and the hotel morning is first person (the card is on a 3D tablet on your knees). Points 3 and 4 work, the console is clean, and the kitchen warm and second visits are clean. Both QA failures are one-time first-use hitches that the player barely sees. The morning one happens while the eyes are still shut and is about the same as integration (85 ms). The cold kitchen one happens while you stand still during the waiter toast, before the walk, and is about half the original receipt's 715 ms freeze, which also came with a new GL context and a second canvas. Per the user's rule ("we don't need to get stuck on hitches"), both are waived.
- Let through (known issues):
  - Warm morning hitch: one 69-111 ms task per fresh page ([92], [77,64], [94,56], [111,62], [77], [69]; 51 ms on a second morning), on the first frame or two in the hotel while the eyes are shut. Integration control: [85]. Cause: the teleport to the wake spot puts you within NEAR of the studio venue, and world.js life() builds it synchronously (new Studio > gameshow3d.js buildWheel paint, 65 ms in measureText). A second frame of ~55-65 ms is a render-phase LoAF. Fix for later: while the eyes are shut, open the venues near the wake spot from an idle slice before go(). Cold morning: [153,121,64] (integration cold 104).
  - Cold-cache first casino.kitchen(): GPU-process stall of 186-393 ms (sessions: [393,189,137,54], [186 + 44-58 ms frames], [299,62]) during Stage3D.warmUp, while you stand still before the walk. A 92 ms hall first-use (getProgramInfoLog) comes later during the walk. Measured with --disable-gpu-shader-disk-cache. The second visit in the same session is clean. The original receipt was 715 ms + a new GL context + 2 canvases. Fix for later: compileAsync a few materials per task instead of the whole scene.
  - Cosmetic: the tablet body sits about 20-30 px off the pinned morning card (the card overhangs on the right). The ticket-screen text is small (9-11 px) but readable.
  - Minor: one unattributed 117 ms rAF task in the 3rd kitchen open/close cycle on one page (cycle 2 was clean; possibly contention). In a wash, new plates still create two 256x256 dirt textures each on first draw.
  - Merge note: if swarm/room-prebuild lands, its world.js warm()/prebuild() will conflict with Stage3D.warmUp in tab.js and world.js and should be reconciled.
- Sent back to fix: none

## [people] round 2: fix-some
- Why: The gameplay is done. All four characters walk up in the hall, blackjack and rodeo. There are no DOM cards, 1-4 and clicks answer, bugs #17 and #18 are fixed and check-rival covers lapses. There are 0 console errors, 1 canvas, no new GL contexts, and draw calls are at or below baseline. Two things the player sees are still broken, and both are cheap to fix. At the roulette table, where most dates start, the date stands where you can't see her. And speech bubbles are drawn under the fp-hint banner and the drinks panel, so you can't read them. Unreadable or invisible is must-fix. The perf is a clear improvement on the original and is waived.
- Let through (known issues):
  - Cold-GPU first walk-up hitches, script-only in rAF and not reproduced in 4 later runs: Dave 512 ms once, Preston 334 ms once (115 ms in another session, a program first use). The original had no walk-up people, and its first blackjack visit was [520, 220, 193, 121, 117].
  - First rodeo people walk-ups on fresh warm pages: 100-220 ms GPU-stall stacks on 2 of 3 pages ([204,200,75,219] and [107,52 / 110,81,60,53 / 130]) while another tester shared the GPU. Page C was clean, and same-page repeats and idle controls were clean too. The original rodeo first visit was [1242, 487, 411...].
  - First blackjack visit with people following: [259,133,59] on a cold GPU, [56]/[59] warm, against a baseline of [520,220,193,121,117]. Steady draws are 294-331 against 742.
  - Warm-reload noise after the curtain (58-195 ms, slots3d idle prebuild and a first drawAll uniformMatrix4fv stall). This is the same harness noise as on other branches.
  - Earlier waivers still stand: nothing shows which person 1-4 goes to when two ask at once; 1-4 answers people instead of picking a chip; some notices are flat toasts and flair3d overlays; unused .dave-bubble CSS; straight-line room walks; the person steps through the velvet rope with no hop.
  - Not attributed to this task: a large cowboy-hat figure against the camera on the left in the rodeo.
- Sent back to fix:
  - Date's spot at the roulette table. In the default view (you at (0,17.2), yaw 0, pitch -0.62), casino.date() with fr.gf not dating stops her at (-20,0), and so does page load while dating. Her chest is at screen x -0.90, hidden behind the red chairs and rope, and only an edge bubble with an off-screen tail shows (qa/shots/pp5213r2-date-hall.jpg, pp5213r2-date-default-left.jpg). spotNear() counts |chest.x| <= 0.9 as in view, and turnOf(a-from)*0.8 pulls her toward the side she walks in from. She must end up visibly in frame like Dave and Preston at about (-14,-8), with her bubble beside or over her. Use a tighter in-view margin (about 0.75), a smaller from-side weight, or an occlusion check.
  - Bubbles covered by HUD panels. The HUD list (people3d.js line 33) only has .ctl-card.on, #history and #result.show. (a) On a fresh page before clicking, casino.dave() then casino.dave.borrow(): the .fp-hint banner at top centre covers his question and answer 1. Scarlett's opener is covered the same way (pp5213r2-dave-borrow-hall*.jpg, pp5213r2-date-hall.jpg). (b) In the rodeo, turn your back while Preston asks: the edge bubble's 'Decline' row and the 'press 1-2' line are under the drinks panel at bottom left (pp5213r2-dave-behind-rodeo.jpg). Add .fp-hint (while shown) and the drinks widget to the rectangles bubbles keep out of, so every line stays readable.

## [heist-show] round 2: fix-some
- Why: Round 2 fixed the real problems: the walk-in freezes, the idle paint, the easel and the bubble size. Warm and second visits have 0 long tasks for both events. Both events play fully first-person with controls built into props, with no HTML buttons and no new WebGL contexts. One playability bug is left: during the laser run, the dial and the getaway, the wrist watch (heat, clock, lives) sits completely under the drinks panel (.bar-hud), so the player cannot see the core game state. It is a cheap fix and must be done. Everything else can be waived.
- Let through (known issues):
  - Cold first heist walk: one hall render hitch of 274 / 236 / 192 ms. Program spy pins it on the slots room's MeshPhysical program (126 ms) and a hall 'basic' program (31 ms). This is pre-existing hall/slots warm-up and better than integration (385 ms + 269 ms). It is one-time cold use. Left for the slots owner / lead.
  - Cold first casino.show(): one 56 ms render frame at +1590 ms while the studio is still unprimed. Cold first getaway: one 52 ms frame (21 ms texSubImage2D). Both are one-time first use.
  - Heist bubbles are about 307-327 px (28-30% of a 1085 px view), not the 360+ px the coder claimed. QA says they are readable.
  - On the getaway, Grandma's head (riding pillion) fills the lower-left third of the view. Cosmetic.
  - On the show, the APPLAUSE sign is partly under the controls card until Chip's round 2. Cosmetic.
  - The podium sign still says 'BUY-IN $100' after you buy in. Cosmetic.
  - The studio key light no longer casts shadows, a trade-off made to avoid shader compiles.
  - Rooms rely on KHR_parallel_shader_compile, and the Primer forces after 10 s. Without the extension, a cold-cache stall can move into an idle callback.
- Sent back to fix:
  - The heist wrist watch is hidden under the drinks HUD. Repro: headless Edge at 1116x794 (canvas 1085x550 at top 126), casino.heist(), press Enter at the door, wait 6 s into the laser run. heist3d.js placeHud() puts the watch at screen (103, 593). .bar-hud covers left 12, top 458, right 170, bottom 655 and is always shown, so no HEAT and no timer are visible (qa/shots/hs5212r2-heist-watch.jpg vs hs5212r2-heist-watch-nohud.jpg). Fix: hide .bar-hud (and any other bottom-left HUD panel) while body.in-heist is set, or move the watch to where no HUD panel can cover it. The watch must be readable in lasers, dial and getaway, and the drinks panel must come back after the heist.

## [room-prebuild] round 4: accept
- Why: This is the last round, and the branch is a clear improvement for the player. The 2 s Dragon Rush freeze and the 0.86 s blackjack freeze are gone. Cold first visits went from 520/1242/2060 ms in the original to 65-393 ms, warm first visits are 50-112 ms, and second visits are clean. The round-3 complaint about background work after the curtain is fixed: no world.js long tasks after the curtain in any run. Steady state is better than the original: 318 draws in blackjack vs 742, 1 canvas vs 2, 0 new GL contexts, 0 console errors. Everything left is either a one-time first use, a rare flow, or numbers QA itself puts down to a machine at 100% CPU, where program links took about 340 ms instead of 20-50 ms. Rejecting now would throw away all of those gains.
- Let through (known issues):
  - Cold wake-up in the hotel (a reload with fr.leftDrunk set, on a cold shader cache): long tasks of 2073 ms (+208 ms after the curtain) and 2348 ms (+3784 ms), both render frames (qa/r5201r4-cold2.json). prebuild() had done nothing on that load because modules finished at 8.6 s, after CURTAIN = 8 s. The cause is the coder's known gap: primeWorld draws the hotel 'solo' view before world.js warm() is done. This flow is rare: you have to have played before to have leftDrunk set, and that normally fills the shader cache too. It was measured once, under heavy contention, and there is no integration control run. TOP FOLLOW-UP: make primeWorld/solo wait for warm() of the room you wake in, then re-measure on a quiet machine.
  - Rodeo cold first visit: 393/202/86/85/71 ms (baseline 1242/487/411). This is a one-time cost, about 3x better than the original.
  - One unattributed 4591 ms freeze during the walk to the rodeo on a warm reload, right after the first visits to blackjack, slots and pong (qa/r5201r4-warm2-first.json; LoAF shows 4590 ms of script in onAnimationFrame, with no slow GL call and no program-link stall). It did not come back in 3 later rodeo first visits (93 ms, none, 158 ms max). It happened at 100% CPU. Re-check on a quiet machine. If it comes back, it must be fixed.
  - Warm first visits still have 50-112 ms tasks: blackjack 54-73, slots 53-80, pong 50-88, rodeo 64-93, show 112/65/52 (first run only), morning 74/56, kitchen 54. They happen once and are far better than the original. The cause is that prebuild() rarely finished before CURTAIN on the contended machine (4 of 6 warm loads).
  - Load time: warm 'Take my money' at 8.0-8.7 s (one at 10.3 s) against the baseline's 4.2 s. The curtain waits up to CURTAIN = 8 s for prebuild. This is under the task's 10 s limit and is the price of the hitch-free rooms. Cold: 9.2/11.8/21.4/22.9 s against the baseline's 8.7 s. QA puts this mostly on module loading under contention (loadEvent 8.6-21.9 s, sjr:ready within about 0.7 s after it), not on this task's prebuild. Re-measure on a quiet machine. Possible follow-up: make CURTAIN relative to loadEvent, or have prebuild yield earlier.
  - Small tasks after the curtain (50-139 ms, one cold run at 206/203/229 ms with a 196 ms useProgram) come from slots3d prepaint, stonks paint, GC and render frames, not from world.js.
  - Kitchen is warmed by a rehearsal rather than adopted as a prebuilt spare. On a fresh cache the room you're in is warmed twice (Stage3D.warmUp and world.js warm()). Both are known gaps from the coder: duplicate work, but harmless.
  - Phone first open 990/771/248 ms with 2 new contexts is integration's phone code (baseline 827/220/134), not this task.
- Sent back to fix: none

## [phone] round 4: fix-some
- Why: Round 3's send-back (hitches during idle warm-up in warm sessions) is fixed. The phone is now a good first-person object in your hand: 0 new WebGL contexts, a constant canvas count, the map works in every room including pong and shows Beer Pong, and there are 0 console errors. The one thing left that can't be waived is a 3 s freeze while standing still in a cold session. It comes from the phone's own warm-up, the original game had nothing like it, and the fix is small and well located. Everything else is a one-time first use under about 200 ms, or something QA puts down to CPU and GPU contention.
- Let through (known issues):
  - App first opens on a warm page after 25 s idle (appfirst-all, 18 apps x3). Open 1: map 116/74/55 ms with 22 program links (the map still isn't pre-warmed after 25 s), reels 58/56/55 (6 links), store 131, goals 132 (flair3d pump, not the phone), online 90. Open 2: map 96/65/59/57 (0 links). Open 3: clean. Baseline first phone open was 727 ms plus 2 new contexts, and Style was 835 ms. Possible follow-up: put the map earlier in the idle warm-up queue.
  - Bank: 216 ms on its first open (212 ms rAF script, 0 links) and 316 ms on its second measured open on another page. The CPU profile shows world.js drawAll > setProgram native stalls while the phone is up. It didn't reproduce on every run, and another QA's uncapped Edge was sharing the CPU and GPU. Re-check on a quiet machine; if a bank open goes over 250 ms there, fix it.
  - Map first open in the pong room: one 70 ms task. Map first open 2 s after the curtain: 69 ms and 51 ms.
  - Phone open/close 3x: single tasks of 97/87 ms on open and 67 ms on close in some runs. A profiled run had 0 tasks of 55 ms or more. Open p95 is 8-13 ms.
  - Cold idle warm-up: links happen one per frame, with tasks of 50-97 ms between rests (for example [52,62,80,94,64,51,50,50,53]). Integration control cold: [203,66,200,50].
  - Cold run 3 had an unattributed 2692 ms rAF stall with no slow GL call and no link recorded. It couldn't be tied to the phone. Re-check after the fix below.
  - 5 canvases at rest instead of the baseline's 2. The extra ones are 2D park canvases, not WebGL, and the count stays constant.
  - Cosmetic: the right-hand fingers cover a little of the screen edge.
  - Coder's known gaps: snapshot()/portrait() still render a whole scene at once (not used during the idle warm-up; the Dave wallpaper snapshot runs only if that wallpaper is picked). An app's first open on screen can still link one shadow program.
- Sent back to fix:
  - 3006 ms freeze while standing still, cold session (1 of 6 cold runs; qa/tools/edge-restart.sh 9203 qa/profile-5203, then CDP_PORT=9203 sh qa/tools/r6run5203.sh ../enter5203-r8cold1 30000). A 3015 ms task at +8749 ms after the curtain, with gl.getProgramInfoLog at 3005 ms, inside firstDraws (js/screen3d.js:202) from the frame hook (js/screen3d.js:247). It was the first draw of a ShaderMaterial program that compileQuietly had queued 1026 ms earlier and that was still linking. firstDraws/prime must never draw with a program that hasn't finished linking. Before rendering a batch, look up each material's program (renderer.properties); if it exists and isReady() is false (KHR_parallel_shader_compile COMPLETION_STATUS), don't consume the item. Leave it for a later frame, keep the queue moving, and give up after a few seconds so it isn't retried forever. Acceptance: 6 cold runs plus 3 warm runs of the same script, with no phone-attributed task over 250 ms and the target around 100 ms. Warm runs must stay as clean as round 4.

## [heist-show] round 4: accept
- Why: This is the last round, and the task does what it set out to do. Both events are fully first-person, with the controls built into props: the balaclava, the dial, the scooter, the podium keys, the buzzer and the wheel. There are no HTML button overlays, no new WebGL contexts and 1 canvas at rest (baseline 2), and check-heist, check-gameshow and all 18 checks pass. Real input gives 0 console errors. The round-2 watch-under-HUD bug is verified fixed. Second visits, warm reloads and all the play phases (lasers, dial, getaway, buy-in and wheel) have 0 long tasks in quiet runs, and draw calls are below baseline. The two items left are one-time cold-cache first-use hitches. Both are far below the original's freezes (slots 2060 ms, goat derby 829 ms, phone 727 ms) and neither repeats during play, so I am not spending another round on them.
- Let through (known issues):
  - gameshow3d.js idle painter (paintSome/slowPaint, the first FACE wheel wedge, which uses 900-weight Georgia and an emoji) gives one long task after the curtain on cold loads only: 125 ms and 78 ms, in 2 of 6 cold loads, at about +770 ms after the curtain. Warm reloads have 0. It is a one-time font/emoji first use. Cheap follow-up: warm Georgia and the emoji on a 1-glyph canvas during loading, or paint FACE before the curtain.
  - Cold first heist walk-in: one render frame of 152 (contended) / 171 / 167 / 250 ms at +135 to +276 ms after casino.heist(). In the profiled 167 ms run, 163 ms is one drawElements inside WebGLShadowMap.render (world.js drawAll) while the heist room is still unprimed. That is the same pre-existing hall/slots first-view cost waived in round 2 (274/236/192 ms; integration 385+269 ms), so this is better than before. The single 250 ms run held a 245 ms getProgramInfoLog right after a 10 ms heist3d Primer slice; a link to the Primer's renderer.compile() is not ruled out. Second visits and warm reloads: 0 tasks over 50 ms.
  - Heist3d Primer idle slices are 7-10 ms. One 127 ms slice (89 ms getProgramInfoLog) appeared on a CPU-contended warm reload and did not come back on a quiet machine.
  - Contended-only frames: lasers 66/59/58 ms once, cold getaway 133/125/118/109/59 ms once. A profiled re-run of each was clean.
  - If the curtain lifts before a spare scene is primed (cold shader cache), the Primer finishes in idle slices of 6 ms or less after the curtain.
  - Load: 'Take my money' takes about 8-9.6 s cold and 8.2-9.4 s warm (baseline 4.2 s warm, 8.7 s cold). The extra warm time is integration's room-prebuild curtain, which was already accepted there.
  - Cosmetic, already waived: Grandma's head covers the lower-left third of the getaway view; the podium sign still says BUY-IN after you buy in; the green header band shows above the heist view; the studio key light casts no shadows.
  - Retired events keep their materials for good (integration's retire() design).
- Sent back to fix: none

## [regulars] round 1: fix-some
- Why: The feature works and looks good: all VEGAS and DAVES regulars sit at their games and walk the aisles, there are no new WebGL contexts and no console errors, check-rooms passes, and the server stays backward compatible and sanitized. Two things still block it. Marco visibly blinks and pops onto his stool, which is a glitch in the task's own feature. The regulars also add 30-110 draw calls, so the roulette seat and the hall are worse than both the baseline and integration. The Friends portrait idle tasks are a one-time cost on join and already better than integration's single 171-180 ms task, so they go through as a known issue.
- Let through (known issues):
  - Joining live through phone > Friends: per-face portrait idle tasks of 35-52 ms, the first up to 146-147 ms (runs [146,67,52], [57], [52,51]). This happens once per join and is better than integration's single 171-180 ms task in EventSource.onroom.
  - Marco is hidden while the blackjack game isn't open, and Carl is hidden while Ol' Payout's room isn't built. You can't see into either room from the hall.
  - Getting up from a blackjack stool slides the regular to where his walk starts, over about 0.5 s.
  - Cosmetic nit: the hall now has two Big Tonys and two Grandmas (the crowd NPCs 'Big Tony' and 'Grandma Edna' next to 'Big Tony 🤖' and 'Grandma 🤖').
  - Pre-existing and not this task: in a shared room the rope goes up across the rodeo, blackjack, pong and derby archways while the ball is rolling, and casino.go('rodeo') stalls at (-97,0) (2 of 6 runs). Also the phone's 2 WebGL contexts per open, integration's idle-prebuild hitches (up to 550 ms with no room, a 424 ms getProgramInfoLog once), and the cold 'Take my money' time of about 9.5-10 s.
- Sent back to fix:
  - Marco's blink and pop on returning from a stroll. In js/others3d.js around line 401, `p.walk ? null : guestSeat(...)` hides him for 56-120 ms while s >= ms and before the server's walk:null arrives, and he then pops onto the stool (reg5214r4-watch-bj.json: out at (-67.8,106.4) at 16969 ms, in at (-69,108.5) at 17083 ms). On a mid-stroll join, p.rest is set to doorway(blackjack,22), so he walks back there and pops about 50 units to (-21,108.5) (reg5214r4-watch1.json, 22027 to 22146 ms). Keep him visible at the path end, or ask guestSeat for the stool even while p.walk is set, and plan the walk back to the stool he will actually get. Verify with qa/tools/reg-watch.js WATCH_S=60 in blackjack.
  - Draw calls are above the baseline and integration. Each regular is 15-24 visible meshes with castShadow on, against 7-10 for a crowd NPC. With VEGAS joined: roulette seat 476-530 (integration with no room 442-465, baseline 430; hiding the regulars gives 444), hall after closing the phone 541-556 (integration 442-446), walking back to roulette 657-707 (no room 568-587, baseline 570). Merge each moving part across cloth kinds into one vertex-coloured mesh, and/or turn castShadow off on small parts, to get to about 8 draws per regular. Those three views must end up no higher than integration with no room.

## [regulars] round 2: fix-some
- Why: Round 2 fixed Marco completely: no blink or pop, and on a mid-stroll join he walks back to his real stool. The merged meshes took each regular from 15-24 draws down to about 6-8, and the roulette seat now matches the no-room figure (466 vs 465). There are 0 console errors, 0 new GL contexts, steady p95 is 4-10 ms, and the smoke flows are clean. One thing is still worse than the original game: draw calls. The walk back to roulette is 611-662 (baseline 570, no room 568-594), and the hall after closing the phone is 458-479 (integration 442-446). That is a never-waive rule. A cheap fix that also clears a cosmetic nit should be enough: stop drawing the crowd copies of the three people who now walk around as regulars.
- Let through (known issues):
  - Joining live through phone > Friends: portrait idle tasks, once per join. Runs gave [208,116,116,53], [119,77,77,72], [72] and [64]. The 208 ms happened only once, on the first portraits in a cold GPU process while another QA run was live on the machine. It is under 250 ms, one-time, and not part of normal play.
  - Marco is hidden while the blackjack game isn't open, and Carl is hidden while Ol' Payout's room isn't built (unchanged from round 1).
  - Getting up from a blackjack stool slides the regular to where his walk starts, over about 0.5 s (unchanged).
  - Marco's stool is held while he is out on a stroll, so a blackjack bot on it gets up at the next betting round. This matches how friends' stools work.
  - Integration's idle-prebuild hitches: 519 ms cold in people3d.js:932, and 172/227 ms warm before any room is joined. These are not in this diff. Also the one 324 ms frame after the phone closed (run 2 only, not reproduced in runs 3-4 with the frame-hook spy, where the others3d hook peaked at 27 ms).
  - Pre-existing, not this task: in a shared room the rope goes up across the archways and casino.go('rodeo') stalls. Also the phone's resting canvases (5, the same with and without a room) and the cold load of about 9.2-9.4 s.
- Sent back to fix:
  - Draw calls still above baseline/integration on 2 of the 3 round-1 views. Walk back (__walk('blackjack'), then __walk('roulette'), then 2.5 s): 611-662 with VEGAS, against 568-594 with no room and 570 for the baseline. The regulars' meshes account for about +25 a frame (hide-A/B 589-616). The hall after closing the phone (reg-join.js, 12 s) is 458-479 against 442-446. Fix: while a 🤖 regular with the same persona is in the room, don't build or draw the matching crowd NPC. Big Tony, Grandma Edna and Lucky Linda are defined in js/blackjack.js:129-132 and used by the people3d crowd. This also removes the two-Big-Tonys/two-Grandmas/two-Lindas nit. If that isn't enough, hide name tags beyond a distance as well. Pass bar: both views at or under integration with no room (walk back <= ~594, hall <= ~446-465), and the seat stays at about 465. Check with qa/tools/reg-hideab.js and reg-join.js. Leaving and rejoining the room must bring the crowd copies back without a long task.

## [arcade] round 1: fix-some
- Why: Everything the task asked for works and is nice to play. Both cabinets play first-person, check-arcade passes, SPEC 21 bug #11 is fixed (rope while the ball rolls or chips are on the table; reduced-motion tower still sways and falls), there are 0 console errors, 0 new WebGL contexts, and no warm long tasks. The one failure is a regression we can't waive: the inHall arcade room adds about 47 draw calls in the hall from places where you can't see into it. That puts the walk back to roulette above both integration and the original game (674/677 vs integration 596, baseline 570).
- Let through (known issues):
  - Cold first visit to the arcade: render frames of 132, 51 and 51 ms, plus one 55 ms frame in the cold steady state. These are cold-only first use and gone on warm or second visits.
  - Cold load: frames of 136/58/63/133 ms after the curtain. Integration has 156/280 ms here, so this is not a regression. Prebuild adds 'arcade' 51-142 ms and 'arcade (room warmed)' 102-432 ms behind the loading curtain. 'Take my money' comes at 8.13 s cold, the same as integration and under the 8.7 s baseline.
  - The 91 ms task in Spot Me, Bro round 2 happened during a CDP screenshot and did not come back.
  - blackjack first visit: one 51 ms task. Steady draws 293, against a baseline of 742.
  - Cosmetic: the generic 'Click to play' banner covers the top of the cabinet screens in headless runs without pointer lock. 'x10 is the ceiling' is partly hidden by a tall tower. You have to step off before switching cabinets ('already at bonk'). A perfect bot nets +$80 a round in Spot Me, Bro (existing design).
  - From the coder's notes: the hall-side ARCADE sign overhangs the room's south corner by about 0.25. The archway faces west, so from the roulette spot you see it from the side. Nothing builds the room in small chunks if it misses the curtain. whereNow() reports 'roulette' inside the arcade. CLAUDE.md still calls the arcade an overlay (it's the user's file).
  - Not run in the browser: the cabinet refusing while a shared room's ballOut is set. The code path (rolling() checks spinning||ballOut) is there.
- Sent back to fix:
  - Hall draw-call regression: the inHall arcade room is drawn when its archway faces away from you. Gate it in world.js inView()/seen(). For an inHall wing, draw it only when you're inside it or the camera is on the archway's open side (ARCADE out 'e', archway at x=-40.25: camera.x < at[0] + a small margin), and also apply covered(). Optionally merge the room's 47 static meshes per material. Acceptance comes from QA's qa/tools/arc-poses.js and arc-back.js. The poses must be no higher than integration: G 342 (now 396), B 279 (336), C-west 471 (539-565), D-ne 339 (394), E 345 (400-425), F-back 372 (440-464). Roulette spot (3,17) looking north must be 509 or less (now 552), and looking north-west 581 or less (now 628). The walks back to roulette (drawsMax over 12 s) must be no higher than integration: from rodeo 596 (now 677), from blackjack 555 (now 634). From the arcade (now 674) the archway is in view, and it must stay at or under the 570 baseline. Re-check that walking into the arcade and both games still show no long tasks and no new canvases.

## [master-sync] round 1: fix-some
- Why: The merge itself is clean. Static checks, CRLF, 18/18 check scripts pass, 0 console errors, 0 new WebGL contexts, load under 10 s, and solo play is smooth (blackjack hands, spin, phone and B all with 0 long tasks warm). But master's headline feature (PR #32 shared blackjack) never turns on in the swarm build, F at the blackjack archway is broken, and draw calls went up against integration in every room measured (+6 to +90). Draw calls are a never-waive rule. All three go back; the rest is cosmetic or pre-existing.
- Let through (known issues):
  - Cold first blackjack visit: one 55 ms task, and 51-59 ms render frames in the first ~20 s of a cold session; first sit cold 71/51/55 ms frames (baseline first visit 520/220/193). Cold-only first use.
  - Cold load 'Take my money' 9.46-9.77 s (integration 9.16, baseline 8.7, all under 10 s). Cold after-curtain frames [74,166]/[101,85], same range as integration.
  - First warm reload after a cold session: 401 ms in heist3d.js idle Primer; integration does the same (441 ms). Pre-existing.
  - One 105 ms task in roulette steady on 1 of 2 runs (integration showed 58-63 ms). Not reproduced.
  - Join with phone in a shared room: A [554,361,274,258,203], B [194,193,130] with two uncapped tabs contending on one machine; QA did not attribute it. Re-measure one tab at a time next round; if a single tab still shows >= 250 ms it comes back.
  - Cosmetic: at side stools the tilted BLACKJACK limit sign is half off-screen (not re-anchored like the rail).
  - Master's churn refills a punched-away regular's stool within ~6 s (master design).
  - Shared room: two friends sent to the roulette spot overlap, one camera inside the other's avatar. Probably pre-existing.
  - Coder's notes: hand-total signs nudged along z on side stools; Marco shifts stools on a race with the server; punter arms lose texture (vertex colour); table3d.setGhosts builds small chip meshes on bet changes (as master wrote it); server/rooms.mjs change auto-deploys when merged to master (backward compatible).
  - Not yet verified in a browser (because shared blackjack did not engage): friend's Dragon Rush grid, friend on the bull with ready(), Marco's Taken stool at a networked table, pit punters visually. QA must cover these next round.
- Sent back to fix:
  - Shared blackjack never starts. Two contexts in VEGAS, casino.go('blackjack'), casino.blackjack.table.seats(): A 82 Chad/60 Tourist Tim/0 Sweaty Steve/-60 Marco/-82 Party Pam vs B 82 The Professor/60 Dave's cousin Rob/0 Marco/-60 Tourist Tim/-82 Crypto Kevin, and both rails show 'Pairs off / 21+3 off'. Cause: blackjack.js:1592 decides netMode once in open(), but world.js prebuild opens the room behind the curtain before the room connection exists and never reopens it. Fix: re-evaluate netMode when you join/leave a room (online myId changes) and switch the open table to/from the room's server table (swap seats/regulars, drop side bets, reset local hand safely; don't do it mid-hand of a local game without settling). Pass: both tabs show the same seats, dealer, shoe and regulars; no floor regulars (Big Tony, Lucky Linda, Grandma Edna) dealt; Marco on a free stool shown Taken; no side-bet rail in a room; leaving the room gives back the solo table. Also join-then-reload and reload-then-join both work. No long task on the switch.
  - F at the blackjack arrival spot says 'Taken: Sweaty Steve is playing' and doesn't move you when the middle stool is taken and side stools are free (2/2 tabs plus solo). Cause: main.js takeSeat() uses nearestSeat(), which returns the taken middle stool in REACH; the Taken toast returns before the walk branch (only runs when !spot). Fix: for F (not a click on a stool you aim at), skip taken stools and walk to the nearest free one; say Taken only when the table is full. Clicking an aimed taken stool keeps the Taken label/toast.
  - Draw calls up against integration (QA qa/tools/steady.js, ROOMS=['slots','rodeo','roulette','blackjack','roulette'], merge vs integration 478d5d9 control): slots walk 483-517 vs 429-470, steady 277-301 vs 270-275; rodeo walk 889-940 vs 624-840, steady 355 vs 346; rodeo to roulette walk 960-971 vs 871; roulette steady 493-497 vs 467-468 (baseline 430); blackjack walk 564 vs 523-524, steady 337-357 vs 309; blackjack back to roulette 688-720 vs 629-631 (baseline 570). Fix: the merge must not add draw calls. Merge the pit punters' live arms (hall3d.js bakeStaff `live`, ~8 draws) into one InstancedMesh or skinned/batched mesh; make master's slots carpet and cabinet shadows part of an existing merged mesh or one instanced draw; check you3d/table3d/others3d additions are hidden when not shown; find the rest with a per-view draw breakdown. Pass: every view in the same steady.js run at or below the integration control (small noise of +5 ok), roulette steady <= ~468, and never above the original baseline where integration is under it.

## [master-sync] round 2: fix-some
- Why: Round 2 fixed both round-1 must-fix items. F walks you to a free stool. With equal balances, draw calls are back in line with the integration control (roulette 456/458 vs 458/451, blackjack 302/300 vs 262/299 with people wandering, all well under baseline). Shared blackjack syncs between both clients, there are no new GL contexts, no console errors, and warm room walks are clean. One real money bug remains and must be fixed: blackjack.js unlink() refunds the previous hand's stake when you leave a room with an undealt bet. I confirmed it in the code. netIn goes to -1 on a new bet (line 254 in sync() and line 1547 on DEAL), but netPaid keeps the last hand's cost, so the check `netPaid && netSettled !== netIn && netForfeit !== netIn` at line 476 is true and adjust(+netPaid) pays out money that was never staked. It's a one-line fix, so this is a small fix-some and the rest is accepted.
- Let through (known issues):
  - Cold after-curtain render frames somewhat above the integration control: task max 308/257/209 vs integration max 167 over 4 runs each. These are three.module render frames with no slow shader link, measured on a noisy machine (CPU at 100%, an uncapped QA tab using about 2.7 cores). It's one-time and cold-only. Re-measure in a later round.
  - First warm reload after a cold session: one 205 ms render task plus one 137 ms task. The other 4 of 5 warm reloads had 0 long tasks. Same category as the waived heist Primer 401 ms.
  - First VEGAS join by phone, one tab: [170,146,113,94,84] vs integration [135,67,56]. All are under 250 ms and come mostly from the pre-existing online.js takeFaces portraits. Repeat joins: [] [].
  - Blackjack first visit [88,84] in 1 of 5 warm runs, not seen in 4 later runs.
  - Cold load 8.34-11.14 s vs integration 8.13-11.30 s: same noisy range.
  - check-rooms flakes 2/17 ('the regular bets', 'a complaint'). Pre-existing: origin/master fails 2/12 and integration 2/24.
  - Two friends arriving at the same spot overlap. At blackjack, each camera sees the other's avatar as a beige blob in the lower half of the view (qa/shots5251r2/bj-arrive-*.jpg). Pre-existing, same as the waived roulette-spot overlap.
  - From the coder: hall punters' patterned shirts are now flat colour and their transparent stubble is gone. Stools look empty for about 2 s while the table switches solo/room. Joining a room while sitting on a stool the server gives to a regular stands you up with 'Somebody beat you to that stool' (existing sitNet behaviour). The rodeo ghost avatar is still built when the friend first climbs on (master's code).
  - Not run by QA this round: an aimed click on a taken stool, F with a full table, the friend on the bull, the friend's Dragon Rush grid, join-then-reload. QA should cover these when it reruns the fix.
- Sent back to fix:
  - blackjack.js unlink() refunds a stake you never lost. Repro (qa/ms5251-exploit5.js, WAIT=10000, LEAVEAFTER=2500): two tabs in VEGAS. In A, casino.go('blackjack'), F, Clear, chip 25, DEAL, Stand until settled (975 -> 950). Wait about 10 s, then Clear, chip 25, DEAL (server phase 'bets'). After 2.5 s, phone > Online > Leave the room. Measured: the toast 'The room's table packed up mid-hand' and 950 -> 975 (once 1000 after a previous $50 hand). Reproduced 2 of 5 attempts. Fix: only refund a round that was really dealt and charged. Either require netIn > 0 in unlink(), or set netPaid = 0 whenever netIn becomes -1 (sync() line 254 and DEAL line 1547). Pass: lose a hand, bet, leave before the deal, and the balance does not change and no toast appears. Leaving mid-turn of a dealt hand still refunds once (975 -> 950 -> 975). Leaving with no hand still gives no refund. node --check and scripts/check-*.mjs still pass.

## [fix-1] round 1: accept
- Why: Both regressions are fixed where the player feels them. Warm walk-in now has 0 long tasks in the first second and in 12 s over 3 reloads (LoAF max 53-58 ms), against integration's 290/288/122 ms frames. Prebuilt rooms' boards (pong, derby, blackjack, rodeo) follow the real balance before you open them. Nothing regressed: no console errors, no new GL contexts, draw calls at or under baseline (roulette 456, blackjack 553, rodeo 619), phone steady, all checks pass, CRLF intact. What is left is a one-time, cold-shader-cache, GPU/compositor first paint when the curtain lifts. It is 20-30% better than integration, has no script time, and stays even after waiting 4 s, so it is driver/compositor first-raster cost, not our queued work. The previous round already waived the same cold after-curtain frames (308/257/209). Per the user's rule we don't get stuck on one-time first-use hitches.
- Let through (known issues):
  - Cold session (fresh profile, shader disk cache off) first second after the curtain: LoAF frames [253,98], [207,133,128], [169,132,118,184], [269,119,280], [201,130,113,187] over 5 runs; with a 4 s wait before Enter [189,116,107]. Integration control cold [276,140,149], [318,106,136]. Frames are GPU/compositor only (LoAF scripts empty). One-time per cold session; warm reloads show none. Possible later polish: pre-raster the hall + HUD under a nearly opaque curtain, or fade the curtain over a few frames.
  - Cold session, 1 of 4 runs: one 173 ms long task at +630 ms after the curtain (LoAF 184 ms, 167 ms style/layout, no script), probably the curtain ld-zoom/ld-gone or coin layers ending on a cold compositor; machine shared with another tester. Not reproduced in cold runs 2, 4, 5, 6. Integration control had a 287 ms task at +0 ms.
  - Other cold long tasks in 12 s up to 114 ms, all below the integration control (cold-cache first use).
  - From the coder: background warm-ups (flair, screen3d, props3d, room warm) are only shifted 1.5 s, not reduced; slots3d prepaint, gameshow3d idle painter, vip idle menu and people3d warmOne are not gated. Moving shadow casters in the hall (ball, chips) keep their old shadow for the first 0.7 s. A cold reload inside an unwarmed room waits up to 1.5 s more before that room is drawn. The music now starts ~1.3 s after Enter and gets its reverb ~0.6 s later. A pending bet on a prebuilt board can exceed a balance lost elsewhere (refused with a toast on deal / rack em up).
  - Cold 'Take my money' 8.8-9.7 s (baseline 8.7 s, under 10 s).
- Sent back to fix: none

## [fix-2] round 1: fix-some
- Why: The core of the task works. elementFromPoint fell from 56 to 4 ms per 3.5 s, the favicon 404 is gone, cold Map and Rot are clean, the warm 240/212/81/53/52 ms tasks did not reproduce, and hover, taps, scroll, drunk taps, turntable, Rot and camera all show no regression. But moving the 18 dark page layouts in front of buildPhone() adds a new hitch that integration does not have: pressing P soon after entering now builds the handset on the spot. It is round 1 and the fix is a one-line reorder, so it goes back. The cold Goals/Bank/Store frame stalls happen on the GPU or compositor, came before this change, and are slightly better than integration, so they are waived.
- Let through (known issues):
  - Cold first open (fresh profile, 60 Hz) of Goals 278/124/126 ms frames, Bank 290/180/142, Store 194/120. Long tasks [] and LoAF blockingDuration 0 with no script, so it is a GPU/raster stall on the first paint of the new app page. Integration control: Goals 293/160/136, Bank 339/204/145, Store 184/117. These are pre-existing, happen once per cold session, and the second open is clean. The Bank 290 ms frame is just over 250 ms but is a one-time cold first use, better than integration and far below the original 727 ms phone open.
  - Cold phone open 5 s after the curtain: long tasks [99,72,57] (vsync) and [737,187] (uncapped, which coincided with the vip.js/slots3d.js idle prebuilds of 156/127 ms from other modules). Cold-cache first use. Baseline first phone open was 727-827 ms.
  - Sporadic warm long tasks under heavy CPU contention (Store 94/88, Bank-back 108/105, Map 74/72, Bank 60/50). QA puts them down to the shared machine (56-94% CPU). Calm interleaved A/B showed 0 in 15 opens.
  - At 60 Hz the 9.5 ms MIN_GAP never skips a frame, so drawImage total is unchanged (383 vs 388 ms). Most of it is phone3d's own picture copy (pre-existing). On >100 Hz displays app scenes update at about 72-83 fps by design.
  - The hover highlight can lag up to 24 ms while moving, or 250 ms if the element moves by itself.
  - 5 canvases at rest, the same as integration (pre-existing vs the baseline's 2). No new WebGL contexts.
  - QA oddity, not caused by this task: after a long drunk session plus sober(20), casino.go('slots') never arrived and the player ended in a dark-purple void at z=1098. Two warm reloads also started with here()='hotel'. Flagged for the final regression pass.
- Sent back to fix:
  - Early-P phone freeze (new regression vs integration). js/phone.js warm-up chain (~line 289): the new loop of 18 `layOut()` passes runs before `buildPhone`/`overlay.dress`/`overlay.warm`, so the handset is built +2.9/+3.2 s after the curtain, where integration had it at -3.7/-0.9 s. Fix: keep buildPhone, dress and overlay.warm right after buildScreen, and do the early dark page-layout loop after them, before selfie and the other 3D warm-ups. Verify with qa/tools/fix2-earlyp.sh <label> 5222 0 1000 (warm reload, Take my money, wait 1 s, KeyP, measure 2.5 s). fix-2 had long tasks [93,75,73,66], [75,73,63,61,56], [77,64,53]; integration had [] [] []. The handset must be built before P and there must be no long task > 50 ms.

## [fix-3] round 1: fix-some
- Why: Items 1, 2.1 and 2.3-2.7 are fixed and QA found them good to play (no takeFaces long tasks, no top band, the result card fades after 6 s, the text fits, go() after an event works). One blocker remains. The new arcade arrival spot makes the game draw about 125 more calls a frame (+43%) while you stand still in the arcade, compared with integration. That is worse than before, so it can't be waived. The fix is a one-line spot change.
- Let through (known issues):
  - Friends faces: one unexplained 234 ms 'IdleRequestCallback' once, on the first in-session VEGAS join after a cold start. It never came back in 15 later opens. Each portrait piece now takes 0.6-6.4 ms to build and 4.8-11.6 ms to snapshot.
  - VEGAS join render hitches from the regulars arriving: warm 56-86 ms, cold [250,244]. Pre-existing and waived before (integration [135,67,56]).
  - Pong "Your throw" during Dave's throw: QA couldn't reproduce it (the board showed "Dave's throw..." during the wind-up). The per-frame phase redraw is a safety net, not a proven root-cause fix.
  - Hotel wake spot: you face the window wall a few units away and the side wall is close on the right. QA found it acceptable.
  - Arcade arrival still feels a bit cramped (QA, cosmetic). Moving it deeper for the draw fix should help.
  - A walk asked for during a live event (for example Map during the heist) now waits up to 20 s for the event to end instead of being dropped. That's by design.
  - Load is unchanged and noisy: warm 7.6-8.1 s vs integration 8.1 s. One warm reload had a 148 ms render frame at +9.5 s, and the first warm reload after a cold start had 338 ms at +0.2 s (the same noisy range the log has for integration). 5 canvases at rest, the same as integration.
  - Blackjack steady had one 72 ms task. Pre-existing hitch noise.
  - Pre-existing, not this task: hangover.js startHangover() leaks its interval and badge if a second morning starts within 60 s (a "headache is gone" toast every second). Leaving a room gives a burst of 158/121/84 ms tasks. Flag both for the final regression pass.
- Sent back to fix:
  - Arcade arrival draw-call regression. js/arcade3d.js:29 `ARCADE_WALK_IN = [[0, ARCADE_BOX[3] - 2.5]]` lands you at hall x = -37.7, which is still inside the frustum test of the arcade's own archway box (x -42.2..-38.2). So world.js inView() 'shut' is false and slots, derby and pong get drawn through the walls. Fix: move the walk-in to about ARCADE_BOX[3] - 5 (hall x about -35.2; slots isn't drawn at -35.1 or -33). With CAB at ±5.6 that's still in front of the cabinets (fronts at z = -24), not between them. Or make 'shut' use the archway plane. Steps: warm reload, casino.go('slots') (or a kitchen trip), then go('roulette'), go('arcade'), wait 1.5 s and sample draws for 2-4 s. Today fix-3 has a median of 412/415 draws (drawn = slots, derby, arcade), 430/393 after a kitchen trip, and earlier 415-440. Integration aa4c937 has 289/289 (drawn = arcade only). Must be no higher than integration after a slots visit and after a kitchen trip (qa/tools/fx3-drawnlist.js, fx3-bisect.sh), plus a screenshot showing both cabinets ahead and you not inside the Stack the House frame.

## [fix-4] round 1: accept
- Why: All four hitches the task named are gone or under the cold cap: rodeo first ride 241 to 144 ms, Buzzed 218 to 53 ms, heist start 191 to 36 ms, and the blackout tattoo is clean. Draw-call peaks are about half of integration's (rodeo ride 983 to 504-536, derby 360° sweep 774 to 358-379). There are no console errors and no new WebGL contexts. The only failure is the cold first open of the Style app: 238-240 ms against integration's 129-133 ms. That is a one-time first use with no script attributed, and it is still about 3.5x better than the original's 835 ms. It is under the 250 ms freeze line, and the second open is clean (19 ms). The user's rules waive one-time first-use hitches that are clearly better than the original. Another round risks the big wins in this diff for a single cold frame whose cause is still unknown.
- Let through (known issues):
  - Cold first open of the phone Style app: 238/240 ms LoAF (preRender 233 ms, no script), then 117/62 ms. Integration on the same script: 129/133 then 60/63. The original was 835 ms. After about 6 minutes idle it drops to 138/120 ms with 0 new shader programs, so it looks like background GPU work the fix queues just after entering (deferred portraitAsync/compileAsync, or uploads of the CPU-painted canvases). It is over the 150 ms cold cap. Look at it in the final regression pass (qa/tools/fx4-stylecold.sh, fx4-styleopen.js).
  - Rodeo first ride, cold: one 144 ms LoAF just after CLIMB ON (was 241). Warm first ride is clean (max 36 ms).
  - Every throw or jump-off: a 51-55 ms LoAF render frame, warm too. No long task; max rAF delta 36 ms.
  - Buzzed cold: max 53 ms frame, no long task. Blackout cold: one 66 ms LoAF at +2.7 s, no script.
  - Arcade cold arrival: long tasks [96,51], [164,122,102,98], [137,99] against integration's [138,112,76,58,56] and [141,116,100,94]. The 164 ms is the same pre-existing cold hall-render slot (integration 107-141 ms). The world.js idle build jobs are gone. Warm: 0 long tasks.
  - Draws looking out of the derby archway: 647-856 against integration's 728-770 (was 1072). The top end is above integration and varies with people walking by. The 360° sweep is far lower (358-379 vs 774). The arcade reached 777 once at the room's centre. The arcade is inHall, so it is unchanged from integration.
  - Design change: in the casino, drunk vision is now a field-of-view swim (about ±2.5% at level 2) instead of a canvas blur. It holds still with reduce motion. Outside the casino the old blur remains.
  - Rodeo banners (BUCK MODE, 8 SECONDS!, THROWN!) are now on the bull's dashboard. Thrown and ×m results mostly show as the toast. The operator's face no longer casts a shadow. The sewn operator and rider use vertex colours.
  - Not covered by QA: SPIN CYCLE and DISCO, a friend's ghost on the bull, the game show boards (now CPU-painted through heist3d paint()), and standalone mode. Check them in the final regression pass.
  - Outside this task (coder's notes): Dragon Rush first sit 112 ms, the blackjack .bj-bar console still has a backdrop blur, a blackjack 56 ms task, and Friends-list portraits (online.js) are still taken synchronously. check-rooms flaked once (pre-existing), then passed 3 of 3.
- Sent back to fix: none

## [fix-2] round 2: fix-some
- Why: The round-1 must-fix (early-P handset build) is fixed: the handset was built before P in 13 of 13 runs, and 12 of 13 had no long tasks. The favicon 404 is gone, the console is clean, and the warm Goals/Bank/Map/Rot freezes (240/212/81/53 ms) are gone. One thing is left: a new, reproducible warm hitch when the Store opens after any other app. It is a 70-102 ms style/layout task in 9 of 11 runs, against 0 of 7 on integration in the same browser and under the same load. Integration (and the task's starting point) had no warm Store hitch, so this is worse than before and can't be waived. QA also traced it to a likely one-line cause in phone.js: the second layOut pass skips apps without warm(), so the Store's dark layout never gets redone.
- Let through (known issues):
  - Early-P outlier: one run in 13 had long tasks [154,137] (LoAF 145 ms, 140 ms script in three.module onAnimationFrame). It came while the other QA's Edge was busy and didn't come back in the next 12 runs. Put down to contention.
  - Cold first opens (fresh profile): frame stalls with no long tasks and LoAF script of 7 ms or less, so GPU/raster only. Goals 141, Bank 248, Map 249 (LoAF 260), Store 143, Rot 19 ms. Cold Bank had one more 160 ms frame on the second open. Once per cold session, and better than integration's 293/339/184 waived in round 1. Cold Map is new to the list but has the same signature (second open 35 ms).
  - Cold after-curtain long tasks [136,129,100,58,54], and cold phone first open [67,59] (baseline 727-827 ms). Cold load: play at 9576 ms (baseline 8735 ms). It is under 10 s and inside the noise of a shared machine.
  - Carried over from round 1: sporadic warm long tasks under heavy shared CPU load. At 60 Hz the MIN_GAP never skips, so drawImage time is unchanged. App scenes run at about 72-83 fps on >100 Hz displays by design. The hover highlight can lag 24-250 ms. 5 canvases at rest, as on integration, and no new WebGL contexts. The drunk/sober(20) go('slots') void and the here()='hotel' oddity are flagged for the final regression pass.
  - Draws after a walk back to roulette, 605/545 (integration A/B 492, baseline 570): these vary with where the crowd wanders, and roulette steady was 429-443 against 429.
- Sent back to fix:
  - Warm Store long task after another app has been opened (new regression vs integration). Setup: fix-2 on port 5222, warm profile. Steps: reload, Take my money, wait 3 s, P, open any app (Rot, Map, or Goals then Bank), ph-back, tap Store. Tool: qa/tools/fix2-run2.sh <label> 3000 reels store (CTL=5322, GPORT=5222). fix-2 had long tasks of 85/90/84/89/95/102/101/99/70 ms in 9 of 11 runs, all style/layout in the LoAF with no script. Integration 55307d6 had 0 of 7 (style/layout about 1 ms). Fix in js/phone.js (the warm-up chain, about lines 289-306): the second pass's `if (!a.warm && laid.has(id)) continue;` leaves the Store's early dark layout to be invalidated by the first real app mount. Lay out the apps without warm() again at the end of the chain (or at least the Store), or find what the first mount invalidates (styles/fonts, or the new screen3d ResizeObserver). Must show 0 long tasks over 50 ms for reels->store and goals->bank->store in 5 of 5 runs each. Goals/Bank/Map/Rot warm, early-P and cold first opens must not regress.

## [layout] round 1: fix-some
- Why: The new floor plan does what the user asked. Rooms are roomy and well separated, every venue works, the lounge is a real walled room, and bottle service works at every drunk level. Load time, draw calls (hall peaks 739 vs 762), WebGL contexts and canvases match integration, with 0 console errors. One visible defect sits in the lounge's main view: the two bottle-service signs overlap, and that view is on screen for the whole party. It is a small fix, so the lounge floor goes back with it, because "atmosphere" was part of the task.
- Let through (known issues):
  - Sporadic warm blackjack-arrival long task: 65 / 51 / 71 ms on 3 of about 15 warm visits, none in 12 targeted reruns, possibly CPU contention from a parallel QA run. It is one-off and well under the original's 860 ms first blackjack walk. QA should recheck it next round, but it does not block.
  - Cold first-use tasks after the curtain (up to 142 ms) and on the first room visits (slots 96/73 vs 283 on integration, blackjack 80/75, arcade 88). Same spread as integration, and gone when warm.
  - Waiter carrying the bottle briefly stands in front of the sofa camera and overlaps a dancer (vip-party-15s.jpg): transient, possibly pre-existing, not checked on integration.
  - Kitchen ceiling renders black: cosmetic.
  - casino.prebuilt() has no 'parking' step. parking3d builds on its own, and waking there had no hitch.
  - Phone map labels clip at the screen edges (same on integration), and the VIP lounge is not a tappable map place (reached via Drinks).
  - Walks are longer in the bigger hall (rodeo 6.5 s vs 4.2 s, arcade 7.2 vs 6.9): expected from the user's request.
  - Hotel and Staff Only stay sparse between events, and the beer pong room is unchanged in size (coder's known gaps).
  - Bot regulars were not seen strolling live. check-floor covers their stroll spots.
- Sent back to fix:
  - Overlapping bottle-service signs in the lounge. vip.js (~l.662-673) still hangs its old 'VIP / BOTTLE SERVICE' neon 21.5 units in front of the booth, at y 21 and 10 wide. It covers the new hall3d.js wall sign ('🍾 BOTTLE SERVICE', 20 wide, at (cx, FLOOR+30, face-0.35), hall3d.js ~l.932) in the seated view at (-122, 43) facing +z, so only 'CE' and the emoji show. Keep exactly one bottle-service sign, fully readable from the sofa. Steps: localStorage fr.balance=200000, reload, Take my money, casino.vip.order('moet'), casino.vip.use({act:'pop'}). Compare against vip-seated-moet.jpg / vip-party-w3.jpg / vip-dom-1.jpg.
  - Lounge floor reads as flat, washed-out light grey around the dance floor (vip-seated-moet.jpg) instead of the dark polished wood the comments describe (hall3d.js ~l.915 'wood' plane at FLOOR+0.02). Find what wins there: vip.js's own floor/dance-floor pieces, light pools, or z-fighting with the hall floor. Make the lounge floor read dark and rich. No new draw calls or materials beyond the hall's own.

## [layout] round 2: fix-some
- Why: Both round-1 items are done. There is one readable bottle-service sign at every drunk level, and from the sofa the floor reads dark. Bottle service works end to end, with 0 errors, 0 new contexts and 0 long tasks. Load is 8.1 s warm without vsync, under 10 s. Draw peaks are 743-746, under integration's 762. One thing is left, and it looks broken: the new glossy marble lounge floor shows a hard-edged, blown-out white environment-map patch about a third of the frame wide from every standing view (r2-glare-b.jpg). The vip.js black-glass dance floor shows the same kind of white blob in the same frame. This is the first thing a player sees walking in, and both fixes are one-line material choices. Round 2 of 4, so it goes back.
- Let through (known issues):
  - Sporadic warm blackjack-arrival long task, 51-71 ms. It did not appear this round (0 of 2). One-off, far below the original's 860 ms.
  - Cold first-use long tasks right after the curtain (89/51 ms this round, up to 142 ms before) and on first room visits. Same spread as integration, gone when warm.
  - The waiter bringing the bottle briefly stands in front of the sofa camera (r2-vip-seq-8.jpg). Transient.
  - The kitchen ceiling renders black: cosmetic.
  - casino.prebuilt() has no 'parking' step. parking3d builds on its own, and waking up at LEGENDARY blackout showed no hitch.
  - Phone map labels clip at the edges (same on integration), and the VIP lounge is not a tappable map place (you reach it via Drinks).
  - Walks are longer in the bigger hall (rodeo 6.5 s vs 4.2 s, arcade 7.2 vs 6.9 s), as expected from the user's request.
  - Hotel and Staff Only stay sparse between events, and the beer pong room is unchanged in size.
  - Bot regulars were not seen strolling live. check-floor covers their stroll spots.
  - The bright solid-pink archway pillar faces glare a little at close range. Unchanged since round 1.
  - The '.fp-hint' banner covers the lounge sign in headless (unlocked pointer) only. Pre-existing UI, not seen by a mouse-locked player.
- Sent back to fix:
  - The lounge floor's environment-map blow-out. hall3d.js ~l.918 puts the lounge floor plane in kit.add('marble', ...) (roughness 0.16). Move it to a rougher batch the lounge already draws, for example 'leather' (0x5a0f1c, roughness 0.5) or another dark existing batch with roughness 0.5 or more, so no draw call is added. Do NOT change the shared marble material. Steps: warm, Take my money, casino.you.pos.set(-98,0,44), yaw atan2(12,-41), pitch -0.3. Today 9.3% of the pixels in the bottom 45% of the frame are near-white (all channels > 215), against 1.1% with the marble env off. Target is about 1-2%. Recheck r2-glare-b, r2-g-mid-bar (-112,62 looking +z), r2-g-bar-arch (-130,72 looking at the archway) and the seated view (r2-vip-seated-nohint). It must still read dark and rich from the sofa.
  - The dance floor's white blob from the same standing views. vip.js l.597 'lacquer' (roughness 0.14, metalness 0.5, only used by the dance floor at l.614). Take the env glare down, for example roughness to about 0.35-0.4 or envMapIntensity to about 0.3, so it still reads as dark glass with its LED ring but has no white blob. Same spots, no new draw calls.

## [layout] round 3: fix-some
- Why: Both round-2 items are done. The glare is gone (near-white share 9.3% down to 0.2% at r3-glare-b, every other spot 0.1-2.8%) and the dance floor reads as dark smoked glass in its LED ring. There are no new hitches, contexts or errors. Draws are 212-514 in and around the lounge, load is 8.1 s warm, and all 18 check scripts pass. One thing is left. The fix swapped the floor to the shared 'leather' batch at roughness 0.5, and the scene's environment sheen at grazing angles now turns the whole lounge floor pale dusty pink from the sofa (L124-135, up to L181 under the party lights). The target was a deep oxblood at L 30-60. This is the main view of the VIP lounge (user item 4, "atmosphere"), and the coder's report claims oxblood, which the build does not show. QA measured the fix and it is one line, so it goes back once more in round 3 of 4.
- Let through (known issues):
  - Sporadic warm blackjack-arrival long task, 51-71 ms. It did not appear this round (0 of 1 visit, arrival 1879 ms). One-off, far below the original's 860 ms.
  - Cold first-use long tasks right after the curtain (89/51 ms, up to 142 ms before) and on first room visits (slots 96/73, blackjack 80/75, arcade 88). Same spread as integration, gone when warm. Not rechecked cold this round.
  - The waiter bringing the bottle briefly stands in front of the sofa camera and overlaps a dancer. Transient.
  - The kitchen ceiling renders black: cosmetic.
  - casino.prebuilt() has no 'parking' step. parking3d builds on its own, with no hitch on waking.
  - Phone map labels clip at the edges (same on integration), and the VIP lounge is not a tappable map place (you reach it via Drinks).
  - Walks are longer in the bigger hall (rodeo 6.5 s vs 4.2 s, arcade 7.2 vs 6.9 s), as expected from the user's request.
  - Hotel and Staff Only stay sparse between events, and the beer pong room is unchanged in size.
  - Bot regulars were not seen strolling live. check-floor covers their stroll spots.
  - The bright solid-pink archway pillar faces glare a little at close range. Unchanged since round 1.
  - The '.fp-hint' banner covers the BOTTLE SERVICE sign only in headless with the pointer unlocked. Pre-existing UI, not seen by a mouse-locked player.
  - The ice-bucket side table by the sofa shows a bright white top (r3-vip-after-sofaview.jpg). Minor highlight, probably pre-existing.
  - A Dom bottle at Wasted ends in a blackout and the hotel morning-after: game design, 0 errors.
- Sent back to fix:
  - The lounge floor must read dark oxblood from the sofa, not pale pink. hall3d.js ~l.918 puts the floor in the shared 'leather' batch (decor3d.js l.358, 0x5a0f1c, roughness 0.5), and its environment-map sheen washes it out. QA's live numbers at the sofa view (lower-left/mid/lower-right L): today 76/125/134; envMapIntensity 0 gives 27/66/39; envMapIntensity 0.3 gives 51/87/78; roughness 1.0 gives 35/70/64; roughness 0.85 gives 42/87/82; 'velvet' gives 53/114/110 (too pale). Pick one, for example leather envMapIntensity about 0.15-0.25 plus roughness about 0.8. If you change the shared leather, check that the lounge's lower walls, the bar bumper and the hall's stools still look right (darker is fine). Get the floor to about L 30-60 from the sofa without bringing back glare (white share in the bottom 45% at r3-glare-b stays at 2% or less). No new draws or materials. Steps: serve swarm/layout, warm reload, Take my money, fr.balance=200000, casino.vip.order('moet'), casino.vip.use({act:'pop'}), sit at (-122,43) facing +z (yaw PI, pitch -0.18). Recheck r3-vip-after-sofaview (after casino.vip.end()), r3-vip-seated (during the party, where the floor near the dance floor is now up to L181 against round 2's L18-19), r3-glare-b (-98,44) and r3-g-mid-booths.

## [layout] round 4: accept
- Why: Round 3's only item is fixed. From the sofa, the lounge floor now reads as deep oxblood (L44-63, was L76-149). Glare stays at 0.0-0.4% against the 2% limit. The change only touches material values: same draw calls, no new shader programs, 0 console errors, 0 new WebGL contexts. Load, spin, blackjack, slots and phone smoke tests are all at or better than the original. The one check-rooms.mjs failure was `assert.fail` from its 1.5 s wall-clock `until()` timeout. That is a server-only test (server/rooms.mjs, which this branch does not touch), it passed 7 of 7 reruns, and another QA was running on the same machine. So it is a pre-existing timing flake and does not block the merge. This is the last round, and the layout is a clear improvement the user asked for.
- Let through (known issues):
  - check-rooms.mjs timing flake: failed 1 of 8 runs with the `until()` 1.5 s timeout under CPU contention. Server-only and untouched by this branch. Worth giving it more slack later.
  - Sporadic warm blackjack-arrival long task: 55 ms (first visit in this GPU process) and 52 ms (third visit), 2 of 3 visits this round, 51-71 ms band overall. The original was 860 ms. The final regression pass should watch it.
  - Cold first-use long tasks after the curtain: 135 and 66 ms, within the accepted cold spread of up to 142 ms. None when warm.
  - Moving party spotlights briefly lighten floor patches to L86-108, then the floor goes back to dark oxblood.
  - The shared leather is a little darker everywhere: slot stools, the bar bumper and the lounge's lower wall panels still read as oxblood. The bar bumper got no close-up.
  - Carried over: the ice-bucket side table's bright top; the '.fp-hint' banner covers the BOTTLE SERVICE sign only in headless with the pointer unlocked; the waiter briefly stands in front of the sofa camera; the kitchen ceiling is black; casino.prebuilt() has no parking step; phone map labels clip at the edges and the VIP lounge is not a tappable map place; walks are longer in the bigger hall (rodeo 6.5 s vs 4.2 s); hotel and Staff Only are sparse between events; the beer pong room keeps its size; bot strolls were not seen live; the pink pillar glares a little up close.
- Sent back to fix: none

## [look-props] round 1: fix-all
- Why: The base is good. The chandeliers look real, instancing works, the asset is 1.28 MB, draw calls hold, and the fallback works with 0 errors. But all five of QA's findings are must-fix. (1+2) On 3 of 4 instrumented cold loads the hall opens without its chandeliers, stools and sometimes slot cabinets, and tasks up to 348 ms follow right as they go in. The code confirms the cause: 'hall furniture' is one of prebuild()'s last `also` steps and needs 1000 ms left before CURTAIN, so a slow load always skips it. (3) A film studio's logo ships in the atlas of a public repo. (4) The banks now show a big black slab where the lit toppers were, which looks unfinished and is worse than before. (5) The faceted hexagonal stools look worse than the round ones they replaced, and real-looking stools are an acceptance criterion. All of these have contained fixes, and this is round 1 of 4.
- Let through (known issues):
  - Cold load over 10 s today: task 10.5-14.7 s, control 12.9 s (one sample), baseline 8.7 s. Same spread as integration, on a slower machine day. This branch must not add to it.
  - Warm long tasks after the curtain: mostly 50-117 ms, one 229 ms (control 50-79 ms). Where a script was named it was other modules (vip.js 230 ms, slots3d.js, heist3d.js, derby.js, stonks.js), never furniture3d.js. Small sample, re-check next round.
  - One-off 54-75 ms tasks in the warm spin, blackjack arrival and return to roulette. At or below the baseline (spin 61-143 ms, blackjack 520 ms on that flow).
  - Draw calls a little up at a few poses (bar close 266/247, lounge 257/245, hall wide 544/526). Other things in view: repeats gave 240-242 and 433-438, and most poses are lower than the control.
  - Still procedural: bar counter, back bar, palms, pit chairs, VIP booths, the high-top table itself.
  - '[FrameManager] Failed to get frame manager configuration.' in two sessions. Not in the game's code, and the page's error hook stayed empty. Most likely Edge itself, not proven.
- Sent back to fix:
  - Furniture in before the curtain lifts, on cold loads too, with a timeout to the painted fallback. No furniture work after the curtain. Re-measure the cold tasks (187 and 348 ms next to the late furniture; 700 and 726 ms unattributed in run 5204-b, whose steps list 'hall furniture (left)').
  - Remove the 'JURASSIC PARK' and 'VegasSlot' art from the atlas (upper and belly glass), paint our own bank themes, and keep the old GLB out of the branch's history (it is only in the unmerged commit 56f9af3).
  - No black slab above the machines on the banks and the carousel: lit themed toppers or panels, or a lower spine, caps and sign.
  - Round, smooth, padded stools instead of the faceted hexagonal seats.

## [look-hall] round 1: fix-all
- Why: The base is good and should stay: walnut panelling, damask, carpet, table cabinet, leather rail, bar and cashier are clearly nicer, assets are 3.29 MB, draw calls match the control and there are 0 console errors. But four findings are must-fix. (1) The HDRI relight runs right after the curtain on cold loads and freezes the game 379-529 ms in 3 of 3 runs, where integration has at most 100 ms. The code confirms the cause: 'finishes' is one of prebuild()'s last `also` steps and needs 1000 ms left, and relight()'s idle callback never checks whether the curtain is up. (2-4) QA's sheets show the wheel as flat orange plastic, brass without highlights, and an orange cast that turns black brown and brightens the VIP lounge and Dragon Rush. That misses the task's own "premium felt/wood/brass" goal and is worse than the original. (5) is marked minor, but the black box round each cream column looks broken in the hall's main view and is a small change, so it goes in the same round. This is round 1 of 4.
- Let through (known issues):
  - Cold load over 10 s on the loaded machine: 'Take my money' at 11.6-13.9 s, control 11.5-12.2 s, baseline 8.7 s. Not counted against this branch, but the relight fix must not add to it.
  - Frame time p95 over 17 ms at four poses (18.2, 20.3, 19.1, 19.7 ms) against two for the control (17.7, 25.9), with the CPU at 76-100 %. QA reads it as contention. Re-check next round.
  - Small long tasks after the curtain on warm loads: 50-78 ms (control up to 201 ms). The attributed ones were ordinary render frames.
  - One-off long tasks round the spins (up to 106 ms during, up to 140 ms after landing; baseline spins 61-143 ms) and one 90 ms task on the first phone close (baseline first open 827 ms).
  - Hard-edged light pools in front of archways and solid-colour archway sides: also on integration.
  - Not tested yet: rodeo, derby, arcade, hotel, kitchen, the shows, standalone mode and friends rooms in the new light. QA should look at rodeo, derby and arcade next round.
- Sent back to fix:
  - Relight from the HDRI early behind the curtain and never start it once the curtain is up (379-529 ms freeze on cold loads).
  - Real polished wood with visible grain on the wheel's bowl, rim and cone, darker than now.
  - Brass that reads as metal again: clear highlights and dark reflections.
  - Neutral-warm, lower light: black stays near black, blue stays blue, and the VIP lounge and Dragon Rush keep their dark mood.
  - The columns' mirror band must not look like a solid black box.

## [look-props] round 2: fix-some
- Why: Four of round 1's five points are done and the look is now what the user asked for: real chandeliers, chrome cabinets with our own themed glass, padded leather stools, no film logos, no black slab above the machines. One 1.48 MB asset, draws at or below the control at 15 of 17 poses, 0 console errors, 0 new WebGL contexts, load on par with integration. One functional bug is left: on slow or busy first visits the painted set replaces the real furniture for the whole session, although the file arrived in 0.1-0.6 s. It hit 3 of 3 cold loads at 3x CPU throttle, 1 of 1 at 4x, and 3 of 5 unthrottled ones on this fast PC while it was busy. The code confirms QA's cause: `inTime()` in js/furniture3d.js races download, parse and texture decode against 8 s of wall clock that runs on while the game's own build blocks the main thread. The player gets the old look, not a broken one, but that is exactly the first visit this task exists for, and the fix is small and contained. Round 2 of 4.
- Let through (known issues):
  - Cold first-use long tasks after the curtain: worst per load 171, 169, 133, 87, 73, 116, 123 ms (control 67, 61, 64, 321, 95 ms). One-off, and nothing pointed at the furniture.
  - Warm long tasks after the curtain: worst 52 / 135 / 59 / none (control 106 / none / 270 / none).
  - Cold load on the busy PC 11.9-14.4 s (control 14.7 s, one run). On the quieter PC 8.3-9.1 s, control 8.5-8.8 s, baseline 8.7 s.
  - Small one-off tasks in rooms this branch does not touch: slots arrival 57 and 51 ms, pong 50 and 68 ms, back at roulette 82 ms. No control run for these.
  - Draws a hair up at two poses: seat 408/404 and pit 399/395. The original's band is 430-650.
  - The reel symbols (BAR, $, diamond) are pale on the white reels. Same art as on integration, decorative cabinets; darker symbols would be a nice extra.
  - The bank end caps and spine are plain black boxes, and the bar counter, back bar, palms, pit chairs, VIP booths and high-top table are still procedural.
  - Not tested: the walk after clicking a slot machine (headless cannot grab the mouse; same on the control), sitting at the bar, and a room run standalone. Next QA or the final regression pass should try the last two.
  - 'Mega Bucks' and 'Wild Cherry' are the game's existing bank names, close to real slot machine names. For the owner to decide.
  - For the merge: the coder reports that swarm/look-rooms still contains the old look-props commit 56f9af3 with the film-logo file (not checked by QA). Rebuild or squash that branch before anything goes public.
  - The scripts that build hall-props.glb are only in a temp folder (scratchpad/lp), not in the repo.
- Sent back to fix:
  - If hall-props.glb has downloaded, the real furniture goes in, however slow the machine. Only a missing, failed or hanging download may trigger the painted fallback. Keep it all before the curtain, and re-test cold at 3x and 4x CPU throttle.

## [look-hall] round 2: fix-some
- Why: The look is done and stays as it is: all five round 1 points are fixed, the hall, table and bar are clearly nicer than the original, assets are 3.7 MB, p95 is 3.3-8.2 ms, 0 console errors, 0 new WebGL contexts, and there is no freeze after the curtain. One item is left, and it is on the never-waive list (slower load than the original): the first-ever visit takes about 10.26 s to 'Take my money', against 9.63 s on integration and 8.7 s in the baseline (that one a single run). The branch was slower than integration in all 5 rounds of the alternating run (+0.28 to +0.99 s), so it is not just a busy machine. Round 1 let the cold load through on condition that the relight fix did not add to it. A first visit is what every new web player gets, and the causes QA measured are few and contained. The bar for next round is "no slower than integration", not a rewrite of the loading. Round 2 of 4.
- Let through (known issues):
  - The 10 s limit itself on a cold shader cache: integration is already at 9.1-9.9 s (2 of its 12 cold loads were over), so staying level with integration is enough even if a run lands just over 10 s. Warm loads are 8.1 s.
  - Cold first-use tasks after the curtain: 56-136 ms in most runs, one of 173 ms (integration 52-90 ms, one of 254 ms).
  - Freezes standing in the hall that did not come back: 258 ms once at the panel wall (cause not caught) and 375 ms once in an 80 s soak (slots3d.js's idle shader warming, not touched here), with 97-164 ms tasks in that same soak. Two later soaks were clean; integration had 177 ms in one of three. Watch for these in the final regression pass.
  - One 71 ms task in the first of 5 spins (baseline 61-143 ms) and one 50 ms task back in the hall.
  - Draw calls 1-10 over integration at some hall poses (seat 415/414, wheel 424/414, chandeliers 216/212, wide 502/499). The seat is under the original's 430.
  - On a very slow line (HDRI 4 s late or more, or blocked) that visit keeps the studio light; late scans swap in without a hitch.
  - The cashier was only seen from a distance on this branch. One close-up next round is enough.
  - Solid-colour archway sides and hard-edged light pools: also on integration.
  - Not tested: hotel, kitchen, the shows, friends rooms and standalone mode in the new light. For the final regression pass.
  - The bake scripts (bake2.mjs, tex2.mjs) are only in a temp folder, not in the repo.
- Sent back to fix:
  - The cold first load must be no slower than integration in the same alternating run (now about +0.6 s), without losing the casino light or the photographed finishes on a cold visit.

## [look-people] round 1: fix-some
- Why: The direction is right and worth keeping: on QA's patched copy the croupier, pit, dealers, punters and waiter look like real people, walk, jog and sit well, all the tops, hats, glasses, neck, held and back items show, assets are 2.3 MB, p95 is 5.8-7.8 ms, draw calls are mostly at or below integration (max walking 730 against 839) and there are no new WebGL contexts. But the shipped commit shows none of it: body3d.js awaits its files at line 62, and open() -> body() then uses isArm, which is only declared at line 121, so every load QA checked fell back to the old blocky people (confirmed in the code). With that one block moved, QA's photos show things that look broken in normal play: a hollow neck when you look down, holes through Her head, torn bathrobe, black cuts at wrists and neck, and hands that miss the bull's handlebar. There is also one console error and a possible new hitch at blackjack. Nothing was run in a browser before it was handed in. Round 1 of 4.
- Let through (known issues):
  - One-off long tasks while walking or first using things: slots 165 ms, rodeo 73-77, pong 135, blackjack 65 (standing 154, 125, 63), phone re-opens 118, 102, 89 (shipped branch, old avatars, one run). Integration has pong 105, phone 58, room join up to 98. Far under the original's 520 ms (blackjack), 1242 ms (rodeo) and 827 ms (phone).
  - Joining a friends room: worst task per run 113, 157, 73, 94 ms (integration 78, 98, 59). Noisy, one-off.
  - Phone Store first open 94 and 118 ms (integration 125, 96). VIP party tasks 92 and 54 ms, one run, no control.
  - Warm load 8.1-8.2 s, same as integration (8.1-8.2 s). Integration itself is slower than the original's 4.2 s warm load; that is not this branch's doing and belongs in the final regression pass.
  - Ragged jacket and tee hems when seated, skin poking through the tee hem at the hip, a black gap at Her tank-top armpit, a thin dotted waist seam on the bottle girls.
  - The crown's band is nearly black, so its spikes look loose (integration's is dark too, but less so).
  - The phone is still held by the old chunky hands. They look fine in the selfie photo.
  - Skin looks pale and yellowish in the hall light in several photos, and Her tops cling very tightly at the chest (judge's own notes from the photos). Nice to have.
  - Dave is only knee to hip high when he walks up to you: the same on integration. people3d.js works out a size (p.k, about 4) that QA could not find applied. Worth its own fix.
  - The VIP "Beach Club Bikini" is now a crop top, shorts and sunglasses under the old name (coder's note).
  - check-rooms.mjs is flaky on short timeouts, on integration too (coder: failed 2 of 5 here, 1 of 2 there). QA's run passed.
  - Not tested yet, for QA next round: a friend avatar on camera (an acceptance point), a dealt blackjack hand, tattoos, the other VIP outfits, the hat flying off on the bull, heist, game show, goat derby, Grandma, courier, punch and gun, and blocking people.bin.
- Sent back to fix:
  - The real people must load on the shipped branch (await block runs before isArm, isFinger and LIFT exist), checked in a real browser. A late download must not switch people over mid-game.
  - A closed body when you look down, standing, walking and on the blackjack stool.
  - No holes in Her head at the ear (Bald, Mohawk, Short, Ponytail).
  - Bathrobe without torn holes above the belt, on both bodies, standing and sitting.
  - No black cuts at the wrists and round the neck.
  - Hands on the grips on the bull ride.
  - Thumbs Up and Flex must read as that in the real selfie camera, on both bodies.
  - The uncaught "Cannot read properties of undefined (reading 'isReady')": never dispose a person's materials while compileAsync is still waiting on them.
  - Re-measure blackjack sit/stand/phone (worst task 310, 236, 140 ms against 112 and 100 ms on integration) and the cold load (11.5 s, no control) against integration, and fix what is really this branch's.

## music, round 1: PASSED by QA, merged 2026-12-22 (4b16d65). Known issues QA noted, not judged:
- With music on, the bottle girls twirl every 4 beats instead of on the 8, and the arm lift snaps 0.15-0.3 beat late (vip.js beatNow() counts from music.nextBar). Integration was worse: it never twirled with music on.
- From reading the code, not tested: with music off when a bottle party starts, turning it on mid-party plays the lounge tune instead of the party song.
- Not tested: the secret room's tune, later heist stages, a goat race, friends rooms.
- The combination with look-hall (cc6bbd8) was merged without a new browser test; the final regression covers it.

## [look-people] round 2: fix-some
- Why: A big step up. The real people load, heads are whole, the bull ride, emotes and phone camera work, a friend walks, sits and changes clothes, there are no console errors and no new WebGL contexts, and speed is level with or better than integration (p95 3.8-9 ms, draw calls at or below it, cold load 9.2-9.6 s against 9.2-9.3 s). What is left is your own body when you look down at the blackjack table. You see it every time you glance at your lap, it was asked for in round 1, and QA's photos show it plainly: slits in the default T-shirt, a torn tank top, an open collar on Her jacket and robe, black holes at the cuffs. That looks broken, so it goes back, and nothing else does. Round 2 of 4.
- Let through (known issues):
  - One-off long tasks in a warm session: phone first open 93 ms (original 827), Style 59 and 73 ms (original 835), Store 101 ms, blackjack hand 55 ms and F during the hand 59 ms.
  - After the curtain: cold 54-101 ms plus one 227 ms frame in 1 of 10 loads (integration 55-89 ms); warm one 208 ms and one 242 ms frame in 11 loads (integration one 250 ms in 7), so not from this branch.
  - Load time is integration's, not this branch's: cold 9.19-9.57 s (base 9.18-9.33, original 8.7), warm 8.10-8.13 s (base 8.12-8.16, original 4.2). Newer integration does 8.14-8.21 s cold. The slower warm load than the original is still open and belongs in the final regression pass.
  - Seated robe hem is ragged with a dotted line under it; tee hems have a dark dashed edge; cuff edges are slightly ragged.
  - The phone is still held by the old chunky hands.
  - Skin looks pale yellow and faces dark under the ceiling light. To be judged again in look-hall's new light.
  - Coder's own gaps: some fingers sink a little into the bull's grips; far away, small slits in the long and bun hair and spikes over the tee hem; a tiny see-through sliver behind the far lapel from high angles.
  - check-rooms.mjs is flaky: 4 of 12 runs failed here, 3 of 10 on integration, same short timeouts.
  - Not tested yet: the people in look-hall's new light (looks and speed after the merge), standalone mode, Dave up close, courier, Grandma, heist, game show, goat derby, punch and gun, tattoos close up, the other VIP outfits, a friend riding the bull, Her tank and His leather and robe in first person.
- Sent back to fix:
  - Tank top looks torn when you look down (Him: jagged edge, loose blue scrap, hard shoulder shards, see-through slits when seated); same check for Her.
  - Her leather jacket and bathrobe are open round a pinched neck stub when seated, with dark slits along the lapels; same check for Him.
  - Black gaps between cuff and hand on long sleeves (hoodie worst, also leather and robe).
  - Black slits on both sides of the chest cap on the default T-shirt (Him) when seated.
  - (The merge conflict QA reported is already resolved in 0603076; a dry-run merge is clean. Nothing to do for the coder.)

## [look-people] round 3: fix-some
- Why: The look passes. Everything sent back in round 2 is visibly fixed in a real browser, and draw calls, p95 and load are level with or better than integration. Two small things are left, both new on this branch and both confirmed in the code. One is a 95-150 ms freeze a few seconds after you walk in, in 12 of 20 warm loads, where integration (0 of 16) and the original have none. The other is an exception inside the renderer during the blackjack warm-up. The first is worse than the original and hits most sessions, the second is a few lines, and there is one round left. Nothing visual goes back. Round 3 of 4.
- Let through (known issues):
  - Store first open 75-214 ms at 100% CPU (accepted earlier at 101 ms). Phone open p95 21-29 ms against 18-26 on integration under the same load.
  - Long tasks on room walks under full CPU load, one run each: slots 89 and 51 ms, rodeo 105 and 94 ms, pong 74 ms (integration none / 52 / none, but 320, 73 and 51 in blackjack). Blackjack first visit: 110 ms in 1 of 3 warm runs (integration 86 in 1 of 3, original 520). Blackjack cold cache 236 ms against 174, inconclusive.
  - Blackjack wardrobe step 70 and 55 ms in 2 of 3 warm sessions (integration 0 of 3). Not profiled; probably the tank as well, so the fix below should take it. Not a reason for another round by itself.
  - Load level with integration: warm 8.16-8.22 s against 8.16-8.20 (original 4.2, still open for the final regression pass); cold 10.47 s, and 11.8 against 10.8 s, at 100% CPU. Cold load needs a quiet machine.
  - His slim bathrobe, seated: three small red specks of the stool show through the lap (50-300 px); almost nothing on the regular build.
  - His wrist has a small brown crease; Her tux, gold and sequin shirt fronts have slightly jagged side edges; Her robe has small grey fold marks by the lapels.
  - Coder's notes: a few small skin spikes at the armpit of His tank seen from behind while seated, a few tiny skin specks through the tank from outside, a patch of shirt colour at the nape of your own headless body (you can't see it yourself).
  - Your own body is about 8,100 triangles (was 4,500), still one mesh.
  - Dave is only knee to hip high up close (same on integration); the phone is still held by the old chunky hands; skin is slightly pale but fine in the new hall light.
  - CLAUDE.md's list of checks doesn't mention "people".
  - Not tested: a friend avatar live this round (passed in round 2, code unchanged), standalone mode, courier, Grandma, heist, game show, derby, bull ride, punch and gun. For the final regression pass.
- Sent back to fix:
  - The tank cut-out (vest() / nearest() in js/body3d.js) freezes the main thread 95-150 ms, 3-6 s after you walk in, in 12 of 20 warm loads.
  - The unbound SkinnedMesh speck in js/blackjack3d.js keepSpeck() throws in the blackjack dry run (4 of 5 fresh sessions), so the warm-up is silently incomplete.

## look-rooms, round 1 (fd00411): FAILED on one item, sent back 2026-12-22 (decided by the lead; the test ran outside the workflow)
Must fix: the studio curtain sinks into the back wall.
Let through:
- Cold cache: first Dragon Rush visit has a worst task of 82-358 ms (once 1111 ms in 7 runs, unexplained) against 57-316 ms on integration; it is left unbuilt behind the curtain in 7 of 7 cold loads against 3 of 7. Not repeated on the second visit. Rodeo and arcade are level with integration.
- Heist getaway: an occasional single long frame of 54-163 ms, also on integration (65-643 ms)
- Hotel: one single 126 ms task in 1 of 6 runs, cause not found (integration none in 6)
- Not tested: playing a hand or a slot by keyboard from a seat.
- Already there before this task: kitchen tiles look dirty, the sink counter is very bright, wallpaper shows through the hotel window blinds, arcade sign text is cut off (STACK THE HOUS / SPOT ME, BRO).

## look-rooms, round 2 (502eb95): PASSED by QA, merged 2026-12-22. Noted, not judged:
- 50-70 ms tasks during the game show with two test browsers running, also on integration (50-67 ms). None in round 1 on a quiet machine.
- Seen very steeply along the wall, the curtain hangs over the top of the dado rail, so the rail's edge looks slightly wavy.
- First visit to Dragon Rush on a cold cache still has its long task. Cause: the room waits for the real furniture and is not built behind the curtain. A real fix is a separate job: build the room without its machines and add them later, already warmed.

## look-people, round 4 (8bd95c9): PASSED by QA 2026-12-22. Noted, not judged:
- Cold-cache first visit to blackjack: 3 of 9 runs had one task over 150 ms (173, 261, 284 ms) on a busy machine; warm visits are clean. To be measured again in the final regression.
- Store first open about 105 ms, Style first open 130 ms once; first change of clothes while seated 52-61 ms.
- The phone is still held by the old chunky hands; skin is pale yellow.

## Final playthrough, round 1 (aa2e560): FAILED 2026-12-22. Being fixed: the cold freeze after the curtain (lfix-1), twirls every 4 beats and the lounge tune at a party (lfix-2, lfix-3), and Dave, Marco, Preston and the date at the wrong size (dave-size, added by the lead). Round 2 must check all four. Test browsers: only start Edge with qa/tools/edge-restart.sh, which runs as a guest with sync off. Noted, let through:
- Dragon Rush, first visit on a cold cache: one 77 ms task (master none). Dream 62-64 ms, joining VEGAS 61 ms, VIP menu 51 ms, all first use only.
- Warm load about 0.4 s slower than master (4.9-5.5 s against 4.5-4.9 s).
- First Bank open in a fresh browser: 227-400 ms frame gap with no long task (master 413-423 ms).
- Derby spectators are wooden dolls and the studio audience flat smileys. The hands on the phone, ball and gun are still blocky.
- Blackjack from a side seat: three hands spill past the table edge behind the card shoe (slightly better than master).
- At about 1024 px wide the drinks panel covers part of the chip rack (same as master).
- Not compared with master: the mirrored CLUB JACKPOT neon in the derby, and a dark board covering the BLACKJACK sign from some angles.
- Not tested: a full Spot Me Bro round, date and Preston up close, a friend on the bull, the high roller tower, standalone pages.

NOTE FOR ROUND 2 OF THE FINAL PLAYTHROUGH: swarm/dave-size (people at full size, who walk round you) may be merged into swarm/integration a little after you start. Before you begin, and again before you write the verdict, look at git log on swarm/integration. If the merge has landed since, reload the build and check: Dave, Marco, Preston and the date are full size with their feet on the carpet, and walk round you, not through you. If it has not landed, say so and do not count it as a failure.

## dave-size, round 1 (fd3d56e): FAILED 2026-12-22 on people walking through your face; fixed in 3513658, being retested. Noted, let through: stepped up to beer pong, clicking an answer in Dave's bubble does nothing (keys 1-4 work, same before); a punch only makes people wobble (by design); Marco's backpack sinks into the carpet when he lies down.

## dave-size, round 2 (3513658): PASSED and merged 2026-12-22. Noted, let through:
- If you stand in the middle of a doorway, the door frame cuts briefly (0.1-0.3 s) through the head of whoever squeezes past.
- If you steer into somebody on purpose while they walk, you can end up inside them.
- Seated at Dragon Rush, Dave and Marco stand slightly into the edge of the machine (same before).

## [lfix-1] round 1: fix-some
- Why: The reported freeze is fixed: with the curtain deadline forced late, lfix-1 stays at 0-122 ms after the curtain where integration has 84-370 ms, and no slow Primer call is left in the logs. What goes back is one new thing this branch causes: on a cold browser you are walked into an empty event room and the scene pops in 1.5-2.5 s later. Integration has no gap, and the photos look broken (a bare concrete corridor; an empty carpeted room while the panel says "Chip is talking"). The leftover cold hitch is a one-time first frame, under 250 ms, from another cause, so it is let through. Round 1 of 4.
- Let through (known issues):
  - One frame about 180-370 ms after walking in on a cold cache went over 150 ms in 2 of 18 loads on an idle machine (169 and 217 ms; the other 16 were 75-148 ms). Integration under the same conditions: 84, 140, 190, 185 ms. Master is disputed: 468-639 ms in this test, 53-90 ms in the bug report. Not the Primer. Traced as far as the first visible hall frames, with Dave/courier being built, the audio start (47-54 ms) and the phone build sometimes landing in the same moment. Warm: 0 long tasks in 13 of 13 loads.
  - With the other tester's browser running, more cold loads went over (160-329 ms). Not counted: shared machine.
  - Cold first use: 50-64 ms from screen3d.js 3-10 s after walking in (also on integration), 94 ms once while strolling. Heist cold 79 ms (integration 79), show cold 52-77 ms (integration 51), show warm 51-55 ms (integration 50-52).
  - Load to "Take my money": cold 8.1-8.8 s (limit 10). Warm 6.5-8.3 s against 6.1-8.2 s on integration, too much spread to call (original 4.2 s, still open for the final regression pass).
  - Back at roulette: 609 draw calls steady against 570 in the baseline. This branch does not change what is drawn; integration was not measured at that spot.
  - Not tested: the heist without Grandma or by group chat (restarts the Primer), a cold walk into rodeo, Dragon Rush or blackjack, kitchen and hotel, standalone pages, a heist or show played to the end, and the merge with the newer integration commits (dave-size, lfix-3). For the retest or the final regression pass.
- Sent back to fix:
  - Cold browser: the heist and studio rooms are empty for 1.5-2.5 s after you arrive (js/heist3d.js Primer.wanted() leaves the spares unprimed until the event is booked, and the walk is too short to finish).

## Graphics round, regression round 2 (2026-12-23, swarm/integration dc7bcd8): FAILED on one thing

The tester: "I would happily keep playing this. It looks and feels like one real casino now."
- **Sent on to be fixed (lookfix-1 in the last run):** cold GPU cache hitches at the kitchen's first visit (3 of 14 over 150 ms, max 269; master max 92), heist and show right after the curtain (186 / 167 ms), walking out of blackjack (210 ms once in 5).
- **Sent on to be fixed (lookfix-2):** grubby kitchen tiles, cut-off arcade sign, the dream and the secret room in the old look, blackjack hands past the table edge.
- **Let through:** single tasks of 224-246 ms shortly after the curtain on a cold cache (level with master); warm load about 1 s slower than master; the Map app once 271 ms (0 of 3 repeats).
- Wooden derby crowd, smiley studio audience and blocky hands are rebuilt in the playtest round.

## [own-song] round 1: fix-some
- Why: The feature is good and does what notes 11 and 12 asked. All three ways to choose a song ran whole parties, the video sits on the wall screen (at most 0.01 px off from 14 views), the beat is within 11 ms, nobody pushed a drink in 62 simulated minutes, and there are 0 console errors and 0 new WebGL contexts. One thing goes back: the DJ slip hitches every time you open it or leave it, on warm loads too, and integration (which already has master's PR #33) does not. That is worse than before, it repeats, and it is in this task's own menu. The code matches QA's guess: choose() and offSlip() in js/vip.js now call drawLeft() and drawRight() together, where integration called only drawRight(). The fix is small. Round 1 of 4.
- Let through (known issues):
  - Loading a very long audio file gives one long task when the browser hands over the decoded sound: 7:00 mp3 50-54 ms (2 of 5 loads), 7:00 wav 51-55 ms (3 of 3), 11:30 mp3 71-80 ms (6 of 6). Songs up to 3:55: none in 13 loads. It is the browser's own decodeAudioData; the same call without the game's code gave 72-80 ms. Rare, once per file.
  - The first video of a session stalls 150-370 ms as YouTube's player starts (152, 172, 229 ms in 3 warm loads without vsync). A bare test page without the game also stalled (136 and 432 ms long tasks, one 369 ms frame gap). QA could not fully separate the two. Once per session.
  - First menu open of a session: one long task of 65 and 83 ms in two runs, 0 in 10 later warm loads.
  - Single tasks of about 150-215 ms around some house parties in the first, busy session. Not seen again in later warm runs.
  - A full-length YouTube song has not been seen playing to its end: the headless guest browser stops real videos with player error 5 after about 42 s, on a bare page too. A 19 s video played to its end for all three bottles. Worth one try in a normal browser.
  - YouTube gives no access to its sound, so the dancers are only on the beat once you tap it.
  - The small print on the slip (kind of tune, BPM) is tiny in a window about 1100 px wide, the same as the old menu.
  - "Mystery Wrap (it was vodka)" on the phone still adds a drink level. It is food you ordered yourself, so it does not break note 11.
  - Not tested: sound through real speakers, touch, ogg/flac, clicking the screen when autoplay is blocked, clicking the drum pad and the ice bucket with the mouse, half/double tempo, typed BPM, slip clicks with the mouse captured, and whether hands were dealt in the blackjack part of the drinks test. QA should try the clicks and the tempo controls in the retest.
- Sent back to fix:
  - The DJ slip hitches on every opening and on the way back. Longest frame, own-song against integration, 6 warm loads each: first slip 65-97 ms against 24-37; back to the menu 46-63 against 27-42; second slip 42-55 against 15-30. Script in the first order() call 22-35 ms against 9-15. Long tasks over 50 ms in 3 of 6 loads against 0 of 6. Draw and upload one page per frame.

## [big-casino] round 1: fix-some
- Why: It does what note 6 asked. The floor is 4.2 times bigger (224,640 square units against 54,000), it looks grand from the seat, the pits and the doors, there are no empty deserts, every room is 4.8-12.1 s from the seat, and running round it is well inside the limits (p95 4.5-7.6 ms, max 505 draws, 0 long tasks, 0 console errors, 0 new WebGL contexts). What fails is plain to see in normal play: people with their backs to their machines, the Strip showing over the hotel's walls, room names cut off, guests walking through each other. I read the code: the causes of the first and third are as QA wrote, and all of them are contained fixes. Beer pong is added because "make the cramped rooms roomier" was in the task and that room is now about 30 hall units wide behind a 22-wide portal; the other rooms stay as they are. Round 1 of 4.
- Let through (known issues):
  - Only beer pong gets bigger. Blackjack, Ol' Payout, hotel, vault, kitchen, studio and the rest keep their size.
  - Standing still in the heaviest views went over 9 ms on a 77-100% busy CPU: 12.4 ms p95 cold at (300, -12) looking west with 513 draws, 9.8 ms warm at (-236, -12) looking east. The limit is for walking, and walking passes. Seat: 391 draws and p95 8.5 ms (swarm/next 345 and 4.9; baseline 430 and 13.9).
  - Load: 0.1-0.2 s slower than swarm/next, but both hit the 8 s curtain cap, so the real gap is hidden. Long tasks before the curtain add up to about 0.8-0.9 s more. NOT settled: QA measures it again on a quiet machine, against swarm/integration (limit 0.7 s).
  - Cold first walk to the slots: one 258 ms task in 1 of 2 runs (54 ms in the other), cause unknown; swarm/next had 101 and 0. NOT settled: QA repeats it cold in the retest, and it goes back if it returns.
  - Cold first use after the curtain: worst 81, 236 and 95 ms in three runs (swarm/next 238 and 144).
  - Seen once and not again: 60 ms standing in blackjack; five tasks of 51-61 ms at the Style door; 266 + 103 ms with Preston in blackjack (0 of 7 repeats). Joining a Friends room: one 118 ms task. Derby 214 ms and show 114 ms once; alternated with swarm/next they were level, so the busy machine.
  - Slots to rodeo, wall to wall, is 16.7 s. The 15 s limit is from the roulette seat.
  - The prize car is boxy and the golden goat is plain cylinders, both weaker than what stands round them.
  - Two seated guests' legs run into each other at the high-top by the bar. The bass player stands beside his bass without holding it. A cashier's fingertips poke through the front of the cage counter.
  - Map labels at the edge of the phone are cut off, and room signs cannot be clicked: both the same on swarm/next.
  - Gallery people, side-pit dealers and seated guests are statues with a slight sway.
  - The Style room is an empty shell behind a rope until its own task lands.
  - Not tested: a heist played to the getaway, happenings, the bar fight, a courier order from the phone, a second real player in the room, standalone pages, touch. The first four depend on positions, so QA should run them in the retest.
- Sent back to fix:
  - 167 of 446 crowd statues face the wrong way (129 guests, all 38 staff): the pit's turn is baked into the shared avatars.
  - The Strip shows over the hotel's walls through its archway (no ceiling).
  - The new portal pillars cover both ends of the room names, and a pilaster cuts the CONCIERGE sign.
  - Walking guests go straight through each other (10 pairs under 2.2 units in 150 s, 7 of them 0.0-0.3).
  - The doormen have no collider (you get 0.2 units from the right-hand one's centre).
  - Beer pong is a corridor: 3.4 x 7.4 room units behind a 22-wide portal. Make it wider.

## [hands-fight] round 1: fix-all
- Why: The fighting is right and stays as it is: strict right-left order, block up in 67-71 ms (90%), 21 usable things with 0 stray punches, friends, touch, +1 draw call, 0 new WebGL contexts, 0 console errors. But all seven failures are must-fix. Two are a freeze of about 300 ms on every gun draw and every pong throw, with a leaked shader program each time (swarm/next has none); one leaves a giant gun over the right third of the view; four are looks on something that is now on screen all the time, and "realistic, nothing flat" is what the user asked for. I read the code and looked at the pictures: the near() cause is as QA wrote, the stuck gun too, and the hands are faceted because both hands together are 699 triangles and both forearms 77 (they were cut down for people seen across a room). Round 1 of 4.
- Let through (known issues):
  - First block in a fresh browser: one 74 ms task, once, not repeated.
  - One 209 ms and one 54 ms task in a single punch run in the first cold session: not traced, not back in 10 profiled punches.
  - 101 and 84 ms tasks in the first half minute after one reload: not traced.
  - After the curtain: 64-99 ms on the first cold load; 52 and 216 ms on one reload into a room; none on two later reloads (swarm/next one 75 ms).
  - Load: 8.2-8.5 s against 8.2 s on swarm/next (original 4.2 s, cold 8.7 s). It was there before this task.
  - Frame time p95 11.8-12.4 ms in the fresh browser and 16.7 ms once; the rest 3.9-9.0 (limit 17).
  - Vault dial: the camera stands too far back, so the right hand turns in the air just below it (coder's note, not seen by QA).
  - The TV show, dream, kitchen and hotel do not show your hands. The bull keeps its own arms.
  - The thief's hand in the arcade's chip tower is still a flat emoji. It is a prop, not your hand.
  - Hearts, the ammo line, the red hit flash and the "you died" card are still flat. The HUD task owns them. The phone keeps its own hands until the phone task.
  - An attacker can briefly see a normal hit reaction on a friend who is blocking. The blocker's own game decides, so the hit does not count.
  - check-rooms fails now and then on timing on both branches (coder: 3 of 14 on each). It passed in QA's one run.
  - NOT settled, for QA in the retest: Dave's heist (gloves, watch, dial), the bull, holding Dragon Rush's lever, the pong drinking cup, standalone pages, hoodie / tux / tank / bathrobe, long tasks on an outfit change, two real browsers in one room, a real alt-tab or tab switch while blocking, block at 4:3, the console in the touch runs.
- Sent back to fix:
  - Gun: about 300 ms freeze on every draw from the second on (289-328 ms), +1 shader program each time. near() is not idempotent.
  - Beer pong: the same freeze on every throw (263-286 ms), 6 new programs in 4 rounds.
  - A giant golden gun stays on screen after H, B, B, H, and a second gun shows while it is out.
  - Hands and forearms are faceted wedges, no nails or knuckles, and blown out in the light.
  - Block shows open claws and square forearms, not fists.
  - Looking down, the shirt is torn at the shoulders and chest, and a blue sliver lies over the left forearm at the table.
  - The caught drink reads as a pink cylinder with a flat grey sheet, too big, in splintered fingers.

## [derby-look] round 1: fix-some
- Why: Most of notes 7 and 8 is done and stays as it is: 65 real people, five breeds of furry goats, FINISH and CLUB JACKPOT the right way round, p95 5.6-7.9 ms in 9 of 10 races, at most 279 draws in a race, 0 new WebGL contexts, 0 console errors, odds and bets untouched. What goes back is plain to see in normal play: an empty lot if you walk there early (swarm/next has none of that), a track that looks like a wooden floor with holes in it, dust nobody can see, and goats that float. I read the code and the pictures. The grey "stickers" are really holes: the dirt dips up to 14 mm and the turf 20 mm under zero, while the casino's own concrete floor lies only about 7 mm under, so it pokes through. Round 1 of 4.
- Let through (known issues):
  - A warm first-visit frame of up to about 100 ms, if some of it is left after the warming fix (now 78-102 ms; swarm/next 0; the original 829 ms plus a WebGL context). Over 150 ms cold is not let through.
  - Next race: START is accepted after 1.2-1.5 s (swarm/next 0.5-0.7 s). Space before that says "still leading the goats out" while START already looks ready.
  - Load: Take my money at 8.1-8.5 s (swarm/next 6.6-8.3; baseline 4.2 warm, 8.7 cold). Inside the 10 s budget, mostly there before this task.
  - One race at p95 9.5 ms and one single frame of 83 ms on a busy CPU. Stepping up to the counter: 75 and 83 ms in 2 of 6 tries on a busy CPU, not traced.
  - Goat app: 184, 178 and 66 ms in 1 of 6 loads, opened about 22 s after entering. Not traced; QA opens it again in the retest.
  - Rot app p95 9.6 ms. Beer pong: one 81 ms task just after the bull, not traced to this task.
  - The simplified people across the track have torn clothes and holes in faces up close. You cannot get there.
  - The game show goat stops behind your podium, and gameshow3d.js has an unused disposeGoat import. The smiley cardboard audience belongs to another task.
  - A pennant's pole runs across the middle of the goat's name on some views.
  - If the people models never load, the derby has no crowd (no fallback).
  - check-rooms fails now and then on both branches (coder); it passed in QA's run.
  - NOT settled, for QA in the retest: a friends' race with two browsers, reduce-motion, the back of the rail's FINISH board, every collider, more Rot clips, a headbutt and Dave's run up close, standalone pages.
- Sent back to fix:
  - The lot is empty until 9.0-13.6 s after the curtain (swarm/next 0.03-0.05 s), 3 of 3 runs, then pops in with a 123 ms frame. Its shadow shaders are never warmed: first visit 78-102 ms warm, 237-282 ms cold. One cause, one fix.
  - The track looks like varnished floorboards, and the casino's concrete floor pokes up through the dirt and the turf.
  - Hoof dust cannot be seen in 22 race pictures and 9 close-ups; the confetti is a few dots.
  - The goats have no visible shadow and look as if they float.
  - Floodlight poles stand in front of the K in DAVE'S KEBAB and the D in NO REFUNDS, seen from the counter.

## [own-song] round 2: accept
- Why: The one point from round 1 is clearly better, and everything else QA ran passed. Only one page is uploaded per frame now. Back to the menu and the second slip have no long tasks in the 6-load A/B, and the first slip went from 65-97 ms to 38-68 ms. What is left is a single task of 52-66 ms, 1-3 dropped frames, the first time you pick a bottle after loading. It is still above swarm/next and misses the task's own 50 ms limit, but it happens once, on a click, while you stand still at a menu. That is the kind of 60 ms first-use hitch the user said not to spend rounds on. The original's bottle menu was never measured in baseline.json, so there is no direct number for it; the original's other first uses are 520-1243 ms. Songs, wall screen, beat and drinks all work, with 0 console errors and 0 new WebGL contexts.
- Let through (known issues):
  - First DJ slip after a warm load: longest frame 38-68 ms against 25-38 on swarm/next, long tasks of 52-66 ms in 5 of 6 loads against 0 of 6. It is the left page's upload (28-35 ms) on top of drawing it. If anyone is in js/vip.js again: keep the finished song page in its own texture, made in idle time, and swap it in on the click.
  - Back to the 'House band' tab when a YouTube song is remembered: frame gaps of 59, 58 and 131 ms in 3 warm loads, no long task logged. Same cause.
  - The second slip once gave 61 ms, in the 6 loads of the per-page run. The gold bottle's pages cost 16-20 + 22-31 ms to upload.
  - The first YouTube video of a session stalls: 272 ms uncapped and once 403 ms, above the 150-370 ms let through in round 1. Once per session; a bare page without the game stalled too (136 and 432 ms long tasks), but the two were never fully separated.
  - One 305 ms frame at the start of a house party on a brand-new browser profile, with 6 ms of script in it (150-215 ms before). Four later parties had at most 52 ms. NOT settled: the final regression should start a house party on a few fresh profiles, and it goes back if it returns.
  - A few long tasks of 70-505 ms in long, drunk test sessions on a shared machine, and on the first slots and pong visits after them. Clean loads: slots 0 of 6, pong 0 of 2.
  - Small print on the slip is tiny in a window about 1100 px wide, the same as the old menu.
  - Still let through from round 1: very long audio files (7 minutes and up) give one 50-80 ms task; the first menu open once gave 65 and 83 ms; YouTube dancers are only on the beat once you tap it; a full-length YouTube song has not been seen to its end; Mystery Wrap still adds a drink level.
  - Not tested: real speakers, touch, ogg/flac, clicking the wall screen when autoplay is blocked, slip clicks with the mouse captured, whether hands were dealt in the blackjack part of the drinks test. This round's house and file parties were ended early, and YouTube blocked from a fresh session was not rerun; round 1 covered both, and only js/vip.js has changed since.
- Sent back to fix: none

## [big-casino] round 2: fix-some
- Why: All six points from round 1 hold, and three open questions are closed: load is level with swarm/integration (8182-8248 ms against 8230-8323 cold), the 258 ms task on the first walk to the slots did not come back in 4 cold runs (82-95 ms), and the heist and happenings work in the new hall. One thing blocks, and it is new: the high table, stools and bench put into beer pong this round stand in the straight line routeFor() (js/main.js) draws from your feet to the archway, and a walk has no way round them. From the map you grind on the spot for about 10 s. If Dave's heist starts while you stand there your keys are locked for about 36 s, you never reach the vault, and one run ended outside the building. swarm/integration gets out from there, so it is a regression, and a locked walk that goes nowhere is a functional bug. I read the code: the cause is as QA wrote. How you got through the back wall is not explained yet. Small, contained fix. Round 2 of 4.
- Let through (known issues):
  - Standing still in the heaviest views goes over 9 ms on a 43-97% busy machine: 10.7-12.0 ms p95 at (300, -12) looking west with 502-512 draws, 10.3-14.8 ms in the SE corner with 520. Walking is 4.2-6.5 ms with at most 568 draws. The seat has 387 draws (baseline 430).
  - Load: the two longest tasks before the curtain add up to about 0.4-1.5 s more than on swarm/integration in the cold pairs. The time until you can play is the same, but both sit at the 8 s curtain cap.
  - Cold first use right after the curtain: worst 63, 175, 144 and 187 ms (swarm/integration 143, 151, 137).
  - One-off tasks: derby 60 ms in 1 of 3 walks, one spin with 144/97/97 ms at 97% CPU (not repeated in the next 2), first map open 53-56 ms (swarm/integration 62-69), heist 56 ms, happenings 58 ms.
  - Clean spins: p95 8.4-11.7 ms, 456 draws at most.
  - Dave can stop half hidden behind the end of a slot bank when you stand in the slot field. He still talks to you.
  - The phone map draws every room as the same size pad, so the wider pong room does not look bigger on it.
  - Coder's simulations, not seen by QA: guests brush the waiter closer than 2.2 units about 3 times in 20 minutes, and running straight at a guest who is turning a corner can bring you under 1 unit. Guests on their rounds do not dodge Dave, the happenings crowd or friends.
  - check-ball.mjs fails now and then for the coder, on untouched master too. It passed for QA.
  - Still let through from round 1: only beer pong is enlarged; slots to rodeo takes 16.7 s wall to wall; boxy prize car and plain golden goat; the bass player does not hold his bass; two guests' legs cross at the high-top; a cashier's fingertips poke through the cage counter; map labels cut off at the phone's edge and room signs not clickable; gallery people, side-pit dealers and seated guests are statues; the Style room is an empty shell behind a rope.
  - Not tested: a punch that lands or a full bar fight, a courier order through the phone app (he was called from the console), a second real player, touch, pong opened standalone, waiter laps with walkers dodging him. The final regression should do the bar fight, the phone order and standalone pong.
- Sent back to fix:
  - Automatic walks out of beer pong get stuck on the new furniture: 4 spots on a 0.45 grid, 6 of 6 tries still in the room after 8 s (swarm/integration 0.6-0.7 s).
  - The heist softlocks you from the same spot (keys dead for about 36 s, never at the vault), and in one run you ended up outside the building through pong's back wall.

## [hands-fight] round 2: fix-some
- Why: A big step up. The gun freeze and the second gun are gone, the hands look like hands, and block, combos, parry, friends, 20 usable things with 0 stray punches, 0 new WebGL contexts, 0 console errors and +1 draw call all hold. What goes back is small and contained. Two things in the task do not work or look wrong up close: the lever hand never shows, and the uppercut is an open claw. I looked at the pictures and add the gun, which QA had as a lesser note: the task asks for a proper grip, and now a long white handle hangs below two hands that only touch it with the fingertips. The two hitches are new compared with swarm/next (pong 222-266 ms against 63-64, outfits 53-127 ms on every change against mostly none) and have short fixes, so they go along, but the outfit one is not worth a round of its own. Round 2 of 4.
- Let through (known issues):
  - Outfit change: a leftover task of up to about 80 ms after the split is fine. Do not chase the last 50 ms.
  - Pong step-up in a fresh browser: up to 150 ms is fine (swarm/next 63-64 ms).
  - First sip of a drink: 51 ms, once. Heist walk-in, cold: 69 and 56 ms (not compared with swarm/next).
  - Bull: 0-135 ms tasks against 0-139 on swarm/next, first ride 104-112 against 106-114. The first, noisy pair had max frames of 306 and 302 ms. No regression shown.
  - Load: cold 8.2-9.1 s, once 9.9 s on a busy machine (swarm/next 8.2-8.5, limit 10). hands.bin adds 552 kB.
  - Frame time p95 up to 16.3 ms on first room visits on a busy machine (limit 17); 4.9-13.3 ms in most flows.
  - The champagne bottle's cap is visibly ten-sided up close.
  - Tattoos sit on a paler patch than the skin, most visible on pong throws. Same colour line on swarm/next.
  - check-rooms is flaky on both branches (1 fail in 5 runs here, 1 in 4 on swarm/next).
  - Not tested: turning the vault dial by hand, the heist past the first lasers, standalone game pages, two real browsers in one room, a real alt-tab between apps, the console in the touch runs. The final regression should do them.
- Sent back to fix:
  - Dragon Rush: your hand never goes to the lever (you3d.js lie() overwrites slots3d.js reachLever() every frame).
  - Uppercut: an open claw at impact instead of a tight fist. In the same pose table: the straight punch's wrist is bent down at impact.
  - Golden gun: the long ivory grip hangs out below the hands, held by the fingertips. It needs a real grip.
  - Beer pong: 222-266 ms freeze on the first step-up in 4 of 4 cold runs (swarm/next 63-64). The held ball is warmed with the wrong number of clipping planes.
  - Outfit change: 53-127 ms task on every change, also for outfits already worn (57-87 ms). Split body and arms over two idle slices.
  - swarm/next has moved on since QA's run: merge it in. My test merge gives one conflict, in js/waiter3d.js.

## [dragon-look] round 1: fix-some
- Why: Next to the user's picture the machine is in another class, and performance holds (p95 3.3-4.3 ms, limit 9; 0 long tasks on a first visit; 0 new WebGL contexts; 0 console errors in normal play). I looked at the pictures: all five of QA's points are real, visible and small. The user asked for "SEXIGT", and a black slab in the sky, a sliced dragon head in the wall and grey top multipliers are what a player would call ugly. All five go back, QA's minor notes do not. Round 1 of 4.
- Let through (known issues):
  - The gold ingots have an almost black underside and read a bit like dark bowls.
  - In a 390-wide portrait window BUY BONUS, i and TURBO are outside the view or under the drinks card until you look around.
  - First hall frame after the curtain with a cold cache: 149, 196, 191 ms, and 207 ms in an earlier run (swarm/next 201, 129, 67 ms). In the hall, once, gone after a warm reload.
  - One 66 ms task in the 8 s after arriving in Dragon Rush in one cold run (swarm/next 61 ms twice).
  - One uncapped seated run had 51-98 ms tasks; the repeat had none in 30 s. QA puts it down to the shared CPU.
  - Not tested: the heist aisle's machines, standalone mode, sound, a friend watching the machine, a real (non-headless) browser. QA's next round or the final regression should do them.
- Sent back to fix:
  - Sky: hard black band with a straight seam (rgb 0,0,2 against 12,4,16). New in this task.
  - The big flying dragon comes through the back wall on wins, sliced off (the path is older than this task).
  - xN labels slide out of their cells on the lower rows (bottom edge at 0.53-0.65 of a cell in rows 3-6, limit 0.50).
  - x512 is grey-white and x1024 pale beige: the top values must be the richest molten gold.
  - BUY BONUS: near-black text on the red cap while its menu is open. In the same go: TURBO and BUY BONUS run right up to the edges of their caps.

## [hands-fight] round 3: fix-some
- Why: Five of the six points from round 2 hold: closed fists, a real two-handed gun grip, pong step-up with 0 long tasks cold (was 222-266 ms), one 56 ms task in 16 outfit changes, and the merge. Blocks, combos, parry, friends, 18 usable things with 0 stray punches, 0 console errors and 0 new WebGL contexts hold too. The lever is the one thing left. The hand is behind you (128 degrees off) or hangs in the air over MEGA BUCKS, and the second case looks broken on a main machine. I read the code and QA's cause is right: slots3d.js reachLever() uses the camera before world.js seat() has moved it. I add one thing QA did not know: the DRAGON RUSH poster is a flat page element pinned over the 3D picture (slots.js panels, '.dr-right'), so it would cover the hand as well when the lever is down. Small, contained fix. Round 3 of 4: nothing else goes back.
- Let through (known issues):
  - One-off hitches in a warm session, not traced: 139 and 85 ms in one run of 10 punches, 172 ms in the block and shot test. Repeats gave one 63 ms frame in 30 punches and none in the block and shot rounds.
  - One 384 ms frame in the third lever test with 5 ms of script and no long task. Looks like the machine or the GPU, not proven. The final regression should watch for it.
  - Walk to pong, second cold run: one 218 ms frame with a 59 ms long task.
  - First use with a cold cache: lever pull 80 ms, sitting at the slots 61, walk into the slots 94/67/62, slots warm-up in the background 151 and 57 ms (that code is not from this task).
  - Small tasks: 5 pong throws gave one of 61 ms, outfits one of 56 ms (tux, first time), closing the phone one of 63 ms (baseline 90 and 69).
  - Load: 8.1 and 8.8 s cold, 8.2 s warm (limit 10; baseline 8.7 cold, 4.2 warm). After the curtain 50-142 ms cold, 51 ms warm.
  - Looks: the back of the gun is a plain flat gold block up close; a lager comes in a tumbler with ice and orange; tattoos sit on a paler patch; the hook's wrist bends 38-55 degrees.
  - The lever is out of a real arm's reach, so the hand is drawn on the line of sight in front of the ball, and a bit of red may show above the fist.
  - Still let through from round 2: first sip 51 ms, heist walk-in 69 and 56 ms cold, ten-sided champagne cap, check-rooms flaky on both branches (passed this round).
  - Not tested: Dave's heist and the vault dial, picking the gun up from its stand, the VIP sofa with the menu, the waiter's own rounds, standalone game pages, two real browsers in one room, a real alt-tab, the console in the touch runs, the champagne bottle this round. The final regression should do them.
  - For whoever merges: swarm/dragon-look rebuilds the machine and its lever and has no reachLever(). A test merge conflicts in js/slots3d.js and index.html. The hand on the lever must be carried over to the new lever and checked again there.
- Sent back to fix:
  - Dragon Rush lever: the hand must be on the ball from wherever you sat down, for a hold and a short click, and must not be hidden by the poster when the lever is down.

## [hands-fight] round 4: accept
- Why: The lever, the one point sent back, is fixed from all three spots (drawn hand to ball at most 4.5 degrees, was 128), and QA passed the round. Only the merge step stopped, on scripts/check-rooms.mjs "timed out waiting for: a complaint". I read the code: pipeUp() in server/rooms.mjs drops a line when another regular is already typing, so Big Tony's complaint is sometimes skipped by chance, and the check only punches him once. That code is not from this branch, whose only server change is one `block` field in the player state. I ran the check 6 times on each branch: 12 of 12 passed. Nothing to send back. Redo the merge step; if check-rooms.mjs times out on "a complaint" or "the regular bets", run it again instead of stopping. Any other failure there is a real stop.
- Let through (known issues):
  - check-rooms.mjs is flaky: "a complaint" (cause above; 1 of 4 runs in the merge step) and "the regular bets" (1 of 3 on swarm/next without this branch; cause not traced). QA had 2 of 4 fail, I had 0 of 6 here and 0 of 6 on swarm/next. Worth a small separate fix to the check: punch again until he answers.
  - Walk into the slots, warm: one 178 ms frame with no long task and no script; 39, 39 and 33 ms in the next 3 reloads. Probably the machine or GPU, not proven. Watch in the final regression.
  - One 88 ms task about 3 s after the curtain in 1 of 5 warm loads, not traced. Cold: 78 ms in one run, 69 and 54 in the other.
  - One 51-53 ms animation frame from props3d.js at the slots, once cold and once warm.
  - Cold first use: grabbing the mouse 68 ms, idle hall 67, a short lever click 52. First punches, blocks and gun draws: 0 long tasks, max frame 74 ms.
  - Load 8.2-8.4 s cold, 8.2-8.3 s warm (limit 10; baseline 8.7 cold, 4.2 warm). The warm load is slower than the original, as already noted in round 3.
  - Lever: a bit of red shows above the fist; the hand can be 7-11 degrees off for a moment if you click within about 0.2 s of sitting down (coder's simulation); sound and spin start about 0.16 s before the lever moves.
  - The back of the gun is a flat gold block up close.
  - 18 usable things clicked with 0 stray punches, not the 20 in the criteria.
  - Not tested: the vault dial, picking the gun up from its stand, standalone game pages, a real alt-tab, two real browsers in one room, the console in the touch runs. Not repeated this round: pong, outfits, drinks, the bull, the heist, 4:3 pictures. The final regression should do them.
  - For whoever merges swarm/dragon-look: it rebuilds the lever without reachLever(). Carry over reachLever() and the on/grab lines in updateLever(), then test the lever again there.
- Sent back to fix: none

## [drunk-feel] round 1: fix-some
- Why: The feel is right: four levels you can tell apart, nothing rocks (roll at most 1.43 degrees), 0.20 ms on the GPU, 0 long tasks at the first drink, no CSS on the stage, bets land where you aim, 0 console errors. But the picture is burnt out. I looked at the shots: Dave's question is pale yellow on white from level 2, your own cards are white blanks at level 4, and a pillar at level 3 fills the view with yellow. That is unreadable and ugly, on the exact note the user complained about. All three come from one line in the shader (js/drunk3d.js FRAG, the glow add). The fourth point, the hand put out to a wall or table, is named in the task and the player never sees it land. So all four QA failures go back (as three jobs), plus a merge: hands-fight is in swarm/next now and js/you3d.js conflicts.
- Let through (known issues):
  - Draw calls peaked at 717 on the walk into blackjack at level 4 in one run, 475 in another (limit 650, baseline 742-748). The drunk pass adds 1-2 calls. Watch in the final regression.
  - Cold first use: 63 and 79 ms after the curtain, 118 ms on the first sober walk (no repeat).
  - One 58 ms task on the way back to sober, from slots3d.js next() building in the background, not this task.
  - One 230 ms frame with no long task on casino.go to the slots at level 4. Cause not traced. Watch in the final regression.
  - Dream to hotel: one 74 ms task when the dream is first drawn (dream build, not this task).
  - Warm load 8.2 s against 4.2 s in the original (cold 8.3 against 8.7, limit 10). Already noted for hands-fight; not shown to come from this task.
  - Croupier, pit dealers, boss and cashier comment but can't turn their heads (baked statues). The blackjack regulars don't react to you being drunk. (Coder's report.)
  - Focus blur uses distances from the floor plan, not real depth, so it is approximate inside rooms. (Coder's report.)
  - Standalone 2D pages have only the drunk sound, no picture effect. (Coder's report.)
  - Staff comments are one flat bubble sprite in the 3D scene, and the waiter's bubble is still HTML as before.
  - Not tested: a second player seeing you reel, regulars turning their heads, people walking round you, Black Coffee from the phone, the VIP video, beer pong and the goat derby while drunk, standalone mode, how the muffled sound sounds, random hiccups and stumbles over a long session. QA's next round or the final regression should do them.
- Sent back to fix:
  - Text you look at must be readable at every level: Dave's question 17.7 sober, then 3.8 / 1.9 / 1.3 / 1.05 at levels 1-4; answers 8.9, then 2.3 / 1.4 / 1.06 / 1.05. Target at least 4.5. Same for blackjack cards, totals and felt print from level 2 up, people's comments, Chip's question and the wheel's pale wedges.
  - The glow must look like warm lamps, not a burnt picture: blown-out pixels 0.3% sober, 5.7% L1, 8.6% L3, 11.3% L4; hands, Dave, pillars and ceiling panels lose all shading.
  - The hand put out to a wall or rail must be seen landing: all 7 measured targets were below the picture (y -1.11 to -7.19, bottom edge is -1).
  - Merge swarm/next (now with the finished hands-fight) and solve the conflict in js/you3d.js without losing either side.

## [phone-hand] round 1: accept
- Why: Everything the user asked for works in QA's run: T and P in the hall, rooms and seats, t stays a letter in the text fields tested, right click still blocks and takes the chip back, all 18 apps open, 0 new WebGL contexts, 0 console errors. I looked at the pictures: the phone sits properly in the new hand and the screen wakes on the way up. The only failure is one hitch of 84-107 ms if you press T in the first seconds after the curtain. It happens once, is far below the original's first open (827 ms and 2 new contexts), and is better than swarm/next at 0.4 s (131-533 ms). Not worth a round.
- Let through (known issues):
  - First phone open within about 5 s of the curtain: one long task of 84-107 ms (0.4-3 s after), 0/54/0 ms at 5.5 s, clean from 9 s. This misses the task's own 50 ms limit. Cause (QA's profile): open() comes before the handset is warmed, so its shaders compile on that frame. If anyone is in js/phone3d.js again: when it isn't warmed, start compileQuietly in open() and hold the picture back until it's ready. Re-test: qa/tools/ph-early1.mjs.
  - One-off tasks in apps: Store 59 ms (first open), Map 90 ms (second pass). App loop: 145 and 57 ms in 1 of 4 unprofiled runs; one 476 ms task in a profiled run, mostly native time, not traced and not seen again. An idle hall had 108-165 ms in the same period. Watch in the final regression.
  - First room visits with the phone cycled, cold: slots 81 ms, rodeo 62, pong 60. None on the second visit.
  - Load: 12.3 s on the first cold load with another tester on the machine (limit 10, baseline 8.7), 8.1-8.2 s on reloads (baseline 4.2). The reloads match what earlier tasks measured (8.2-8.3 s). The cold figure was not compared with swarm/next: the final regression must measure it on a quiet machine.
  - The home screen says "Press T to put your phone away" on touch screens too, and that line sits tight under the GrubGrab and Camera labels (still readable; same position in swarm/next).
  - Thin slivers of the casino show at the rounded corners of the phone's screen (same shape in swarm/next).
  - Phone landscape: the phone button lies over the stock ticker (swarm/no-topbar is reworking the bar).
  - With the phone out at the roulette table, a held right button may take back a chip instead of blocking. (Coder's report.)
  - The phone can't be opened during the slots bonus, dishwashing, the morning after, or while passed out or dying. If the real people fail to load, the phone floats without hands. (Coder's report.)
  - Beat tapping at your own party moved from T to M (js/vip.js), because T was taken there. Tested, works.
  - Not tested: riding the bull with the phone, room chat with a second player, the drum pad click, the bank's card fields, the first-time "Press T" tip, standalone mode, how the sounds sound. The final regression should do them.
  - For whoever merges: swarm/next has got big-casino since QA's merge (b2e4f35). My trial merge has no text conflicts, but nobody has run the two together: run the checks and a short T/P smoke in the hall and a room. swarm/no-topbar carries the first pass of this work (d126057): keep this branch's hand code in js/phone3d.js, and no-topbar's phone button and cover() changes.
- Sent back to fix: none

## [show-crowd] round 1: fix-some
- Why: The audience, wheel, goat, Daves and payouts work, and performance holds (studio p95 4.3-6.3 ms in most stretches, 84-120 draws, 0 new WebGL contexts, 0 console errors). But the open ends of the stands look broken on the walk in and after every show, in a task whose whole point is "nothing flat". I looked at st-0, st-1 and dragx5-0door, and a small node calculation confirms that both end faces in slice() are wound backwards. It is a tiny fix, so it goes back alone.
- Let through (known issues):
  - One warm set of three shows had p95 10.0 / 9.7 / 9.9 ms (target 9) with another tester running, and one win reached 10.4 ms under load. The two other warm sets had 6.1-7.9 ms.
  - Cold first use: tasks up to 119 ms in show 1 and 123 ms in show 2, none in show 3. The slow shader links QA tagged belonged to the phone apps and other rooms, not the studio. In the other cold session: 55-74 ms on the walk, 63 ms in blackjack.js.
  - 335 ms idle task just after the curtain in the first cold run; the largest in the second was 109 ms. Not attributed. Watch in the final regression.
  - First warm reload with the profiler on: 56-75 ms shader links and one 174 ms task. Another warm load: 149 ms about 3.4 s after the curtain. One 60 ms task after a show ended.
  - Scattered 60-288 ms frames at the podium, and one 819 ms frame on a walk to the studio, while other testers were running. QA infers contention, not proven; the 819 ms one did not return in the next 3 shows. Watch in the final regression, on a quiet machine.
  - Load: cold 8.8-9.0 s (limit 10, baseline 8.7), warm 8.2-8.4 s (baseline 4.2). The warm figure matches what earlier tasks measured (8.1-8.3 s), so it is not put on this task, but it is still about twice the original: the final regression must look at it.
  - Chip's face and the Daves' white shirts wash out nearly white under the key light.
  - The brown trousers on the hoodie man in the front row look like bare legs at a glance.
  - People in rows 2 and 3 away from the podium use the simpler bodies and may show small seams close up. No real-time shadows in the studio. No fallback audience if the people files fail to load. (Coder's report.)
  - Not tested: DEAL with D, cookies and car in QA's own runs, a real touch device, standalone mode, sound (so nobody has heard the flapper click). DEAL with D should go into the short retest, the rest into the final regression.
- Sent back to fix:
  - The outer ends of the raked stands have no side wall: rows 2 and 3 look like thin purple sheets floating over the floor. js/showkit3d.js slice(), the end-face loop at lines 79-83.

## [dragon-look] round 2: fix-some
- Why: The machine is in another class than the user's picture, all but one of round 1's points are confirmed fixed (the flying dragon was not filmed for a full lap), and performance holds (seated p95 6.6-7.6 ms, biggest win 5.9-7.5, limit 9; 0 new WebGL contexts; 0 console errors in normal play). One thing goes back: the big-win banner lies on top of BONUS COMPLETE. I looked at b-super-epic1.png: the title is a ghost, the total is cut off and the ingot covers the banner's title. The timing is older than this task, but it is unreadable text at the best moment of the game, in a task about looks, and QA's simulation puts it in 29% of normal and 50% of super bonuses. I read the code and QA's cause is right. I add one thing: in the gap before the collect screen, SPIN or Space can start a paid spin (busy is false, free is 0, spin() does not look at inBonus), so a longer wait needs a guard. Round 2 of 4: nothing else goes back.
- Let through (known issues):
  - Warm load 8.1-8.4 s against 4.2 s in the original. Same figure as earlier tasks measured, so not put on this one, but still about twice the original. Cold 11.1 s once (limit 10, baseline 8.7) with the CPU shared. The final regression must measure both on a quiet machine.
  - Cold first use: 300, 130, 134 and 58 ms in the hall after the curtain, 90 and 50 ms on the first walk into the slots (original 2060 ms). Gone after a warm reload. The 300 ms one is above the 250 ms line, but it is one time, cold cache only, with the CPU shared. Watch in the final regression.
  - Warm: 140 and 65 ms tasks in the 8 s after arriving at the slots in 1 of 2 runs; one 53-54 ms idle task from vip.js in 2 of 3 loads; one 52-70 ms idle task from props3d.js. The last two files are not from this task.
  - First bonus: one 222 ms render task in one session. In 7 more after fresh reloads: 82, 62 and 115 ms in one, 50 ms in another, no slow render frame in the rest. QA reads it as CPU contention, not proven. Watch in the final regression.
  - Paytable's first opening 150 ms and buy menu 60 and 55 ms in one contended run, not seen on two fresh reloads. Watch in the final regression.
  - p95 9-16 ms (one spin 20.3) with other testers on the CPU; 4.9-8.1 ms on the quieter machine. Worst 0.8 s slice of a whole bonus 7.7-11.4 ms.
  - Roulette 543 draws (baseline 456-539). Blackjack and the slots are far below their baselines.
  - Holding the lever and pressing F exactly between two turbo spins starts to stand you up, then sits you down again. Same logic in swarm/next.
  - Getting up between rounds leaves the paytable showing on the machine.
  - After a super bonus an admirer's chat bubble can cover the top of the FREE SPINS screen (not from this task).
  - In a free spin that wins 8x or more and also gives extra spins without 3 pearls, the "+N SPINS" banner replaces the win banner at once. The win still shows on the deck. (My reading of the code, not tested.)
  - The deck buttons go down by themselves, with no finger on them. The lever overshoots about 7% at the bottom.
  - Not tested: standalone mode, sound, a friend watching the machine, the heist aisle's machines, a real (non-headless) browser, a full lap of the flying dragon. The hall machines got only two pictures. The final regression should do them.
- Sent back to fix:
  - The big-win banner covers the BONUS COMPLETE screen (over 50% opaque for 1634 ms at BIG WIN, 2637 ms at DRAGON JACKPOT). Only one of them on the glass at a time, and no paid spin may start while the collect screen is on its way.

## [dragon-look] round 3: fix-some
- Why: Everything sent back in round 2 works (0 ms of banner over BONUS COMPLETE in three real bonuses, no paid spin in the gap), the machine looks excellent, and performance holds (seated p95 5.1-6.1 ms, limit 9; 0 new WebGL contexts; 0 console errors). Two deck buttons do not know that the collect screen is up. I looked at gJ-buy.png and gI.png and read the code: QA's causes are right. One shows two screens drawn through each other, the other spends the player's money behind a screen and can hide a win. Both are functional bugs in this task's own flow, so I do not waive them, even though swarm/next has the same conditions. The fix is a few words in js/slots.js. Nothing else goes back, and the next round needs only a short retest.
- Let through (known issues):
  - Load: warm 8.2-8.6 s (baseline 4.2), same as earlier tasks measured, so not put on this one but still about twice the original. Cold 9.1-9.2 s (baseline 8.7, limit 10). The final regression must measure both on a quiet machine.
  - Cold first use: 173 and 212 ms in the hall after the curtain. The slots walk and first 8 s: max 116 and 301 ms in one session, 67 and 68 ms in the other (original 2060 ms). The 301 ms task is above the 250 ms line, was seen once and has no known cause. Watch in the final regression.
  - Warm first walk into the slots: up to 312 ms in earlier runs at high CPU load, none in the last run. No matching GL call or game function found. Watch in the final regression.
  - Real bonus p95 6.2-9.9 ms and long tasks up to 216 ms with the CPU at 85-100%. The trace shows 1-5 ms of CPU in each of the ten it caught. A later repeat had none, and one of 51 ms.
  - Biggest win p95 9.8 ms in one run at 85-93% CPU (limit 9); 5.3-6.0 ms in the others apart from one 7.7.
  - First buy menu 113 ms in one contended run, none in the last run.
  - Long tasks from vip.js (not this task's file).
  - Roulette hall 551 draws on arrival (baseline 456-539 in spins). Blackjack max 326 against 742-748.
  - Getting up between rounds leaves the paytable showing on the machine.
  - A chat bubble can cover the top of a bonus screen, this time a bet offer over BONUS COMPLETE (not from this task).
  - Holding the lever more than 0.45 s during the last big-win banner replaces it with the TURBO banner. (Coder's report.)
  - While BONUS COMPLETE is up, the round deck button says START though the screen says COLLECT. It does collect. (Seen by me in QA's pictures.)
  - The smaller items let through in round 2 still stand.
  - Not tested: standalone mode, sound, a friend watching the machine, the heist aisle's machines, a visible browser window. The right side was seen only as part of the front views, and the lever was not retested from four sides. For the final regression.
- Sent back to fix:
  - BUY BONUS works while BONUS COMPLETE is up, and the menu and the collect screen are drawn through each other. canBuy() in js/slots.js does not check epicDone.
  - AUTO pressed while BONUS COMPLETE is up plays paid spins behind the screen (in 5 of 5 runs; two of $20 in the first), and a $205 win there got no banner. auto() in js/slots.js does not check epicDone.

## [style-room] round 1: fix-some
- Why: The boutique does its job: everything wearable is there, buying, saving and reloading work, no console errors, no new WebGL contexts, p95 4.4-7.3 ms at the mirror (limit 9). But a click through solid wood can overwrite a saved look, and the mirror never looks you in the eye, which is what the mirror is for. Two small, visible text faults go along in the same round. I read the code and QA's pictures; I ran nothing myself.
- Let through (known issues):
  - Warm first walk in: one long task of 59-70 ms in 6 of 8 walks (the task's own limit was 50). QA traced it to the first upload of the 1024x1024 price-tag canvas (42-46 ms). Happens once per page load. The coder may fix it while in the file, but it does not decide the next round.
  - One second visit had four long tasks of 51-54 ms with no script attached; the other three had none.
  - Cold first use: up to 323 ms in the hall, 368 ms on the walk and 183 ms in the shop in one session; 51-76 ms in the other. The 323 and 368 ms tasks are above the 250 ms line, were seen once and are unexplained. Watch in the final regression.
  - Cold, while shaders were still arriving: p95 13.4 at the door, 15.7 at the barber, 11.3 at the hats, 9.7 in the corner. Warm is fine.
  - Load: cold 8.2-8.4 s (baseline 8.7), warm 8.1-8.2 s (baseline 4.2). Same as earlier tasks, so not put on this one, but still about twice the original when warm. For the final regression.
  - In the mirror the archway is a flat, blurry painted picture of the hall. Clearly visible from the mirror and the barber's chair, and the user has said "inget 2D", so tell the user about it.
  - Your fists are up in front of you, but in the mirror your arms hang by your sides unless you punch or block.
  - Friends in the boutique do not appear in the glass, and friends see only what you own, not what you try on. (Coder's report, not tested.)
  - Glasses, necklaces, held things, capes/wings and tattoos have no free spots for new items. scripts/check-style.mjs fails with a message when that happens. (Coder's report.)
  - Already in swarm/next, not from this task: the phone's Style turntable often stays an empty black box on first opening (over 13 s, 3 of 3 runs on swarm/next, 5 of 5 here). It looks broken and needs its own fix before the final PR.
  - Not tested: standalone mode, a friend in the shop, shooting at the tailor, sound, touch, a visible browser window, quick change on the phone.
- Sent back to fix:
  - You can aim and click through solid furniture (27 of 813 aimable directions), and one stray click can overwrite a saved look. StyleRoom.aim() in js/style3d.js never checks what is in front.
  - Your reflection looks 12-19 degrees down whatever you do, so there is no eye contact in the mirror.
  - The till counts locked things: "Pay $50 for 2 things" when one can be bought, then "Pay $0 for Leather Jacket". label() in js/style.js.
  - Three of the five tattoo cards cut off their outer letters (DAVE 4 EVER, NO RAGRETS, ALWAYS RED).

## [lookfix-1] round 1: fix-some
- Why: A real step forward: the walk back into the hall is clean, getProgramInfoLog is gone from the frames, and heist and show have a lower worst case than swarm/next. But the kitchen, the first item on the list, still freezes on a cold cache on a quiet machine (187 and 179 ms; original 0-92) and now takes 1.3 s longer to open. QA has one clear cause with a small fix: up to 14 shaders in the making at once, and slots3d.js and vip.js compiling outside the shared line. I checked both in the code: myTurn/handedOver only look at a GPU fence, and those two files never call them. Round 1 of 4. I read the code and QA's data; I ran nothing myself.
- Let through (known issues):
  - First walk into blackjack, cold: one 103-115 ms task in 9 of 10 runs (67 in the other), one big picture sent while shaders are being made (js/world.js upload()). swarm/next 96-127, original 520. Once per fresh browser.
  - Heist and show called 1 s after the curtain, cold: quiet runs 80-106 ms and 70-109 ms. With another tester on the CPU up to 140 and 152 (167 once in a later batch); swarm/next up to 230 and 118 in the same batch, 901 and 235 in the second. The task's 100 ms target is not met, but it is a one-time hitch. The cap may improve it.
  - Kitchen runs of 294, 248, 241, 216 and 193 ms were measured with another tester on the CPU. The 294 is above the 250 ms line. Judge by quiet runs after the fix.
  - One cold tour on a busy machine: the walk into blackjack 210, 163, 115 and 107 ms, the arcade 108 ms, one 145 ms frame at pong.
  - Shortly after the curtain, cold: 0-102 ms normally, 384 ms once in an uncapped run and 182 ms once, neither traced. The 384 is above the 250 ms line and unexplained. Watch in the final regression.
  - Picture sending in vip.js takes 32-43 ms a go cold and gave one 54 ms task after a warm reload. Other warm tasks 51-52 ms (limit 50, profiler attached).
  - Load: cold 8.2-9.2 s, once 10.6 on a busy machine (original 8.7); warm 8.2 s (original 4.2). Level with swarm/next. The warm load is still about twice the original: for the final regression.
  - 5 canvases, the same as swarm/next (original 2 at rest). No new WebGL contexts when the phone opens.
  - Shader errors are silent unless localStorage['fr.shaderlog'] is 'true' (by design, noted in CLAUDE.md).
  - Not tested: the archways after 20 s of standing still, the standalone kitchen, a friend turning up, a big win right after walking in, changing shirt or phone case, waking from the hangover, phone apps right after the curtain. For the retest.
- Sent back to fix:
  - Too many shaders in the making at once: up to 14 at T0+1 s and 14 again at T0+10 s in a cold kitchen visit (179 ms frame with 3 ms of CPU). One cap for the whole casino, with js/slots3d.js, js/vip.js and js/screen3d.js under it, and the phone's apps waiting until an event is over.
  - The kitchen takes 6.8-7.2 s to open against 5.5-5.7 s on swarm/next.
  - swarm/next has moved on: merge it and resolve the conflict in js/slots3d.js (prepaint is gone there).

## [lookfix-2] round 1: fix-some
- Why: Everything on the list is gone in QA's browser run: kitchen, arcade signs, dream, secret room, and the blackjack hands stay on the felt. No console errors, no new WebGL contexts, draw calls under the limit. One thing goes back: at the far-left blackjack stool the table's limit sign stands in your own cards every round. It was there before this task, but it looks broken, it sits in the layout this task drew, and it is a small fix. I looked at QA's blackjack pictures and read the code; I ran nothing myself.
- Let through (known issues):
  - Stool 82: the shoe hides about half of hand 1's cards and part of its bet. Corner numbers and total stay readable, and QA finds it better than swarm/next.
  - Middle stool: three hands of five cards run together into one strip. All on the felt, each with its own total. The check only promises three clear cards a hand there (five from a side stool).
  - From a side stool, a split hand's total sign can hover close to the middle player's cards (coder's note).
  - Cold cache, once each: 193 and 128 ms (session 1) and 265 ms (session 2) in the hall just after the curtain; 131 and 151 ms at the start of the first kitchen walk. None on the clean warm runs. The 265 is above the 250 ms line and was not traced: watch in the final regression.
  - First walk into blackjack: up to 708 ms in cold session 2 with the CPU near 100% (original 520). None on the clean warm visits. Not measured cold on a quiet machine: for the final regression.
  - Dream: one-time tasks of 92 and 77 ms in one first dream and 57 ms in a fourth, none in the two between (swarm/next 53 and 59). Max 431-476 draws (swarm/next 427).
  - Under load (CPU 90-100%): up to 364 ms in the arcade, roulette, blackjack and kitchen; swarm/next up to 442 in the same conditions. One was this task's code: 192 ms in busts3d.js next(), cold. One head timed alone takes 9-14 ms.
  - Load: cold 8.2-9.2 s (original 8.7); warm 8.1-8.2 s (original 4.2), level with swarm/next at 8.1-8.5. The warm load is still about twice the original: for the final regression.
  - 5 canvases, the same as swarm/next (original 2).
  - Still pictures on purpose: the arcade cabinets' screens, the secret room's board and the goat painting.
  - When swarm/powerups-world is merged: its pay-out for ties in js/blackjack.js uses the old fixed offset and should use SPOTS.pay(hand, hands), or the chips can land wrong from the side stools.
  - Not tested: stool -60 (mirrors 60 in the code), splitting by the button, washing a plate all the way to the rack, your actual date's head, friends at the table, sound, standalone mode.
- Sent back to fix:
  - The limit sign stands in hand 1 at blackjack stool -82. Move both its pieces (the gold foot and the face are separate meshes in js/blackjack3d.js) clear of every hand, bet and pay-out, and have scripts/check-felt.mjs cover it.

## [no-topbar] round 1: fix-all
- Why: The bar and the ticker strip are gone and desktop looks good, but the thing that replaces them does not work yet: when your money changes the watch rises outside the window (2-7% of the dial in view on desktop, 24% in portrait), and Tab is covered at blackjack and the derby. The blackjack plate is buried, portrait has buttons on the bets, and its ticker still reads as a strip along the top, which the user called a hard no. All nine QA findings go back: seven are plainly broken or in the way, and the other two (the clipped roulette plate, the Drinks app's margins) are small fixes in the same round. I looked at QA's pictures and read the code; I ran nothing myself.
- Let through (known issues):
  - Long tasks on a busy machine (CPU 65% in one sample), on both builds, not traced to this task's files. Spins: up to 547 and 424 ms here, 428 and 207 on swarm/next (original up to 143 ms during a spin, 542 at YOU DIED). These are above the 250 ms line, so they are unconfirmed, not cleared: measure on a quiet machine in the retest.
  - Walk to Dragon Rush: 491 and 211 ms here (82 in an earlier run), swarm/next 70 ms and none (original 2060). Heist start: 101 and 135 ms here (522 and 535 in an earlier run), swarm/next 52 ms and none. swarm/next looked calmer in both: measure these two first in the retest. If they repeat on a quiet machine they go back.
  - Money changes: 20 bets gave no long task, max frame 28 ms, 25 layouts costing 22 ms in total. Not literally zero layout, but nothing you can feel.
  - Draw calls: hall 433-439 (original 430, swarm/next 432-433), blackjack 239 (original 742), Dragon Rush 272 (swarm/next 266), spin 448-466 (original 456-539).
  - Load: 8.13-8.42 s to Take my money (original 4.2 warm, 8.7 cold), level with swarm/next at 8.15-8.96. The warm load is still about twice the original: for the final regression.
  - 5 canvases, the same as swarm/next (original 2 at rest). No new WebGL contexts.
  - During the first minutes the result card covers half of the controls card. Readable.
  - Dragon Rush's plate headings are small at 1366x768; the sums are readable.
  - By design: on foot the balance shows on Tab or when it changes. On the bull, or with your hands busy, Tab gives a slip of card. Pong and the heist use their own arms without a watch. Pong, the bull and the derby have no brass plate.
  - The controls card does not come up by itself in portrait or on touch; it is in the phone's Settings.
  - Speech bubbles are drawn over the scene, so a pillar does not hide them. Some bubbles and the name tags are camera-facing sprites. The HTML consoles pinned to the furniture stay.
  - Blackjack in portrait: the console is wider than the window, so DEAL and the small chips are off the sides until you look along the rail. This task did not change the console's layout.
  - casino.booze.add() without abv breaks the game loop. Console only; every real caller passes it.
  - Not tested: riding the bull, a full pong match, a derby race, friends in a room, clicking the ticker, renaming the casino, texting while drunk, the takeover card, standalone mode, and the watch on foot in portrait outside blackjack and Dragon Rush. For the retest.
- Sent back to fix:
  - The watch rises outside the window when money changes (and in portrait the fist hangs over the wheel).
  - Tab: the consoles cover the dial at blackjack and the derby, and a corner of it at pong. In portrait the dial is cut at the left edge at blackjack and Dragon Rush.
  - The blackjack plate is buried in the rail on 4 of 5 stools.
  - Portrait: the watch and phone buttons lie on the bets, CLEAR, Rebet and the reels.
  - Portrait: the LED ticker looks like a strip along the top.
  - The roulette plate is cut by the left edge at 1366x768 and 1920x1080.
  - Chip counts and the bet label show through the raised arm.
  - The phone's Drinks app has no side margins.

## [powerups-core] round 1: fix-all
- Why: The branch does not merge into swarm/next (f516944), so nothing about the power-ups has been tested yet. I repeated the merge without touching the worktree: 1 conflict in js/blackjack.js and 3 in js/brawl.js, as QA said. The branch last merged swarm/next at 45f8bd9 and swarm/lookfix-2 landed after that. The fix is small and the way through each hunk is clear. This says nothing about the quality of the power-ups. I read code and ran check-felt.mjs on a temporary copy of the half-merged tree (it passed; it does not load the two conflicted files). No browser.
- Let through (known issues):
  - None. Nothing was tested, so nothing is waived. The coder's own gaps (beer pong 120.8% with a perfect robot arm and blackjack 100.8% with card counting, both with no cards; the simulation compares no cards with all cards, not every subset) are still to be judged after QA has run.
- Sent back to fix:
  - Merge the current swarm/next and resolve js/blackjack.js: every pay-out, ties included, on SPOTS.pay / SPOTS.seatPay, with the tie-breaker and its 1500 ms wait kept.
  - Resolve js/brawl.js: swarm/next's treasury, with this branch's gun rules and bullet count on the PLEASE TOUCH sign.
  - Run every check script again on the merged tree, check-felt.mjs included, and commit a tree that merges cleanly.

## [lookfix-1] round 2: fix-some
- Why: The main goal is met: the kitchen is quiet on a calm machine (110, 50, 0, 0, 0 ms; round 1 187 and 179) and opens in 5.6 s, the heist is at 50-69 ms, and the hall is clean from every archway after a short wait. Three things go back. Win and level-up effects are starved for about two minutes, so a new player's first level-up shows nothing: that is new with this branch. The first walk into blackjack still stops for 216-260 ms in 10 of 21 cold runs, with a known cause in lookRound(). A phone app opened straight away stays an empty box, and the Map now comes later than on swarm/next. All three have small fixes in files this task already owns. I read the code and QA's pictures; I ran nothing myself.
- Let through (known issues):
  - Kitchen, cold: 152, 120 and 114 ms with another tester on the CPU. One 472 ms task 13 s in, once, also with the other tester active and not traced. It is above the 250 ms line: watch in the final regression.
  - Show called 1 s after the curtain, cold: 175 ms once with the CPU at 96%, otherwise 0-66 (swarm/next 110-128). Opens in 18.0-18.3 s (swarm/next 17.7-18.0). Heist opens in 15.1-16.2 s (15.0). 6 cold runs each, not 10.
  - First walk into blackjack, cold: 96-114 ms from one big picture (accepted in round 1, original 520).
  - Walking back into the hall without standing still first: derby 91 and 77 ms, arcade 112 and 60. One 215 ms task just after leaving blackjack in about 25 cold walks, not traced.
  - Just after the curtain, cold: 155-317 ms in all 10 quiet runs, swarm/next 190 in its one quiet run, up to 339 busy. Part of this is above the 250 ms line. Let through because it is point (d), known and level with master in the task (224-246 there), and happens once per fresh browser. The coder got a hint for a cheap try. For the final regression.
  - Phone opened straight after the curtain, cold: one freeze of 822-945 ms (swarm/next 891-1035, original first open 727); 567-591 ms at 3 s (594-648); none at 25 s. Well above the 250 ms line, but level with swarm/next and only in the first seconds of a fresh browser. For the final regression.
  - Map on a cold cache: one 131-170 ms task when its picture arrives (swarm/next 78-109, original phone first open 727). The hitch is let through, the delay is not.
  - Cold first use of other rooms: derby 149, arcade 112, slots 61 ms. Warm: kitchen 62 ms, otherwise one 51-72 ms task per run, mostly the boutique's price tags.
  - At the till, about 7.1 s in, the kitchen wall changes in one step (rail gone, lighter tiles, a blue panel). Same on swarm/next as tested, but the kitchen has been rebuilt there since: look again after the merge.
  - Load: cold 8.2-9.7 s (original 8.7), warm 8.2-8.4 s (original 4.2). The warm load is still about twice the original: for the final regression.
  - 5 canvases, the same as swarm/next (original 2). No new WebGL contexts.
  - Not tested: a friend turning up, the standalone kitchen, changing shirt or phone case with the phone out, an app during an event, paying at the till, washing a plate to the end and walking out, a VIP bottle with crew, a real win's effect in pictures, heist and show in pictures, sound, touch, a visible browser window. For the retest or the final regression.
- Sent back to fix:
  - Win and level-up effects: 35 of 37 jobs still queued at 96 s, not done at 116 s (swarm/next done at 88 s), and the LEVEL 12 medal never shows. js/flair3d.js pump() and want().
  - Blackjack, cold: 216-260 ms in 10 of 21 runs, a blocking shader wait inside lookRound() for a late guest's shader nobody asked for. js/world.js.
  - Phone apps: the first app stays an empty box if the phone is opened straight on it (also on swarm/next), and the Map comes at 7.5 s against 2.3-4.7 s. js/phone3d.js, js/screen3d.js.
  - Merge the current swarm/next (f516944) first: the kitchen was rebuilt there, so its warm-up must cover the new materials. A trial merge had no conflicts.

## [no-topbar] round 2: fix-some
- Why: The bar is gone in every state QA tested, the look is right and nothing measured is clearly worse than swarm/next. But the watch replaces the balance, and it tells you that you won when you lost: surrender $100 and it lights up a green +$50 for a $50 loss, and a lost hand or pull never shows at all. That is a functional bug in the core of this task. The strap is visibly broken in the block and gun poses, the Dragon Rush plate never shows a normal bet, and in phone landscape the buttons cover the amount on the result card. All are contained fixes. I checked the causes in the code and looked at QA's pictures; I ran nothing.
- Let through (known issues):
  - Phone portrait 390x844: the raised forearm crosses the left rim of the wheel (by eye 10-20 px of its 190) and hides the leftmost number columns for about 2.4 s after every result. This breaks the letter of "never cover the wheel or the bets". Let through because QA marked it minor, the fist is clear of the wheel now, it goes away by itself, and the pose is what gives 100% of the dial in view at five window sizes: tuning it without a browser risks that.
  - Cold cache, the very first load with the CPU busy: one 428 ms and one 96 ms frame just after the curtain, not repeated in two more cold loads. The first is above the 250 ms line: for the final regression.
  - The ad for broke players: one 560 ms and one 130 ms frame about 8 s in, seen once, not compared with swarm/next, cause unknown. Above the 250 ms line, so unconfirmed, not cleared: measure in the final regression.
  - Cold long tasks after the curtain 59-62 ms (swarm/next 52-84), warm none. Spin: longest task 60 ms (swarm/next 66, original 61-143). One 52 ms task in steady blackjack with the CPU at 90%. 20 bets in a row: no long task, max frame 58 ms, 24 layouts costing 10 ms in total.
  - Heist, first 21 s: one run with 104 ms plus seven of 52-70 ms with the CPU at 90%; three more runs on each build had none.
  - Load to Take my money: warm 8.15-8.21 s (swarm/next 8.15-8.18, original 4.2), cold 8.37-9.08 s (swarm/next 8.63-8.70, original 8.7). The warm load is still about twice the original: for the final regression.
  - Draw calls: hall 438 (swarm/next 434, original 430), spin 451-461 (446-460, original 456-539), blackjack 237 (252, original 742), Dragon Rush 272 (266). 5 canvases, no new WebGL contexts.
  - Looking straight down (pitch -1.2) your belly covers half the Tab dial. On foot with a level gaze the forearm covers the bottom edge of the watch's frame; the numbers stay readable.
  - "F · stand up" is shown to touch players, who have no F key. Older than this branch.
  - Portrait: the stick and the punch and block buttons lie over the Dragon Rush deck. From the CSS it looks the same on swarm/next; not compared live.
  - "Click to play" covers the top of the roulette plate until the mouse is grabbed.
  - Not tested: a second player in a room, a full beer pong match, a real push at blackjack (now asked for in the retest), the watch over every sleeve in this round, sound.
- Sent back to fix:
  - The watch shows returned stakes as winnings: surrender $100 shows +$50 for a $50 loss, a $25 blackjack win shows +$50, a $20 pull that pays $13 shows +$13. js/main.js worth.
  - A net loss never reaches the watch when you sit anywhere but roulette (6 lost hands watched, and lost pulls). js/watch3d.js.
  - The Dragon Rush plate says ON THE TABLE $0 during a normal pull (11 of 11). js/main.js, js/slots.js.
  - The strap is a stiff ring wider than the wrist: a gap in the block pose, and the forearm pokes through it in the gun pose. js/watch3d.js.
  - Phone landscape 844x390: the result card slides under the touch buttons, which cover the end of the amount.

## [powerups-core] round 2: fix-some
- Why: The rules, the saving, the draw, the cap and the simulation hold up, and the show looks good with no console errors, no new WebGL contexts and no long tasks in 12 profiled shows. But this is the moment the user asked to be beautiful, and at blackjack and beer pong the betting console lies over the cards' text, the card you keep is cut off at the roulette table (the default view) with fingertips through its face, and on a slowed machine the cards take 46 s or more to turn up. All are contained fixes. I looked at QA's pictures and read the code; I ran nothing. While reading I found one more: the Goals app sends you to the wrong wall for your collection.
- Let through (known issues):
  - Phone Goals app with all 46 cards owned: first open 67 and 53 ms on two warm loads, 122 ms once when the machine was slower; none in 6 opens with no cards. Original phone first open 727 ms. One 344 ms frame on the first scroll in 1 of 2 runs, no long task, not traced. That frame is above the 250 ms line, so unconfirmed, not cleared: for the final regression.
  - Blackjack, first run at the side stools: tasks up to 371 ms (+60) and 218 ms (-60), not traced. 6 profiled ties on two fresh loads had none. QA puts it down to load on the machine, without proof. The first is above the 250 ms line: for the final regression.
  - Real level ups, warm: 53, 59 and 74 ms profiled (no power-up code in them), 62, 89 and 126 ms unprofiled and not traced. Cold cache, first level up: 90 and 100 ms. Treasury: one 51 ms task. Doing nothing for 45 s: one 50 ms task in 1 of 2 runs.
  - Level up to choice on a normal machine: 3.51-4.15 s (design 4), jackpot 5.81 s (design 6), up to 7.4 s in profiled runs, 7.45 s in a cold first session. The slowed machine is not let through.
  - Load to Take my money: warm 8.12-8.29 s (original 4.2), cold 8.69-8.90 s (original 8.7). The warm load is still about twice the original, as on swarm/next: for the final regression.
  - Draw calls: table 451-459 with the show up (original 430 steady, 456-539 in a spin), entourage 488, collection wall 452, blackjack 253-306 (original 742). 5 canvases, the same as swarm/next (original 2).
  - Simulation with NO cards: counting at blackjack 100.8%, a perfect robot arm at beer pong 120.8%. The base games, not the cards (99.9% and 98.0% with all of them). A trained or champion derby goat also earns $41 or $112 a race without cards.
  - Card Shark: the first card you keep flies up behind the other two and the level sign.
  - With a free mouse the first click on the pack of late cards only grabs the mouse, though its label says click to pick up.
  - The Goals app has a horizontal scrollbar (372 px in 370), with and without cards; not compared with swarm/next.
  - CLAUDE.md's list of checks does not mention powerups, powershow, worldcards or felt.
  - CRLF line endings were not independently confirmed by QA (the coder reports no damage).
  - Not tested: the 0 and +82 stools for the card effects, whether the golden ball looks gold, level ups during a bull ride, pong match, derby, heist or show, the effects in those games and in the bar, VIP and dream, friends in a room, sound, standalone mode. For the retest or the final regression.
- Sent back to fix:
  - Blackjack and beer pong: the console (and the BEER PONG sign) is drawn over the three cards and hides their text and 1-2-3 badges. js/room3d.js pins.
  - The card you keep is cut off by the top of the window at the roulette table (pitch -0.62) at 1366x768, 1920x1080 and 1116x794. js/powerups3d.js SHOW.
  - 3-4 fingertips stick out through the kept card's face, everywhere. js/powerups3d.js HELD_AT, SHOW.
  - CPU slowed 4x: 46.0 and 51.9 s from level up to choice, a third try not open after 60 s. js/powerups3d.js prepare() on js/props3d.js later().
  - "It did its job" message: gold text on the raised watch arm (Tie Breaker, Rewind); Blind Eye's line goes behind the console and its sunglasses behind the controls card. js/cardfx3d.js, js/blackjack.js.
  - Goals app: says the collection hangs on the east wall between Dragon Rush and the parking lot; it is on the south wall between beer pong and the kitchen. js/goals.js:246. Found by reading, not by QA.

## [no-topbar] round 3: fix-some
- Why: The task itself works now: no bar anywhere, the watch matched the saved balance in every round QA settled, losses show while seated, the Dragon Rush plate is right, no console errors and no new WebGL contexts. Two small things go back. Every time you block a punch in a long sleeve, your wrist has a slab of leather inside the cuff and a strap like a rubber tyre round it, in the middle of the view: that looks broken, and the watch is the centrepiece of this task. The result card on top of the wheel is rare, but it breaks "never cover the wheel" and is a few lines in one function. QA did not fail the strap's thickness; I added it after looking at the pictures. I checked both causes in the code; I ran nothing. Everything else stays as it is.
- Let through (known issues):
  - Long tasks are not cleared. The CPU was at 71-100% in nearly every sample: stalls of 50-560 ms at random on this branch, up to 662 ms on swarm/next, and somewhat more of them here, mostly in the first 9 s and the heist (heist run 1: 430 and 325 ms against none; other runs level). QA blames the busy machine, without proof. Above the 250 ms line: measure on a quiet machine in the final regression.
  - Heist: a 419 ms texture upload and a 448 ms draw (js/flair3d.js:747), not explained by the busy machine. Buying a bonus in Dragon Rush: up to 533 ms, not compared with swarm/next. Both for the final regression.
  - One 89 ms task shared by floorplan.js prepare and a canvas getContext. Cold cache, first use after the curtain: 69, 74 and 68 ms.
  - Load to Take my money: warm 8.12-8.29 s (swarm/next 8.16-8.28, original 4.2), cold 8.90 s (original 8.7). The warm load is still about twice the original: for the final regression.
  - Draw calls: hall 435-438 (swarm/next 432-433, original 430), spin 450-462 (444-458, original 456-539), blackjack 238-275 (225-258, original 742), Dragon Rush 273, up to 291 on autoplay (266). 5 canvases on both builds.
  - matchMedia('prefers-reduced-motion') is asked about 5 times a frame (swarm/next about 1): about 6 ms per second in total, 0.5 ms at most.
  - "Drag to look" touches the wheel's left edge at 667x375 until the first drag.
  - After a quick re-deal the last round's figure stays on the dial for up to 3 s.
  - Portrait 390x844: the raised forearm still crosses the wheel's left rim for about 2.4 s after a result (let through in round 2). The tent still covers part of the roulette plate.
  - Found by the coder in the code, older than this branch, not tested: at an online blackjack table, walking away in mid-hand and then being knocked out could refund the bet and still pay the hand. Worth its own check.
  - Not tested: a second player in a room, a full beer pong match, the game show's money, insurance and split on the dial, 568x320, sound, standalone mode, a visible browser window. The heist watch was not compared.
- Sent back to fix:
  - Watch over a long sleeve: the leather pad under the case shows inside the cuff in the block pose (about 50x20 px, 6 of 6 long-sleeve combinations), the strap's edge shows as a hairline inside the cuff, and the strap is as thick as a tyre. js/watch3d.js PAD, js/body3d.js strapOn().
  - Phone landscape: after 844x390 is resized to 667x375 the result card lies over the wheel (2 of 2) until the next resize. js/paper3d.js column().

## [lookfix-1] round 3: fix-some
- Why: All three returned points are fixed (win effects show at once, blackjack 10 of 10 cold runs at 94-106 ms, the phone's picture comes on the first opening), and the task's own list is as good as or better than swarm/next. One thing goes back: walking into the boutique right after the curtain in a fresh browser can stop the game for 760-915 ms. It is older than this branch, but it is over three times the 250 ms line, on a normal walk into a room, and it is the blocking shader wait this task is about. The cause is traced and the fix is a small guard in one place, so it is cheaper to do here than as a new task. While reading I found the same unguarded draw when you walk out of the shop. I read the code and QA's data; I ran nothing.
- Let through (known issues):
  - Map on a cold cache, frame-rate limit off: 214, 260, 279, then 129-186 ms when its picture arrives (swarm/next 85-89, but 3 s later; original phone first open 827). Two are above the 250 ms line. Let through because at 60 Hz, 25 s in, four openings gave none, none, 65 and 96+53 ms. Not measured at 60 Hz in the first seconds: for the final regression.
  - Phone opened just after the curtain, cold: 581 ms at 0.2 s (swarm/next 611), 484-507 at 3 s (500-534). Above the 250 ms line but not worse than swarm/next, and better than the original's first open (827). Tapping Map from the home screen: 169-209 (204-226). For the final regression.
  - Just after the curtain, cold: 109-309 ms, the task's point (d), once per fresh browser. Partly above the 250 ms line: for the final regression.
  - Rooms not built behind the curtain are bare when you arrive, at 60 Hz: boutique 2.0-3.0 s (swarm/next 2.8-5.1), derby 1.1 s (0.4). With the frame-rate limit off the boutique was empty for 33.4 s (34.5), and still bare after 11 s in 2 of 2 runs (1 of 2). For the final regression, at 60 Hz.
  - First walk into blackjack, cold: 94-106 ms from one big picture (original 520).
  - Kitchen, cold: 57 ms and none; 240 ms at the start of the walk in a third run slowed by constant screenshots. Only 3 runs, not 10.
  - Heist 53-55 ms, opens in 15.3-15.7 s. Show 63-68 ms, opens in 18.0 s. 2 runs each, not 10.
  - Walking back into the hall, cold: slots 84+59, boutique 88+76 ms, the other rooms none. Into Dragon Rush 70 ms.
  - Level up during the cold walk to blackjack: medal from 0.9 s, no sparks seen, 103 ms. Standing still both show, 73-74 ms.
  - Warm reload: boutique 129 ms once, then 51-64 (swarm/next up to 258); walk back from it 63. Map opened for the first time after the reload, frame-rate limit off: 167 and 221 ms.
  - Load: cold 8.2-9.6 s (original 8.7), warm 8.3 s (original 4.2). The warm load is still about twice the original: for the final regression.
  - 5 canvases, the same as swarm/next (original 2). No new WebGL contexts.
  - The kitchen wall at the till still changes from beige to white tiles at about 7-8 s, also on swarm/next and after the kitchen's rebuild.
  - Not tested: a friend turning up, standalone mode, a real win's effects, trophies, washing a plate to the end, an app during an event, heist and show in pictures, sound, touch, a visible browser window, whether a guest in 'shutters' glasses was there in the blackjack runs.
- Sent back to fix:
  - Boutique, cold: one 760-915 ms freeze (swarm/next 823-915). The mirror draws the shop before the shop's shaders are made. js/style.js, the frame hook at line 265 and leave() at line 256 (the second found by reading, not by QA).

## [powerups-show] round 1: fix-some
- Why: The show works and beats preview.html everywhere except inside the picture windows, but there half a gold star and a ring lie across the object on every card, in every show. That looks broken, and so does the picture's box sticking out of the back of the jackpot card as it turns. On a portrait phone buttons cover card text and take the taps. The rest sent back is small and has a known cause: a hitch that comes back at level ups, the 4 s limit, the crowd that never looks, and the broken console handle. I read the code and looked at QA's pictures; I ran nothing. The branch is identical to swarm/next (9f51113), so these faults are already in there and the fixes come as new commits.
- Let through (known issues):
  - The first 0.65 s: LEVEL n is gold on a gold medal and hard to read, its last digit goes into the spinning medal at 0.30 s ("LEVEL 1" for level 10), and the empty plaque outline crosses the medal. It lasts half a second, and the same text is clear over the cards afterwards.
  - p95 is not under 9 ms in every part of the show: intro 7.0-9.4 ms, waiting 7.6-12.0, choice and hand 7.2-12.7, against 8.3-10.3 in the hall at rest. CPU at 70-100% from other agents. For the final regression on a quiet machine.
  - Long tasks other than the slip: warm 0-148 ms per segment with changing causes; one 332 ms frame without a long task, not traced. The 332 ms is above the 250 ms line but was seen once: for the final regression.
  - Cold cache, first level up: 53+59 and 54 ms in the intro; 84, 74 and 79+123 ms at the choice, partly late shaders, not all traced.
  - Load to Take my money: warm 8.22-8.31 s (original 4.2), 9.4 s once with the checks running; cold 8.88-9.12 s (original 8.7). The warm load is still about twice the original: for the final regression.
  - Hall 435-440 draws at rest (original 430), 452-460 with the show up; the show itself adds 17 at most (limit 25). 5 canvases (original 2), no new WebGL contexts.
  - One 60 and one 146 ms task on the way back to roulette from the other rooms.
  - Walk off with the cards up and they hang low to the right, partly outside the window, until you look at them.
  - Beer pong: the chosen card goes to your pocket because your hand holds the ball, so you never see it held.
  - The pit's baked, statue-like staff do not react to anything.
  - Not tested: sound by ear or from the live output (only the offline recording: peak 0.663-0.692, never clips), friends in a room, bull ride, derby, heist, show, dream, choosing with a drink or the gun in your hand, standalone mode, a visible browser window.
- Sent back to fix:
  - All 46 cards: the star and ring from the back show inside the picture window, also on the card in your hand and at the edge on portrait cards. js/powerprops.js cardFrame().
  - The picture's box sticks out behind the card when it is nearly edge-on, in the turn and in the flight to your hand (QA called it small; same code, and it shows in the jackpot turn). js/powerups3d.js uDeep.
  - Long task when the card lands: the level-up slip's text fitting takes 34-186 ms, in 9 of 18 profiled level ups (whole task cold up to 231 ms, warm up to 125). js/paper3d.js fit().
  - Portrait 390x844: buttons over cards 2 and 3 (62 and 90 of 1275 points not tappable), footers cut by the bottom rail, long lines starting under the window frame.
  - Level up to choice 4.18-4.57 s in 9 of 9 unprofiled runs (limit 4.0); jackpot 5.99-6.17 s (limit 6.0). js/powerups.js.
  - Nobody turns to look when the lights go down, and a bronze or silver level up gets no reaction at all.
  - casino.powerups.show is overwritten by js/cardfx3d.js:80, so .now(), .freeze(), .draws() and .listen() are gone.

## [lookfix-1] round 4: fix-some
- Why: The returned point is fixed: the boutique's 760-915 ms freeze is gone (5 valid cold runs, nothing of 60 ms or more once inside), and so is the draw on the way out. But the branch can't go in as it is: powerups-core landed during the test and the merge now conflicts. I repeated it without touching the worktree: two hunks, js/vip.js and scripts/check-style.mjs, nothing else. Since it goes back anyway, one small thing goes with it: in a fresh browser the picture stops for 95-192 ms several times while you just stand in the hall, more often than on f516944, and that is stutter during play and the very thing this task is about. I read the code and it fits QA's reading (firstDraws only ends its frame when a shader is made or a draw takes over 12 ms, so many first uses can land together), but nobody has proven it is the cause. One try only: if the gaps are still there but no worse than swarm/next, they are let through. This was round 4 of 4: if there is no round left, the lead has to do the merge and leave the gaps as a known issue. I ran nothing in a browser.
- Let through (known issues):
  - Just after the curtain, cold: one task of 158 and one of 170 ms at 60 Hz, the task's known point (d). With the frame-rate limit off and the CPU at 91-100%: up to 279 ms in the first 2.5 s, above the 250 ms line. For the final regression.
  - First walk into blackjack, cold: 110 ms (original 520). Dragon Rush 69 ms (original about 2060).
  - Boutique, cold: empty for 1.4-2.2 s when you arrive (earlier 2.0-3.0). With the frame-rate limit off 33.0-34.5 s, as before. For the final regression, at 60 Hz.
  - Boutique, trying clothes on at the mirror, cold: one 56 ms task. You appear in the glass 0.07-0.36 s after the shop does.
  - Boutique p95 14.8 ms in the smoke tour, 8.1-8.5 ms steady at the mirror.
  - Two spins under heavy load: 153+103 and 197+184 ms (f516944 had 389 ms under the same load). The other spins mostly none.
  - One 235 ms frozen frame next to a texture upload in Primer.work, seen once, cause not proven. Watch in the final regression.
  - Warm, 45 s standing still: one 101 ms frozen frame from lookRound in js/world.js (f516944 none). Seen once.
  - Kitchen, cold: 66 ms on the walk, 60 ms at the sink. Only 1 run with numbers.
  - Warm reload: one 52 ms task on one walk to the boutique; p95 15.6 ms just after the curtain.
  - Load: cold 9.2-9.4 s (original 8.7), warm 8.14-8.18 s (original 4.2). The warm load is still about twice the original: for the final regression.
  - 5 canvases (original 2 at rest). No new WebGL contexts.
  - The task's 10 cold runs of each flow were not done, and its target of no task over 100 ms is not met everywhere (see above).
  - Not tested this round: heist, show, the kitchen wall change, phone apps other than Map, friends in a room, standalone mode, sound, touch, a visible browser window.
- Sent back to fix:
  - Merge swarm/next (9f51113 or later) and solve js/vip.js and scripts/check-style.mjs, keeping both sides. Then a short retest, the power-ups' first level up on a cold cache included, because their shaders now go through this branch's line.
  - Repeated frozen frames, cold, standing still in the hall: gaps over 90 ms 5 and 6 per run (f516944 1 and 3); with 3 spins, gaps over 60 ms 7, 9 and 16 (2, 1 and 7), three of them back in 3 of 3 runs at 145-192 ms. js/screen3d.js firstDraws(): a limit on how many never-drawn programs go in one frame.

## [no-topbar] round 4: fix-some
- Why: Both points from round 3 are fixed, the merge with the power-ups holds, there is no bar in any state QA checked, and the money on the watch matched the balance in all 14 blackjack hands. One thing goes back. On a portrait phone in a long sleeve, a black spike comes up through the watch's glass and touches the figures at every result (2 of 2 real losses, three kinds of sleeve, 360-430 wide). It looks broken, it is on the centrepiece of this task, and it is new from last round's fix. I looked at QA's pictures and read foot() in js/watch3d.js: the middle ring of the leather is lifted with no upper limit. It should be a few lines. I ran nothing. This was round 4 of 4: if there is no round left, the lead makes this fix before the merge; it should not go out as a known issue.
- Let through (known issues):
  - Cold cache, new GPU process, just after the curtain: long tasks of 209+154, 305, 117+145 and 55 ms in 4 runs (swarm/next 138, 146 and 210 in 3). The 305 ms is above the 250 ms line, once in 4, CPU at 69-90%; fitting the strap is only 17-28 ms of it. For the final regression on a quiet machine. Warm: none.
  - Load to Take my money: warm 8.14-8.23 s, about twice the original's 4.2 s; cold 8.58-9.06 s (swarm/next 8.75-9.07, original 8.7). For the final regression.
  - Draw calls: hall 434-439 (original 430), spin 457-461 (original 456-539), blackjack 269-279 (original 742), Dragon Rush 312 during a bonus. 5 canvases, no new WebGL contexts.
  - Small long tasks: 76 ms in a cold spin (original 61-143), 66 ms in the goat race, 77 ms in 1 of 2 level-up draws, 125 and 83 ms in bought Dragon Rush bonuses. Blackjack: 16 of 50-71 ms in one 4-minute run, but level with swarm/next side by side (1 and 0 against 2 and 1 in 75 s).
  - Holding Tab while the three level-up cards are up puts the watch behind them: you cannot read your balance until you have picked. Not compared with swarm/next.
  - 1366x768: the result and news cards run to the window's edge, so their right border is cut. The text is readable.
  - The power-up card show was ready only about 25 s after entering in the headless browser with no frame-rate limit; cards earned before that wait and then show. Not this branch's code: check at 60 Hz in the final regression.
  - FLAT-LIST.md does not cover what the power-ups added. QA saw no flat DOM after a level-up draw, but nobody has gone through that code. To be completed before the PR.
  - Portrait: the raised arm still crosses the left side of the table for a moment after a result. 'Click to play' still covers the top of the roulette plate until the mouse is grabbed.
  - check-rooms.mjs fails now and then, on untouched swarm/next too (the coder: 1 of 3 runs there). It passed in QA's one run.
  - casino.booze.add(0.05) with a wrong argument gives an error: console only, no player can reach it.
  - Not tested: a second player in a room, a full beer pong match, insurance and split, the game show, the heist, standalone mode, sound, a visible browser window.
- Sent back to fix:
  - Phone portrait, long sleeve: the leather under the watch comes up through the glass in the raised pose (max z 0.0559 tux, 0.059 hoodie, 0.0854 blackjack; the glass is at 0.0262). js/watch3d.js foot(): keep the lifted ring below the back of the case.

## [powerups-games] round 1: fix-some
- Why: QA found nearly all the cards working, with fps, draw calls and WebGL contexts fine. But Bankrupt Insurance stops the whole game show every time, and Audience Favourite gives a console error and no prop. I read the code: both come from the same name clash (Studio's this.ready flag hides Stage3D's ready() method). Two heist looks go back in the same round, because I looked at QA's pictures and they look broken: the Sticky Gloves chips are big discs floating in front of a black hand, and the nitro is two solid white shapes over the lower part of the view while you steer. All of it is small. I ran nothing. The faulty code is already in swarm/next (9f51113), so the fix must be merged there before the PR.
- Let through (known issues):
  - Long tasks of 50-370 ms in runs with and without cards, on a shared machine at 73-85% CPU. Blackjack 19 without cards and 0 with; the derby race 142-252 ms and then 0 on a warm reload; pong clean on the repeat. QA judged it contention, not proven for each one. For the final regression on a quiet machine.
  - First seconds after the curtain, cold cache: up to 461 ms while the check scripts were running. Above the 250 ms line, not repeated on a quiet machine. For the final regression.
  - First visit, cold: Dragon Rush 69+144 ms (original 2060), blackjack 51+64 ms (original 860), once each. Heist arms 52-57 ms once per night.
  - Load: cold 8.4 s (original 8.7), warm 8.4 s (original 4.2). The warm load is still about twice the original: for the final regression.
  - 5 canvases (original 2 at rest), same as swarm/next. No new WebGL contexts.
  - Draw calls: hall 441 (original 430), the rest at or under the original where there is a figure. No original figures to hand for Dragon Rush, pong, heist, derby and studio.
  - js/blackjack.js sleeve() throws if the card is taken away while a hand waits at insurance: only casino.powerups.reset() in the console does that, no player can reach it.
  - By design: Loose Sleeve and Blind Eye only work at your own blackjack table, and Golden Hay and Stampede do nothing in a room's shared derby.
  - Not tested yet, for the retest: two browsers in a room (only check-rooms and the code), a second BANKRUPT the same day, the umbrella in a picture, the turbo button and Rewind's hourglass by mouse, Steady's sway measured, reduced motion.
- Sent back to fix:
  - Bankrupt Insurance: the show stops before the buy-in with "this.stage.ready is not a function" (js/cardroom3d.js:37, js/gameshow3d.js:252 and :781), 4 of 4 tries.
  - Audience Favourite: the same error as an unhandled rejection at every show, and the television never appears.
  - Sticky Gloves: the gloves stay black (0 glove vertices found in js/heist3d.js buildArms()) and the four chips float in front of the hand.
  - Grandma's Turbo: the nitro flames burn out to solid white and cover much of the lower view for 2-3 s (js/heist3d.js stepTurbo()).

## [lookfix-1] round 5: accept
- Why: Both returned points are done: swarm/next is merged in (I checked: it still merges cleanly), and frozen frames while standing still are fewer than on swarm/next (0, 1, 0 against 0, 3, 2 over 90 ms). The one failure is a freeze at blackjack when Crypto Kevin joins while you walk there with an empty shader cache. It is a close call, because two of the three seen (268 and 289 ms) are above the 250 ms line. Let through because it is a one-time first use, came in 3 of 39 first walks, is no regression (swarm/next 210-249 ms in 2 of 13 walks), and the original froze for 520, 220 and 193 ms on that first walk every time. This was round 5 of 4 and the merge makes the game better now. The shades should be a small task of their own. I read the code and QA's data; I ran nothing in a browser.
- Let through (known issues):
  - Blackjack, cold: 233, 268 and 289 ms when Crypto Kevin joins on your way there, 3 of 39 first walks. With a forced join 246 and 441 ms in 2 of 5 runs (swarm/next 277 and 256 in 2 of 3). Partly above the 250 ms line. Follow-up task: the see-through frame of the 'shutters' glasses (js/avatar.js) gets its shader on the frame it is first drawn. halfMade() in js/compile.js lets through a material nobody has asked a shader for, and wardrobe() in js/blackjack3d.js evidently does not cover it. Keep a newcomer (addBot, addPerson) hidden until notYet() is false for everything on them. The pit boss wears the same glasses: test him too. QA's tools: qa/tools/lk5-seat2.py and lk5-bjjoin.mjs.
  - First walk into blackjack, cold: 100-124 ms from one big picture, up to 151 on a busy machine (original 520). First hand and cards 101, 105 and 149 ms, 1 run. Rodeo 60 ms.
  - Phone opened 0.3 s after the curtain, cold: 535+142 ms (swarm/next 562, original first open 827). Above the 250 ms line; no long task at 6 s and 25 s. For the final regression.
  - Phone Map, cold: longest task 50-76 ms (swarm/next up to 331), but frozen frames of 269-289 ms (276-367). Above the 250 ms line, 1 run per case. For the final regression.
  - Phone Style app on the third opening, cold: frozen frames up to 225 ms, slightly worse than swarm/next (174); 174-176 ms at 6 s and 25 s (167-168). 1 run per case. Original 835.
  - Kitchen, cold: 52-53 ms, and one frozen frame of 132-147 ms at the till in each of 3 runs.
  - Heist called at 1 s, cold: 57-65 ms, opens in 14.5-14.9 s. Show 50-64 ms, opens in 16.5-18.0 s.
  - Back into the hall, cold: no long task, frozen frames up to 129 ms. Standing still: one of 119 ms from lookRound in 3 runs.
  - Power-ups, cold: 56-72 ms (swarm/next 70). Asked for 0.3 s after the curtain, the cards come after 3.6 s.
  - Boutique, cold: 53 ms (swarm/next 111 and 224). Its big shelf looks almost empty from where you arrive, the same on swarm/next: not this task, but look at it before the PR.
  - Warm reload: 50-64 ms tasks, 1 run.
  - Load: cold 8.2-9.0 s (original 8.7), warm 8.3 s (original 4.2). The warm load is still about twice the original: for the final regression.
  - 5 canvases, the same as swarm/next (original 2 at rest). No new WebGL contexts.
  - The task's 10 cold runs were not done (kitchen, heist and show 3 each, archways 1-3 each), and its target of no task over 100 ms is not met everywhere.
  - Not tested: the VIP bottle with the crew and their speech after the vip.js merge (QA's click on 'Pop it!' did not register; in the diff against swarm/next the speech code is unchanged). Check by hand in the final regression. Also a friend turning up, standalone mode, sound, touch, a visible browser window.
  - What was let through in rounds 1-4 still stands.
- Sent back to fix: none

## [no-topbar] round 5: fix-some
- Why: The leather spike from round 4 is gone, there is no bar in any state QA checked, the console is clean, and nothing QA compared was worse than swarm/next. Two things go back, both on a portrait phone while you are seated. The raised watch stands on a post, or floats off its strap in the default t-shirt, at every blackjack and Dragon Rush result QA saw. And a news card covers the balance for about 1.9 of 2.3 s. I looked at QA's pictures: it looks broken, on the centrepiece of this task, and an unreadable balance fails the acceptance criterion. Both should be small changes in js/hands3d.js and js/paper3d.js. I read the code and ran nothing in a browser. This was round 5 of 4. If there is no round left, the branch is still clearly better than swarm/next on the same screen (there the dial is half off the view), so it can be merged with these two as the first follow-up.
- Let through (known issues):
  - Cold cache, first second after the curtain: longest task per load 309, 310, 642, 284, 259, 99 and 242 ms (swarm/next 290, 147, 230 and 224). In the alternating runs the two are level, CPU at 26-99%. Five of the seven are above the 250 ms line; the 642 ms came once, cause unknown. For the final regression on a quiet machine.
  - Cold, a browser that had been open a while, 1 run: 253 and 138 ms at 8-12 s in the hall, and 128, 96 and 58 ms in a spin (original spin 61-143). The 253 ms is just above the line. For the final regression.
  - Cold: seven tasks of 51-65 ms on one walk to Dragon Rush, five of 51-54 ms in one spin. First visit to blackjack 53 ms (original 520), Dragon Rush 69 ms (original 2060).
  - Warm, each seen once: 84 ms on sitting down at Dragon Rush (none in two repeats), 171 ms at 3.8 s in the hall (none in the next load).
  - Load to Take my money: warm 8.12-8.25 s, about twice the original's 4.2 s; cold 8.11-8.23 s (original 8.7). For the final regression.
  - Draw calls: hall 437-440 (original 430), spin 461-462 (original 456-539), blackjack 239 (original 742), Dragon Rush 273. 5 canvases (original 2 at rest), no new WebGL contexts.
  - Portrait: the arm crosses the left side of the table for a moment after a result. The room's own sign (BEER PONG, BLACKJACK) can lie over the edge of the raised dial, mostly with a forced pose; the number stays readable.
  - 'Click to play' covers the top of the roulette plate until the mouse is grabbed.
  - 1366x768: the result and news cards run to the window's right edge.
  - 'F - stand up' is shown at blackjack, also to touch players, who have no F key (older than this branch).
  - From the coder: at the case's outermost edge a sliver of leather can show over the gold rim (at most 27 of 3960 sample points, mostly a tracksuit on a big build). At 768x1024, hands lying on something, looking about 50 degrees down with Tab held, the strap can cross the dial. Measured in node, not seen in a browser.
  - FLAT-LIST.md does not cover the power-ups. To be completed before the PR.
  - Not tested: a second player in a room, a full beer pong match, insurance and split, the game show, the heist, standalone mode, sound, a visible browser window, the gun pose over a long sleeve. Only one Dragon Rush result was seen in portrait: in the hoodie run QA's four pulls did not register, and nobody knows why. Check that touch pulls work in the retest.
  - What was let through in rounds 1-4 still stands.
- Sent back to fix:
  - Phone portrait, seated: the watch must sit on its strap in the raised pose. Case to strap at 390x844 in a tux: blackjack 0.195, Dragon Rush 0.199, pong 0.119; roulette 0.078 looks right. js/hands3d.js, P.glance and square().
  - Phone portrait, seated: a news card must not cover the dial while the arm is up (1915 of 2300 ms and 1947 of 2342 ms). js/paper3d.js noteSpot().
  - Merge swarm/next in first: it has 12 newer commits (lookfix-1 and powerups-show). My trial merge had no text conflicts, but nobody has run the two together.

## [powerups-world] round 1: fix-some
- Why: The rules, the money, the daily cap and the collection after a reload all hold in QA's tests, the console is clean, and draw calls (+3 to +4) and frame times are fine. All four of QA's failures go back, though, because each one is plainly visible: faces that tear when the hall dances, a cookie buried in the table, cards cut off at both ends of the collection, and a jackpot card's storm that hangs in mid-air. The user asked for these cards to look great, and each fix is small. I looked at QA's pictures, read the code and worked out the card wall's sizes in node; nothing was run in a browser. The faults are already in swarm/next (fff93e8, the same commit QA tested), so the fix has to be merged there.
- Let through (known issues):
  - Long tasks QA could not trace to this task: 217 ms once in cold run 2, about 0.4 s after clicking play; 71 ms once in cold run 1; 55 ms once warm at 7.7 s; 60 ms once when a party started without the card; 68 and 93 ms once in a long mixed run. For the final regression on a quiet machine.
  - Phone's first open: 89 ms once (original 827 ms).
  - Load: cold 8.9-9.3 s (original 8.7), warm 8.1-8.2 s (original 4.2-4.3). The warm load is still about twice the original, already logged for the whole integration: for the final regression.
  - Draw calls with all cards: table 456, pit 458, wall 223 (original hall 430; 452, 454 and 220 with no cards). 5 canvases, no new WebGL contexts.
  - Life of the Party: with the card a party lasted 95.5 s when QA left the VIP room and 76.4 s when QA stayed. Cause unknown, not compared without the card.
  - The dance sway is subtle and hard to see from a distance.
  - From the coder: with a YouTube song the video is not extended, the house band plays the extra half. Midas pays on roulette and blackjack only. The wild hour can carry over into the next day. The "card money today" bar in Goals may not move live while the page is open.
  - Not tested: Smooth Talker (code read only), Lucid Dreamer without the card (only check-dream), Golden Reload by walking into the secret room, the torn faces during a live party (seen at frozen beats through the same dance() call).
- Sent back to fix:
  - Life of the Party: faces tear at the pit tables, because js/groove.js takes the dance phase per vertex. It must be per person.
  - Grandma's Interest: the cookie lies about 0.4 units under the rail's surface (js/worldcards.js, home).
  - Card wall: the end cards are cut off by 0.3-0.36 units (js/cardwall3d.js). The cards are wider than the velvet, so a smaller gap alone would make them overlap.
  - Wild Night: the storm stops 39 units short of the atrium's ceiling, and neither cloud nor lightning can be made out (js/storm3d.js).

## [powerups-games] round 2: fix-some
- Why: All four points from round 1 are fixed, the console is clean, frame times are fine and there are no new WebGL contexts. Three things go back, all small. Steady Hand takes card money and says it helped while you are sober, when there is no sway to take away. The other two QA put under notes as not caused by this branch, but I looked at the pictures and both block the player's view, which is never waived: the left hand hides the heist code completely at 1366x768, and in a room you stand inside your friend's head at the roulette table. No other open branch touches js/heist3d.js or js/others3d.js, and the code for a side step is already in others3d.js, so it is cheapest to do them here. I read the code and pictures and ran beer pong in node; nothing was run in a browser.
- Let through (known issues):
  - Heist arms 55-78 ms once per heist, with and without cards.
  - Cold cache: 55 and 67 ms on the walk to the first show. First nitro banner 59 and 68 ms, none in the two heists in between.
  - First win in the show: 223 and 128 ms, seen once, not repeated. Just under the 250 ms line. For the final regression.
  - Scattered long tasks up to 559 ms, with and without cards, at 73-100% CPU with other testers running. Above the 250 ms line. QA's profiles point to a busy machine, not proven for each one. For the final regression on a quiet machine.
  - First seconds after the curtain, cold: up to 332 ms (warm: none in one reload, 52-54 ms in others). Above the 250 ms line, for the final regression.
  - Load: cold 8.2-8.7 s (original 8.7), warm 8.1-8.8 s (original 4.2). The warm load is still about twice the original: for the final regression.
  - Draw calls: hall 434-437 (original 430), roulette spins 455-529 (456-539), blackjack 270-293 (742). Rodeo 501-584, against 355 steady and 867 on the first visit in QA's original figures: above steady, so compare the same view in the final regression.
  - One blackjack hand at p95 16.2 ms, the others 6-10 ms.
  - 5 canvases (original 2 at rest), no new WebGL contexts.
  - What was let through in round 1 still stands (sleeve() only from the console; Loose Sleeve, Blind Eye, Golden Hay and Stampede do nothing at a shared table or derby).
  - Not tested: Steady Hand rank 3 drunk, Second Chance, Dragon's Mercy and Dragon's Egg solo this round, Tie Breaker on a push in a room, the lasers, dial and getaway played by hand (QA skipped through them from the console), standalone mode, sound, touch, a visible browser window.
- Sent back to fix:
  - Steady Hand (js/pong.js steadyUp()): quiet and free until your aim really sways, and 'drunk or not' out of the text. NOT by scaling the release shake with the same factor: in my node run (5000 games each) a decent arm then wins 51, 68 and 86% at ranks 1-3 instead of 35% without the card (40, 45 and 49% with the card as it is now), far more than the 0.10/0.18/0.26 of the stake it is booked at.
  - Heist dial (js/heist3d.js moveArms()): the left hand covers the napkin with the code at 1366x768, with and without cards. At 500x860 the napkin's first number is off the screen and the hand covers part of the dial.
  - Friends in a room (js/others3d.js): a friend at the same spot by the roulette table is drawn round your camera, two big pink eyeballs over the felt and the buttons. The side step that exists only works when a game has you (how && myGame). Let through as pre-existing in two earlier entries; with the new people it looks far worse, so it is taken now.

## [no-topbar] round 6: fix-some
- Why: Both points from round 5 are fixed and measured in real rounds (the watch sits on its strap, no news card over the balance), the console is clean and nothing QA measured points to a new slowdown. One thing goes back: on a portrait phone the room's flat BLACKJACK sign is drawn on top of the raised watch, right through the LEVEL line. In round 5 I let it through because I took it for mostly a forced pose and an edge. QA now saw it in 4 of 4 real hands on the stool that 5 of 6 sit-downs gave, for the whole 2.3 s, and the pictures look broken: a flat label over the one object this task is about, when the user asked for nothing flat. The fix is a few lines in js/watch3d.js and style.css. This is round 6 of 4: if there is no round left, merge the branch as it is, with this as the first follow-up. The dollar amount can be read in every picture. I looked at the pictures and read the code; nothing was run in a browser.
- Let through (known issues):
  - After the curtain: 71 ms once in 3 runs (swarm/next none). Walk to Dragon Rush: 114 ms once in 3 (swarm/next 93 ms once, original 2060).
  - One burst of 52-193 ms tasks in a spin and on Tab, CPU at 85-100% as another tester's browser started. Not repeated in 9 later spins; put down to load by timing, not by a profile. For the final regression on a quiet machine.
  - Side by side with swarm/next: 3 spins p95 8.2-10.0 against 7.4-8.2 ms, Tab 6.8-9.8 against 6.5-8.1 ms. Slightly higher, not something you can feel. Phone warm p95 15.0-20.1 ms in the loaded run, 8-10.1 cold.
  - Load: warm 8.14-8.24 s, level with swarm/next (8.15-8.23) but about twice the original's 4.2 s; cold 8.17 s (original 8.7). For the final regression.
  - Draw calls: hall 433-436 (original 430), spin 457-463 (456-539), blackjack 236-263 (742), Dragon Rush 273-300. 5 canvases (original 2 at rest), not growing, no new WebGL contexts.
  - While the arm is still rising, an unfolding news card overlaps the dial's lower part for 119-190 ms, a 'lose' card for 218-286 ms (forced cards only; settled it is clear).
  - A level-up show dims the dial while the arm is up; the number is still legible.
  - From the coder: the gaps round the news card are 3-8 px, and on a phone shorter than about 700 px it can touch the dial's edge or WIN. Roulette in portrait, big build in a tracksuit, looking steeply up: about 0.09 off the strap. Not seen by QA.
  - Portrait: the arm crosses the left side of the table for a moment after a result. 1366x768: the result card runs to the window's right edge. At blackjack the controls card and the room's HTML consoles stay.
  - Touch pulls at Dragon Rush work: 12 of 14 taps in the hoodie. The other 2 went to level-up cards waiting for a choice.
  - FLAT-LIST.md does not cover the power-ups. To be completed before the PR.
  - Not tested: heist start (I asked for a re-measure, still owed: final regression), a full beer pong match, the bull, a derby race, the game show, insurance and split, a second player in a room, clicking the ticker, standalone mode, sound, a visible browser window, real Dragon Rush pulls outside portrait, leather over the glass during the whole arm movement (0 of 48 settled samples).
  - What was let through in rounds 1-5 still stands, except the room's sign over the raised dial.
- Sent back to fix:
  - Phone portrait, blackjack: the room's flat sign (.bj-title) must not be drawn over the raised watch. Overlap 102x26 px at 390x844 in 4 of 4 real hands on the side stool. body.watch-up is only set for the 'watch' pose, and its rule leaves .bj-title out. Same for .pg-title at beer pong (forced pose only).

## [powerups-world] round 2: accept
- Why: All four points from round 1 are fixed and checked by QA in the browser (faces, cookie, card wall, storm), the console is clean and no new functional bug was found. I looked at the pictures and they hold up. The only thing that stopped the merge is scripts/check-ball.mjs:92, which fails now and then on swarm/next too (1 of 12 for QA, 0 of 15 for me); this branch touches neither that script nor any js/ball*.js. Reading the code: planner() returns at once when one of its first tries happens to land in the right pocket, which is correct, and the test's shared random stream depends on how fast the machine ran the time-limited steps before it. So the test is flaky, not the ball. Nothing for this coder to do: run the merge step again, and rerun check-ball if that one assertion fails.
- Let through (known issues):
  - check-ball.mjs:92 ('a 1 ms slice hands back before the job is done') fails at random: on this branch in the first full run, then 1 of 3, then 0 of 12; on swarm/next 1 of 12. It can block any task's merge. Follow-up on swarm/next, test only: give that block its own seed and a pocket the first tries miss, or try several asks and require that at least one hands back.
  - Cold cache, all 46 cards given at once by cheat plus a jump to the wall: over 150 ms in 4 of the first 7 runs (worst 403, 260, 240, 163 ms), swarm/next 0 of 6 (worst 106). Not repeated in a balanced 5+5 (worst 92 against 123 ms), and no changed code in the profiles. Never measured on a quiet machine: final regression, cold start, all cards, first visit to the wall.
  - Load to Take my money: 8.0-8.9 s on the less busy runs (original cold 8.7, warm 4.2), 9.7-13.0 s at 91-100% CPU (swarm/next 10.2-13.0). Already on the final regression's list.
  - Small one-offs: 54 ms when the drinks menu opens (same on swarm/next), one 59 ms at a Wild Night pick, 53-79 ms in one early warm run with all cards, one 179 ms frozen frame without a long task.
  - Draw calls: hall 437-442 (original 430), up to 527 in one frame while things load (swarm/next 522-524), pit in a party 461-481, blackjack 237 (742), rodeo 262 (355). 5 canvases, 0 new WebGL contexts.
  - Straight up from under the storm, the lightning shows square ends and open joints for a fraction of a second.
  - While the card wall is rebuilt the frames show empty windows for a moment; on a cold start with all 46 at once it still showed question marks after 9 s.
  - The cookie slides partly behind your hand while you eat it.
  - The storm swallows the chandeliers at (0, -92) and (0, 76) as it passes (from the coder).
  - casino.wild.at() right after casino.wild(300) answers 'no storm yet' (test handle only).
  - Life of the Party: 76.5 s with the card, 52.5 without (x1.46, the card says 50% longer); 95.5 s in the run where level-up cards came up during the party, cause not confirmed.
  - Reported heap grows to about 1.9 GB over repeated reloads in one tab, on swarm/next too. Cause unknown: worth a look in the final regression.
  - Not tested: Smooth Talker, Lucid Dreamer without the card, Golden Reload by walking into the secret room, sound, touch, standalone mode, a second player. The other cards' effects at every rank were tested in round 1 and not again.
  - What was let through in round 1 still stands, except the torn faces in a live party, which are now seen whole.
- Sent back to fix: none

## [last-small] round 1: fix-some
- Why: The gun tag and the kitchen tablet are done, and the trophy is right in every seated case. But on foot at Dragon Rush it still stands over BONUS COMPLETE and its payout for its full 3 s (4 of 4 bonuses), which is exactly what this task was to stop. The fix is small, and a one-word fix for trophies over the level-up cards goes with it.
- Let through (known issues):
  - 390x844: every win lifts the watch into the trophy's roof spot (3 of 3 wins). For up to 3 s the trophy's base covers the top right corner of the dial and touches the LEVEL line. Balance and win amount stay readable.
  - 390x844: the raised arm covers part of the MEGA WIN amount on the glass. Not part of this change.
  - 390x844: with your head turned well to the right no spot fits, so the trophy waits until you look back or get up (from the coder).
  - 390x844: at the roulette rail the gun tag lies over the rail and your body, not over a chip, number or button.
  - 390x844: the small clock during the dish shift runs past the right edge, and at 1366x768 its top is close to the edge (from the coder's numbers, already so before, not checked by QA).
  - Long tasks in the bonus flow: 54-133 and 56-258 ms, swarm/next 60-99 and 51-162 ms; up to 319 ms while profiling. No code from this task in the profile, shared CPU at 66-82%. Not measured on a quiet machine.
  - One 5 s blackjack sample had p95 20.7 ms under load (original 21.8); otherwise 7.2-13.9 ms.
  - Load to Take my money: cold 8.2-9.0 s (original 8.7), warm 8.2-8.5 s (original 4.2, swarm/next 8.3). The slower warm load is already on swarm/next, not from this task: final regression.
  - Hall 378-455 draw calls (original 430); Dragon Rush 276-298, blackjack 285-314 (742). 0 new WebGL contexts, 5 canvases.
  - A trophy still waiting when the page is closed is not shown later; the achievement is saved and on the shelf (from the coder).
  - At other games the trophy still appears in the middle, or in the corner under a WIN banner, as before. The level-up medal still appears in the middle at Dragon Rush once you own every card. A trophy earned with the phone out can be partly hidden behind it (all from the coder).
  - Not tested: winning the dish shift by scrubbing, blackjack and Dragon Rush with the gun at 1920x1080, touch, standalone mode, sound, a second player.
- Sent back to fix:
  - The trophy over BONUS COMPLETE, its payout or a win banner at Dragon Rush when you have got up, including one that was already up beside the machine as you got up (the last case and the plain BIG/MEGA WIN banner are from reading the code, not seen by QA).
  - The trophy over the level-up cards when the achievement's own +150 XP levels you up (about 1 s over the middle card).

## [last-style-app] round 1: fix-some
- Why: The one thing the task was for has not changed: the first cold opening of Style still freezes for 265-315 ms in most runs (up to 370), the same as swarm/next and above the 250 ms line. It is in normal play, QA has now found the real cause (the browser's own 2D paint shaders for the page's gradients, not three.js), and the fix is small. The branch also makes the figure come about 0.4 s later when everything is ready, with nothing gained, so that goes back too. Next round I will let a remaining one-off through if it is clearly down, roughly under 200 ms.
- Let through (known issues):
  - T pressed 3 s after a cold curtain: one frame of about 570-700 ms while the phone comes up (4 of 5 runs here, 5 of 5 on swarm/next); 122-145 ms at 40 s. Style called about 1 s after the curtain: 650-790 ms on both. Original first open 827 ms (warm or cold not stated). Already on swarm/next and not this task, but far above the 250 ms line: it should get its own task or a place on the final regression.
  - Style called about 1 s after the curtain: the figure comes after 1773-2424 ms (swarm/next 1396-1940). Rare, and no black box that stays. Its 269-347 ms frames (swarm/next 314-432) are not let through as such: measure again after the fix.
  - At 3 s the figure comes after 834-1106 ms (swarm/next 654-856), inside the 1.5 s limit, and 8-16 new shader programs are still made after the tap (swarm/next 9-15).
  - Load to Take my money: cold 8.6-10.5 s, median about 9.2 on both builds (original 8.7); one run of 10460 ms was over the 10 s bar. Warm 8.2-8.3 s (swarm/next 8.0-8.2, original 4.2). Already on the final regression's list.
  - Hall, cold: one frame of 242 ms 15.2 s after the curtain, 1 of 5 runs, cause not found. Otherwise up to 110 ms after the first second (swarm/next up to 79). Frames over 45 ms: 107 against 103 in 5 runs.
  - Map: one frame of 125 ms, p95 20.8 ms. One 50 ms long task in the roulette spin, 52-59 ms in Style when warm, 58-86 ms in the first 2 s in the hall.
  - Not tested: hats and glasses in the Store, Quick change with a saved look, a trophy earned with the app open, the Rot app, the balance after the spin. The first three go through code this branch changed, so they belong in the retest.
  - The 835 ms for the original's Style app comes from the task text; baseline.json lists that app as not measured.
- Sent back to fix:
  - The freeze on the first cold opening of Style: 267/309/315/370/151 ms at 3 s and 265/150/290/284/284 ms at 40 s, and 297 ms on a warm reload if Style has never been opened. Two paint shaders of about 130-160 ms each: the page's radial gradient (style.css line 2119) and the gold button's rounded linear gradient (line 56).
  - The figure's new wait for the page paint: first picture 463-518 ms after the tap at 40 s, swarm/next 108-122 ms (settled() in js/screen3d.js).

## [last-small] round 2: fix-some
- Why: Both points from round 1 are fixed, and the gun tag and the kitchen tablet are done. But showing the trophies one after the other has made a new clash in ordinary play: at blackjack a natural puts the second trophy over the level medal and the middle card (2200 ms, 3 of 3; swarm/next 0 ms). And the trophy that waited for the cards comes up over the card you have just picked, 4 of 4. Both look broken, and one small rule fixes them: a trophy and the cards are never up at the same time, whichever came first.
- Let through (known issues):
  - If you get up while a trophy stands beside the machine at Dragon Rush, it is only about 35 px wide from where you end up, so most of its 3 s is hard to see. That comes from keeping it off the glass.
  - A trophy already up in the middle when you walk into the slot room during your own free spins stays in the middle for the rest of its 3 s (from the coder, not seen by QA).
  - The one-time x1024 joke has a gap of about 0.1 s between its two banners, where a waiting trophy could in theory come up on foot (from the coder, not seen by QA).
  - Single long tasks under load: free spins up to 221 ms, one of 548 ms in the cold session, kitchen verdict up to 231 ms, blackjack flow up to 563 ms (swarm/next up to 227 ms in the same flow). Two attributed bonus runs gave none and 53/50 ms. No repeated pattern, shared CPU (93% in one reading), but the big ones were not traced: the blackjack flow should be measured again next round.
  - Load to Take my money: cold 8.2 and 9.7 s (original 8.7), warm 8.2-8.3 s (original 4.2). The slower warm load is already on swarm/next: final regression.
  - Hall p95 15.4 ms and 437 draw calls (original 13.9 ms, 430). Dragon Rush 277-308, blackjack 437-466 (742), rodeo 284 (355). 0 new WebGL contexts, 5 canvases.
  - Not tested: the gun tag at the roulette rail this round (code unchanged since it was approved), a real BIG/MEGA WIN landing while on foot (the banner was forced), the trophy at 390x844 this round, touch, standalone mode, sound, a second player, the balance after the smoke spin.
  - What was let through in round 1 still stands.
- Sent back to fix:
  - A trophy and the level-up cards (medal included) up at the same time: blackjack natural 2200 ms (3 of 3, new on this branch), and two achievements in one event at the roulette rail 2680 ms (2 of 2 with a made-up event, swarm/next 2480 ms; rare and not new, but the same fix covers it).
  - The waiting trophy over the card you have just picked, 1.2 s after the pick, while your hand still holds it up to be read (4 of 4).

## [last-style-app] round 2: fix-some
- Why: Style itself is done: 58-105 ms in 10 of 10 cold runs (swarm/next 272-301), and the figure is there after about 0.1 s at 40 s. But the browser's paint cost has moved to Goat: opened after Style it freezes for 230-328 ms in 4 of 6 runs, where swarm/next has 0-122 ms. That is over the 250 ms line in 3 of 6 runs, in normal play, and new compared with swarm/next. The cause is isolated and the tool for the fix is already in the branch, so one small round is worth it. No hunt through the other apps after this: Goat under about 200 ms is enough, and a single first-use frame under about 200 ms in any other app is let through.
- Let through (known issues):
  - T pressed 3 s after a cold curtain: one frame of 545-604 ms (swarm/next 552, 622); 125-137 ms at 40 s. Already on swarm/next, still wants its own task or a place on the final regression.
  - Style called 1 s after a cold curtain: 215, 130, 340 ms (swarm/next 243, 293, 302), the phone itself 600-773 ms (swarm/next 584-670), the figure after 1076-1838 ms (swarm/next 1739-2485). Rare, and level or better.
  - 3 s after the curtain: 8-13 new shader programs after the tap (swarm/next 11-18), the figure after 453-621 ms (swarm/next 720-744).
  - First cold opening of other apps after Style: Bank 125-160 ms (swarm/next 124-139), Store 112-162 (110-133), Goals 90-115 (91-99), Map 52-64 (53-75). One-time, about the same on both builds.
  - Hall, cold: one frame of 351 ms 21.5 s after the curtain, 1 of 9 long task runs (round 1 had one of 242 ms), 0 of 6 on swarm/next. Cause not captured, machine at 79-90% CPU. Watch it in the retest and the final regression.
  - Load to Take my money: cold 8.7-9.7 s (swarm/next 8.3-9.3, original 8.7), warm 8.1-8.2 s (swarm/next 7.8-8.5, original 4.2). Already on the final regression's list.
  - Warm: scattered frames of up to 116 ms on both builds, one 61 ms long task on Style's first tap, one 123 ms frame in Map with an 80 ms long task. Three frames of 56-87 ms after a trophy with Goals open, seen once.
  - Hall p95 15.0 ms and 454 draw calls (original 13.9 ms, 430).
  - Not tested: the first opening of CabCab, GrubGrab, Stonks and Arcade, the Soon page, the gold button's keyboard focus ring (now square, from the coder), the standalone path in a browser.
- Sent back to fix:
  - Goat's first opening after Style: 129, 137, 328 ms cold (swarm/next 58, 0, 0) and 307, 230, 262 ms after a warm reload (swarm/next 122, 0). Caused by the radial glow of .v-goat (style.css line 2924) and a linear gradient on the page, most likely the gold Adopt button.

## [last-style-app] round 3: accept
- Why: What the task was for is met: Style opens in 62-115 ms in 10 of 10 cold runs (limit 150, swarm/next 151 and 269, original 835), with the figure there after 98-535 ms. Goat after Style, sent back last round, is fixed (46-108 ms, was 129-328). What's left is one frame on the first Adopt click: median 183 ms over 9 runs, 8 of 9 at 206 ms or less, one at 278 ms. It is really worse than swarm/next (51-135 ms) and the 278 is over the 250 ms line, but it was 1 of 9, on an empty shader cache, on a click you make once. The goat pen's shadow shader is made in the same moment on both builds. Two rounds running, moving one paint cost has made it turn up at the next place, so another round for this is the hitch-chasing the user doesn't want.
- Let through (known issues):
  - First click on Adopt a goat, no shader cache: longest frame 187, 206, 278, 177, 183, 182, 187, 183, 136 ms, with long tasks of up to 211 ms (swarm/next 68, 84, 112, 82, 135, 51). Not measured on the original. If somebody is in this CSS anyway: the linear gradients on .gt-stat bars and the gold derby button are the likely trigger (without them 66, 64, 190 ms).
  - First cold opening after Style: Arcade 136, 148 ms (swarm/next 0, 95), Stonks 99, 101 (0, 105). One-time.
  - T pressed 3 s after a cold curtain: one frame of 548-620 ms (swarm/next 550); 120-148 ms at 40 s (133). Already on swarm/next and not this task, but well over the 250 ms line: still wants its own task or a place on the final regression.
  - Load to Take my money: cold 8.6-9.1 s (swarm/next 8.6-8.8, original 8.7), warm 8.3-8.7 s (swarm/next 8.3, original 4.2). The warm load is about twice the original's: final regression.
  - Warm: scattered frames up to 125 ms in the Store and 114 ms in Rot (swarm/next 137 and 131), the phone's opening 145 ms (original's first open 827).
  - Blackjack: one 262 ms frame while standing still, in 1 of 7 runs, cause not found. Look for it in the final regression.
  - Hall: p95 15.5 ms and 447 draw calls (original 13.9, 430), one 52 ms long task; cold, up to 88 ms while Style is prepared (swarm/next 60, 1 run). The 351 and 242 ms frames from rounds 1 and 2 did not come back in 5 runs. Roulette 471 draw calls (original 456).
  - Not tested: Style called 1 s after a cold curtain (this round), first opening of CabCab and GrubGrab, the Soon page, the gold button's keyboard focus ring (square), the TAP! training page, the standalone path in a browser.
  - QA tested before the three [last-small] commits reached swarm/next. They merge without conflicts (git merge-tree), but the two have not been run together: a trophy with the phone open belongs in the final regression.
  - What was let through in rounds 1 and 2 still stands.
- Sent back to fix: none

## [fx-picture] round 1: fix-some
- Why: The engineering is right: exact at zero strength, 0.40-0.59 ms of a 1.8 ms budget, nothing leaked, no console errors, the dial settles. But the user asked for these effects by name and they have to be seen, and two of the three can't be where they matter. At QA's bar stools I can't tell before from after, the Dragon Rush lanterns and roof sign don't glow, and the JACKPOT! lettering named in the task has no glow. The Graphics row on the phone is a new row that looks broken. All four are small, contained fixes, and two thirds of the GPU share is still free.
- Let through (known issues):
  - The chain adds about 20 full-screen draws: roulette 453 draw calls (swarm/fx 433, original 430). They are the effect the user asked for, they cost 0.4-0.6 ms, and p95 is 8.7 ms (original 13.9).
  - Roulette: one later segment with p95 12.8 ms and one 53 ms task. One 52 ms task in 8 level changes. CPU shared with another tester.
  - Stray freezes on Low, cause not caught: 971/369/258 ms once, 732/251 once, 241/164/292/217 once (swarm/fx 242 once). Not repeated in a profiled run of 8 level changes (52 ms at most). Over the 250 ms line if real, so the retest and the final regression should look for them.
  - Cold, first 15 s: 239 and 792 ms (swarm/fx 668 and 578). First blackjack 358 and 90 ms (488 and 681), first slots 227 and 317 (143 and 565). Level with or better than swarm/fx on the whole.
  - Load to Take my money: warm 8.1-8.2 s (swarm/fx 8.2-8.6, original 4.2), cold 8.5 and 9.5 s (swarm/fx 8.5 and 9.0, original 8.7), 10.3 s on the very first. Not from this task: final regression.
  - Halo sprites, beams, sparks, coins and the win amount don't feed the bloom. The dream has no bloom or shade. Shade also shows through glass and smoke.
  - The film curve stays on each material instead of once at the end. The brief allowed it, the reason holds, and no place was found that differs. .aces(false) was not pressed.
  - The phone's Settings page has a 2 px sideways overflow (already on swarm/fx). check-rooms failed one assertion on a first run and passed the next two.
  - Not tested: the VIP lounge's YouTube screen with a video, the heist, the goat race itself, a real slot win, standalone, real integrated graphics or a real phone, and level 0 against swarm/fx pixel by pixel. The branch was tested without swarm/fx's newer commits (04954a5).
- Sent back to fix:
  - Shade under thin things on the floor (stool bases, table feet, chair feet, shoes) can't be seen: 83->75 at the rim, 112->108 at 8 px, 128->125 at 11 px; none under shoes on pale marble.
  - Dragon Rush's two hanging lanterns aren't in the glow at all, its roof sign and WIN BIG hardly are, its wall lanterns and the derby's string bulbs and floodlights have no halo you can see.
  - The JACKPOT! lettering has no glow.
  - The Graphics row in the phone's Settings is squeezed into a 90 px column, 241 px tall (portrait 68 px, 138 px).

## [fx-light] round 1: fix-all
- Why: The shadows are good and close to done, and the running cost is well inside the share. But half of this task is light you can see in the air, and at normal strength it can't be seen from under the dome, by the bar or in the rooms: I looked at QA's pictures and can't tell before from after either. The game show lost beams it already had, and the cold load is slower than both swarm/fx and the original. Those five are all that goes back. Four are strength and shape of beams that already exist; only the load needs real work.
- Let through (known issues):
  - Shadows are discreet on the dark carpet and hard to see on the pale marble round the pit. In blackjack, pong and the rodeo they hardly change (mean 0.2-0.9 of 255).
  - Bar: the dearest spot, +0.49 ms (lowest sample) and +0.95 ms (lower quartile) against a 0.7 ms share, on a shared GPU. Everywhere else +0.03 to +0.34 ms (lowest samples). Measure it again once the smoke is stronger.
  - Hall draw calls by the roulette table 441 (swarm/fx 437, original 430). Elsewhere about 150 fewer than swarm/fx, and p95 4.3-8.1 ms (original 13.9).
  - Spin: one long task of 125 ms and one of 59 ms in 10 spins, not repeated (original 61-143).
  - Cold first use: slots 57 and 54 ms, phone 72 ms (swarm/fx 67, original 827).
  - Shader programs went from 185 to 192 during the quality changes, not separated from background preparation. Longest frame 17 ms.
  - Canvases 5 (same on swarm/fx, original 2). No new WebGL contexts.
  - People and slot machines don't catch the hall's shadows. Walkers over about 50 units away and the bottle girls cast none. Nothing over 42 units above the floor casts. The game show, Dragon Rush, STYLE and the arcade have no soft shadows. The still picture takes about 75 MB of graphics memory (coder's figure).
  - Not tested: blackjack with cards out, a live game show, the derby, standalone, walkers' shadows at 50 units, fr.shaderlog, a second player, the shadow's head and arms in third person. The first two belong in the next round, since the beams there change.
- Sent back to fix:
  - Dome shafts, the beam through the eye and the chandelier cones can't be seen: brightest 1% only 20-30 (stage and VIP 41-42).
  - Smoke by the bar can't be seen.
  - Lamp cones in blackjack (+6), pong (+3) and the rodeo (+15) can't be seen.
  - Game show: the new beams are weaker than the old ones (mean -2.9, strongest 1% -55).
  - Cold load: median 10.7 s against 9.3 s on swarm/fx (original 8.7), slower in 11 of 11 pairs.

## [fx-water] round 1: fix-some
- Why: The fountain is lovely and nearly everything round it works: tossing, collisions, sound, quality levels, draw calls, no console errors. But Planar Reflection is one of the twelve effects the user asked for by name, and in QA's pictures the black stone only gets a brown haze, although the mirror's own picture is sharp and right. The square blocks in the stone and the puzzle-piece foam look broken up close. The mirror also costs more than its share, and the coder has that code open anyway. Four contained fixes, nothing to rebuild. I moved the foam up from QA's "smaller things", because close to the water is one of the pictures the task asks for.
- Let through (known issues):
  - The light on the columns is separate leaf-shaped spots, not a net. It's plain to see and looks good.
  - The avenue's pale marble may stay a faint reflection (now 223 -> 215 in luminance), as long as it isn't a grey veil.
  - Cold load to Take my money: median about 9.6 s against 9.2 on swarm/fx (original 8.7), one run at 12.05 s that didn't repeat (swarm/fx 10.39 once). Warm 8.2-8.3 s, same as swarm/fx (original 4.2). Final regression.
  - Cold, first seconds after the curtain: largest task 225-319 ms and one of 1049 ms (swarm/fx 212-541 and one of 1216). Same class as swarm/fx, but over 250 ms: final regression.
  - One 254 ms task at stand('s',24) in the first run, cause not caught, not seen again. The retest should look for it.
  - One 61 ms idle task walking up to the fountain. Rodeo 66 ms on the first visit (original 1242). Roulette 106 and 105 ms about 5 s after the ball landed (original up to 542).
  - p95 10.4 ms at stand('n',60) (swarm/fx 7.5) and 11 ms in the run with the 254 ms task (6.5 on the repeat). Elsewhere 6.6-8.3. GPU shared with another tester (original 13.9 by the roulette table).
  - Up to 41 more draw calls in the measured views (277 against 240 with it off, n60 526 against 491), most seen 546. Inside the 60 and 650 allowed. Blackjack 366 (original 742).
  - While you strafe the reflection drifts at most 4.4 px (median 0.2), one frame behind.
  - Reflected guests don't sway. Slot machines, carpet and small things aren't in the reflection. The show's stage, the dance floor and the rotunda ring don't reflect. People don't block the light on the columns.
  - Not tested: standalone, a real phone or integrated graphics, friends in the reflection, walking from the phone map to every room (check-floor and check-walks pass), and this branch together with the other three effects branches.
- Sent back to fix:
  - The reflection can't be read as one: legs on the black stone 75,63,50 against 85,68,50 with the mirror off, basin and goat not recognisable, nothing recognisable in the water.
  - Hard square blocks 10-15 px wide and a dashed black joint in the polished stone, from the limestone's normal map on 'nero'.
  - GPU share: 1.4-2.1 ms at the three nearest spots against 1.2 allowed, 1.1-1.9 of it the mirror's picture.
  - The foam where the jets land looks like jagged grey-white puzzle pieces close up.

## [fx-skin] round 1: fix-all
- Why: The foundation is good: faces and ears look alive on every skin tone, marble and the leather rail look right, no extra draw calls, about 0.13-0.24 ms GPU at the quietest spots, and the switch and quality levels work live. But a new player's first bet now freezes for 0.7-0.8 s, the gold looks rusty (I looked at the pictures: the statue and the pillar caps are worse than before the task), and the cold load is clearly slower. Your own hands and the rim on chips and bottles can't be seen in before/after, and the user asked for those effects by name. All six of QA's failures go back. Most are a few numbers or one missing finish; only the load needs real work.
- Correction to QA's report: from its own seven pairs, the median cold load on swarm/fx is 8.4 s, not 9.2. fx-skin's 10.2 is right. So the gap is 1.8 s, not 1.0 (0.8-4.1 s in the single pairs).
- Let through (known issues):
  - Carpet and velvet wear is close to invisible (carpet 0.8% of pixels change by 10 or more). The brief says feel it more than see it.
  - A chip seen from straight above won't show a rim: its edge is only a few pixels. Chip stacks and the rack must.
  - A hand by a lit sign gets the room's blurred reflection, not that sign's own colour. No soft warm light inside a cast shadow.
  - Candle wax and drinks have no light-through; jade and the slot grapes keep the shader they had (the brief said if easy).
  - Level 0 differs from before in four small places (weave on craps and side tables, walnut chip tray, shine of tattoo ink, sleeve depth), by the coder's account. Not compared pixel by pixel.
  - "The person you can talk to" is judged by distance and the middle of the view, not by the game's real target.
  - The surfaces the coder listed as left without maps stay that way (wheel number disc, slot belly and deck, cards, neon frames, podium, heist dial and so on).
  - p95 9.5 ms in the hall from the east and 9.1 at the bar (swarm/fx 6.9 and 6.1), measured once on a shared machine (original 13.9 by the roulette table). Bar close up +0.76 ms GPU in the lower quartile, +0.24 at the quietest. Final regression.
  - One warm run had tasks of 223, 410 and 249 ms 5-8 s after the second spin landed, cause not traced, seen once (original up to 542 after a spin). Over 250 ms: the retest should look for it.
  - Warm rooms: 58 ms slots, 88 derby, 190 walking back to roulette, 105 second rodeo (swarm/fx up to 454 and 636).
  - Cold, first second after the curtain: one frame of 231-375 ms (swarm/fx 172-289). Expected to shrink with the load fix. Final regression.
  - First phone opening: one 171 ms frame (original 827). Warm load 8.1-8.2 s, same as swarm/fx (original 4.2).
  - Not tested: gloves, long sleeves and tattoos on your own hands, friends joining, standalone, craps, side-table and chip-tray maps close up. The hands and the first and last of these belong in the next round, since that code changes or is new.
- Sent back to fix:
  - First chip on the roulette table freezes 718-818 ms with an empty shader cache, 3 of 3 (swarm/fx none in 3).
  - Polished gold and brass get hard-edged blotches and a crumpled surface at level 2.
  - The dark glass behind the bar bottles gets the same hard-edged spots.
  - Your own hands look the same before and after: red +2.2 of 255, 8% of the skin changes by 10 or more.
  - Rim light can't be seen on chips and bottles (bottles at most 4 of 255, the table's own stacks 0), and is weak on goats (2.3%).
  - Cold load: median 10.2 s against 8.4 on swarm/fx (original 8.7), slower in 7 of 7 pairs.

## [fx-light] round 2: fix-some
- Why: Four of last round's five points did what they should or came most of the way: the dome shafts, the chandelier cones, the room lamps and the game show can be seen now, and text stays readable. The shadows have one direction and soft edges. The smoke by the bar is the one thing that looks broken. I looked at the pictures: there is a plain mesh of dots on the plinth, foot rail and stool feet, and the carpet by the bar goes salmon and the blue medallions grey-brown. Both sit in one function and one colour/strength line. The cold load is much better (the gap to swarm/fx went from 1.4 s to 0.34 s) but still slower in 7 of 7 pairs, and slower load is on the list I may not waive. So this task's own 0.34 s goes back, as a limited job; the rest of the way to the original was there before this task.
- Let through (known issues):
  - Shadows are discreet on dark carpet and pale marble, and hardly change blackjack, pong and the rodeo (mean 0.2-0.9 of 255).
  - Bar GPU: +0.39 ms at the lowest sample, +1.02 in the lower quartile; bar floor +0.32 and +0.74 (share 0.7), on a shared GPU. Everywhere else +0.34 or less at the lowest sample. The smoke changes may not make it dearer: measure again.
  - Not from this task: cold load on swarm/fx itself, median 9.68 s (original 8.74), and warm 8.15-8.25 s here against 8.19 on swarm/fx (original 4.2). Slower than the original, so not accepted as finished: final regression.
  - Cold, first 2 s after the curtain: largest task 162-308 ms (swarm/fx 134-349). Same class as swarm/fx, but over 250 ms: final regression.
  - Cold first use: blackjack 51 ms (original 520), rodeo 97 and 102 (original 1242), slots 57 (no baseline). None in the warm run.
  - One 81 ms task on one of three warm phone closings, not traced (swarm/fx had one of 75 ms).
  - 438 draw calls at the roulette seat (swarm/fx 436, original 430), at most 6 added by the effects in any view, about 150 fewer in five views. p95 there is better than the original's 13.9 ms.
  - Shader programs went from 257 to 269 during seven quality changes, not separated from background preparation. Longest frame 23 ms, no long tasks.
  - Canvases 5 (same on swarm/fx, original 2). No new WebGL contexts.
  - casino.go('studio') brings you to the show, but casino.here() stays 'roulette'. Not compared with swarm/fx.
  - Still so from round 1: people and slot machines don't catch the hall's shadows, far walkers cast none, nothing over 42 units up casts.
  - Not tested: a live game show, the derby, standalone, friends, level 0 against swarm/fx pixel by pixel, walkers' shadows at 50 units, shadows close up on the car and the slot machines.
- Sent back to fix:
  - Dot mesh in the bar smoke where it meets anything upright, levels 1 and 2: neighbouring-pixel step on dark wood 4.3 off, 17.4 on level 2, 20.7 on level 1.
  - The bar smoke washes out the carpet: medallion 76,83,77 -> 154,134,107, burgundy 103,38,43 -> 160,93,72.
  - Cold load: this task's own part, median +0.34 s against swarm/fx, slower in 7 of 7 pairs (10.02 s against 9.68, original 8.74).
- For the coordinator: the user's server on port 5300 (PID 23048) stopped during QA's run, cause unknown. QA didn't restart it.

## [fx-water] round 2: fix-some
- Why: All four of last round's points are fixed, and I looked at the pictures: the black stone is a real mirror now, with columns, basin and guests upside down in it. One thing goes back. When you stand still, a walking guest's reflection comes away from their shoes (lag60-2.jpg), and "matches the world exactly at the contact line" is in the task. Standing still and looking at the stone is just when you see it. It's one function (tick() in js/reflect3d.js), and there's GPU room: 0.75-0.91 ms with a picture every frame, of 1.2 allowed.
- Let through (known issues):
  - Drift for the building one frame behind at most: strafing median 0.7, max 4.0 px; running max 4.2; walking forward 0.07; turning 0.
  - GPU share: 0.42-0.48 ms standing, 0.75-0.91 walking, single pairs up to 1.37. QA's third method said 0.72-1.33 standing and 1.43-1.59 with a picture every frame, which is over the 1.2; QA trusts the two methods that agree. Measure again in the final regression, with all four branches together.
  - p95 9.0 ms at n30 and 9.1 at n60 (fountain off 7.2 and 7.6). The budget for all twelve effects is 9. Elsewhere 4.6-6.9 (original 13.9 by the roulette table).
  - Up to 54 more draw calls with the fountain in view (s17 282 against 244 off), most seen 546. Inside the 60 and 650 allowed.
  - Cold load 9.61, 9.88 and 9.99 s (original 8.74; swarm/fx 9.2-9.7 in earlier rounds, not measured side by side here). Warm 8.16-8.39 (original 4.2, swarm/fx about 8.2). Slower than the original, most of it from before this task, so not accepted as finished: final regression.
  - Cold, first second after the curtain: one task of 230-320 ms (swarm/fx 134-541). Same class as swarm/fx, but can be over 250 ms: final regression.
  - Cold first use: 109, 61 and 57 ms about 20 s in, one run of three. One warm run had 51 and 52 ms in the first 6 s.
  - check-rooms failed once in the back-to-back run, then passed 3 of 3; output not kept. The coder saw check-compile crash once the same way. The branch doesn't touch server/ or online.js.
  - Still so from round 1: the light on the columns is leaf-shaped spots; the pale avenue doesn't reflect; reflected guests don't sway; slot machines, carpet and small things aren't in the reflection; the show's stage, dance floor and rotunda ring don't reflect; people don't block the light on the columns.
  - Not tested: guests' reflections while you walk yourself, a real 60 Hz screen (frames were paced), fountain sound this round (code not changed), standalone, a real phone or integrated graphics, friends in the reflection, and this branch together with the other three effects branches.
- Sent back to fix:
  - Walking guests' reflections trail their feet while you stand still by the black stone. 60 Hz: median 9-11 px, p90 29-32, max 44-47. 144 Hz: median 5, p90 14-15, max 26-29. The stone's picture is 0-3 frames old and comes unevenly, every 2nd and every 4th frame.
- For the coordinator: an invisible obstacle at (0, -44), radius 1.9, stops you when you walk straight from the roulette table to the fountain. It's on swarm/fx too, so it isn't this task's, but the new fountain makes that a route people will take. Nobody owns it yet, and it hasn't been checked against origin/master.

## [fx-water] round 3: accept
- Why: Last round's point is fixed: with you standing still, walking guests' reflections now sit on their feet (60 Hz median 9-11 px down to 0, max 44-47 down to 10-13). I looked at the four-side and distance pictures, and nothing is broken after the merge. The one thing left is 0.0-0.26 ms too much GPU time while you walk by the fountain. p95 is still 5.2-8.9 ms, under the 9 allowed, so I don't expect a player to notice. The cause only shows up when the mirror meets fx-light's shadows, and the likely fix is in the shadow shader every room shares. That's better done once, after all four branches are together and the 3 ms total can be measured, than in another round here.
- Let through (known issues):
  - GPU share over the task's 1.2 ms while walking by the fountain: s17 1.35 and 1.24, close 1.36 and 1.46, s24 1.38 and 1.29, s30 1.20 (a second s30 figure, 2.71, thrown out by QA as noisy). Before the merge 0.75-1.07. Standing still 0.56-1.07 in the quietest runs, but 1.49-1.54 close up when a guest walks on the stone and it takes a picture every frame. The mirror's pictures now pay for the hall's soft shadows too. Final regression, all four branches together.
  - Bursts at stand('s',24): up to 670 ms in one of three visits, 289 and 719 in two profiled runs. The swarm/fx copy had 315 at the same spot. QA puts them down to the busy machine (CPU 91-100 %), and the quiet runs had none, but the cause isn't proven. Over 250 ms, so the final regression has to look at this spot on a quiet machine; if it's still there, it must be fixed.
  - p95 8.9 ms at n30 (7.1 with the fountain off), elsewhere 5.2-7.8 (original 13.9 by the roulette table).
  - Up to 84 more draw calls at n60, the highest frame over three visits with people moving about, so not a clean count of the 60 allowed. Elsewhere 32-39 more. Most seen 529 (limit 650).
  - Cold load, five pairs: median 9.23 s against 10.47 on swarm/fx (original 8.74), runs up to 10.87. Warm 8.19-8.24 (original 4.2). No sign it's slower than swarm/fx, but slower than the original, so not accepted as finished: final regression.
  - Cold, just after the curtain: largest task 122-565 ms (swarm/fx 152-447), 306 in the first run. None in 25 s in the quiet warm run. Over 250 ms: final regression.
  - Warm: one task of 54 ms (s17) and one of 59 ms (n60) at the fountain, not traced; one of 50 ms on the way to the boutique. Phone: longest frame 63 ms (original 727 ms on first open).
  - Drift for the building one frame behind at most: running median 0.04, max 4.7 px. At 60 Hz a passing guest's reflection skips one frame in four, about 10 px; QA couldn't see it in still pictures.
  - The basin's black marble casts no still shadow and the black stone catches none. It still looks grounded. Follow-up: 'nero' and 'slab' in js/shadows3d.js.
  - Still so from earlier rounds: the light on the columns is leaf-shaped spots; the pale avenue doesn't reflect; reflected guests don't sway; slot machines, carpet and small things aren't in the reflection; the show's stage, dance floor and rotunda ring don't reflect; people don't block the light on the columns.
  - The console log couldn't be read in the sound and empty-wallet runs. No errors in any run where it could.
  - Not tested: the view from up on the gallery (the task asked for that picture), standalone, a real phone or integrated graphics, friends in the reflection, a real 60 Hz screen, and this branch with the effects branches not yet in swarm/fx.
- Sent back to fix: none
- For the coordinator:
  - Final regression: measure the walking GPU share with qa/tools/fxw2-live.mjs. If all twelve effects together go over 3 ms, or p95 over 9, start with the mirror's shadows: have photograph() in js/reflect3d.js skip the soft shadow lookup through a value the shader already gets (the shadow's radius looks usable, not tried), so no new shader is made.
  - Take the missing picture from the gallery then too.
  - The invisible obstacle at (0, -44) still has no owner. From (0, -41) you can't walk forward at all, right on the way from the roulette table to the fountain. It's on swarm/fx too, so it isn't this task's, but it blocks the player and should be fixed before the PR.

## [fx-skin] round 2: fix-some
- Why: The look is ready. Everything else from last round is fixed, and I looked at the pictures: the gold is soft and clean, the hands are warm, the chips have an edge. What's left is the cold load. The gap to swarm/fx went from 1.8 s to about 0.3 s, but it's real: slower in 11 of 15 calmer pairs and in 11 of 11 busy ones, with more CPU time in the browser's GPU process. A slower load is on the list I may not waive, and I sent fx-light back for the same +0.34 s in its round 2. It's one limited job in shader code that should not change how anything looks. I added one small thing QA put down as not this task's: the tattoo on your own bare forearm looks like a strip of paper stuck on. It's older than this task, but this task owns your hands and arms and has that file open.
- Let through (known issues):
  - Cold load on swarm/fx itself: median 9.69 s in the last 8 pairs (original 8.74), and warm 8.3-8.4 s on both branches (original 4.2). Slower than the original and not from this task, so not accepted as finished: final regression.
  - Cold, first seconds after the curtain: largest task 214-556 ms (swarm/fx 89-402, one of 748 at 17 s). Over 250 ms, and here the range is a bit worse than swarm/fx. Expected to shrink with shorter shaders. Measure again next round, then final regression.
  - p95 in the hall 9.9-11.5 ms at the seat, bar, pit and east side, level with swarm/fx (9.8-12.5) on a busy machine (original 13.9 at the seat). Over the 9 ms budget for all twelve effects: final regression on a quiet machine.
  - GPU: -0.40 to +0.11 ms at nine of eleven spots, +0.41 in the VIP room, +0.44 at the slots, all by lowest sample. Inside the 0.5 share; the medians were too noisy to use.
  - 460-461 draw calls at the roulette seat (swarm/fx 462-464, original 430). Highest seen 504. None from this task.
  - Tasks up to 132 ms at the statue and 96 in the crowd while other programs were running, not seen in two later runs.
  - Warm: first derby visit 62, 60 and 59 ms, not repeated. Roulette spins 56 and 75 ms in the first two of four (swarm/fx 66). Phone 52-81 ms (swarm/fx 52-75, original 827). One 55 ms task 1.5 s after the last quality change. First chip with an empty cache 53 ms at most (was 718-818).
  - Bar: frame-to-frame change while walking 21.4 against 18.0 with the effects off. It's the brighter bottle edges moving; no crawling pattern in the pictures.
  - Carpet wear is subtle. The brief says feel it more than see it.
  - Canvases 5 (same on swarm/fx, original 2). No new WebGL contexts.
  - Still so from round 1: no rim on a chip seen from straight above; a hand by a lit sign gets the room's blurred reflection, not the sign's own colour; no light through candle wax and drinks; four small differences at level 0 by the coder's account; "the person you can talk to" is judged by distance and the middle of the view; the coder's list of surfaces left without maps.
  - Not tested: cold first visits to rooms other than blackjack, gloves, standalone, a full tour of rooms and events, level 0 against swarm/fx pixel by pixel, integrated graphics or a phone, and this branch together with fx-water.
- Sent back to fix:
  - Cold load: this task's own part, median +0.32 s against swarm/fx, slower in 11 of 15 pairs (last 8: 9.93 s against 9.69, original 8.74); +1.6 s and 11 of 11 on a busy machine.
  - The tattoo on your own bare forearm sits on a hard-edged patch of a clearly different skin tone, on pale and dark skin.
- For the coordinator: swarm/fx has got fx-water since QA ran (b1d3349), and this branch hasn't. The merge has no conflicts (checked with merge-tree). Compare the next cold loads against the new swarm/fx, not cbcfe74.

## [fx-skin] round 3: accept
- Why: Both things I sent back are dealt with. The tattoo is now ink on skin, on pale, medium and dark arms (I looked at the pictures). The cold load gap to swarm/fx went from 1.8 s to 0.32 to 0.16 s: 1.6 %, p about 0.05, slower in 22 of 32 pairs. I sent back 0.32 s last round because it was clear and there was one obvious thing to shorten. This is half of that, at the edge of what this machine can measure, the GPU process now does the same work on both branches, and nobody has shown where the rest comes from. A fourth round would be guesswork on a shader that now draws correctly everywhere. This does not make the load as a whole acceptable: it's still slower than the original, and that has to be solved for all twelve effects together, not in this task.
- Let through (known issues):
  - Cold load, this task's part: median gap within pairs +157 ms (95 % interval +14 to +311), mean +172 ms, slower in 22 of 32 pairs. Medians 9.84 s against 9.77. 8 of 32 loads over 10 s (max 10.18), against 3 of 32 on swarm/fx (max 10.53).
  - Cold load as a whole: 9.84 s against the original's 8.74. Warm 8.13-8.17 s (swarm/fx 8.17-8.27, original 4.2). Slower than the original, nearly all of it already on swarm/fx. Not accepted as finished: final regression, and it must be fixed there.
  - Cold, just after the curtain: largest task 224-287 ms in three runs (swarm/fx 239-339, round 2 214-556). Two of three over 250 ms: final regression.
  - Roulette: 68 and 101 ms in one of 8 spins, 57 and 76 in another (swarm/fx 80 and 69 in one of 6, original 61-542). The 101 didn't come back in 6 traced spins.
  - Phone: longest frame 75 ms on first open, no long tasks (original 827).
  - Seen very close, a few thin slivers of the tattoo's letters stick out past the edge of the forearm.
  - With a tank top there's a hard tone change at the elbow. Same on swarm/fx.
  - 5 canvases, same as swarm/fx (original 2). No new WebGL contexts.
  - Draw calls the same with the effects on and off: 467 at the seat, 484 at the pit, highest seen 529 (original 430 at the seat). None from this task.
  - Bar: shimmer while walking not measured again (round 2: 21.4 against 18.0 with the effects off, brighter bottle edges, no crawling pattern).
  - Still so from earlier rounds: no rim on a chip seen from straight above; no sign colour on a hand beside a lit sign; no light through candle wax and drinks; four small differences at level 0; the person you can talk to is judged by distance; some surfaces left without maps; carpet wear is subtle.
  - Not tested: the boutique mirror with a tattoo, a drink in the hand, close-ups of the golden gun and the power-up cards, real gloves, tattoos at medium and low quality, standalone, friends joining, cold first visits to other rooms, integrated graphics or a phone.
- Sent back to fix: none
- For the coordinator:
  - Passed: hall p95 4.1-7.6 ms at 11 places (budget 9), this task's GPU share +0.02 to +0.14 ms (0.5 allowed), no long task in 12 warm room walks, no console errors.
  - The final regression has to bring the cold and warm load down for all the effects together. A first thing to try, not proven: about 15 % more shader text is sent before the play button than on swarm/fx (4.18 MB against 3.63) and usually 2 more programs (102 against 100). The GLSL in js/surface3d.js and js/noise3d.js carries roughly 1.8 KB of comments into the shaders that use all of it, and three.js doesn't take comments or blocks behind an #if out. Stripping comments in one shared place, for every shader, shouldn't change a pixel. Then find the 2 extra programs.
  - Judge that against origin/master as well as swarm/fx, on a quiet machine: it had 23-39 % other load in nearly every run here.
  - The lamp loop in js/surface3d.js (oneLamp) is in every lit shader in the casino. QA drew the same frame in 9 places with and without it: no difference. If a room's light looks wrong later, look there first.
  - Take the untested things above into the final regression, first of all the golden gun and the power-up cards, since they got a new shader version this round.

## [note-chips] round 1: fix-some
- Why: The user's own case is solved: at $13,525 on the middle stool of a desktop screen both cards are fully clear, the piles look rich, and draw calls are equal or lower everywhere. But the new two-pile bets at roulette stand inside each other with everyday money ($95), which is a new bug. On a portrait phone you can't see the hand you are playing after a split. That and the shoe in front of stool 82 are older, but both hide your own cards, which is what this task is about, and both have a small fix.
- Let through (known issues):
  - Middle stool, right-hand split hand: the sixth card is 2-3 of 169 points past the window edge at 1920x1080 and 1366x768.
  - Stool -82: the discard box hides 0-9 % of your cards.
  - Blackjack side bet of $13,525 shows $15,000 in chips (one pile of 3); the pay-out of $132,925 shows $133,000.
  - Midas Touch picked at roulette: one 51 ms task in one of two runs, 25 ms at most in the other (swarm/fx 22 ms).
  - First high chip: longest frame 22-23 ms at roulette, 6-7 ms at blackjack. No long task.
  - One early blackjack run had 54, 68 and 79 ms tasks. Not traced, not seen again (swarm/fx had 77 and 100 in its cold run).
  - Cold, just after the curtain: 358 ms (swarm/fx 351). Not from this task: final regression.
  - Load: cold 8.5 s, warm 8.2 s, same as swarm/fx (original 8.7 cold, 4.2 warm). The warm load is for the final regression.
  - Warm run at roulette: 281 shader programs against 259 for a while, equal again at blackjack and at the end (335 / 335).
  - Hands of 7 or more cards, and the tip pile by the dealer, are outside the "never hidden" check.
  - With three hands on a portrait phone, the two hands you are not playing may be partly out of view.
  - A friend's chips on the same roulette spot as yours stand close against your pile (0.36 between centres, from the code; the offset is older than this task).
- Sent back to fix:
  - Roulette: piles of neighbouring bets stand inside each other (centres 0.09 to 0.46 apart, a pile is 0.51 wide), from $95 up. One pile on inside bets, and a node check over every pair of spots.
  - Blackjack, portrait 390x844, middle stool, split: the hand in play is off screen (127 and 169 of 169 points).
  - Blackjack, portrait 390x844, middle stool, one hand: cards 4, 5 and 6 run off the right edge (16, 101 and 167 of 169 points).
  - Blackjack, stool 82: the shoe hides 28-49 % of your cards.
- For the coordinator:
  - swarm/fx has moved on (3286e83). The branch merges without conflicts (merge-tree); merge before the retest.
  - Not tested yet: standalone, the high-limit table, a shared blackjack table, Midas Touch in the middle of a blackjack hand, the bar's north-west corner close up.
