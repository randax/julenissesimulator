import type { FlightState } from "./flight";
import { point, transform, type Vec3 } from "./geometry.ts";

type CameraFlight = Pick<
  FlightState,
  "phase" | "x" | "altitude" | "distance"
> & {
  yaw?: number;
  pitch?: number;
  speed?: number;
  heading?: number;
};

export type CameraView = "chase" | "cockpit" | "side" | "photo" | "parcel";
export interface CameraOptions {
  view?: CameraView;
  gentle?: boolean;
  photoYaw?: number;
  photoPitch?: number;
  photoDistance?: number;
  subject?: "team" | "crew" | "deer" | "coach";
  parcel?: { position: Vec3; velocity: Vec3 };
}
const finite = (n: number | undefined, fallback = 0) =>
  Number.isFinite(n) ? n! : fallback;
const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(n, hi));

export function cameraPose(
  state: CameraFlight,
  narrow: boolean,
  previous: Vec3 | null,
  dt: number,
  options: CameraOptions = {},
): { eye: Vec3; target: Vec3; shift: number; fov: number; roll: number } {
  const ready = state.phase === "ready";
  const yaw = Number.isFinite(state.yaw) ? state.yaw! : 0;
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  const mode = ready ? "chase" : options.view;
  const amount = options.gentle ? 0 : 1;
  const speed = clamp((finite(state.speed) - 180) / 160, 0, 1);
  const fov = (narrow ? 64 : 59) + speed * 7 * amount;
  const roll = finite(state.heading) * amount;
  if (mode === "cockpit") {
    const pitch = finite(state.pitch) * (options.gentle ? 0.25 : 1);
    const eye: Vec3 = [
      state.x + sin * 2.1,
      state.altitude + 4.2 + pitch * 2.1,
      -state.distance - cos * 2.1,
    ];
    return {
      eye,
      target: [
        eye[0] + sin * 25,
        eye[1] + Math.tan(pitch - 0.115) * 25,
        eye[2] - cos * 25,
      ],
      shift: 0,
      fov: fov + 9,
      roll: roll * 0.62,
    };
  }
  if (mode === "side" || mode === "photo") {
    const orbit = mode === "photo";
    if (orbit && options.subject && options.subject !== "team") {
      const crew = options.subject === "crew",
        deer = options.subject === "deer";
      const amount = options.gentle ? 0.25 : 1;
      const frame = transform(
        [state.x, state.altitude, -state.distance],
        [finite(state.pitch) * amount, -yaw, finite(state.heading) * amount],
      );
      const focus = point(
        frame,
        crew ? [0, 3.9, -0.4] : deer ? [0, 3.68, -23.8] : [0, 1.85, 0],
      );
      const angle = finite(options.photoYaw, 0) - yaw;
      const height = finite(options.photoPitch, 0.12);
      const radius = clamp(finite(options.photoDistance, 7), 3, 120);
      const eye: Vec3 = [
        focus[0] + Math.sin(angle) * radius * Math.cos(height),
        focus[1] + radius * Math.sin(height),
        focus[2] + Math.cos(angle) * radius * Math.cos(height),
      ];
      if (crew) eye[1] += Math.max(0, finite(state.pitch)) * amount * radius;
      return { eye, target: focus, shift: 0, fov: crew ? 35 : 42, roll: 0 };
    }
    const angle = (orbit ? finite(options.photoYaw, 0.9) : 1.28) - yaw;
    const elevation = orbit
      ? clamp(finite(options.photoPitch, 0.23), -0.3, 1.35)
      : 0.16;
    const distance = orbit
      ? clamp(finite(options.photoDistance, 34), 10, 120)
      : narrow
        ? 66
        : 32;
    const target: Vec3 = [
      state.x + sin * 9,
      state.altitude + 2.1,
      -state.distance - cos * 9,
    ];
    const span = distance * Math.cos(elevation);
    const eye: Vec3 = [
      target[0] + Math.sin(angle) * span,
      target[1] + distance * Math.sin(elevation),
      target[2] + Math.cos(angle) * span,
    ];
    return { eye, target, shift: 0, fov: orbit ? 49 : 52, roll: 0 };
  }
  if (mode === "parcel" && options.parcel) {
    const { position, velocity } = options.parcel;
    const angle = Math.atan2(velocity[0], -velocity[2]);
    const eye: Vec3 = [
      position[0] - 6 * Math.sin(angle),
      position[1] + 4,
      position[2] + 6 * Math.cos(angle),
    ];
    return { eye, target: [...position], shift: 0, fov: 60, roll: 0 };
  }
  const back = ready ? (narrow ? 39 : 30) : narrow ? 29 : 22;
  const side = ready ? 13 : 0;
  const desired: Vec3 = [
    state.x + cos * side - sin * back,
    state.altitude + (ready ? (narrow ? 17 : 12) : narrow ? 10 : 7),
    -state.distance + sin * side + cos * back,
  ];
  const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
  const blend = 1 - Math.exp(-seconds * 8);
  const eye: Vec3 = previous
    ? (previous.map(
        (value, index) => value + (desired[index] - value) * blend,
      ) as Vec3)
    : desired;
  // Keep the camera on the actual rear axis while height and following distance
  // settle smoothly. This prevents an oblique side view during a banked turn.
  if (!ready) {
    const easedBack = Math.max(
      narrow ? 18 : 15,
      Math.min(
        narrow ? 55 : 45,
        -sin * (eye[0] - state.x) + cos * (eye[2] + state.distance),
      ),
    );
    eye[0] = state.x - sin * easedBack;
    eye[2] = -state.distance + cos * easedBack;
  }
  return {
    eye,
    target: [
      state.x + sin * 10,
      state.altitude + 1.8,
      -state.distance - cos * 10,
    ],
    shift: ready && !narrow ? -0.34 : 0,
    fov,
    roll: ready || !roll ? 0 : roll * 0.15,
  };
}
