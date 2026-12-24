// 📺 The big screen in the VIP lounge: it rolls down over the bar's shelves for a bottle party (vip.js), and
// up again after. On it: what's playing and lights that go with the beat, or your YouTube video.
//
// The video's a real one, in the room: YouTube's player lies BEHIND the casino's canvas, turned and
// squashed every frame to exactly where the screen is, and the screen itself is drawn as a hole in the
// canvas (nothing at all, see-through). So the dancers, their bottles and the lights are in front of it,
// as they should be, and there's never a window on top of the game.
import * as THREE from 'three';
import { overHooks, here } from './world.js';

const W = 23.4;
const H = (W * 9) / 16;
const PX = 1280; // how big the page thinks the player is
const PY = 720;
const OVER = 0.004; // the video's a hair bigger than its hole: no crack of light round the edge

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// (what's rolled down so far is the top of the picture: uDown)
const FRAG = `
uniform sampler2D uText; uniform float uDown, uHole, uBeat, uHue, uWarn; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  if (uHole > 0.5) { gl_FragColor = vec4(0.0); return; }
  vec2 p = vec2(vUv.x, 1.0 - (1.0 - vUv.y) * uDown);
  float n = floor(uBeat), f = fract(uBeat), k = exp(-f * 4.0);
  vec3 a = hue(uHue + p.x * 0.18), c = mix(vec3(0.03, 0.01, 0.05), a * 0.16, p.y * (0.5 + 0.5 * k));
  // rings out from the middle, one a beat
  float d = length((p - vec2(0.5, 0.58)) * vec2(1.78, 1.0));
  c += a * 0.22 * (1.0 - smoothstep(0.0, 0.05, abs(d - f * 1.2))) * (1.0 - f) * (1.0 - uWarn);
  // the bars along the bottom
  float col = floor(p.x * 32.0), h = mix(hash(vec2(col, n)), hash(vec2(col, n + 1.0)), f);
  h = (0.05 + 0.3 * h * (0.45 + 0.55 * k)) * (1.0 - 0.85 * uWarn);
  float cell = step(0.14, fract(p.x * 32.0)) * step(0.2, fract(p.y * 40.0));
  c += cell * step(p.y, h) * mix(a, vec3(1.0), p.y * 1.4) * 0.85;
  vec4 t = texture2D(uText, p);
  c = mix(c * (1.0 - 0.55 * t.a), t.rgb / max(t.a, 0.001), t.a);
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * @param wheel  the hall (renderer, camera)
 * @param parent what it hangs in (the lounge, vip.js), `at`: the middle of its top edge in there. It faces -z
 */
export function createVipScreen({ wheel, parent, at, gold }) {
  const g = new THREE.Group();
  g.position.copy(at);
  parent.add(g);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.premultiplyAlpha = true;
  const u = { uText: { value: tex }, uDown: { value: 1 }, uHole: { value: 0 }, uBeat: { value: 0 }, uHue: { value: 0.9 }, uWarn: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, blending: THREE.NoBlending, toneMapped: false });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(0, -H / 2, 0).rotateY(Math.PI), mat);
  // its black edge, the brass it rolls out of, and the bar that keeps it straight
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, H + 0.35).translate(0, -H / 2, 0).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0x050308 }));
  cloth.position.z = 0.06;
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, W + 1.4, 16).rotateZ(Math.PI / 2), gold);
  roller.position.y = 0.3;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, W + 1, 10).rotateZ(Math.PI / 2), gold);
  g.add(cloth, sheet, roller, bar);

  // the player's place: under the canvas (style.css puts the canvas over it)
  const layer = document.createElement('div');
  layer.className = 'vip-tube';
  layer.setAttribute('aria-hidden', 'true');
  const host = document.createElement('div');
  host.style.cssText = `width:${PX}px;height:${PY}px`;
  layer.appendChild(host);
  wheel.renderer.domElement.parentElement.prepend(layer);

  let down = 0;
  let want = 0;
  let video = false; // there's a picture to look at
  let shown = false;
  const place = () => {
    const k = Math.max(0.001, down * down * (3 - 2 * down));
    sheet.visible = cloth.visible = bar.visible = down > 0;
    sheet.scale.y = cloth.scale.y = k;
    u.uDown.value = k;
    bar.position.y = -H * k - 0.12;
  };
  place();

  // ---------- 🎯 the video, where the screen is ----------
  const m = new THREE.Matrix4();
  const size = new THREE.Vector2();
  const o = new THREE.Vector4();
  const x = new THREE.Vector4();
  const y = new THREE.Vector4();
  const corners = [0, 1, 2, 3].map(() => new THREE.Vector4());
  const n = (v) => (Math.abs(v) < 1e-9 ? '0' : v.toFixed(9));
  /** Is any of it on your screen? (px, py: how much of the player's width and height) */
  function inView() {
    let l = Infinity;
    let r = -Infinity;
    let b = Infinity;
    let t = -Infinity;
    for (let i = 0; i < 4; i++) {
      const c = corners[i].copy(o).addScaledVector(x, i & 1 ? PX : 0).addScaledVector(y, i & 2 ? PY : 0);
      if (c.w < 0.05) return false; // (it's behind you, or you're stood right under the edge of it)
      l = Math.min(l, c.x / c.w);
      r = Math.max(r, c.x / c.w);
      b = Math.min(b, c.y / c.w);
      t = Math.max(t, c.y / c.w);
    }
    return l < 1 && r > -1 && b < 1 && t > -1;
  }
  function align(renderer, camera) {
    let on = video && down > 0 && !here();
    if (on) {
      // from the player's pixels to yours: its top left corner, a pixel along and a pixel down, seen
      // through the very camera this frame was drawn with
      g.updateWorldMatrix(true, false);
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(g.matrixWorld);
      const w = W * (1 + 2 * OVER);
      const h = H * (1 + 2 * OVER);
      o.set(w / 2, H * OVER, 0, 1).applyMatrix4(m);
      x.set(-w / PX, 0, 0, 0).applyMatrix4(m);
      y.set(0, -h / PY, 0, 0).applyMatrix4(m);
      on = inView();
    }
    if (on) {
      renderer.getSize(size);
      const sx = size.x / 2;
      const sy = size.y / 2;
      const c = (v, z) => `${n((v.x + v.w) * sx)},${n((v.w - v.y) * sy)},${z},${n(v.w)}`;
      host.style.transform = `matrix3d(${c(x, 0)},${c(y, 0)},0,0,1,0,${c(o, 0)})`;
    }
    if (on !== shown) {
      shown = on;
      layer.style.visibility = on ? 'visible' : 'hidden';
    }
  }
  overHooks.push(align);

  return {
    host,
    mesh: sheet,
    get down() {
      return down;
    },
    /** what's drawn, for the check: is the video on it, and where its corners are on the canvas (CSS px) */
    corners() {
      wheel.renderer.getSize(size);
      return shown ? corners.map((c) => [((c.x / c.w + 1) / 2) * size.x, ((1 - c.y / c.w) / 2) * size.y]) : null;
    },
    roll(on) {
      want = on ? 1 : 0;
    },
    /** the video's on (a hole for it to be seen through), or it isn't */
    video(on) {
      if (on === video) return;
      video = on;
      u.uHole.value = on ? 1 : 0;
    },
    /** What it says: a small line, a big one, and a small one under it. warn: something's up */
    say(top, big, under = '', warn = false) {
      u.uWarn.value = warn ? 1 : 0;
      ctx.clearRect(0, 0, 1024, 576);
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 14;
      const line = (s, px, y0, color, weight = 700) => {
        do ctx.font = `${weight} ${px}px Georgia, "Times New Roman", serif`;
        while (ctx.measureText(s).width > 930 && (px -= 3) > 20);
        ctx.fillStyle = color;
        ctx.fillText(s, 512, y0, 960);
      };
      line(top, 34, 130, warn ? '#ff8a7a' : '#f3dca0', 400);
      line(big, 84, 245, '#fff6e0');
      if (under) line(under, 34, 320, '#f3dca0', 400);
      tex.needsUpdate = true;
    },
    warm: () => wheel.renderer.initTexture?.(tex),
    tick(dt, beat) {
      if (down !== want) {
        down = want > down ? Math.min(1, down + dt / 1.8) : Math.max(0, down - dt / 1.8);
        place();
      }
      if (!down) return;
      u.uBeat.value = ((beat % 4096) + 4096) % 4096;
      u.uHue.value = (Math.floor(beat / 4) * 0.13 + 0.88) % 1;
    },
  };
}
