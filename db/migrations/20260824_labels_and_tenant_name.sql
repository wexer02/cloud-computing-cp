-- Migration: add labels to tasks
-- labels are stored as a Postgres text array (TEXT[]) so no join table is
-- needed for simple string tags. DEFAULT '{}' means existing rows are not null.

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS labels TEXT[] NOT NULL DEFAULT '{}';
