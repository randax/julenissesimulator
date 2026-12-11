import { LAUNCH_APPROACH } from "./route.ts";
import { valleyCenter } from "./terrain.ts";

/** One accelerated day lasts three minutes of active flight. */
export const DAY_CYCLE_SECONDS = 180;
export type TimeMode = "auto" | "day" | "night";
export type WeatherMode = "auto" | "clear" | "snow" | "storm";

export interface EnvironmentOptions {
  /** Physical lateral coordinate, in metres. Omit for a valley-wide forecast. */
  x?: number;
  deadline?: number;
  progress?: number;
  elevation?: number;
  timeMode: TimeMode;
  weatherMode: WeatherMode;
}

export interface EnvironmentState {
  daylight: number;
  night: number;
  aurora: number;
  sunHeight: number;
  phase: number;
  cloudCover: number;
  snowfall: number;
  windX: number;
  windZ: number;
  fogDensity: number;
  temperature: number;
  clock: string;
  periodLabel: "Dag" | "Skumring" | "Natt" | "Daggry";
  weatherLabel: "Klart" | "Lett snø" | "Snøvær" | "Snøbyger";
  lightDirection: [number, number, number];
}

const TAU = Math.PI * 2;
const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));
const smooth = (min: number, max: number, value: number) => {
  const t = clamp((value - min) / (max - min));
  return t * t * (3 - 2 * t);
};
const wave = (time: number, frequency: number, offset = 0) =>
  Math.sin((time % (TAU / frequency)) * frequency + offset);

const presets = {
  clear: { cloudCover: 0.12, snowfall: 0, wind: 2, fogDensity: 0.00028 },
  snow: { cloudCover: 0.5, snowfall: 0.55, wind: 6, fogDensity: 0.00055 },
  storm: { cloudCover: 0.9, snowfall: 1, wind: 14, fogDensity: 0.0009 },
} as const;

/**
 * A deterministic moving weather field sampled at the sleigh. The same time and
 * position always produce the same wind, including during pause and replay.
 */
export function getEnvironment(
  elapsedSeconds: number,
  options: Partial<EnvironmentOptions> = {},
): EnvironmentState {
  const time = Number.isFinite(elapsedSeconds)
    ? Math.max(0, elapsedSeconds)
    : 0;
  const mode = options?.timeMode;
  const deadline = Number.isFinite(options.deadline) && (options.deadline ?? 0) > 0 ? options.deadline : undefined;
  const phase =
    mode === "day"
      ? 0.25
      : mode === "night"
        ? 0.75
        : deadline ? .32+.43*Math.min(1,time/deadline)
        : (0.32 + (time % DAY_CYCLE_SECONDS) / DAY_CYCLE_SECONDS) % 1;
  const angle = phase * TAU;
  const sunHeight = Math.sin(angle);
  const daylight = smooth(-0.13, 0.22, sunHeight);
  const night = 1 - daylight;

  // A clear opening grows into snow showers, then clears during the first night.
  const front = smooth(0.35, 0.92, (wave(time, TAU / 110, -0.6) + 1) / 2);
  const progress = Number.isFinite(options.progress) ? options.progress : undefined;
  const elevation = Number.isFinite(options.elevation) ? options.elevation! : 0;
  const banks = progress === undefined ? 0 : smooth(.45, .95, Math.sin(progress / 540 - 1.2));
  // A broad snow band meanders from one side of the valley to the other.
  // Its core moves slowly across the river, leaving a navigable lee shore.
  const local = progress !== undefined && Number.isFinite(options.x);
  const offset = local ? options.x! - valleyCenter(LAUNCH_APPROACH - progress) : 0;
  const centre = Math.sin((progress ?? 0) / 475 - time * .028 + .74) * 73;
  const exposure = local ? 1 - .67 * smooth(28, 184, Math.abs(offset - centre)) : 1;
  const deck = 150 + 18 * Math.sin((progress ?? 0) / 860 + time * .013);
  const aboveClouds = smooth(deck - 42, deck + 52, elevation);
  const shelter = exposure * (1 - aboveClouds * .87);
  const weatherMode = options?.weatherMode;
  const preset = weatherMode === "clear" || weatherMode === "snow" || weatherMode === "storm"
    ? presets[weatherMode] : null;
  const intensity = (preset?.snowfall ?? Math.max(front, banks * .85)) * shelter;
  const cloudCover = .12 + ((preset?.cloudCover ?? .12 + Math.max(front, banks * .85) * .78) - .12) * shelter;
  const snowfall = intensity;
  const baseWind = preset ? 2 + (preset.wind - 2) * shelter : 2 + intensity * 12;
  // Local wind direction shifts smoothly across adjacent valleys. Small gusts
  // are advected across the course, so the wind changes during long throws.
  const gustTime = time + (local ? offset * .012 + progress / 420 : 0);
  const magnitude = clamp(
    baseWind + (wave(gustTime, .65) + 1) * .3 + wave(gustTime, 1.3, .4) * intensity * 2,
    2, 16,
  );
  const crosswind = local ? Math.cos(progress / 1980 + time * .009) : 1;
  const windX = magnitude * crosswind;
  const windZ = -1.2 - intensity * .6 + wave(gustTime, .23, 1.1) * (.5 + intensity)
    + (local ? Math.sin(progress / 1980 + time * .009) * magnitude * .32 : 0);
  const fogDensity = preset ? .00028 + (preset.fogDensity - .00028) * shelter : .00028 + intensity * .00062;
  const cloudVisibility = 1 - smooth(0.18, 0.95, cloudCover) * 0.92;
  const aurora =
    smooth(0.55, 0.95, night) *
    cloudVisibility *
    (0.85 + wave(time, 0.07, 0.4) * 0.15);

  const periodLabel: EnvironmentState["periodLabel"] =
    night > 0.8
      ? "Natt"
      : sunHeight < 0.22
        ? Math.cos(angle) >= 0
          ? "Daggry"
          : "Skumring"
        : "Dag";
  const weatherLabel: EnvironmentState["weatherLabel"] =
    snowfall < 0.08
      ? "Klart"
      : snowfall < 0.35
        ? "Lett snø"
        : snowfall < 0.72
          ? "Snøvær"
          : "Snøbyger";
  const minutes = Math.floor(((phase * 24 + 6) % 24) * 60 + 1e-8);
  const clock = `${Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}`;

  // Blend between sun and moon through dusk, avoiding a sudden shadow-direction flip.
  const active = daylight * 2 - 1;
  const direction: [number, number, number] = [
    Math.cos(angle) * 0.8 * active,
    0.18 + Math.abs(sunHeight) * 0.9,
    0.36 * active,
  ];
  const length = Math.hypot(...direction);
  const lightDirection = direction.map((value) => value / length) as [
    number,
    number,
    number,
  ];

  return {
    daylight,
    night,
    aurora: clamp(aurora),
    sunHeight,
    phase,
    cloudCover,
    snowfall,
    windX,
    windZ,
    fogDensity,
    temperature: Math.round(
      clamp(-8 + Math.max(0, sunHeight) - night * 3 - snowfall * 2, -16, -4),
    ),
    clock,
    periodLabel,
    weatherLabel,
    lightDirection,
  };
}
