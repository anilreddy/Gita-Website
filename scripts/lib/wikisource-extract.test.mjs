import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanVerseText } from './wikisource-extract.mjs';

test('removes invocation, chapter heading, and speaker attribution from opening verse', () => {
  assert.equal(
    cleanVerseText('ॐ श्रीपरमात्मने नमः अथ श्रीमद्भगवद्गीता प्रथमोऽध्यायः धृतराष्ट्र उवाच धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः । मामकाः पाण्डवाश्चैव किमकुर्वत संजय'),
    'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः । मामकाः पाण्डवाश्चैव किमकुर्वत संजय'
  );
});

test('removes speaker labels when they precede a verse without a chapter heading', () => {
  assert.equal(cleanVerseText('अर्जुन उवाच ज्यायसी चेत्कर्मणस्ते मता बुद्धिर्जनार्दन'), 'ज्यायसी चेत्कर्मणस्ते मता बुद्धिर्जनार्दन');
  assert.equal(cleanVerseText('श्रीभगवानुवाच कुतस्त्वा कश्मलमिदं'), 'कुतस्त्वा कश्मलमिदं');
  assert.equal(cleanVerseText('सञ्जय उवाच दृष्ट्वा तु पाण्डवानीकं'), 'दृष्ट्वा तु पाण्डवानीकं');
});

test('does not remove an ordinary verse-internal occurrence of उवाच', () => {
  const verse = 'भीष्मद्रोणप्रमुखतः सर्वेषां च महीक्षिताम् । उवाच पार्थ पश्यैतान्समवेतान्कुरूनिति';
  assert.equal(cleanVerseText(verse), verse);
});

test('normalizes whitespace and leaves ordinary verse text unchanged', () => {
  assert.equal(cleanVerseText('  धर्मक्षेत्रे   कुरुक्षेत्रे  '), 'धर्मक्षेत्रे कुरुक्षेत्रे');
});
