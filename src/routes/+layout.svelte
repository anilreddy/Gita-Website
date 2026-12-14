<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { initializeBookmarks } from '$lib/stores/bookmarks';
  import { initializePreferences } from '$lib/stores/preferences';
  import { initializeReadingProgress } from '$lib/stores/reading-progress';

  onMount(() => {
    initializePreferences();
    initializeReadingProgress();
    void initializeBookmarks();
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      void navigator.serviceWorker.register('/service-worker.js', { type: 'module' }).catch(() => undefined);
    }
  });
</script>

<svelte:head>
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta name="color-scheme" content="light dark" />
  <meta name="application-name" content="GITA — The Wisdom of Krishna" />
</svelte:head>

<slot />
