export interface WisdomCategoryDefinition {
  slug: string;
  titleEn: string;
  sortOrder: number;
}

export interface WisdomTopicDefinition {
  slug: string;
  categorySlug: string;
  titleEn: string;
  sortOrder: number;
}

/**
 * Stable taxonomy labels only. They are not scripture, commentary, or verse mappings.
 * Localized editorial text and scripture references come from the approved API only.
 */
export const wisdomCategories: WisdomCategoryDefinition[] = [
  { slug: 'mind-and-attention', titleEn: 'Mind and attention', sortOrder: 1 },
  { slug: 'work-and-responsibility', titleEn: 'Work and responsibility', sortOrder: 2 },
  { slug: 'relationships-and-care', titleEn: 'Relationships and care', sortOrder: 3 },
  { slug: 'emotions-and-resilience', titleEn: 'Emotions and resilience', sortOrder: 4 },
  { slug: 'self-understanding', titleEn: 'Self-understanding', sortOrder: 5 },
  { slug: 'devotion-and-trust', titleEn: 'Devotion and trust', sortOrder: 6 },
  { slug: 'values-and-discernment', titleEn: 'Values and discernment', sortOrder: 7 },
  { slug: 'balance-and-practice', titleEn: 'Balance and practice', sortOrder: 8 }
];

export const wisdomTopics: WisdomTopicDefinition[] = [
  { slug: 'controlling-the-mind', categorySlug: 'mind-and-attention', titleEn: 'Steadying the mind', sortOrder: 1 },
  { slug: 'discipline', categorySlug: 'mind-and-attention', titleEn: 'Discipline and practice', sortOrder: 2 },
  { slug: 'peace-and-meditation', categorySlug: 'mind-and-attention', titleEn: 'Peace and meditation', sortOrder: 3 },
  { slug: 'karma-and-duty', categorySlug: 'work-and-responsibility', titleEn: 'Karma and duty', sortOrder: 4 },
  { slug: 'purpose-of-life', categorySlug: 'work-and-responsibility', titleEn: 'Purpose and meaningful work', sortOrder: 5 },
  { slug: 'service', categorySlug: 'work-and-responsibility', titleEn: 'Service', sortOrder: 6 },
  { slug: 'relationships', categorySlug: 'relationships-and-care', titleEn: 'Relationships', sortOrder: 7 },
  { slug: 'compassion', categorySlug: 'relationships-and-care', titleEn: 'Compassion', sortOrder: 8 },
  { slug: 'forgiveness-and-repair', categorySlug: 'relationships-and-care', titleEn: 'Forgiveness and repair', sortOrder: 9 },
  { slug: 'overcoming-anger', categorySlug: 'emotions-and-resilience', titleEn: 'Meeting anger', sortOrder: 10 },
  { slug: 'fear-and-uncertainty', categorySlug: 'emotions-and-resilience', titleEn: 'Fear and uncertainty', sortOrder: 11 },
  { slug: 'happiness-and-suffering', categorySlug: 'emotions-and-resilience', titleEn: 'Happiness and suffering', sortOrder: 12 },
  { slug: 'attachment-and-detachment', categorySlug: 'self-understanding', titleEn: 'Attachment and letting go', sortOrder: 13 },
  { slug: 'ego-and-pride', categorySlug: 'self-understanding', titleEn: 'Ego and pride', sortOrder: 14 },
  { slug: 'self-knowledge', categorySlug: 'self-understanding', titleEn: 'Self-knowledge', sortOrder: 15 },
  { slug: 'devotion', categorySlug: 'devotion-and-trust', titleEn: 'Devotion', sortOrder: 16 },
  { slug: 'trust-and-surrender', categorySlug: 'devotion-and-trust', titleEn: 'Trust and surrender', sortOrder: 17 },
  { slug: 'gratitude', categorySlug: 'devotion-and-trust', titleEn: 'Gratitude', sortOrder: 18 },
  { slug: 'discernment', categorySlug: 'values-and-discernment', titleEn: 'Discernment', sortOrder: 19 },
  { slug: 'integrity', categorySlug: 'values-and-discernment', titleEn: 'Integrity', sortOrder: 20 },
  { slug: 'equanimity', categorySlug: 'values-and-discernment', titleEn: 'Equanimity', sortOrder: 21 },
  { slug: 'balance', categorySlug: 'balance-and-practice', titleEn: 'Balance', sortOrder: 22 },
  { slug: 'perseverance', categorySlug: 'balance-and-practice', titleEn: 'Perseverance', sortOrder: 23 },
  { slug: 'living-with-change', categorySlug: 'balance-and-practice', titleEn: 'Living with change', sortOrder: 24 }
];

export function getWisdomTopic(slug: string): WisdomTopicDefinition | undefined {
  return wisdomTopics.find((topic) => topic.slug === slug);
}

export function getWisdomCategory(slug: string): WisdomCategoryDefinition | undefined {
  return wisdomCategories.find((category) => category.slug === slug);
}
