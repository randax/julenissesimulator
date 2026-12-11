import test from "node:test";
import assert from "node:assert/strict";
import { newPilot, updatePilot, unlocked, medals } from "./career.ts";
import { mission, report } from "./mission.ts";
import { createFlight } from "./flight.ts";
import { createDelivery } from "./delivery.ts";

test("pilots have separate identities and earn persistent sleigh finishes", () => {
  const a = newPilot("Nora"),
    b = newPilot("Nora");
  assert.notEqual(a.token, b.token);
  assert.match(a.token, /^[0-9a-f]{32}$/);
  const base = report(
    mission("school", "easy", 2),
    { ...createFlight(), stage: "landed", outcome: "arrived" },
    createDelivery(),
    220,
    30,
  );
  const first = updatePilot(
    a,
    { ...base, deliveredHouses: 4, success: true, points: 4200 },
    1,
  );
  assert.ok(unlocked(first, "midnight") && !unlocked(first, "aurora"));
  const second = updatePilot(
    first,
    { ...base, deliveredHouses: 6, success: true, points: 3200 },
    0,
  );
  assert.ok(unlocked(second, "aurora"));
  assert.equal(second.best, 4200);
  assert.deepEqual(second.completed, ["school"]);
  assert.equal(a.homes, 0);
  assert.ok(medals(second).some(([, n, max]) => n >= max));
  assert.equal(unlocked(b, "midnight"), false);
});
