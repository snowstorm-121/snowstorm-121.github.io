-- Keep the reference when a parent is deleted, without retaining its content.
ALTER TABLE comments ADD COLUMN parent_id INTEGER;

CREATE TABLE comment_likes (
  comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  github_id INTEGER NOT NULL,
  PRIMARY KEY (comment_id, github_id)
);
