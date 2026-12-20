// 🧩 Fewer draw calls: a model made of lots of little meshes (a hand: thirty knuckles; the map: a
// whole casino of slot banks and tables) becomes a handful of meshes, one per kind of material.
// Every little part still moves: each one is a bone of the merged mesh (it's skinned, one bone per
// vertex), so the code that turns a finger or spins the roulette wheel on the map doesn't know
// anything happened. The parts stay where they were in the scene graph, invisible, as the bones.
//
// What it leaves alone: parts that are hidden right now (they get switched on later), anything in
// `keep`, custom shaders, and anything else it can't be sure about.

import * as THREE from 'three';

// what a part becomes once it's merged: nothing to draw (and nothing to upload)
const EMPTY = new THREE.BufferGeometry();
const NOTHING = new THREE.MeshBasicMaterial({ visible: false });
const BUILT_IN = (m) => m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
const MAPS = ['normalMap', 'emissiveMap', 'alphaMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'lightMap', 'specularMap', 'envMap', 'displacementMap'];
const plainOnBeforeRender = THREE.Object3D.prototype.onBeforeRender;
const plainOnBeforeCompile = THREE.Material.prototype.onBeforeCompile;
const q = (v, step) => Math.round(v / step) * step;

/** Can this mesh be merged at all? */
function mergeable(o) {
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.geometry === EMPTY) return false;
  const m = o.material;
  if (!m || Array.isArray(m) || m.visible === false || !BUILT_IN(m) || m.onBeforeCompile !== plainOnBeforeCompile) return false;
  if (o.onBeforeRender !== plainOnBeforeRender || o.morphTargetInfluences) return false;
  const g = o.geometry;
  const pos = g.attributes.position;
  if (!pos || pos.itemSize !== 3 || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  if (Object.keys(g.morphAttributes).length) return false;
  return true;
}

/** A plain material: its colour can ride along in the vertices, so parts of every colour share one. */
function plain(m) {
  if (m.isMeshPhysicalMaterial || m.vertexColors) return false;
  return !MAPS.some((k) => m[k]);
}

function signature(o, coarse) {
  const m = o.material;
  const live = !!m.userData.live;
  const flags = `${o.castShadow ? 'c' : ''}${o.receiveShadow ? 'r' : ''}|${o.renderOrder}|${live ? 'L' : ''}`;
  if (!plain(m)) return `u${m.uuid}|${flags}`;
  // (coarse: a tiny diorama, where nobody can tell 0.4 from 0.45 rough)
  const rough = m.roughness === undefined ? '' : q(m.roughness, coarse ? 0.25 : 0.05).toFixed(2);
  const metal = m.metalness === undefined ? '' : q(m.metalness, coarse ? 0.5 : 0.05).toFixed(2);
  return [
    m.type,
    m.map?.uuid ?? '',
    rough,
    metal,
    m.side,
    m.transparent,
    live ? '' : m.opacity,
    m.blending,
    m.depthWrite,
    m.depthTest,
    m.alphaTest,
    m.fog,
    m.flatShading,
    m.toneMapped,
    m.emissive?.getHex() ?? '',
    m.emissiveIntensity ?? '',
    m.envMapIntensity ?? '',
    m.wireframe,
    m.polygonOffset,
    flags,
  ].join('|');
}

const _m = new THREE.Matrix4();
const _n = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * Merge every part of `root` it can into one skinned mesh per kind of material (children of root).
 * keep: a Set of objects to leave alone (with everything under them). coarse: round materials off
 * harder (fewer meshes). Returns { meshes, skeleton, sync() }: sync() copies the colour and opacity
 * of "live" materials (userData.live: their colour changes as it plays) into the merged mesh;
 * call it each frame before it's drawn.
 */
export function rig(root, { keep = null, coarse = false } = {}) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const walk = (o) => {
    if (!o.visible || keep?.has(o)) return;
    if (mergeable(o)) {
      const k = signature(o, coarse);
      let b = buckets.get(k);
      if (!b) buckets.set(k, (b = { parts: [], plain: plain(o.material), live: !!o.material.userData.live }));
      b.parts.push(o);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);

  const bones = [];
  const boneOf = new Map();
  for (const b of buckets.values()) for (const o of b.parts) if (!boneOf.has(o)) boneOf.set(o, bones.push(o) - 1);
  const handle = { meshes: [], skeleton: null, sync() {} };
  if (!bones.length) return handle;

  const lives = [];
  const made = [];
  for (const b of buckets.values()) {
    const first = b.parts[0];
    const size = b.live ? 4 : 3;
    // count first, then fill
    let nv = 0;
    let ni = 0;
    for (const o of b.parts) {
      const g = o.geometry;
      nv += g.attributes.position.count;
      ni += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const col = b.plain ? new Float32Array(nv * size) : null;
    const si = new Uint16Array(nv * 4);
    const sw = new Float32Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v0 = 0;
    let i0 = 0;
    for (const o of b.parts) {
      let g = o.geometry;
      if (!g.attributes.normal) {
        g = g.clone();
        g.computeVertexNormals();
      }
      _m.multiplyMatrices(toRoot, o.matrixWorld);
      _n.getNormalMatrix(_m);
      const flip = _m.determinant() < 0;
      const P = g.attributes.position;
      const N = g.attributes.normal;
      const U = g.attributes.uv;
      const n = P.count;
      const bone = boneOf.get(o);
      for (let i = 0; i < n; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(_m).toArray(pos, (v0 + i) * 3);
        _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize().toArray(nor, (v0 + i) * 3);
        if (U) {
          uv[(v0 + i) * 2] = U.getX(i);
          uv[(v0 + i) * 2 + 1] = U.getY(i);
        }
        si[(v0 + i) * 4] = bone;
        sw[(v0 + i) * 4] = 1;
      }
      if (col) {
        const m = o.material;
        _c.copy(m.color);
        for (let i = 0; i < n; i++) {
          const k = (v0 + i) * size;
          col[k] = _c.r;
          col[k + 1] = _c.g;
          col[k + 2] = _c.b;
          if (size === 4) col[k + 3] = m.opacity;
        }
        if (b.live) lives.push({ m, at: v0 * 4, n, r: _c.r, g: _c.g, b: _c.b, a: m.opacity, col: null });
      }
      // the triangles (mirrored parts get theirs turned round, or they'd be inside out)
      const I = g.index;
      const tri = I ? I.count : n;
      for (let t = 0; t < tri; t += 3) {
        const a = I ? I.getX(t) : t;
        const c1 = I ? I.getX(t + 1) : t + 1;
        const c2 = I ? I.getX(t + 2) : t + 2;
        idx[i0 + t] = v0 + a;
        idx[i0 + t + 1] = v0 + (flip ? c2 : c1);
        idx[i0 + t + 2] = v0 + (flip ? c1 : c2);
      }
      if (g !== o.geometry) g.dispose();
      v0 += n;
      i0 += tri;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, size));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = first.material.clone();
    if (b.plain) {
      mat.color.set(0xffffff);
      mat.vertexColors = true;
      if (b.live) mat.opacity = 1; // (each part's own is in its vertices)
    }
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.name = 'baked';
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    mesh.frustumCulled = false; // (it's spread over the whole model, and the parts move)
    mesh.layers.mask = first.layers.mask;
    if (b.live) for (const l of lives) if (!l.col) l.col = geo.attributes.color;
    made.push(mesh);
  }

  // the parts become the bones: nothing to draw any more, but every one still moves its bit
  for (const o of bones) {
    o.geometry = EMPTY;
    o.material = NOTHING;
  }
  const skeleton = new THREE.Skeleton(bones);
  for (const mesh of made) {
    root.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton, mesh.matrixWorld);
  }
  handle.meshes = made;
  handle.skeleton = skeleton;
  if (lives.length) {
    handle.sync = () => {
      for (const l of lives) {
        const { m } = l;
        _c.copy(m.color);
        if (_c.r === l.r && _c.g === l.g && _c.b === l.b && m.opacity === l.a) continue;
        l.r = _c.r;
        l.g = _c.g;
        l.b = _c.b;
        l.a = m.opacity;
        const a = l.col.array;
        for (let i = 0, k = l.at; i < l.n; i++, k += 4) {
          a[k] = l.r;
          a[k + 1] = l.g;
          a[k + 2] = l.b;
          a[k + 3] = l.a;
        }
        l.col.needsUpdate = true;
      }
    };
  }
  root.userData.rig = handle;
  return handle;
}

/** Throw away what rig() made under root (its meshes go with the usual disposing; this is the bones' texture). */
export function unrig(root) {
  root?.traverse((o) => o.userData.rig?.skeleton?.dispose());
}
