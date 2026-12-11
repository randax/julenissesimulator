import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { scores } from "./leaderboard.mjs";
export function localScores(path = ":memory:") {
  const db = new DatabaseSync(path);
  if (
    !db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='sleigh_scores'",
      )
      .get()
  )
    db.exec(
      readFileSync(
        new URL("../drizzle/0000_sleigh.sql", import.meta.url),
        "utf8",
      ),
    );
  const binding = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...values) {
          return {
            run: () => statement.run(...values),
            all: () => ({ results: statement.all(...values) }),
          };
        },
      };
    },
  };
  return (request) => scores(request, binding);
}
