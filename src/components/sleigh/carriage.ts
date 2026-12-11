import {
  MeshBuilder,
  STRIDE,
  colour,
  part,
  transform,
  type Colour,
  type Vec3,
} from "./geometry.ts";
import type { Cast } from "./assets.ts";
import type { Livery } from "./career.ts";
export type { Livery } from "./career.ts";
const darkWood = colour(0x3d281f),
  brass = colour(0xb89558),
  polished = colour(0xd0ad69);
export function createCarriage(cast: Cast, livery: Livery = "classic") {
  const shell = cast("sleigh").mesh!.slice();
  for (let i = 6; i < shell.length; i += STRIDE) {
    const tag = shell[i + 3];
    if (tag !== -4 && tag !== -5) continue;
    if (livery !== "classic") {
      const value = Math.max(shell[i], shell[i + 1], shell[i + 2]);
      const tint =
        tag === -5
          ? livery === "midnight"
            ? [0.87, 0.94, 1]
            : [1, 0.79, 0.33]
          : livery === "midnight"
            ? [0.22, 0.39, 0.82]
            : [0.15, 0.79, 0.61];
      for (let k = 0; k < 3; k++) shell[i + k] = value * tint[k];
    }
    shell[i + 3] = tag === -5 ? -1 : 0;
  }
  return part(shell);
}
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

/** Five reusable stages keep cargo changes out of the per-frame geometry path. */
export function createCargoStages() {
  return Array.from({ length: 5 }, (_, index) => {
    const builder = new MeshBuilder();
    cargo(builder, index / 4);
    return builder.build();
  });
}
