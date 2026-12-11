CREATE TABLE sleigh_scores (
  board TEXT NOT NULL,
  pilot TEXT NOT NULL,
  points INTEGER NOT NULL,
  houses INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (board, pilot)
);
--> statement-breakpoint
CREATE INDEX sleigh_ranking ON sleigh_scores (board, points DESC, updated ASC);
