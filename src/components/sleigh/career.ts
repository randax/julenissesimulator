import type { FlightReport } from "./mission.ts";
export const finishes = {
  classic: "Julerød",
  midnight: "Midnattsblå",
  aurora: "Nordlys",
};
export type Livery = keyof typeof finishes;
export type Pilot = {
  token: string;
  name: string;
  livery: Livery;
  flights: number;
  homes: number;
  landings: number;
  best: number;
  combo: number;
  chimneys: number;
  quests: number;
  completed: string[];
};
export function newPilot(name: string): Pilot {
  return {
    name,
    token: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join(""),
    livery: "classic",
    flights: 0,
    homes: 0,
    landings: 0,
    best: 0,
    combo: 0,
    chimneys: 0,
    quests: 0,
    completed: [],
  };
}
export function updatePilot(p: Pilot, r: FlightReport, quests: number): Pilot {
  return {
    ...p,
    flights: p.flights + 1,
    homes: p.homes + r.deliveredHouses,
    landings: p.landings + Number(r.landed),
    best: Math.max(p.best, r.points),
    combo: Math.max(p.combo, r.bestCombo),
    chimneys: p.chimneys + r.chimneys,
    quests: p.quests + quests,
    completed: r.success ? [...new Set([...p.completed, r.mode])] : p.completed,
  };
}
export function unlocked(p: Pilot, key: Livery) {
  return (
    key === "classic" ||
    (key === "midnight" ? p.landings >= 1 : p.homes >= 10 && p.quests >= 1)
  );
}
export function medals(p: Pilot) {
  return [
    ["Første gave", p.homes, 1],
    ["Myk landing", p.landings, 1],
    ["Pipekunstner", p.chimneys, 1],
    ["På rekke og rad", p.combo, 5],
    ["Veiviser", p.quests, 3],
    ["Hele dalen", p.completed.length, 5],
  ] as const;
}
