import {
  LANGUAGE_REGISTRY,
  QUALITY_PROVIDER_ORDER,
} from "../../../src/lib/data/language-registry.ts";

export const QUALITY_LANGUAGES = LANGUAGE_REGISTRY;
export const QUALITY_PROVIDER_NAMES = QUALITY_PROVIDER_ORDER;
export const LANGUAGE_BY_CODE = new Map(
  QUALITY_LANGUAGES.map((language) => [language.code, language]),
);

const scriptPatternCache = new Map();

export function getLanguage(code) {
  return LANGUAGE_BY_CODE.get(String(code ?? "")) ?? null;
}

export function scriptPatternFor(languageOrScript) {
  const script =
    typeof languageOrScript === "string"
      ? languageOrScript
      : languageOrScript?.script;
  if (typeof script !== "string" || !script) {
    throw new TypeError("A target script is required.");
  }
  if (!scriptPatternCache.has(script)) {
    scriptPatternCache.set(script, new RegExp(`\\p{Script=${script}}`, "u"));
  }
  return scriptPatternCache.get(script);
}

export function resolveLanguageCodes(
  selection = "default",
  { mode = "generation" } = {},
) {
  if (!new Set(["generation", "audit", "verification"]).has(mode)) {
    throw new TypeError(`Unsupported language-selection mode: ${mode}.`);
  }
  const raw = String(selection ?? "default").trim();
  const normalized = raw.toLowerCase();
  const selected =
    normalized === "all"
      ? QUALITY_LANGUAGES.map(({ code }) => code)
      : normalized === "default" || normalized === ""
        ? QUALITY_LANGUAGES.filter(
            (language) => language.defaultGeneration,
          ).map(({ code }) => code)
        : raw
            .split(",")
            .map((code) => code.trim())
            .filter(Boolean);
  const duplicates = selected.filter(
    (code, index) => selected.indexOf(code) !== index,
  );
  if (duplicates.length) {
    throw new Error(
      `Language selection contains duplicates: ${[...new Set(duplicates)].join(", ")}.`,
    );
  }
  const unsupported = selected.filter((code) => !LANGUAGE_BY_CODE.has(code));
  if (unsupported.length) {
    throw new Error(
      `Unsupported language code(s): ${unsupported.join(", ")}. Supported codes: ${QUALITY_LANGUAGES.map(({ code }) => code).join(", ")}.`,
    );
  }
  if (!selected.length)
    throw new Error("Select at least one supported language.");
  return selected;
}

export function getDefaultGenerationLanguages() {
  return QUALITY_LANGUAGES.filter((language) => language.defaultGeneration).map(
    ({ code }) => code,
  );
}

export function getPhase8AuditLanguages() {
  return QUALITY_LANGUAGES.filter((language) => language.phase8DraftAudit).map(
    ({ code }) => code,
  );
}

export function getKnownContentGaps() {
  return QUALITY_LANGUAGES.flatMap((language) =>
    (language.knownContentGaps ?? []).map((gap) => ({
      ...gap,
      language: language.code,
    })),
  );
}

export function getConfiguredContentTypes(languageCode) {
  return getLanguage(languageCode)?.draftContentTypes ?? [];
}
