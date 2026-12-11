import { test } from "node:test";
import assert from "node:assert/strict";
import { localScores } from "./local.mjs";
const send = localScores();
const url = "https://game.test/api/sleigh-scores?board=school-easy";
const post = (points, token = "f".repeat(32), origin = "https://game.test") =>
  send(
    new Request(url, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        points,
        token,
        houses: 1,
        throws: 2,
        seconds: 52,
      }),
    }),
  );
test("public results are ranked, anonymized, isolated by mode and retain only improvements", async () => {
  await post(1000);
  await post(500);
  await post(1520, "e".repeat(32));
  const { results } = await (await send(new Request(url))).json();
  assert.deepEqual(
    results.map((r) => r.points),
    [1520, 1000],
  );
  assert.deepEqual(Object.keys(results[0]).sort(), [
    "houses",
    "name",
    "points",
  ]);
  assert.deepEqual(
    (await (await send(new Request(url.replace("easy", "normal")))).json())
      .results,
    [],
  );
});
test("rejects foreign submissions, arbitrary names and impossible points", async () => {
  assert.equal((await post(2, undefined, "https://other.test")).status, 403);
  assert.equal((await post(5, "private name")).status, 400);
  assert.equal((await post(9999999)).status, 400);
});
