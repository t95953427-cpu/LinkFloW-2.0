/*
# LinkFloW forum schema (full, with admin role + AI moderation)

1. Plain-English summary
- Creates the LinkFloW forum database: player profiles, forum topics, reply tree,
  personal messages, player reports, AI moderation log, and a rate-limit guard.
- The app is a public forum without server-side sign-in requirement; the browser
  talks to the database with the anon key, so all policies allow anon + authenticated.

2. New Tables
- `profiles`: forum users. Holds nickname, @username, email, avatar, cover, status
  ('new'|'verified'), role ('user'|'admin'), coins wallet, xp, reputation, cosmetics,
  streak, antispam timestamps, ban/mute fields.
- `threads`: forum topics with section ('chat'|'teammates'), game tag, title, body,
  optional image, teammate questionnaire fields, moderation status ('pending'|'approved'|'hidden'),
  AI verdict fields.
- `comments`: reply tree on threads, same moderation fields.
- `dms`: personal messages between users and to/from the support account.
- `reports`: player reports on threads/comments.
- `moderation_log`: record of AI moderation decisions.
- `mod_queue_locks`: single-row guard for the 45-second AI moderation rate limit.

3. Security
- RLS enabled on every table; policies allow anon + authenticated (intentionally public forum).
- Explicit grants for anon + authenticated on every table.

4. Notes
- Safe to re-run: idempotent CREATE IF NOT EXISTS and DROP POLICY IF EXISTS.
- The support account and admin (@LFWofficial) live in `profiles` with role='admin'.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname text NOT NULL UNIQUE,
  username text UNIQUE,
  email text,
  password text NOT NULL DEFAULT '',
  avatar text DEFAULT '',
  cover_image text,
  cover_darken integer NOT NULL DEFAULT 35,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','verified')),
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  banned boolean NOT NULL DEFAULT false,
  muted_until timestamptz,
  coins integer NOT NULL DEFAULT 0,
  xp integer NOT NULL DEFAULT 0,
  reputation integer NOT NULL DEFAULT 0,
  presence text NOT NULL DEFAULT 'online',
  online_visible boolean NOT NULL DEFAULT true,
  hide_from_newbies boolean NOT NULL DEFAULT false,
  dm_policy text NOT NULL DEFAULT 'all',
  discord text NOT NULL DEFAULT '',
  telegram text NOT NULL DEFAULT '',
  bookmarks text[] NOT NULL DEFAULT '{}',
  voted_post_ids text[] NOT NULL DEFAULT '{}',
  streak integer NOT NULL DEFAULT 0,
  last_bonus_at timestamptz,
  last_post_at timestamptz,
  purchases text[] NOT NULL DEFAULT '{}',
  cosmetics jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section text NOT NULL CHECK (section IN ('chat','teammates')),
  game text NOT NULL DEFAULT '',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  image text,
  game_rank text,
  play_time text,
  microphone text,
  contact text,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','hidden')),
  mod_verdict text,
  mod_checked_at timestamptz,
  author_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  upvotes text[] NOT NULL DEFAULT '{}',
  downvotes text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  image text,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','hidden')),
  mod_verdict text,
  mod_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dialog_key text NOT NULL,
  from_id text NOT NULL,
  to_id text NOT NULL,
  body text NOT NULL DEFAULT '',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (target_type IN ('thread','comment')),
  target_id text NOT NULL,
  reporter_id text NOT NULL,
  reason text NOT NULL CHECK (reason IN ('spam','ads','toxic','other')),
  comment_text text NOT NULL DEFAULT '',
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS moderation_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_type text NOT NULL CHECK (post_type IN ('thread','comment')),
  post_id uuid NOT NULL,
  verdict text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mod_queue_locks (
  id integer PRIMARY KEY CHECK (id = 1),
  last_run_at timestamptz
);
INSERT INTO mod_queue_locks (id, last_run_at) VALUES (1, NULL) ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_threads_section ON threads(section, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_thread ON comments(thread_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_dms_dialog ON dms(dialog_key, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_open ON reports(resolved) WHERE resolved = false;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE dms ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE mod_queue_locks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON threads TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON comments TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON dms TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON reports TO anon, authenticated;
GRANT SELECT ON moderation_log TO anon, authenticated;
GRANT SELECT ON mod_queue_locks TO anon, authenticated;

DROP POLICY IF EXISTS "profiles readable by all" ON profiles;
CREATE POLICY "profiles readable by all" ON profiles FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "profiles insert by all" ON profiles;
CREATE POLICY "profiles insert by all" ON profiles FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "profiles update by all" ON profiles;
CREATE POLICY "profiles update by all" ON profiles FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "profiles delete own" ON profiles;
CREATE POLICY "profiles delete own" ON profiles FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "threads readable by all" ON threads;
CREATE POLICY "threads readable by all" ON threads FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "threads insert by all" ON threads;
CREATE POLICY "threads insert by all" ON threads FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "threads update by all" ON threads;
CREATE POLICY "threads update by all" ON threads FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "threads delete by all" ON threads;
CREATE POLICY "threads delete by all" ON threads FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "comments readable by all" ON comments;
CREATE POLICY "comments readable by all" ON comments FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "comments insert by all" ON comments;
CREATE POLICY "comments insert by all" ON comments FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "comments update by all" ON comments;
CREATE POLICY "comments update by all" ON comments FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "comments delete by all" ON comments;
CREATE POLICY "comments delete by all" ON comments FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "dms readable by all" ON dms;
CREATE POLICY "dms readable by all" ON dms FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "dms insert by all" ON dms;
CREATE POLICY "dms insert by all" ON dms FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "dms update by all" ON dms;
CREATE POLICY "dms update by all" ON dms FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "dms delete by all" ON dms;
CREATE POLICY "dms delete by all" ON dms FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "reports readable by all" ON reports;
CREATE POLICY "reports readable by all" ON reports FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "reports insert by all" ON reports;
CREATE POLICY "reports insert by all" ON reports FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "reports update by all" ON reports;
CREATE POLICY "reports update by all" ON reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "reports delete by all" ON reports;
CREATE POLICY "reports delete by all" ON reports FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "moderation log readable" ON moderation_log;
CREATE POLICY "moderation log readable" ON moderation_log FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "mod queue locks readable" ON mod_queue_locks;
CREATE POLICY "mod queue locks readable" ON mod_queue_locks FOR SELECT TO anon, authenticated USING (true);