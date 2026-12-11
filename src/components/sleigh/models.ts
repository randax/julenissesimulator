import {
  MeshBuilder,
  colour,
  part,
  point,
  transform,
  type ModelPart,
  type Vec3,
} from "./geometry.ts";

import { createPassenger, type PassengerRig } from "./characters.ts";
import { createPackageMeshes } from "./package-models.ts";
import { createCarriage, createCargoStages, type Livery } from "./carriage.ts";
import {
  createMotion,
  stepMotion,
  stepFabric,
  type Kinematics,
} from "./motion.ts";

import type { Cast } from "./assets.ts";

interface Deer {
  root: ModelPart;
  body: ModelPart;
  head: ModelPart;
  ears: ModelPart[];
  tail: ModelPart;
  legs: { hip: ModelPart; knee: ModelPart; fetlock: ModelPart }[];
  phase: number;
}
function reindeer(cast: Cast, position: Vec3, phase: number): Deer {
  const body = cast("deer.body"),
    head = cast("deer.head"),
    tail = cast("deer.tail");
  body.position = [0, 0, 0];
  const ears = [cast("deer.earL"), cast("deer.earR")];
  head.children.push(...ears);
  body.children.push(head, tail);
  const legs = Array.from({ length: 4 }, (_, i) => {
    const hip = cast("deer.hip" + i),
      knee = cast("deer.knee" + i),
      fetlock = cast("deer.fetlock" + i);
    hip.children.push(knee);
    knee.children.push(fetlock);
    body.children.push(hip);
    return { hip, knee, fetlock };
  });
  return {
    root: part(null, position, [body]),
    body,
    head,
    tail,
    ears,
    legs,
    phase,
  };
}

export interface RigActivity {
  livery?: Livery;
  speaking?: number;
  charge?: number;
  giftIndex?: number;
  release?: number;
  cargo?: number;
  stamina?: number;
  grounded?: boolean;
  wind?: number;
  success?: number;
}

export interface SleighRig {
  cargo: ModelPart;
  heldGift: ModelPart;
  reins: ModelPart;
  root: ModelPart;
  carriage: ModelPart;
  passengers: readonly PassengerRig[];
  reset: (time?: number) => void;
  update: (
    time: number,
    speed: number,
    bank: number,
    flying: boolean,
    gentle: boolean,
    movement?: Kinematics,
    activity?: RigActivity,
  ) => void;
}
export function createSleighRig(cast: Cast): SleighRig {
  const carriage = createCarriage(cast);
  // Paint variants are built only on first selection. Switching keeps the same
  // passengers and all animated attachments in the scene graph.
  const liveries = new Map<Livery, Float32Array>([["classic", carriage.mesh!]]);
  const julius = createPassenger(cast, "julius"),
    helper = createPassenger(cast, "helper");
  carriage.children.push(julius.root, helper.root);
  const fabricVelocity = helper.scarfLinks.map((): Vec3 => [0, 0, 0]);
  const team = [
    reindeer(cast, [-4.5, 0.4, -17], 0),
    reindeer(cast, [4.5, 0.4, -17], 1.7),
    reindeer(cast, [0, 0.6, -23], 0.8),
  ];
  const cargoStages = createCargoStages();
  const cargo = part(cargoStages[4]);
  const giftMeshes = createPackageMeshes();
  const heldGift = part(null, [0.08, -0.34, -1.5]);
  helper.rightArm.children.push(heldGift);
  // Each trace is a chain of stretched unit-length leather segments. Transform
  // the anchors every frame, keeping tension responsive to gait and banking.
  const traceMesh = new MeshBuilder()
    .rod([0, 0, 0], [0, 0, -1], 0.039, colour(0x4a2c1c), 5)
    .rod([0, 0.032, 0], [0, 0.032, -1], 0.011, colour(0xb89a68), 4)
    .build();
  const reins = part();
  const grips = [julius.leftArm, julius.rightArm].map((arm, index) => {
    const piece = { ...part(traceMesh), scale: [1, 1, 1] as Vec3 };
    reins.children.push(piece);
    return { arm, piece, side: index ? 1 : -1 };
  });
  function span(piece: ModelPart & { scale: Vec3 }, start: Vec3, end: Vec3) {
    const dx = end[0] - start[0],
      dy = end[1] - start[1],
      dz = end[2] - start[2];
    piece.position = start;
    piece.rotation = [
      Math.atan2(dy, Math.hypot(dx, dz)),
      Math.atan2(-dx, -dz),
      0,
    ];
    piece.scale[2] = Math.hypot(dx, dy, dz);
  }
  const traces = team.flatMap((deer) =>
    [-1, 1].map((side) => {
      const pieces = Array.from({ length: 5 }, () => ({
        ...part(traceMesh),
        scale: [1, 1, 1] as Vec3,
      }));
      reins.children.push(...pieces);
      return { deer, side, pieces };
    }),
  );
  const root = part(
    null,
    [0, 0, 0],
    [carriage, cargo, reins, ...team.map((deer) => deer.root)],
  );
  let gaitTime = 0,
    lastTime = 0,
    motion = createMotion();
  return {
    root,
    carriage,
    passengers: [julius, helper],
    cargo,
    heldGift,
    reins,
    reset(time = 0) {
      motion = createMotion();
      helper.scarfLinks.forEach((link, index) => {
        link.rotation = [0, 0, 0];
        fabricVelocity[index].fill(0);
      });
      gaitTime = 0;
      lastTime = time;
      root.rotation = [0, 0, 0];
      carriage.position = [0, 0, 0];
      cargo.mesh = cargoStages[4];
      heldGift.mesh = null;
    },
    update(time, speed, bank, flying, gentle, movement, activity = {}) {
      const unit = (n: number | undefined, fallback = 0) =>
        n !== undefined && Number.isFinite(n)
          ? Math.max(0, Math.min(1, n))
          : fallback;
      const livery = activity.livery ?? "classic";
      let coach = liveries.get(livery);
      if (!coach) {
        coach = createCarriage(cast, livery).mesh!;
        liveries.set(livery, coach);
      }
      carriage.mesh = coach;
      const charge = unit(activity.charge),
        release = unit(activity.release);
      const stamina = unit(activity.stamina, 1),
        success = unit(activity.success);
      const load = unit(activity.cargo, 1);
      const ground = activity.grounded ?? !flying;
      const breeze = Math.max(-1, Math.min(1, (activity.wind ?? 0) / 16));
      const swing = gentle ? 0.25 : 1;
      cargo.mesh = cargoStages[Math.round(load * 4)];
      heldGift.mesh =
        charge > 0 && load > 0
          ? (giftMeshes[activity.giftIndex ?? 0] ?? giftMeshes[0])
          : null;
      const dt = Math.max(0, Math.min(0.1, time - lastTime));
      const input = movement ?? {
        lateralVelocity: flying ? (-bank / 0.3) * 60 : 0,
        verticalVelocity: 0,
        forwardAcceleration: 0,
      };
      motion = stepMotion(motion, input, dt, gentle);
      const cadence = flying
        ? (5.8 + speed * 0.012) * (0.78 + stamina * 0.22)
        : 1.6;
      if (time < lastTime) gaitTime = 0;
      gaitTime += Math.max(0, Math.min(0.1, time - lastTime)) * cadence;
      lastTime = time;
      root.rotation[0] = motion.pitch;
      root.rotation[2] = motion.roll;
      carriage.position[0] = motion.sway;
      carriage.position[1] =
        motion.heave + (gentle ? 0 : Math.sin(time * 2.5) * 0.025);
      carriage.rotation[0] = gentle ? 0 : Math.sin(time * 3.2) * 0.006;
      carriage.rotation[2] = gentle ? 0 : Math.sin(time * 2.1) * 0.008;
      const bounce =
        ground && flying
          ? Math.sin(time * 37) * Math.min(speed / 150, 1) * 0.043 * swing
          : 0;
      carriage.position[1] += bounce;
      cargo.position = [...carriage.position];
      cargo.rotation = [...carriage.rotation];
      cargo.rotation[2] += motion.roll * 0.026;
      for (const passenger of [julius, helper]) {
        const phase = passenger === julius ? 0 : 1.73;
        passenger.torso.position[1] =
          swing * (0.016 * Math.sin(time * 2.4 + phase) + success * 0.05);
        const blink = (time + phase + 0.8) % 3.85;
        const closure = Math.max(0, 1 - Math.abs(blink - 0.083) / 0.083);
        const eyeScale = passenger.eyes as ModelPart & { scale: Vec3 };
        eyeScale.scale = [1, 1 - 0.978 * closure, 1];
        passenger.eyes.position[0] =
          Math.sin(time * 0.8 + phase) * 0.004 - motion.roll * 0.018;
        passenger.lids.position[2] = closure > 0.65 ? 0 : 0.4;
        passenger.brows.position[1] =
          0.29 +
          0.031 * success +
          0.006 * Math.sin(time * 2 + phase) -
          0.009 * (1 - stamina);
        passenger.brows.rotation[2] =
          0.045 * success * Math.sin(time * 2 + phase);
        const talk =
          unit(activity.speaking) * (0.5 + 0.5 * Math.sin(14 * time + phase));
        passenger.curls.rotation[0] =
          swing *
          (-speed / 1600 + 0.032 * Math.sin(6 * time + phase) + talk * 0.05);
        passenger.curls.rotation[2] =
          swing *
          (breeze * 0.14 +
            motion.roll * 0.22 +
            0.028 * Math.sin(8 * time + phase));
        passenger.scarfLinks.forEach((link, index) => {
          const drag = Math.min(speed / 260, 1);
          const gust = 0.2 + 0.8 * drag;
          stepFabric(
            link.rotation,
            fabricVelocity[index],
            [
              swing *
                (-drag * 0.086 +
                  0.074 * gust * Math.sin(time * 7 - index * 0.83)),
              swing *
                (breeze * 0.088 +
                  0.057 * gust * Math.cos(time * 5.6 - index * 0.79)),
              swing *
                (0.12 * gust * Math.cos(time * 5.22 - index * 0.83) +
                  motion.roll * 0.27),
            ],
            index,
            dt,
          );
        });
        passenger.smile.rotation[0] = success * 0.36;
        passenger.smile.position[1] = -0.318 + success * 0.021 - talk * 0.035;
        passenger.smile.position[2] = passenger === julius ? -0.585 : -0.447;
        passenger.torso.rotation[0] = -motion.pitch * 0.2;
        passenger.torso.rotation[2] = -motion.roll * 0.28;
        passenger.head.rotation[0] =
          -motion.pitch * 0.65 + (gentle ? 0 : Math.sin(time * 1.8) * 0.008);
        passenger.head.rotation[1] =
          swing * (motion.roll * 0.17 + Math.sin(time * 0.95 + phase) * 0.017);
        passenger.head.rotation[0] += swing * success * 0.045;
        passenger.head.rotation[2] = -motion.roll * 0.6;
        passenger.leftArm.rotation[0] = motion.pitch * 0.12;
        passenger.rightArm.rotation[0] = motion.pitch * 0.12;
        passenger.leftArm.rotation[2] = motion.roll * 0.08;
        passenger.rightArm.rotation[2] = motion.roll * 0.08;
        if (passenger.scarf)
          passenger.scarf.rotation[0] =
            (gentle ? 0.25 : 1) *
            (-Math.min(speed / 230, 1.5) * 0.12 + Math.sin(time * 5.2) * 0.035);
      }
      julius.leftArm.rotation[0] += -motion.roll * 0.43;
      julius.rightArm.rotation[0] += motion.roll * 0.43;
      helper.rightArm.rotation[0] += charge * 1.22 + release * 0.44;
      helper.rightArm.rotation[1] = -charge * 0.38;
      helper.rightArm.rotation[2] += (charge + release * 0.45) * 0.48;
      helper.torso.rotation[1] = -charge * 0.16;
      helper.leftArm.rotation[0] += success * 0.63;
      if (helper.scarf)
        helper.scarf.rotation[1] =
          swing * (breeze * 0.23 + Math.sin(time * 6.2) * 0.075);
      for (const deer of team) {
        const cycle = gaitTime + deer.phase;
        deer.body.position[1] = Math.sin(cycle * 2) * (flying ? 0.16 : 0.025);
        deer.tail.rotation[0] = Math.sin(cycle * 0.79) * 0.21 + 0.11;
        deer.tail.rotation[2] = Math.sin(time * 3.2 + deer.phase) * 0.22;
        deer.ears.forEach((ear, index) => {
          const side = index ? 1 : -1;
          ear.rotation[2] =
            side * (0.12 + 0.19 * Math.sin(time * 2.6 + deer.phase + side));
          ear.rotation[1] =
            side * (0.28 * Math.sin(time * 1.8 + deer.phase) + breeze * 0.18);
        });
        deer.body.rotation[0] = Math.sin(cycle) * 0.025;
        deer.head.rotation[0] =
          Math.sin(cycle + 0.6) * 0.07 - (1 - stamina) * 0.18;
        deer.head.rotation[1] =
          motion.roll * 0.2 +
          Math.sin(time * 1.12 + deer.phase) * (flying ? 0.036 : 0.19);
        deer.head.rotation[2] = Math.sin(cycle * 0.5) * 0.035;
        deer.legs.forEach(({ hip, knee, fetlock }, index) => {
          const gait = cycle + (index === 0 || index === 3 ? 0 : Math.PI);
          const rear = index % 2 === 1;
          const extension = Math.sin(gait);
          const power = flying ? 0.85 + 0.15 * stamina : 0.035;
          const fold = Math.max(0, Math.sin(gait + 1));
          hip.rotation[0] =
            power *
            (extension * (rear ? 0.68 : 0.75) +
              0.075 * Math.sin(2 * gait + deer.phase));
          hip.rotation[2] = (index < 2 ? -1 : 1) * (0.035 + 0.029 * fold);
          fetlock.rotation[0] =
            power * ((rear ? -0.24 : 0.37) * fold - 0.11 * extension);
          knee.rotation[0] = flying
            ? (ground ? 0.04 : 0.2) + fold * (rear ? -0.65 : 0.87)
            : 0.045;
        });
        deer.root.rotation[2] = -motion.roll * 0.15;
        deer.root.rotation[0] = -motion.pitch * 0.12;
      }
      const carriageMatrix = transform(carriage.position, carriage.rotation);
      for (const { arm, piece, side } of grips) {
        let hand: Vec3 = [side * 0.025, -0.59, -1.35];
        for (const node of [arm, julius.torso, julius.root]) {
          hand = point(transform(node.position, node.rotation), hand);
        }
        span(
          piece,
          point(carriageMatrix, hand),
          point(carriageMatrix, [side * 1.48, 2.73, -3.55]),
        );
      }
      for (const { deer, side, pieces } of traces) {
        const anchor = point(carriageMatrix, [side * 1.48, 2.73, -3.55]);
        const harness = point(
          transform(deer.body.position, deer.body.rotation),
          [side * 0.81, 2.7, -0.4],
        );
        const end = point(
          transform(deer.root.position, deer.root.rotation),
          harness,
        );
        let start = anchor;
        pieces.forEach((piece, index) => {
          const t = (index + 1) / pieces.length,
            bend = 4 * t * (1 - t);
          const next: Vec3 = [
            anchor[0] +
              (end[0] - anchor[0]) * t +
              bend * (breeze * 0.12 + motion.roll * 0.4),
            anchor[1] +
              (end[1] - anchor[1]) * t -
              bend *
                (flying
                  ? 0.43 +
                    side * motion.roll * 0.44 +
                    Math.sin(gaitTime + deer.phase) * 0.055
                  : 1.05),
            anchor[2] + (end[2] - anchor[2]) * t,
          ];
          span(piece, start, next);
          start = next;
        });
      }
    },
  };
}
