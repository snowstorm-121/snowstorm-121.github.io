ALTER TABLE comments ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comments ADD COLUMN featured INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comments ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
CREATE INDEX comments_author ON comments(github_id, id);
CREATE INDEX likes_author ON likes(github_id);

CREATE TABLE reading (
  github_id INTEGER NOT NULL,
  article TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  chapter TEXT,
  anchor TEXT,
  updated INTEGER NOT NULL,
  PRIMARY KEY (github_id, article)
);
CREATE TRIGGER delete_post_reading AFTER DELETE ON posts
WHEN OLD.url GLOB '/posts/*'
BEGIN
  DELETE FROM reading WHERE article = OLD.url;
END;

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient INTEGER NOT NULL,
  comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  actor INTEGER NOT NULL,
  login TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX inbox ON notifications(recipient, id);
CREATE INDEX notification_source ON notifications(comment_id, actor);
CREATE INDEX notification_parent ON notifications(parent_id);

-- Top-level comments go to OWNER_ID from posts.mjs. Replies go to the parent author.
CREATE TRIGGER notify_comment AFTER INSERT ON comments
BEGIN
  INSERT INTO notifications(recipient, comment_id, parent_id, kind, actor, login, created_at)
  SELECT 131848509, NEW.id, NULL, 'comment', NEW.github_id, NEW.login, NEW.created_at
  WHERE NEW.parent_id IS NULL AND NEW.github_id <> 131848509
  UNION ALL
  SELECT github_id, NEW.id, id, 'reply', NEW.github_id, NEW.login, NEW.created_at
  FROM comments WHERE id = NEW.parent_id AND github_id <> NEW.github_id;
END;

ALTER TABLE comment_likes ADD COLUMN login TEXT;
ALTER TABLE comment_likes ADD COLUMN created_at INTEGER;
CREATE TRIGGER notify_like AFTER INSERT ON comment_likes
WHEN NEW.login IS NOT NULL
BEGIN
  INSERT INTO notifications(recipient, comment_id, kind, actor, login, created_at)
  SELECT github_id, NEW.comment_id, 'like', NEW.github_id, NEW.login, NEW.created_at
  FROM comments WHERE id = NEW.comment_id AND github_id <> NEW.github_id;
END;
CREATE TRIGGER withdraw_like AFTER DELETE ON comment_likes
BEGIN
  DELETE FROM notifications WHERE kind = 'like' AND comment_id = OLD.comment_id AND actor = OLD.github_id;
END;
