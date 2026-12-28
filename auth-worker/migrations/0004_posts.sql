CREATE TABLE posts (
  url TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  section TEXT NOT NULL CHECK (section IN ('learning', 'research')),
  body TEXT,
  minutes INTEGER NOT NULL CHECK (minutes >= 1),
  version INTEGER NOT NULL,
  updated TEXT NOT NULL,
  hidden INTEGER NOT NULL CHECK (hidden IN (0, 1)),
  CHECK (hidden OR body IS NOT NULL)
);

-- Restoring a static original must keep its existing discussion.
CREATE TRIGGER delete_post_discussion AFTER DELETE ON posts
WHEN OLD.url GLOB '/posts/*'
BEGIN
  DELETE FROM likes WHERE article = OLD.url;
  DELETE FROM comments WHERE article = OLD.url;
END;
