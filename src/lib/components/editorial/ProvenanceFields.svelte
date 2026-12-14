<fieldset class="provenance-fields wide">
  <legend>Source and attribution</legend>
  <p class="field-help">
    Use a registered rights-approved source. The backend checks the exact
    license and role permissions. Each language requires its own human-reviewed
    draft.
  </p>
  <div class="form-grid">
    <label
      >Registered source ID<input
        type="number"
        name="sourceId"
        min="1"
        step="1"
        required
      /></label
    >
    <label
      >Exact source license<input
        name="licenseReference"
        required
        maxlength="2000"
      /></label
    >
    <label
      >Author attribution<input
        name="authorName"
        required
        maxlength="240"
      /></label
    >
    <label class="wide"
      >Additional attribution<textarea
        name="editorialAttribution"
        rows="2"
        maxlength="2000"
      ></textarea></label
    >
    <label class="checkbox wide"
      ><input type="checkbox" name="isAiAssisted" /> AI-assisted draft (requires independent
      human review)</label
    >
  </div>
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 0.7rem;
    padding: 0.8rem;
  }
  legend {
    padding: 0 0.35rem;
    color: var(--ink);
    font-size: 0.82rem;
    font-weight: 700;
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.9rem;
  }
  label {
    display: grid;
    gap: 0.35rem;
    color: var(--ink);
    font-size: 0.82rem;
    font-weight: 650;
  }
  input,
  textarea {
    width: 100%;
    min-width: 0;
    border: 1px solid var(--border-strong);
    border-radius: 0.55rem;
    padding: 0.62rem 0.7rem;
    color: var(--ink);
    background: var(--surface);
    font: inherit;
    font-weight: 400;
  }
  textarea {
    resize: vertical;
    line-height: 1.55;
  }
  .wide {
    grid-column: 1/-1;
  }
  .checkbox {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }
  .checkbox input {
    width: 1rem;
    height: 1rem;
  }
  .field-help {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.76rem;
    line-height: 1.6;
  }
  @media (max-width: 560px) {
    .form-grid {
      grid-template-columns: 1fr;
    }
    .wide {
      grid-column: auto;
    }
  }
</style>
