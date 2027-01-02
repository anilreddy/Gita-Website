<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { bootstrapAmplifyAuth } from '$lib/amplify/client';
  import { initializeBookmarks } from '$lib/stores/bookmarks';
  import { initializePreferences } from '$lib/stores/preferences';
  import { initializeReadingProgress } from '$lib/stores/reading-progress';
  import { initializeLearningPathProgress } from '$lib/stores/learning-paths';

  onMount(() => {
    // Keep the auth client present on the localized root landing so the Amplify
    // SDK can exchange OAuth/magic-link callbacks before following their path.
    void bootstrapAmplifyAuth();
    initializePreferences();
    void initializeReadingProgress();
    void initializeBookmarks();
    void initializeLearningPathProgress();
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
