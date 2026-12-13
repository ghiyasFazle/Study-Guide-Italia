"""Generate and validate neural MP3s on the GitHub-hosted runner, never in-browser."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / '_site'
CACHE = ROOT / '.audio-cache'
# Bump this when model, voices, speaking speed or encoding changes.
RECIPE = 'kokoro-0.9.4-sara-nicola-0.85-edge-isabella-diego-minus15-v1'
VOICES = {'A': ('if_sara', 'it-IT-IsabellaNeural'), 'B': ('im_nicola', 'it-IT-DiegoNeural')}


def validate(path):
    if not path.is_file() or path.stat().st_size < 1000:
        raise ValueError(f'Missing or empty MP3: {path}')
    result = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                             '-of', 'default=noprint_wrappers=1:nokey=1', str(path)],
                            check=True, capture_output=True, text=True)
    if not 0.15 < float(result.stdout) < 180:
        raise ValueError(f'Invalid duration: {path}')
    subprocess.run(['ffmpeg', '-v', 'error', '-xerror', '-i', str(path), '-f', 'null', '-'],
                   check=True, capture_output=True)


class NeuralGenerator:
    def __init__(self):
        self.pipeline = None
        self.kokoro_unavailable = False

    def kokoro(self, text, voice, output):
        import numpy as np
        import soundfile as sf
        import torch
        from kokoro import KPipeline
        if self.pipeline is None:
            torch.set_num_threads(2)
            self.pipeline = KPipeline(lang_code='i', device='cpu', repo_id='hexgrad/Kokoro-82M')
        chunks = [audio.numpy() if hasattr(audio, 'numpy') else audio
                  for _, _, audio in self.pipeline(text, voice=voice, speed=0.85)
                  if audio is not None]
        if not chunks:
            raise ValueError('Kokoro returned no audio')
        with tempfile.TemporaryDirectory() as folder:
            wav = Path(folder) / 'clip.wav'
            sf.write(wav, np.concatenate(chunks), 24000)
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(wav),
                            '-codec:a', 'libmp3lame', '-b:a', '96k', str(output)], check=True)

    async def generate(self, clip, output):
        primary, fallback = VOICES[clip['role']]
        if not self.kokoro_unavailable:
            try:
                self.kokoro(clip['text'], primary, output)
                validate(output)
                return {'engine': 'kokoro', 'voice': primary}
            except Exception as error:
                # If initialization fails, avoid repeating a failed model download per clip.
                if self.pipeline is None:
                    self.kokoro_unavailable = True
                print(f'Kokoro failed for {clip["id"]}: {error}; trying Edge neural', flush=True)
        import edge_tts
        for attempt in range(3):
            try:
                await asyncio.wait_for(edge_tts.Communicate(clip['text'], fallback, rate='-15%').save(str(output)), timeout=45)
                validate(output)
                return {'engine': 'edge-tts', 'voice': fallback}
            except Exception:
                if attempt == 2:
                    raise
                await asyncio.sleep(2 ** attempt)


async def main():
    manifest_path = SITE / 'audio/manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    CACHE.mkdir(exist_ok=True)
    generator = NeuralGenerator()
    for number, clip in enumerate(manifest['clips'], 1):
        key = hashlib.sha256((RECIPE + clip['id'] + clip['text']).encode()).hexdigest()
        cached = CACHE / f'{key}.mp3'
        metadata = CACHE / f'{key}.json'
        reused = False
        if cached.exists() and metadata.exists():
            try:
                validate(cached)
                provenance = json.loads(metadata.read_text())
                reused = True
            except Exception:
                reused = False
        if not reused:
            # Only promote fully validated files into the persistent cache.
            temporary = CACHE / f'{key}.partial.mp3'
            try:
                provenance = await generator.generate(clip, temporary)
                temporary.replace(cached)
                metadata.write_text(json.dumps(provenance), encoding='utf-8')
            finally:
                temporary.unlink(missing_ok=True)
        shutil.copyfile(cached, SITE / clip['file'])
        clip.update(provenance)
        print(f'{number}/{len(manifest["clips"])} {clip["id"]} {provenance["engine"]} {"cached" if reused else "generated"}', flush=True)
    manifest['recipe'] = RECIPE
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'All {manifest["buttons"]} buttons covered by validated neural MP3s.', flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as summary:
            summary.write(f'### Italian neural audio\n{manifest["buttons"]} buttons; {len(manifest["clips"])} validated MP3 files.\n')


if __name__ == '__main__':
    asyncio.run(main())
