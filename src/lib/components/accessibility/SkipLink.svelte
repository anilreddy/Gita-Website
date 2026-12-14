<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
</script>
<a class="skip-link" href="#main-content">{translate(locale, 'ui.skipMain')}</a>
<style>
  .skip-link { position:fixed; z-index:100; top:.75rem; left:.75rem; transform:translateY(-160%); border-radius:.5rem; padding:.75rem 1rem; color:#fff; background:var(--color-midnight); }
  .skip-link:focus { transform:translateY(0); }
</style>
