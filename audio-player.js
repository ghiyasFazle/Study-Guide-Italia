/* Pre-generated MP3 playback. No speech synthesis or runtime TTS service. */
window.ItalianAudio = {
  init(buttons, stopButton, status) {
    // Reuse one media element, including on iOS. play() runs inside the tap handler.
    const audio = new Audio();
    audio.preload = 'none';
    let active = null;
    let request = 0;
    const clear = () => {
      if (active) {
        active.removeAttribute('aria-busy');
        active.removeAttribute('data-playing');
      }
      active = null;
    };
    const stop = () => {
      request++;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      clear();
    };
    buttons.forEach(button => button.addEventListener('click', () => {
      stop();
      if (!button.dataset.audio) {
        status.textContent = 'Rekaman belum tersedia. Tunggu build audio GitHub selesai, lalu muat ulang halaman.';
        return;
      }
      active = button;
      const currentRequest = request;
      button.setAttribute('aria-busy', 'true');
      button.setAttribute('data-playing', 'true');
      status.textContent = 'Memuat rekaman Italia…';
      audio.src = new URL(button.dataset.audio, document.baseURI).href;
      // The recordings already use a learner-friendly speaking speed.
      const playing = audio.play();
      if (playing) playing.catch(() => {
        if (active !== button || request !== currentRequest) return;
        clear();
        status.textContent = 'Audio tidak dapat diputar. Periksa koneksi lalu ketuk Dengar lagi.';
      });
    }));
    audio.addEventListener('playing', () => {
      if (!active) return;
      active.removeAttribute('aria-busy');
      status.textContent = 'Memutar rekaman suara neural Italia.';
    });
    audio.addEventListener('ended', () => {
      clear();
      status.textContent = 'Audio selesai. Ketuk Dengar untuk mengulang.';
    });
    audio.addEventListener('error', () => {
      if (!active) return;
      clear();
      status.textContent = 'Rekaman gagal dimuat. Periksa koneksi lalu coba lagi.';
    });
    stopButton.addEventListener('click', () => {
      stop();
      status.textContent = 'Audio dihentikan.';
    });
    window.addEventListener('pagehide', stop);
  }
};
