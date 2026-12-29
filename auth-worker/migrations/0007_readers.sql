CREATE TABLE margins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article TEXT NOT NULL,
  github_id INTEGER NOT NULL,
  quote TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  color TEXT NOT NULL CHECK (color IN ('gold', 'blue', 'rose')),
  body TEXT NOT NULL
);
CREATE INDEX article_notes ON margins(article, github_id, position);
CREATE TRIGGER delete_post_margins AFTER DELETE ON posts
WHEN OLD.url GLOB '/posts/*'
BEGIN
  DELETE FROM margins WHERE article = OLD.url;
END;

CREATE TABLE bottles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  github_id INTEGER NOT NULL,
  login TEXT NOT NULL,
  body TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('private', 'pending', 'public')),
  parent_id INTEGER REFERENCES bottles(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE INDEX bottle_replies ON bottles(parent_id);

CREATE TABLE bottle_times (
  github_id INTEGER PRIMARY KEY,
  posted_at INTEGER NOT NULL
);
CREATE TRIGGER record_bottle_time AFTER INSERT ON bottles
BEGIN
  INSERT OR REPLACE INTO bottle_times VALUES (NEW.github_id, NEW.created_at);
END;
