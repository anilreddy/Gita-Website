const TELUGU = /\p{Script=Telugu}/u;
const TELUGU_ONLY = /^[\p{Script=Telugu}\p{M}\p{P}\p{N}\p{Zs}]+$/u;

export function validateTeluguGloss(gloss) {
  if (!gloss || typeof gloss !== 'object' || Array.isArray(gloss)) {
    throw new Error('Gloss must be a JSON object.');
  }
  const required = ['meaning', 'grammaticalNotes', 'contextualNotes'];
  const keys = Object.keys(gloss).sort();
  if (keys.join(',') !== [...required].sort().join(',')) {
    throw new Error('Gloss must contain exactly: ' + required.join(', ') + '.');
  }

  const limits = { meaning: 80, grammaticalNotes: 500, contextualNotes: 500 };
  for (const field of required) {
    const value = gloss[field];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(field + ' must be a non-empty string.');
    }
    const clean = value.trim();
    if (clean.length > limits[field]) {
      throw new Error(field + ' exceeds the ' + limits[field] + '-character limit.');
    }
    if (!TELUGU.test(clean) || !TELUGU_ONLY.test(clean)) {
      throw new Error(field + ' must use Telugu script only; Latin, Devanagari, and other scripts are not accepted.');
    }
    if (/[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(clean)) {
      throw new Error(field + ' contains invalid or control characters.');
    }
  }
  if (gloss.meaning.trim() !== 'అయి') {
    throw new Error('For भूत्वा in Bhagavad Gita 15.13, the approved concise Telugu lexical gloss is "అయి".');
  }
  return {
    meaning: gloss.meaning.trim(),
    grammaticalNotes: gloss.grammaticalNotes.trim(),
    contextualNotes: gloss.contextualNotes.trim()
  };
}
