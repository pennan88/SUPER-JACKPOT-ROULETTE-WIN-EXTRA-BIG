// 🛵 Marco, the GrubGrab courier: in through the kitchen with your order, across the casino floor
// to wherever you are (the roulette table, a stool at blackjack, the bull's sawdust: people3d.js),
// and he hands it over. If Dave's stood next to you, there's a decent chance he gets to it first.

import * as THREE from 'three';
import { buildAvatar } from './avatar.js';
import { EYE_H, doorway, wingById } from './world.js';

const pick = (a) => a[(Math.random() * a.length) | 0];

function buildCourier() {
  const c = buildAvatar({ skin: '#c68642', hair: 'short', hairColor: '#1c120c', facial: 'stubble', face: 'grin', shirt: '#2e8b3e', top: 'tshirt', hat: 'cap', glasses: null, neck: null });
  // the big insulated backpack, with the logo
  const logo = document.createElement('canvas');
  logo.width = 128;
  logo.height = 128;
  const x = logo.getContext('2d');
  x.fillStyle = '#1aa37a';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#fff';
  x.font = 'bold 44px Arial, sans-serif';
  x.textAlign = 'center';
  x.fillText('GG', 64, 64);
  x.font = 'bold 20px Arial, sans-serif';
  x.fillText('GrubGrab', 64, 100);
  const tex = new THREE.CanvasTexture(logo);
  tex.colorSpace = THREE.SRGBColorSpace;
  const green = new THREE.MeshStandardMaterial({ color: 0x1aa37a, roughness: 0.6 });
  const branded = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  // box faces: +x, -x, +y, -y, +z, -z. He's mostly seen side-on, so the logo goes on the sides.
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.6), [branded, branded, green, green, green, green]);
  bag.position.set(0, 0.9, -0.62);
  c.body.add(bag);
  // your food, in a paper bag, in his hand
  const food = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.22), new THREE.MeshStandardMaterial({ color: 0xc8a06a, roughness: 0.9 }));
  food.position.set(0, -1.12, 0.1);
  c.armR.g.add(food);
  c.armR.grip = true;
  c.food = food;
  return c;
}

/**
 * @param people  the people on the floor (people3d.js)
 * @param dave    Dave, who may intercept the order (if he's stood beside you)
 * @param tip     (amount, toPoint) => bool, a few chips for Marco
 */
export function createCourier({ people, dave, tip = () => false, toast = () => {} }) {
  let job = null; // { foodName, onArrive, onStolen, steal, stolen, phase: 'in' | 'hand', done }
  let walkT = 0;

  // he comes in the staff way, through the kitchen (like the waiter), and leaves the same way
  function door() {
    const w = wingById('kitchen');
    if (!w) return [60, 54];
    const d = doorway(w, 4);
    return [d.x, d.z];
  }

  const me = people.add({
    id: 'courier',
    name: 'Marco',
    emoji: '🛵',
    color: '#1aa37a',
    model: buildCourier,
    keep: (c) => [c.food],
    from: door,
    speed: 19, // he's on the clock
    size: 0.96,
    follow: () => job?.phase === 'hand' && !job.done,
    animate: animateMarco,
    tick: watchForDave,
    tip: () => (job?.phase === 'hand' && !job.done ? 'click to take your order' : 'GrubGrab, on the clock'),
    onClick: () => job?.phase === 'hand' && take(false),
    onHit(kind) {
      if (!job || job.done) return void me.say(kind === 'shot' ? 'I just deliver the food, man! 😵' : 'HEY. One star. ⭐', 2.5);
      me.say(kind === 'shot' ? 'Not the kebab! 😵' : 'HEY. Here, take it. One star. ⭐', 2.5);
      take(false, true);
    },
    onGone() {
      // an event took you off before he got there: it's left with the concierge (you get it anyway)
      if (job && !job.done) {
        job.done = true;
        job.onArrive?.({ x: innerWidth / 2, y: innerHeight * 0.3 });
      }
      job = null;
    },
  });

  // Dave reaches out as Marco walks past him
  function watchForDave() {
    if (!job || job.phase !== 'in' || !job.steal || job.stolen) return;
    if (!dave.beside?.()) return;
    if (me.root.position.distanceTo(dave.where()) > EYE_H * 1.6) return;
    job.stolen = true;
    if (me.model?.food) me.model.food.visible = false;
    dave.snatch(job.foodName);
  }

  function handOver() {
    if (!job) return;
    job.phase = 'hand';
    if (job.stolen) {
      job.done = true;
      me.say('Uh… your friend took it. 🤷 No refunds.', 3.5);
      job.onStolen?.();
      return setTimeout(() => me.leave(() => (job = null)), 3000);
    }
    me.ask(`GrubGrab! One ${job.foodName} for you 🛵`, [
      { label: 'Take it 🙏', act: () => take(false) },
      { label: 'Take it, and tip him $5 💵', act: () => take(true) },
    ], {
      secs: 20,
      onTimeout: () => {
        me.say("I'll just… leave it here. 🛵", 3);
        take(false, true);
      },
    });
  }

  function take(tipped, quiet = false) {
    if (!job || job.done) return;
    job.done = true;
    const from = me.screen(0.3);
    if (me.model?.food) me.model.food.visible = false;
    if (tipped) me.say(tip(5, () => me.world(0.9)) ? pick(['You legend 🙏', 'Five stars for you too ⭐', 'Tell your friends. Not Dave.']) : 'No chips? Exposure works too 😅', 3);
    else if (!quiet) me.say(pick(['Enjoy! 🛵', 'Rate me five stars 🙏', "Careful, it's hot."]), 2.6);
    job.onArrive?.(from.behind ? { x: innerWidth / 2, y: innerHeight * 0.4 } : from);
    setTimeout(() => me.leave(() => (job = null)), 1800);
  }

  /**
   * Walk the order over. onArrive(point) when he hands it over; onStolen() if Dave takes it.
   * Returns false if he can't (another delivery is on the way).
   */
  function deliver({ foodName, onArrive, onStolen }) {
    if (job) return false;
    job = { foodName, onArrive, onStolen, steal: !!dave.beside?.() && Math.random() < 0.5, stolen: false, phase: 'in', done: false };
    me.come(handOver);
    if (me.model?.food) me.model.food.visible = true;
    return true;
  }

  // walk cycle (same stride as Dave, fewer beers); hand-over: arm out towards you, or a shrug
  function animateMarco(c, dt, t, { walking }) {
    if (walking) walkT += dt;
    const stride = walking ? Math.sin(walkT * 8) * 0.5 : 0;
    c.legs[0].rotation.x = stride;
    c.legs[1].rotation.x = -stride;
    c.body.position.y = walking ? Math.abs(Math.sin(walkT * 8)) * 0.08 : Math.sin(t * 2) * 0.015;
    c.head.rotation.set(0, walking ? 0 : Math.sin(t * 0.7) * 0.2, 0);
    if (job?.phase === 'hand' && !walking) {
      if (job.stolen) {
        c.armR.g.rotation.set(-0.3, 0, 1.2);
        c.armL.g.rotation.set(-0.3, 0, -1.2);
      } else {
        c.armR.g.rotation.set(job.done ? -0.35 : -1.3, 0, 0);
        c.armL.g.rotation.set(0, 0, -0.1);
      }
    } else {
      c.armR.g.rotation.set(-0.35, 0, 0.1); // carrying the bag
      c.armL.g.rotation.set(-stride * 0.6, 0, -0.1);
    }
  }

  // console: Marco brings you a (free, imaginary) kebab, wherever you are
  (window.casino ??= {}).courier = () =>
    deliver({
      foodName: 'kebab',
      onArrive: () => toast('🥙 Kebab delivered! (A free one. From the console. Nobody tell GrubGrab.)'),
      onStolen: () => toast('🍺 Dave ate your kebab. Marco shrugs and leaves.'),
    })
      ? '🛵 Marco is on his way.'
      : '🛵 Marco is already out on a delivery.';

  return { deliver, busy: () => !!job };
}
