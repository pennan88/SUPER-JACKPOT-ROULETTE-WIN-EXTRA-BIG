// 👗 THE BOUTIQUE: the shop you do your style in, a room off the hall just in from the Strip
// (style3d.js is what it looks like). Look at something, click it, and it's on you: there you are in
// the mirror with it. What's free (your hair, your face, the colour of your shoes) is yours at once;
// what has a price is on trial till you've paid at the till, and stays in the shop if you walk out.
// What you own hangs in your wardrobe at the back.
// The rules (levels, prices, your wallet) and the saving are settings.js's, the same as ever.

import { BASE, CATALOG, REQUIRED_SLOTS } from './avatar.js';
import { StyleRoom, CHAIR } from './style3d.js';
import { immerse } from './room3d.js';
import { EYE_H, few, frameHooks, here, toWorld, world } from './world.js';
import { AV_K } from './you3d.js';
import { itemLevel } from './levels.js';
import { WORN, OUTFITS } from './settings.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const byId = new Map(CATALOG.map((c) => [c.id, c]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// outfits that come with their own trousers, or shoes (avatar.js)
const OWN_PANTS = ['tux', 'goldsuit', 'sequin', 'tracksuit', 'bathrobe'];
const OWN_SHOES = ['tux', 'bathrobe'];
const SHORT_SLEEVES = ['tshirt', 'hawaiian', 'tank']; // (in anything else your ink's up on your neck: body3d.js tattoo())
const TINTS = ['tshirt', 'tank']; // …and the only two tops that come in your colour

// 🧵 the tailor. He has seen things.
const SAYS = {
  hello: ['Welcome, welcome. You came dressed like that?', 'Ah! A before picture.', 'Touch anything. Try everything. Pay for some of it.', 'Mirror on the left. Be brave.'],
  chat: ['Forty years I sew. Nobody ever asks about the lining.', 'Black is slimming. So is losing.', 'The house always wins, but it wins in terrible shoes.', 'I once dressed a man who won. Once.', 'No refunds. It says so on the inside of the inside pocket.'],
  try: ['It suits you. It suits everybody. That is why it costs that.', 'Turn around. Yes. No. Yes.', 'Now that is a person who tips.', 'Look in the mirror. The mirror works for me.', 'Very you. Whoever that is.'],
  off: ['Back on the hanger. It will remember this.', 'No? No. You are right.'],
  tattoo: ['That one does not come off. Emotionally.', 'My cousin does those. He can almost spell.'],
  hat: ['A hat says: I have a head.', 'Hat hair is extra.'],
  glasses: ['You look like you can count cards. Do not count cards.', 'Now you can see the odds.'],
  hair: ['Bold. Hair grows back. Mostly.', 'I take a little off the top. Of everything.'],
  face: ['That is the face you want? Good. Keep it at the tables.'],
  build: ['I let it out, I take it in. No questions.'],
  paid: ['A pleasure. Wear it out, everybody does.', 'Sold! To the person already wearing it.', 'Money well spent. Better than on red.'],
  empty: ['Pay for what? You have nothing on. Nothing of mine, I mean.', 'Try something on first. Then we talk.'],
  broke: ['Your wallet says no. The bank is across the hall.', 'I do not take chips. I have been burned.'],
  lock: ['Not for beginners, that one. You may look at it on yourself.', 'Come back when they know your name in here.'],
  saved: ['I have written it down. Twice.'],
  worn: ['You are wearing it. I like the confidence.'],
  top: ['You need something on top. House rules.'],
  punch: ['Not the face! I model on Sundays!', 'Ow! That is going on your bill.', 'I have pins. I have so many pins.'],
  shot: ['I SURRENDER! Take the scarves!', 'You missed! That jacket did not deserve it!'],
};

/**
 * @param settings  your look and the shop's rules (settings.js)
 * @param levels    { level() }
 * @param me        () => you, in the casino (you3d.js): for the mirror, and to put what's changed on you now
 * @returns the room's hooks for its wing in main.js, and pick / use / label for the crosshair
 */
export function createStyle({ settings, sound, toast, levels, me = () => null }) {
  let room = null;
  let dirty = true; // the tags, the till and the wardrobe want another look
  let facesDue = true; // …and the pictures on the wardrobe's doors
  let checkT = 0;
  let aimed = null;
  let aimedAt = 0;
  let quietTill = 0; // the tailor's just spoken

  const say = (kind, now = true) => {
    const t = performance.now();
    if (!room || (!now && t < quietTill)) return;
    quietTill = t + 6000;
    room.say(typeof kind === 'string' && SAYS[kind] ? pick(SAYS[kind]) : kind);
  };

  // ---------- 🏗️ the room (the casino builds it, like the others) ----------
  function open() {
    if (room || !world()) return;
    const root = document.createElement('div');
    room = new StyleRoom(root);
    room.onTick = tick;
    room.onStocked = () => (paint(), (facesDue = true));
    room.controls = controls;
    room.guestSeat = () => null; // 👯 (it's a shop: a friend in the chair doesn't take it)
    immerse(room, root, {
      walk: {
        floor: 0,
        eye: EYE_H,
        colliders: room.colliders,
        seat: { at: [CHAIR[0], 6, CHAIR[1]], label: '💈 <b>Sit down</b>, have something done', busy: '' },
      },
      canWalk: () => true,
    });
  }

  function tick(dt) {
    const w = room.wing;
    if (!w) return;
    const cam = world().camera;
    room.you.copy(cam.position).applyMatrix4(w.Minv);
    if (performance.now() - aimedAt > 200) aim(null); // (looking at nothing of ours)
    if ((checkT -= dt) <= 0) {
      checkT = 0.5;
      dirty = true; // (your wallet, your level: the tags are only redrawn if they've something new to say)
    }
    if (dirty && room.primed !== false) {
      dirty = false;
      paint();
    }
    if (w.inside && facesDue && room.primed !== false) {
      facesDue = false;
      faces();
    }
  }
  function aim(w) {
    aimed = w;
    room?.hover(w);
  }

  // ---------- 🏷️ what it says on everything ----------
  const locked = (item) => !settings.owns(item.id) && levels.level() < itemLevel(item);
  function tag(w) {
    const on = settings.wearing();
    if (w.kind === 'base') return on[w.key] === w.value ? [w.name, 'ON YOU', 'worn'] : [w.name, 'FREE', ''];
    const item = byId.get(w.id);
    const worn = on[item.slot] === item.id;
    if (settings.owns(item.id)) return worn ? [item.name, 'ON YOU', 'worn'] : [item.name, 'YOURS', 'own'];
    if (worn) return [item.name, `ON · ${money(item.price)}`, 'try'];
    return locked(item) ? [item.name, `🔒${itemLevel(item)} ${money(item.price)}`, 'lock'] : [item.name, money(item.price), ''];
  }
  function paint() {
    room.tags(tag);
    const { due, total } = settings.bill();
    room.receipt(
      settings.basket().map((i) => [i.name, money(i.price), locked(i) ? `level ${itemLevel(i)}` : '']),
      due.length ? money(total) : '',
      `In your wallet: ${money(settings.cash())}`
    );
    const key = CATALOG.filter((c) => WORN.includes(c.slot) && settings.owns(c.id)).length;
    if (key !== room.hung) {
      room.hung = key;
      room.owned(settings.owns);
    }
  }
  // your saved looks, in the frames on the wardrobe (one after the other: each is a photo to take)
  let faceRun = 0;
  async function faces() {
    const run = ++faceRun;
    for (let i = 0; i < OUTFITS; i++) {
      const url = await settings.outfitFace(i);
      if (run !== faceRun || !room) return;
      if (!url) {
        room.picture(i, null);
        continue;
      }
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
      if (run !== faceRun || !room) return;
      room.picture(i, img);
    }
  }
  settings.onFit(() => {
    dirty = true;
    me()?.redress();
  });

  // ---------- 👉 look at it, click it ----------
  /** ray: a THREE.Raycaster (main.js pickWorld). */
  function pickAt(ray) {
    if (!room || here() !== room.wing) return null;
    const hit = room.aim(ray.ray);
    aimedAt = performance.now();
    // (the chair in front of the counter is the chair: main.js has a word for sitting down)
    const w = hit && hit.ware.kind !== 'chair' ? hit.ware : null;
    aim(w);
    return w && { style: w, distance: hit.distance, label: label(w) };
  }
  function label(w) {
    const on = settings.wearing();
    if (w.kind === 'base') return `✂️ <b>${w.name}</b> · ${on[w.key] === w.value ? 'that’s you' : 'free · click to have it'}`;
    if (w.kind === 'outfit') return settings.outfits()[w.i] ? `👗 <b>Look ${w.i + 1}</b> · click to change into it` : `👗 <b>Look ${w.i + 1}</b> · nothing saved yet`;
    if (w.kind === 'save') return `💾 <b>Save what you’re wearing</b> as look ${w.i + 1}`;
    if (w.kind === 'tailor') return '🧵 <b>The tailor</b> · click for his opinion';
    if (w.kind === 'till') {
      const { due, locked: not, total } = settings.bill();
      if (due.length) return `🧾 <b>Pay ${money(total)}</b> for ${due.length === 1 ? due[0].name : `${due.length} things`}`;
      if (not.length) return `🔒 ${not.map((i) => `<b>${i.name}</b> needs level ${itemLevel(i)}`).join(' · ')}`;
      return '🧾 <b>The till</b> · put something on first';
    }
    const item = byId.get(w.id);
    const worn = on[item.slot] === item.id;
    const name = `${item.emoji} <b>${item.name}</b>`;
    if (settings.owns(item.id)) return `${name} · yours · ${worn ? (REQUIRED_SLOTS.has(item.slot) ? 'you’re wearing it' : 'click to take it off') : 'click to put it on'}`;
    const cost = `${money(item.price)}${locked(item) ? ` · 🔒 level ${itemLevel(item)}` : ''}`;
    return `${name} · ${cost} · ${worn ? 'click to take it off, or pay at the till' : 'click to try it on'}`;
  }
  function use(hit) {
    const w = hit.style;
    const on = settings.wearing();
    if (w.kind === 'base') {
      if (on[w.key] === w.value) return say('worn');
      settings.set({ [w.key]: w.value });
      const top = byId.get(on.top)?.name;
      if (w.key === 'shirt' && !TINTS.includes(on.top)) return say(`Noted. You will see it when the ${top} comes off.`);
      if (w.key === 'pants' && OWN_PANTS.includes(on.top)) return say(`The ${top} has trousers of its own. I keep yours warm.`);
      if (w.key === 'shoes' && OWN_SHOES.includes(on.top)) return say(`The ${top} comes with its own shoes.`);
      return say({ hair: 'hair', hairColor: 'hair', facial: 'hair', face: 'face', build: 'build', sex: 'build' }[w.key] || 'try', false);
    }
    if (w.kind === 'tailor') return sound.blip(700, 0.05, 'triangle', 0.06), say('chat');
    if (w.kind === 'till') return pay();
    if (w.kind === 'outfit') {
      if (!settings.wearOutfit(w.i)) return toast('👗 Nothing saved there yet. Put yourself together, then press SAVE THIS LOOK under a frame.');
      return say('try');
    }
    if (w.kind === 'save') {
      settings.saveOutfit(w.i);
      facesDue = true;
      sound.blip(1200, 0.05, 'triangle', 0.08);
      toast(`👗 Saved as look ${w.i + 1}.${settings.basket().length ? ' (What you haven’t paid for isn’t in it.)' : ''}`);
      return say('saved');
    }
    const item = byId.get(w.id);
    // (long sleeves and a new tattoo: he tells you where to look for it)
    const neck = item.slot === 'tattoo' && !SHORT_SLEEVES.includes(on.top) && `Up on the neck, that one: the ${byId.get(on.top)?.name} has your arms.`;
    if (settings.owns(item.id)) {
      if (on[item.slot] !== item.id) {
        settings.set({ [item.slot]: item.id });
        if (neck) return say(neck);
        return say(SAYS[item.slot] ? item.slot : 'try', false);
      }
      if (REQUIRED_SLOTS.has(item.slot)) return say('top');
      settings.set({ [item.slot]: null });
      return say('off', false);
    }
    const put = settings.fit(item);
    sound.blip(put ? 1000 : 700, 0.05, 'triangle', 0.07);
    say(!put ? 'off' : locked(item) ? 'lock' : neck || (item.slot !== 'top' && SAYS[item.slot] ? item.slot : 'try'));
  }

  // ---------- 🧾 the till ----------
  function pay() {
    const cart = settings.basket();
    if (!cart.length) return sound.blip(400, 0.08, 'triangle', 0.06), say('empty');
    // (one at a time, through the same till as ever: what you can't have, it says why)
    // (what you're not allowed yet comes last, or it'd stand in the way of the rest)
    const why = [...cart.filter((i) => !locked(i)), ...cart.filter(locked)].find((i) => !settings.buy(i));
    dirty = true;
    say(!why ? 'paid' : locked(why) ? 'lock' : 'broke');
  }

  // ---------- 🚪 in and out ----------
  function enter() {
    dirty = true;
    say('hello');
  }
  function leave() {
    aim(null);
    const n = settings.putBack();
    if (n) toast(`🧵 ${n === 1 ? 'It goes' : 'They go'} back on the hanger: you hadn’t paid.`);
    if (lit()) room.reflect(null, null); // (from the hall, the glass has the shop in it, not where you were stood)
  }

  // 🪞 you, in the glass: after your body's had this frame's pose (you3d.js's hook was here first), and
  // before the shop's drawn
  /** Has the casino got the shop ready to be seen? Till then the glass stays as it is: drawing it would ask
   *  for the whole shop's shaders on the spot, and wait (a new player, straight in from the Strip: a second
   *  stood still). world.js gives it its first picture itself, once it's all in (StyleRoom.warmed()) */
  const lit = () => !!room?.wing && room.primed !== false && room.wing.warmFor === room && !!room.wing.warmReady;
  // …and what goes in it with you: you (every new set of clothes is a new you), the gun. In this shop's lights
  // those are shaders of their own, asked for before they're first in the glass
  const asked = new WeakSet();
  const inGlass = new WeakSet(); // (theirs are in)
  function made(it, things) {
    if (inGlass.has(it)) return true;
    if (!asked.has(it)) asked.add(it), room.ready(things(), 8000).then(() => inGlass.add(it));
    return false;
  }
  /** You, the way the glass has you (your head on, your own arms): every bit, in what it's got on there.
   *  (By the next frame you're back in your own eyes, so it's written down now.) */
  function asSeen(you) {
    const bits = [];
    you.seen((a) => a.root.traverse((o) => o.material && bits.push(Object.create(o, { material: { value: o.material } }))));
    return few(bits);
  }
  if (world())
    frameHooks.push((dt) => {
      if (!lit() || here() !== room.wing) return;
      const you = me();
      // (first time in here? The shop's in the glass already, and you're in it in a moment)
      if (you?.avatar && !made(you.avatar, () => asSeen(you))) return room.reflect(null, world().camera, dt);
      // (🔫 out in here for the first time? The glass waits the moment its shaders take)
      const gun = you?.hands?.gun3;
      if (gun && !made(gun, () => gun)) return;
      room.reflect(you, world().camera, dt);
    });

  function controls() {
    const sat = room?.wing?.seat > 0.5;
    return sat
      ? [['Click', 'have what you look at'], ['Mouse', 'look along the counter']]
      : [['Click', 'put on what you look at (again: off)'], ['Till', 'pay for what you’ve got on'], ['B', 'see yourself from behind'], ['WASD', 'walk']];
  }

  // 🔧 for poking at from the console: casino.go('style') walks you there; casino.style.state();
  // casino.style.stand('mirror') puts you somewhere; casino.style.use('tux') is a click on it
  const SPOTS = {
    door: [0, -5, 0, -0.05], mirror: [-27, -26, Math.PI / 2, -0.12], barber: [-24, -52, Math.PI / 2, -0.2], hats: [-26, -17, Math.PI, -0.05], held: [-32, -8.6, Math.PI / 2, -0.1],
    glasses: [-1, -20, 0, -0.35], necks: [-1, -38.5, 0, -0.4], wardrobe: [-19, -51.5, 0, 0], backs: [9, -53, 0, -0.2], tattoos: [30, -53.5, 0, 0],
    rails: [31, -38, -Math.PI / 2, -0.1], colours: [31, -17, -Math.PI / 2, -0.12], stage: [10, -37, -Math.PI / 2, -0.1], till: [25, -20, Math.PI, -0.1], corner: [34, -53, 2.4, -0.1],
  };
  window.casino ??= {};
  window.casino.style = {
    state: () => ({
      built: !!room,
      stocked: !!room && room.primed !== false,
      wearing: settings.wearing(),
      trying: settings.basket().map((i) => i.id),
      outfits: settings.outfits().map(Boolean),
      aimed: aimed && (aimed.id || `${aimed.key || aimed.kind}:${aimed.value ?? aimed.i ?? ''}`),
    }),
    spots: () => Object.keys(SPOTS),
    stand(name) {
      const s = SPOTS[name];
      if (!room?.wing || !s) return `one of: ${Object.keys(SPOTS).join(', ')} (built: ${!!room})`;
      const fp = world().fp;
      const p = toWorld(room.wing, { x: s[0], y: 0, z: s[1] });
      fp.route = null;
      fp.pos.x = p.x;
      fp.pos.z = p.z;
      fp.yaw = s[2];
      fp.pitch = s[3];
      return name;
    },
    /** 'tux', 'hair:afro', 'till', 'outfit:0', 'save:0': a click on it */
    use(name) {
      const [k, v] = String(name).split(':');
      const w = room?.wares.find((x) => (v == null ? (x.id === k && x.kind === 'item') || x.kind === k : (x.key === k && String(x.value) === v) || (x.kind === k && x.i === +v)));
      if (!w) return 'no such thing';
      use({ style: w });
      return window.casino.style.state();
    },
    room: () => room,
  };

  return {
    /** the wing's: build the room (main.js, inside world.js buildIn) */
    open,
    /** the wing's: nothing's going on in here that needs stopping (the room stays built) */
    close() {},
    isOpen: () => !!room,
    enter,
    leave,
    pick: pickAt,
    /** 💥 brawl.js: the tailor. Punched, or shot at, he's under his counter till it's over */
    people: () =>
      room?.man && here() === room.wing && !room.ducking
        ? [{ name: 'The tailor', root: room.man.root, wing: room.wing, k: AV_K, hit: (kind) => (room.duck(kind === 'shot' ? 6 : 2.5), say(kind === 'shot' ? 'shot' : 'punch')) }]
        : [],
    use,
    /** a new you is on the way (you3d.js): its shaders for the mirror, before you're in it (seen from outside, that is) */
    ready(a) {
      if (!room?.wing || here() !== room.wing) return null;
      a.inside?.(false);
      return room.ready(a.root).then(() => (a.inside?.(true), inGlass.add(a)));
    },
  };
}
