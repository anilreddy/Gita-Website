<script lang="ts">
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { wisdomTopics } from '$lib/data/topics';
  import WisdomGrid from '$lib/components/wisdom/WisdomGrid.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';
  export let data: PageData;
  $: locale = data.locale as Locale;
</script>
<Seo title={translate(locale, 'nav.wisdom')} description={translate(locale, 'home.topicsBody')} {locale} path={`/${locale}/wisdom`} />
<main id="main-content" class="page-surface wisdom-page">
  <section class="wisdom-hero"><div class="page-width"><p class="eyebrow">{translate(locale, 'nav.wisdom')} · {translate(locale, 'ui.references')}</p><h1>{translate(locale, 'home.topicsTitle')}</h1><p class="lead">{translate(locale, 'home.topicsBody')}</p><p class="notice">{translate(locale, 'wisdom.referenceNote')}</p></div></section>
  <section class="page-width topic-list"><WisdomGrid topics={wisdomTopics} {locale} /></section>
</main>
<style>
  .wisdom-page { min-height:65vh; padding-bottom:5rem; }
  .wisdom-hero { padding:clamp(4rem,8vw,6.5rem) 0 3rem; color:var(--color-ivory); background:linear-gradient(110deg,#111e30,#20374f); }
  .eyebrow { color:var(--color-gold); }
  h1 { max-width:54rem; margin:.7rem 0 1rem; font:500 clamp(2.4rem,5vw,4rem)/1.08 var(--font-display),Georgia,serif; letter-spacing:-.04em; text-wrap:balance; }
  .lead { max-width:42rem; margin:0; color:rgba(245,239,228,.78); font-size:1.08rem; line-height:1.75; }
  .notice { max-width:50rem; margin:1.4rem 0 0; border-left:2px solid var(--color-gold); padding-left:.85rem; color:rgba(245,239,228,.64); font-size:.82rem; line-height:1.65; }
  .topic-list { padding-block:3rem; }
</style>
