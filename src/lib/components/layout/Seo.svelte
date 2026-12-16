<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { absoluteUrl, localeAlternates } from '$lib/utils/seo';
  export let title: string;
  export let description: string;
  export let locale: Locale;
  export let path: string;
  export let image = '/images/krishna-arjuna-og.jpg';
  export let noindex = false;
  const originPath = (value: string) => value.startsWith('/') ? value : `/${value}`;
  $: canonicalPath = originPath(path);
  $: canonicalUrl = absoluteUrl(canonicalPath);
  $: imageUrl = absoluteUrl(image);
  $: ogLocale = locale === 'en' ? 'en_US' : `${locale}_IN`;
  $: alternates = localeAlternates(canonicalPath.replace(/^\/(en|te|hi|kn|ta|ml)(?=\/|$)/, '') || '/');
</script>

<svelte:head>
  <title>{title} · GITA</title>
  <meta name="description" content={description} />
  {#if noindex}<meta name="robots" content="noindex, nofollow" />{/if}
  <link rel="canonical" href={canonicalUrl} />
  {#each alternates as alternate (alternate.locale)}<link rel="alternate" hreflang={alternate.locale} href={alternate.href} />{/each}
  <link rel="alternate" hreflang="x-default" href={alternates[0].href} />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content={ogLocale} />
  <meta property="og:site_name" content="GITA — The Wisdom of Krishna" />
  <meta property="og:title" content={`${title} · GITA`} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={canonicalUrl} />
  <meta property="og:image" content={imageUrl} />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>
