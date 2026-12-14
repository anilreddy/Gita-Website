import type { Chapter } from "./chapters";

export interface ChapterLearningPreview {
  overview: string;
  themes: string[];
  reflection: string;
}

/**
 * Original English study notes for the reader preview.
 * These are editorial interpretations, not scripture, translations, or quotations.
 * Keep them visibly marked as drafts until human editorial review is complete.
 */
export const chapterLearningPreviews: Record<number, ChapterLearningPreview> = {
  1: {
    overview: "The Gita opens with a human crisis rather than an abstract lesson. Arjuna sees people he knows on both sides of the conflict and finds that the decision before him carries personal, social, and moral consequences. His hesitation creates the question that the rest of the dialogue will examine: how should a person act when every available choice feels difficult?",
    themes: ["Moral conflict and responsibility", "Grief, attachment, and uncertainty", "The importance of asking for guidance"],
    reflection: "When a difficult responsibility conflicts with your emotions, what helps you understand the situation more clearly?"
  },
  2: {
    overview: "Krishna begins responding to Arjuna by widening the frame of the discussion. The chapter moves between the nature of the self, disciplined understanding, responsible action, and the steadiness of a person whose judgement is not constantly pulled by changing circumstances. It establishes several ideas that later chapters develop in greater depth.",
    themes: ["Discernment and the enduring self", "Action without possessiveness", "Equanimity and disciplined understanding"],
    reflection: "What might change if you focused on the quality of your actions rather than trying to control every outcome?"
  },
  3: {
    overview: "Arjuna asks how action fits with the pursuit of wisdom. The response examines why action cannot simply be avoided and how work can be approached as responsibility rather than personal acquisition. The chapter also considers the influence of example: individual conduct can affect the choices and habits of others.",
    themes: ["Karma Yoga and responsible work", "Intention, attachment, and results", "Leadership through example"],
    reflection: "Which everyday responsibility could you approach with greater care and less concern for recognition?"
  },
  4: {
    overview: "This chapter places the teaching within a longer account of spiritual knowledge and its transmission. It discusses action, inaction, understanding, and the role of knowledge in changing how work is performed. Its many descriptions of action invite the reader to look beyond outward activity and consider the intention and insight behind it.",
    themes: ["Continuity and transmission of wisdom", "Knowledge and the meaning of action", "Work undertaken with understanding"],
    reflection: "How does understanding the purpose behind an action change the way you carry it out?"
  },
  5: {
    overview: "The dialogue compares renunciation with disciplined action. Rather than treating outward withdrawal as the only meaningful path, the chapter explores an inner freedom that can accompany responsible participation in life. It asks what it means to act without allowing possessiveness and preference to dominate the mind.",
    themes: ["Renunciation and engaged action", "Inner freedom amid activity", "Even-mindedness and peace"],
    reflection: "Can you participate fully in a task while loosening your need to claim all the credit?"
  },
  6: {
    overview: "The focus turns to meditation and the training of attention. The chapter presents practice as gradual and balanced, not as a demand for instant perfection. It acknowledges the difficulty of a restless mind and considers how repetition, moderation, and commitment support a steadier inner life.",
    themes: ["Meditation and sustained practice", "Moderation in daily habits", "Patience with a restless mind"],
    reflection: "What small, realistic routine could help you practise attention consistently?"
  },
  7: {
    overview: "Krishna develops the relationship between knowledge and lived realisation. The chapter describes the sacred as the underlying ground of the world and considers why people approach it in different ways. It invites the reader to move from collecting ideas toward a deeper understanding shaped by attention and trust.",
    themes: ["Knowledge and realisation", "The sacred as the ground of experience", "Different starting points in spiritual seeking"],
    reflection: "Where could direct experience deepen an idea that you currently understand only intellectually?"
  },
  8: {
    overview: "This chapter explores the imperishable, remembrance, and the significance of what occupies the mind. Its discussion of the final moment is set within a broader teaching about the habits of attention cultivated throughout life. The chapter connects daily orientation with a person's deepest commitments.",
    themes: ["The imperishable and the changing world", "Remembrance and sustained attention", "Life's direction and final remembrance"],
    reflection: "What do your repeated thoughts and habits reveal about what matters most to you?"
  },
  9: {
    overview: "The teaching is presented as profound knowledge that can also be approached through trust and devotion. The chapter emphasises the presence of the sacred throughout existence and gives importance to sincerity rather than the outward scale of an offering. It offers an inclusive account of spiritual approach while retaining the language of devotion.",
    themes: ["Trust and direct spiritual understanding", "The presence of the sacred in life", "Sincerity in acts of devotion"],
    reflection: "How might sincerity matter more than the size or appearance of an offering?"
  },
  10: {
    overview: "Arjuna asks how the divine can be recognised in the world. Krishna responds with examples of exceptional forms, qualities, and powers that can direct attention toward the sacred. The catalogue is not simply a list to memorise; it is an invitation to see ordinary experience through a wider contemplative lens.",
    themes: ["Divine manifestations and symbols", "Wonder as a form of attention", "Recognising significance in the world"],
    reflection: "Which natural or human quality inspires wonder and helps you look beyond the ordinary?"
  },
  11: {
    overview: "Arjuna is granted a vision that exceeds familiar categories and ordinary perception. The universal form brings together creation, time, power, and the limits of human understanding. His response combines wonder with fear, showing that an expanded vision can be overwhelming as well as illuminating.",
    themes: ["The universal form", "Awe and the limits of perception", "Time, change, and human perspective"],
    reflection: "How do you respond when an experience challenges the limits of your usual perspective?"
  },
  12: {
    overview: "The chapter considers devotion and the qualities of a person who lives with steady commitment. It compares different approaches to contemplation while giving practical attention to humility, patience, compassion, and freedom from hostility. Devotion is presented not only as feeling, but also as a way of relating to others.",
    themes: ["Personal devotion and contemplation", "Compassion and freedom from hostility", "Humility, patience, and steadiness"],
    reflection: "Which quality in this chapter could make your relationships more thoughtful?"
  },
  13: {
    overview: "The field and its knower provide a framework for examining embodied experience and awareness. The chapter distinguishes what can be observed from the awareness by which it is known, then describes qualities associated with understanding. Its opening terminology and verse numbering require careful edition-specific editorial treatment; this preview does not settle that textual question.",
    themes: ["The field and the knower", "Knowledge and the qualities that support it", "Nature, awareness, and discernment"],
    reflection: "When observing a thought or feeling, what is the difference between the experience and your awareness of it?"
  },
  14: {
    overview: "The three qualities—sattva, rajas, and tamas—are described as patterns that shape experience, motivation, and behaviour. The chapter examines how these qualities influence a person's relationship with knowledge, activity, and rest. It also asks whether a person can develop a perspective that is not wholly governed by these changing patterns.",
    themes: ["Sattva, rajas, and tamas", "How qualities shape conduct", "A perspective beyond changing tendencies"],
    reflection: "Can you notice which tendencies are influencing a decision without reducing yourself to a label?"
  },
  15: {
    overview: "An image of an inverted tree frames a reflection on the world and its sources. The chapter considers attachment to changing forms, the sustaining principle behind life, and the distinction between the changing, the enduring, and the supreme. Its imagery encourages the reader to question where lasting support is found.",
    themes: ["The inverted tree and worldly attachment", "The changing and the imperishable", "The supreme source and sustaining presence"],
    reflection: "What helps you distinguish temporary attraction from what gives your life lasting direction?"
  },
  16: {
    overview: "The chapter contrasts qualities associated with constructive and destructive ways of living. Courage, honesty, restraint, and compassion are considered alongside pride, anger, and harmful conduct. The contrast is best read as an invitation to examine habits and choices, not as a reason to judge whole people by a single label.",
    themes: ["Constructive and harmful dispositions", "Self-restraint and integrity", "The consequences of unchecked impulses"],
    reflection: "Which habit would you like to strengthen so that your actions better reflect your values?"
  },
  17: {
    overview: "Faith and conviction are examined through the framework of the three qualities. The chapter applies this lens to worship, discipline, generosity, food, and speech, showing how intention shapes everyday practices. It encourages attention not only to what is done, but also to the attitude and purpose behind it.",
    themes: ["The three forms of faith", "Intention in discipline and generosity", "Thoughtful speech and everyday choices"],
    reflection: "Before an important action, how could you check whether your intention is clear and constructive?"
  },
  18: {
    overview: "The final chapter gathers and revisits the dialogue's major themes: renunciation, action, knowledge, duty, discernment, devotion, and freedom. Arjuna's original uncertainty is answered through a wider framework for thoughtful choice, while the conversation preserves the importance of personal reflection and responsibility.",
    themes: ["Renunciation and responsible action", "Discernment, devotion, and freedom", "Choice after reflection and guidance"],
    reflection: "After considering different perspectives, what helps you make a responsible decision and stand by it?"
  }
};

export function getChapterLearningPreview(chapter: Pick<Chapter, "number">): ChapterLearningPreview | null {
  return chapterLearningPreviews[chapter.number] ?? null;
}
