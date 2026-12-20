export const LANGUAGE_REGISTRY = [
  {
    code: "en",
    name: "English",
    nativeName: "English",
    script: "Latin",
    writingDirection: "ltr",
    modelEnvSuffix: "EN",
    providerSuitability: "not_benchmarked",
    defaultGeneration: true,
    phase8DraftAudit: true,
    draftContentTypes: [
      "translation",
      "word_meaning",
      "simple_explanation",
      "daily_quote",
      "wisdom_draft",
    ],
    terminologyReviewTerms: [
      "dharma",
      "karma",
      "yoga",
      "ātman",
      "brahman",
      "mokṣa",
    ],
    preferredTerms: [],
    avoidedTerms: [],
    terminologyReviewNote:
      "No reviewer-approved English Gita terminology glossary is configured. Treat each listed concept as a context-sensitive review flag, not a prescribed rendering.",
    validation: {
      unicodeNormalization: "NFC",
      requiredScript: "Latin",
      minimumTargetScriptLetters: 1,
      scriptMixPolicy:
        "Allow Sanskrit names and quotations when contextually necessary; require readable English prose.",
    },
    grammarCriteria:
      "Use grammatical, idiomatic contemporary English with clear clause relationships and consistent register.",
    evaluationCriteria: {
      translation:
        "Preserve the supplied source meaning, negation, agency, and logical relations without commentary or additions.",
      nativeLanguage:
        "Prefer natural contemporary English rather than Sanskrit-shaped word order; keep register consistent and accessible.",
      semantic:
        "Distinguish what the source states from interpretation; flag any ungrounded doctrinal or historical claim.",
      adversarial:
        "Look for subtle reversals, omitted qualifications, invented certainty, sectarian framing, and plausible-sounding mistranslations.",
    },
    explanationSections: {
      teaching: "Key teaching",
      application: "Practical application",
      context: "Context",
    },
  },
  {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    script: "Telugu",
    writingDirection: "ltr",
    modelEnvSuffix: "TE",
    providerSuitability: "not_benchmarked",
    defaultGeneration: true,
    phase8DraftAudit: true,
    draftContentTypes: [
      "translation",
      "word_meaning",
      "simple_explanation",
      "daily_quote",
    ],
    knownContentGaps: [
      {
        collection: "wordMeanings",
        chapter: 15,
        verse: 13,
        reason:
          "Intentionally withheld; do not invent a replacement Telugu gloss without evidence.",
      },
    ],
    terminologyReviewTerms: [
      "dharma",
      "karma",
      "yoga",
      "ātman",
      "brahman",
      "mokṣa",
    ],
    preferredTerms: [],
    avoidedTerms: [],
    terminologyReviewNote:
      "No reviewer-approved Telugu Gita terminology glossary is configured. Treat each listed concept as a context-sensitive review flag, not a prescribed rendering.",
    validation: {
      unicodeNormalization: "NFC",
      requiredScript: "Telugu",
      minimumTargetScriptLetters: 1,
      scriptMixPolicy:
        "Require Telugu prose; allow Sanskrit source words, names, and established borrowings where appropriate.",
    },
    grammarCriteria:
      "Use natural Telugu syntax, appropriate case markers and verb agreement, and consistent respectful register.",
    evaluationCriteria: {
      translation:
        "Preserve the supplied source meaning, negation, agency, and logical relations without commentary or additions.",
      nativeLanguage:
        "Check idiomatic Telugu word order, case marking, verb agreement, and natural register rather than literal Sanskrit calques.",
      semantic:
        "Distinguish source meaning from interpretation; flag unsupported doctrinal claims and unresolved terminology choices.",
      adversarial:
        "Look for subtle reversals, omitted qualifications, invented certainty, sectarian framing, and plausible-sounding mistranslations.",
    },
    explanationSections: {
      teaching: "ముఖ్య బోధన",
      application: "ఆచరణలో అన్వయం",
      context: "సందర్భం",
    },
  },
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    script: "Devanagari",
    writingDirection: "ltr",
    modelEnvSuffix: "HI",
    providerSuitability: "not_benchmarked",
    defaultGeneration: true,
    phase8DraftAudit: true,
    draftContentTypes: [
      "translation",
      "word_meaning",
      "simple_explanation",
      "daily_quote",
    ],
    terminologyReviewTerms: [
      "dharma",
      "karma",
      "yoga",
      "ātman",
      "brahman",
      "mokṣa",
    ],
    preferredTerms: [],
    avoidedTerms: [],
    terminologyReviewNote:
      "No reviewer-approved Hindi Gita terminology glossary is configured. Treat each listed concept as a context-sensitive review flag, not a prescribed rendering.",
    validation: {
      unicodeNormalization: "NFC",
      requiredScript: "Devanagari",
      minimumTargetScriptLetters: 1,
      scriptMixPolicy:
        "Require Devanagari prose; allow Sanskrit source words, names, and established borrowings where appropriate.",
    },
    grammarCriteria:
      "Use natural Hindi syntax, correct gender/number agreement, and a clear register suited to general readers.",
    evaluationCriteria: {
      translation:
        "Preserve the supplied source meaning, negation, agency, and logical relations without commentary or additions.",
      nativeLanguage:
        "Check idiomatic Hindi word order, postpositions, gender and number agreement, and a consistent register.",
      semantic:
        "Distinguish source meaning from interpretation; flag unsupported doctrinal claims and unresolved terminology choices.",
      adversarial:
        "Look for subtle reversals, omitted qualifications, invented certainty, sectarian framing, and plausible-sounding mistranslations.",
    },
    explanationSections: {
      teaching: "मुख्य शिक्षा",
      application: "व्यावहारिक उपयोग",
      context: "संदर्भ",
    },
  },
  {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    script: "Kannada",
    writingDirection: "ltr",
    modelEnvSuffix: "KN",
    providerSuitability: "not_benchmarked",
    defaultGeneration: false,
    phase8DraftAudit: false,
    draftContentTypes: [],
    terminologyReviewTerms: [
      "dharma",
      "karma",
      "yoga",
      "ātman",
      "brahman",
      "mokṣa",
    ],
    preferredTerms: [],
    avoidedTerms: [],
    terminologyReviewNote:
      "No reviewer-approved Kannada Gita terminology glossary is configured. Treat each listed concept as a context-sensitive review flag, not a prescribed rendering.",
    validation: {
      unicodeNormalization: "NFC",
      requiredScript: "Kannada",
      minimumTargetScriptLetters: 1,
      scriptMixPolicy:
        "Require Kannada prose; allow Sanskrit source words, names, and established borrowings where appropriate.",
    },
    grammarCriteria:
      "Use natural Kannada syntax, appropriate case suffixes and verb inflection, and consistent register.",
    evaluationCriteria: {
      translation:
        "Preserve the supplied source meaning, negation, agency, and logical relations without commentary or additions.",
      nativeLanguage:
        "Check idiomatic Kannada word order, case suffixes, verb inflection, and natural register rather than literal Sanskrit calques.",
      semantic:
        "Distinguish source meaning from interpretation; flag unsupported doctrinal claims and unresolved terminology choices.",
      adversarial:
        "Look for subtle reversals, omitted qualifications, invented certainty, sectarian framing, and plausible-sounding mistranslations.",
    },
    explanationSections: {
      teaching: "ಮುಖ್ಯ ಬೋಧನೆ",
      application: "ಪ್ರಾಯೋಗಿಕ ಅನ್ವಯ",
      context: "ಸಂದರ್ಭ",
    },
  },
  {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    script: "Tamil",
    writingDirection: "ltr",
    modelEnvSuffix: "TA",
    providerSuitability: "not_benchmarked",
    defaultGeneration: false,
    phase8DraftAudit: false,
    draftContentTypes: [],
    terminologyReviewTerms: [
      "dharma",
      "karma",
      "yoga",
      "ātman",
      "brahman",
      "mokṣa",
    ],
    preferredTerms: [],
    avoidedTerms: [],
    terminologyReviewNote:
      "No reviewer-approved Tamil Gita terminology glossary is configured. Treat each listed concept as a context-sensitive review flag, not a prescribed rendering.",
    validation: {
      unicodeNormalization: "NFC",
      requiredScript: "Tamil",
      minimumTargetScriptLetters: 1,
      scriptMixPolicy:
        "Require Tamil prose; allow Sanskrit source words, names, and established borrowings where appropriate.",
    },
    grammarCriteria:
      "Use natural Tamil syntax, appropriate case and verbal morphology, and a consistent literary register.",
    evaluationCriteria: {
      translation:
        "Preserve the supplied source meaning, negation, agency, and logical relations without commentary or additions.",
      nativeLanguage:
        "Check idiomatic Tamil syntax, case marking, verbal morphology, and register; avoid mechanical calques.",
      semantic:
        "Distinguish source meaning from interpretation; flag unsupported doctrinal claims and unresolved terminology choices.",
      adversarial:
        "Look for subtle reversals, omitted qualifications, invented certainty, sectarian framing, and plausible-sounding mistranslations.",
    },
    explanationSections: {
      teaching: "முக்கியக் கருத்து",
      application: "நடைமுறைப் பயன்பாடு",
      context: "சூழல்",
    },
  },
  {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    script: "Malayalam",
    writingDirection: "ltr",
    modelEnvSuffix: "ML",
    providerSuitability: "not_benchmarked",
    defaultGeneration: false,
    phase8DraftAudit: false,
    draftContentTypes: [],
    terminologyReviewTerms: [
      "dharma",
      "karma",
      "yoga",
      "ātman",
      "brahman",
      "mokṣa",
    ],
    preferredTerms: [],
    avoidedTerms: [],
    terminologyReviewNote:
      "No reviewer-approved Malayalam Gita terminology glossary is configured. Treat each listed concept as a context-sensitive review flag, not a prescribed rendering.",
    validation: {
      unicodeNormalization: "NFC",
      requiredScript: "Malayalam",
      minimumTargetScriptLetters: 1,
      scriptMixPolicy:
        "Require Malayalam prose; allow Sanskrit source words, names, and established borrowings where appropriate.",
    },
    grammarCriteria:
      "Use natural Malayalam syntax, appropriate case marking and verb agreement, and a consistent register.",
    evaluationCriteria: {
      translation:
        "Preserve the supplied source meaning, negation, agency, and logical relations without commentary or additions.",
      nativeLanguage:
        "Check idiomatic Malayalam syntax, case marking, verb agreement, and register; avoid mechanical Sanskrit calques.",
      semantic:
        "Distinguish source meaning from interpretation; flag unsupported doctrinal claims and unresolved terminology choices.",
      adversarial:
        "Look for subtle reversals, omitted qualifications, invented certainty, sectarian framing, and plausible-sounding mistranslations.",
    },
    explanationSections: {
      teaching: "പ്രധാന ആശയം",
      application: "പ്രായോഗിക പ്രയോഗം",
      context: "സന്ദർഭം",
    },
  },
] as const;

export const QUALITY_PROVIDER_ORDER = [
  "gemini",
  "nvidia",
  "openai-compatible",
] as const;

export type LanguageConfig = (typeof LANGUAGE_REGISTRY)[number];
export type Locale = LanguageConfig["code"];
export type QualityProviderName = (typeof QUALITY_PROVIDER_ORDER)[number];
