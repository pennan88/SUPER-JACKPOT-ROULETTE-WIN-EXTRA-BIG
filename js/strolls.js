// 🚶 How the guests on their rounds get about without walking through anybody (floorplan.js ROUNDS;
// crowd3d.js dresses them and moves their legs). Just numbers, no three.js: check-strolls.mjs walks
// them round for an hour or two and looks for bumps.
//
// It's a pavement: everybody keeps to their own right, so two going opposite ways pass with an arm's
// length to spare. Catch somebody up and you slow down behind them. Where two rounds cross, one lets
// the other by. And nobody takes a step that'd put them inside somebody else, whatever they had
// planned: two who really are in each other's way stand there a moment, then one remembers
// something they forgot and turns round. (They all step aside for you, and for the waiter.)

export const KEEP_RIGHT = 2.2; // how far to their own right of the line they walk
export const APART = 2.7; // nobody's middle ever comes nearer to anybody else's than this
const ROOM = 11; // they've seen you coming from here…
const ASIDE = 4.5; // …and this is how far over they'll go
const BODY = 1.6; // the room somebody needs to stand in
const TIGHT = 1.2; // …and the least they'll squeeze by with
const SIDLE = 14; // how fast they step aside (units a second)
const HURRY = 36; // …and as fast as anybody ever moves, all told
const AHEAD = 3; // seconds they look ahead
const PATIENCE = 3.5; // seconds they'll stand there before they turn round

export const STRIDE = 13; // hall units a second: in no hurry, it's a casino
export const WALKERS = [
  [0, 0.05, 1, 0], [0, 0.3, -1, 7], [0, 0.55, 1, 6], [0, 0.8, -1, 5],
  [1, 0.1, -1, 11], [1, 0.45, 1, 3], [1, 0.75, -1, 2],
  [2, 0.05, 1, 1], [2, 0.12, 1, 4], [2, 0.6, -1, 10],
  [3, 0.2, 1, 9], [4, 0.6, 1, 8],
]; // [which round, how far round it they start, which way, who (crowd3d.js GUESTS)]

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * The lane down the right-hand side of a round, walked the way its points go: the same loop moved
 * `off` over, its corners cut (nobody turns on the spot). → { pts, cum, len }
 */
export function lane(round, off = KEEP_RIGHT, corner = 5) {
  const n = round.length;
  const dir = round.map((p, i) => {
    const q = round[(i + 1) % n];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
  });
  // each corner, moved over (your right, walking (dx, dz), is (-dz, dx))
  const at = round.map((p, i) => {
    const a = dir[(i + n - 1) % n];
    const b = dir[i];
    const k = off / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] - (a[1] + b[1]) * k, p[1] + (a[0] + b[0]) * k];
  });
  const pts = [];
  at.forEach((p, i) => {
    const o = at[(i + n - 1) % n];
    const q = at[(i + 1) % n];
    const la = Math.hypot(o[0] - p[0], o[1] - p[1]);
    const lb = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const c = Math.min(corner, la / 3, lb / 3);
    const A = [p[0] + ((o[0] - p[0]) / la) * c, p[1] + ((o[1] - p[1]) / la) * c];
    const B = [p[0] + ((q[0] - p[0]) / lb) * c, p[1] + ((q[1] - p[1]) / lb) * c];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      pts.push([u * A[0] + v * p[0] + w * B[0], u * A[1] + v * p[1] + w * B[1]]);
    }
  });
  const cum = [0];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  });
  return { pts, cum, len: cum[pts.length] };
}

/** Where u units along a lane is, and which way it's going there: → out [x, z, dx, dz]. */
export function along({ pts, cum, len }, u, out = []) {
  u = ((u % len) + len) % len;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (cum[m] <= u) lo = m;
    else hi = m - 1;
  }
  const p = pts[lo];
  const q = pts[(lo + 1) % pts.length];
  const L = cum[lo + 1] - cum[lo] || 1;
  const k = (u - cum[lo]) / L;
  out[0] = p[0] + (q[0] - p[0]) * k;
  out[1] = p[1] + (q[1] - p[1]) * k;
  out[2] = (q[0] - p[0]) / L;
  out[3] = (q[1] - p[1]) / L;
  return out;
}

/** The spot on a lane nearest (x, z): how far along it. */
function nearest(l, x, z) {
  let best = Infinity;
  let at = 0;
  l.pts.forEach((p, i) => {
    const q = l.pts[(i + 1) % l.pts.length];
    const L = l.cum[i + 1] - l.cum[i] || 1;
    const [dx, dz] = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    const k = clamp((x - p[0]) * dx + (z - p[1]) * dz, 0, L);
    const d = Math.hypot(p[0] + dx * k - x, p[1] + dz * k - z);
    if (d < best) [best, at] = [d, l.cum[i] + k];
  });
  return at;
}

/**
 * Everybody who's on a round.
 * @param rounds [[[x, z], …], …] the lines they walk (back to the start)
 * @param you()  { x, z }: they step over to whichever side you aren't
 * @param clear(x, z) how far that spot is from the furniture (anything past 2 or so is plenty)
 * @param movers () => [{ x, z }, …] others who don't look where they're going (the waiter)
 */
export function makeStrolls({ rounds, you, clear = () => 99, movers = () => [] }) {
  // (each round both ways: [the way its points go, the other way])
  const lanes = rounds.map((r) => [lane(r), lane([...r].reverse())]);
  const list = [];
  const seen = new Map(); // a mover → where they were, and how fast they're going
  const [A, B] = [[], []];

  const place = (w) => {
    along(w.lane, w.u, w.on);
    const [x, z, dx, dz] = w.on;
    // (side: to their left of the lane)
    w.x = x + dz * w.side;
    w.z = z - dx * w.side;
  };

  /** The first moment (seconds) a and b would be too close, both walking on at these speeds. (Infinity: never) */
  function meet(a, va, b, vb, need = APART + 0.7) {
    for (let t = 0.25; t <= AHEAD; t += 0.25) {
      const p = along(a.lane, a.u + va * t, A);
      const px = p[0] + p[3] * a.side;
      const pz = p[1] - p[2] * a.side;
      const q = along(b.lane, b.u + vb * t, B);
      if (Math.hypot(px - q[0] - q[3] * b.side, pz - q[1] + q[2] * b.side) < need) return t;
    }
    return Infinity;
  }

  // how fast to go, given everybody else: 0 (wait) … 1
  function mind(w, i) {
    let go = 1;
    const [, , fx, fz] = w.on;
    for (let j = 0; j < list.length; j++) {
      const o = list[j];
      if (o === w) continue;
      const qx = o.x - w.x;
      const qz = o.z - w.z;
      const d = Math.hypot(qx, qz);
      if (d > 48) continue;
      const vo = o.v * o.go;
      const ahead = qx * fx + qz * fz;
      const over = Math.abs(qx * fz - qz * fx);
      if (fx * o.on[2] + fz * o.on[3] > 0.5 && over < APART + 0.8) {
        // going my way: whoever's behind keeps behind
        if (ahead > 0) go = Math.min(go, clamp((vo + (d - 6) * 1.2) / w.v, 0, 1));
        continue;
      }
      const t = meet(w, w.v, o, vo);
      if (t === Infinity) continue;
      if (j < i) {
        // theirs to go first: wait here, unless here's just where they're coming through
        if (meet(w, 0, o, o.v) === Infinity || t <= 0.5) go = 0;
      } else if (t <= 0.5) go = 0;
    }
    return go;
  }

  // turn round, onto the other side of the round (if there's nobody just there)
  function turnBack(w) {
    const l = lanes[w.round][1 - w.dir];
    const u = nearest(l, w.x, w.z);
    const p = along(l, u, A);
    for (const o of list) if (o !== w && Math.hypot(o.x - p[0], o.z - p[1]) < APART + 2) return false;
    const { x, z } = w;
    w.lane = l;
    w.dir = 1 - w.dir;
    w.u = u;
    w.side = (x - p[0]) * p[3] - (z - p[1]) * p[2];
    place(w);
    return true;
  }

  // would standing at (x, z) be on top of somebody, or in the furniture (and more so than now)?
  const bump = (w, x, z) => {
    if (Math.abs(w.side) > 0.05) {
      const c = clear(x, z);
      if (c < TIGHT && c < clear(w.x, w.z)) return true;
    }
    const on = (o) => {
      const d = Math.hypot(x - o.x, z - o.z);
      return d < APART && d < Math.hypot(w.x - o.x, w.z - o.z);
    };
    return on(you()) || list.some((o) => o !== w && on(o)); // (nor into you)
  };

  // where to step to (how far to the left of the lane) for somebody coming by `across` to the left of it:
  // the least of a sidestep that leaves room for them, where there's floor to stand on, and not by
  // crossing right in front of them if it can be helped
  const step = (w, across) => {
    let best = -Infinity;
    let to = w.side;
    for (let s = -5; s <= 5; s += 0.5) {
      let ok = true;
      for (let on = 0; ok && on <= 9; on += 3) {
        const p = along(w.lane, w.u + on, A);
        ok = clear(p[0] + p[3] * s, p[1] - p[2] * s) >= BODY;
      }
      if (!ok) continue;
      const room = Math.min(Math.abs(s - across), ASIDE);
      const crossing = Math.abs(w.side - across) > 0.4 && (s - across) * (w.side - across) < 0;
      const score = room * 2 - Math.abs(s - w.side) * 0.3 - (crossing ? 3 : 0);
      if (score > best) [best, to] = [score, s];
    }
    return to;
  };

  function walk(w, i, dt, p, others) {
    const [x0, z0, fx, fz] = w.on;
    const [lx, lz] = [fz, -fx]; // what's to their left
    const look = w.look; // (where to step is thought about every tenth of a second: mind())
    w.look = false;
    let want = 0;
    let pace = 1;
    // you, coming: they step over to whichever side you aren't, and slow down till you're by
    const [ox, oz] = [p.x - x0, p.z - z0];
    const ahead = ox * fx + oz * fz;
    const across = ox * lx + oz * lz;
    const d = Math.hypot(ox, oz);
    if (d < ROOM * 1.6 && ahead > -4 && Math.abs(across) < ROOM * 0.75) {
      want = look || w.to == null ? step(w, across) : w.to;
      // (stood right in their way, they wait till they've got round you)
      pace = d < 5.5 && ahead > 0 && Math.abs(across - w.side) < 3.4 ? 0 : 0.6;
    } else {
      // the waiter, who's got a tray to look at: out of his way in good time, too
      for (const o of others) {
        const [qx, qz] = [o.x - w.x, o.z - w.z];
        if (qx * qx + qz * qz > 80 * 80) continue;
        const [vx, vz] = [o.vx - fx * w.v * w.pace, o.vz - fz * w.v * w.pace];
        const t = clamp(-(qx * vx + qz * vz) / (vx * vx + vz * vz || 1), 0, 2.4);
        const [ex, ez] = [qx + vx * t, qz + vz * t];
        if (Math.hypot(ex, ez) > ASIDE) continue;
        const a = ex * lx + ez * lz; // (how far to their left he'll be as he goes by)
        want = look || w.to == null ? step(w, w.side + a) : w.to;
        if (t < 0.6 && Math.abs(ex * fx + ez * fz) < 4) pace = 0.5;
      }
    }
    if (w.halt) pace = 0; // (something to look at: gaze.js. They'll be off again in a moment)
    w.to = pace < 1 || want ? want : null;
    w.pace += (Math.min(pace, w.go) - w.pace) * Math.min(1, dt * 5);
    if (w.pace < 0.01 && !Math.min(pace, w.go)) w.pace = 0;

    // a step: along and over, or just the one, or neither (somebody's stood there)
    const u = w.u + w.v * w.pace * dt;
    const side = w.side + clamp((want - w.side) * Math.min(1, dt * 3.2), -SIDLE * dt, SIDLE * dt);
    const at = (uu, s) => {
      const q = along(w.lane, uu, A);
      return [q[0] + q[3] * s, q[1] - q[2] * s];
    };
    if (!bump(w, ...at(u, side))) [w.u, w.side] = [u, side];
    else if (!bump(w, ...at(w.u, side))) (w.side = side), (w.pace *= 0.5);
    else if (!bump(w, ...at(u, w.side))) w.u = u;
    else w.pace *= 0.5;
    const [wx, wz] = [w.x, w.z];
    place(w);
    // (stepped well over to one side as the lane turns a corner, that side has a long way round to go: it
    // takes them a moment, not a jump)
    const far = Math.hypot(w.x - wx, w.z - wz);
    const most = HURRY * dt;
    if (far > most) (w.x = wx + ((w.x - wx) * most) / far), (w.z = wz + ((w.z - wz) * most) / far);

    // stood about long enough: they've forgotten something
    w.wait = w.pace < 0.12 && !w.halt ? w.wait + dt : 0;
    if (w.wait > PATIENCE + (i % 4) * 0.6) w.wait = turnBack(w) ? 0 : PATIENCE - 0.5;
  }

  return {
    list,
    lanes,
    /** Where somebody starting `u` (0 … 1) round a round would be: [x, z]. way: 1 as its points go, -1 the other way */
    start: (round, u, way) => {
      const l = lanes[round][way > 0 ? 0 : 1];
      return along(l, u * l.len, []).slice(0, 2);
    },
    /** Off they go. null: somebody's just there. v: units a second */
    add(round, u, way, v) {
      const dir = way > 0 ? 0 : 1;
      const l = lanes[round][dir];
      const w = { round, dir, lane: l, u: u * l.len, v, side: 0, go: 1, pace: 1, wait: 0, halt: false, think: Math.random() * 0.1, on: [], x: 0, z: 0 };
      place(w);
      if (list.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < APART * 2)) return null;
      list.push(w);
      return w;
    },
    update(dt) {
      if (!(dt > 0)) return;
      const p = you();
      const others = movers();
      for (const m of others) {
        const was = seen.get(m.key ?? m);
        const k = Math.min(1, dt * 8);
        // (popping up somewhere else isn't walking there)
        const jump = !was || Math.hypot(m.x - was.x, m.z - was.z) > 12;
        const vx = jump ? 0 : was.vx + ((m.x - was.x) / dt - was.vx) * k;
        const vz = jump ? 0 : was.vz + ((m.z - was.z) / dt - was.vz) * k;
        Object.assign(m, { vx, vz });
        seen.set(m.key ?? m, { x: m.x, z: m.z, vx, vz });
      }
      list.forEach((w, i) => {
        if ((w.think -= dt) <= 0) {
          w.think = 0.1;
          w.go = w.halt ? 0 : mind(w, i);
          w.look = true;
        }
        walk(w, i, dt, p, others);
      });
    },
  };
}
