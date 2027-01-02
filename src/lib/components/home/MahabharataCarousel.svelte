<script lang="ts">
  import { onMount } from "svelte";
  import { ArrowLeft, ArrowRight, Pause, Play } from "@lucide/svelte";
  import { translate } from "$lib/i18n/messages";
  import { reducedMotionPreference } from "$lib/stores/preferences";
  import type { Locale } from "$lib/types/locale";
  import { MAHABHARATA_ARTWORKS } from "$lib/data/mahabharata-artworks";

  export let locale: Locale;

  const artworkCount = MAHABHARATA_ARTWORKS.length;
  const rotationDelay = 7200;

  let activeIndex = 0;
  let isPlaying = false;
  let carouselVisible = false;
  let userPausedRotation = false;
  let carouselElement: HTMLDivElement;
  let rotationTimer: number | undefined;
  let announcement = "";

  $: activeArtwork = MAHABHARATA_ARTWORKS[activeIndex];

  function clearRotationTimer() {
    if (rotationTimer !== undefined) {
      window.clearInterval(rotationTimer);
      rotationTimer = undefined;
    }
  }

  function scheduleRotation() {
    clearRotationTimer();
    if (!isPlaying) return;

    rotationTimer = window.setInterval(() => {
      showArtwork(activeIndex + 1, false);
    }, rotationDelay);
  }

  function showArtwork(index: number, announce = true) {
    activeIndex = (index + artworkCount) % artworkCount;
    if (announce) {
      announcement = `${translate(locale, "home.artGallery")} ${activeIndex + 1} of ${artworkCount}`;
    }
    scheduleRotation();
  }

  function startRotation(userInitiated = false) {
    if (userInitiated) userPausedRotation = false;
    if (isPlaying || userPausedRotation || !carouselVisible) return;
    isPlaying = true;
    scheduleRotation();
  }

  function stopRotation(userInitiated = false) {
    if (userInitiated) userPausedRotation = true;
    isPlaying = false;
    clearRotationTimer();
  }

  function toggleRotation() {
    if (isPlaying) stopRotation(true);
    else startRotation(true);
  }

  function handleFocusIn(event: FocusEvent) {
    const target = event.target;
    if (target instanceof Element && target.closest(".play-control")) return;
    stopRotation(true);
  }

  onMount(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let userReducedMotion = false;

    const syncRotationPreference = () => {
      const shouldPause =
        userReducedMotion ||
        motionPreference.matches ||
        !carouselVisible ||
        document.visibilityState !== "visible";
      if (shouldPause) stopRotation();
      else startRotation();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        carouselVisible = Boolean(
          entry?.isIntersecting && entry.intersectionRatio >= 0.15,
        );
        syncRotationPreference();
      },
      { threshold: 0.15 },
    );
    observer.observe(carouselElement);

    const handleVisibilityChange = () => syncRotationPreference();
    const unsubscribe = reducedMotionPreference.subscribe((enabled) => {
      userReducedMotion = enabled;
      syncRotationPreference();
    });
    motionPreference.addEventListener("change", syncRotationPreference);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribe();
      observer.disconnect();
      motionPreference.removeEventListener("change", syncRotationPreference);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopRotation();
    };
  });
</script>

<div
  bind:this={carouselElement}
  class="artwork-carousel"
  role="region"
  aria-label={translate(locale, "home.artGallery")}
  aria-live="off"
  on:focusin={handleFocusIn}
>
  {#key activeIndex}
    <picture class="hero-art-frame">
      <source srcset={activeArtwork.webp} type="image/webp" />
      <img
        class="hero-art"
        src={activeArtwork.jpg}
        alt={activeArtwork.alt[locale]}
        lang={locale}
        width="1672"
        height="941"
        fetchpriority={activeIndex === 0 ? "high" : "auto"}
        loading={activeIndex === 0 ? "eager" : "lazy"}
        decoding="async"
      />
    </picture>
  {/key}

  <p class="art-caption" lang="en" aria-hidden="true">
    <span class="artwork-number">
      {String(activeIndex + 1).padStart(2, "0")} / {artworkCount}
    </span>
    <span class="caption-rule"></span>
    <span>{activeArtwork.title}</span>
  </p>

  <div
    class="artwork-controls"
    role="group"
    aria-label={translate(locale, "home.artGallery")}
  >
    <button
      class="icon-control"
      type="button"
      aria-label={translate(locale, "ui.previous")}
      title={translate(locale, "ui.previous")}
      on:click={() => showArtwork(activeIndex - 1)}
    >
      <ArrowLeft size={17} strokeWidth={1.8} aria-hidden="true" />
    </button>

    <div
      class="artwork-picker"
      role="group"
      aria-label={translate(locale, "home.artGallery")}
    >
      {#each MAHABHARATA_ARTWORKS as artwork, index (artwork.id)}
        <button
          class="artwork-dot"
          type="button"
          aria-label={`${translate(locale, "home.artGallery")} ${index + 1}`}
          aria-pressed={index === activeIndex}
          on:click={() => showArtwork(index)}
        >
          <span aria-hidden="true"></span>
        </button>
      {/each}
    </div>

    <span class="mobile-count" aria-hidden="true">
      {String(activeIndex + 1).padStart(2, "0")} / {artworkCount}
    </span>

    <button
      class="icon-control play-control"
      type="button"
      aria-label={translate(
        locale,
        isPlaying ? "ui.pauseGallery" : "ui.playGallery",
      )}
      title={translate(
        locale,
        isPlaying ? "ui.pauseGallery" : "ui.playGallery",
      )}
      aria-pressed={isPlaying}
      on:click={toggleRotation}
    >
      {#if isPlaying}
        <Pause size={16} strokeWidth={1.8} aria-hidden="true" />
      {:else}
        <Play size={16} strokeWidth={1.8} aria-hidden="true" />
      {/if}
    </button>

    <button
      class="icon-control"
      type="button"
      aria-label={translate(locale, "ui.next")}
      title={translate(locale, "ui.next")}
      on:click={() => showArtwork(activeIndex + 1)}
    >
      <ArrowRight size={17} strokeWidth={1.8} aria-hidden="true" />
    </button>
  </div>

  <p class="screen-reader-announcement" aria-live="polite" aria-atomic="true">
    {announcement}
  </p>
</div>

<style>
  .artwork-carousel {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .hero-art-frame {
    position: absolute;
    z-index: -3;
    inset: 0;
    display: block;
  }

  @media (prefers-reduced-motion: no-preference) {
    :global(html[data-motion-ready='true']:not([data-reduced-motion='true'])) .hero-art-frame {
      animation: artwork-arrive var(--motion-artwork) ease-out both;
    }
  }

  .hero-art {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 52%;
  }

  .art-caption,
  .artwork-controls {
    position: absolute;
    z-index: 1;
    right: clamp(1rem, 5vw, 4rem);
    color: rgba(245, 239, 228, 0.9);
  }

  .art-caption {
    bottom: 4.75rem;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.7rem;
    max-width: min(42rem, calc(100% - 2rem));
    margin: 0;
    font:
      italic 0.82rem/1.4 var(--font-display),
      Georgia,
      serif;
    text-align: right;
    text-shadow: 0 2px 10px rgba(17, 30, 48, 0.9);
  }

  .artwork-number {
    color: var(--color-gold);
    font:
      600 0.65rem/1 Inter,
      sans-serif;
    letter-spacing: 0.12em;
    white-space: nowrap;
  }

  .caption-rule {
    width: 2.4rem;
    height: 1px;
    flex: 0 0 auto;
    background: var(--color-gold);
  }

  .artwork-controls {
    bottom: 1.15rem;
    display: flex;
    min-height: 3.35rem;
    align-items: center;
    gap: 0.25rem;
    border: 1px solid rgba(245, 239, 228, 0.3);
    border-radius: 999px;
    padding: 0.28rem;
    background: rgba(13, 25, 40, 0.76);
    box-shadow: 0 10px 34px rgba(8, 15, 25, 0.18);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
    pointer-events: auto;
  }

  .icon-control {
    display: grid;
    width: 2.65rem;
    height: 2.65rem;
    flex: 0 0 auto;
    place-items: center;
    border: 1px solid rgba(245, 239, 228, 0.22);
    border-radius: 50%;
    padding: 0;
    color: var(--color-ivory);
    background: rgba(245, 239, 228, 0.07);
    cursor: pointer;
    transition:
      color var(--motion-fast),
      background var(--motion-fast),
      border-color var(--motion-fast),
      transform var(--motion-fast);
  }

  .icon-control:hover {
    border-color: rgba(223, 195, 126, 0.75);
    color: var(--color-gold);
    background: rgba(223, 195, 126, 0.12);
  }

  .icon-control:active {
    transform: scale(0.95);
  }

  .icon-control:focus-visible,
  .artwork-dot:focus-visible {
    outline: 3px solid var(--color-gold);
    outline-offset: 3px;
  }

  .artwork-picker {
    display: flex;
    align-items: center;
    gap: 0.08rem;
    padding-inline: 0.22rem;
  }

  .artwork-dot {
    display: grid;
    width: 1.55rem;
    height: 2.7rem;
    flex: 0 0 auto;
    place-items: center;
    border: 0;
    border-radius: 999px;
    padding: 0;
    background: transparent;
    cursor: pointer;
  }

  .artwork-dot span {
    width: 0.32rem;
    height: 0.32rem;
    border-radius: 999px;
    background: rgba(245, 239, 228, 0.56);
    transition:
      width var(--motion-fast),
      background var(--motion-fast),
      box-shadow var(--motion-fast);
  }

  .artwork-dot[aria-pressed="true"] span {
    width: 0.92rem;
    background: var(--color-gold);
    box-shadow: 0 0 12px rgba(223, 195, 126, 0.45);
  }

  .mobile-count {
    display: none;
    min-width: 3.4rem;
    color: var(--color-gold);
    font:
      600 0.68rem/1 Inter,
      sans-serif;
    letter-spacing: 0.1em;
    text-align: center;
  }

  .screen-reader-announcement {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @keyframes artwork-arrive {
    from {
      opacity: 0.58;
      transform: scale(1.012);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @media (max-width: 720px) {
    .hero-art {
      object-position: 64% center;
    }

    .art-caption {
      right: 1rem;
      bottom: 5rem;
      gap: 0.5rem;
      font-size: 0.72rem;
    }

    .artwork-controls {
      right: 1rem;
      bottom: 1rem;
    }

    .artwork-picker {
      gap: 0;
    }

    .artwork-dot {
      width: 1.45rem;
    }
  }

  @media (max-width: 430px) {
    .artwork-picker {
      display: none;
    }

    .mobile-count {
      display: inline-block;
    }

    .artwork-controls {
      right: auto;
      left: 1rem;
      gap: 0.18rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-art-frame {
      animation: none;
    }

    .icon-control,
    .artwork-dot span {
      transition: none;
    }
  }

  :global(html[data-reduced-motion="true"]) .hero-art-frame,
  :global(html[data-reduced-motion="true"]) .icon-control,
  :global(html[data-reduced-motion="true"]) .artwork-dot span {
    animation: none;
    transition: none;
  }
</style>
