import type { Mission } from "./mission.ts";
import type { FlightState } from "./flight.ts";
import { DELIVERED_DISTANCE, type DeliveryState } from "./delivery.ts";
import type { DeliveryTarget } from "./houses.ts";
import { LAUNCH_APPROACH } from "./route.ts";
import { terrainHeight, valleyCenter } from "./terrain.ts";

// The voice pack and visible subtitles deliberately share the same text.
export const storyLines = {
  christmas: {
    speaker: "Julius",
    line: "En stjerne har sluknet i Snøfall. Hver gave tenner et lite lys.",
  },
  forest: {
    speaker: "Hjelperen",
    line: "To brev har blåst ut av sekken! Skal vi følge reven mot vest eller lysene i øst?",
  },
  west: {
    speaker: "Julius",
    line: "Se etter hyttene til venstre for elva. Der så jeg revehalen!",
  },
  east: {
    speaker: "Julius",
    line: "Lysene blinker på høyre side. Vi begynner der.",
  },
  letter: {
    speaker: "Hjelperen",
    line: "Der lå brevet under trappa! Det er tegnet en stjerne på baksiden.",
  },
  fjord: {
    speaker: "Julius",
    line: "En fisker har funnet det siste brevet. Hvordan skal vi få det over isen?",
  },
  glacier: {
    speaker: "Hjelperen",
    line: "Vi følger isen lavt og rolig. Hold øye med høydemåleren.",
  },
  sky: {
    speaker: "Hjelperen",
    line: "Da må vi opp over skyene. Trekk rolig i tømmene!",
  },
  crossing: {
    speaker: "Julius",
    line: "Vi kom over! Brevet sier at stjernen hører hjemme på torget.",
  },
  town: {
    speaker: "Hjelperen",
    line: "Jeg ser kirketårnet! Klarer vi én levering i Nordlysbyen før vi drar hjem?",
  },
  star: {
    speaker: "Julius",
    line: "Se, stjernen lyser igjen! Nå finner alle veien hjem.",
  },
  home: {
    speaker: "Julius",
    line: "Der er lysene fra verkstedet. Vi har en siste sving før vi lander.",
  },
  school: {
    speaker: "Hjelperen",
    line: "Prøv et kort kast når sirkelen er grønn. Vi øver sammen.",
  },
  schoolHit: {
    speaker: "Julius",
    line: "Der satt den! Nå har du fortjent det første merket ditt.",
  },
  precision: {
    speaker: "Julius",
    line: "Tenk på pipa som et nåløye. To nære treff gir ekstra poeng.",
  },
  precise: {
    speaker: "Hjelperen",
    line: "To blinkskudd! Du har virkelig stø hånd.",
  },
  storm: {
    speaker: "Hjelperen",
    line: "Lyset i fyret blinker. Spar på kreftene til vi er gjennom snøbygen.",
  },
  calm: {
    speaker: "Julius",
    line: "Du holdt hodet kaldt i stormen. Reinsdyrene takker deg.",
  },
  daily: {
    speaker: "Hjelperen",
    line: "I dag leter vi etter tre hus som kan få gaver på rad.",
  },
  streak: {
    speaker: "Julius",
    line: "Tre hus på rad! Hør hvordan bjellene svarer hverandre.",
  },
  free: {
    speaker: "Julius",
    line: "Noen hus gjemmer seg i skogkanten. Fly en runde og se hva du finner.",
  },
  found: {
    speaker: "Hjelperen",
    line: "Et hemmelig hus! Ser du lyset i vinduet?",
  },
  endless: {
    speaker: "Julius",
    line: "Hvor langt kan vi fly uten en skramme? La oss prøve to kilometer.",
  },
  stretch: {
    speaker: "Hjelperen",
    line: "To kilometer uten en skramme! Vi skriver det i flygeboka.",
  },
} as const;

type Line = (typeof storyLines)[keyof typeof storyLines];
type Dialogue = Line & { id: number; until: number };
type Choice = {
  name: string;
  detail: string;
  reward: number;
  branch: -1 | 0 | 1;
};
type Prompt = Line & { place: string; choices: readonly [Choice, Choice] };
const forest: Prompt = {
  ...storyLines.forest,
  place: "Granskogen",
  choices: [
    {
      name: "Følg reven",
      detail: "Lever til et hus i vest før fjellpasset.",
      branch: -1,
      reward: 600,
    },
    {
      name: "Følg lysene",
      detail: "Lever til et hus i øst før fjellpasset.",
      branch: 1,
      reward: 600,
    },
  ],
};
const fjord: Prompt = {
  ...storyLines.fjord,
  place: "Isfjorden",
  choices: [
    {
      name: "Over isen",
      detail: "Fly 250 m under 65 m høyde langs elva.",
      branch: 0,
      reward: 550,
    },
    {
      name: "Over skyene",
      detail: "Fly 250 m med minst 110 m til bakken.",
      branch: 0,
      reward: 850,
    },
  ],
};

const startingGoal = {
  christmas: "Følg stjernesporet til Granskogen",
  school: "Lever din første gave",
  precision: "Treff innen 3 m ved to ulike hus",
  storm: "Fly 2 km med minst 50 % krefter",
  daily: "Lever til tre nye hus på rad",
  free: "Finn et skjult hus i skogkanten",
  endless: "Fly 2 km uten skader",
};

export interface AdventureState {
  mode: Mission["mode"];
  prompt: Prompt | null;
  dialogue: Dialogue | null;
  branch: -1 | 0 | 1 | null;
  bonus: number;
  completed: number;
  goal: string;
  chapter: "start" | "forest" | "pass" | "fjord" | "city" | "home" | "done";
  choice: 0 | 1 | null;
  progress: number;
  lastTravel: number;
  lastLives: number;
  lastId: number;
  baseline: readonly string[];
}

export function createAdventure(run: Mission): AdventureState {
  return {
    mode: run.mode,
    prompt: null,
    dialogue: null,
    branch: null,
    bonus: 0,
    completed: 0,
    goal: startingGoal[run.mode],
    chapter: "start",
    choice: null,
    progress: 0,
    lastTravel: 0,
    lastLives: 0,
    lastId: 0,
    baseline: [],
  };
}

function say(
  state: AdventureState,
  flight: FlightState,
  line: Line,
): AdventureState {
  const id = state.lastId + 1;
  return {
    ...state,
    lastId: id,
    dialogue: { ...line, id, until: flight.elapsed + 5.4 },
  };
}

function reward(
  state: AdventureState,
  flight: FlightState,
  line: Line,
  points: number,
): AdventureState {
  return say(
    {
      ...state,
      goal: "",
      completed: state.completed + 1,
      bonus: state.bonus + points,
      chapter: state.mode === "christmas" ? state.chapter : "done",
    },
    flight,
    line,
  );
}

function delivered(delivery: DeliveryState) {
  return Object.keys(delivery.houseScores).filter(
    (id) => delivery.houseScores[id].distance <= DELIVERED_DISTANCE,
  );
}

export function chooseAdventure(
  state: AdventureState,
  index: 0 | 1,
  flight: FlightState,
  delivery: DeliveryState,
): AdventureState {
  if (!state.prompt) return state;
  const choice = state.prompt.choices[index];
  const inForest = state.chapter === "forest";
  const goal = inForest
    ? index === 0
      ? "Lever i vest før 6 km"
      : "Lever i øst før 6 km"
    : index === 0
      ? "Langs elva · under 65 m"
      : "Over dalen · minst 110 m";
  return say(
    {
      ...state,
      prompt: null,
      choice: index,
      branch: choice.branch,
      goal,
      baseline: delivered(delivery),
      lastTravel: flight.travelled,
      progress: 0,
    },
    flight,
    inForest
      ? index === 0
        ? storyLines.west
        : storyLines.east
      : index === 0
        ? storyLines.glacier
        : storyLines.sky,
  );
}

/** Use served house IDs, not only lastLanding, so simultaneous deliveries count. */
function deliveredIn(
  state: AdventureState,
  delivery: DeliveryState,
  targets: readonly DeliveryTarget[],
  start: number,
  end: number,
) {
  return targets.some(
    (house) =>
      house.distance >= start &&
      house.distance < end &&
      (state.chapter !== "forest" || house.side === state.branch) &&
      !state.baseline.includes(house.id) &&
      delivery.houseScores[house.id]?.distance <= DELIVERED_DISTANCE,
  );
}

function christmasStep(
  state: AdventureState,
  flight: FlightState,
  delivery: DeliveryState,
  targets: readonly DeliveryTarget[],
): AdventureState {
  const distance = flight.distance;
  const airborne = flight.phase === "flying" && flight.stage === "airborne";
  if (
    state.chapter === "start" &&
    distance >= 2700 &&
    distance < 6000 &&
    airborne
  ) {
    return say({ ...state, chapter: "forest", prompt: forest }, flight, forest);
  }
  if (state.chapter === "forest") {
    if (deliveredIn(state, delivery, targets, 2700, 6000)) {
      return reward(
        { ...state, chapter: "pass" },
        flight,
        storyLines.letter,
        600,
      );
    }
    if (distance >= 6000)
      state = {
        ...state,
        chapter: "pass",
        goal: "Se etter fiskeren ved Isfjorden",
      };
  }
  if (
    state.chapter === "pass" &&
    distance >= 8700 &&
    distance < 13000 &&
    airborne
  ) {
    return say({ ...state, chapter: "fjord", prompt: fjord }, flight, fjord);
  }
  if (
    state.chapter === "fjord" &&
    state.choice !== null &&
    distance >= 9000 &&
    distance < 13000 &&
    airborne
  ) {
    const z = LAUNCH_APPROACH - distance;
    const clearance = flight.altitude - terrainHeight(flight.x, z);
    const onCourse =
      state.choice === 0
        ? clearance >= 5 &&
          clearance < 65 &&
          Math.abs(flight.x - valleyCenter(z)) <= 32
        : clearance >= 110;
    const travelled = Math.max(
      0,
      Math.min(16, flight.travelled - state.lastTravel),
    );
    const progress =
      state.progress + (onCourse && flight.cooldown === 0 ? travelled : 0);
    state = { ...state, progress, lastTravel: flight.travelled };
    if (progress >= 250) {
      return reward(
        { ...state, choice: null },
        flight,
        storyLines.crossing,
        fjord.choices[state.choice ?? 0].reward,
      );
    }
  }
  if (state.chapter === "fjord" && distance >= 13000 && airborne) {
    return say(
      {
        ...state,
        chapter: "city",
        baseline: delivered(delivery),
        goal: "Lever én gave i Nordlysbyen",
      },
      flight,
      storyLines.town,
    );
  }
  if (state.chapter === "city") {
    if (deliveredIn(state, delivery, targets, 13000, 16000)) {
      return reward(
        { ...state, chapter: "home" },
        flight,
        storyLines.star,
        1000,
      );
    }
    if (distance >= 16000 && airborne)
      return say(
        { ...state, chapter: "home", goal: "" },
        flight,
        storyLines.home,
      );
  }
  return state;
}

export function stepAdventure(
  state: AdventureState,
  flight: FlightState,
  delivery: DeliveryState,
  targets: readonly DeliveryTarget[],
): AdventureState {
  if (state.prompt || flight.phase === "ready" || flight.phase === "paused")
    return state;
  if (state.dialogue && flight.elapsed >= state.dialogue.until)
    state = { ...state, dialogue: null };
  if (state.chapter === "done") return state;
  if (!state.lastId && flight.stage === "airborne" && flight.elapsed >= 9) {
    state = say(
      { ...state, lastLives: flight.lives },
      flight,
      storyLines[state.mode],
    );
  }
  switch (state.mode) {
    case "christmas":
      return christmasStep(state, flight, delivery, targets);
    case "school":
      return delivery.deliveries > 0
        ? reward(state, flight, storyLines.schoolHit, 250)
        : state;
    case "daily":
      return delivery.bestCombo >= 3
        ? reward(state, flight, storyLines.streak, 750)
        : state;
    case "precision":
      return Object.values(delivery.houseScores).filter(
        (score) => score.distance <= 3,
      ).length >= 2
        ? reward(state, flight, storyLines.precise, 1000)
        : state;
    case "free": {
      const z = LAUNCH_APPROACH - flight.distance;
      const secret = targets.some(
        (h) =>
          h.secret &&
          Math.hypot(
            h.x - flight.x,
            h.z - z,
            flight.altitude - h.y - h.height,
          ) < 70,
      );
      return secret ? reward(state, flight, storyLines.found, 500) : state;
    }
    case "storm":
    case "endless": {
      const storm = state.mode === "storm";
      if (flight.stage !== "airborne") return state;
      const broken =
        flight.lives < state.lastLives ||
        flight.cooldown > 0 ||
        (storm && flight.stamina < 0.5);
      const progress = broken
        ? 0
        : state.progress +
          Math.min(16, Math.max(0, flight.travelled - state.lastTravel));
      if (progress >= 2000)
        return reward(
          state,
          flight,
          storm ? storyLines.calm : storyLines.stretch,
          storm ? 900 : 500,
        );
      return {
        ...state,
        progress,
        lastTravel: flight.travelled,
        lastLives: flight.lives,
      };
    }
  }
}
