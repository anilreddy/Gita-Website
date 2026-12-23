<script lang="ts">
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let inverted = false;
</script>
<a class={`brand ${inverted ? 'brand--inverted' : ''}`} href={localizePath(locale, '/')}>
  <span class="brand-mark" aria-hidden="true">
    <img src="/icons/gita-mark-transparent.png" alt="" width="512" height="512" />
  </span>
  <span class="brand-copy"><span class="brand-name">GITA</span><span class="brand-line" lang={locale}>{translate(locale, 'brand.name')}</span></span>
</a>
<style>
  .brand { display:inline-flex; align-items:center; gap:.7rem; color:var(--ink); text-decoration:none; flex:0 0 auto; }
  .brand-mark { display:grid; width:2.55rem; height:2.55rem; place-items:center; }
  .brand-mark img { width:100%; height:100%; object-fit:contain; }
  .brand-copy { display:flex; flex-direction:column; line-height:1; }
  .brand-name { font:600 1.17rem/1.1 var(--font-display),Georgia,serif; letter-spacing:.18em; }
  .brand-line { margin-top:.32rem; font:700 .52rem/1.1 var(--font-body),sans-serif; letter-spacing:.11em; }
  .brand--inverted { color:var(--color-ivory); }
  @media (max-width:767px) { .brand-line { display:none; } .brand-mark { width:2.25rem;height:2.25rem; } .brand { gap:.45rem; } }
</style>
