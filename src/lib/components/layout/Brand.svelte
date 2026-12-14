<script lang="ts">
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let inverted = false;
</script>
<a class={`brand ${inverted ? 'brand--inverted' : ''}`} href={localizePath(locale, '/')}>
  <span class="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="19" stroke="currentColor" stroke-width="1.25"/><path d="M24 9c3.3 4.1 5 7.5 5 10.8 3.7-2 7.4-2.4 11-.8-3.2 2.9-6.5 4.9-10 5.7 3.2 2.8 4.8 6.4 4.8 10.8-4-2.1-7-4.7-9-8.8-2 4.1-5 6.7-9 8.8 0-4.4 1.6-8 4.8-10.8-3.5-.8-6.8-2.8-10-5.7 3.6-1.6 7.3-1.2 11 .8 0-3.3 1.7-6.7 5-10.8Z" fill="currentColor" opacity=".88"/><circle cx="24" cy="24" r="3.2" fill="#111e30"/></svg>
  </span>
  <span class="brand-copy"><span class="brand-name">GITA</span><span class="brand-line" lang={locale}>{translate(locale, 'brand.name')}</span></span>
</a>
<style>
  .brand { display:inline-flex; align-items:center; gap:.7rem; color:var(--color-midnight); text-decoration:none; flex:0 0 auto; }
  .brand-mark { display:grid; width:2.55rem; height:2.55rem; place-items:center; color:var(--color-bronze); }
  svg { width:100%; height:100%; }
  .brand-copy { display:flex; flex-direction:column; line-height:1; }
  .brand-name { font:600 1.17rem/1.1 var(--font-display),Georgia,serif; letter-spacing:.18em; }
  .brand-line { margin-top:.32rem; font:700 .52rem/1.1 var(--font-body),sans-serif; letter-spacing:.11em; }
  .brand--inverted { color:var(--color-ivory); }
  .brand--inverted .brand-mark { color:var(--color-gold); }
  @media (max-width:767px) { .brand-line { display:none; } .brand-mark { width:2.25rem;height:2.25rem; } .brand { gap:.45rem; } }
</style>
