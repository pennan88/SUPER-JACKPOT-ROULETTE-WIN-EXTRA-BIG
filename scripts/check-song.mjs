// Self-check for 📺 the DJ's slip: node scripts/check-song.mjs
// Every kind of YouTube link is read right, and what isn't one is left to be looked for.
import assert from 'node:assert/strict';
import { PRESETS, parseYouTube, searchUrl } from '../js/youtube.js';
import { fold } from '../js/beat.js';

const id = 'dQw4w9WgXcQ';
const yes = [
  [`https://www.youtube.com/watch?v=${id}`, 0],
  [`http://youtube.com/watch?feature=share&v=${id}&t=90`, 90],
  [`www.youtube.com/watch?v=${id}&list=PL123&index=4`, 0],
  [`https://m.youtube.com/watch?v=${id}`, 0],
  [`https://music.youtube.com/watch?v=${id}&si=abc`, 0],
  [`https://youtu.be/${id}?t=1m30s`, 90],
  [`youtu.be/${id}?si=xyz&t=42s`, 42],
  [`https://www.youtube.com/shorts/${id}`, 0],
  [`https://www.youtube.com/embed/${id}?start=15`, 15],
  [`https://www.youtube.com/live/${id}?feature=share`, 0],
  [`https://www.youtube-nocookie.com/embed/${id}`, 0],
  [`  ${id}  `, 0],
];
for (const [s, start] of yes) assert.deepEqual(parseYouTube(s), { id, start }, s);
for (const s of ['', null, undefined, 'sandstorm', 'Thunderstruck', 'Rockafeller', 'daft punk get lucky', 'https://example.com/watch?v=' + id, 'https://youtube.com.example.com/watch?v=' + id, 'https://youtu.be/short', 'https://www.youtube.com/@somebody', 'javascript:alert(1)', '<img src=x>']) assert.equal(parseYouTube(s), null, String(s));
assert.equal(searchUrl('a & b?'), 'https://www.youtube.com/results?search_query=a%20%26%20b%3F');
for (const p of PRESETS) assert(parseYouTube(p.id)?.id === p.id && fold(p.bpm) === p.bpm && p.name && p.by, p.name);
assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
console.log(`📺 ${yes.length} kinds of link read, ${PRESETS.length} songs the DJ knows.`);
