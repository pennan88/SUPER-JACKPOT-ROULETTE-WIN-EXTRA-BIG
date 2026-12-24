// Self-check for 👗 the boutique: node scripts/check-style.mjs
// The shop's rules are settings.js's, and here they are with nobody looking: try things on, pay, be
// told no, walk out without paying, save a look, and come back tomorrow (a reload). Then: is there room
// on the shelves (style3d.js) for everything there is? One hat too many and it'd hang in thin air. And a
// walk round the shop (styleplan.js): you can point at every single thing in it from somewhere you can
// stand, and at nothing through a plank. And 🪞 the mirror: not a thing drawn in it before its shaders are in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// the catalogue, without the three.js round it
const src = readFileSync(new URL('../js/avatar.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const from = src.indexOf('export const BASE = {');
const to = src.indexOf('\n};', src.indexOf('export const DEFAULT_LOOK = {')) + 3;
assert.ok(from > 0 && to > from, 'the catalogue is where it was in avatar.js');
const shelf = `${src.slice(from, to)}
export class AvatarStage {}
export const portrait = () => 'face';
export const portraitAsync = async () => 'face';`;
// (…and style.js without the shop itself, or the casino round it)
const props = {
  './avatar.js': shelf,
  // (the list of keys on the settings page, without the casino it asks)
  './controls.js': 'export const allControls = () => [];',
  './style3d.js': `export const CHAIR = [0, 0];
export class StyleRoom {
  constructor() { this.wing = globalThis.shop.wing; this.wing.room = this; this.primed = undefined; }
  reflect(you, eyes) { globalThis.shop.drawn.push([you, eyes]); }
  ready(o) { return new Promise((res) => globalThis.shop.asked.push([o, res])); }
  hover() {}
}`,
  './room3d.js': 'export const immerse = () => {};',
  './world.js': `export const EYE_H = 14.8, frameHooks = globalThis.shop.hooks, toWorld = () => ({});
export const world = () => ({ camera: 'your eyes' }), here = () => (globalThis.shop.inside ? globalThis.shop.wing : null);
export const few = (list) => ({ traverse: (f) => list.forEach(f), traverseVisible() {} });`,
  './you3d.js': 'export const AV_K = 1;',
};
const always = ['./avatar.js', './controls.js']; // (whoever asks: the rest is only for the shop)
registerHooks({
  resolve: (what, ctx, next) => (what in props && (always.includes(what) || ctx.parentURL?.endsWith('/js/style.js')) ? { url: 'data:text/javascript,' + encodeURIComponent(props[what]), shortCircuit: true } : next(what, ctx)),
});
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const wait = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => {
  const t = wait(fn, ms, ...a);
  t.unref(); // (the new face for your phone's icon: nobody's waiting for it here)
  return t;
};
const { createSettings, WORN, OUTFITS } = await import('../js/settings.js');
const { itemLevel } = await import('../js/levels.js');
const plan = await import('../js/styleplan.js');
const { BODY } = await import('../js/floorplan.js');
const { BASE, CATALOG } = await import('data:text/javascript,' + encodeURIComponent(shelf));

// ---------- the shop's rules ----------
const disk = new Map();
const store = { get: (k, d) => (disk.has(k) ? JSON.parse(disk.get(k)) : d), set: (k, v) => disk.set(k, JSON.stringify(v)) };
let cash = 1000;
let level = 1;
let said = '';
const visit = () =>
  createSettings({
    store,
    sound: { blip() {}, cash() {} },
    toast: (t) => (said = t),
    wallet: { cash: () => cash, spend: (n) => (cash -= n) },
    levels: { level: () => level },
    goals: { input: () => false, trophies: () => [] },
    prefs: [],
    boutique: { go() {}, blocked: () => '', inside: () => false },
  });
const worn = CATALOG.filter((c) => WORN.includes(c.slot) && c.price > 0);
const hat = worn.find((c) => c.slot === 'hat' && itemLevel(c) <= 1 && c.price <= cash);
const grand = worn.find((c) => itemLevel(c) > 1 && c.slot === 'top');
assert.ok(hat && grand, 'something for a beginner, and something not');

let me = visit();
assert.equal(me.fit(hat), true, 'on it goes');
assert.equal(me.wearing().hat, hat.id, '…on you');
assert.equal(me.look().hat ?? null, null, '…but it is not yours: nobody else sees it');
assert.equal(cash, 1000, 'trying on is free');
assert.equal(visit().wearing().hat ?? null, null, 'and a reload puts it back');
assert.equal(me.fit(hat), false, 'click it again: off');
me.fit(hat);
me.fit(grand);
assert.deepEqual(me.basket().map((c) => c.id).sort(), [hat.id, grand.id].sort(), 'both on the till');
assert.deepEqual(me.bill(), { due: [hat], locked: [grand], total: hat.price }, '…which only asks for what you can have');
assert.equal(me.buy(grand), false, 'above your level: no');
assert.match(said, /unlocks at level/);
assert.equal(me.buy(hat), true, 'sold');
assert.equal(cash, 1000 - hat.price, 'for what it says on the tag');
assert.equal(me.buy(hat), true, 'pay twice');
assert.equal(cash, 1000 - hat.price, '…and it is still yours, for the once');
assert.deepEqual(me.basket(), [grand], 'what you could not have is still on you');
assert.deepEqual(me.bill(), { due: [], locked: [grand], total: 0 }, '…and there is nothing to pay');
assert.equal(me.putBack(), 1, 'out of the door: back on its hanger');
assert.equal(me.wearing().top, 'tshirt');
level = 99;
cash = grand.price - 1;
assert.equal(me.buy(grand), false, 'a dollar short');
assert.match(said, /wallet/);
assert.equal(cash, grand.price - 1, '…costs nothing');

// ---------- looks you've saved, and tomorrow ----------
me.set({ hair: 'afro' });
me.fit(grand);
me.saveOutfit(2);
assert.equal(me.outfits()[2].top, 'tshirt', "what you haven't paid for isn't in a saved look");
me.putBack();
me = visit();
assert.equal(me.look().hair, 'afro', 'a haircut is for good');
assert.ok(me.owns(hat.id) && me.look().hat === hat.id, 'so is what you bought');
me.set({ hair: 'bald', hat: null });
assert.equal(me.wearOutfit(2), true);
assert.deepEqual([me.look().hair, me.look().hat], ['afro', hat.id], 'and the look you saved');
assert.equal(me.wearOutfit(0), false, 'nothing in an empty frame');
assert.equal(me.outfits().length, OUTFITS);

// ---------- room on the shelves ----------
const n = (slot) => CATALOG.filter((c) => c.slot === slot).length;
const ROOM = { top: 10, hat: 14, glasses: 6, neck: 6, held: 8, back: 3, tattoo: 5 };
assert.deepEqual(Object.keys(ROOM).sort(), [...WORN].sort(), 'a shelf for every kind of thing');
for (const [slot, most] of Object.entries(ROOM)) assert.ok(n(slot) <= most, `${n(slot)} ${slot}s, and room for ${most}: make some in style3d.js stock()`);
const rows = { hair: [BASE.hair, 9], 'beards and faces': [[...BASE.facial, ...BASE.face], 9], 'hands and bottles': [[...BASE.skin, ...BASE.hairColor], 13], trousers: [BASE.pants, 6], shirts: [BASE.shirt, 6], shoes: [BASE.shoes, 5], 'dolls (build)': [BASE.build, 3], 'dolls (sex)': [BASE.sex, 3] };
for (const [what, [list, most]] of Object.entries(rows)) assert.ok(list.length <= most, `${what}: ${list.length}, and room for ${most} (style3d.js stock())`);
const tags = WORN.reduce((k, s) => k + n(s), 0) + Object.values(rows).reduce((k, [l]) => k + l.length, 0);
assert.ok(tags <= 128, `${tags} price tags on a sheet of 128`);

// ---------- 👉 a walk round the shop: what can you point at? ----------
const { PLACE, FRAMES, PLATE, GRAND, REACH, TILL, SOLIDS, hung, wood } = plan;
const EYE = 14.8;
const wares = []; // [what, where you'd look at it]
const shelve = (list, kind, place, from = 0) => list.forEach((c, i) => wares.push([`${kind} ${c.id ?? [c].flat()[0]}`, place(i + from).mid]));
const kinds = Object.fromEntries(WORN.map((s) => [s, CATALOG.filter((c) => c.slot === s)]));
shelve(BASE.hair, 'hair', PLACE.hair);
shelve([...BASE.facial, ...BASE.face], 'face', PLACE.mids);
shelve(BASE.skin, 'skin', PLACE.front);
shelve(BASE.hairColor, 'dye', PLACE.front, BASE.skin.length);
for (const k of ['pants', 'shirt', 'shoes', 'build', 'sex']) shelve(BASE[k], k, PLACE[k]);
shelve(kinds.top.filter((c) => !GRAND.includes(c.id)), 'top', PLACE.rail);
shelve(GRAND, 'top', PLACE.stage);
for (const k of WORN) if (k !== 'top') shelve(kinds[k], k, PLACE[k]);
assert.deepEqual(GRAND.filter((id) => !kinds.top.some((c) => c.id === id)), [], 'everything on the stage is for sale');
const sold = wares.length;
for (const k of WORN) if (k !== 'tattoo') shelve(kinds[k], 'your own', (i) => hung(k, i, kinds[k][i].id));
const frames = FRAMES.flatMap(([x, y, z], i) => [[`look ${i + 1}`, [x, y, z + 0.5]], [`save ${i + 1}`, [x, y - PLATE, z + 0.5]]]);
wares.push(...frames, ['the till', [TILL.x, 12.4, TILL.z - 1.2]]);

const spots = [];
const [X0, Z0, X1, Z1] = [-45, -70, 45, 0];
const clear = (x, z) => plan.COLLIDERS.every(({ circle: c, rect: r }) => (c ? Math.hypot(x - c[0], z - c[1]) > c[2] + BODY : x < r[0] - BODY || x > r[2] + BODY || z < r[1] - BODY || z > r[3] + BODY));
for (let x = X0 + 2; x < X1 - 1; x += 1.5) for (let z = Z0 + 2; z < Z1 - 1; z += 1.5) if (clear(x, z)) spots.push({ x, y: EYE, z });
assert.ok(spots.length > 200, 'room to walk about in');
/** From o to there: how far that is, and how far it is to the first plank in the way. */
const look = (o, [x, y, z]) => {
  const v = { x: x - o.x, y: y - o.y, z: z - o.z };
  const far = Math.hypot(v.x, v.y, v.z);
  for (const k in v) v[k] /= far;
  return { far, plank: wood(o, v) };
};
const sees = (o, at) => (({ far, plank }) => far < REACH && plank > far)(look(o, at));
for (const [what, at] of wares) {
  assert.ok(!SOLIDS.some(([a, b, c, d, e, f]) => at[0] > a && at[0] < d && at[1] > b && at[1] < e && at[2] > c && at[2] < f), `${what} is stuck in the woodwork (styleplan.js SOLIDS)`);
  assert.ok(spots.some((o) => sees(o, at)), `${what} can't be pointed at from anywhere you can stand`);
}
// (nose in the wardrobe: the frames are on the doors, behind its sides. One click in there used to save
// what you had on over a look you'd kept)
const nose = { x: -19, y: EYE, z: -61.19 };
assert.ok(clear(nose.x, nose.z), 'you can stand there');
for (const [what, [x, y, z]] of frames)
  for (let dx = -2; dx <= 2; dx += 0.5) for (let dy = -0.6; dy <= 0.6; dy += 0.3) assert.ok(!sees(nose, [x + dx, y + dy, z]), `${what}, through the side of the wardrobe`);
// (and over the necklaces: glass you see through, the wood under it you don't)
const over = { x: -1, y: EYE, z: -38.5 };
assert.ok(sees(over, PLACE.neck(2).mid), 'a necklace, through the glass');
for (const c of [0, 1]) assert.ok(!sees({ ...over, z: -42 }, [PLACE.back(c).mid[0], 6.5, -65.2]), 'nothing behind the case, through the case');
assert.match(readFileSync(new URL('../js/style3d.js', import.meta.url), 'utf8'), /wood\(_ray\.origin, _ray\.direction\) > d/, 'and the crosshair asks (style3d.js aim())');

// ---------- 🪞 the glass: nothing in it till its shaders are in (a second's freeze, on a new player's browser) ----------
{
  const shop = (globalThis.shop = { wing: { id: 'style' }, hooks: [], drawn: [], asked: [], inside: true });
  globalThis.window ??= globalThis;
  globalThis.document ??= { createElement: () => ({}) };
  const { createStyle } = await import('../js/style.js');
  const body = () => {
    const mesh = { isMesh: true, isSkinnedMesh: true, material: 'your own eyes' };
    return { mesh, inside: (on) => (mesh.material = on ? 'your own eyes' : 'from outside'), root: { traverse: (f) => [{ isGroup: true }, mesh].forEach(f) } };
  };
  const you = {
    avatar: body(),
    hands: {},
    seen(fn) {
      this.avatar.inside(false);
      fn(this.avatar);
      this.avatar.inside(true);
    },
  };
  const style = createStyle({ settings: { onFit() {}, putBack: () => 0 }, sound: {}, toast() {}, levels: {}, me: () => you });
  const frame = () => ((shop.drawn.length = 0), shop.hooks.forEach((f) => f(0.016)), shop.drawn.map(([who]) => who));
  const done = async () => (shop.asked.splice(0).forEach(([, res]) => res()), await null, await null);
  assert.deepEqual(frame(), [], 'no shop yet');
  style.open();
  const { wing } = shop;
  for (const [warmFor, warmReady] of [[undefined, undefined], [null, true], [wing.room, false]]) {
    Object.assign(wing, { warmFor, warmReady });
    assert.deepEqual(frame(), [], 'the shop is not ready: the glass is left alone');
    style.leave();
    assert.deepEqual(shop.drawn, [], '…walking out again as well');
    assert.equal(shop.asked.length, 0, '…and nobody asks for your shaders in the middle of its own');
  }
  wing.warmReady = true;
  assert.deepEqual(frame(), [null], 'ready: the shop, without you');
  frame();
  assert.equal(shop.asked.length, 1, 'you are asked for, once');
  const bits = [];
  shop.asked[0][0].traverse((o) => bits.push([o.isSkinnedMesh, o.material]));
  assert.deepEqual(bits, [[true, 'from outside']], '…the way the glass has you, whatever you look like to yourself by then');
  assert.equal(you.avatar.mesh.material, 'your own eyes');
  await done();
  assert.deepEqual(frame(), [you], 'and there you are');
  // a jacket: the new you's seen to before you're in it (you3d.js), so you never leave the glass
  const next = body();
  const fitted = style.ready(next);
  assert.deepEqual(frame(), [you], 'the old you meanwhile');
  await done();
  await fitted;
  you.avatar = next;
  assert.deepEqual(frame(), [you], 'the new you, straight away');
  assert.equal(next.mesh.material, 'your own eyes');
  you.hands.gun3 = {};
  assert.deepEqual(frame(), [], 'the gun: the glass waits a moment');
  await done();
  assert.deepEqual(frame(), [you]);
  style.leave();
  assert.deepEqual(shop.drawn.at(-1), [null, null], 'out of the door: the shop with nobody in it');
}

console.log(`👗 boutique: ${worn.length} things for sale, all on a shelf, and all ${sold} things in the shop (and your own wardrobe) in reach but never through a plank; tried on, paid for, turned down, saved, and still there in the morning.`);
