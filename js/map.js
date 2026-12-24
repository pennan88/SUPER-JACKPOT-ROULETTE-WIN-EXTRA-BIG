// 🗺️ MAP, an app on your phone: the whole casino floor in 3D (map3d.js), laid out like the real
// one (floorplan.js), every room off the hall on it. Pick a place, walk there.
// A new room is a place here (and a model in map3d.js); where it is comes from its wing (world.js).

import { CasinoMap } from './map3d.js';
import { wingById } from './world.js';
import { ROULETTE } from './floorplan.js';

export const PLACES = [
  { id: 'roulette', emoji: '🎡', name: 'Roulette', color: '#2de08f', desc: 'Your table. The big wheel. Red or black. Mostly black.' },
  { id: 'slots', emoji: '🐉', name: 'Dragon Rush', color: '#ff2d9a', desc: '7×7 tumbling slots, ×1024 spots. DING DING DING.' },
  { id: 'blackjack', emoji: '🃏', name: 'Blackjack', color: '#3fa9ff', desc: 'Pays 3 to 2. A very smug dealer, and regulars with opinions.' },
  { id: 'pong', emoji: '🍺', name: 'Beer Pong', color: '#ffd23f', desc: 'You against Dave, in the back bar. He has been practising.' },
  { id: 'rodeo', emoji: '🐂', name: "Ol' Payout", color: '#ffa040', desc: 'A mechanical bull welded out of a slot machine. Jump off before it throws you.' },
  { id: 'style', emoji: '👗', name: 'Style', color: '#ff7ac8', desc: 'The boutique, by the way in. You came dressed like that?' },
  { id: 'studio', emoji: '📺', name: 'The Studio', color: '#b04dff', desc: 'Wheel of Misfortune. The producers come and find you.' },
  { id: 'hotel', emoji: '🛎️', name: 'Hotel', color: '#ffc233', desc: "Guests only. You'll get a room eventually, whether you want one or not." },
  { id: 'heist', emoji: '🚫', name: 'Staff Only', color: '#ff3040', desc: 'Dave says he "knows a guy". Wait for his text.' },
  { id: 'kitchen', emoji: '🍽️', name: 'Kitchen', color: '#40e0a0', desc: "Staff only. Run up a tab you can't pay and they'll make an exception." },
];
const byId = (id) => PLACES.find((p) => p.id === id);
// your spot at the roulette table (where 'roulette' walks you back to)
const TABLE = { x: 0, z: ROULETTE.chairs[0][1] - 2 };

/**
 * @param here    () => the room you're in ('roulette' out on the floor, or a room's id: any room,
 *                even one that isn't on the map)
 * @param you     () => you on the floor ({ pos }, hall units)
 * @param route   (id) => the way you'd walk there (hall units), or null if you're there already
 * @param go      (id) => actually go there (put the phone away, walk into the room)
 * @param blocked (id) => why you can't go there right now ('' if you can)
 * @param look    () => your character
 * @param daveMet () => does Dave hang round the roulette table yet?
 */
export function createMap({ sound, toast, here, you = () => null, route = () => null, go, blocked = () => '', look, daveMet }) {
  let map = null; // the diorama: built once, kept
  let view = null;
  let selected = null;
  let walking = false;
  let steps = null; // the footsteps timer

  /** Where you are, for the map: a place's id, or null (somewhere else on the floor). */
  function at() {
    const h = here();
    if (h !== 'roulette') return byId(h) ? h : null;
    const p = you()?.pos;
    return !p || Math.hypot(p.x - TABLE.x, p.z - TABLE.z) < 30 ? 'roulette' : null;
  }

  function build() {
    if (map) return map;
    // where each room is: its archway on the hall's wall, and the way it runs (its wing)
    const places = PLACES.map((p) => {
      const w = wingById(p.id);
      return w ? { ...p, at: w.at, dir: w.dir } : { ...p, spot: [0, ROULETTE.rect[1]] };
    });
    map = new CasinoMap({ places });
    return map;
  }

  function cardHtml() {
    const p = byId(selected);
    const h = at();
    if (!p) {
      const where = h ? byId(h).name : 'the casino floor';
      return `<div class="mp-card mp-idle"><span class="mp-big">📍</span><div><b>You're at ${where}</b><small>Tap a spot on the map, or pick one below. Drag to look around.</small></div></div>`;
    }
    const closed = p.id !== h && blocked(p.id);
    const btn =
      p.id === h
        ? '<button type="button" class="mp-go here" data-go>📍 You\'re here</button>'
        : closed
        ? '<button type="button" class="mp-go soon" data-go>🚧 Closed</button>'
        : `<button type="button" class="mp-go" data-go style="--c:${p.color}">${walking ? 'Walking…' : 'Go ➜'}</button>`;
    return `<div class="mp-card" style="--c:${p.color}"><span class="mp-big">${p.emoji}</span><div><b>${p.name}</b><small>${closed || p.desc}</small></div>${btn}</div>`;
  }

  function listHtml() {
    const h = at();
    return PLACES.map(
      (p) => `<button type="button" class="mp-place${p.id === selected ? ' on' : ''}" data-place="${p.id}" style="--c:${p.color}">
        <span>${p.emoji}</span><small>${p.name}</small>${p.id === h ? '<i>YOU</i>' : ''}
      </button>`
    ).join('');
  }

  function redraw() {
    if (!view) return;
    view.querySelector('.mp-info').innerHTML = cardHtml();
    const list = view.querySelector('.mp-list');
    const x = list.scrollLeft;
    list.innerHTML = listHtml();
    list.scrollLeft = x; // (the row stays where you'd scrolled it)
  }

  function pick(id) {
    if (walking) return;
    selected = selected === id ? null : id;
    map?.select(selected);
    sound.blip(selected ? 1100 : 700, 0.05, 'triangle', 0.07);
    redraw();
    // (and the one you picked slides into view in the row underneath)
    const on = view?.querySelector('.mp-place.on');
    const list = on?.parentElement;
    if (on && list) list.scrollLeft = Math.max(0, on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2);
  }

  function walk() {
    const p = byId(selected);
    if (!p || walking) return;
    if (p.id === at()) return toast(`📍 You're already at ${p.name}.`);
    const why = blocked(p.id);
    if (why) {
      sound.blip(160, 0.2, 'sawtooth', 0.1);
      view.querySelector('.mp-go')?.animate([{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '0' }], { duration: 250 });
      return toast(why);
    }
    const way = route(p.id);
    if (!way) return toast(`📍 You're already at ${p.name}.`);
    walking = true;
    redraw();
    sound.blip(880, 0.06, 'triangle', 0.08);
    sound.blip(1320, 0.08, 'triangle', 0.07, 0.07);
    // footsteps
    steps = setInterval(() => sound.blip(180 + Math.random() * 40, 0.03, 'sine', 0.05), 170);
    map.travel(p.id, way, () => {
      clearInterval(steps);
      if (!walking) return; // (the phone went away mid-walk)
      walking = false;
      const late = blocked(p.id); // the shared wheel may have started while you walked
      if (late) return redraw(), toast(late);
      sound.blip(1568, 0.12, 'sine', 0.09);
      go(p.id);
    });
  }

  return {
    id: 'map',
    label: 'Map',
    emoji: '🗺️',
    dock: true,
    html: (header) => `${header('Club Jackpot', 'casino floor map')}
      <div class="mp-map"><span class="mp-legend">Tap a spot to go there · drag to look around</span></div>
      <div class="mp-info">${cardHtml()}</div>
      <div class="mp-list">${listHtml()}</div>`,
    /** Built while the browser's idle, a piece at a time (the phone asks), then its shaders compiled
     *  and everything drawn once in the background. (Each yield: a moment to breathe.) */
    *warm() {
      const m = build();
      yield* m.building();
      m.setLook(look());
      yield;
      yield m.ready();
    },
    mount(v) {
      view = v;
      selected = null;
      walking = false;
      build().mount(v.querySelector('.mp-map'), {
        here: at,
        you,
        look: look(),
        dave: daveMet(),
        roped: (id) => id !== at() && !!wingById(id)?.gate?.(), // the rope's up across its archway
        onPick: pick,
      });
      sound.blip(520, 0.12, 'sine', 0.06);
      sound.blip(780, 0.16, 'sine', 0.05, 0.12);
    },
    unmount() {
      clearInterval(steps);
      map?.unmount();
      view = null;
      walking = false;
    },
    update: redraw,
    click(t) {
      if (t.dataset.place) pick(t.dataset.place);
      else if (t.dataset.go != null) walk();
      else return false;
      return true;
    },
  };
}
