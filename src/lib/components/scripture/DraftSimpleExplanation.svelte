<script lang="ts">
  import type { DraftSimpleExplanation, DraftExplanationSource } from '$lib/server/draft-explanations';
  import type { Locale } from '$lib/types/locale';

  export let locale: Locale;
  export let record: DraftSimpleExplanation;
  export let source: DraftExplanationSource;

  $: labels = locale === 'hi'
    ? {
        heading: 'सरल व्याख्या',
        draft: 'AI-सहायता प्राप्त मसौदा · समीक्षा लंबित',
        keyTeaching: 'मुख्य शिक्षा',
        application: 'व्यावहारिक उपयोग',
        context: 'संदर्भ',
        source: 'स्रोत',
        review: 'समीक्षा स्थिति',
        notice: 'यह व्याख्या AI की सहायता से तैयार की गई है। भाषा, शास्त्रीय सटीकता और स्रोत-अधिकारों की समीक्षा अभी बाकी है। इसे अंतिम या प्रामाणिक अनुवाद न मानें।'
      }
    : locale === 'te'
      ? {
          heading: 'సరళమైన వివరణ',
          draft: 'AI సహాయంతో రూపొందించిన ముసాయిదా · సమీక్ష పెండింగ్‌లో ఉంది',
          keyTeaching: 'ముఖ్య బోధన',
          application: 'ఆచరణలో ఉపయోగం',
          context: 'సందర్భం',
          source: 'మూలం',
          review: 'సమీక్ష స్థితి',
          notice: 'ఈ వివరణ AI సహాయంతో రూపొందించబడింది. భాషా నాణ్యత, శాస్త్రపరమైన ఖచ్చితత్వం మరియు మూల హక్కుల సమీక్ష ఇంకా పూర్తికాలేదు. దీన్ని తుది లేదా ప్రామాణిక అనువాదంగా పరిగణించవద్దు.'
        }
      : {
          heading: 'Simple explanation',
          draft: 'AI-assisted draft · Pending review',
          keyTeaching: 'Key teaching',
          application: 'Practical application',
          context: 'Context',
          source: 'Source',
          review: 'Review status',
          notice: 'This explanation was AI-assisted. Language quality, scriptural accuracy and source-rights review are still pending. Please do not treat it as a final or authoritative translation.'
        };
</script>

<section class="draft-explanation" aria-labelledby="draft-explanation-heading">
  <div class="heading-row">
    <h2 id="draft-explanation-heading">{labels.heading}</h2>
    <span class="draft-badge">{labels.draft}</span>
  </div>

  <p class="main-explanation" lang={locale}>{record.simpleExplanation}</p>

  <div class="detail-block">
    <h3>{labels.keyTeaching}</h3>
    <p lang={locale}>{record.keyTeaching}</p>
  </div>
  <div class="detail-block">
    <h3>{labels.application}</h3>
    <p lang={locale}>{record.practicalApplication}</p>
  </div>
  <div class="detail-block">
    <h3>{labels.context}</h3>
    <p lang={locale}>{record.context}</p>
  </div>

  <dl class="source-details">
    <div>
      <dt>{labels.source}</dt>
      <dd><a href={source.sourceUrl} target="_blank" rel="noreferrer">{source.editionTitle}</a> · {record.sourceReference}</dd>
    </div>
    <div><dt>Licence</dt><dd>{source.sourceLicense}</dd></div>
    <div><dt>{labels.review}</dt><dd>{record.reviewStatus} · rights review: {source.rightsReviewStatus}</dd></div>
  </dl>
  <p class="draft-notice" role="note">{labels.notice}</p>
  <p class="attribution">{source.sourceAttribution}</p>
</section>

<style>
  .draft-explanation { display:grid; gap:.9rem; }
  .heading-row { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.65rem; }
  h2 { margin:0; font:650 1.32rem/1.25 var(--font-display),sans-serif; letter-spacing:-.035em; }
  .draft-badge { max-width:100%; border:1px solid var(--border); border-radius:999px; padding:.38rem .7rem; color:var(--ink-muted); background:var(--surface-highlight); font-size:.78rem; line-height:1.45; text-align:center; }
  .main-explanation { margin:0; color:var(--ink); font:400 1.13rem/1.85 var(--font-body),serif; white-space:pre-wrap; }
  .detail-block { display:grid; gap:.3rem; }
  h3 { margin:0; color:var(--ink); font-size:.95rem; font-weight:700; }
  .detail-block p { margin:0; color:var(--ink-muted); line-height:1.75; }
  .source-details { display:grid; gap:.35rem; margin:0; color:var(--ink-soft); font-size:.77rem; line-height:1.6; }
  .source-details div { display:flex; flex-wrap:wrap; gap:.25rem .5rem; }
  .source-details dt { font-weight:700; }
  .source-details dd { margin:0; }
  .source-details a { color:var(--color-bronze); }
  .draft-notice { margin:0; border-left:2px solid var(--color-gold); padding:.65rem .8rem; color:var(--ink-muted); background:var(--surface-highlight); font-size:.82rem; line-height:1.7; }
  .attribution { margin:0; color:var(--ink-soft); font-size:.75rem; line-height:1.6; }
  @media (max-width:520px) { .heading-row { align-items:flex-start; flex-direction:column; } .draft-badge { text-align:left; } }
</style>
