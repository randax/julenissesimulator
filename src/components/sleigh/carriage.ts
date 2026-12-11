import {
  MeshBuilder,
  STRIDE,
  colour,
  cross,
  normalize,
  part,
  transform,
  type Colour,
  type ModelPart,
  type Vec3,
} from "./geometry.ts";

const timber = colour(0x71452f),
  darkWood = colour(0x3d281f),
  honeyWood = colour(0x94704a);
const brass = colour(0xb89558),
  polished = colour(0xd0ad69),
  steel = colour(0x596269);
const leather = colour(0x553831),
  piping = colour(0x98705a),
  thread = colour(0xc2a081);
const plankTones = [
  0x70422d, 0x7d4b31, 0x6a402b, 0x795039, 0x6e432e, 0x84563b,
].map(colour);
const TAU = Math.PI * 2;

function chain(
  mesh: MeshBuilder,
  points: Vec3[],
  radius: number,
  tint: Colour,
  segments = 7,
) {
  for (let i = 1; i < points.length; i++)
    mesh.rod(points[i - 1], points[i], radius, tint, segments);
}
function oval(
  mesh: MeshBuilder,
  center: Vec3,
  radiusX: number,
  radiusY: number,
  tint: Colour,
  tube = 0.025,
  segments = 28,
) {
  const points: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * TAU;
    points.push([
      center[0] + Math.cos(a) * radiusX,
      center[1] + Math.sin(a) * radiusY,
      center[2],
    ]);
  }
  chain(mesh, points, tube, tint, 6);
}
function rivet(mesh: MeshBuilder, p: Vec3, radius = 0.045) {
  mesh.ellipsoid(p, [radius, radius, radius * 0.7], polished, 6, 3);
}

const widthAt = (z: number) =>
  2.46 +
  0.2 * Math.sin(((z + 3.4) / 6.8) * Math.PI) -
  0.34 * Math.pow(Math.max(0, -z) / 3.4, 4);
const rimAt = (z: number) =>
  2.65 +
  0.72 * Math.pow(Math.max(0, -z) / 3.4, 3) +
  0.09 * Math.pow(z / 3.4, 2);
function hullPoint(side: number, z: number, u: number, inset = 0): Vec3 {
  const radius =
    widthAt(z) * (0.69 + 0.31 * Math.sin((u * Math.PI) / 2)) - inset;
  return [side * radius, 1.02 + u * (rimAt(z) - 1.02), z];
}
function hullNormal(side: number, z: number, u: number): Vec3 {
  const below = hullPoint(side, z, Math.max(0, u - 0.002)),
    above = hullPoint(side, z, Math.min(1, u + 0.002));
  const before = hullPoint(side, z - 0.002, u),
    after = hullPoint(side, z + 0.002, u);
  const up = above.map((value, i) => value - below[i]) as Vec3;
  const along = after.map((value, i) => value - before[i]) as Vec3;
  const n = normalize(cross(up, along));
  return side > 0 ? n : (n.map((value) => -value) as Vec3);
}
function curvedHull(mesh: MeshBuilder, paint: Colour[]) {
  mesh.box([0, 1.15, 0], [3.75, 0.36, 6.7], darkWood);
  // Each timber strake follows the boat-like cross section and the rising prow.
  const rows = 6,
    steps = 28;
  for (const side of [-1, 1])
    for (let row = 0; row < rows; row++)
      for (let step = 0; step < steps; step++) {
        const z = -3.4 + (step / steps) * 6.8,
          zn = -3.4 + ((step + 1) / steps) * 6.8;
        const u = row / rows,
          un = (row + 1) / rows;
        for (const inset of [0, 0.15]) {
          let points = [
            hullPoint(side, z, u, inset),
            hullPoint(side, z, un, inset),
            hullPoint(side, zn, un, inset),
            hullPoint(side, zn, u, inset),
          ];
          let normals = [
            hullNormal(side, z, u),
            hullNormal(side, z, un),
            hullNormal(side, zn, un),
            hullNormal(side, zn, u),
          ];
          if (inset) {
            normals = normals.map((n) => n.map((value) => -value) as Vec3);
            points = [points[0], points[3], points[2], points[1]];
            normals = [normals[0], normals[3], normals[2], normals[1]];
          }
          if (side < 0) {
            points = [points[0], points[3], points[2], points[1]];
            normals = [normals[0], normals[3], normals[2], normals[1]];
          }
          mesh.surface(
            points[0],
            points[1],
            points[2],
            [normals[0], normals[1], normals[2]],
            inset ? timber : paint[row],
          );
          mesh.surface(
            points[0],
            points[2],
            points[3],
            [normals[0], normals[2], normals[3]],
            inset ? timber : paint[row],
          );
        }
      }
  for (const side of [-1, 1]) {
    for (let row = 1; row < rows; row++) {
      const points: Vec3[] = [];
      for (let step = 0; step <= 14; step++) {
        const p = hullPoint(side, -3.4 + (step / 14) * 6.8, row / rows);
        p[0] += side * 0.012;
        points.push(p);
      }
      chain(mesh, points, 0.018, darkWood, 4);
    }
    const rim: Vec3[] = [],
      innerRim: Vec3[] = [];
    for (let step = 0; step <= 32; step++) {
      const z = -3.4 + (step / 32) * 6.8,
        p = hullPoint(side, z, 1);
      rim.push(p);
      innerRim.push([p[0] - side * 0.13, p[1] - 0.09, p[2]]);
    }
    chain(mesh, rim, 0.09, brass, 8);
    chain(mesh, innerRim, 0.04, honeyWood, 6);
    for (const z of [-2.8, -0.95, 1.1, 2.9])
      for (const u of [0.17, 0.36, 0.55, 0.74, 0.92]) {
        const p = hullPoint(side, z, u);
        p[0] += side * 0.035;
        rivet(mesh, p, 0.036);
      }
    // Fine cast scrollwork is raised slightly proud of the timber side panels.
    for (const originZ of [-1.35, 1.15]) {
      const points: Vec3[] = [];
      for (let i = 0; i <= 30; i++) {
        const angle = (i / 30) * Math.PI * 3.6,
          radius = 0.35 * (1 - i / 42);
        const z = originZ + Math.cos(angle) * radius;
        points.push([
          side * (widthAt(z) * 0.98 + 0.04),
          2.08 + Math.sin(angle) * radius * 0.8,
          z,
        ]);
      }
      chain(mesh, points, 0.025, polished, 5);
    }
  }
  // Deck boards remain visible around the passengers' feet and cargo.
  for (let strip = 0; strip < 10; strip++)
    mesh.box(
      [-1.93 + strip * 0.43, 1.4, -0.02],
      [0.405, 0.12, 6.3],
      strip % 2 ? timber : honeyWood,
    );
}

function rearPoint(x: number, u: number): Vec3 {
  const top = 2.62 + 0.18 * Math.pow(x / 2.48, 2);
  return [x, 1.07 + u * (top - 1.07), 3.36 + 0.24 * (1 - Math.pow(x / 2.5, 2))];
}
function rearBoard(mesh: MeshBuilder, paint: Colour[]) {
  const columns = 24,
    rows = 6;
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const x = -2.48 + (column / columns) * 4.96,
        xn = -2.48 + ((column + 1) / columns) * 4.96,
        u = row / rows,
        un = (row + 1) / rows;
      const a = rearPoint(x, u),
        b = rearPoint(xn, u),
        c = rearPoint(xn, un),
        d = rearPoint(x, un);
      const normal = (px: number): Vec3 => normalize([px * 0.077, 0, 1]);
      mesh.surface(
        a,
        b,
        c,
        [normal(x), normal(xn), normal(xn)],
        paint[(row + 1) % paint.length],
      );
      mesh.surface(
        a,
        c,
        d,
        [normal(x), normal(xn), normal(x)],
        paint[(row + 1) % paint.length],
      );
      mesh.quad(
        [a[0], a[1], a[2] - 0.16],
        [d[0], d[1], d[2] - 0.16],
        [c[0], c[1], c[2] - 0.16],
        [b[0], b[1], b[2] - 0.16],
        timber,
      );
    }
  for (const u of [0, 1]) {
    const points: Vec3[] = [];
    for (let column = 0; column <= 32; column++)
      points.push(rearPoint(-2.48 + (column / 32) * 4.96, u));
    chain(mesh, points, u ? 0.075 : 0.055, brass, 8);
  }
  for (let row = 1; row < rows; row++) {
    const points: Vec3[] = [];
    for (let column = 0; column <= 16; column++) {
      const p = rearPoint(-2.48 + (column / 16) * 4.96, row / rows);
      p[2] += 0.013;
      points.push(p);
    }
    chain(mesh, points, 0.018, darkWood, 4);
  }
  // Rear emblem reads from the centered chase camera: an inlaid Nordic star.
  mesh.ellipsoid([0, 1.92, 3.64], [0.47, 0.43, 0.055], darkWood, 20, 8);
  oval(mesh, [0, 1.92, 3.705], 0.46, 0.42, brass, 0.027, 32);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU,
      dx = Math.cos(angle),
      dy = Math.sin(angle),
      length = i % 2 ? 0.27 : 0.35;
    mesh.rod(
      [dx * 0.08, 1.92 + dy * 0.08, 3.72],
      [dx * length, 1.92 + dy * length, 3.72],
      0.024,
      polished,
      5,
    );
    if (i % 2 === 0)
      for (const sign of [-1, 1])
        mesh.rod(
          [dx * length * 0.72, 1.92 + dy * length * 0.72, 3.72],
          [
            dx * length * 0.49 - dy * 0.08 * sign,
            1.92 + dy * length * 0.49 + dx * 0.08 * sign,
            3.72,
          ],
          0.017,
          polished,
          4,
        );
  }
  for (const side of [-1, 1]) {
    const scroll: Vec3[] = [];
    for (let i = 0; i <= 38; i++) {
      const t = i / 38,
        angle = t * Math.PI * 3.4,
        radius = 0.31 * (1 - t * 0.72),
        x = side * (1.03 + Math.cos(angle) * radius);
      scroll.push([x, 1.91 + Math.sin(angle) * radius, 3.64 - 0.038 * x * x]);
    }
    chain(mesh, scroll, 0.024, brass, 5);
    for (const y of [1.27, 2.37]) {
      mesh.box([side * 2.26, y, 3.4], [0.23, 0.34, 0.1], brass);
      rivet(mesh, [side * 2.26, y + 0.1, 3.47], 0.035);
      rivet(mesh, [side * 2.26, y - 0.1, 3.47], 0.035);
    }
  }
}

function runners(mesh: MeshBuilder) {
  const runner: Vec3[] = [];
  for (let i = 0; i <= 16; i++) runner.push([0, 0.1, 4.2 - (i / 16) * 8.05]);
  for (let i = 1; i <= 30; i++) {
    const angle = -Math.PI / 2 + (i / 30) * Math.PI * 1.1;
    runner.push([
      0,
      0.9 + Math.sin(angle) * 0.8,
      -3.85 - Math.cos(angle) * 1.6,
    ]);
  }
  for (const side of [-1, 1]) {
    const points = runner.map(([x, y, z]) => [x + side * 2.88, y, z] as Vec3);
    chain(mesh, points, 0.12, steel, 10);
    chain(
      mesh,
      points.map(([x, y, z]) => [x + side * 0.075, y + 0.085, z] as Vec3),
      0.035,
      polished,
      6,
    );
    for (const z of [-2.45, 1.9]) {
      mesh.rod([side * 2.88, 0.19, z], [side * 2.43, 1.2, z], 0.14, brass, 10);
      mesh.rod(
        [side * 2.88, 0.22, z - 0.36],
        [side * 2.43, 1.15, z + 0.32],
        0.07,
        steel,
        7,
      );
      mesh.box([side * 2.88, 0.24, z], [0.38, 0.13, 0.65], steel);
      for (const offset of [-0.21, 0.21])
        rivet(mesh, [side * 2.88, 0.33, z + offset], 0.047);
      mesh.box([side * 2.45, 1.12, z], [0.28, 0.38, 0.46], brass);
    }
    mesh.rod(
      [side * 2.85, 0.4, -2.45],
      [side * 1.93, 1.12, 1.9],
      0.075,
      steel,
      8,
    );
  }
  for (const z of [-2.45, 1.9]) {
    mesh.rod([-2.87, 0.34, z], [2.87, 0.34, z], 0.1, steel, 8);
    mesh.rod([-2.4, 1.05, z], [2.4, 1.05, z], 0.105, timber, 8);
  }
}

function upholstery(mesh: MeshBuilder) {
  mesh.box([0, 1.65, -0.12], [4.45, 0.38, 1.95], darkWood);
  for (const x of [-1.1, 1.1]) {
    mesh.ellipsoid([x, 1.84, -0.17], [1.065, 0.235, 0.82], leather, 22, 10);
    mesh.ellipsoid([x, 2.52, 0.52], [1.025, 0.68, 0.225], leather, 20, 10);
    oval(mesh, [x, 2.52, 0.754], 0.96, 0.61, piping, 0.025, 32);
    const seatRim: Vec3[] = [];
    for (let i = 0; i <= 38; i++) {
      const a = (i / 38) * TAU;
      seatRim.push([x + Math.cos(a) * 1.01, 1.9, -0.17 + Math.sin(a) * 0.77]);
    }
    chain(mesh, seatRim, 0.025, piping, 6);
    for (const dx of [-0.48, 0, 0.48])
      for (const dy of [-0.27, 0.18]) {
        mesh.ellipsoid(
          [x + dx, 2.52 + dy, 0.759],
          [0.058, 0.058, 0.028],
          darkWood,
          8,
          4,
        );
        for (const sign of [-1, 1])
          mesh.rod(
            [x + dx - 0.22, 2.52 + dy + sign * 0.19, 0.74],
            [x + dx + 0.22, 2.52 + dy - sign * 0.19, 0.74],
            0.012,
            piping,
            4,
          );
      }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU,
        b = a + 0.045;
      mesh.rod(
        [x + Math.cos(a) * 0.93, 2.52 + Math.sin(a) * 0.58, 0.762],
        [x + Math.cos(b) * 0.93, 2.52 + Math.sin(b) * 0.58, 0.762],
        0.008,
        thread,
        4,
      );
    }
  }
}

function cargo(mesh: MeshBuilder, load: number) {
  const sack = colour(0x8e7854),
    seam = colour(0xb09a71),
    strap = colour(0x51382a);
  // Horizontal courses form an open cloth sack. Its folds converge under the drawcord.
  const height = 0.58 + 1.32 * load;
  const rim = 1.46 + height;
  function stitch(r: number, angle: number): Vec3 {
    const gathered =
      (0.5 + Math.cos(r * 4 - 1.8) * 0.35 + r * 0.13) * (0.92 + 0.1 * load) +
      0.16 * Math.max(0, (r - 0.83) / 0.17);
    const fold = gathered + Math.cos(angle * 11 + r * 1.7) * (0.02 + r * 0.045);
    return [
      0.87 + Math.cos(angle) * fold * 1.23,
      1.46 + height * r + Math.sin(angle * 3 + r) * 0.05 * r,
      2.06 + Math.sin(angle) * fold,
    ];
  }
  for (let i = 0; i < 44; i++) {
    const a = (TAU * i) / 44,
      b = (TAU * (i + 1)) / 44;
    for (let j = 0; j < 12; j++) {
      const low = j / 12,
        high = (j + 1) / 12;
      mesh.quad(
        stitch(low, a),
        stitch(high, a),
        stitch(high, b),
        stitch(low, b),
        i % 4 === 2 ? colour(0x796043) : sack,
      );
      if (i % 11 === 0)
        mesh.rod(stitch(low, a), stitch(high, a), 0.018, seam, 4);
    }
    mesh.rod(stitch(1, a), stitch(1, b), 0.038, seam, 5);
    mesh.rod(stitch(0.83, a), stitch(0.83, b), 0.045, strap, 6);
  }
  mesh.ellipsoid(
    [0.87, rim - 0.14, 2.06],
    [0.58, 0.075, 0.45],
    darkWood,
    16,
    5,
  );
  if (load > 0.2) {
    for (const side of [-1, 1]) {
      const gift = new MeshBuilder();
      gift.box(
        [0, 0, 0],
        [0.44, 0.51, 0.48],
        colour(side === 1 ? 0xa43330 : 0x1e574a),
      );
      gift.box([0, 0, 0], [0.073, 0.52, 0.49], polished);
      gift.box([0, 0.25, 0], [0.46, 0.03, 0.085], polished);
      mesh.append(
        gift.build(),
        transform(
          [0.87 + side * 0.25, rim - 0.065, 2.06],
          [0.14, side * 0.18, -side * 0.26],
        ),
      );
    }
  }
  const knot = stitch(0.83, Math.PI / 2);
  for (const side of [-1, 1]) {
    oval(
      mesh,
      [knot[0] + side * 0.1, knot[1], knot[2] + 0.06],
      0.11,
      0.065,
      seam,
      0.018,
      12,
    );
    mesh.rod(
      knot,
      [knot[0] + side * 0.18, knot[1] - 0.28, knot[2] + 0.24],
      0.025,
      seam,
      5,
    );
  }
  if (load < 0.08) return;
  for (const [x, y, z, w, h, d, tint] of [
    [-1.12, 1.82, 2.15, 1.28, 0.84, 1.1, colour(0x6b3031)],
    [-1.2, 2.51, 2.08, 0.9, 0.52, 0.86, colour(0x3d5d50)],
    [-0.18, 1.65, 2.75, 0.63, 0.5, 0.63, colour(0xa0885e)],
  ] as [number, number, number, number, number, number, Colour][]) {
    if (load < 0.48 && y > 2) continue;
    mesh.box([x, y, z], [w, h, d], tint);
    mesh.box([x, y + h / 2 + 0.018, z], [w + 0.04, 0.045, d + 0.04], tint);
    mesh.box([x, y, z + d / 2 + 0.018], [0.12, h, 0.035], brass);
    mesh.box([x, y + h / 2 + 0.05, z], [0.12, 0.025, d + 0.07], brass);
    mesh.box([x, y + h / 2 + 0.052, z], [w + 0.07, 0.025, 0.12], brass);
    for (const side of [-1, 1]) {
      const bow: Vec3[] = [];
      for (let i = 0; i <= 18; i++) {
        const a = (i / 18) * TAU;
        bow.push([
          x + side * 0.16 + Math.cos(a) * 0.16,
          y + h / 2 + 0.12 + Math.sin(a) * 0.07,
          z + Math.sin(a) * 0.1,
        ]);
      }
      chain(mesh, bow, 0.025, polished, 5);
    }
  }
  if (load < 0.48) return;
  // A broad leather cargo belt and a brass tongue buckle secure the load.
  chain(
    mesh,
    [
      [-1.85, 1.48, 2.84],
      [-1.85, 2.3, 2.84],
      [-1.48, 2.87, 2.84],
      [-0.63, 2.88, 2.84],
      [-0.44, 2.28, 2.84],
    ],
    0.055,
    strap,
    6,
  );
  mesh.box([-1.26, 2.9, 2.84], [0.32, 0.045, 0.22], brass);
  mesh.box([-1.26, 2.93, 2.84], [0.2, 0.025, 0.12], darkWood);
}

function lantern(mesh: MeshBuilder, x: number) {
  const y = 2.98,
    z = -2.77;
  mesh.rod([x, y - 0.3, z], [x, y + 0.6, z], 0.04, brass, 7);
  mesh.box([x, y, z], [0.31, 0.48, 0.31], colour(0xffb657), 1.3);
  for (const side of [-1, 1])
    for (const end of [-1, 1])
      mesh.rod(
        [x + side * 0.18, y - 0.3, z + end * 0.18],
        [x + side * 0.18, y + 0.3, z + end * 0.18],
        0.027,
        brass,
        5,
      );
  mesh.box([x, y - 0.31, z], [0.44, 0.07, 0.44], brass);
  mesh.cone([x, y + 0.39, z], 0.32, 0.22, brass, 10);
  oval(mesh, [x, y + 0.59, z], 0.1, 0.13, brass, 0.022, 16);
}

/** A single detailed carriage mesh; passenger rigs are attached by the animation owner. */
export type Livery = "classic" | "midnight" | "aurora";
const lacquers = {
  classic: plankTones,
  midnight: [0x142e4b, 0x213a5f, 0x1a344e, 0x265277, 0x1d3b66, 0x345372].map(
    colour,
  ),
  aurora: [0x17584c, 0x15685b, 0x214c4f, 0x247a6c, 0x125646, 0x1e6457].map(
    colour,
  ),
};

/** Recessed enamel panels, punched silver stars and polished chased moulding. */
function coachwork(mesh: MeshBuilder, livery: Livery) {
  const midnight = livery === "midnight";
  const accent = colour(midnight ? 0xcfe5fa : 0x7bf4bb);
  const trim = midnight ? colour(0xa9c2d8) : polished;
  const sidePoint = (side: number, z: number, u: number): Vec3 => {
    const p = hullPoint(side, z, u);
    p[0] += side * 0.055;
    return p;
  };
  for (const side of [-1, 1]) {
    for (const row of [0.1, 0.84]) {
      const edge = Array.from({ length: 33 }, (_, i) =>
        sidePoint(side, -3.32 + 0.2075 * i, row),
      );
      chain(mesh, edge, 0.023, trim, 5);
    }
    // Hand-painted fluting catches light along the curved gunwale.
    for (let i = 0; i < 13; i++) {
      const z = -3.05 + 0.505 * i;
      const p = sidePoint(side, z, 0.885);
      mesh.ellipsoid(p, [0.036, 0.049, 0.048], trim, 6, 4, -1);
      for (const offset of [-0.08, 0.08]) {
        const top = sidePoint(side, z + offset, 0.795);
        mesh.rod(p, top, 0.017, trim, 4, 0.004);
      }
    }
    if (livery === "classic") continue;
    const positions: Vec3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60,
        z = -3.2 + 6.4 * t;
      const u = midnight
        ? 0.49 + 0.18 * Math.sin(t * 14) * Math.cos(t * 3.5)
        : 0.45 + 0.17 * Math.sin(t * 10 + side);
      const p = sidePoint(side, z, u);
      positions.push(p);
      if (midnight && i % 6 === 0) {
        mesh.ellipsoid(p, [0.052, 0.082, 0.082], accent, 8, 5, 1.8);
        mesh.rod(
          [p[0], p[1] - 0.14, z],
          [p[0], p[1] + 0.14, z],
          0.012,
          trim,
          4,
        );
      } else if (!midnight) {
        const q = sidePoint(side, z, u + 0.085 + 0.11 * Math.sin(8 * t) ** 2);
        mesh.rod(p, q, 0.015, accent, 4, 0.003);
      }
    }
    chain(mesh, positions, 0.024, trim, 5);
    for (let i = 0; i <= 7; i++) {
      const x = side * (0.55 + 0.175 * i);
      const p = rearPoint(
        x,
        midnight
          ? 0.78 + 0.08 * Math.sin(i * 1.2)
          : 0.135 + 0.075 * Math.cos(i * 0.8),
      );
      p[2] += 0.055;
      mesh.ellipsoid(p, [0.037, 0.042, 0.027], accent, 8, 5, 1.55);
      if (!midnight)
        mesh.rod(
          p,
          [x + side * 0.07, p[1] + 0.13, p[2] - 0.01],
          0.025,
          trim,
          5,
          0.005,
        );
    }
  }
  if (livery === "classic") return;
  // A faceted cabochon set into the backplate replaces the plain brass centre.
  for (let i = 0; i < 12; i++) {
    const rim = (j: number): Vec3 => [
      0.142 * Math.cos((j * TAU) / 12),
      1.92 + 0.142 * Math.sin((j * TAU) / 12),
      3.755,
    ];
    mesh.triangle(
      rim(i),
      rim(i + 1),
      [0, 1.92, 3.855],
      i % 2 ? accent : trim,
      midnight ? 0.9 : 1.3,
    );
  }
}

export function createCarriage(livery: Livery = "classic"): ModelPart {
  const mesh = new MeshBuilder();
  curvedHull(mesh, lacquers[livery]);
  rearBoard(mesh, lacquers[livery]);
  coachwork(mesh, livery);
  runners(mesh);
  upholstery(mesh);
  // Faceted glass tail lamps, brass gallery and paired rosemaling leaves.
  for (const side of [-1, 1]) {
    const x = side * 2.18;
    mesh.box([x, 2, 3.49], [0.34, 0.5, 0.15], darkWood);
    mesh.ellipsoid(
      [x, 2, 3.58],
      [0.13, 0.19, 0.103],
      colour(0xff632b),
      12,
      8,
      1.65,
    );
    oval(mesh, [x, 2, 3.6], 0.15, 0.21, polished, 0.026, 16);
    for (const sign of [-1, 1]) {
      const stem: Vec3[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16,
          px = side * (0.49 + 1.46 * t);
        const py = 1.92 + sign * (0.08 + 0.34 * Math.sin(Math.PI * t));
        const pz = 3.66 - 0.0384 * px * px;
        stem.push([px, py, pz]);
        if (i === 9 || i === 13 || i === 5) {
          const tip: Vec3 = [px + side * 0.21, py + sign * 0.15, pz - 0.015];
          mesh.triangle(
            [px, py, pz],
            [px + side * 0.15, py + sign * 0.025, pz + 0.025],
            tip,
            polished,
          );
          mesh.triangle(
            [px, py, pz],
            tip,
            [px + side * 0.065, py + sign * 0.13, pz + 0.025],
            brass,
          );
        }
      }
      chain(mesh, stem, 0.023, polished, 5);
    }
    for (const z of [-2.45, 1.9]) {
      const spring: Vec3[] = [];
      for (let i = 0; i <= 36; i++) {
        const t = i / 36,
          a = t * TAU * 4;
        spring.push([
          side * (2.83 - 0.37 * t) + 0.155 * Math.cos(a),
          0.29 + 0.8 * t,
          z + 0.155 * Math.sin(a),
        ]);
      }
      chain(mesh, spring, 0.029, polished, 5);
    }
  }
  // Visible from the first-person camera, a pair of brass-rimmed enamel dials.
  for (const x of [-0.62, 0.62]) {
    mesh.ellipsoid([x, 2.78, -3.05], [0.275, 0.275, 0.08], darkWood, 18, 8);
    oval(mesh, [x, 2.78, -2.98], 0.255, 0.255, polished, 0.032, 26);
    for (let i = 0; i <= 10; i++) {
      const a = -0.65 + i * 0.44;
      mesh.rod(
        [x + Math.cos(a) * 0.18, 2.78 + Math.sin(a) * 0.18, -2.96],
        [x + Math.cos(a) * 0.21, 2.78 + Math.sin(a) * 0.21, -2.96],
        0.01,
        thread,
        4,
      );
    }
    mesh.rod(
      [x, 2.78, -2.95],
      [x + Math.sign(x) * 0.09, 2.92, -2.95],
      0.018,
      polished,
      5,
    );
  }
  // Curved front coaming supports handmade brass flight controls and rein guides.
  const coaming: Vec3[] = [];
  for (let i = 0; i <= 28; i++) {
    const x = -2.1 + (i / 28) * 4.2;
    coaming.push([
      x,
      2.88 - 0.17 * (1 - (x / 2.1) ** 2),
      -3.35 - 0.23 * (1 - (x / 2.1) ** 2),
    ]);
  }
  chain(mesh, coaming, 0.14, timber, 10);
  chain(
    mesh,
    coaming.map(([x, y, z]) => [x, y + 0.1, z] as Vec3),
    0.042,
    polished,
    6,
  );
  for (const x of [-1.48, 1.48]) {
    oval(mesh, [x, 2.73, -3.55], 0.12, 0.15, brass, 0.033, 20);
    mesh.rod([x, 2.72, -3.34], [x, 2.41, -2.97], 0.07, brass, 8);
  }
  mesh.box([0, 2.58, -2.9], [0.73, 0.1, 0.52], brass);
  mesh.rod([0.18, 2.62, -2.95], [0.18, 3.08, -2.82], 0.06, steel, 8);
  mesh.ellipsoid([0.18, 3.1, -2.82], [0.12, 0.1, 0.12], honeyWood, 12, 6);
  mesh.ellipsoid([-0.18, 2.69, -2.88], [0.18, 0.045, 0.18], darkWood, 14, 6);
  for (const side of [-1, 1]) lantern(mesh, side * 2.15);
  const body = mesh.build();
  // Keep a single GPU batch. Mark each metal finish for the material shader.
  const metals = new Map(
    [brass, polished, steel].map((rgb, i) => [
      Math.round(rgb[0] * 255) * 65536 +
        Math.round(rgb[1] * 255) * 256 +
        Math.round(rgb[2] * 255),
      i,
    ]),
  );
  const silver = [colour(0x98b4d1), colour(0xdceaf5), colour(0x66788f)];
  for (let i = 6; i < body.length; i += STRIDE) {
    const index = metals.get(
      Math.round(body[i] * 255) * 65536 +
        Math.round(body[i + 1] * 255) * 256 +
        Math.round(body[i + 2] * 255),
    );
    if (index === undefined) continue;
    if (livery === "midnight") body.set(silver[index], i);
    body[i + 3] = -1;
  }
  return part(body);
}

/** Five reusable stages keep cargo changes out of the per-frame geometry path. */
export function createCargoStages() {
  return Array.from({ length: 5 }, (_, index) => {
    const builder = new MeshBuilder();
    cargo(builder, index / 4);
    return builder.build();
  });
}
