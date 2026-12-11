import {
  MeshBuilder,
  colour,
  normalize,
  type Colour,
  type Vec3,
} from "./geometry.ts";
import { WORLD_TILE_LENGTH, LAUNCH_APPROACH } from "./route.ts";

const snow = colour(0xd9e3f0);
const pearl = colour(0xe8eaf0);
const rock = colour(0x4e627d);
const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));
const smooth = (a: number, b: number, value: number) => {
  const t = clamp((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
function noise(x: number, z: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const sx = smooth(0, 1, x - ix),
    sz = smooth(0, 1, z - iz);
  const a = hash(ix, iz),
    b = hash(ix + 1, iz),
    c = hash(ix, iz + 1),
    d = hash(ix + 1, iz + 1);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}
const mix = (a: Colour, b: Colour, amount: number): Colour =>
  a.map((v, index) => v + (b[index] - v) * amount) as Colour;
/** Smooth global centreline: its unequal wavelengths never repeat at chunk boundaries. */
export const valleyCenter = (z: number) =>
  Math.sin(z / 1370) * 105 + Math.sin(z / 610) * 44 + Math.sin(z / 2910) * 26;

function region(z: number, start: number, end: number) {
  const progress = LAUNCH_APPROACH - z;
  return smooth(start - 300, start + 300, progress) * (1 - smooth(end - 300, end + 300, progress));
}

export const iceWidth = (z: number) =>
  2.15 + region(z, 9000, 13000) * (48 + 12 * Math.sin(z / 250));

export const valleyWidth = (z: number) =>
  180 + Math.sin(z / 1830 + 0.8) * 25 + Math.sin(z / 740) * 15 -
  28 * region(z, 6000, 9000) + 12 * region(z, 9000, 13000);

export const valleyFloor = (z: number) =>
  6.5 + Math.sin(z / 1620 + 0.3) * 4.0 + Math.sin(z / 510) * 2.1;

/** Shared shader channels use physical global Z, never recycled render coordinates. */
export const TERRAIN_CHANNELS_GLSL = `
  float valleyCenterAt(float z){return sin(z/1370.0)*105.0+sin(z/610.0)*44.0+sin(z/2910.0)*26.0;}
  float valleyFloorAt(float z){return 6.5+sin(z/1620.0+.3)*4.0+sin(z/510.0)*2.1;}
  float streamCenterAt(float z){return valleyCenterAt(z)+sin(z/360.0)*15.0+sin(z/910.0)*7.0;}
  float iceWidthAt(float z){
    float d=250.0-z;
    return 2.15+smoothstep(8700.0,9300.0,d)*(1.0-smoothstep(12700.0,13300.0,d))*(48.0+12.0*sin(z/250.0));
  }
  float pathCenterAt(float z){return streamCenterAt(z)+15.85+iceWidthAt(z)+sin(z/470.0+.5)*9.0;}
`;

/** Clockwise from -Z, matching the sleigh's forward [sin(yaw), 0, -cos(yaw)]. */
export const valleyHeading = (z: number) => Math.atan2(
  -(Math.cos(z / 1370) * 105 / 1370 + Math.cos(z / 610) * 44 / 610 + Math.cos(z / 2910) * 26 / 2910),
  1,
);

export const streamCenter = (z: number) =>
  valleyCenter(z) + Math.sin(z / 360) * 15 + Math.sin(z / 910) * 7;
export const pathCenter = (z: number) =>
  streamCenter(z) + 15.85 + iceWidth(z) + Math.sin(z / 470 + 0.5) * 9;

/** Continuous world-space terrain, sampled identically by rendering and physics. */
export function terrainHeight(x: number, z: number): number {
  const relativeX = x - valleyCenter(z);
  const channel = Math.abs(x - streamCenter(z));
  const floor = valleyFloor(z);
  const gentle = floor + Math.sin(relativeX * 0.022 + z * 0.006) * 0.8 +
    Math.sin(relativeX * 0.047 - z * 0.012) * 0.35 +
    (noise(x * 0.024, z * 0.024) - 0.5) * 0.7;
  const width = iceWidth(z);
  const bank = Math.exp(-(((channel - width - 3.35) / 2.3) ** 2)) * 0.7;
  const bed = Math.exp(-((channel / 2.8) ** 2)) * 1.5;
  const side = relativeX < 0 ? -1 : 1;
  const edge = Math.abs(relativeX) - valleyWidth(z);
  const shoulder = smooth(0, 100, edge) * 103 +
    smooth(80, 320, edge) * 87 + smooth(260, 650, edge) * 38;
  const spine = 0.69 + noise(z * 0.0028, side * 7.1) * 0.48;
  const summits =
    Math.pow(0.5 + Math.sin(z * 0.0068 + side * 1.4) * 0.5, 3) * 111 +
    Math.pow(0.5 + Math.sin(z * 0.013 - side * 2.2 + relativeX * 0.003) * 0.5, 4) * 44;
  const buttresses = (1 - Math.abs(Math.sin(z * 0.032 + relativeX * 0.008 + side))) * 23;
  const gullies = Math.pow(Math.abs(Math.sin(z * 0.047 + relativeX * 0.014)), 2.5) * 24;
  const erosion =
    (noise(x * 0.018, z * 0.012) - 0.5) * 49 +
    Math.sin(edge * 0.11 + z * 0.015) * 5.5 +
    (noise(x * 0.08, z * 0.065) - 0.5) * 8 + buttresses - gullies;
  const cliff = Math.max(0, shoulder * (1 + (spine - 1) * smooth(24, 100, edge)) +
    summits * smooth(65, 250, edge) + erosion * smooth(0, 65, edge));
  const drift = smooth(22, 145, Math.abs(relativeX)) *
    (noise(x * 0.025, z * 0.025) * 2.5 + Math.sin(z * 0.017 + relativeX * 0.021) * 1.1);
  const land = gentle + bank - bed + drift + cliff * (1 + region(z, 6000, 9000) * 0.38);
  const ice = smooth(3, 12, width) * (1 - smooth(width - 5, width + 4, channel));
  return land * (1 - ice) + (floor - 1) * ice;
}

function normalAt(x: number, z: number): Vec3 {
  const step = 0.7;
  return normalize([
    terrainHeight(x - step, z) - terrainHeight(x + step, z),
    step * 2,
    terrainHeight(x, z - step) - terrainHeight(x, z + step),
  ]);
}
function terrainTint(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  normals: [Vec3, Vec3, Vec3],
): Colour {
  const x = (a[0] + b[0] + c[0]) / 3,
    y = (a[1] + b[1] + c[1]) / 3,
    z = (a[2] + b[2] + c[2]) / 3;
  const up = (normals[0][1] + normals[1][1] + normals[2][1]) / 3;
  const ledges = 0.8 + Math.sin(y * 0.12 + x * 0.03 + z * 0.015) * 0.22 +
    (noise(x * 0.06, z * 0.045) - 0.5) * 0.32;
  const exposed = clamp(smooth(0.12, 0.5, 1 - up) * smooth(15, 55, y) * ledges);
  const powder = smooth(0.65, 1, up) * 0.37 + noise(x * .021, z * .021) * .25;
  const base = mix(snow, pearl, powder);
  const mineral = mix(rock, colour(0x695f61), noise(x * .015, z * .026) * .45);
  const strata = .78 + .22 * Math.sin(y * .24 + x * .028 + Math.cos(z * .032));
  return mix(base, mineral.map(c => c * strata) as Colour, exposed);
}

/** A glacial runnel descends a rocky shoulder. Keep the same channel clear of trees. */
export function cascadeForTile(tile: number) {
  const z = -WORLD_TILE_LENGTH * tile - 300 - hash(tile, 317) * 1450;
  const side = tile % 2 === 0 ? -1 : 1;
  const width = 8 + hash(tile, 772) * 6;
  return {z, side, width};
}

function addCascade(mesh: MeshBuilder, tile: number) {
  const origin = tile * WORLD_TILE_LENGTH;
  const {z, side, width} = cascadeForTile(tile);
  const base = valleyCenter(z) + side * valleyWidth(z);
  // Sample the very triangles that support this sheet, including their diagonal.
  // This keeps the ribbons above steep ridges without levitating over gullies.
  const surface = (x: number, depth: number) => {
    const x0 = Math.floor(x / 8) * 8, z0 = Math.ceil(depth / 12) * 12;
    const u = (x - x0) / 8, v = (z0 - depth) / 12;
    const a = terrainHeight(x0, z0), c = terrainHeight(x0 + 8, z0 - 12);
    return u > v
      ? a * (1 - u) + (u - v) * terrainHeight(x0 + 8, z0) + v * c
      : a * (1 - v) + (v - u) * terrainHeight(x0, z0 - 12) + u * c;
  };
  const strips = 10, steps = 64;
  const rows: Vec3[][] = [];
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const x = base + side * (112 - t * 133);
    const center = z + Math.sin(t * 6 + tile) * 4 + Math.sin(t * 11) * 1.5;
    const span = width * (0.66 + t * 0.45 + Math.cos(t * 21) * 0.13);
    const row: Vec3[] = [];
    for (let k = 0; k <= strips; k++) {
      const depth = center + (k / strips - 0.5) * span * 2;
      const lift = 0.35 + Math.sin(t * Math.PI) * 0.85;
      row.push([x, surface(x, depth) + lift, depth + origin]);
    }
    rows.push(row);
  }
  for (let j = 1; j <= steps; j++) {
    for (let k = 0; k < strips; k++) {
      const edge = k === 0 || k === strips - 1;
      const a = rows[j-1][k], b = rows[j][k], c = rows[j][k+1], d = rows[j-1][k+1];
      const tint = edge ? colour(0xc4e2eb) : mix(colour(0x327998), colour(0x8ac9da),
        clamp(0.2 + Math.sin(k * 1.7 + j * 0.11) * 0.19 + Math.abs(a[1] - b[1]) * 0.12));
      if (side > 0) mesh.quad(a, b, c, d, tint, edge ? 0 : -3);
      else mesh.quad(a, d, c, b, tint, edge ? 0 : -3);
    }
    if (j % 3 !== 0) continue;
    const lip = rows[j][j % 2 ? 0 : strips];
    const r = 1 + hash(tile + j, 4) * 2.8;
    mesh.ellipsoid(lip, [r, r * 0.8, r * 1.4], rock, 6, 4);
    mesh.ellipsoid([lip[0], lip[1] + r * 0.56, lip[2]], [r, r * 0.52, r * 1.47], pearl, 7, 4);
    if (j < steps - 15) mesh.rod(lip,[lip[0],lip[1]-r*2,lip[2]],r*.36,colour(0xafd5e5),6,.04);
  }
  const pool = rows[steps][strips/2];
  mesh.ellipsoid([pool[0], pool[1] - .52, pool[2]], [13, .8, width * 1.7], colour(0x609fba), 22, 5, -3);
}

export function addTerrain(mesh: MeshBuilder, distant = false, tile = 0): void {
  const origin = tile * WORLD_TILE_LENGTH;
  const positiveX: number[] = [];
  for (let x = 0; x <= 184; x += 8) positiveX.push(x);
  for (let x = 192; x <= 600; x += 8) positiveX.push(x);
  for (let x = 670; x <= 1300; x += 70) positiveX.push(x);
  const xSteps = [
    ...positiveX
      .slice(1)
      .reverse()
      .map((x) => -x),
    ...positiveX,
  ];
  const zSteps: number[] = [];
  const longitudinalStep = distant ? 48 : 12;
  for (let z = 0; z > -WORLD_TILE_LENGTH; z -= longitudinalStep) zSteps.push(z);
  zSteps.push(-WORLD_TILE_LENGTH);
  const points = zSteps.map((z) =>
    xSteps.map((x) => [x, terrainHeight(x, z - origin), z] as Vec3),
  );
  const normals = zSteps.map((z) => xSteps.map((x) => normalAt(x, z - origin)));
  const colours = points.map((row, r) =>
    row.map((p, c) =>
      terrainTint([p[0], p[1], p[2] - origin], [p[0], p[1], p[2] - origin],
        [p[0], p[1], p[2] - origin], [normals[r][c], normals[r][c], normals[r][c]]),
    ),
  );
  for (let row = 0; row < zSteps.length - 1; row++) {
    for (let column = 0; column < xSteps.length - 1; column++) {
      const a = points[row][column],
        b = points[row][column + 1],
        c = points[row + 1][column + 1],
        d = points[row + 1][column];
      const na = normals[row][column],
        nb = normals[row][column + 1],
        nc = normals[row + 1][column + 1],
        nd = normals[row + 1][column];
      const first: [Vec3, Vec3, Vec3] = [na, nb, nc],
        second: [Vec3, Vec3, Vec3] = [na, nc, nd];
      mesh.surfaceColours(a, b, c, first, [
        colours[row][column],
        colours[row][column + 1],
        colours[row + 1][column + 1],
      ]);
      mesh.surfaceColours(a, c, d, second, [
        colours[row][column],
        colours[row + 1][column + 1],
        colours[row + 1][column],
      ]);
    }
  }
  // Ice and compressed tracks are shaded directly on this continuous surface.
  if (distant) return;
  if (tile >= 0 && tile % 3 !== 1) addCascade(mesh, tile);
  // Half-buried stones retain a visible dark underside beneath thick rounded caps.
  for (let index = 0; index < 88; index++) {
    const side = index % 2 ? -1 : 1;
    const z = -16 - hash(index + tile * 173, 17) * (WORLD_TILE_LENGTH - 32);
    const x = valleyCenter(z - origin) + side * (31 + hash(index + tile * 71, 5) * 130);
    if (Math.abs(x - streamCenter(z - origin)) < iceWidth(z - origin) + 4) continue;
    const radius = 1.8 + hash(index, 21) * 4.3;
    const y = terrainHeight(x, z - origin);
    mesh.ellipsoid(
      [x, y - radius * 0.22, z],
      [radius, radius * 0.61, radius * 0.82],
      colour(0x6f8095),
      9,
      6,
    );
    mesh.ellipsoid(
      [x - radius * 0.05, y + radius * 0.21, z],
      [radius * 1.04, radius * 0.36, radius * 0.84],
      pearl,
      12,
      7,
    );
  }
}
