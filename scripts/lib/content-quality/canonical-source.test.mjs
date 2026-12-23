import test from "node:test";
import assert from "node:assert/strict";
import {
  parseWikisourceChapterWikitext,
  transliterateDevanagariToIast,
} from "./canonical-source.mjs";

test("extracts verse text and ignores commentary references", () => {
  const input = [
    "धृतराष्ट्र उवाच",
    "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।",
    "मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥१-१॥",
    "व्याख्याः",
    "।।1.1।।धर्मक्षेत्र इति विस्तृतम्।",
    "",
    "दृष्ट्वा तु पाण्डवानीकं व्यूढं दुर्योधनस्तदा । ॥१-२॥",
  ].join("\n");
  const records = parseWikisourceChapterWikitext(input, 1);
  assert.equal(records.length, 2);
  assert.equal(records[0].chapter, 1);
  assert.equal(records[0].verse, 1);
  assert.match(records[0].devanagari, /धर्मक्षेत्रे/u);
  assert.match(records[0].devanagari, /मामकाः/u);
  assert.doesNotMatch(records[0].devanagari, /^धृतराष्ट्र/u);
  assert.match(records[0].roman, /dharmakṣetre/u);
  assert.doesNotMatch(records[1].devanagari, /धर्मक्षेत्र इति/u);
});

test("ignores verse markers belonging to another chapter", () => {
  const records = parseWikisourceChapterWikitext(
    "योगस्थः कुरु कर्माणि सङ्गं त्यक्त्वा धनञ्जय ॥२-४८॥",
    1,
  );
  assert.deepEqual(records, []);
});

test("rejects duplicate verse markers", () => {
  assert.throws(
    () =>
      parseWikisourceChapterWikitext(
        "धर्मक्षेत्रे कुरुक्षेत्रे ॥१-१॥\nधर्मक्षेत्रे कुरुक्षेत्रे ॥१-१॥",
        1,
      ),
    /Duplicate source verse 1\.1/u,
  );
});

test("transliterates common Devanagari Sanskrit letters to IAST", () => {
  assert.equal(
    transliterateDevanagariToIast("धर्मक्षेत्रे कुरुक्षेत्रे"),
    "dharmakṣetre kurukṣetre",
  );
  assert.equal(transliterateDevanagariToIast("योगः"), "yogaḥ");
});
