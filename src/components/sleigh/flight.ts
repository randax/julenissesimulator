import { LAUNCH_APPROACH, ROUTE_LENGTH, WORLD_TILE_LENGTH } from "./route.ts";
import { terrainHeight, valleyCenter, valleyHeading } from "./terrain.ts";
import { stepFlightBody, type FlightWind } from "./flight-physics.ts";
import { obstaclesForTile } from "./world.ts";
import { DELIVERY_TARGETS, type DeliveryTarget } from "./houses.ts";
import { cottageRoofHeight } from "./delivery.ts";
import { point, transform, type Vec3 } from "./geometry.ts";
export { ROUTE_LENGTH } from "./route.ts";

export type FlightPhase = "ready" | "flying" | "paused" | "complete";
export interface FlightInput {
  steer: number;
  climb: number;
  boost: boolean;
  brake: boolean;
}
export interface FlightOptions {
  mode?: "christmas" | "free" | "school" | "precision" | "storm" | "endless" | "daily";
  difficulty?: "easy" | "normal" | "expert";
  assist?: boolean;
  seed?: number;
  targets?: readonly DeliveryTarget[];
  routeLength?: number;
  branch?: -1 | 0 | 1;
}
export interface FlightState {
  stage: "takeoff" | "airborne" | "landing" | "landed";
  stamina: number;
  exhausted: boolean;
  damageReason: string | null;
  landingQuality: number;
  /** Path length includes turns and backtracking. */
  travelled: number;
  phase: FlightPhase;
  x: number;
  altitude: number;
  /** Actual horizontal ground speed in km/h. */
  speed: number;
  /** Forward progress; world Z is LAUNCH_APPROACH - distance. */
  distance: number;
  lives: number;
  elapsed: number;
  /** Bank angle in radians; negative rolls into a right turn. */
  heading: number;
  /** Clockwise heading from -Z, nose-up pitch and yaw rate. */
  yaw: number;
  pitch: number;
  yawRate: number;
  /** Actual world velocity in m/s, shared with package launches. */
  velocity: Vec3;
  cooldown: number;
  outcome: null | "arrived" | "crashed";
}
export const FLIGHT_SPEEDS = { launch: 180, cruise: 230, boost: 340, brake: 100 } as const;
export const FLIGHT_CEILING = 260;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const alongCourse = (yaw: number, speed: number): Vec3 => [Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed];

export function createFlight(): FlightState {
  const x = valleyCenter(LAUNCH_APPROACH);
  return {
    phase: "ready", stage: "takeoff", stamina: 1, exhausted: false,
    damageReason: null, landingQuality: 0, travelled: 0, x, altitude: terrainHeight(x, LAUNCH_APPROACH) + 35,
    speed: 0, distance: 0, lives: 3, elapsed: 0, heading: 0,
    yaw: valleyHeading(LAUNCH_APPROACH), pitch: 0, yawRate: 0, velocity: [0, 0, 0],
    cooldown: 0, outcome: null,
  };
}
export function startFlight(state: FlightState, options?: FlightOptions): FlightState {
  if (state.phase !== "ready") return state;
  // Calls without mission settings keep the original airborne start for embedding hosts.
  if (!options?.mode) return {
    ...state, phase: "flying", stage: "airborne", speed: FLIGHT_SPEEDS.launch,
    velocity: alongCourse(state.yaw, FLIGHT_SPEEDS.launch / 3.6),
  };
  return {
    ...state, phase: "flying", stage: "takeoff",
    altitude: terrainHeight(state.x, LAUNCH_APPROACH) + 0.15,
    lives: options.difficulty === "easy" ? 5 : 3,
  };
}

export function finishFlight(state: FlightState): FlightState {
  if (state.phase === "ready" || state.phase === "complete") return state;
  return { ...state, phase: "complete", outcome: "arrived" };
}
export function pauseFlight(state: FlightState): FlightState {
  return state.phase === "flying" ? { ...state, phase: "paused" } : state;
}
export function resumeFlight(state: FlightState): FlightState {
  return state.phase === "paused" ? { ...state, phase: "flying" } : state;
}

/** The carriage and reindeer use the same oriented roof surfaces as deliveries. */
function probeContacts(x: number, y: number, z: number, yaw: number, pitch: number, bank: number, options: FlightOptions) {
  const targets = options.targets ?? DELIVERY_TARGETS;
  let obstacle: Obstacle | undefined;
  let top: number | null = null;
  const placement = transform([x, y, z], [pitch, -yaw, bank]);
  const bodies: Array<[Vec3, number]> = [
    [[0, 2, 0], 4], [[-4.5, 3.4, -17], 2.5],
    [[4.5, 3.4, -17], 2.5], [[0, 3.6, -23], 2.5],
  ];
  for (const [localBody, radius] of bodies) {
    const [px, py, pz] = point(placement, localBody);
    if (options.mode && !obstacle) {
      obstacle = obstacleContact(px, py - radius + 1, pz, options.seed ?? 0);
    }
    for (const house of targets) {
      const dx = px - house.x, dz = pz - house.z;
      if (Math.abs(dx) > house.width + house.depth || Math.abs(dz) > house.width + house.depth ||
        py - radius > house.y + house.height + 3 || py + radius < house.y) continue;
      const c = Math.cos(house.yaw), s = Math.sin(house.yaw);
      const localX = c * dx - s * dz, localZ = s * dx + c * dz;
      const w = house.width / 2 + 1.45, d = house.depth / 2 + 1.4;
      if (Math.abs(localX) > w + radius || Math.abs(localZ) > d + radius) continue;
      const roof = house.y + cottageRoofHeight(clamp(localX, -w, w), clamp(localZ, -d, d), house);
      if (py - radius < roof) top = Math.max(top ?? -Infinity, house.y + house.height + 12);
    }
  }
  return { roof: top, obstacle };
}

type Obstacle = ReturnType<typeof obstaclesForTile>[number];
const CELL = 40;
const indexes = new Map<string, Map<number, Obstacle[]>>();
const cellKey = (x: number, z: number) => z * 4096 + x;

/** Index each obstacle in the cells touched by its footprint and the sleigh radius. */
function indexFor(tile: number, seed: number) {
  const id = tile + ":" + seed;
  const existing = indexes.get(id);
  if (existing) return existing;
  const index = new Map<number, Obstacle[]>();
  for (const obstacle of obstaclesForTile(tile, seed)) {
    const r = obstacle.radius + 4;
    for (let x = Math.floor((obstacle.x - r) / CELL); x <= (obstacle.x + r) / CELL; x++) {
      for (let z = Math.floor((obstacle.z - r) / CELL); z <= (obstacle.z + r) / CELL; z++) {
        const key = cellKey(x, z);
        const list = index.get(key);
        if (list) list.push(obstacle);
        else index.set(key, [obstacle]);
      }
    }
  }
  if (indexes.size >= 4) indexes.delete(indexes.keys().next().value!);
  indexes.set(id, index);
  return index;
}

function obstacleContact(x: number, y: number, z: number, seed: number) {
  const key = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
  for (let tile = Math.floor((-z - 40) / WORLD_TILE_LENGTH); tile <= Math.floor((-z + 40) / WORLD_TILE_LENGTH); tile++) {
    for (const obstacle of indexFor(tile, seed).get(key) ?? []) {
      const radius = obstacle.radius + 3;
      if (y > obstacle.y + obstacle.height + 1 || y + 6 < obstacle.y) continue;
      if ((x - obstacle.x) ** 2 + (z - obstacle.z) ** 2 <= radius ** 2) return obstacle;
    }
  }
}

const reason = {
  tree: "Tretoppene",
  bridge: "Broen",
  lamp: "Lykten",
  fence: "Gjerdet",
  landmark: "Bygningen",
};

function groundRun(state: FlightState, input: FlightInput, dt: number, assist: boolean) {
  const start = state.speed / 3.6;
  const speed = clamp(start + (input.brake ? -8 : input.boost ? 18 : 14) * dt, 0, 50);
  const travel = (start + speed) * dt / 2;
  const distance = state.distance + travel * Math.cos(state.yaw);
  const z = LAUNCH_APPROACH - distance;
  const x = valleyCenter(z);
  const yaw = valleyHeading(z);
  const rotating = speed >= 24 && (input.climb > 0.1 || assist || distance >= 80);
  const velocity = alongCourse(yaw, speed);
  if (rotating) velocity[1] = 6;
  return {
    ...state, x, yaw, distance, altitude: terrainHeight(x, z) + 0.15,
    elapsed: state.elapsed + dt, speed: speed * 3.6, velocity,
    travelled: state.travelled + travel, pitch: rotating ? 0.13 : 0,
  };
}

function analog(value: number) {
  if (!Number.isFinite(value) || Math.abs(value) < 0.06) return 0;
  const amount = Math.min(1, (Math.abs(value) - 0.06) / 0.94);
  return Math.sign(value) * amount * (0.65 + 0.35 * amount);
}

/** Integrate aerodynamic forces, takeoff, approach and physical contacts. */
export function stepFlight(
  state: FlightState, input: FlightInput, dtSeconds: number,
  wind: FlightWind = { x: 0, z: 0 }, options: FlightOptions = {},
): FlightState {
  if (state.phase !== "flying" || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return state;
  const dt = Math.min(dtSeconds, 0.1);
  const mode = options.mode;
  const free = mode === "free";
  const endless = mode === "endless";
  const assisted = options.assist ?? (mode === "school" || options.difficulty === "easy");
  const length = Math.max(300, options.routeLength ?? ROUTE_LENGTH);
  const approach = Math.min(600, length * 0.3);
  const landing = Boolean(mode && !free && !endless && state.distance >= length - approach);
  const runway = state.stage === "takeoff";
  if (runway && state.velocity[1] <= 0 && state.pitch === 0) return groundRun(state, input, dt, assisted);

  const startZ = LAUNCH_APPROACH - state.distance;
  const windX = Number.isFinite(wind.x) ? wind.x : 0;
  const windZ = Number.isFinite(wind.z) ? wind.z : 0;
  const startGround = terrainHeight(state.x, startZ);
  const brake = input.brake || (assisted && landing);
  const boost = input.boost && !brake && !state.exhausted;
  const stamina = mode ? clamp(state.stamina + dt * (boost ? -1 / 13 :
    input.boost && state.exhausted ? 0 : brake || state.velocity[1] < -2 ? 0.065 : 0.038), 0, 1) : 1;
  const exhausted = stamina <= 0 || (state.exhausted && stamina < 0.2);
  const glideHeight = Math.max(-2, (length - state.distance - 85) * 0.084);
  const highApproach = assisted && landing && !input.climb
    ? clamp((state.altitude - startGround - glideHeight - 7) / 24, 0, 1) : 0;
  // Use extra airbrake above the glide path so the team has time to descend.
  // Ease back to trim near the path to recover lift and flare before touchdown.
  const target = brake ? FLIGHT_SPEEDS.brake - (35 + clamp(-windZ * 2, 0, 13)) * highApproach
    : boost ? FLIGHT_SPEEDS.boost : FLIGHT_SPEEDS.cruise;
  let steer = analog(input.steer);
  let climb = analog(input.climb);
  if (assisted && !free) {
    const airspeed = Math.max(18, Math.hypot(state.velocity[0] - windX, state.velocity[2] - windZ));
    const branch = landing || runway ? 0 : (options.branch ?? 0) * 58 *
      (endless ? 1 : clamp((length - state.distance - approach) / 450, 0, 1));
    const desired = Math.atan2(valleyCenter(startZ - 130) + branch - state.x, 130)
      - Math.asin(clamp(windX / airspeed, -0.9, 0.9));
    if (!steer) steer = clamp((desired - state.yaw) * 4 - state.yawRate * 1.5, -1, 1);
    if (!climb) {
      const clearance = landing ? glideHeight : 46 + Math.abs(branch) * .24;
      climb = clamp((startGround + clearance - state.altitude) * 0.16 - state.velocity[1] * 0.17, -1, 1);
    }
  }
  if (runway) climb = 1;
  const roughness = mode ? clamp((Math.abs(windX) - 3) / 11, 0, 1) *
    (options.difficulty === "expert" ? 1.4 : assisted ? 0.55 : 1) : 0;
  const t = state.elapsed;
  const body = stepFlightBody({
    velocity: state.velocity, yaw: state.yaw, pitch: state.pitch,
    bank: state.heading, yawRate: state.yawRate,
  }, {
    steer: steer + roughness * Math.sin(t * 3.3) * 0.07,
    climb, targetSpeed: target / 3.6, free, spoilers: highApproach,
    updraft: roughness * (2.3 * Math.sin(t * 2.1) + 1.1 * Math.cos(t * 5.3)),
  }, dt, { x: windX, z: windZ });
  const travel = Math.hypot(body.displacement[0], body.displacement[2]);
  let distance = state.distance + (free ? -body.displacement[2] : Math.max(0, -body.displacement[2]));
  if (!free && !endless) distance = Math.min(length, distance);
  let z = LAUNCH_APPROACH - distance;
  let x = state.x + body.displacement[0];
  let altitude = Math.min(FLIGHT_CEILING, state.altitude + body.displacement[1]);
  let velocity = body.velocity;
  if (altitude === FLIGHT_CEILING && velocity[1] > 0) velocity = [velocity[0], 0, velocity[2]];
  let lives = state.lives;
  let cooldown = Math.max(0, state.cooldown - dt);
  let yaw = body.yaw, pitch = body.pitch, heading = body.bank, yawRate = body.yawRate;
  const ground = terrainHeight(x, z);
  let stage: FlightState["stage"] = runway && altitude - ground < 24 ? "takeoff" : landing ? "landing" : "airborne";
  const speed = Math.hypot(velocity[0], velocity[2]) * 3.6;
  const touchdown = landing && altitude <= ground + 1.2;
  const goodLanding = touchdown && Math.abs(x - valleyCenter(z)) < 45 &&
    speed < 145 && velocity[1] >= -5 && Math.abs(heading) < 0.4;
  let damageReason = cooldown > 0 ? state.damageReason : null;
  let landingQuality = 0;
  const missed = landing && distance >= length;
  const { roof, obstacle } = probeContacts(x, altitude, z, yaw, pitch, heading, options);
  const groundHit = !runway && altitude < ground + (landing ? 0.15 : 4);
  if (goodLanding && !roof && !obstacle) {
    stage = "landed";
    landingQuality = clamp(1 - Math.max(0, -velocity[1]) * 0.08 - Math.abs(heading) * 0.45 - Math.max(0, speed - 100) / 200, 0.2, 1);
    altitude = ground + 0.15;
    heading = pitch = yawRate = 0;
    velocity = [0, 0, 0];
  } else if (groundHit || roof !== null || obstacle || touchdown || missed) {
    damageReason = roof !== null ? "Hustaket" : obstacle ? reason[obstacle.kind] :
      missed ? "Forbi landingsplassen" : touchdown ? "Hard landing" : "Bakken";
    if (cooldown === 0 && !free) {
      lives = Math.max(0, lives - 1);
      cooldown = 2.5;
    }
    if (landing) {
      distance = length - approach;
      z = LAUNCH_APPROACH - distance;
    }
    x = valleyCenter(z);
    altitude = Math.min(FLIGHT_CEILING, terrainHeight(x, z) + 52);
    yaw = valleyHeading(z);
    pitch = heading = yawRate = 0;
    velocity = alongCourse(yaw, landing ? 30 : Math.max(FLIGHT_SPEEDS.brake / 3.6, speed / 3.6 * 0.85));
    stage = landing ? "landing" : "airborne";
  }
  const outcome = lives === 0 ? "crashed" : stage === "landed" ||
    (!mode && distance >= length) ? "arrived" : null;
  return {
    ...state, phase: outcome ? "complete" : "flying", x, altitude, distance, lives,
    speed: Math.hypot(velocity[0], velocity[2]) * 3.6,
    elapsed: state.elapsed + dt, heading, yaw, pitch, yawRate, velocity, cooldown, outcome,
    stamina, exhausted, stage, damageReason, landingQuality, travelled: state.travelled + travel,
  };
}
