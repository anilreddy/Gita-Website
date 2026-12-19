import { QUALITY_LANGUAGES } from "./languages.mjs";

function countIssuesByTriage(issues) {
  const counts = { PASS: 0, REVIEW: 0, FAIL: 0 };
  for (const issue of issues) {
    counts[issue.triage] += issue.affectedRecordCount ?? 1;
  }
  return counts;
}

function issueCountsByAgent(issues) {
  const counts = {};
  for (const issue of issues) {
    const current = counts[issue.agent] ?? { PASS: 0, REVIEW: 0, FAIL: 0 };
    current[issue.triage] += issue.affectedRecordCount ?? 1;
    counts[issue.agent] = current;
  }
  return counts;
}

export function buildLanguageSummary(pipelineResult) {
  const languages = QUALITY_LANGUAGES.map((language) => {
    const pipelineCounts = pipelineResult.summary.languages[language.code] ?? {
      PASS: 0,
      REVIEW: 0,
      FAIL: 0,
      records: 0,
    };
    const coverage =
      pipelineResult.summary.languageCoverage[language.code] ?? null;
    const findings = pipelineResult.records.filter(
      (result) => result.record.language === language.code,
    );
    const agentCounts = Object.fromEntries(
      Object.keys(pipelineResult.summary.agentSummary).map((agent) => [
        agent,
        {
          PASS: findings.filter(
            (result) => result.agents[agent]?.status === "PASS",
          ).length,
          REVIEW: findings.filter(
            (result) => result.agents[agent]?.status === "REVIEW",
          ).length,
          NOT_RUN: findings.filter(
            (result) => result.agents[agent]?.status === "NOT_RUN",
          ).length,
          cacheHits: findings.filter((result) => result.agents[agent]?.cacheHit)
            .length,
        },
      ]),
    );
    return {
      code: language.code,
      name: language.name,
      nativeName: language.nativeName,
      script: language.script,
      writingDirection: language.writingDirection,
      providerSuitability: language.providerSuitability,
      modelEnvironmentSuffix: language.modelEnvSuffix,
      defaultGeneration: language.defaultGeneration,
      phase8DraftAudit: language.phase8DraftAudit,
      contentVerificationEnabled: language.draftContentTypes.length > 0,
      supportedDraftContentTypes: language.draftContentTypes,
      terminologyReviewTerms: language.terminologyReviewTerms,
      preferredTerms: language.preferredTerms,
      avoidedTerms: language.avoidedTerms,
      terminologyReviewNote: language.terminologyReviewNote,
      validation: language.validation,
      grammarCriteria: language.grammarCriteria,
      evaluationCriteria: language.evaluationCriteria,
      verification: pipelineCounts,
      agentResults: agentCounts,
      coverage,
      dailyQuoteCoverage:
        pipelineResult.summary.dailyQuoteCoverage?.[language.code] ?? null,
      knownContentGaps: language.knownContentGaps ?? [],
      humanReviewStatus: "pending",
      publicationEligible: false,
    };
  });
  return {
    schemaVersion: 1,
    generatedAt: pipelineResult.generatedAt,
    languageCount: languages.length,
    languages,
    note: "Language registration describes validation and review settings; it does not assert that a language's content exists or has been human-verified.",
  };
}

export function buildSummaryMarkdown(
  summary,
  languageSummary,
  issues,
  disagreements,
  proposals,
) {
  const status = summary.recordStatusCounts;
  const lines = [
    "# Multilingual content-quality verification",
    "",
    `Generated: ${summary.generatedAt}`,
    "",
    "> PASS means automated checks only. It is not human, scholarly, Sanskrit, or native-speaker verification. No record is published or marked human-verified by this process.",
    "",
    "## Triage",
    "",
    "| Status | Records |",
    "| --- | ---: |",
    `| PASS | ${status.PASS} |`,
    `| REVIEW | ${status.REVIEW} |`,
    `| FAIL | ${status.FAIL} |`,
    `| Total | ${summary.recordCount} |`,
    "",
    `AI agent results reused from cache: ${summary.cache.reusedAgentResults}.`,
    `Configured providers: ${summary.providerConfiguration.configuredProviders.join(", ") || "none"}.`,
    `Pinned Sanskrit source bundle available: ${summary.sourceBundle.available ? "yes" : "no"}.`,
    "",
    "## Language coverage",
    "",
    "| Code | Language | Script | Records | PASS | REVIEW | FAIL | Enabled |",
    "| --- | --- | --- | ---: | ---: | ---: | ---: | --- |",
  ];
  for (const language of languageSummary.languages) {
    lines.push(
      `| ${language.code} | ${language.name} | ${language.script} | ${language.verification.records} | ${language.verification.PASS} | ${language.verification.REVIEW} | ${language.verification.FAIL} | ${language.contentVerificationEnabled ? "yes" : "no"} |`,
    );
  }
  lines.push(
    "",
    "## Issues and disagreements",
    "",
    `Issue groups: ${issues.length}; affected-record triage totals: ${JSON.stringify(countIssuesByTriage(issues))}.`,
    `Agent disagreement records: ${disagreements.length}.`,
    `Correction proposals in append-only history: ${proposals.proposalCount}.`,
    "",
    "## Publication safeguards",
    "",
    "- Publication eligibility is always false in this pipeline.",
    "- Unresolved material findings remain in REVIEW; deterministic structural/source-integrity failures remain FAIL.",
    "- Independent agent output is not resolved by consensus or numerical confidence.",
    "- Suggested corrections are evidence-backed, hash-pinned proposals only; before/after history is immutable and nothing is auto-applied.",
    "- A missing pinned source bundle blocks source-integrity verification; embedded draft text is not treated as canonical evidence.",
    "",
    "## Required report files",
    "",
    "- `summary.json`",
    "- `summary.md`",
    "- `quality-dashboard.html`",
    "- `language-summary.json`",
    "- `issues.json`",
    "- `agent-disagreements.json`",
    "- `correction-proposals.json`",
    "",
  );
  return lines.join("\n");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>\"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return replacements[character];
  });
}

export function buildQualityDashboardHtml(
  summary,
  languageSummary,
  issues,
  disagreements,
  correctionProposalReport,
) {
  const statusCounts = summary.recordStatusCounts;
  const selectedStatusCounts =
    summary.selectedRecordStatusCounts ?? statusCounts;
  const selectedScope = summary.selectedScope ?? {};
  const selectedLanguages = Array.isArray(selectedScope.languages)
    ? selectedScope.languages.join(", ") || "none"
    : (selectedScope.languages ?? "all registered languages");
  const selectionDetails = [`languages ${selectedLanguages}`];
  if (selectedScope.reference)
    selectionDetails.push(`reference ${selectedScope.reference}`);
  if (selectedScope.recordId)
    selectionDetails.push(`record ${selectedScope.recordId}`);
  if (selectedScope.kind) selectionDetails.push(`kind ${selectedScope.kind}`);
  if (selectedScope.limit > 0)
    selectionDetails.push(`limit ${selectedScope.limit}`);
  selectionDetails.push(
    selectedScope.deterministicOnly
      ? "deterministic-only"
      : "provider reviews when configured",
  );
  const selectedRecordCount =
    summary.selectedRecordCount ?? summary.recordCount;
  const languageRows = languageSummary.languages
    .map((language) => {
      const verification = language.verification;
      return `<tr>
        <th scope="row"><span lang="${escapeHtml(language.code)}">${escapeHtml(language.nativeName)}</span><small>${escapeHtml(language.code)} · ${escapeHtml(language.script)}</small></th>
        <td>${escapeHtml(verification.records)}</td>
        <td>${escapeHtml(verification.PASS)}</td>
        <td>${escapeHtml(verification.REVIEW)}</td>
        <td>${escapeHtml(verification.FAIL)}</td>
        <td>${language.contentVerificationEnabled ? "Enabled" : "Not enabled"}</td>
        <td>${escapeHtml(language.humanReviewStatus)}</td>
      </tr>`;
    })
    .join("\n");
  const issueLimit = 100;
  const shownIssues = issues.slice(0, issueLimit);
  const issueRows = shownIssues.length
    ? shownIssues
        .map((issue) => {
          const statusClass =
            issue.triage === "FAIL"
              ? "fail"
              : issue.triage === "PASS"
                ? "pass"
                : "review";
          const details = [
            issue.evidence ? `Evidence: ${issue.evidence}` : null,
            issue.recommendation
              ? `Suggested action: ${issue.recommendation}`
              : null,
          ]
            .filter(Boolean)
            .map((detail) => `<small>${escapeHtml(detail)}</small>`)
            .join("");
          return `<tr>
            <td><span class="status ${statusClass}">${escapeHtml(issue.triage)}</span></td>
            <td><code>${escapeHtml(issue.code)}</code></td>
            <td>${escapeHtml(issue.language ?? "—")}</td>
            <td>${escapeHtml(issue.reference ?? "—")}</td>
            <td>${escapeHtml(issue.affectedRecordCount ?? 1)}</td>
            <td>${escapeHtml(issue.message)}${details}</td>
          </tr>`;
        })
        .join("\n")
    : '<tr><td colspan="6">No issue groups were reported.</td></tr>';
  const providers = summary.providerConfiguration.configuredProviders;
  const sourceMessage = summary.sourceBundle.available
    ? "A source bundle was supplied. Integrity status is reported separately; supply alone is not source approval."
    : "The pinned Sanskrit source bundle is missing. Verse/source concordance remains unverified.";
  const issueLimitNote =
    issues.length > issueLimit
      ? `Showing ${issueLimit} of ${issues.length} issue groups. Open issues.json for the complete list.`
      : `Showing all ${issues.length} issue groups.`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>Multilingual content-quality report</title>
  <style>
    :root { color-scheme: light; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #202c3d; background: #f6f3ed; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: clamp(1rem, 4vw, 3rem); }
    main { max-width: 1180px; margin: 0 auto; }
    h1, h2 { font-family: Georgia, serif; color: #172235; }
    h1 { margin: 0 0 .55rem; font-size: clamp(1.8rem, 4vw, 3rem); }
    h2 { margin-top: 2rem; }
    p { line-height: 1.55; }
    .eyebrow { color: #795c24; font-size: .75rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    .notice { border: 1px solid #d8b66b; border-left: 5px solid #a97720; border-radius: .75rem; background: #fff9e8; padding: 1rem 1.2rem; }
    .notice strong { display: block; margin-bottom: .3rem; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: .8rem; margin: 1.2rem 0; }
    .card { border: 1px solid #dfddd7; border-radius: .75rem; background: #fff; padding: 1rem; }
    .card span { display: block; color: #5f6876; font-size: .8rem; }
    .card strong { display: block; margin-top: .25rem; font-size: 1.65rem; font-variant-numeric: tabular-nums; }
    .table-wrap { overflow-x: auto; border: 1px solid #dfddd7; border-radius: .75rem; background: #fff; }
    table { width: 100%; border-collapse: collapse; min-width: 720px; }
    caption { padding: .8rem 1rem; color: #5f6876; text-align: left; }
    th, td { border-bottom: 1px solid #e8e6e1; padding: .7rem .8rem; text-align: left; vertical-align: top; }
    thead th { background: #f0eee8; font-size: .78rem; white-space: nowrap; }
    tbody th { min-width: 120px; font-weight: 700; }
    small { display: block; margin-top: .2rem; color: #687181; font-weight: 500; }
    code { overflow-wrap: anywhere; color: #253a5c; }
    .status { display: inline-block; border-radius: 999px; padding: .2rem .55rem; font-size: .72rem; font-weight: 800; }
    .status.pass { background: #e7f4e9; color: #155d2a; }
    .status.review { background: #fff2d2; color: #704b00; }
    .status.fail { background: #fde7e5; color: #8e211a; }
    .meta, .links { color: #5f6876; font-size: .9rem; }
    .links { display: flex; flex-wrap: wrap; gap: .5rem 1rem; margin: 1rem 0; }
    a { color: #24518c; text-underline-offset: .18em; }
    a:focus-visible { outline: 3px solid #a97720; outline-offset: 3px; border-radius: 2px; }
    footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #d8d5ce; color: #5f6876; font-size: .85rem; }
    @media (max-width: 560px) { body { padding: 1rem .75rem; } .card { padding: .8rem; } }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">GITA · Unpublished content audit</p>
    <h1>Multilingual content-quality report</h1>
    <p class="meta">Generated ${escapeHtml(summary.generatedAt)} · ${escapeHtml(summary.recordCount)} records · ${escapeHtml(summary.issueGroupCount)} issue groups</p>
    <div class="notice" role="note">
      <strong>Automated review only — no publication approval</strong>
      PASS is not human, scholarly, Sanskrit, or native-speaker verification. No record is marked human-verified or publication-eligible.
      ${escapeHtml(sourceMessage)}
    </div>
    <section aria-labelledby="triage-heading">
      <h2 id="triage-heading">Dataset record triage</h2>
      <div class="cards">
        <div class="card"><span>PASS · automated checks only</span><strong>${escapeHtml(statusCounts.PASS)}</strong></div>
        <div class="card"><span>REVIEW · human follow-up required</span><strong>${escapeHtml(statusCounts.REVIEW)}</strong></div>
        <div class="card"><span>FAIL · deterministic gate</span><strong>${escapeHtml(statusCounts.FAIL)}</strong></div>
        <div class="card"><span>Total records</span><strong>${escapeHtml(summary.recordCount)}</strong></div>
      </div>
      <p class="meta">Selected verification scope: ${escapeHtml(selectionDetails.join(" · "))} · ${escapeHtml(selectedRecordCount)} records · PASS ${escapeHtml(selectedStatusCounts.PASS)} / REVIEW ${escapeHtml(selectedStatusCounts.REVIEW)} / FAIL ${escapeHtml(selectedStatusCounts.FAIL)}</p>
    </section>
    <p class="meta">Configured providers: ${escapeHtml(providers.join(", ") || "none")} · Agent disagreements: ${escapeHtml(disagreements.length)} · Correction proposals: ${escapeHtml(correctionProposalReport.proposalCount)} (never auto-applied)</p>
    <section aria-labelledby="language-heading">
      <h2 id="language-heading">Language coverage</h2>
      <div class="table-wrap">
        <table>
          <caption>Coverage and triage are audit outputs, not claims of language-review approval.</caption>
          <thead><tr><th scope="col">Language</th><th scope="col">Records</th><th scope="col">PASS</th><th scope="col">REVIEW</th><th scope="col">FAIL</th><th scope="col">Verification</th><th scope="col">Human review</th></tr></thead>
          <tbody>${languageRows}</tbody>
        </table>
      </div>
    </section>
    <section aria-labelledby="issues-heading">
      <h2 id="issues-heading">Issue groups</h2>
      <p class="meta">${escapeHtml(issueLimitNote)}</p>
      <div class="table-wrap">
        <table>
          <caption>Deterministic failures and evidence-backed review findings, grouped for triage.</caption>
          <thead><tr><th scope="col">Triage</th><th scope="col">Code</th><th scope="col">Language</th><th scope="col">Reference</th><th scope="col">Affected records</th><th scope="col">Finding</th></tr></thead>
          <tbody>${issueRows}</tbody>
        </table>
      </div>
    </section>
    <nav class="links" aria-label="Other report files">
      <a href="summary.json">Summary JSON</a>
      <a href="summary.md">Summary Markdown</a>
      <a href="language-summary.json">Language summary</a>
      <a href="issues.json">Complete issue list</a>
      <a href="agent-disagreements.json">Agent disagreements</a>
      <a href="correction-proposals.json">Correction proposals</a>
    </nav>
    <footer>Unpublished draft-quality audit. Deterministic failures cannot be overridden by AI output. Independent agents do not vote. Suggested corrections require human review; nothing is applied, imported, or published.</footer>
  </main>
</body>
</html>
`;
}

export function buildReportFiles(pipelineResult, correctionProposalReport) {
  const languageSummary = buildLanguageSummary(pipelineResult);
  const issues = {
    schemaVersion: 1,
    generatedAt: pipelineResult.generatedAt,
    countsByTriage: countIssuesByTriage(pipelineResult.issues),
    countsByAgent: issueCountsByAgent(pipelineResult.issues),
    issues: pipelineResult.issues,
  };
  const disagreements = {
    schemaVersion: 1,
    generatedAt: pipelineResult.generatedAt,
    policy: {
      consensusVoting: false,
      deterministicChecksAuthoritative: true,
      humanResolutionRequired: true,
    },
    disagreementCount: pipelineResult.disagreements.length,
    disagreements: pipelineResult.disagreements,
  };
  const summary = {
    ...pipelineResult.summary,
    issueGroupCount: pipelineResult.issues.length,
    issueCountsByTriage: countIssuesByTriage(pipelineResult.issues),
    disagreementCount: pipelineResult.disagreements.length,
    correctionProposalCount: correctionProposalReport.proposalCount,
  };
  const markdown = buildSummaryMarkdown(
    summary,
    languageSummary,
    pipelineResult.issues,
    pipelineResult.disagreements,
    correctionProposalReport,
  );
  const dashboard = buildQualityDashboardHtml(
    summary,
    languageSummary,
    pipelineResult.issues,
    pipelineResult.disagreements,
    correctionProposalReport,
  );
  return {
    "summary.json": summary,
    "summary.md": markdown,
    "quality-dashboard.html": dashboard,
    "language-summary.json": languageSummary,
    "issues.json": issues,
    "agent-disagreements.json": disagreements,
    "correction-proposals.json": correctionProposalReport,
  };
}
