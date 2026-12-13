import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export function decode(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_, entity) => {
    if (entity[0] === '#') return String.fromCodePoint(entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
    return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[entity.toLowerCase()];
  });
}

export function collect(html) {
  const stack = [];
  const clips = new Map();
  let buttons = 0;
  const output = html.replace(/<\/?div\b[^>]*>|<button\b[^>]*>/gi, tag => {
    if (/^<\/div/i.test(tag)) { stack.pop(); return tag; }
    if (/^<div/i.test(tag)) {
      const role = tag.match(/class="[^"]*\brole-([AB])\b/);
      stack.push(role?.[1] || stack.at(-1) || 'A');
      return tag;
    }
    if (!/class="[^"]*\bspeak\b/.test(tag)) return tag;
    const raw = tag.match(/\bdata-say="([^"]*)"/);
    if (!raw) throw new Error('Audio button has no data-say text');
    const text = decode(raw[1]).trim();
    if (!text) throw new Error('Empty audio text');
    const role = stack.at(-1) || 'A';
    const id = createHash('sha256').update(JSON.stringify([role, text])).digest('hex').slice(0, 24);
    clips.set(id, { id, text, role, file: `audio/${id}.mp3` });
    buttons++;
    return tag.replace(/\sdata-audio="[^"]*"/g, '').replace(/>$/, ` data-audio="audio/${id}.mp3">`);
  });
  if (!buttons) throw new Error('No audio buttons found');
  return { html: output, manifest: { version: 1, buttons, clips: [...clips.values()] } };
}

export async function build() {
  const source = await readFile('index.html', 'utf8');
  const result = collect(source);
  await mkdir('_site/audio', { recursive: true });
  await writeFile('_site/index.html', result.html);
  await writeFile('_site/audio/manifest.json', JSON.stringify(result.manifest, null, 2));
  await copyFile('audio-player.js', '_site/audio-player.js');
  await writeFile('_site/.nojekyll', '');
  console.log(`${result.manifest.buttons} buttons → ${result.manifest.clips.length} unique text/voice MP3 clips`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
