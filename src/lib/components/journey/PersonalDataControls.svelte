<script lang="ts">
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import { deleteAllPersonalData, exportPersonalData, importPersonalData } from '$lib/stores/bookmarks';
  import { clearReadingProgress, exportReadingProgress, importReadingProgress } from '$lib/stores/reading-progress';
  import { Download, Upload, Trash2 } from '@lucide/svelte';

  export let locale: Locale;
  let fileInput: HTMLInputElement;
  let busy = false;
  let status = '';

  async function exportBackup() {
    busy = true;
    status = '';
    try {
      const backup = {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        personal: await exportPersonalData(),
        progress: exportReadingProgress()
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'gita-personal-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      anchor.click();
      URL.revokeObjectURL(url);
      status = translate(locale, 'journey.exported');
    } catch {
      status = translate(locale, 'ui.contentUnavailable');
    } finally {
      busy = false;
    }
  }

  async function importBackup(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    busy = true;
    status = '';
    try {
      if (file.size > 2_000_000) throw new Error('Backup exceeds the 2 MB import limit.');
      const backup = JSON.parse(await file.text()) as {
        schemaVersion?: number;
        personal?: unknown;
        progress?: { schemaVersion?: number; readChapters?: unknown[]; recentlyViewed?: unknown[] };
      };
      if (backup.schemaVersion !== 1 || !backup.progress ||
          backup.progress.schemaVersion !== 1 || !Array.isArray(backup.progress.readChapters) ||
          !Array.isArray(backup.progress.recentlyViewed)) throw new Error('Unsupported backup format.');
      await importPersonalData(backup.personal);
      if (!importReadingProgress(backup.progress)) throw new Error('Invalid progress data.');
      status = translate(locale, 'journey.imported');
    } catch {
      status = translate(locale, 'ui.contentUnavailable');
    } finally {
      busy = false;
      input.value = '';
    }
  }

  async function deleteLocalData() {
    if (!window.confirm(translate(locale, 'journey.deleteConfirm'))) return;
    busy = true;
    status = '';
    try {
      await deleteAllPersonalData();
      clearReadingProgress();
      status = translate(locale, 'journey.deleted');
    } catch {
      status = translate(locale, 'ui.contentUnavailable');
    } finally {
      busy = false;
    }
  }
</script>

<section class="data-controls" aria-labelledby="personal-data-title">
  <div class="data-heading"><div><p class="eyebrow">{translate(locale, 'nav.settings')}</p><h2 id="personal-data-title">{translate(locale, 'journey.export')}</h2></div></div>
  <p class="privacy-note">{translate(locale, 'journey.backupHint')}</p>
  <div class="data-actions">
    <button type="button" disabled={busy} onclick={exportBackup}><Download size={16} aria-hidden="true" />{translate(locale, 'journey.export')}</button>
    <button type="button" disabled={busy} onclick={() => fileInput?.click()}><Upload size={16} aria-hidden="true" />{translate(locale, 'journey.import')}</button>
    <button type="button" class="delete-button" disabled={busy} onclick={deleteLocalData}><Trash2 size={16} aria-hidden="true" />{translate(locale, 'journey.delete')}</button>
  </div>
  <input bind:this={fileInput} class="file-input" type="file" accept="application/json,.json" aria-label={translate(locale, 'journey.import')} onchange={importBackup} />
  <p class="status" aria-live="polite">{status}</p>
</section>

<style>
  .data-controls { display:grid; gap:.9rem; margin-top:2.5rem; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.2rem; background:var(--surface-raised); }
  .eyebrow { margin:0 0 .3rem; color:var(--color-bronze); font-size:.75rem; }
  h2 { margin:0; font:650 1.1rem/1.35 var(--font-display),sans-serif; letter-spacing:-.025em; }
  .privacy-note,.status { margin:0; color:var(--ink-muted); font-size:.8rem; line-height:1.65; }
  .data-actions { display:flex; flex-wrap:wrap; gap:.55rem; }
  button { display:inline-flex; min-height:2.6rem; align-items:center; gap:.45rem; border:1px solid var(--border); border-radius:999px; padding:.55rem .85rem; color:var(--ink); background:var(--surface); font-size:.8rem; font-weight:650; cursor:pointer; }
  button:focus-visible { outline:3px solid var(--focus-ring); outline-offset:3px; }
  button:disabled { opacity:.55; cursor:wait; }
  .delete-button { color:var(--color-error); }
  .file-input { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
  .status { min-height:1.2rem; }
</style>
