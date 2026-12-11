import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createAdventure,
  stepAdventure,
  chooseAdventure,
  storyLines,
} from "./adventure.ts";
import { createDelivery } from "./delivery.ts";
import { createFlight, startFlight } from "./flight.ts";
import { mission, targetsFor, type Mode } from "./mission.ts";
import { LAUNCH_APPROACH } from "./route.ts";
import { terrainHeight, valleyCenter } from "./terrain.ts";

const initial = (mode: Mode = "christmas") =>
  createAdventure(mission(mode, "easy", 15));
const targets = targetsFor(mission("christmas", "easy", 15));
const empty = createDelivery();
const at = (distance: number) => {
  const x = valleyCenter(LAUNCH_APPROACH - distance);
  return {
    ...startFlight(createFlight()),
    x,
    distance,
    travelled: distance,
    elapsed: distance / 60,
    altitude: terrainHeight(x, LAUNCH_APPROACH - distance) + 45,
  };
};

test("Christmas choices pause exactly once, and require new deliveries on the selected side", () => {
  const west = targets.find(
    (h) => h.distance > 3000 && h.distance < 5900 && h.side === -1,
  )!;
  const east = targets.find(
    (h) => h.distance > 3000 && h.distance < 5900 && h.side === 1,
  )!;
  const served = { points: 750, distance: 5 };
  const start = stepAdventure(initial(), at(2701), empty, targets);
  assert.equal(start.prompt?.place, "Granskogen");
  assert.equal(stepAdventure(start, at(2800), empty, targets), start);
  const paused = { ...at(2701), phase: "paused" as const };
  const selected = chooseAdventure(start, 0, paused, empty);
  assert.equal(selected.branch, -1);
  assert.equal(selected.prompt, null);
  assert.equal(chooseAdventure(selected, 1, paused, empty), selected);
  assert.equal(stepAdventure(selected, paused, empty, targets), selected);
  const wrong = stepAdventure(
    selected,
    at(4000),
    { ...empty, houseScores: { [east.id]: served } },
    targets,
  );
  assert.equal(wrong.completed, 0);
  const done = stepAdventure(
    wrong,
    at(5000),
    { ...empty, houseScores: { [west.id]: served } },
    targets,
  );
  assert.equal(done.bonus, 600);
  assert.equal(done.completed, 1);
  assert.equal(stepAdventure(done, at(5050), empty, targets).bonus, 600);
  const existing = { ...empty, houseScores: { [west.id]: served } };
  assert.equal(
    stepAdventure(
      chooseAdventure(start, 0, paused, existing),
      at(5050),
      existing,
      targets,
    ).bonus,
    0,
  );
});

test("fjord rewards altitude choice, then offers a final town delivery", () => {
  const first = chooseAdventure(
    stepAdventure(initial(), at(2800), empty, targets),
    0,
    at(2800),
    empty,
  );
  const prompt = stepAdventure(first, at(8700), empty, targets);
  assert.equal(prompt.prompt?.place, "Isfjorden");
  for (const i of [0, 1] as const) {
    let state = chooseAdventure(prompt, i, at(8700), empty);
    for (let d = 9000; d < 9400; d += 5) {
      state = stepAdventure(
        state,
        { ...at(d), altitude: i === 1 ? 160 : 45 },
        empty,
        targets,
      );
    }
    assert.equal(state.bonus, i === 0 ? 550 : 850);
    assert.equal(state.completed, 1);
    const town = stepAdventure(state, at(13010), empty, targets);
    assert.equal(town.chapter, "city");
    const target = targets.find(
      (h) => h.distance > 13100 && h.distance < 15900,
    )!;
    const delivered = {
      ...empty,
      houseScores: { [target.id]: { points: 900, distance: 2 } },
    };
    const finish = stepAdventure(town, at(15980), delivered, targets);
    assert.equal(finish.completed, 2);
    assert.equal(finish.bonus, state.bonus + 1000);
    assert.equal(finish.dialogue?.line, storyLines.star.line);
    const quiet = stepAdventure(finish, at(16800), delivered, targets);
    assert.equal(quiet.dialogue, null);
    assert.equal(quiet.bonus, finish.bonus);
  }
});

test("each other mode offers a unique task without blocking flight or awarding twice", () => {
  const secret = targets.find((h) => h.secret)!;
  for (const mode of [
    "free",
    "daily",
    "school",
    "precision",
    "storm",
    "endless",
  ] as const) {
    let state = initial(mode);
    const delivery = {
      ...empty,
      deliveries: 1,
      bestCombo: 3,
      houseScores: {
        a: { points: 990, distance: 1 },
        b: { points: 990, distance: 2 },
      },
    };
    for (let d = 0; d <= 2600; d += 10) {
      const flight =
        mode === "free"
          ? { ...at(secret.distance), x: secret.x, altitude: secret.y + 60 }
          : at(d);
      state = stepAdventure(state, flight, delivery, targets);
      assert.equal(state.prompt, null);
    }
    assert.equal(state.completed, 1, mode);
    assert.ok(state.bonus > 0);
    assert.equal(
      stepAdventure(state, at(3000), delivery, targets).bonus,
      state.bonus,
    );
  }
});

test("storm stamina and endless collisions reset only their active side task", () => {
  for (const mode of ["storm", "endless"] as const) {
    let state = initial(mode);
    for (let d = 0; d <= 1800; d += 10)
      state = stepAdventure(state, at(d), empty, targets);
    assert.ok(state.progress > 1500);
    const setback = {
      ...at(1810),
      lives: mode === "endless" ? 2 : 3,
      stamina: mode === "storm" ? 0.2 : 1,
    };
    state = stepAdventure(state, setback, empty, targets);
    assert.equal(state.progress, 0);
    assert.equal(state.bonus, 0);
  }
});
