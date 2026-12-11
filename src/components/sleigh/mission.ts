import { createTargets } from "./houses.ts";
import { ROUTE_LENGTH, WORLD_TILE_LENGTH } from "./route.ts";
import type { FlightState } from "./flight.ts";
import type { DeliveryState } from "./delivery.ts";

export const modes = {
  christmas: ["Julaften", "Lever gaver og land før midnatt."],
  school: ["Sledeskolen", "Lær å fly, sikte og lande på en kort øvingsrute."],
  precision: ["Presisjonskast", "Få flest mulig poeng med 15 kast på 4 km."],
  storm: ["Stormreisen", "Finn husene i snøbygene og land trygt."],
  daily: ["Dagens utfordring", "Samme rute og vilkår for alle i dag."],
  free: [
    "Frittflyging",
    "Utforsk dalen og snu når du vil. Ingen tidspress eller skader.",
  ],
  endless: ["Endeløs reise", "Hvor langt kommer du før siste liv er brukt?"],
} as const;
export type Mode = keyof typeof modes;
export type Difficulty = "easy" | "normal" | "expert";
export type Quality = "auto" | "mobile" | "medium" | "high" | "ultra";
export type View = "chase" | "cockpit" | "side" | "parcel";
export const views = {
  chase: "Følgekamera",
  cockpit: "Fra sleden",
  side: "Fra siden",
  parcel: "Pakkekamera",
};
export const defaults = {
  difficulty: "easy" as Difficulty,
  quality: "auto" as Quality,
  assist: true,
  magnet: true,
  slow: true,
  music: true,
  voices:true,
  invert: false,
  sensitivity: 1,
  cinematic: false,
  highContrast: false,
};
export function mission(
  mode: Mode,
  difficulty: Difficulty,
  seed: number,
  date = new Date(),
) {
  const daily = mode === "daily";
  const level = daily ? "normal" : mode === "school" ? "easy" : difficulty;
  const routeLength =
    mode === "school" ? 2400 : mode === "precision" ? 4000 : ROUTE_LENGTH;
  const goal =
    mode === "school"
      ? 1
      : mode === "precision"
        ? 3
        : mode === "free" || mode === "endless"
          ? 0
          : { easy: 5, normal: 12, expert: 24 }[level];
  const seconds =
    mode === "christmas" || daily
      ? { easy: 540, normal: 390, expert: 315 }[level]
      : null;
  const day = Number(date.toISOString().slice(0, 10).replaceAll("-", ""));
  return {
    mode,
    difficulty: level,
    seed: daily ? day : seed,
    routeLength,
    goal,
    seconds,
    key: daily ? "daily-" + day : mode + "-" + level,
  };
}
export type Mission = ReturnType<typeof mission>;
export function targetsFor(run: Mission, tile = 0) {
  if (run.mode === "endless" || run.mode === "free")
    return createTargets(run.seed, tile - 2, tile + 2).filter(
      (h) => h.tile !== -1,
    );
  return createTargets(
    run.seed,
    0,
    Math.floor(run.routeLength / WORLD_TILE_LENGTH),
  ).filter((h) => h.distance >= 0 && h.distance <= run.routeLength);
}
export function report(
  run: Mission,
  flight: FlightState,
  delivery: DeliveryState,
  peak: number,
  total: number,
) {
  const timedOut = run.seconds !== null && flight.elapsed >= run.seconds;
  const arrived =
    flight.outcome === "arrived" && !timedOut && flight.stage === "landed";
  const landed = flight.stage === "landed";
  const bonus =
    landed && !timedOut ? Math.round(2000 * flight.landingQuality) : 0;
  const points = delivery.score + bonus;
  const accuracy = delivery.thrown
    ? Math.round((100 * delivery.hits) / delivery.thrown)
    : 0;
  const success = arrived && delivery.deliveries >= run.goal;
  const rank = [
    "Nisselærling",
    "Sledefører",
    "Julebud",
    "Mestersledefører",
    "Julenissen",
  ][
    Number(points >= 1000) +
      Number(points >= 5000) +
      Number(points >= 12000) +
      Number(points >= 20000 && accuracy >= 50 && success)
  ];
  return {
    mode: run.mode,
    seed: run.seed,
    difficulty: run.difficulty,
    points,
    bonus,
    success,
    rank,
    accuracy,
    deliveredHouses: delivery.deliveries,
    totalHouses: total,
    packagesThrown: delivery.thrown,
    elapsed: flight.elapsed,
    arrived,
    timedOut,
    landed,
    distance: flight.travelled,
    topSpeed: Math.round(peak),
    bestCombo: delivery.bestCombo,
    chimneys: delivery.chimneys,
    misses: delivery.misses,
    averageDistance: delivery.hits
      ? delivery.totalDistance / delivery.hits
      : null,
  };
}
export type FlightReport = ReturnType<typeof report>;
export function readLocal<T>(key: string, fallback: T): T {
  try {
    return (
      JSON.parse(localStorage.getItem("julius.v2." + key) ?? "null") ?? fallback
    );
  } catch {
    return fallback;
  }
}
export function saveLocal(key: string, value: unknown) {
  try {
    localStorage.setItem("julius.v2." + key, JSON.stringify(value));
  } catch {
    /* Storage is optional in embeds. */
  }
}
export function gamepadInput(pad: Gamepad) {
  const axis = (n: number) =>
    (Math.sign(n) * Math.max(0, Math.abs(n) - 0.15)) / 0.85;
  return {
    steer: axis(pad.axes[0] || 0),
    climb: -axis(pad.axes[1] || 0),
    aimX: axis(pad.axes[2] || 0),
    aimY: -axis(pad.axes[3] || 0),
    boost: !!pad.buttons[7]?.pressed,
    brake: !!pad.buttons[6]?.pressed,
    throw: !!pad.buttons[0]?.pressed,
  };
}
