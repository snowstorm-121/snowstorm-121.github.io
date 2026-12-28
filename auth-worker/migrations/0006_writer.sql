CREATE TABLE post_history (
  url TEXT NOT NULL REFERENCES posts(url) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  section TEXT NOT NULL,
  body TEXT NOT NULL,
  updated TEXT NOT NULL,
  PRIMARY KEY (url, version)
);

CREATE TRIGGER archive_post_save AFTER UPDATE ON posts
WHEN NEW.hidden = 0 AND OLD.body IS NOT NULL
BEGIN
  INSERT INTO post_history (url, version, title, section, body, updated)
  VALUES (OLD.url, OLD.version, OLD.title, OLD.section, OLD.body, OLD.updated);
  DELETE FROM post_history WHERE url = OLD.url AND version NOT IN (
    SELECT version FROM post_history WHERE url = OLD.url ORDER BY version DESC LIMIT 20
  );
END;

CREATE TABLE media (
  id TEXT PRIMARY KEY NOT NULL,
  data BLOB NOT NULL CHECK (length(data) BETWEEN 1 AND 900000)
);
