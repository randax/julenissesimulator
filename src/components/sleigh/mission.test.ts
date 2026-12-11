import { test } from "node:test";
import assert from "node:assert/strict";
import { mission, targetsFor, report, gamepadInput } from "./mission.ts";
import {
  createFlight,
  startFlight,
  stepFlight,
  finishFlight,
} from "./flight.ts";
import { createDelivery } from "./delivery.ts";
import { getEnvironment } from "./environment.ts";

test("daily runs fix both route and difficulty for everyone on the same date", () => {
  const date = new Date("2026-12-11T14:00Z");
  const a = mission("daily", "easy", 17, date),
    b = mission("daily", "expert", 999, date);
  assert.deepEqual(a, b);
  assert.deepEqual(targetsFor(a), targetsFor(b));
  assert.notDeepEqual(
    targetsFor(a),
    targetsFor(mission("daily", "normal", 17, new Date("2026-12-12T14:00Z"))),
  );
});
test("short missions only count reachable houses and infinite modes stream a bounded window", () => {
  for (const mode of ["school", "precision", "christmas"] as const) {
    const run = mission(mode, "normal", 58),
      targets = targetsFor(run);
    assert.ok(
      targets.length > run.goal &&
        targets.every((h) => h.distance >= 0 && h.distance <= run.routeLength),
    );
  }
  for (const mode of ["free", "endless"] as const) {
    const run = mission(mode, "easy", 58);
    assert.ok(targetsFor(run, 12).every((h) => h.tile >= 10 && h.tile <= 14));
    assert.ok(targetsFor(run, -3).every((h) => h.tile <= -1 && h.tile !== -1));
  }
});
test("assisted school route takes off, approaches and lands with the mission weather", () => {
  const run = mission("school", "expert", 2026);
  const options = { ...run, targets: targetsFor(run), assist: true };
  let f = startFlight(createFlight(), options);
  const stages = new Set<string>();
  while (f.phase === "flying" && f.elapsed < 110) {
    stages.add(f.stage);
    const e = getEnvironment(f.elapsed, {
      progress: f.distance,
      elevation: f.altitude,
    });
    f = stepFlight(
      f,
      { steer: 0, climb: 0, boost: false, brake: false },
      1 / 30,
      { x: e.windX, z: e.windZ },
      options,
    );
  }
  assert.deepEqual([...stages], ["takeoff", "airborne", "landing"]);
  assert.equal(f.stage, "landed");
  const cargo = createDelivery();
  assert.equal(report(run, f, cargo, 300, 28).success, false);
  const result = report(
    run,
    f,
    {
      ...cargo,
      deliveries: 1,
      hits: 1,
      thrown: 2,
      totalDistance: 3,
      score: 700,
    },
    300,
    28,
  );
  assert.ok(
    result.success && result.bonus > 0 && result.points === 700 + result.bonus,
  );
  assert.equal(result.accuracy, 50);
  assert.equal(result.averageDistance, 3);
});
test("the midnight clock and results agree even with enough deliveries", () => {
  const run = mission("christmas", "normal", 0);
  const end = run.seconds!;
  assert.equal(getEnvironment(end, { deadline: end }).clock, "00:00");
  const flight = finishFlight({ ...startFlight(createFlight()), elapsed: end });
  const r = report(
    run,
    flight,
    { ...createDelivery(), deliveries: 60 },
    280,
    218,
  );
  assert.ok(r.timedOut && !r.arrived && !r.success && r.bonus === 0);
});
test("controller deadzone prevents accidental drift and triggers remain independent", () => {
  const p = gamepadInput({
    axes: [0.08, -1, 1, 0.01],
    buttons: [{ pressed: true }],
  } as unknown as Gamepad);
  assert.equal(p.steer, 0);
  assert.equal(p.climb, 1);
  assert.equal(p.aimX, 1);
  assert.equal(p.throw, true);
  assert.ok(!p.boost && !p.brake);
});
