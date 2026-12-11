import { MeshBuilder, colour, point, transform } from "./geometry.ts";
import { cascadeForTile, valleyWidth, addTerrain, terrainHeight, pathCenter, streamCenter, valleyCenter, iceWidth } from "./terrain.ts";
import { createFir, addBirch } from "./vegetation.ts";
import { WORLD_TILE_LENGTH, LAUNCH_APPROACH, ROUTE_LENGTH, routeStopAt } from "./route.ts";
import { housesForTile } from "./houses.ts";
import {
  addBridge,
  addLandmark, type LandmarkKind,
  addLantern,
  createCottage,
  cottageGlowPoints,
} from "./architecture.ts";
export { terrainHeight } from "./terrain.ts";

export interface WorldData {
  mesh: Float32Array;
  /** Unique terrain-only chunk used beyond the detailed village draw range. */
  farMesh: Float32Array;
  /** Two shape variants for near, middle, far and distant ridge detail. */
  treeMeshes: Float32Array[];
  /** x,y,z,scale,rotation,variant; uploaded as shared instances by the renderer. */
  trees: Float32Array;
  /** x,y,z,glow radius multiplier. */
  lights: Float32Array;
}
const random = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 19.19) * 43758.5453;
  return value - Math.floor(value);
};

let sharedTreeMeshes: Float32Array[] | null = null;
function forestMeshes(): Float32Array[] {
  if (sharedTreeMeshes) return sharedTreeMeshes;
  const treeMeshes: Float32Array[] = [];
  for (const detail of ["near", "mid", "far"] as const)
    for (const variant of [3, 19])
      treeMeshes.push(createFir(20, variant, detail));
  // At ridge distance, closed snowy crowns read clearly without duplicating
  // thousands of tiny branch surfaces that occupy less than a pixel.
  for (const seed of [3, 19]) {
    const crown = new MeshBuilder();
    crown.rod([0, 0, 0], [0, 18.6, 0], 0.25, colour(0x635344), 4, 0.05);
    for (const [y, r, h] of [
      [4.8, 4.8, 3.5],
      [9.1, 4.0, 3.2],
      [13.1, 2.9, 2.9],
      [16.6, 1.7, 2.5],
    ]) {
      crown.ellipsoid(
        [Math.sin(seed + y) * 0.2, y, Math.cos(y) * 0.2],
        [r, h, r * 0.9],
        colour(0xd4e0ee),
        5,
        3,
      );
    }
    treeMeshes.push(crown.build());
  }
  sharedTreeMeshes = treeMeshes;
  return treeMeshes;
}

export interface WorldObstacle {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  kind: "tree" | "lamp" | "fence" | "bridge" | "landmark";
}

const airstrips = [2400, 4000, ROUTE_LENGTH];
const runway = (z: number) => {
  const progress = LAUNCH_APPROACH - z;
  return (progress >= -50 && progress <= 250) || airstrips.some(finish => progress >= finish - 650 && progress <= finish + 50);
};

const sceneryCache = new Map<string, ReturnType<typeof generateScenery>>();
function scenery(tile: number, seed: number) {
  const key = tile + "/" + seed;
  let result = sceneryCache.get(key);
  if (!result) {
    result = generateScenery(tile, seed);
    if (sceneryCache.size >= 4) sceneryCache.delete(sceneryCache.keys().next().value!);
    sceneryCache.set(key, result);
  }
  return result;
}

export function obstaclesForTile(tile: number, seed = 0): readonly WorldObstacle[] {
  return scenery(tile, seed).obstacles;
}

function generateScenery(tile: number, runSeed: number) {
  const origin = tile * WORLD_TILE_LENGTH;
  const houses = tile === -1 ? [] : housesForTile(tile, runSeed);
  const seed = tile * 104729 + 521 + Math.imul(runSeed, 7919);
  const obstacles: WorldObstacle[] = [];
  const trees: number[] = [];
  const birches: Array<{x:number; y:number; z:number; seed:number}> = [];
  const bridges: Array<{x: number; y: number; z: number}> = [];
  const landmarks: Array<{kind: LandmarkKind; x: number; y: number; z: number; radius: number}> = [];
  const lamp = (x: number, z: number) => obstacles.push({
    kind: "lamp", x, z, y: terrainHeight(x, z), radius: 1.3, height: 6.9,
  });
  for (const house of houses) {
    const z = house.z - origin;
    if (!runway(z + 13)) lamp(pathCenter(z + 13) + house.side * (10 + random(seed + house.id * 7) * 8), z + 13);
    if (house.id % 3 || runway(z)) continue;
    for (let f = z - 22; f <= z + 14; f += 9) {
      const x = pathCenter(f) + house.side * 10;
      obstacles.push({kind: "fence", x, y: terrainHeight(x, f), z: f, radius: 0.45, height: 2.75});
      const middleX = (x + pathCenter(f + 9) + house.side * 10) / 2;
      obstacles.push({kind: "fence", x: middleX, y: terrainHeight(middleX, f + 4.5), z: f + 4.5, radius: 2.4, height: 2.2});
    }
  }
  for (let index = 0; index < 2 + Math.floor(random(seed + 15) * 2); index++) {
    const z = -160 - (index + random(seed + index * 19) * 0.4) * 670;
    const globalZ = z - origin;
    if (runway(globalZ) || iceWidth(globalZ) > 9) continue;
    const x = streamCenter(globalZ), y = terrainHeight(x, globalZ);
    bridges.push({x, y, z});
    for (const side of [-1, 1]) lamp(x + side * 18, globalZ);
    for (let offset = -12; offset <= 12; offset += 6)
      obstacles.push({kind: "bridge", x: x + offset, y, z: globalZ, radius: 3.8, height: 7.2 - 2.7 * (offset / 15) ** 2});
  }
  const dimensions: Record<LandmarkKind, [number, number]> = {
    clock: [9, 45], church: [19, 53], mill: [16, 25], spruce: [10, 34],
    beacon: [6, 31], market: [15, 7], boathouse: [15, 18],
  };
  const styles: Record<string, LandmarkKind[]> = {
    "Snøfall": ["spruce", "clock", "market"], "Granskogen": ["mill", "spruce"],
    "Fjellpasset": ["beacon", "mill"], "Isfjorden": ["boathouse", "beacon"],
    "Nordlysbyen": ["church", "market", "clock", "spruce"], "Hjemreisen": ["spruce", "market", "clock"],
  };
  for (let i = 0; i < 7; i++) {
    const z = -88 - i * 340 - random(seed + 711 + i * 13) * 95;
    const globalZ = z - origin;
    if (tile === -1 && globalZ > 420) continue;
    const choices = styles[routeStopAt(LAUNCH_APPROACH - globalZ).name];
    const kind = choices[i % choices.length];
    const [radius, height] = dimensions[kind];
    for (let attempt = 0; attempt < 16; attempt++) {
      const zz = z - attempt * 7;
      const gz = zz - origin;
      const side = (attempt + i) % 2 === 0 ? 1 : -1;
      const x = streamCenter(gz) + side * (iceWidth(gz) + (kind === "boathouse" ? 13 : 50 + random(seed + i + attempt) * 59));
      if (Math.abs(x - valleyCenter(gz)) < radius + 26 ||
        Math.abs(x - valleyCenter(gz)) > 138 - radius ||
        houses.some((h) => Math.hypot(h.x - x, h.z - zz) < radius + 24)) continue;
      const y = terrainHeight(x, gz);
      landmarks.push({kind, x, y, z: zz, radius});
      obstacles.push({kind: "landmark", x, y, z: gz, radius, height});
      break;
    }
  }
  const cascade = tile >= 0 && tile % 3 !== 1 ? cascadeForTile(tile) : null;
  const candidateCount = 7800 + Math.floor(random(seed + 97) * 3400);
  for (let i = 0; i < candidateCount; i++) {
    const r = (offset: number) => random(seed + i * 23 + offset);
    const side = r(2) < 0.5 ? -1 : 1;
    const z = -r(3) * WORLD_TILE_LENGTH;
    const globalZ = z - origin;
    if (tile === -1 && globalZ > 620) continue;
    const relativeX = side * (34 + Math.pow(r(4), 0.79) * 590);
    const x = valleyCenter(globalZ) + relativeX;
    if (cascade && Math.abs(globalZ - cascade.z) < 34 &&
      side === cascade.side && Math.abs(relativeX) > valleyWidth(globalZ) - 42 &&
      Math.abs(relativeX) < valleyWidth(globalZ) + 128) continue;
    const region = routeStopAt(LAUNCH_APPROACH - globalZ).name;
    const meadow = region === "Granskogen" ? 1 : region === "Nordlysbyen" ? 0.18 : 0.52 + Math.sin(globalZ / 380 + relativeX / 210) * 0.29;
    if (Math.abs(relativeX) < 140 && r(5) > meadow) continue;
    const scale = (0.55 + r(6) * 0.95) * (region === "Granskogen" ? 1.2 : region === "Fjellpasset" ? 0.72 : 1);
    if (Math.abs(x - pathCenter(globalZ)) < 10 || Math.abs(x - streamCenter(globalZ)) < iceWidth(globalZ) + 6 ||
      landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < l.radius + scale * 5) ||
      houses.some((house) => Math.hypot(x - house.x, z - house.z) <
        Math.hypot(house.width / 2 + 1.5, house.depth / 2 + 1.5) + scale * 5 + 6)) continue;
    const y = terrainHeight(x, globalZ) - 0.15;
    if (Math.abs(relativeX) < 155 && r(8) < 0.07 && birches.length < 32) {
      const treeSeed = seed + i * 23;
      birches.push({ x, y, z, seed: treeSeed });
      obstacles.push({kind: "tree", x, y, z: globalZ, radius: 1.4, height: 14});
      continue;
    }
    trees.push(x, y, z, scale, r(7) * Math.PI * 2, i % 2);
    obstacles.push({kind: "tree", x, y, z: globalZ, radius: 3.1 * scale, height: 20 * scale});
  }
  return {houses, seed, landmarks, bridges, birches, obstacles, trees: new Float32Array(trees)};
}

/** Each chunk has its own world seed; mesh Z remains local for bounded GPU coordinates. */
export function createWorld(tile = 0, detail: "full" | "far" = "full", runSeed = 0): WorldData {
  const origin = tile * WORLD_TILE_LENGTH;
  const farTerrain = new MeshBuilder();
  addTerrain(farTerrain, true, tile);
  const farMesh = farTerrain.build();
  const treeMeshes = forestMeshes();
  if (detail === "far") return {
    mesh: farMesh, farMesh, treeMeshes, trees: new Float32Array(), lights: new Float32Array(),
  };
  const mesh = new MeshBuilder(), glows: number[] = [];
  addTerrain(mesh, false, tile);
  const layout = scenery(tile, runSeed);
  const { houses, seed, landmarks, bridges } = layout;
  // Low paired lanterns define the snow strip. Leave space for both the runners and the team.
  for (let localZ = -10; localZ > -WORLD_TILE_LENGTH; localZ -= 20) {
    const gz = localZ - origin;
    if (!runway(gz)) continue;
    for (const side of [-1, 1]) {
      const x = valleyCenter(gz) + side * 18;
      const y = terrainHeight(x, gz);
      mesh.rod([x, y - 0.25, localZ], [x, y + 1.4, localZ], 0.21, colour(0x643729), 5);
      mesh.ellipsoid([x, y + 1.7, localZ], [0.42, 0.55, 0.42], colour(0xffc772), 7, 4, 2.2);
      glows.push(x, y + 1.7, localZ, 3.6);
    }
  }
  for (const b of layout.birches) addBirch(mesh, b.x, b.y, b.z, b.seed);
  for (const l of landmarks) addLandmark(mesh, l.kind, l.x, l.y, l.z, glows);
  for (const { id, side, x, y, z, width, depth, height, yaw } of houses) {
    const placement = transform([x, y, z], [0, yaw, 0]);
    mesh.append(createCottage(width, depth, height, id, id + Math.abs(seed)), placement);
    for (const source of cottageGlowPoints(width, depth, height)) {
      const p = point(placement, source);
      glows.push(...p, 1.9);
    }
    // A pair of shallow runner tracks curve from the cottage steps to the nearest lane.
    const door = point(placement, [0, 0, depth / 2 + 3]);
    const laneZ = z + 13;
    const laneX = side < 0 ? streamCenter(laneZ - origin) - iceWidth(laneZ - origin) - 7 : pathCenter(laneZ - origin);
    for (const offset of [-0.64, 0.64]) {
      let previous = door;
      for (let i = 1; i <= 9; i++) {
        const t = i / 9;
        const xx = door[0] + (laneX - door[0]) * t;
        const zz = door[2] + (laneZ - door[2]) * t * t + offset;
        const next: [number, number, number] = [xx, terrainHeight(xx, zz - origin) + 0.11, zz];
        if (i > 1) mesh.rod(previous, next, 0.12, colour(0xb9c8d8), 4);
        previous = next;
      }
    }
    const lampZ = z + 13;
    const lampX = pathCenter(lampZ - origin) + side * (10 + random(seed + id * 7) * 8);
    const lampY = terrainHeight(lampX, lampZ - origin);
    if (!runway(lampZ - origin)) {
      addLantern(mesh, lampX, lampY, lampZ);
      glows.push(lampX + 1.45, lampY + 5.15, lampZ, 2.3);
    }
    mesh.ellipsoid([x - side * width * 0.55, y + 0.65, z + depth * 0.37],
      [width * 0.43, 1.5, width * 0.2], colour(0xd7e2f0), 12, 6);
    // Short hand-built fences follow the curved lane at a few hamlet entrances.
    if (id % 3 !== 0 || runway(z - origin)) continue;
    for (let fenceZ = z - 22; fenceZ <= z + 14; fenceZ += 9) {
      const fenceX = pathCenter(fenceZ - origin) + side * 10;
      const nextX = pathCenter(fenceZ + 9 - origin) + side * 10;
      const ground = terrainHeight(fenceX, fenceZ - origin);
      const nextGround = terrainHeight(nextX, fenceZ + 9 - origin);
      mesh.rod([fenceX, ground, fenceZ], [fenceX, ground + 2.5, fenceZ], 0.18, colour(0x70503a), 7);
      mesh.ellipsoid([fenceX, ground + 2.57, fenceZ], [0.36, 0.2, 0.35], colour(0xe2e8f2), 7, 4);
      for (const h of [0.85, 1.85]) {
        mesh.rod([fenceX, ground + h, fenceZ], [nextX, nextGround + h, fenceZ + 9], 0.15, colour(0x765239), 6);
        mesh.rod([fenceX, ground + h + 0.16, fenceZ], [nextX, nextGround + h + 0.16, fenceZ + 9], 0.16, colour(0xdce5f0), 6);
      }
    }
  }
  for (const { x, y, z } of bridges) {
    const bridge = new MeshBuilder();
    addBridge(bridge, z, y);
    mesh.append(bridge.build(), transform([x, 0, 0]));
    for (const side of [-1, 1]) {
      const lampX = x + side * 18;
      const lampY = terrainHeight(lampX, z - origin);
      addLantern(mesh, lampX, lampY, z);
      glows.push(lampX + 1.45, lampY + 5.15, z, 2.5);
    }
  }
  return { mesh: mesh.build(), farMesh, treeMeshes,
    trees: layout.trees.slice(), lights: new Float32Array(glows) };
}
