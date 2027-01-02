<script lang="ts">
  let audioElement: HTMLAudioElement;
  let isPlaying = false;
  let playbackError = false;

  async function togglePlayback() {
    if (!audioElement) return;

    if (isPlaying) {
      audioElement.pause();
      return;
    }

    playbackError = false;

    try {
      audioElement.load();
      await audioElement.play();
    } catch {
      playbackError = true;
      isPlaying = false;
    }
  }
</script>

<aside class="ambient-music" aria-label="Ambient music player">
  <audio
    bind:this={audioElement}
    preload="none"
    loop
    onplay={() => (isPlaying = true)}
    onpause={() => (isPlaying = false)}
    onended={() => (isPlaying = false)}
    onerror={() => {
      playbackError = true;
      isPlaying = false;
    }}
  >
    <source
      src="https://commons.wikimedia.org/wiki/Special:Redirect/file/Carnatic_flute.ogg"
      type="audio/ogg"
    />
  </audio>

  <button
    class="motion-interactive motion-hover-lift motion-press"
    class:playing={isPlaying}
    type="button"
    aria-pressed={isPlaying}
    aria-label={isPlaying ? 'Now playing Pause music' : 'A moment of stillness Play divine flute'}
    title={isPlaying ? 'Pause music' : 'Play divine flute'}
    onclick={togglePlayback}
  >
    <span class="music-symbol" aria-hidden="true">{isPlaying ? 'Ⅱ' : '♫'}</span>
    <span class="button-copy">
      <strong>{isPlaying ? 'Now playing' : 'A moment of stillness'}</strong>
      <small>{isPlaying ? 'Pause music' : 'Play divine flute'}</small>
    </span>
    <span class="sound-indicator" class:active={isPlaying} aria-hidden="true">
      <i></i><i></i><i></i><i></i>
    </span>
  </button>
  {#if playbackError}
    <p class="playback-error" role="status">Music could not be loaded. Please try again.</p>
  {/if}
  <a
    class="music-credit"
    href="https://commons.wikimedia.org/wiki/File:Carnatic_flute.ogg"
    target="_blank"
    rel="noopener noreferrer"
  >Flute: Bansuri.arvind · CC BY-SA 3.0</a>
</aside>

<style>
  .ambient-music {
    position: fixed;
    z-index: 40;
    right: max(1.25rem, env(safe-area-inset-right));
    bottom: max(1.15rem, env(safe-area-inset-bottom));
    display: grid;
    justify-items: end;
    gap: .35rem;
    color: #f5efe4;
  }

  button {
    display: flex;
    min-height: 3.6rem;
    align-items: center;
    gap: .8rem;
    border: 1px solid rgba(224, 190, 123, .42);
    border-radius: 999px;
    padding: .55rem 1rem .55rem .7rem;
    color: inherit;
    background: rgba(17, 30, 48, .94);
    box-shadow: 0 8px 28px rgba(10, 18, 29, .24);
    backdrop-filter: blur(16px);
    cursor: pointer;
    text-align: left;
  }

  button:focus-visible { outline: 3px solid var(--color-gold); outline-offset: 4px; }
  button.playing { border-color: #dfbd7b; background: rgba(31, 48, 67, .97); }
  @media (hover: hover) { button:hover { border-color: #dfbd7b; } }

  .music-symbol {
    display: grid;
    width: 2.25rem;
    height: 2.25rem;
    flex: 0 0 auto;
    place-items: center;
    border: 1px solid rgba(224, 190, 123, .45);
    border-radius: 50%;
    color: #e8c987;
    font: 1.25rem/1 Georgia, serif;
  }

  .button-copy { display: grid; gap: .12rem; }
  .button-copy strong { font: 500 .8rem/1.2 Georgia, serif; letter-spacing: .015em; }
  .button-copy small { color: rgba(245, 239, 228, .68); font-size: .68rem; }

  .sound-indicator { display: flex; height: 1rem; align-items: center; gap: 2px; margin-left: .15rem; }
  .sound-indicator i { width: 2px; height: 4px; border-radius: 2px; background: #dfbd7b; opacity: .5; }
  .sound-indicator.active i { opacity: 1; animation: sound-wave var(--motion-ambient) ease-in-out infinite alternate; }
  .sound-indicator.active i:nth-child(2) { animation-delay: -.5s; }
  .sound-indicator.active i:nth-child(3) { animation-delay: -.2s; }
  .sound-indicator.active i:nth-child(4) { animation-delay: -.65s; }

  .music-credit { padding-right: .7rem; color: var(--ink-muted); font-size: .7rem; text-decoration: none; }
  .music-credit:hover { color: #e8c987; text-decoration: underline; }
  .playback-error { max-width: 15rem; margin: 0; padding: .45rem .7rem; border-radius: .5rem; color: #fff; background: #713d35; font-size: .72rem; }

  @keyframes sound-wave { from { height: 3px; } to { height: 13px; } }

  @media (max-width: 480px) {
    .ambient-music { right: max(.75rem, env(safe-area-inset-right)); bottom: max(.7rem, env(safe-area-inset-bottom)); }
    button { width: 3.25rem; min-height: 3.25rem; justify-content: center; padding: .45rem; }
    .music-symbol { width: 2.1rem; height: 2.1rem; }
    .button-copy, .sound-indicator, .music-credit { display: none; }
    .playback-error { max-width: min(15rem, calc(100vw - 2rem)); }
  }

  @media (prefers-reduced-motion: reduce) {
    button { transition: none; }
    .sound-indicator.active i { animation: none; height: 6px; }
  }
  :global(html[data-reduced-motion='true']) .sound-indicator.active i { animation:none; height:6px; }
</style>
