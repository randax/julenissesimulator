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
import { createCarriage, createCargoStages } from "./carriage.ts";
import { createMotion, stepMotion, type Kinematics } from "./motion.ts";

const cream = colour(0xd5c8aa),
  dark = colour(0x302d28),
  gold = colour(0xc59b50);
function mesh(build: (m: MeshBuilder) => void, position: Vec3 = [0, 0, 0]) {
  const m = new MeshBuilder();
  build(m);
  return part(m.build(), position);
}
function chain(m: MeshBuilder, points: Vec3[], radius: number, tint = gold, sides = 7) {
  for (let i = 1; i < points.length; i++)
    m.rod(points[i - 1], points[i], radius, tint, sides);
}

interface Deer {
  root: ModelPart;
  body: ModelPart;
  head: ModelPart;
  ears: ModelPart[];
  tail: ModelPart;
  legs: { hip: ModelPart; knee: ModelPart }[];
  phase: number;
}
function reindeer(position: Vec3, phase: number): Deer {
  const fur = colour(phase === 0 ? 0xa27d59 : phase > 1 ? 0x74604e : 0x997d65);
  const winterCoat = colour(phase > 1 ? 0xa4957a : 0xc8ad83);
  const body = mesh((m) => {
    m.ellipsoid([0, 2.6, 0], [0.84, 1.05, 1.7], fur, 18, 11);
    m.ellipsoid([0, 2.6, 1.16], [0.73, 0.84, 0.72], cream);
    // Distinct haunches, dark saddle and layered winter coat along the flanks.
    for (const side of [-1, 1]) {
      m.ellipsoid([side * 0.5, 2.45, 0.94], [0.44, 0.8, 0.75], fur, 15, 9);
      m.ellipsoid([side * 0.47, 2.47, -0.95], [0.38, 0.8, 0.795], fur, 13, 8);
      for (let i = 0; i < 74; i++) {
        const t = (i * 0.618033 + phase) % 1,
          theta = ((i % 13) / 12) * 2.0 - 0.3;
        const z = 2.7 * t - 1.38,
          r = Math.sqrt(1 - (z / 1.7) ** 2);
        const x = side * Math.cos(theta) * 0.848 * r,
          y = 2.6 + Math.sin(theta) * 1.054 * r;
        m.rod(
          [x, y, z],
          [x + side * 0.024, y - 0.035, z + 0.17],
          0.022,
          i % 4 ? winterCoat : cream,
          3,
          0.002,
        );
      }
      // A chestnut breeching strap bridges the rump, with a chased brass buckle.
      const strap: Vec3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i * Math.PI) / 28;
        strap.push([
          side * 0.965 * Math.cos(a),
          2.65 - 0.16 * Math.sin(a),
          0.85 + 1.07 * Math.sin(a),
        ]);
      }
      chain(m, strap, 0.07, colour(0x573421), 6);
      chain(
        m,
        strap.map(([x, y, z]) => [x, y + 0.055, z + 0.018] as Vec3),
        0.014,
        gold,
        4,
      );
      m.box([side * 0.637, 2.53, 1.704], [0.17, 0.22, 0.1], gold);
      m.box([side * 0.637, 2.53, 1.76], [0.105, 0.12, 0.012], dark);
      for (let i = 0; i < 3; i++) {
        const x = side * (0.23 + i * 0.21),
          z = 1.91 - i * 0.09;
        m.rod([x, 2.53, z], [x, 2.34, z], 0.018, gold, 5);
        m.ellipsoid([x, 2.31, z], [0.09, 0.102, 0.09], gold, 8, 5);
        m.rod(
          [x - 0.05, 2.28, z + 0.075],
          [x + 0.05, 2.28, z + 0.075],
          0.012,
          dark,
          4,
        );
      }
    }
    m.ellipsoid([0, 3.43, -0.12], [0.49, 0.225, 1.06], colour(0x76604a), 16, 7);
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2;
      m.ellipsoid(
        [Math.cos(a) * 0.57, 2.57 + Math.sin(a) * 0.61, 1.64],
        [0.11, 0.2, 0.15],
        i % 3 ? cream : colour(0xc4b38e),
        7,
        5,
      );
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        m.ellipsoid(
          [side * (0.43 - i * 0.025), 2.9 + i * 0.19, -1.4 - i * 0.045],
          [0.1, 0.27, 0.16],
          colour(0xb5a17e),
          7,
          5,
        );
      }
    m.ellipsoid([0, 3.35, -1.3], [0.53, 1.2, 0.63], fur);
    m.ellipsoid([0, 2.5, -1.12], [0.65, 0.82, 0.65], colour(0xbaa385));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2,
        b = ((i + 1) / 18) * Math.PI * 2;
      m.rod(
        [Math.cos(a) * 0.85, 2.62 + Math.sin(a) * 1.02, -0.4],
        [Math.cos(b) * 0.85, 2.62 + Math.sin(b) * 1.02, -0.4],
        0.075,
        dark,
      );
    }
    for (const side of [-1, 1]) {
      m.rod([side * 0.65, 3.1, -1.1], [side * 0.5, 2.05, -1.1], 0.09, dark);
      m.ellipsoid([side * 0.52, 2.35, -1.4], [0.14, 0.17, 0.14], gold, 8, 5);
    }
  });
  const head = mesh(
    (m) => {
      m.ellipsoid([0, 0, 0], [0.46, 0.61, 0.69], fur, 16, 10);
      m.ellipsoid([0, -0.21, -0.64], [0.34, 0.31, 0.6], colour(0xb49b7a));
      m.ellipsoid([0, -0.2, -1.14], [0.3, 0.2, 0.16], dark);
      for (const side of [-1, 1]) {
        m.ellipsoid(
          [side * 0.433, 0.085, -0.33],
          [0.038, 0.019, 0.032],
          cream,
          7,
          4,
        );
        m.ellipsoid(
          [side * 0.106, -0.188, -1.286],
          [0.044, 0.038, 0.016],
          colour(0x191611),
          7,
          4,
        );
        chain(
          m,
          [
            [side * 0.44, 0.19, 0.05],
            [side * 0.443, -0.11, -0.3],
            [side * 0.318, -0.26, -0.8],
            [side * 0.25, -0.4, -0.9],
          ],
          0.039,
          colour(0x512e1e),
        );
        m.ellipsoid(
          [side * 0.456, -0.11, -0.3],
          [0.061, 0.071, 0.06],
          gold,
          7,
          4,
        );
        m.ellipsoid([side * 0.42, 0.05, -0.3], [0.065, 0.085, 0.08], dark);
        const points: Vec3[] = [
          [side * 0.25, 0.48, 0.15],
          [side * 0.52, 1.0, 0.23],
          [side * 1.0, 1.55, 0.25],
          [side * 1.45, 2.12, 0.08],
          [side * 1.6, 2.65, -0.05],
        ];
        for (let i = 1; i < points.length; i++) {
          points[i][0] *= 1 + 0.105 * Math.sin(phase * 3 + side);
          points[i][1] *= 1 + 0.095 * Math.sin(phase * 2 - side);
          points[i][2] += 0.14 * Math.sin(i * 0.72 + phase);
        }
        for (let i = 1; i < points.length; i++)
          m.rod(
            points[i - 1],
            points[i],
            0.11 - i * 0.015,
            colour(0x7d6f57),
            7,
            0.09 - i * 0.015,
          );
        for (let j = 1; j < 4; j++) {
          const p = points[j];
          chain(
            m,
            [
              p,
              [p[0] + side * 0.52, p[1] + 0.12, p[2] - 0.25],
              [p[0] + side * 0.68, p[1] + 0.58, p[2] - 0.4],
            ],
            0.055,
            colour(0x8e7e61),
          );
          chain(
            m,
            [
              p,
              [p[0] - side * 0.1, p[1] + 0.32, p[2] + 0.25],
              [p[0] - side * 0.25, p[1] + 0.65, p[2] + 0.28],
            ],
            0.045,
            colour(0x8e7e61),
          );
        }
      }
    },
    [0, 4.55, -1.72],
  );
  const ears = [-1, 1].map((side) =>
    mesh(
      (m) => {
        m.ellipsoid([side * 0.31, 0.1, 0.08], [0.43, 0.17, 0.21], fur, 12, 7);
        m.ellipsoid(
          [side * 0.37, 0.12, 0.215],
          [0.28, 0.105, 0.095],
          winterCoat,
          10,
          6,
        );
        m.rod(
          [side * 0.44, 0.13, 0.09],
          [side * 0.76, 0.22, 0.13],
          0.11,
          fur,
          6,
          0.018,
        );
      },
      [side * 0.3, 0.27, 0.05],
    ),
  );
  const tail = mesh(
    (m) => {
      m.ellipsoid([0, -0.14, 0.12], [0.19, 0.32, 0.2], cream, 10, 7);
      m.ellipsoid([0, -0.02, 0.16], [0.145, 0.21, 0.18], winterCoat, 9, 6);
    },
    [0, 2.99, 1.715],
  );
  head.children.push(...ears);
  body.children.push(head, tail);
  const legs: Deer["legs"] = [];
  for (const side of [-1, 1])
    for (const front of [-1, 1]) {
      const knee = mesh(
        (m) => {
          m.rod([0, 0, 0], [0, -1.05, -0.05], 0.105, fur);
          m.ellipsoid([0, -0.1, 0], [0.145, 0.18, 0.15], winterCoat, 8, 5);
          m.rod([0, -0.7, -0.035], [0, -1, -0.09], 0.11, cream, 7, 0.135);
          for (const toe of [-1, 1])
            m.ellipsoid(
              [toe * 0.084, -1.11, -0.14],
              [0.082, 0.14, 0.235],
              dark,
              9,
              5,
            );
        },
        [0, -0.95, 0],
      );
      const hip = mesh(
        (m) => {
          m.ellipsoid([0, -0.4, 0], [0.22, 0.66, 0.25], fur);
          m.rod([0, 0, 0], [0, -0.95, 0], 0.15, fur);
        },
        [side * 0.55, 2.2, front * 1.05],
      );
      hip.children.push(knee);
      body.children.push(hip);
      legs.push({ hip, knee });
    }
  return {
    root: part(null, position, [body]),
    body,
    head,
    ears,
    tail,
    legs,
    phase,
  };
}

export interface RigActivity {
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
export function createSleighRig(): SleighRig {
  const carriage = createCarriage();
  const julius = createPassenger(true, [-1.05, 2.0, -0.4]),
    helper = createPassenger(false, [1.05, 2.0, -0.4]);
  carriage.children.push(julius.root, helper.root);
  const team = [
    reindeer([-4.5, 0.4, -17], 0),
    reindeer([4.5, 0.4, -17], 1.7),
    reindeer([0, 0.6, -23], 0.8),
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
      const charge = unit(activity.charge),
        release = unit(activity.release);
      const stamina = unit(activity.stamina, 1),
        success = unit(activity.success);
      const load = unit(activity.cargo, 1);
      const ground = activity.grounded ?? !flying;
      const breeze = Math.max(-1, Math.min(1, (activity.wind ?? 0) / 16));
      const swing = gentle ? 0.25 : 1;
      cargo.mesh = cargoStages[Math.round(load * 4)];
      heldGift.mesh = charge > 0 && load > 0 ? (giftMeshes[activity.giftIndex ?? 0] ?? giftMeshes[0]) : null;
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
        const blink = (time + phase) % 3.85;
        passenger.lids.position[2] = blink < 0.115 ? 0 : 0.4;
        passenger.smile.rotation[0] = success * 0.36;
        passenger.smile.position[1] = -0.318 + success * 0.021;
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
        deer.legs.forEach(({ hip, knee }, index) => {
          const gait = cycle + (index === 0 || index === 3 ? 0 : Math.PI);
          hip.rotation[0] = Math.sin(gait) * (flying ? 0.72 : 0.025);
          knee.rotation[0] = flying
            ? (ground ? 0.04 : 0.2) + Math.max(0, Math.sin(gait + 1.0)) * 0.9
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
