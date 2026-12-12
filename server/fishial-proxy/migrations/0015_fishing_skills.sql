-- Fishing skills catalog managed from the CMS and synced offline to Android & iOS.
CREATE TABLE IF NOT EXISTS skill_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'knot',
  sort_order INTEGER NOT NULL DEFAULT 0,
  translations_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category_id TEXT NOT NULL REFERENCES skill_categories(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'beginner',
  best_for_json TEXT NOT NULL DEFAULT '[]',
  tips_json TEXT NOT NULL DEFAULT '[]',
  media_type TEXT NOT NULL DEFAULT 'vector' CHECK (media_type IN ('vector', 'video', 'gif', 'image')),
  media_key TEXT,
  media_url TEXT,
  animation_json TEXT,
  steps_json TEXT NOT NULL DEFAULT '[]',
  translations_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS skills_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skills_category_order ON skills (category_id, sort_order, title);
CREATE INDEX IF NOT EXISTS idx_skills_status_order ON skills (status, sort_order, title);
