-- New enum labels are isolated in this migration so a subsequent migration can
-- use them after PostgreSQL commits this change.
ALTER TYPE editorial_content_type ADD VALUE IF NOT EXISTS 'wisdom_category';
ALTER TYPE editorial_content_type ADD VALUE IF NOT EXISTS 'wisdom_topic';
