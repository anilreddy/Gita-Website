import type { Locale } from '$lib/types/locale';

export interface Chapter {
  number: number;
  sanskritTitle: string;
  transliteration: string;
  englishTitle: string;
  verseCount: number;
  summaryEn: string;
}

/** Chapter metadata only; no verse text or translations are bundled here. */
export const chapters: Chapter[] = [
  { number: 1, sanskritTitle: 'अर्जुनविषादयोग', transliteration: 'Arjuna Viṣāda Yoga', englishTitle: 'Arjuna’s Dilemma', verseCount: 47, summaryEn: 'On the battlefield, Arjuna confronts the moral and emotional weight of the conflict before him.' },
  { number: 2, sanskritTitle: 'साङ्ख्ययोग', transliteration: 'Sāṅkhya Yoga', englishTitle: 'The Yoga of Discernment', verseCount: 72, summaryEn: 'Krishna begins to guide Arjuna through grief, discernment, disciplined action, and steadiness.' },
  { number: 3, sanskritTitle: 'कर्मयोग', transliteration: 'Karma Yoga', englishTitle: 'The Yoga of Action', verseCount: 43, summaryEn: 'The dialogue considers action, responsibility, and how work can be undertaken without possessiveness.' },
  { number: 4, sanskritTitle: 'ज्ञानकर्मसंन्यासयोग', transliteration: 'Jñāna Karma Sannyāsa Yoga', englishTitle: 'Wisdom and Renunciation of Action', verseCount: 42, summaryEn: 'Krishna reflects on the transmission of wisdom, action, and the understanding that shapes it.' },
  { number: 5, sanskritTitle: 'कर्मसंन्यासयोग', transliteration: 'Karma Sannyāsa Yoga', englishTitle: 'Renunciation and Action', verseCount: 29, summaryEn: 'Renunciation and engaged action are compared as paths toward clarity and inner freedom.' },
  { number: 6, sanskritTitle: 'ध्यानयोग', transliteration: 'Dhyāna Yoga', englishTitle: 'The Yoga of Meditation', verseCount: 47, summaryEn: 'The chapter explores disciplined practice, meditation, balance, and the training of attention.' },
  { number: 7, sanskritTitle: 'ज्ञानविज्ञानयोग', transliteration: 'Jñāna Vijñāna Yoga', englishTitle: 'Knowledge and Realisation', verseCount: 30, summaryEn: 'Krishna describes knowledge, experience, and the ways people seek understanding.' },
  { number: 8, sanskritTitle: 'अक्षरब्रह्मयोग', transliteration: 'Akṣara Brahma Yoga', englishTitle: 'The Imperishable Brahman', verseCount: 28, summaryEn: 'The conversation turns to remembrance, the imperishable, and the final moment of life.' },
  { number: 9, sanskritTitle: 'राजविद्याराजगुह्ययोग', transliteration: 'Rāja Vidyā Rāja Guhya Yoga', englishTitle: 'The Royal Knowledge and Secret', verseCount: 34, summaryEn: 'A teaching on trust, devotion, and the presence of the sacred in ordinary life.' },
  { number: 10, sanskritTitle: 'विभूतियोग', transliteration: 'Vibhūti Yoga', englishTitle: 'The Yoga of Divine Manifestations', verseCount: 42, summaryEn: 'Krishna speaks of extraordinary forms through which the divine may be contemplated.' },
  { number: 11, sanskritTitle: 'विश्वरूपदर्शनयोग', transliteration: 'Viśvarūpa Darśana Yoga', englishTitle: 'The Vision of the Universal Form', verseCount: 55, summaryEn: 'Arjuna receives a vision of a vast universal form and responds to its scale and force.' },
  { number: 12, sanskritTitle: 'भक्तियोग', transliteration: 'Bhakti Yoga', englishTitle: 'The Yoga of Devotion', verseCount: 20, summaryEn: 'The dialogue considers devotion and qualities associated with a steady, compassionate life.' },
  { number: 13, sanskritTitle: 'क्षेत्रक्षेत्रज्ञविभागयोग', transliteration: 'Kṣetra Kṣetrajña Vibhāga Yoga', englishTitle: 'The Field and Its Knower', verseCount: 34, summaryEn: 'The body, awareness, and knowledge are explored through the metaphor of field and knower.' },
  { number: 14, sanskritTitle: 'गुणत्रयविभागयोग', transliteration: 'Guṇatraya Vibhāga Yoga', englishTitle: 'The Three Qualities', verseCount: 27, summaryEn: 'The chapter examines three qualities described as shaping experience and action.' },
  { number: 15, sanskritTitle: 'पुरुषोत्तमयोग', transliteration: 'Puruṣottama Yoga', englishTitle: 'The Supreme Person', verseCount: 20, summaryEn: 'An image of an inverted tree frames reflection on the world, the self, and the supreme.' },
  { number: 16, sanskritTitle: 'दैवासुरसम्पद्विभागयोग', transliteration: 'Daivāsura Sampad Vibhāga Yoga', englishTitle: 'Divine and Asuric Qualities', verseCount: 24, summaryEn: 'The text contrasts qualities it associates with constructive and harmful dispositions.' },
  { number: 17, sanskritTitle: 'श्रद्धात्रयविभागयोग', transliteration: 'Śraddhātraya Vibhāga Yoga', englishTitle: 'The Threefold Nature of Faith', verseCount: 28, summaryEn: 'Faith and everyday choices are considered through the framework of the three qualities.' },
  { number: 18, sanskritTitle: 'मोक्षसंन्यासयोग', transliteration: 'Mokṣa Sannyāsa Yoga', englishTitle: 'Liberation and Renunciation', verseCount: 78, summaryEn: 'The final chapter revisits action, knowledge, devotion, choice, and the larger dialogue.' }
];

export const TOTAL_VERSES = chapters.reduce((sum, chapter) => sum + chapter.verseCount, 0);

export function getChapter(number: number): Chapter | undefined {
  return chapters.find((chapter) => chapter.number === number);
}

export function chapterDisplayTitle(chapter: Chapter, locale: Locale): string {
  return locale === 'en' ? chapter.englishTitle : chapter.sanskritTitle;
}

export function chapterDescription(chapter: Chapter, locale: Locale): string | null {
  return locale === 'en' ? chapter.summaryEn : null;
}
