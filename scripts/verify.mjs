import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { collect } from './build.mjs';

const manifest = JSON.parse(await readFile('_site/audio/manifest.json', 'utf8'));
const html = await readFile('_site/index.html', 'utf8');
const source = await readFile('index.html', 'utf8');
const expected = collect(source);
assert.equal(manifest.buttons, expected.manifest.buttons);
assert.deepEqual(manifest.clips.map(({id, text, role, file}) => ({id, text, role, file})), expected.manifest.clips);
assert.equal(html, expected.html, 'Build must preserve all content except MP3 button paths');
assert.equal((html.match(/data-audio="audio\/[a-f0-9]+\.mp3"/g) || []).length, manifest.buttons);
assert.ok(!/speechSynthesis|SpeechSynthesisUtterance/.test(html));
for (const clip of manifest.clips) {
  assert.ok(['kokoro', 'edge-tts'].includes(clip.engine), 'Every clip must have neural provenance');
  assert.ok((await stat(`_site/${clip.file}`)).size > 1000, clip.file);
}
console.log(`Verified ${manifest.buttons} buttons and ${manifest.clips.length} neural MP3s; all study content retained.`);
