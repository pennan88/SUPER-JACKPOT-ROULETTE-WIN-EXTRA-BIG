// 📷 The casino's photographs: the scans its carpet, wood and stone are made of (assets/textures) and
// the light it all stands in (assets/env, an HDRI). index.html runs this on its own, before the rest
// of the game: they come down and get decoded (off the main thread) while the browser's still busy
// fetching the other files, so they're in by the time decor3d.js wants them and nobody waits.
// Nothing's imported up here on purpose (three only on the side): this has to start first.

const ASSETS = new URL('../assets/', import.meta.url);
const SCANS = ['carpet', 'damask', 'velvet', 'panels', 'walnut', 'limestone', 'stone', 'leather', 'planks', 'brick', 'concrete'];
const PLAIN = ['damask', 'stone']; // (just a colour: they've another scan's bumps and shine)
const LAID = ['subway', 'quarry']; // (the kitchen's tiles: ours, not photographs: scripts/make-kitchen-tiles.mjs)

const get = (path) => fetch(new URL(path, ASSETS)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${path}: ${r.status}`))));

/** file → a promise of its bitmap, flipped already (null: it never came, the old painting stays). */
export const bitmaps = new Map();
const all = (list, ext) => list.flatMap((s) => (PLAIN.includes(s) ? [s] : [s, s + '_n', s + '_orm']).map((f) => f + ext));
for (const f of [...all(SCANS, '.webp'), ...all(LAID, '.png')])
  bitmaps.set(
    f,
    get(`textures/${f}`)
      .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
      .catch((e) => (console.warn('scans: no scan, the painting stays', e?.message ?? e), null))
  );

/** The HDRI as a texture, unpacked and ready to light (null: it never came, the studio light stays). */
export const hdri = Promise.all([get('env/casino.hdr'), import('three/addons/loaders/RGBELoader.js')])
  .then(async ([b, { RGBELoader }]) => {
    const url = URL.createObjectURL(b);
    try {
      return await new RGBELoader().loadAsync(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  })
  .catch((e) => (console.warn('scans: no HDRI, the studio light stays', e?.message ?? e), null));
