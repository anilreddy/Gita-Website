/**
 * Original, AI-assisted practical-wisdom drafts.
 * These are editorial reflections, not scripture quotations or traditional commentary.
 * No verse mapping is asserted until an editor independently verifies it.
 */
export interface WisdomDraft {
  slug: string;
  title: string;
  summary: string;
  body: string;
  reflection: string;
  language?: "en";
  status?: "provisional";
  isAiAssisted?: true;
}

export const wisdomDrafts: WisdomDraft[] = [
  {
    slug: "controlling-the-mind",
    title: "Steadying the mind",
    summary: "A restless mind can be trained through patient attention and repeated practice.",
    body: "The Gita presents the mind as both a source of difficulty and an instrument that can support growth. Steadiness is not achieved by demanding that every thought disappear. It develops when we notice distraction, return to what matters, and repeat that return without harshness.\n\nIn daily life, begin with one manageable practice: pause before reacting, give one task your full attention, or set aside a few quiet minutes for reflection. Progress is usually gradual. A distracted moment is not proof of failure; it is another opportunity to begin again.",
    reflection: "What is one thing that deserves your undivided attention today?"
  },
  {
    slug: "discipline",
    title: "Discipline and practice",
    summary: "Consistent, thoughtful effort is more dependable than waiting for motivation.",
    body: "Discipline is not punishment or rigidity. It is the decision to return to a worthwhile practice even when enthusiasm changes. The Gita's broader teaching on disciplined action invites a balance between intention, effort and awareness.\n\nChoose a small commitment that is realistic: study for a focused period, keep a promise, or make time for a daily practice. Review it honestly and adjust when circumstances require. Sustainable discipline respects both responsibility and human limits.",
    reflection: "Which small commitment could you keep steadily this week?"
  },
  {
    slug: "peace-and-meditation",
    title: "Peace and meditation",
    summary: "Quiet attention can create room between an experience and your response.",
    body: "Meditation is not a demand to force the mind into silence. It is a practice of returning attention, observing experience and becoming less governed by every passing impulse. A calm setting can help, but the deeper practice is the quality of attention we bring to ordinary life.\n\nTry a short, comfortable pause. Notice the breath naturally, allow thoughts to come and go, and gently return attention when it wanders. Do not measure the practice by unusual experiences. If a practice feels distressing, stop and choose a grounding activity or seek appropriate support.",
    reflection: "Can you create a few quiet minutes before your next important decision?"
  },
  {
    slug: "karma-and-duty",
    title: "Karma and duty",
    summary: "Act with care and integrity while recognising that outcomes are not fully yours to command.",
    body: "The Gita's teaching on action is often understood as an invitation to give sincere attention to the work that is yours to do, without making your peace depend entirely on the result. This is not indifference to outcomes. It is a reminder that results are shaped by many conditions beyond one person's control.\n\nClarify your responsibility, prepare well, act ethically, and learn from what follows. Avoid using the idea of duty to justify harm or to ignore legitimate boundaries. Thoughtful action includes discernment about what is truly yours to carry.",
    reflection: "What part of your current responsibility is within your control?"
  },
  {
    slug: "purpose-of-life",
    title: "Purpose and meaningful work",
    summary: "Meaning grows when abilities, responsibilities and values are brought into thoughtful alignment.",
    body: "Purpose need not arrive as one dramatic answer. It can emerge through the way a person uses their abilities, honours responsibilities and contributes to the well-being of others. The Gita encourages reflection on one's path rather than imitation driven only by comparison.\n\nNotice the work you can do with sincerity, the skills you can develop, and the needs you can serve without abandoning sound judgement. Your direction may evolve as you learn. A meaningful life is built through considered choices, not through a single perfect plan.",
    reflection: "Where could your abilities be useful to someone beyond yourself?"
  },
  {
    slug: "service",
    title: "Service",
    summary: "Work becomes more generous when contribution matters more than recognition.",
    body: "Service is the practice of contributing without making praise the only measure of value. It can be expressed through professional care, family responsibilities, community participation, or a small act that reduces another person's burden.\n\nHealthy service is not self-erasure. It includes honesty, consent, boundaries and respect for the dignity of everyone involved. Offer what you can responsibly give, and do not confuse being helpful with accepting exploitation. The spirit of service is strengthened by humility and discernment.",
    reflection: "What useful contribution can you make without needing applause?"
  },
  {
    slug: "relationships",
    title: "Relationships",
    summary: "Respectful relationships combine care with honesty, responsibility and clear boundaries.",
    body: "The Gita's ethical vision can inform how we meet other people: with steadiness, respect and awareness of our own reactions. Care does not require agreement on every question. Nor does it require surrendering one's safety or values.\n\nListen before responding. Speak truthfully without using truth as a weapon. When conflict appears, separate the issue from the person's dignity and look for a fair next step. Strong relationships make room for mutual responsibility, repair and appropriate boundaries.",
    reflection: "What conversation would improve if you listened more carefully first?"
  },
  {
    slug: "compassion",
    title: "Compassion",
    summary: "Compassion recognises another person's difficulty while responding with wisdom.",
    body: "Compassion is more than feeling concern. It is the willingness to recognise suffering and consider a helpful response. Wisdom matters because an impulsive attempt to help can sometimes increase harm or ignore what the other person actually needs.\n\nAsk rather than assume. Offer practical support where welcome, respect another person's agency, and remember that compassion can include firm limits. Extend the same patience to yourself: learning and repair take time.",
    reflection: "How can you make your concern useful and respectful today?"
  },
  {
    slug: "forgiveness-and-repair",
    title: "Forgiveness and repair",
    summary: "Letting go of resentment and rebuilding trust are related but different processes.",
    body: "Forgiveness may help a person loosen the hold of resentment, but it does not erase what happened or require immediate reconciliation. Repair asks for accountability, changed behaviour and respect for the person who was harmed.\n\nIf you caused harm, acknowledge it without excuses and take practical steps to make amends. If you were harmed, you may choose boundaries and time. Reconciliation is not always safe or possible. A thoughtful response protects dignity while avoiding the endless repetition of injury.",
    reflection: "What would genuine accountability or a healthy boundary look like here?"
  },
  {
    slug: "overcoming-anger",
    title: "Meeting anger",
    summary: "Recognising anger early can help prevent a passing emotion from directing your actions.",
    body: "Anger can signal that something feels unjust, threatening or frustrating. The important question is what we do next. When anger takes over attention, judgement can narrow and words or actions may create further difficulty.\n\nNotice the early signs of agitation, pause if it is safe to do so, and delay a response until you can think clearly. Later, identify the concern beneath the anger and address it directly. Calmness does not mean tolerating injustice; it means choosing a response that is firm, proportionate and considered.",
    reflection: "What pause could help you respond rather than react?"
  },
  {
    slug: "fear-and-uncertainty",
    title: "Fear and uncertainty",
    summary: "Courage is not the absence of fear; it is thoughtful action in its presence.",
    body: "Uncertainty is part of human life. Trying to control every possible outcome can consume the attention needed for the next useful step. The Gita's emphasis on discernment and action can encourage us to distinguish what is known, what is uncertain and what can be done now.\n\nName the concern clearly. Gather reliable information, seek advice when the decision is important, and break the task into manageable steps. Courage should not mean ignoring real danger. It means meeting difficulty with preparation, perspective and support.",
    reflection: "What is one practical step you can take despite not knowing the outcome?"
  },
  {
    slug: "happiness-and-suffering",
    title: "Happiness and suffering",
    summary: "A steadier life does not depend on making every circumstance pleasant.",
    body: "Pleasure and difficulty both change. When happiness depends entirely on favourable conditions, peace becomes fragile. The Gita invites reflection on a steadier source of balance: values, understanding and the way we meet changing experiences.\n\nThis does not mean denying grief, avoiding help or pretending that hardship is easy. Acknowledge what you feel, care for your needs, and seek support when necessary. Then ask which response is consistent with your deepest values in the circumstances you actually face.",
    reflection: "Which value can guide you when circumstances are not as you hoped?"
  },
  {
    slug: "attachment-and-detachment",
    title: "Attachment and letting go",
    summary: "Care deeply without making your identity or peace depend on controlling everything.",
    body: "Non-attachment is not a call to become cold or indifferent. It is a way of participating fully while recognising that people, circumstances and results cannot be possessed or controlled completely. Attachment becomes painful when it turns into a demand that life must follow one fixed script.\n\nGive relationships and responsibilities sincere care. Notice where fear of loss is driving your choices, and distinguish love from control. Letting go may mean accepting uncertainty, changing an expectation or releasing a result while continuing to act responsibly.",
    reflection: "Where might care be turning into an attempt to control?"
  },
  {
    slug: "ego-and-pride",
    title: "Ego and pride",
    summary: "Humility makes room to learn, collaborate and recognise the contributions of others.",
    body: "Confidence can support meaningful action, but pride becomes limiting when it prevents us from hearing feedback or acknowledging dependence on others. A person may work hard and still benefit from teachers, colleagues, family and circumstances.\n\nPractise naming what you know and what you do not know. Give credit fairly, receive correction without treating it as an attack, and take responsibility for mistakes. Humility is not denying your abilities; it is seeing them clearly and using them well.",
    reflection: "What feedback could you consider without becoming defensive?"
  },
  {
    slug: "self-knowledge",
    title: "Self-knowledge",
    summary: "Understanding your patterns helps you choose actions instead of repeating automatic reactions.",
    body: "Self-knowledge grows through honest observation. Notice what draws your attention, what triggers strong reactions, which values guide you and where your habits conflict with your intentions. Reflection is useful when it leads to clearer choices rather than constant self-criticism.\n\nYou might keep a short journal, ask a trusted person for perspective, or review a difficult decision after emotions settle. Be willing to revise your understanding. Knowing yourself is an ongoing practice, not a label that explains everything.",
    reflection: "Which recurring pattern would you like to understand more clearly?"
  },
  {
    slug: "devotion",
    title: "Devotion",
    summary: "Devotion can be expressed through sincerity, remembrance, gratitude and ethical action.",
    body: "Devotion is a relationship of trust and dedication expressed in more than words or ritual. For many readers, the Gita's devotional teachings invite a sincere orientation of the heart toward the divine, while daily conduct becomes a place to practise that commitment.\n\nForms of devotion differ across traditions and communities. Approach them with respect, learn from reliable teachers within your tradition, and let devotion encourage kindness, honesty and responsibility rather than superiority over others.",
    reflection: "How might your values become visible in one ordinary action?"
  },
  {
    slug: "trust-and-surrender",
    title: "Trust and surrender",
    summary: "Surrender can mean releasing the illusion of total control while continuing to act responsibly.",
    body: "Trust is not passivity. Surrender, in a thoughtful spiritual sense, can mean doing what is right with care while accepting that not every outcome can be directed by personal effort. It can ease the burden of believing that everything depends on one individual.\n\nMake the decision that is yours to make, seek wise counsel, and take the next responsible step. Then practise releasing what lies beyond your control. Do not use surrender to excuse neglect, avoid accountability or remain in an unsafe situation.",
    reflection: "What can you responsibly do, and what must you stop trying to control?"
  },
  {
    slug: "gratitude",
    title: "Gratitude",
    summary: "Gratitude notices support and possibility without denying difficulty.",
    body: "Gratitude shifts attention toward what sustains life: people who help, opportunities to learn, ordinary resources and moments of beauty. It need not turn every hardship into a positive story or silence legitimate pain.\n\nTry naming one specific thing you appreciate and why it matters. If possible, express thanks directly or pass the benefit onward. Gratitude becomes meaningful when it deepens attention and generosity rather than becoming an obligation to feel cheerful.",
    reflection: "Who or what supported you recently, and have you acknowledged it?"
  },
  {
    slug: "discernment",
    title: "Discernment",
    summary: "Discernment tests impulses against evidence, consequences and enduring values.",
    body: "Not every strong feeling is a reliable instruction, and not every attractive option is wise. Discernment asks us to slow down and examine a choice from more than one angle. What is true? Who may be affected? Which duties apply? What are the likely consequences?\n\nGather facts, notice bias, consider alternatives and seek counsel when stakes are high. A clear decision may still be difficult. The aim is not certainty at any cost, but a responsible choice made with the best understanding available.",
    reflection: "Which assumption should you test before making your next decision?"
  },
  {
    slug: "integrity",
    title: "Integrity",
    summary: "Integrity aligns private intentions, public actions and responsibility for consequences.",
    body: "Integrity is tested when convenience conflicts with what we believe is right. It involves honesty, consistency and willingness to accept responsibility, including when a mistake has been made.\n\nBe truthful about what you can deliver. Avoid promises made only to gain approval. Correct errors early and treat people fairly even when they cannot reward you. Integrity is not perfection; it is the practice of returning to honesty and accountability.",
    reflection: "Where would greater honesty make your next action clearer?"
  },
  {
    slug: "equanimity",
    title: "Equanimity",
    summary: "Balance helps you meet praise and criticism, gain and loss, with perspective.",
    body: "Equanimity is not the absence of feeling. It is the capacity to avoid being completely carried away by changing circumstances. Praise can be pleasant and criticism can be painful, but neither alone defines the worth of a person or the quality of an action.\n\nListen for useful feedback, celebrate success without arrogance, and learn from disappointment without letting it become your whole identity. When emotions are strong, give yourself time before making consequential decisions.",
    reflection: "How might you receive praise or criticism without losing perspective?"
  },
  {
    slug: "balance",
    title: "Balance",
    summary: "A sustainable practice respects the needs of body, mind, relationships and responsibility.",
    body: "A meaningful life requires more than intensity in one area. Work, rest, learning, relationships and reflection all shape our ability to act well. Balance is not an identical routine every day; it is the ongoing judgement to notice what is neglected and make a thoughtful adjustment.\n\nReview your commitments honestly. Protect adequate rest, ask for help where needed, and avoid treating exhaustion as proof of dedication. A steady rhythm is often more useful than an extreme effort that cannot be sustained.",
    reflection: "Which part of life needs a more thoughtful share of your attention?"
  },
  {
    slug: "perseverance",
    title: "Perseverance",
    summary: "Steady effort, learning and adaptation help you continue through setbacks.",
    body: "Perseverance is not repeating the same approach regardless of evidence. It is commitment to a worthwhile aim combined with willingness to learn and adapt. Setbacks can reveal missing skills, unrealistic assumptions or a need for support.\n\nBreak a large goal into steps, review progress honestly and change methods when they are not working. Rest and asking for help can be part of perseverance. The aim is thoughtful continuity, not stubbornness.",
    reflection: "What can a recent setback teach you about your next approach?"
  },
  {
    slug: "living-with-change",
    title: "Living with change",
    summary: "Recognising change can help you respond with flexibility instead of clinging to what has passed.",
    body: "Change affects roles, relationships, plans and the conditions on which we rely. Resisting every change can add suffering, while accepting change does not mean approving every event or abandoning action. It means seeing circumstances clearly enough to respond.\n\nName what has changed, identify what remains important, and decide what needs to be released, protected or rebuilt. Allow time for grief and adjustment. Seek support when change feels overwhelming, and take one grounded step at a time.",
    reflection: "What remains meaningful even as one part of life changes?"
  }
];

export function getWisdomDraft(slug: string, language: string): WisdomDraft | null {
  if (language !== "en") return null;
  return wisdomDrafts.find((draft) => draft.slug === slug) ?? null;
}

export function getWisdomDrafts(language: string): WisdomDraft[] {
  return language === "en" ? wisdomDrafts : [];
}
