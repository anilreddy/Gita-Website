import type { Locale } from '$lib/types/locale';

export interface VerseReference {
  chapter: number;
  verse: number;
}

export interface WisdomTopic {
  slug: string;
  title: Record<Locale, string>;
  descriptionEn: string;
  references: VerseReference[];
}

/** Editorial topic links only. They are not verse quotations or translations. */
export const wisdomTopics: WisdomTopic[] = [
  {
    slug: 'controlling-the-mind',
    title: { en: 'Steadying the mind', te: 'మనస్సును స్థిరపరచడం', hi: 'मन को स्थिर करना', kn: 'ಮನಸ್ಸನ್ನು ಸ್ಥಿರಗೊಳಿಸುವುದು', ta: 'மனத்தை நிலைநிறுத்துதல்', ml: 'മനസ്സിനെ സ്ഥിരപ്പെടുത്തൽ' },
    descriptionEn: 'A reading path around attention, practice, and the mind’s movement.',
    references: [{ chapter: 6, verse: 5 }, { chapter: 6, verse: 6 }, { chapter: 6, verse: 26 }]
  },
  {
    slug: 'overcoming-anger',
    title: { en: 'Meeting anger', te: 'కోపాన్ని ఎదుర్కోవడం', hi: 'क्रोध को समझना', kn: 'ಕೋಪವನ್ನು ಅರಿಯುವುದು', ta: 'கோபத்தை எதிர்கொள்வது', ml: 'കോപത്തെ നേരിടൽ' },
    descriptionEn: 'A path through the Gita’s discussion of desire, anger, and discernment.',
    references: [{ chapter: 2, verse: 62 }, { chapter: 2, verse: 63 }]
  },
  {
    slug: 'fear-and-uncertainty',
    title: { en: 'Fear and uncertainty', te: 'భయం, అనిశ్చితి', hi: 'भय और अनिश्चितता', kn: 'ಭಯ ಮತ್ತು ಅನಿಶ್ಚಿತತೆ', ta: 'அச்சமும் நிச்சயமின்மையும்', ml: 'ഭയവും അനിശ്ചിതത്വവും' },
    descriptionEn: 'Read passages that invite reflection when the way forward feels unclear.',
    references: [{ chapter: 4, verse: 10 }, { chapter: 18, verse: 58 }]
  },
  {
    slug: 'karma-and-duty',
    title: { en: 'Karma and duty', te: 'కర్మ, కర్తవ్యం', hi: 'कर्म और कर्तव्य', kn: 'ಕರ್ಮ ಮತ್ತು ಕರ್ತವ್ಯ', ta: 'கர்மமும் கடமையும்', ml: 'കർമ്മവും കടമയും' },
    descriptionEn: 'Explore action, responsibility, and the place of intention.',
    references: [{ chapter: 2, verse: 47 }, { chapter: 3, verse: 19 }, { chapter: 18, verse: 47 }]
  },
  {
    slug: 'attachment-and-detachment',
    title: { en: 'Attachment and letting go', te: 'ఆసక్తి, అనాసక్తి', hi: 'आसक्ति और अनासक्ति', kn: 'ಆಸಕ್ತಿ ಮತ್ತು ಅನಾಸಕ್ತಿ', ta: 'பற்றும் பற்றின்மையும்', ml: 'ആസക്തിയും വിരക്തിയും' },
    descriptionEn: 'A reading path on care, action, and the difference between commitment and clinging.',
    references: [{ chapter: 2, verse: 48 }, { chapter: 5, verse: 10 }, { chapter: 12, verse: 13 }]
  },
  {
    slug: 'relationships',
    title: { en: 'Relationships', te: 'సంబంధాలు', hi: 'संबंध', kn: 'ಸಂಬಂಧಗಳು', ta: 'உறவுகள்', ml: 'ബന്ധങ്ങൾ' },
    descriptionEn: 'Consider how steadiness, empathy, and regard for others appear in the text.',
    references: [{ chapter: 6, verse: 32 }, { chapter: 12, verse: 13 }, { chapter: 12, verse: 14 }]
  },
  {
    slug: 'happiness-and-suffering',
    title: { en: 'Happiness and suffering', te: 'సుఖం, దుఃఖం', hi: 'सुख और दुःख', kn: 'ಸುಖ ಮತ್ತು ದುಃಖ', ta: 'இன்பமும் துன்பமும்', ml: 'സുഖവും ദുഃഖവും' },
    descriptionEn: 'Read reflections on change, experience, and a less fragile sense of well-being.',
    references: [{ chapter: 2, verse: 14 }, { chapter: 5, verse: 22 }, { chapter: 6, verse: 21 }]
  },
  {
    slug: 'discipline',
    title: { en: 'Discipline and practice', te: 'క్రమశిక్షణ, సాధన', hi: 'अनुशासन और अभ्यास', kn: 'ಶಿಸ್ತು ಮತ್ತು ಅಭ್ಯಾಸ', ta: 'ஒழுக்கமும் பயிற்சியும்', ml: 'അച്ചടക്കവും അഭ്യാസവും' },
    descriptionEn: 'A practical sequence about balance, repeated effort, and attention.',
    references: [{ chapter: 6, verse: 16 }, { chapter: 6, verse: 17 }, { chapter: 6, verse: 35 }]
  },
  {
    slug: 'compassion',
    title: { en: 'Compassion', te: 'కరుణ', hi: 'करुणा', kn: 'ಕರುಣೆ', ta: 'கருணை', ml: 'കരുണ' },
    descriptionEn: 'Explore passages connected with non-harm, kindness, and care.',
    references: [{ chapter: 12, verse: 13 }, { chapter: 16, verse: 2 }]
  },
  {
    slug: 'purpose-of-life',
    title: { en: 'Purpose and meaningful work', te: 'జీవిత లక్ష్యం, అర్థవంతమైన పని', hi: 'जीवन का उद्देश्य और सार्थक कर्म', kn: 'ಜೀವನದ ಉದ್ದೇಶ ಮತ್ತು ಅರ್ಥಪೂರ್ಣ ಕೆಲಸ', ta: 'வாழ்வின் நோக்கமும் பொருளுள்ள செயலும்', ml: 'ജീവിതലക്ഷ്യവും അർത്ഥവത്തായ പ്രവർത്തിയും' },
    descriptionEn: 'A path through vocation, contribution, and acting with care.',
    references: [{ chapter: 3, verse: 35 }, { chapter: 18, verse: 46 }]
  },
  {
    slug: 'ego-and-pride',
    title: { en: 'Ego and pride', te: 'అహంకారం, గర్వం', hi: 'अहंकार और अभिमान', kn: 'ಅಹಂಕಾರ ಮತ್ತು ಹೆಮ್ಮೆ', ta: 'அகந்தையும் பெருமையும்', ml: 'അഹങ്കാരവും അഭിമാനവും' },
    descriptionEn: 'Read about agency, self-understanding, and qualities that can cloud judgement.',
    references: [{ chapter: 3, verse: 27 }, { chapter: 16, verse: 4 }, { chapter: 18, verse: 58 }]
  },
  {
    slug: 'peace-and-meditation',
    title: { en: 'Peace and meditation', te: 'శాంతి, ధ్యానం', hi: 'शांति और ध्यान', kn: 'ಶಾಂತಿ ಮತ್ತು ಧ್ಯಾನ', ta: 'அமைதியும் தியானமும்', ml: 'ശാന്തിയും ധ്യാനവും' },
    descriptionEn: 'A quiet route through meditation, equanimity, and inward steadiness.',
    references: [{ chapter: 5, verse: 29 }, { chapter: 6, verse: 15 }, { chapter: 6, verse: 21 }]
  }
];

export function getWisdomTopic(slug: string): WisdomTopic | undefined {
  return wisdomTopics.find((topic) => topic.slug === slug);
}
