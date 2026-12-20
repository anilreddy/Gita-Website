export function getLocalizedFields(record) {
  const fields = [];
  const add = (path, value, role = "localized_text") => {
    if (typeof value === "string" && value.trim()) {
      fields.push({ path, value, role });
    }
  };

  if (record?.kind === "verse") {
    add("translation.text", record.translation?.text);
    const items = record.wordMeanings?.items;
    if (Array.isArray(items)) {
      for (const [index, item] of items.entries()) {
        add(
          `wordMeanings.items[${index}].localizedMeaning`,
          item?.localizedMeaning ?? item?.meaning,
        );
        add(
          `wordMeanings.items[${index}].grammaticalNotes`,
          item?.grammaticalNotes,
          "supporting_note",
        );
        add(
          `wordMeanings.items[${index}].contextualNotes`,
          item?.contextualNotes,
          "supporting_note",
        );
      }
    }
    for (const field of [
      "simpleExplanation",
      "keyTeaching",
      "practicalApplication",
      "context",
    ]) {
      add(`explanation.${field}`, record.explanation?.[field]);
    }
  } else if (record?.kind === "daily_quote") {
    add("quote", record.quote);
    add("reflection", record.reflection);
  } else if (record?.kind === "wisdom_draft") {
    add("title", record.title);
    add("summary", record.summary);
    add("body", record.body);
    add("reflection", record.reflection);
  }

  return fields;
}

export function getFieldValue(record, path) {
  const exact = getLocalizedFields(record).find((field) => field.path === path);
  return exact?.value ?? null;
}

export function hasReviewableText(record) {
  return getLocalizedFields(record).some(
    ({ role }) => role === "localized_text",
  );
}

export function getProviderRecord(record) {
  const localizedFields = getLocalizedFields(record).map(
    ({ path, value, role }) => ({
      path,
      role,
      text: value,
    }),
  );
  return {
    id: record.id,
    kind: record.kind,
    language: record.language,
    chapter: record.chapter ?? null,
    verse: record.verse ?? null,
    reference: record.reference ?? null,
    expectedContentTypes: record.expectedContentTypes ?? [],
    source: {
      text: record.sourceText ?? null,
      iast: record.sourceIast ?? null,
      evidenceStatus:
        (record.sourceEvidenceAvailable ?? record.canonicalSourcePresent)
          ? "joined_to_supplied_source_bundle"
          : "unavailable",
      referenceEvidence: record.referenceEvidence ?? "not_provided",
    },
    quoteType: record.quoteType ?? null,
    contentOrigin: record.contentOrigin ?? null,
    fields: localizedFields,
  };
}
