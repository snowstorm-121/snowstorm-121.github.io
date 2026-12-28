CREATE TABLE likes (
  article TEXT NOT NULL,
  github_id INTEGER NOT NULL,
  PRIMARY KEY (article, github_id)
);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article TEXT NOT NULL,
  github_id INTEGER NOT NULL,
  login TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX comments_article ON comments (article, id);

-- Keep the cooldown even when the latest comment is deleted.
CREATE TABLE comment_times (
  github_id INTEGER PRIMARY KEY,
  posted_at INTEGER NOT NULL
);
CREATE TRIGGER remember_comment AFTER INSERT ON comments
BEGIN
  INSERT OR REPLACE INTO comment_times VALUES (NEW.github_id, NEW.created_at);
END;
