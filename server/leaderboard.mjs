// Only a generated public alias and best score per board leave the browser.
const boardPattern =
  /^(?:(?:christmas|precision|school|storm|endless)-(?:easy|normal|expert)|daily-\d{8})$/;
const headers = { "Cache-Control": "no-store" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const valid = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
export async function scores(request, db) {
  const url = new URL(request.url);
  const board = url.searchParams.get("board") ?? "";
  if (!boardPattern.test(board)) return reply({ error: "board" }, 400);
  if (!db) return reply({ error: "offline" }, 503);
  if (request.method === "POST") {
    if (
      request.headers.get("origin") !== url.origin ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      return reply({}, 403);
    if (Number(request.headers.get("content-length")) > 1024)
      return reply({}, 413);
    let result;
    try {
      result = await request.json();
    } catch {
      return reply({}, 400);
    }
    const { token, points, houses, throws, seconds } = result ?? {};
    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{32}$/.test(token) ||
      !valid(points, 10000000) ||
      !valid(houses, 4000) ||
      !valid(throws, 10000) ||
      !valid(seconds, 86400) ||
      houses > throws ||
      throws > seconds * 2.3 + 1 ||
      points > throws * 6000 + 12000 ||
      (board.startsWith("precision-") && throws > 15) ||
      (board.startsWith("daily-") &&
        board !==
          "daily-" + new Date().toISOString().slice(0, 10).replaceAll("-", ""))
    )
      return reply({ error: "result" }, 400);
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(token),
    );
    const pilot = Array.from(new Uint8Array(hash).slice(0, 8), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    await db
      .prepare(
        `INSERT INTO sleigh_scores (board,pilot,points,houses,updated)
      VALUES (?,?,?,?,?) ON CONFLICT(board,pilot) DO UPDATE SET points=excluded.points,
      houses=excluded.houses,updated=excluded.updated WHERE excluded.points>sleigh_scores.points`,
      )
      .bind(board, pilot, points, houses, Date.now())
      .run();
  } else if (request.method !== "GET") return reply({}, 405);
  const { results } = await db
    .prepare(
      "SELECT pilot,points,houses FROM sleigh_scores WHERE board=? ORDER BY points DESC,updated ASC LIMIT 10",
    )
    .bind(board)
    .all();
  return reply({
    results: results.map(({ pilot, points, houses }) => ({
      name: "Nisse " + pilot.slice(0, 6).toUpperCase(),
      points,
      houses,
    })),
  });
}
