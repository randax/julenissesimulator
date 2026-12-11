import type { Vec3 } from "./geometry.ts";
import { DELIVERY_TARGETS, type DeliveryTarget } from "./houses.ts";
import { terrainHeight } from "./terrain.ts";

export const PACKAGE_KINDS = ["standard", "heavy", "fragile", "magic", "urgent"] as const;
export type PackageKind = typeof PACKAGE_KINDS[number];
export const PACKAGE_LABELS: Record<PackageKind, string> = {
  standard: "Vanlig", heavy: "Tung", fragile: "Skjør", magic: "Magisk", urgent: "Ekspress",
};

export interface Aim {
  kind?: PackageKind;
  yaw: number;
  elevation: number;
  power: number;
}

export interface ThrowSource {
  position: Vec3;
  velocity: Vec3;
}

export interface Wind {
  storm?: boolean;
  x: number;
  z: number;
}

export interface Parcel {
  kind?: PackageKind;
  launchSpeed?: number;
  chimney?: boolean;
  id: number;
  position: Vec3;
  velocity: Vec3;
  age: number;
  landed: boolean;
  landedAt?: number;
  bounces: number;
  surfaceNormal?: Vec3;
  hitHouseId?: string;
}

export interface LandingEvent {
  chimney: boolean;
  kind: PackageKind;
  combo: number;
  bonus: number;
  packageId: number;
  houseId: string | null;
  distance: number | null;
  points: number;
  awarded: number;
  label: string;
}

export interface DeliveryState {
  capacity: number;
  inventory: number;
  reload: number;
  combo: number;
  bestCombo: number;
  hits: number;
  misses: number;
  chimneys: number;
  bestDistance: number | null;
  totalDistance: number;
  bonus: number;
  packages: Parcel[];
  score: number;
  thrown: number;
  deliveries: number;
  houseScores: Record<string, {
    points: number;
    distance: number;
  }>;
  cooldown: number;
  lastLanding: LandingEvent | null;
  nextId: number;
}

export interface ThrowPrediction {
  chimney: boolean;
  points: Vec3[];
  landing: Vec3 | null;
  houseId: string | null;
  distance: number | null;
  pointsValue: number;
}

export const PACKAGE_RADIUS = 0.35;
export const RELOAD_SECONDS = 3.5;
export const THROW_COOLDOWN = 0.45;
export const MAX_IN_FLIGHT = 16;
export const DELIVERY_RADIUS = 30;
export const DELIVERED_DISTANCE = 10;

const GRAVITY = 9.81;
const DRAG = 0.08;
const MAX_FLIGHT_TIME = 14;
type Ground = (x: number, z: number) => number;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const finite = (n: number, fallback = 0) => Number.isFinite(n) ? n : fallback;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function createDelivery(capacity = 8): DeliveryState {
  capacity = clamp(Math.floor(finite(capacity, 8)), 1, 1000);
  return {
    capacity, inventory: capacity, reload: 0, combo: 0, bestCombo: 0,
    hits: 0, misses: 0, chimneys: 0, bestDistance: null, totalDistance: 0, bonus: 0,
    packages: [], score: 0, thrown: 0, deliveries: 0, houseScores: {}, cooldown: 0, lastLanding: null, nextId: 1 };
}

function launch(source: ThrowSource, aim: Aim, id: number): Parcel {
  const yaw = clamp(finite(aim.yaw), -Math.PI, Math.PI);
  const elevation = clamp(finite(aim.elevation), -0.95, 0.65);
  const kind = aim.kind ?? "standard";
  const power = clamp(finite(aim.power, 36), 28, 60) * (kind === "heavy" ? 0.75 : kind === "urgent" ? 1.12 : 1);
  const horizontal = Math.cos(elevation) * power;
  return {
    id, kind, launchSpeed: Math.hypot(finite(source.velocity[0]), finite(source.velocity[2])),
    position: source.position.map((v) => finite(v)) as Vec3,
    velocity: [finite(source.velocity[0]) + Math.sin(yaw) * horizontal,
      finite(source.velocity[1]) + Math.sin(elevation) * power,
      finite(source.velocity[2]) - Math.cos(yaw) * horizontal],
    age: 0, landed: false, bounces: 0,
  };
}

export function throwPackage(state: DeliveryState, source: ThrowSource, aim: Aim): DeliveryState {
  if (state.inventory <= 0 || state.reload > 0 || state.cooldown > 1e-9 || state.packages.filter((p) => !p.landed).length >= MAX_IN_FLIGHT)
    return state;
  return { ...state, packages: [...state.packages, launch(source, aim, state.nextId)],
    inventory: state.inventory - 1, reload: state.inventory === 1 ? RELOAD_SECONDS : 0,
    nextId: state.nextId + 1, thrown: state.thrown + 1, cooldown: THROW_COOLDOWN };
}
type Air = Wind & { gravity: number; drag: number };

function parcelAir(wind: Wind, kind?: PackageKind): Air {
  return {
    ...wind, gravity: kind === "magic" ? GRAVITY * 0.7 : GRAVITY,
    drag: kind === "heavy" ? DRAG * 0.4 : kind === "fragile" ? DRAG * 1.5 : DRAG,
  };
}

/** Exact integration of gravity and horizontal linear drag toward the current wind. */
function integrate(position: Vec3, velocity: Vec3, wind: Air, dt: number): {
  position: Vec3;
  velocity: Vec3;
} {
  const decay = Math.exp(-wind.drag * dt);
  const travel = -Math.expm1(-wind.drag * dt) / wind.drag;
  return {
    position: [position[0] + wind.x * dt + (velocity[0] - wind.x) * travel,
      position[1] + velocity[1] * dt - wind.gravity * dt * dt / 2,
      position[2] + wind.z * dt + (velocity[2] - wind.z) * travel],
    velocity: [wind.x + (velocity[0] - wind.x) * decay, velocity[1] - wind.gravity * dt,
      wind.z + (velocity[2] - wind.z) * decay],
  };
}

interface Plane {
  normal: Vec3;
  limit: number;
}

interface Collider {
  target: DeliveryTarget;
  planes: Plane[];
  c: number;
  s: number;
  radius: number;
  roof: boolean;
  chimneyY: number;
}

interface Hit {
  time: number;
  normal: Vec3;
  house: DeliveryTarget;
  penetration: number;
  chimney?: boolean;
}

// Index by physical world Z. A swept parcel queries only the small number of
// buildings sharing its valley segment, even on a long or endless journey.
type BuildingIndex = Map<number, Collider[]>;
const BUCKET_LENGTH = 80;
const colliderCache = new WeakMap<readonly DeliveryTarget[], BuildingIndex>();
function colliders(targets: readonly DeliveryTarget[]): BuildingIndex {
  const cached = colliderCache.get(targets);
  if (cached)
    return cached;
  const result = targets.flatMap((target) => {
    const halfWidth = target.width / 2, halfDepth = target.depth / 2;
    const wallHeight = target.height * 0.51;
    const roofWidth = halfWidth + 1.45, roofDepth = halfDepth + 1.4;
    const box: Plane[] = [
      { normal: [1, 0, 0], limit: halfWidth }, { normal: [-1, 0, 0], limit: halfWidth },
      { normal: [0, 0, 1], limit: halfDepth }, { normal: [0, 0, -1], limit: halfDepth },
      { normal: [0, 1, 0], limit: wallHeight }, { normal: [0, -1, 0], limit: 0 },
    ];
    const chimneyY = cottageRoofHeight(-target.width * 0.25, -target.depth * 0.18, target) + 3.7;
    return [box, []].map((planes, index) => ({ target, c: Math.cos(target.yaw), s: Math.sin(target.yaw), roof: index === 1, chimneyY,
      radius: Math.hypot(roofWidth, roofDepth) + PACKAGE_RADIUS,
      planes: planes.map(({ normal, limit }) => ({ normal, limit: limit + PACKAGE_RADIUS * Math.hypot(...normal) })),
    }));
  });
  const index: BuildingIndex = new Map();
  for (const collider of result) {
    const from = Math.floor((collider.target.z - collider.radius) / BUCKET_LENGTH);
    const to = Math.floor((collider.target.z + collider.radius) / BUCKET_LENGTH);
    for (let key = from; key <= to; key++) {
      const bucket = index.get(key) ?? [];
      bucket.push(collider);
      index.set(key, bucket);
    }
  }
  colliderCache.set(targets, index);
  return index;
}

function local(point: Vec3, collider: Collider): Vec3 {
  const x = point[0] - collider.target.x, z = point[2] - collider.target.z;
  return [collider.c * x - collider.s * z, point[1] - collider.target.y, collider.s * x + collider.c * z];
}
/** This is the sculpted snow surface used by createCottage in architecture.ts. */
export function cottageRoofHeight(x: number, z: number, house: DeliveryTarget): number {
  const eave = house.width / 2 + 1.45;
  const round = 1.25;
  const normalized = (Math.sqrt(x * x + round * round) - round) /
    (Math.sqrt(eave * eave + round * round) - round);
  return house.height * 0.51 + 1.25 + house.height * 0.49 * (1 - normalized) +
    0.65 * Math.sin(Math.PI * x / eave) ** 2 +
    0.2 * Math.sin(z * 0.45 + house.localId) + 0.13 * Math.cos(x * 0.65 + z * 0.2);
}

function roofContact(position: Vec3, velocity: Vec3, wind: Air, dt: number, collider: Collider): Hit | null {
  const start = local(position, collider);
  const end = local(integrate(position, velocity, wind, dt).position, collider);
  const house = collider.target;
  let enter = 0, exit = 1;
  let sideNormal: Vec3 | null = null;
  for (const [axis, extent] of [[0, house.width / 2 + 1.45], [2, house.depth / 2 + 1.4]]) {
    const limit = extent + PACKAGE_RADIUS;
    const delta = end[axis] - start[axis];
    if (Math.abs(delta) < 1e-12) {
      if (Math.abs(start[axis]) > limit)
        return null;
      continue;
    }
    const a = (-limit - start[axis]) / delta, b = (limit - start[axis]) / delta;
    const near = Math.min(a, b), far = Math.max(a, b);
    if (near > enter) {
      enter = near;
      sideNormal = axis === 0 ? [delta > 0 ? -1 : 1, 0, 0] : [0, 0, delta > 0 ? -1 : 1];
    }
    exit = Math.min(exit, far);
  }
  if (enter > exit || exit < 0 || enter > 1)
    return null;
  const sample = (t: number) => {
    const point = local(integrate(position, velocity, wind, t).position, collider);
    const dx = (cottageRoofHeight(point[0] + 0.05, point[2], house) - cottageRoofHeight(point[0] - 0.05, point[2], house)) / 0.1;
    const dz = (cottageRoofHeight(point[0], point[2] + 0.05, house) - cottageRoofHeight(point[0], point[2] - 0.05, house)) / 0.1;
    const normal: Vec3 = [-dx, 1, -dz];
    const length = Math.hypot(...normal);
    return { point, normal: normal.map((v) => v / length) as Vec3,
      clearance: point[1] - cottageRoofHeight(point[0], point[2], house) - PACKAGE_RADIUS * length };
  };
  let time = Math.max(0, enter) * dt;
  // Test the descending crossing of the chimney rim, even at high speed.
  let chimney: Hit | null = null;
  const rim = collider.chimneyY + PACKAGE_RADIUS;
  if (start[1] >= rim && end[1] <= rim) {
    const fall = (velocity[1] + Math.sqrt(velocity[1] ** 2 + 2 * wind.gravity * (start[1] - rim))) / wind.gravity;
    const atRim = local(integrate(position, velocity, wind, fall).position, collider);
    if (Math.hypot(atRim[0] + house.width * 0.25, atRim[2] + house.depth * 0.18) <= 0.95)
      chimney = { time: fall, house, penetration: 0, normal: [0, 1, 0], chimney: true };
  }
  const previous = sample(time);
  let normal = previous.normal;
  let penetration = 0;
  if (previous.clearance <= 0) {
    if (previous.point[1] < house.height * 0.51 - PACKAGE_RADIUS)
      return null;
    normal = sideNormal ?? normal;
    penetration = sideNormal ? 0 : -previous.clearance * normal[1];
  }
  else {
    let found = false;
    // Samples also detect a fast parcel cutting over the rounded ridge between two positive endpoints.
    const startTime = time;
    for (let i = 1; i <= 4; i++) {
      const nextTime = startTime + (Math.min(1, exit) * dt - startTime) * i / 4;
      const next = sample(nextTime);
      if (next.clearance <= 0) {
        let lo = time, hi = nextTime;
        for (let iteration = 0; iteration < 18; iteration++) {
          const mid = (lo + hi) / 2;
          if (sample(mid).clearance > 0)
            lo = mid;
          else
            hi = mid;
        }
        time = hi;
        normal = sample(time).normal;
        found = true;
        break;
      }
      time = nextTime;
    }
    if (!found)
      return chimney;
  }
  if (chimney && chimney.time <= time) return chimney;
  return { time, house, penetration, normal: [collider.c * normal[0] + collider.s * normal[2], normal[1],
      -collider.s * normal[0] + collider.c * normal[2]] };
}
/** Swept sphere against the cottage walls and pitched roof, including rotated houses. */
function houseHit(position: Vec3, velocity: Vec3, wind: Air, dt: number, buildings: BuildingIndex): Hit | null {
  const end = integrate(position, velocity, wind, dt).position;
  let first: Hit | null = null;
  const firstBucket = Math.floor(Math.min(position[2], end[2]) / BUCKET_LENGTH);
  const lastBucket = Math.floor(Math.max(position[2], end[2]) / BUCKET_LENGTH);
  const span = Math.hypot(end[0] - position[0], end[2] - position[2]);
  for (let key = firstBucket; key <= lastBucket; key++) {
    const candidates = buildings.get(key);
    if (!candidates) continue;
    for (const collider of candidates) {
      const house = collider.target;
      const margin = collider.radius + span;
      if (Math.abs(position[0] - house.x) > margin || Math.abs(position[2] - house.z) > margin ||
        Math.min(position[1], end[1]) > house.y + house.height + 7)
        continue;
      if (collider.roof) {
        const hit = roofContact(position, velocity, wind, dt, collider);
        if (hit && (!first || hit.time < first.time))
          first = hit;
        continue;
      }
      const startLocal = local(position, collider), endLocal = local(end, collider);
      let enter = 0, exit = 1, entering: Plane | null = null;
      let inside = true, nearest: Plane | null = null, depth = Infinity;
      for (const plane of collider.planes) {
        const a = dot(plane.normal, startLocal) - plane.limit;
        const b = dot(plane.normal, endLocal) - plane.limit;
        const length = Math.hypot(...plane.normal);
        if (a > 1e-8)
          inside = false;
        if (-a / length < depth) {
          depth = -a / length;
          nearest = plane;
        }
        if (a > 0 && b > 0) {
          enter = Infinity;
          break;
        }
        if (a > b && a > 0) {
          const t = a / (a - b);
          if (t > enter) {
            enter = t;
            entering = plane;
          }
        }
        else if (b > a && b > 0)
          exit = Math.min(exit, -a / (b - a));
      }
      if (enter > exit || enter > 1)
        continue;
      const plane = inside ? nearest : entering;
      if (!plane)
        continue;
      let time = inside ? 0 : enter * dt;
      if (!inside && dot(plane.normal, endLocal) <= plane.limit) {
        let lo = 0, hi = dt;
        for (let i = 0; i < 16; i++) {
          const mid = (lo + hi) / 2;
          if (dot(plane.normal, local(integrate(position, velocity, wind, mid).position, collider)) > plane.limit)
            lo = mid;
          else
            hi = mid;
        }
        time = hi;
      }
      const n = plane.normal, length = Math.hypot(...n);
      const normal: Vec3 = [(collider.c * n[0] + collider.s * n[2]) / length, n[1] / length,
        (-collider.s * n[0] + collider.c * n[2]) / length];
      if (!first || time < first.time)
        first = { time, normal, house, penetration: inside ? Math.max(0, depth) : 0 };
    }
  }
  return first;
}

function groundTime(position: Vec3, velocity: Vec3, wind: Air, dt: number, ground: Ground): number | null {
  const clearance = (t: number) => {
    const p = integrate(position, velocity, wind, t).position;
    return p[1] - finite(ground(p[0], p[2])) - PACKAGE_RADIUS;
  };
  if (clearance(0) <= 0)
    return 0;
  if (clearance(dt) > 0)
    return null;
  let lo = 0, hi = dt;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (clearance(mid) > 0)
      lo = mid;
    else
      hi = mid;
  }
  return hi;
}

function advance(parcel: Parcel, weather: Wind, dt: number, buildings: BuildingIndex, ground: Ground): Parcel {
  if (parcel.landed)
    return { ...parcel, age: parcel.age + dt };
  const wind = parcelAir(weather, parcel.kind);
  let result: Parcel = { ...parcel, position: [...parcel.position], velocity: [...parcel.velocity] };
  let remaining = Math.min(dt, Math.max(0, MAX_FLIGHT_TIME - parcel.age));
  while (remaining > 1e-9 && !result.landed) {
    let step = Math.min(0.02, remaining);
    // A collision may consume only part of a substep; finish its remainder after the bounce.
    for (let contact = 0; step > 1e-9 && contact < 8; contact++) {
      const groundHit = groundTime(result.position, result.velocity, wind, step, ground);
      const house = houseHit(result.position, result.velocity, wind, step, buildings);
      if (groundHit !== null && (!house || groundHit <= house.time)) {
        const impact = integrate(result.position, result.velocity, wind, groundHit);
        impact.position[1] = finite(ground(impact.position[0], impact.position[2])) + PACKAGE_RADIUS;
        result = { ...result, ...impact, landed: true, landedAt: result.age + groundHit, surfaceNormal: [0, 1, 0], velocity: [0, 0, 0] };
        break;
      }
      if (!house) {
        result = { ...result, ...integrate(result.position, result.velocity, wind, step) };
        break;
      }
      const impact = integrate(result.position, result.velocity, wind, house.time);
      result = { ...result, ...impact };
      if (house.normal[1] > 0.2 && result.velocity[1] <= 0) {
        result.position = result.position.map((v, i) => v + house.normal[i] * house.penetration) as Vec3;
        result = { ...result, landed: true, landedAt: result.age + house.time,
          surfaceNormal: house.normal, hitHouseId: house.house.id, chimney: house.chimney, velocity: [0, 0, 0] };
        break;
      }
      const inward = Math.min(0, dot(result.velocity, house.normal));
      result.velocity = result.velocity.map((v, i) => v - 1.15 * inward * house.normal[i]) as Vec3;
      result.position = result.position.map((v, i) => v + house.normal[i] * (house.penetration + 0.003)) as Vec3;
      result.bounces++;
      if (result.kind === "fragile") {
        result = { ...result, landed: true, landedAt: result.age + house.time, velocity: [0, 0, 0] };
        break;
      }
      step -= house.time;
    }
    const elapsed = Math.min(0.02, remaining);
    result.age += elapsed;
    remaining -= elapsed;
  }
  if (!result.landed && result.age >= MAX_FLIGHT_TIME - 1e-8) {
    result.position[1] = finite(ground(result.position[0], result.position[2])) + PACKAGE_RADIUS;
    result = { ...result, landed: true, landedAt: result.age, velocity: [0, 0, 0], surfaceNormal: [0, 1, 0] };
  }
  return result;
}
/** Horizontal distance from the parcel's surface to the actual oriented cottage footprint. */
export function distanceToHouse(position: Vec3, house: DeliveryTarget): number {
  const x = position[0] - house.x, z = position[2] - house.z;
  const c = Math.cos(house.yaw), s = Math.sin(house.yaw);
  return Math.max(0, Math.hypot(Math.max(0, Math.abs(c * x - s * z) - house.width / 2), Math.max(0, Math.abs(s * x + c * z) - house.depth / 2)) - PACKAGE_RADIUS);
}

export function scoreForDistance(distance: number): number {
  if (!Number.isFinite(distance) || distance >= DELIVERY_RADIUS) return 0;
  // Round sub-millimetre integration noise before the integer score threshold.
  distance = Math.round(distance * 1000) / 1000;
  if (distance <= 15) return Math.round(1000 - 50 * Math.max(0, distance));
  if (distance <= 20) return Math.round(250 - 10 * (distance - 15));
  return Math.round(200 - 20 * (distance - 20));
}

function landingResult(parcel: Parcel, targets: readonly DeliveryTarget[], wind: Wind, state?: DeliveryState): LandingEvent {
  let houseId: string | null = null, distance = Infinity;
  for (const target of targets) {
    const current = target.id === parcel.hitHouseId ? 0 : distanceToHouse(parcel.position, target);
    if (current < distance) {
      distance = current;
      houseId = target.id;
    }
  }
  const kind = parcel.kind ?? "standard";
  const broken = kind === "fragile" && parcel.bounces > 0;
  const chimney = !!parcel.chimney && !broken;
  const points = broken ? 0 : chimney ? 2000 : scoreForDistance(distance);
  const previous = houseId ? state?.houseScores[houseId] : undefined;
  const hit = distance <= DELIVERED_DISTANCE && !broken;
  const fresh = hit && (!previous || previous.distance > DELIVERED_DISTANCE);
  // A second visit can improve the precision score but never farm a combo or a bonus.
  const combo = hit ? (state?.combo ?? 0) + Number(fresh) : 0;
  const multiplier = combo >= 10 ? 2 : combo >= 5 ? 1.5 : 1;
  let bonus = 0;
  const secret=fresh && targets.some(h=>h.id===houseId && h.secret);
  if (fresh) {
    if(secret)bonus+=500;
    if ((parcel.launchSpeed ?? 0) * 3.6 >= 280) bonus += 250;
    if (wind.storm ?? (Math.hypot(wind.x, wind.z) >= 11)) bonus += 300;
    if (kind === "fragile") bonus += 300;
    if (kind === "urgent" && (parcel.landedAt ?? parcel.age) <= 3) bonus += 200;
    bonus += Math.round(points * (multiplier - 1));
  }
  const awarded = Math.max(0, points - (previous?.points ?? 0)) + bonus;
  const label = secret ? "Skjult hus! +500 i bonus" : broken ? "Pakken knuste!" : chimney ? "Rett i pipa!" :
    points > 0 && !awarded ? "Allerede levert" : distance <= 1 ? "Perfekt!" :
      hit ? "God levering!" : points > 0 ? "Nesten fremme" : "Bom";
  return {packageId: parcel.id, houseId, distance: houseId === null ? null : distance,
    points, awarded, label, chimney, combo, bonus, kind};
}

export function stepDelivery(state: DeliveryState, wind: Wind, dt: number, targets: readonly DeliveryTarget[] = DELIVERY_TARGETS, ground: Ground = terrainHeight): DeliveryState {
  if (!Number.isFinite(dt) || dt <= 0)
    return state;
  dt = Math.min(dt, 0.1);
  const safeWind = { x: finite(wind.x), z: finite(wind.z) };
  const buildings = colliders(targets);
  const reload = state.reload - dt > 1e-9 ? state.reload - dt : 0;
  const updated: DeliveryState = {
    ...state, reload, inventory: reload === 0 && state.reload > 0 ? state.capacity : state.inventory,
    cooldown: Math.max(0, state.cooldown - dt), houseScores: { ...state.houseScores },
  };
  const packages = state.packages.map((parcel) => {
    const next = advance(parcel, safeWind, dt, buildings, ground);
    if (!parcel.landed && next.landed) {
      const landing = landingResult(next, targets, wind, updated);
      const { houseId, points, distance, awarded, combo, bonus, chimney } = landing;
      const previous = houseId ? updated.houseScores[houseId] : undefined;
      if (houseId && distance !== null && points > 0 &&
        (!previous || distance < previous.distance || points > previous.points)) {
        updated.houseScores[houseId] = {points, distance};
        if (distance <= DELIVERED_DISTANCE && (!previous || previous.distance > DELIVERED_DISTANCE))
          updated.deliveries++;
      }
      if (distance !== null && distance <= DELIVERED_DISTANCE && points > 0) {
        updated.hits++;
        updated.totalDistance += distance;
        updated.bestDistance = Math.min(updated.bestDistance ?? Infinity, distance);
      } else updated.misses++;
      updated.chimneys += Number(chimney);
      updated.combo = combo;
      updated.bestCombo = Math.max(combo, updated.bestCombo);
      updated.bonus += bonus;
      updated.score += awarded;
      updated.lastLanding = landing;
    }
    return next;
  }).filter((parcel) => !parcel.landed || parcel.age - (parcel.landedAt ?? parcel.age) <= 12);
  let decorations = 0;
  const retained = packages.reverse().filter((parcel) => !parcel.landed || ++decorations <= 24).reverse();
  return { ...updated, packages: retained };
}

export function predictThrow(source: ThrowSource, aim: Aim, wind: Wind, targets: readonly DeliveryTarget[] = DELIVERY_TARGETS, ground: Ground = terrainHeight, state?: DeliveryState): ThrowPrediction {
  let parcel = launch(source, aim, 0);
  const points: Vec3[] = [[...parcel.position]];
  const safeWind = { x: finite(wind.x), z: finite(wind.z) };
  const buildings = colliders(targets);
  while (!parcel.landed && parcel.age < MAX_FLIGHT_TIME + 0.1) {
    parcel = advance(parcel, safeWind, 0.06, buildings, ground);
    points.push([...parcel.position]);
  }
  const result = landingResult(parcel, targets, wind, state);
  return { points, landing: parcel.landed ? [...parcel.position] : null, houseId: result.houseId,
    distance: result.distance, pointsValue: result.awarded, chimney: result.chimney };
}

/** Nudge a near miss toward the next cottage using a single analytic flight estimate.
 * No trajectory simulation is needed here. The regular preview still resolves all collisions.
 */
export function assistAim(source: ThrowSource, aim: Aim, wind: Wind,
  targets: readonly DeliveryTarget[] = DELIVERY_TARGETS): Aim {
  const parcel = launch(source, aim, 0);
  const air = parcelAir(wind, aim.kind);
  const [x, y, z] = parcel.position;
  const [vx, vy, vz] = parcel.velocity;
  const angularX = vx - source.velocity[0], angularZ = vz - source.velocity[2];
  const horizontal = Math.hypot(angularX, angularZ);
  let nearest = 42, correction = 0, pitchCorrection = 0;
  for (const target of targets) {
    const fall = y - target.y - PACKAGE_RADIUS;
    if (fall < 0) continue;
    const t = (vy + Math.sqrt(vy * vy + 2 * air.gravity * fall)) / air.gravity;
    if (t <= 0 || t > MAX_FLIGHT_TIME) continue;
    const travel = -Math.expm1(-air.drag * t) / air.drag;
    const dx = target.x - (x + air.x * t + (vx - air.x) * travel);
    const dz = target.z - (z + air.z * t + (vz - air.z) * travel);
    const distance = Math.hypot(dx, dz);
    if (distance >= nearest) continue;
    nearest = distance;
    const influence = Math.min(0.58, (42 - distance) / 34);
    const cross = (dx * -angularZ + dz * angularX) / horizontal;
    correction = influence * clamp(cross / (horizontal * travel), -0.24, 0.24);
    const along = (dx * angularX + dz * angularZ) / horizontal;
    const dt = t * horizontal / Math.max(1, air.gravity * t - vy);
    const decay = Math.exp(-air.drag * t);
    const radial = ((vx - air.x) * decay + air.x) * angularX / horizontal +
      ((vz - air.z) * decay + air.z) * angularZ / horizontal;
    const reach = radial * dt - (vy - source.velocity[1]) * travel;
    pitchCorrection = influence * clamp(along / Math.max(40, reach), -0.12, 0.12);
  }
  if (!correction && !pitchCorrection) return aim;
  const yaw = aim.yaw + correction;
  return { ...aim, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
    elevation: clamp(aim.elevation + pitchCorrection, -0.95, 0.65) };
}
