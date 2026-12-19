import { CANONICAL_VERSE_COUNTS } from "../sanskrit-audit.mjs";

const API_URL = "https://sa.wikisource.org/w/api.php";
const ROOT_TITLE = "भगवद्गीता";
const USER_AGENT =
  "GitaWebsiteContentVerifier/1.0 (canonical source recovery; see repository README)";
const DEVANAGARI_DIGITS = "०१२३४५६७८९";

const CONSONANTS = Object.freeze({
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ṅ",
  च: "c", छ: "ch", ज: "j", झ: "jh", ञ: "ñ",
  ट: "ṭ", ठ: "ṭh", ड: "ḍ", ढ: "ḍh", ण: "ṇ",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v", श: "ś",
  ष: "ṣ", स: "s", ह: "h", ळ: "ḷ",
});
const INDEPENDENT_VOWELS = Object.freeze({
  अ: "a", आ: "ā", इ: "i", ई: "ī", उ: "u", ऊ: "ū",
  ऋ: "ṛ", ॠ: "ṝ", ऌ: "ḷ", ॡ: "ḹ", ए: "e", ऐ: "ai",
  ओ: "o", औ: "au",
});
const VOWEL_SIGNS = Object.freeze({
  "ा": "ā", "ि": "i", "ी": "ī", "ु": "u", "ू": "ū", "ृ": "ṛ",
  "ॄ": "ṝ", "ॢ": "ḷ", "ॣ": "ḹ", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
});

function toNumber(value) {
  return [...String(value)].reduce((number, digit) => {
    const index = DEVANAGARI_DIGITS.indexOf(digit);
    if (index < 0) throw new Error("Invalid Devanagari numeral.");
    return number * 10 + index;
  }, 0);
}

function decodeEntities(value) {
  return value
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;/giu, "'");
}

function stripWikitext(value) {
  return decodeEntities(
    value
      .replace(/<!--[\s\S]*?-->/gu, " ")
      .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/giu, " ")
      .replace(/<[^>]+>/gu, " ")
      .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/gu, "$2")
      .replace(/\[\[([^\]]+)\]\]/gu, "$1")
      .replace(/\{\{[^{}]*\}\}/gu, " ")
      .replace(/'''?/gu, "")
      .replace(/&nbsp;/giu, " "),
  )
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .trim();
}

export function transliterateDevanagariToIast(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new TypeError("A non-empty Devanagari Sanskrit verse is required.");
  }
  const characters = [...input.normalize("NFC")];
  let output = "";
  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index];
    if (Object.hasOwn(CONSONANTS, character)) {
      output += CONSONANTS[character];
      const next = characters[index + 1];
      if (Object.hasOwn(VOWEL_SIGNS, next)) {
        output += VOWEL_SIGNS[next];
        index += 1;
      } else if (next === "्") {
        index += 1;
      } else {
        output += "a";
      }
      continue;
    }
    if (Object.hasOwn(INDEPENDENT_VOWELS, character)) {
      output += INDEPENDENT_VOWELS[character];
      continue;
    }
    if (character === "ं" || character === "ँ") output += "ṃ";
    else if (character === "ः") output += "ḥ";
    else if (character === "ऽ") output += "’";
    else if (character === "।") output += "|";
    else if (character === "॥") output += "||";
    else if (character === "्" || Object.hasOwn(VOWEL_SIGNS, character)) {
      continue;
    } else {
      output += character;
    }
  }
  return output.replace(/\s+/gu, " ").trim();
}

export function parseWikisourceChapterWikitext(wikitext, expectedChapter) {
  if (typeof wikitext !== "string") {
    throw new TypeError("Wikisource chapter content must be a string.");
  }
  const verses = new Map();
  let pendingLines = [];
  for (const line of wikitext.split(/\r?\n/u)) {
    const marker = /॥\s*([०-९]+)\s*[-–.]\s*([०-९]+)\s*॥/u.exec(line);
    if (!marker) {
      if (line.trim()) pendingLines.push(line);
      else pendingLines = [];
      continue;
    }
    const chapter = toNumber(marker[1]);
    const verse = toNumber(marker[2]);
    if (chapter !== expectedChapter) {
      pendingLines = [];
      continue;
    }
    const sourceLines = [
      ...pendingLines.filter(
        (candidate) =>
          /[।॥]\s*$/u.test(candidate.trim()) &&
          !candidate.includes("।।") &&
          !candidate.includes("व्याख्या"),
      ),
      line.slice(0, marker.index),
    ];
    pendingLines = [];
    const devanagari = stripWikitext(sourceLines.join(" ")).replace(
      /^(?:श्रीभगवानुवाच|धृतराष्ट्र\s*उवाच|सञ्जय\s*उवाच|संजय\s*उवाच|अर्जुन\s*उवाच|भीष्म\s*उवाच)\s*/u,
      "",
    );
    if (!devanagari || !/\p{Script=Devanagari}/u.test(devanagari)) continue;
    if (verses.has(verse)) {
      throw new Error("Duplicate source verse " + chapter + "." + verse + ".");
    }
    verses.set(verse, {
      chapter,
      verse,
      devanagari,
      roman: transliterateDevanagariToIast(devanagari),
    });
  }
  return [...verses.values()].sort((a, b) => a.verse - b.verse);
}

async function pause(milliseconds) {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function requestJson(parameters) {
  const url = new URL(API_URL);
  for (const [key, value] of Object.entries(parameters)) {
    url.searchParams.set(key, String(value));
  }
  let lastError;
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(30_000),
      });
      if (new URL(response.url).hostname !== "sa.wikisource.org") {
        const error = new Error("Wikisource API redirected outside its trusted host.");
        error.retryable = false;
        throw error;
      }
      if (!response.ok) {
        const error = new Error(
          "Wikisource API returned HTTP " + response.status +
            (response.statusText ? " " + response.statusText : "") + ".",
        );
        const retryable = response.status === 429 || response.status >= 500;
        error.retryable = retryable;
        lastError = error;
        if (!retryable) throw error;

        const retryAfter = response.headers.get("retry-after");
        const retryAfterSeconds = Number(retryAfter);
        const retryAfterDate = retryAfter ? Date.parse(retryAfter) : NaN;
        const retryAfterMs =
          Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? retryAfterSeconds * 1000
            : Number.isFinite(retryAfterDate)
              ? Math.max(0, retryAfterDate - Date.now())
              : 0;
        const backoffMs = Math.min(1000 * (2 ** attempt), 10_000);
        await pause(Math.min(retryAfterMs || backoffMs, 60_000));
        continue;
      }
      const text = await response.text();
      if (text.length > 8_000_000) {
        const error = new Error("Wikisource API response exceeded the 8 MB safety limit.");
        error.retryable = false;
        throw error;
      }
      const decoded = JSON.parse(text);
      if (decoded?.error) {
        const error = new Error(
          "Wikisource API error: " + String(decoded.error.code ?? "unknown"),
        );
        error.retryable = false;
        throw error;
      }
      return decoded;
    } catch (error) {
      lastError = error;
      if (error?.retryable === false) {
        throw new Error(
          "Unable to retrieve the pinned Wikisource source: " +
            (error instanceof Error ? error.message : String(error)),
          { cause: error },
        );
      }
      if (attempt < maxAttempts - 1) {
        await pause(Math.min(500 * (2 ** attempt), 8_000));
      }
    }
  }
  throw new Error(
    "Unable to retrieve the pinned Wikisource source after " + maxAttempts +
      " attempts: " +
      (lastError instanceof Error ? lastError.message : "unknown network or HTTP error"),
    { cause: lastError },
  );
}

async function getRevision(title) {
  const result = await requestJson({
    action: "query",
    prop: "revisions",
    titles: title,
    redirects: 1,
    rvprop: "ids|timestamp|content",
    rvslots: "main",
    format: "json",
    formatversion: 2,
  });
  const page = result?.query?.pages?.[0];
  const revision = page?.revisions?.[0];
  const content = revision?.slots?.main?.content;
  if (page?.missing || !revision || typeof content !== "string") {
    throw new Error("Wikisource page is missing or has no readable wikitext: " + title);
  }
  return {
    title: page.title,
    revisionId: revision.revid,
    timestamp: revision.timestamp,
    content,
  };
}

async function getChapterTitles() {
  const result = await requestJson({
    action: "parse",
    page: ROOT_TITLE,
    prop: "links",
    format: "json",
    formatversion: 2,
  });
  const links = result?.parse?.links;
  if (!Array.isArray(links)) {
    throw new Error("Could not discover chapter links from the Sanskrit Wikisource index.");
  }
  const titles = links
    .filter((link) => link.ns === 0 && String(link.title ?? "").startsWith(ROOT_TITLE + "/"))
    .map((link) => link.title);
  if (titles.length !== CANONICAL_VERSE_COUNTS.length) {
    throw new Error(
      "Expected " + CANONICAL_VERSE_COUNTS.length +
      " chapter links from Wikisource, received " + titles.length + ".",
    );
  }
  return titles;
}

export async function recoverCanonicalSanskritBundle({ now = new Date() } = {}) {
  const root = await getRevision(ROOT_TITLE);
  const chapterTitles = await getChapterTitles();
  const verses = [];
  const chapterRevisions = [];
  const seenChapters = new Set();
  for (let index = 0; index < chapterTitles.length; index += 1) {
    if (index > 0) await pause(1_000);
    const page = await getRevision(chapterTitles[index]);
    const firstMarker = /॥\s*([०-९]+)\s*[-–.]\s*[०-९]+\s*॥/u.exec(page.content);
    if (!firstMarker) {
      throw new Error("Could not determine chapter number from source page: " + page.title);
    }
    const chapter = toNumber(firstMarker[1]);
    if (chapter < 1 || chapter > CANONICAL_VERSE_COUNTS.length || seenChapters.has(chapter)) {
      throw new Error("Wikisource chapter pages contain an invalid or duplicate chapter number: " + chapter);
    }
    seenChapters.add(chapter);
    const chapterVerses = parseWikisourceChapterWikitext(page.content, chapter);
    const expected = CANONICAL_VERSE_COUNTS[chapter - 1];
    if (chapterVerses.length !== expected) {
      throw new Error(
        "Chapter " + chapter + " expected " + expected +
        " verse records but Wikisource yielded " + chapterVerses.length +
        ". No source bundle was written.",
      );
    }
    verses.push(...chapterVerses);
    chapterRevisions.push({
      chapter,
      title: page.title,
      revisionId: page.revisionId,
      timestamp: page.timestamp,
    });
  }
  if (seenChapters.size !== CANONICAL_VERSE_COUNTS.length || verses.length !== 700) {
    throw new Error("Canonical source recovery expected exactly 700 verses across chapters 1–18.");
  }
  chapterRevisions.sort((a, b) => a.chapter - b.chapter);
  verses.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
  return {
    schemaVersion: 1,
    contentType: "canonical_sanskrit_source",
    generatedAt: now.toISOString(),
    source: {
      editionTitle: "Bhagavad Gita — Sanskrit Wikisource transcription",
      sourceUrl: "https://sa.wikisource.org/wiki/भगवद्गीता",
      sourceRevision:
        "root=" + root.revisionId + "; chapters=" +
        chapterRevisions.map((item) => item.chapter + ":" + item.revisionId).join(","),
      sourceLicense: "CC BY-SA 4.0",
      sourceAttribution:
        "Sanskrit Wikisource contributors. Adapted by extracting verse text and generating IAST transliteration. Chapter-level revision identifiers are recorded in sourceRevision.",
      rightsReviewStatus: "pending",
      rootRevisionTimestamp: root.timestamp,
      chapterRevisions,
    },
    verses,
  };
}
