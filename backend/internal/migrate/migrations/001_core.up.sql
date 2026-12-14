CREATE TYPE publication_status AS ENUM ('draft', 'review', 'published', 'withdrawn');

CREATE TABLE languages (
  code TEXT PRIMARY KEY CHECK (code IN ('en', 'te', 'hi', 'kn', 'ta', 'ml')),
  english_name TEXT NOT NULL,
  native_name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE chapters (
  number SMALLINT PRIMARY KEY CHECK (number BETWEEN 1 AND 18),
  sanskrit_title TEXT NOT NULL,
  transliteration TEXT NOT NULL,
  english_title TEXT NOT NULL,
  verse_count SMALLINT NOT NULL CHECK (verse_count BETWEEN 1 AND 100),
  status publication_status NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE chapter_summaries (
  chapter_number SMALLINT NOT NULL REFERENCES chapters(number) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES languages(code),
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
  status publication_status NOT NULL DEFAULT 'draft',
  reviewed_at TIMESTAMPTZ,
  PRIMARY KEY (chapter_number, language_code)
);

CREATE TABLE verses (
  chapter_number SMALLINT NOT NULL REFERENCES chapters(number) ON DELETE CASCADE,
  verse_number SMALLINT NOT NULL CHECK (verse_number BETWEEN 1 AND 100),
  sanskrit_text TEXT NOT NULL CHECK (length(trim(sanskrit_text)) > 0),
  transliteration TEXT,
  status publication_status NOT NULL DEFAULT 'draft',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (chapter_number, verse_number)
);

CREATE FUNCTION validate_chapter_verse_number() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  allowed_verses SMALLINT;
BEGIN
  SELECT verse_count INTO allowed_verses FROM chapters WHERE number = NEW.chapter_number;
  IF allowed_verses IS NULL OR NEW.verse_number > allowed_verses THEN
    RAISE EXCEPTION 'verse number % is invalid for chapter %', NEW.verse_number, NEW.chapter_number;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER verses_number_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON verses
FOR EACH ROW EXECUTE FUNCTION validate_chapter_verse_number();

CREATE TABLE verse_translations (
  chapter_number SMALLINT NOT NULL,
  verse_number SMALLINT NOT NULL,
  language_code TEXT NOT NULL REFERENCES languages(code),
  translation TEXT NOT NULL CHECK (length(trim(translation)) > 0),
  source_name TEXT NOT NULL CHECK (length(trim(source_name)) > 0),
  source_url TEXT,
  status publication_status NOT NULL DEFAULT 'draft',
  reviewed_at TIMESTAMPTZ,
  PRIMARY KEY (chapter_number, verse_number, language_code),
  FOREIGN KEY (chapter_number, verse_number) REFERENCES verses(chapter_number, verse_number) ON DELETE CASCADE
);

CREATE TABLE verse_word_meanings (
  chapter_number SMALLINT NOT NULL,
  verse_number SMALLINT NOT NULL,
  language_code TEXT NOT NULL REFERENCES languages(code),
  sequence SMALLINT NOT NULL CHECK (sequence > 0),
  word TEXT NOT NULL,
  meaning TEXT NOT NULL,
  status publication_status NOT NULL DEFAULT 'draft',
  PRIMARY KEY (chapter_number, verse_number, language_code, sequence),
  FOREIGN KEY (chapter_number, verse_number) REFERENCES verses(chapter_number, verse_number) ON DELETE CASCADE
);

CREATE TABLE commentaries (
  id BIGSERIAL PRIMARY KEY,
  chapter_number SMALLINT NOT NULL,
  verse_number SMALLINT NOT NULL,
  language_code TEXT NOT NULL REFERENCES languages(code),
  author_name TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  status publication_status NOT NULL DEFAULT 'draft',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (chapter_number, verse_number) REFERENCES verses(chapter_number, verse_number) ON DELETE CASCADE
);

CREATE TABLE wisdom_topics (
  slug TEXT PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order SMALLINT NOT NULL UNIQUE,
  status publication_status NOT NULL DEFAULT 'draft'
);

CREATE TABLE wisdom_topic_translations (
  topic_slug TEXT NOT NULL REFERENCES wisdom_topics(slug) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES languages(code),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  summary TEXT,
  status publication_status NOT NULL DEFAULT 'draft',
  reviewed_at TIMESTAMPTZ,
  PRIMARY KEY (topic_slug, language_code)
);

CREATE TABLE wisdom_references (
  topic_slug TEXT NOT NULL REFERENCES wisdom_topics(slug) ON DELETE CASCADE,
  chapter_number SMALLINT NOT NULL REFERENCES chapters(number),
  verse_number SMALLINT NOT NULL CHECK (verse_number > 0),
  sort_order SMALLINT NOT NULL,
  status publication_status NOT NULL DEFAULT 'draft',
  PRIMARY KEY (topic_slug, chapter_number, verse_number),
  UNIQUE (topic_slug, sort_order)
);

CREATE FUNCTION validate_wisdom_reference_number() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  allowed_verses SMALLINT;
BEGIN
  SELECT verse_count INTO allowed_verses FROM chapters WHERE number = NEW.chapter_number;
  IF allowed_verses IS NULL OR NEW.verse_number > allowed_verses THEN
    RAISE EXCEPTION 'wisdom reference verse % is invalid for chapter %', NEW.verse_number, NEW.chapter_number;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER wisdom_reference_number_within_chapter
BEFORE INSERT OR UPDATE OF chapter_number, verse_number ON wisdom_references
FOR EACH ROW EXECUTE FUNCTION validate_wisdom_reference_number();

CREATE TABLE daily_wisdom (
  id BIGSERIAL PRIMARY KEY,
  publication_date DATE NOT NULL,
  chapter_number SMALLINT NOT NULL,
  verse_number SMALLINT NOT NULL,
  language_code TEXT NOT NULL REFERENCES languages(code),
  explanation TEXT NOT NULL CHECK (length(trim(explanation)) > 0),
  reflection TEXT NOT NULL CHECK (length(trim(reflection)) > 0),
  status publication_status NOT NULL DEFAULT 'draft',
  reviewed_at TIMESTAMPTZ,
  UNIQUE (publication_date, language_code),
  FOREIGN KEY (chapter_number, verse_number) REFERENCES verses(chapter_number, verse_number) ON DELETE RESTRICT
);

CREATE TABLE content_review_audit (
  id BIGSERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  previous_status publication_status,
  new_status publication_status NOT NULL,
  reviewer_label TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX chapters_status_idx ON chapters(status, number);
CREATE INDEX chapter_summaries_public_idx ON chapter_summaries(language_code, chapter_number) WHERE status = 'published';
CREATE INDEX verses_public_idx ON verses(chapter_number, verse_number) WHERE status = 'published';
CREATE INDEX verse_translations_public_idx ON verse_translations(language_code, chapter_number, verse_number) WHERE status = 'published';
CREATE INDEX commentaries_public_idx ON commentaries(chapter_number, verse_number, language_code) WHERE status = 'published';
CREATE INDEX wisdom_topic_translations_public_idx ON wisdom_topic_translations(language_code, topic_slug) WHERE status = 'published';
CREATE INDEX wisdom_references_public_idx ON wisdom_references(topic_slug, sort_order) WHERE status = 'published';
CREATE INDEX daily_wisdom_public_idx ON daily_wisdom(language_code, publication_date DESC) WHERE status = 'published';

INSERT INTO languages (code, english_name, native_name) VALUES
  ('en', 'English', 'English'), ('te', 'Telugu', 'తెలుగు'), ('hi', 'Hindi', 'हिन्दी'),
  ('kn', 'Kannada', 'ಕನ್ನಡ'), ('ta', 'Tamil', 'தமிழ்'), ('ml', 'Malayalam', 'മലയാളം')
ON CONFLICT (code) DO UPDATE SET english_name = EXCLUDED.english_name, native_name = EXCLUDED.native_name;

-- Chapter metadata is editorial context, not verse text or translation.
INSERT INTO chapters (number, sanskrit_title, transliteration, english_title, verse_count, status) VALUES
 (1, 'अर्जुनविषादयोग', 'Arjuna Viṣāda Yoga', 'Arjuna’s Dilemma', 47, 'published'),
 (2, 'साङ्ख्ययोग', 'Sāṅkhya Yoga', 'The Yoga of Discernment', 72, 'published'),
 (3, 'कर्मयोग', 'Karma Yoga', 'The Yoga of Action', 43, 'published'),
 (4, 'ज्ञानकर्मसंन्यासयोग', 'Jñāna Karma Sannyāsa Yoga', 'Wisdom and Renunciation of Action', 42, 'published'),
 (5, 'कर्मसंन्यासयोग', 'Karma Sannyāsa Yoga', 'Renunciation and Action', 29, 'published'),
 (6, 'ध्यानयोग', 'Dhyāna Yoga', 'The Yoga of Meditation', 47, 'published'),
 (7, 'ज्ञानविज्ञानयोग', 'Jñāna Vijñāna Yoga', 'Knowledge and Realisation', 30, 'published'),
 (8, 'अक्षरब्रह्मयोग', 'Akṣara Brahma Yoga', 'The Imperishable Brahman', 28, 'published'),
 (9, 'राजविद्याराजगुह्ययोग', 'Rāja Vidyā Rāja Guhya Yoga', 'The Royal Knowledge and Secret', 34, 'published'),
 (10, 'विभूतियोग', 'Vibhūti Yoga', 'The Yoga of Divine Manifestations', 42, 'published'),
 (11, 'विश्वरूपदर्शनयोग', 'Viśvarūpa Darśana Yoga', 'The Vision of the Universal Form', 55, 'published'),
 (12, 'भक्तियोग', 'Bhakti Yoga', 'The Yoga of Devotion', 20, 'published'),
 (13, 'क्षेत्रक्षेत्रज्ञविभागयोग', 'Kṣetra Kṣetrajña Vibhāga Yoga', 'The Field and Its Knower', 34, 'published'),
 (14, 'गुणत्रयविभागयोग', 'Guṇatraya Vibhāga Yoga', 'The Three Qualities', 27, 'published'),
 (15, 'पुरुषोत्तमयोग', 'Puruṣottama Yoga', 'The Supreme Person', 20, 'published'),
 (16, 'दैवासुरसम्पद्विभागयोग', 'Daivāsura Sampad Vibhāga Yoga', 'Divine and Asuric Qualities', 24, 'published'),
 (17, 'श्रद्धात्रयविभागयोग', 'Śraddhātraya Vibhāga Yoga', 'The Threefold Nature of Faith', 28, 'published'),
 (18, 'मोक्षसंन्यासयोग', 'Mokṣa Sannyāsa Yoga', 'Liberation and Renunciation', 78, 'published')
ON CONFLICT (number) DO UPDATE SET sanskrit_title = EXCLUDED.sanskrit_title, transliteration = EXCLUDED.transliteration,
  english_title = EXCLUDED.english_title, verse_count = EXCLUDED.verse_count, status = EXCLUDED.status;

INSERT INTO chapter_summaries (chapter_number, language_code, summary, status, reviewed_at) VALUES
 (1,'en','On the battlefield, Arjuna confronts the moral and emotional weight of the conflict before him.','published',now()),
 (2,'en','Krishna begins to guide Arjuna through grief, discernment, disciplined action, and steadiness.','published',now()),
 (3,'en','The dialogue considers action, responsibility, and how work can be undertaken without possessiveness.','published',now()),
 (4,'en','Krishna reflects on the transmission of wisdom, action, and the understanding that shapes it.','published',now()),
 (5,'en','Renunciation and engaged action are compared as paths toward clarity and inner freedom.','published',now()),
 (6,'en','The chapter explores disciplined practice, meditation, balance, and the training of attention.','published',now()),
 (7,'en','Krishna describes knowledge, experience, and the ways people seek understanding.','published',now()),
 (8,'en','The conversation turns to remembrance, the imperishable, and the final moment of life.','published',now()),
 (9,'en','A teaching on trust, devotion, and the presence of the sacred in ordinary life.','published',now()),
 (10,'en','Krishna speaks of extraordinary forms through which the divine may be contemplated.','published',now()),
 (11,'en','Arjuna receives a vision of a vast universal form and responds to its scale and force.','published',now()),
 (12,'en','The dialogue considers devotion and qualities associated with a steady, compassionate life.','published',now()),
 (13,'en','The body, awareness, and knowledge are explored through the metaphor of field and knower.','published',now()),
 (14,'en','The chapter examines three qualities described as shaping experience and action.','published',now()),
 (15,'en','An image of an inverted tree frames reflection on the world, the self, and the supreme.','published',now()),
 (16,'en','The text contrasts qualities it associates with constructive and harmful dispositions.','published',now()),
 (17,'en','Faith and everyday choices are considered through the framework of the three qualities.','published',now()),
 (18,'en','The final chapter revisits action, knowledge, devotion, choice, and the larger dialogue.','published',now())
ON CONFLICT (chapter_number, language_code) DO UPDATE SET summary = EXCLUDED.summary, status = EXCLUDED.status, reviewed_at = EXCLUDED.reviewed_at;

-- Topic names and references are editorial discovery metadata, not verse quotations.
INSERT INTO wisdom_topics (slug, sort_order, status) VALUES
 ('controlling-the-mind',1,'published'),('overcoming-anger',2,'published'),('fear-and-uncertainty',3,'published'),
 ('karma-and-duty',4,'published'),('attachment-and-detachment',5,'published'),('relationships',6,'published'),
 ('happiness-and-suffering',7,'published'),('discipline',8,'published'),('compassion',9,'published'),
 ('purpose-of-life',10,'published'),('ego-and-pride',11,'published'),('peace-and-meditation',12,'published')
ON CONFLICT (slug) DO UPDATE SET sort_order = EXCLUDED.sort_order, status = EXCLUDED.status;

INSERT INTO wisdom_topic_translations (topic_slug, language_code, title, summary, status, reviewed_at) VALUES
 ('controlling-the-mind','en','Steadying the mind','A reading path around attention, practice, and the mind’s movement.','published',now()),('controlling-the-mind','te','మనస్సును స్థిరపరచడం',NULL,'published',now()),('controlling-the-mind','hi','मन को स्थिर करना',NULL,'published',now()),('controlling-the-mind','kn','ಮನಸ್ಸನ್ನು ಸ್ಥಿರಗೊಳಿಸುವುದು',NULL,'published',now()),('controlling-the-mind','ta','மனத்தை நிலைநிறுத்துதல்',NULL,'published',now()),('controlling-the-mind','ml','മനസ്സിനെ സ്ഥിരപ്പെടുത്തൽ',NULL,'published',now()),
 ('overcoming-anger','en','Meeting anger','A path through the Gita’s discussion of desire, anger, and discernment.','published',now()),('overcoming-anger','te','కోపాన్ని ఎదుర్కోవడం',NULL,'published',now()),('overcoming-anger','hi','क्रोध को समझना',NULL,'published',now()),('overcoming-anger','kn','ಕೋಪವನ್ನು ಅರಿಯುವುದು',NULL,'published',now()),('overcoming-anger','ta','கோபத்தை எதிர்கொள்வது',NULL,'published',now()),('overcoming-anger','ml','കോപത്തെ നേരിടൽ',NULL,'published',now()),
 ('fear-and-uncertainty','en','Fear and uncertainty','Read passages that invite reflection when the way forward feels unclear.','published',now()),('fear-and-uncertainty','te','భయం, అనిశ్చితి',NULL,'published',now()),('fear-and-uncertainty','hi','भय और अनिश्चितता',NULL,'published',now()),('fear-and-uncertainty','kn','ಭಯ ಮತ್ತು ಅನಿಶ್ಚಿತತೆ',NULL,'published',now()),('fear-and-uncertainty','ta','அச்சமும் நிச்சயமின்மையும்',NULL,'published',now()),('fear-and-uncertainty','ml','ഭയവും അനിശ്ചിതത്വവും',NULL,'published',now()),
 ('karma-and-duty','en','Karma and duty','Explore action, responsibility, and the place of intention.','published',now()),('karma-and-duty','te','కర్మ, కర్తవ్యం',NULL,'published',now()),('karma-and-duty','hi','कर्म और कर्तव्य',NULL,'published',now()),('karma-and-duty','kn','ಕರ್ಮ ಮತ್ತು ಕರ್ತವ್ಯ',NULL,'published',now()),('karma-and-duty','ta','கர்மமும் கடமையும்',NULL,'published',now()),('karma-and-duty','ml','കർമ്മവും കടമയും',NULL,'published',now()),
 ('attachment-and-detachment','en','Attachment and letting go','A reading path on care, action, and the difference between commitment and clinging.','published',now()),('attachment-and-detachment','te','ఆసక్తి, అనాసక్తి',NULL,'published',now()),('attachment-and-detachment','hi','आसक्ति और अनासक्ति',NULL,'published',now()),('attachment-and-detachment','kn','ಆಸಕ್ತಿ ಮತ್ತು ಅನಾಸಕ್ತಿ',NULL,'published',now()),('attachment-and-detachment','ta','பற்றும் பற்றின்மையும்',NULL,'published',now()),('attachment-and-detachment','ml','ആസക്തിയും വിരക്തിയും',NULL,'published',now()),
 ('relationships','en','Relationships','Consider how steadiness, empathy, and regard for others appear in the text.','published',now()),('relationships','te','సంబంధాలు',NULL,'published',now()),('relationships','hi','संबंध',NULL,'published',now()),('relationships','kn','ಸಂಬಂಧಗಳು',NULL,'published',now()),('relationships','ta','உறவுகள்',NULL,'published',now()),('relationships','ml','ബന്ധങ്ങൾ',NULL,'published',now()),
 ('happiness-and-suffering','en','Happiness and suffering','Read reflections on change, experience, and a less fragile sense of well-being.','published',now()),('happiness-and-suffering','te','సుఖం, దుఃఖం',NULL,'published',now()),('happiness-and-suffering','hi','सुख और दुःख',NULL,'published',now()),('happiness-and-suffering','kn','ಸುಖ ಮತ್ತು ದುಃಖ',NULL,'published',now()),('happiness-and-suffering','ta','இன்பமும் துன்பமும்',NULL,'published',now()),('happiness-and-suffering','ml','സുഖവും ദുഃഖവും',NULL,'published',now()),
 ('discipline','en','Discipline and practice','A practical sequence about balance, repeated effort, and attention.','published',now()),('discipline','te','క్రమశిక్షణ, సాధన',NULL,'published',now()),('discipline','hi','अनुशासन और अभ्यास',NULL,'published',now()),('discipline','kn','ಶಿಸ್ತು ಮತ್ತು ಅಭ್ಯಾಸ',NULL,'published',now()),('discipline','ta','ஒழுக்கமும் பயிற்சியும்',NULL,'published',now()),('discipline','ml','അച്ചടക്കവും അഭ്യാസവും',NULL,'published',now()),
 ('compassion','en','Compassion','Explore passages connected with non-harm, kindness, and care.','published',now()),('compassion','te','కరుణ',NULL,'published',now()),('compassion','hi','करुणा',NULL,'published',now()),('compassion','kn','ಕರುಣೆ',NULL,'published',now()),('compassion','ta','கருணை',NULL,'published',now()),('compassion','ml','കരുണ',NULL,'published',now()),
 ('purpose-of-life','en','Purpose and meaningful work','A path through vocation, contribution, and acting with care.','published',now()),('purpose-of-life','te','జీవిత లక్ష్యం, అర్థవంతమైన పని',NULL,'published',now()),('purpose-of-life','hi','जीवन का उद्देश्य और सार्थक कर्म',NULL,'published',now()),('purpose-of-life','kn','ಜೀವನದ ಉದ್ದೇಶ ಮತ್ತು ಅರ್ಥಪೂರ್ಣ ಕೆಲಸ',NULL,'published',now()),('purpose-of-life','ta','வாழ்வின் நோக்கமும் பொருளுள்ள செயலும்',NULL,'published',now()),('purpose-of-life','ml','ജീവിതലക്ഷ്യവും അർത്ഥവത്തായ പ്രവർത്തിയും',NULL,'published',now()),
 ('ego-and-pride','en','Ego and pride','Read about agency, self-understanding, and qualities that can cloud judgement.','published',now()),('ego-and-pride','te','అహంకారం, గర్వం',NULL,'published',now()),('ego-and-pride','hi','अहंकार और अभिमान',NULL,'published',now()),('ego-and-pride','kn','ಅಹಂಕಾರ ಮತ್ತು ಹೆಮ್ಮೆ',NULL,'published',now()),('ego-and-pride','ta','அகந்தையும் பெருமையும்',NULL,'published',now()),('ego-and-pride','ml','അഹങ്കാരവും അഭിമാനവും',NULL,'published',now()),
 ('peace-and-meditation','en','Peace and meditation','A quiet route through meditation, equanimity, and inward steadiness.','published',now()),('peace-and-meditation','te','శాంతి, ధ్యానం',NULL,'published',now()),('peace-and-meditation','hi','शांति और ध्यान',NULL,'published',now()),('peace-and-meditation','kn','ಶಾಂತಿ ಮತ್ತು ಧ್ಯಾನ',NULL,'published',now()),('peace-and-meditation','ta','அமைதியும் தியானமும்',NULL,'published',now()),('peace-and-meditation','ml','ശാന്തിയും ധ്യാനവും',NULL,'published',now())
ON CONFLICT (topic_slug, language_code) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary, status = EXCLUDED.status, reviewed_at = EXCLUDED.reviewed_at;

INSERT INTO wisdom_references (topic_slug, chapter_number, verse_number, sort_order, status) VALUES
 ('controlling-the-mind',6,5,1,'published'),('controlling-the-mind',6,6,2,'published'),('controlling-the-mind',6,26,3,'published'),
 ('overcoming-anger',2,62,1,'published'),('overcoming-anger',2,63,2,'published'),
 ('fear-and-uncertainty',4,10,1,'published'),('fear-and-uncertainty',18,58,2,'published'),
 ('karma-and-duty',2,47,1,'published'),('karma-and-duty',3,19,2,'published'),('karma-and-duty',18,47,3,'published'),
 ('attachment-and-detachment',2,48,1,'published'),('attachment-and-detachment',5,10,2,'published'),('attachment-and-detachment',12,13,3,'published'),
 ('relationships',6,32,1,'published'),('relationships',12,13,2,'published'),('relationships',12,14,3,'published'),
 ('happiness-and-suffering',2,14,1,'published'),('happiness-and-suffering',5,22,2,'published'),('happiness-and-suffering',6,21,3,'published'),
 ('discipline',6,16,1,'published'),('discipline',6,17,2,'published'),('discipline',6,35,3,'published'),
 ('compassion',12,13,1,'published'),('compassion',16,2,2,'published'),
 ('purpose-of-life',3,35,1,'published'),('purpose-of-life',18,46,2,'published'),
 ('ego-and-pride',3,27,1,'published'),('ego-and-pride',16,4,2,'published'),('ego-and-pride',18,58,3,'published'),
 ('peace-and-meditation',5,29,1,'published'),('peace-and-meditation',6,15,2,'published'),('peace-and-meditation',6,21,3,'published')
ON CONFLICT (topic_slug, chapter_number, verse_number) DO UPDATE SET sort_order = EXCLUDED.sort_order, status = EXCLUDED.status;
