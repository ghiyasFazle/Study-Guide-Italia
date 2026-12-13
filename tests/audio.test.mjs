import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { collect, decode } from '../scripts/build.mjs';

test('extracts nested dialogue roles, decodes entities, deduplicates only identical voice/text', () => {
  const button = '<button class="speak" data-say="Ciao &amp; ciao!">▶</button>';
  const result = collect(`<div>${button}<div class="turn role-B"><div>${button}</div></div>${button}</div>`);
  assert.equal(result.manifest.buttons, 3);
  assert.deepEqual(result.manifest.clips.map(c => [c.role, c.text]), [['A', 'Ciao & ciao!'], ['B', 'Ciao & ciao!']]);
  assert.equal((result.html.match(/data-audio=/g) || []).length, 3);
  assert.equal(decode('L&#39;Italia &#xE8; bella &quot;si&quot;'), 'L\'Italia è bella "si"');
  assert.throws(() => collect('<button class="speak">Listen</button>'), /no data-say/);
});

test('real guide preserves chapter, translation, progress, and role-play controls', async () => {
  const source = await readFile('index.html', 'utf8');
  const result = collect(source);
  assert.equal(result.manifest.buttons, 315);
  for (const marker of ['practice-check', 'translationToggle', 'data-mode="A"', 'data-mode="B"', 'chapterSelect']) {
    assert.equal(result.html.split(marker).length, source.split(marker).length);
  }
  assert.deepEqual(collect(result.html), result, 'Build is idempotent');
});

test('tap plays relative Pages MP3, switching and Stop cancel playback, errors allow retry', async () => {
  class Element {
    constructor(dataset = {}) { this.dataset = dataset; this.attrs = {}; this.events = {}; }
    addEventListener(name, fn) { this.events[name] = fn; }
    setAttribute(k, v) { this.attrs[k] = v; }
    removeAttribute(k) { delete this.attrs[k]; }
  }
  let media;
  class Media extends Element {
    constructor() { super(); media = this; this.pauses = 0; }
    pause() { this.pauses++; }
    load() {}
    play() { this.played = this.src; return Promise.resolve(); }
  }
  const window = new Element();
  const context = { window, Audio: Media, URL, document: { baseURI: 'https://example.github.io/Study-Guide-Italia/' } };
  vm.runInNewContext(await readFile('audio-player.js', 'utf8'), context);
  const a = new Element({ audio: 'audio/a.mp3' });
  const b = new Element({ audio: 'audio/b.mp3' });
  const missing = new Element();
  const stop = new Element();
  const status = {};
  window.ItalianAudio.init([a, b, missing], stop, status);
  a.events.click();
  assert.equal(media.played, 'https://example.github.io/Study-Guide-Italia/audio/a.mp3');
  b.events.click();
  assert.equal(a.attrs['data-playing'], undefined);
  assert.equal(media.played, 'https://example.github.io/Study-Guide-Italia/audio/b.mp3');
  media.events.error();
  assert.match(status.textContent, /gagal/);
  b.events.click();
  media.events.playing();
  assert.match(status.textContent, /neural/);
  stop.events.click();
  assert.equal(b.attrs['data-playing'], undefined);
  assert.match(status.textContent, /dihentikan/);
  missing.events.click();
  assert.match(status.textContent, /belum tersedia/);
});

test('a cancelled play promise cannot overwrite a second tap on the same button', async () => {
  class Element {
    constructor(dataset = {}) { this.dataset = dataset; this.events = {}; }
    addEventListener(name, fn) { this.events[name] = fn; }
    setAttribute() {}
    removeAttribute() {}
  }
  const rejectors = [];
  class Media extends Element {
    pause() {}
    load() {}
    play() { return new Promise((resolve, reject) => rejectors.push(reject)); }
  }
  const window = new Element();
  vm.runInNewContext(await readFile('audio-player.js', 'utf8'), {window, Audio: Media, URL, document: {baseURI: 'https://example.com/'}});
  const button = new Element({audio: 'audio/clip.mp3'});
  const status = {};
  window.ItalianAudio.init([button], new Element(), status);
  button.events.click();
  button.events.click();
  rejectors[0](new Error('Aborted by next tap'));
  await Promise.resolve();
  assert.match(status.textContent, /Memuat/);
});
