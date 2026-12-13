# Parliamo italiano! — Italian oral test study guide

The existing mobile-friendly guide covers chapters 1–7 and 10, with 30 dialogues, translations, role-play reveal controls and saved practice progress.

## Neural MP3 audio, generated entirely on GitHub

The **Neural audio and Pages** workflow extracts every `button.speak[data-say]`, generates Italian MP3 files, checks that every file decodes, and publishes the complete static site. Visitors only play MP3s: no browser speech synthesis, paid API key, laptop setup or visitor-side model download is needed.

- Primary engine: [Kokoro-82M](https://github.com/hexgrad/kokoro), Italian `if_sara` for role A/examples and `im_nicola` for role B, speed 0.85.
- Neural fallback: [edge-tts](https://github.com/rany2/edge-tts), `it-IT-IsabellaNeural` / `it-IT-DiegoNeural`, rate −15%. This uses Microsoft's unofficial online endpoint and can be unavailable; a failed fallback blocks deployment rather than publishing missing audio.
- One shared audio player preserves tap-to-play on mobile, Stop, replay and cancellation when choosing another line. All existing study interactions remain in the original HTML.
- Text and voice determine each stable MP3 path. Successful recordings and model files are cached across builds. GitHub can evict caches; the workflow then regenerates them.
- `_site/audio/manifest.json` records text, role, file, actual engine and voice. All buttons must be covered before deployment. MP3 files are deployment artifacts, not large commits in the source repository.

## Hosting setup

In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. The deploy job uses the existing `github-pages` environment. Pushes to `main` build and deploy; pull requests build a downloadable `italian-neural-site` artifact without deploying. The workflow can also be started from the Actions tab using **Run workflow**.

The first run downloads the model and generates all recordings on a GitHub-hosted Linux CPU runner. Later runs reuse unchanged clips. Standard hosted runners for public repositories are free under [GitHub's Actions billing policy](https://docs.github.com/en/billing/concepts/product-billing/github-actions); no paid runner is configured. A normal visit still needs internet to retrieve uncached MP3s; this is not a single-file offline audio edition.

## Editing the guide

Edit Italian `data-say` text directly in `index.html` as before. Dialogue buttons nested in `.role-B` use the second voice; other buttons use the first. The workflow builds paths automatically, deduplicates identical text with the same role, regenerates changed clips and validates every MP3 with FFmpeg. Never hand-edit the generated `_site` folder.

## Validation and rollback

CI runs Node tests for extraction, role assignment, relative GitHub Pages paths, playback switching, Stop, retry behavior, and retention of study controls. It then verifies audio coverage, neural provenance, duration and complete MP3 decoding. A failed build does not deploy over the last successful site. Actual sound quality and physical iPhone playback still benefit from listening on the target device.

To roll back, revert the implementation commit and switch Pages Source back to **Deploy from a branch → main / (root)**. Progress remains under the original `italiano-orale-progress-v1` local-storage key.

## Model attribution

Kokoro inference code and [Kokoro-82M model weights](https://huggingface.co/hexgrad/Kokoro-82M) are Apache-2.0 licensed. This project does not redistribute model weights; the runner downloads them during generation. See the upstream repositories for licenses and voice details.
