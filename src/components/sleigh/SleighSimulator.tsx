"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createFlight,
  pauseFlight,
  resumeFlight,
  startFlight,
  stepFlight,
  finishFlight,
  FLIGHT_CEILING,
  type FlightInput,
  type FlightState,
} from "./flight";
import { loadCast, type Cast } from "./assets";
import { SleighScene } from "./scene";
import {
  createDelivery,
  predictThrow,
  stepDelivery,
  throwPackage,
  type ThrowPrediction,
} from "./delivery";
import {
  chargePower,
  createAim,
  keyboardAim,
  makeThrowSource,
  pointerAim,
  smoothAim,
  dragAim,
  worldThrowAim,
} from "./aim";
import { type DeliveryTarget } from "./houses";
import {
  assistAim,
  PACKAGE_KINDS,
  PACKAGE_LABELS,
  type PackageKind,
  type DeliveryState,
} from "./delivery";
import {
  defaults,
  modes,
  mission,
  readLocal,
  saveLocal,
  report,
  targetsFor,
  views,
  gamepadInput,
  type Mode,
  type View,
  type FlightReport,
} from "./mission";
import Instruments from "./Instruments";
import { WORLD_TILE_LENGTH } from "./route";
import { getEnvironment, type TimeMode, type WeatherMode } from "./environment";
import { valleyCenter } from "./terrain";
import { LAUNCH_APPROACH, ROUTE_STOPS, routeStopAt } from "./route";
import { SleighAudio } from "./audio";
import { Icon, JuliusPortrait } from "./icons";
import { Career, Board } from "./CareerPanel";
import {
  newPilot,
  updatePilot,
  unlocked,
  finishes,
  type Pilot,
} from "./career";
import {
  createAdventure,
  stepAdventure,
  chooseAdventure,
  type AdventureState,
} from "./adventure";
import { Adventure } from "./AdventurePanel";
import "./sleigh.css";
import "./workshop.css";

export interface SleighSimulatorProps {
  /** Called once for each finished flight. */
  onComplete?: (result: FlightReport) => void;
  /** Provide a repeatable route for a host mission. */
  seed?: number;
  className?: string;
}
const neutral: FlightInput = { steer: 0, climb: 0, boost: false, brake: false };
type Dialog = "career" | "help" | "settings" | null;
const motionSnapshot = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const motionSubscribe = (callback: () => void) => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
function Gauge({
  value,
  max,
  label,
  unit,
}: {
  value: number;
  max: number;
  label: string;
  unit: string;
}) {
  const angle = -120 + Math.min(value / max, 1) * 240;
  return (
    <div className="sl-gauge">
      <span className="sl-gauge-label">{label}</span>
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <path
          d="M22 63a44 44 0 1 1 76 0"
          fill="none"
          stroke="#b7a177"
          strokeWidth="1"
        />
        {Array.from({ length: 13 }, (_, i) => {
          const a = ((150 + i * 20) * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={60 + Math.cos(a) * 40}
              y1={42 + Math.sin(a) * 40}
              x2={60 + Math.cos(a) * (i % 3 === 0 ? 32 : 36)}
              y2={42 + Math.sin(a) * (i % 3 === 0 ? 32 : 36)}
              stroke="#b7a177"
              strokeWidth={i % 3 === 0 ? 1.4 : 0.7}
            />
          );
        })}
        <g transform={`translate(60 42) rotate(${angle})`}>
          <path d="M-2 5L0-32 2 5z" fill="#d6aa66" />
          <circle r="4" fill="#c7ad79" />
        </g>
      </svg>
      <div className="sl-gauge-number">
        {Math.round(value)}
        <span>{unit}</span>
      </div>
    </div>
  );
}

export default function SleighSimulator({
  onComplete,
  seed,
  className = "",
}: SleighSimulatorProps) {
  const root = useRef<HTMLElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const savePhoto = useRef(false);
  const targetLabel = useRef<HTMLDivElement>(null);
  const stateRef = useRef(createFlight()),
    keys = useRef(new Set<string>()),
    touch = useRef<FlightInput>({ ...neutral });
  const soundRef = useRef<SleighAudio | null>(null),
    optionsRef = useRef({
      snow: true,
      gentle: false,
      timeMode: "auto" as TimeMode,
      weatherMode: "auto" as WeatherMode,
    });
  const callbackRef = useRef(onComplete);
  const [prefs, setPrefs] = useState(defaults);
  const [mode, setMode] = useState<Mode>("christmas");
  const [routeSeed, setSeed] = useState("");
  const [detour, setDetour] = useState<-1 | 0 | 1>(0);
  const [view, setView] = useState<View>("chase");
  const [photo, setPhoto] = useState(false);
  const [kind, setKind] = useState<PackageKind>("standard");
  const [run, setRun] = useState(() => mission("christmas", "easy", 0));
  const [result, setResult] = useState<FlightReport | null>(null);
  const [records, setRecords] = useState<FlightReport[]>([]);
  const [checkpoint, setCheckpoint] = useState(false);
  const [targets, setTargets] = useState(() => targetsFor(run));
  const [adventure, setAdventure] = useState(() => createAdventure(run));
  const story = useRef(adventure);
  const [profiles, setProfiles] = useState<{ list: Pilot[]; active: number }>({
    list: [],
    active: 0,
  });
  const account = useRef(profiles);
  const pilot = profiles.list[profiles.active];
  const [earned, setEarned] = useState("");
  const claimed = useRef({ homes: 0, chimneys: 0, quests: 0 });
  const changeProfiles = useCallback((list: Pilot[], active: number) => {
    const data = { list, active };
    account.current = data;
    setProfiles(data);
    saveLocal("pilots", data);
  }, []);
  const missionRef = useRef(run);
  const targetRef = useRef<readonly DeliveryTarget[]>(targets);
  const tileRef = useRef(0);
  const peak = useRef(0);
  const snapshot = useRef<{
    flight: FlightState;
    delivery: DeliveryState;
    peak: number;
    story: AdventureState;
    detour: -1 | 0 | 1;
  } | null>(null);
  const [subject, setSubject] = useState<"team" | "crew" | "deer" | "coach">(
    "team",
  );
  const orbit = useRef<{
    photoYaw: number;
    photoPitch: number;
    photoDistance: number;
    subject?: "team" | "crew" | "deer" | "coach";
  }>({ photoYaw: 0, photoPitch: 0.25, photoDistance: 32 });
  const controls = useRef({ prefs, view, photo, kind, detour });
  useEffect(() => {
    controls.current = { prefs, view, photo, kind, detour };
  }, [prefs, view, photo, kind, detour]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const saved = readLocal("pilots", { list: [] as Pilot[], active: 0 });
      if (saved?.list?.[saved.active]?.token)
        changeProfiles(saved.list, saved.active);
      else changeProfiles([newPilot("Snøpilot")], 0);
      const stored = readLocal("preferences", defaults);
      if (
        stored &&
        ["auto", "mobile", "medium", "high", "ultra"].includes(
          stored.quality,
        ) &&
        ["easy", "normal", "expert"].includes(stored.difficulty)
      )
        setPrefs({ ...defaults, ...stored, cinematic: false });
    });
    return () => cancelAnimationFrame(id);
  }, [changeProfiles]);
  function preference<K extends keyof typeof defaults>(
    key: K,
    value: (typeof defaults)[K],
  ) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    saveLocal("preferences", next);
  }
  const cycleView = useCallback(
    () =>
      setView(
        (v) =>
          (
            ({
              chase: "cockpit",
              cockpit: "side",
              side: "parcel",
              parcel: "chase",
            }) as const
          )[v],
      ),
    [],
  );
  const cycleKind = useCallback(
    () =>
      setKind(
        (k) =>
          PACKAGE_KINDS[(PACKAGE_KINDS.indexOf(k) + 1) % PACKAGE_KINDS.length],
      ),
    [],
  );
  const deliveryRef = useRef(createDelivery());
  const aimRef = useRef(createAim());
  const aimTargetRef = useRef(createAim());
  const aimDragRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    start: ReturnType<typeof createAim>;
  } | null>(null);
  const predictionRef = useRef<ThrowPrediction | null>(null);
  const chargeRef = useRef<{ started: number; pointerId?: number } | null>(
    null,
  );
  const throwQueueRef = useRef<number | null>(null);
  const completionReported = useRef(false);
  const [delivery, setDelivery] = useState(() => createDelivery());
  const [aimView, setAimView] = useState({
    prediction: null as ThrowPrediction | null,
    charge: 0,
  });
  const [flight, setFlight] = useState(createFlight),
    [sound, setSound] = useState(false),
    [dialog, setDialog] = useState<Dialog>(null);
  const [map, setMap] = useState(false),
    [snow, setSnow] = useState(true),
    [gentleOverride, setGentle] = useState<boolean | null>(null),
    [notice, setNotice] = useState("");
  const [timeMode, setTimeMode] = useState<TimeMode>("auto"),
    [weatherMode, setWeatherMode] = useState<WeatherMode>("auto");
  const prefersGentle = useSyncExternalStore(
    motionSubscribe,
    motionSnapshot,
    () => false,
  );
  const gentle = gentleOverride ?? prefersGentle;
  const [fullscreen, setFullscreen] = useState(false),
    [audioError, setAudioError] = useState(false);
  const [sceneError, setSceneError] = useState("");
  const [cast, setCast] = useState<Cast | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    loadCast()
      .then((asset) => {
        if (active) setCast(() => asset);
      })
      .catch(() => {
        if (active)
          setSceneError(
            "Kunne ikke laste sleden og reinsdyrene. Sjekk forbindelsen og prøv igjen.",
          );
      });
    return () => {
      active = false;
    };
  }, [retry]);
  const showResults = flight.phase === "complete" && result !== null;
  const phase = flight.phase,
    ready = phase === "ready",
    flying = phase === "flying";
  useEffect(() => {
    callbackRef.current = onComplete;
  }, [onComplete]);
  useEffect(() => {
    optionsRef.current = { snow, gentle, timeMode, weatherMode };
  }, [snow, gentle, timeMode, weatherMode]);
  const commit = useCallback((state: FlightState) => {
    stateRef.current = state;
    setFlight(state);
  }, []);
  const clearInput = useCallback(() => {
    keys.current.clear();
    touch.current = { ...neutral };
    aimTargetRef.current = aimRef.current;
    aimDragRef.current = null;
    chargeRef.current = null;
    throwQueueRef.current = null;
  }, []);
  const resetDeliveries = useCallback(() => {
    deliveryRef.current = createDelivery();
    aimRef.current = createAim();
    aimTargetRef.current = aimRef.current;
    predictionRef.current = null;
    completionReported.current = false;
    setDelivery(deliveryRef.current);
    setAimView({ prediction: null, charge: 0 });
    setNotice("");
    setResult(null);
  }, []);
  const beginThrow = useCallback((pointerId?: number) => {
    if (
      (missionRef.current.mode === "precision" &&
        deliveryRef.current.thrown >= 15) ||
      stateRef.current.stage === "takeoff" ||
      stateRef.current.phase !== "flying" ||
      chargeRef.current ||
      deliveryRef.current.cooldown > 0 ||
      deliveryRef.current.inventory === 0
    )
      return;
    chargeRef.current = { started: stateRef.current.elapsed, pointerId };
  }, []);
  const releaseThrow = useCallback((pointerId?: number) => {
    const charge = chargeRef.current;
    if (!charge || charge.pointerId !== pointerId) return;
    chargeRef.current = null;
    if (stateRef.current.phase === "flying")
      throwQueueRef.current = chargePower(
        stateRef.current.elapsed - charge.started,
      );
  }, []);
  const pause = useCallback(() => {
    clearInput();
    commit(pauseFlight(stateRef.current));
  }, [commit, clearInput]);
  const resume = useCallback(() => {
    setPhoto(false);
    commit(resumeFlight(stateRef.current));
  }, [commit]);
  function launch(replay = false) {
    clearInput();
    setDetour(0);
    setMap(false);
    setDialog(null);
    setPhoto(false);
    setView("chase");
    setKind("standard");
    const chosen =
      seed !== undefined && Number.isFinite(seed)
        ? Math.trunc(seed)
        : routeSeed
          ? Number(routeSeed)
          : Math.floor(Math.random() * 999999);
    const nextRun = replay ? run : mission(mode, prefs.difficulty, chosen);
    const houses = targetsFor(nextRun);
    targetRef.current = houses;
    setTargets(houses);
    tileRef.current = 0;
    missionRef.current = nextRun;
    story.current = createAdventure(nextRun);
    setAdventure(story.current);
    claimed.current = { homes: 0, chimneys: 0, quests: 0 };
    setEarned("");
    setRun(nextRun);
    resetDeliveries();
    peak.current = 0;
    snapshot.current = null;
    setCheckpoint(false);
    const initial = startFlight(createFlight(), {
      ...nextRun,
      targets: houses,
      assist:
        nextRun.mode === "school" || (nextRun.mode !== "daily" && prefs.assist),
    });
    commit(initial);
    root.current?.focus();
  }
  function restore() {
    const snap = snapshot.current;
    if (!snap) return;
    clearInput();
    setDialog(null);
    setPhoto(false);
    setResult(null);
    completionReported.current = false;
    peak.current = snap.peak;
    story.current = snap.story;
    setAdventure(snap.story);
    setDetour(snap.detour);
    setEarned("");
    deliveryRef.current = snap.delivery;
    setDelivery(snap.delivery);
    commit({
      ...snap.flight,
      lives: run.difficulty === "easy" ? 5 : 3,
      cooldown: 3,
    });
    root.current?.focus();
  }
  const reset = useCallback(() => {
    clearInput();
    setDialog(null);
    resetDeliveries();
    setMap(false);
    setPhoto(false);
    setView("chase");
    const preview = mission("christmas", "easy", 0);
    story.current = createAdventure(preview);
    setAdventure(story.current);
    missionRef.current = preview;
    setRun(preview);
    targetRef.current = targetsFor(preview);
    setTargets([...targetRef.current]);
    tileRef.current = 0;
    commit(createFlight());
  }, [commit, clearInput, resetDeliveries]);
  const openDialog = (value: Dialog) => {
    if (stateRef.current.phase === "flying") pause();
    setDialog(value);
  };
  const toggleSound = async () => {
    if (sound) {
      soundRef.current?.disable();
      setSound(false);
      return;
    }
    try {
      soundRef.current ??= new SleighAudio();
      await soundRef.current.enable();
      setSound(true);
      setAudioError(false);
    } catch {
      setAudioError(true);
    }
  };
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.current?.requestFullscreen();
    } catch {
      setNotice("Fullskjerm er ikke tilgjengelig i denne visningen.");
    }
  };
  useEffect(() => {
    const change = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    const host = root.current;
    if (!host || !canvas.current || !cast) return;
    let scene: SleighScene;
    try {
      scene = new SleighScene(canvas.current, cast);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "3D-visningen kunne ikke starte.";
      const errorFrame = requestAnimationFrame(() => setSceneError(message));
      return () => cancelAnimationFrame(errorFrame);
    }
    const onLost = () => {
      clearInput();
      commit(pauseFlight(stateRef.current));
      setSceneError(
        "3D-visningen ble avbrutt. Venter på at grafikken skal bli klar igjen.",
      );
    };
    const onRestored = () => setSceneError(scene.error);
    const surface = canvas.current;
    surface.addEventListener("webglcontextlost", onLost);
    surface.addEventListener("webglcontextrestored", onRestored);
    const resize = new ResizeObserver(([entry]) =>
      scene.resize(entry.contentRect.width, entry.contentRect.height),
    );
    resize.observe(host);
    let padThrow = false;
    let frame = 0,
      last = 0,
      lastUI = 0,
      sceneTime = 0;
    const tick = (now: number) => {
      const config = controls.current,
        run = missionRef.current;
      const daily = run.mode === "daily",
        training = run.mode === "school";
      const assist = training || (!daily && config.prefs.assist);
      const slow =
        chargeRef.current &&
        stateRef.current.phase === "flying" &&
        config.prefs.slow &&
        !daily &&
        run.difficulty !== "expert";
      const dt =
        (slow ? 0.48 : 1) * (last ? Math.min((now - last) / 1000, 0.1) : 0);
      last = now;
      const state = stateRef.current,
        k = keys.current,
        t = touch.current;
      const input: FlightInput = {
        steer: Math.max(
          -1,
          Math.min(
            1,
            (k.has("arrowright") || k.has("d") ? 1 : 0) -
              (k.has("arrowleft") || k.has("a") ? 1 : 0) +
              t.steer,
          ),
        ),
        climb: Math.max(
          -1,
          Math.min(
            1,
            (k.has("arrowup") || k.has("w") ? 1 : 0) -
              (k.has("arrowdown") || k.has("s") ? 1 : 0) +
              t.climb,
          ),
        ),
        boost: k.has("shift") || t.boost,
        brake: k.has(" ") || t.brake,
      };
      const options = {
        ...optionsRef.current,
        deadline: run.seconds ?? undefined,
        progress: state.distance,
        x: state.x,
        elevation: state.altitude,
      };
      if (run.mode === "storm") options.weatherMode = "storm";
      if (daily) {
        options.weatherMode = "auto";
        options.timeMode = "auto";
      }
      const currentWeather = getEnvironment(state.elapsed, options);
      let pad: Gamepad | undefined;
      if (
        state.phase === "flying" &&
        host.contains(document.activeElement) &&
        navigator.getGamepads
      ) {
        try {
          pad = Array.from(navigator.getGamepads()).find(
            (p): p is Gamepad => !!p?.connected && p.mapping === "standard",
          );
        } catch {
          /* Embedded hosts may restrict access to controllers. */
        }
      }
      const sticks = pad ? gamepadInput(pad) : null;
      if (sticks) {
        input.steer += sticks.steer;
        input.climb += sticks.climb;
        input.boost ||= sticks.boost;
        input.brake ||= sticks.brake;
        if (sticks.throw && !padThrow) beginThrow(-1);
        if (!sticks.throw && padThrow) releaseThrow(-1);
      } else if (padThrow && chargeRef.current?.pointerId === -1)
        chargeRef.current = null;
      padThrow = !!sticks?.throw;
      if (config.prefs.invert) input.climb *= -1;
      let next = stepFlight(
        state,
        input,
        dt,
        {
          x: currentWeather.windX,
          z: currentWeather.windZ,
        },
        { ...run, targets: targetRef.current, assist, branch: config.detour },
      );
      if (next.phase === "flying" && run.seconds && next.elapsed >= run.seconds)
        next = finishFlight(next);
      peak.current = Math.max(peak.current, next.speed);
      const tile = Math.floor(
        (next.distance - LAUNCH_APPROACH) / WORLD_TILE_LENGTH,
      );
      if (
        (run.mode === "free" || run.mode === "endless") &&
        tileRef.current !== tile
      ) {
        tileRef.current = tile;
        const houses = targetsFor(run, tile);
        targetRef.current = houses;
        setTargets(houses);
      }
      const houses = targetRef.current;
      stateRef.current = next;
      const environment = getEnvironment(next.elapsed, options);
      const wind = {
        x: environment.windX,
        z: environment.windZ,
        storm: environment.snowfall > 0.75,
      };
      const previousDelivery = deliveryRef.current;
      const inFlight = previousDelivery.packages.some(
        (parcel) => !parcel.landed,
      );
      if (next.phase === "flying" || (next.phase === "complete" && inFlight)) {
        deliveryRef.current = stepDelivery(previousDelivery, wind, dt, houses);
      }
      if (next.phase === "flying") {
        const seconds = dt / (slow ? 0.48 : 1);
        aimTargetRef.current = keyboardAim(
          aimTargetRef.current,
          Number(k.has("l")) - Number(k.has("j")) + (sticks?.aimX ?? 0),
          Number(k.has("i")) - Number(k.has("k")) + (sticks?.aimY ?? 0),
          seconds * config.prefs.sensitivity,
        );
        aimRef.current = smoothAim(
          aimRef.current,
          aimTargetRef.current,
          seconds,
        );
      }
      const charge = chargeRef.current
        ? Math.min(
            1,
            Math.max(0, (next.elapsed - chargeRef.current.started) / 0.85),
          )
        : 0;
      const activeAim = {
        ...aimRef.current,
        power: 36 + charge * 22,
        kind: config.kind,
      };
      if (
        next.phase === "flying" &&
        next.stage !== "takeoff" &&
        !(run.mode === "precision" && previousDelivery.thrown >= 15)
      ) {
        const source = makeThrowSource(next, state, dt);
        const getAim = (power: number) => {
          const angle = worldThrowAim({ ...activeAim, power }, next.yaw);
          return training || (!daily && config.prefs.magnet)
            ? assistAim(source, angle, wind, houses)
            : angle;
        };
        if (throwQueueRef.current !== null) {
          deliveryRef.current = throwPackage(
            deliveryRef.current,
            source,
            getAim(throwQueueRef.current),
          );
          if (deliveryRef.current.thrown > previousDelivery.thrown)
            soundRef.current?.throwGift();
        }
        predictionRef.current = predictThrow(
          source,
          getAim(activeAim.power),
          wind,
          houses,
          undefined,
          deliveryRef.current,
        );
      } else predictionRef.current = null;
      throwQueueRef.current = null;
      const priorStory = story.current;
      if (next.phase === "flying" || next.phase === "complete") {
        story.current = stepAdventure(
          priorStory,
          next,
          deliveryRef.current,
          houses,
        );
        if (story.current.prompt && !priorStory.prompt) {
          clearInput();
          next = pauseFlight(next);
          stateRef.current = next;
          setMap(false);
        }
      }
      const episode = story.current;
      const voice = soundRef.current;
      voice?.setVoices(config.prefs.voices);
      voice?.setPaused(next.phase !== "flying" && !episode.prompt);
      if (episode.dialogue && episode.dialogue.id !== priorStory.dialogue?.id)
        voice?.speak(episode.dialogue.speaker, episode.dialogue.line);
      if (
        next.phase === "flying" &&
        !daily &&
        run.mode !== "endless" &&
        run.mode !== "free" &&
        Math.floor(next.distance / 3000) > Math.floor(state.distance / 3000) &&
        next.stage === "airborne"
      ) {
        snapshot.current = {
          flight: next,
          delivery: deliveryRef.current,
          peak: peak.current,
          story: episode,
          detour: config.detour,
        };
        setCheckpoint(true);
        setNotice("Hjelperen · «Vi klarte etappen! Her kan vi starte igjen.»");
      }
      const landing = deliveryRef.current.lastLanding;
      if (
        landing &&
        landing.packageId !== previousDelivery.lastLanding?.packageId
      ) {
        if (landing.awarded > 0)
          soundRef.current?.success(landing.chimney || landing.distance === 0);
        else soundRef.current?.miss();
        setNotice(
          landing.label +
            " · +" +
            landing.awarded +
            " poeng" +
            (landing.distance !== null
              ? " · " + landing.distance.toFixed(1).replace(".", ",") + " m"
              : ""),
        );
      }
      if (next.lives < state.lives) {
        soundRef.current?.impact();
        setNotice(
          (next.damageReason ?? "Uhell") + " · " + next.lives + " liv igjen",
        );
      } else if (next.stage !== state.stage && next.stage === "airborne")
        setNotice("Julius · «Vi flyr! Sikt på gullmerkene.»");
      else if (next.stage !== state.stage && next.stage === "landing")
        setNotice("Hjelperen · «Brems og senk sleden forsiktig!»");
      else if (next.exhausted && !state.exhausted)
        setNotice("Slipp fartsøkningen så reinsdyrene får hvile.");
      if (next.phase === "complete" && state.phase === "flying") clearInput();
      const settling = deliveryRef.current.packages.some(
        (parcel) => !parcel.landed,
      );
      if (
        next.phase === "complete" &&
        !settling &&
        !completionReported.current
      ) {
        completionReported.current = true;
        const summary = report(
          run,
          next,
          {
            ...deliveryRef.current,
            score: deliveryRef.current.score + episode.bonus,
          },
          peak.current,
          houses.length,
        );

        setResult(summary);
        const { list, active } = account.current;
        const current = list[active];
        if (current) {
          const previous = claimed.current;
          const updated = updatePilot(
            current,
            {
              ...summary,
              deliveredHouses: Math.max(
                0,
                summary.deliveredHouses - previous.homes,
              ),
              chimneys: Math.max(0, summary.chimneys - previous.chimneys),
            },
            Math.max(0, episode.completed - previous.quests),
          );
          claimed.current = {
            homes: summary.deliveredHouses,
            chimneys: summary.chimneys,
            quests: episode.completed,
          };
          setEarned(
            (["midnight", "aurora"] as const)
              .filter((k) => unlocked(updated, k) && !unlocked(current, k))
              .map((k) => finishes[k])
              .join(" · "),
          );
          changeProfiles(
            list.map((v, i) => (i === active ? updated : v)),
            active,
          );
        }
        if (run.mode !== "free") {
          const best = [
            ...readLocal<FlightReport[]>(
              "records." + current?.token + "." + run.key,
              [],
            ),
            summary,
          ]
            .sort((a, b) => b.points - a.points)
            .slice(0, 5);
          saveLocal("records." + current?.token + "." + run.key, best);
          setRecords(best);
        }
        callbackRef.current?.(summary);
      }
      if (
        next.phase === "flying" &&
        routeStopAt(next.distance) !== routeStopAt(state.distance)
      ) {
        const stop = routeStopAt(next.distance);
        setNotice(stop.name + " · " + stop.description);
      }
      if (state.phase !== "paused" && (state.phase !== "complete" || settling))
        sceneTime += dt;
      scene.draw(
        next,
        sceneTime,
        {
          ...options,
          ...orbit.current,
          livery:
            account.current.list[account.current.active]?.livery ?? "classic",
          speaking:
            episode.dialogue && !episode.prompt && !options.gentle ? 0.8 : 0,
          seed: run.seed,
          targets: houses,
          quality:
            config.prefs.quality === "auto" ? undefined : config.prefs.quality,
          view: config.photo ? "photo" : config.view,
          cargo: deliveryRef.current.inventory / deliveryRef.current.capacity,
          grounded:
            next.stage === "landed" ||
            (next.stage === "takeoff" && next.velocity[1] === 0),
          stamina: next.stamina,
        },
        {
          delivery: deliveryRef.current,
          prediction: predictionRef.current,
          aim: activeAim,
          charge,
        },
      );
      if (savePhoto.current && config.photo) {
        savePhoto.current = false;
        surface.toBlob((blob) => {
          if (!blob) return;
          const link = document.createElement("a");
          link.download = "Snøfall-" + run.seed + ".png";
          link.href = URL.createObjectURL(blob);
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        });
      }
      const label = targetLabel.current;
      if (label) {
        const predicted = predictionRef.current;
        const house =
          predicted && houses.find((h) => h.id === predicted.houseId);
        const position = house && scene.projectTarget(house);
        label.hidden =
          (config.view === "parcel" &&
            deliveryRef.current.packages.some((parcel) => !parcel.landed)) ||
          !position ||
          !house ||
          !predicted ||
          (predicted.distance ?? Infinity) > 65;
        if (position && house && predicted) {
          label.style.transform =
            "translate(" +
            position.x +
            "px," +
            position.y +
            "px) translate(-50%,-100%)";
          const range = Math.round(
            Math.hypot(house.x - next.x, house.distance - next.distance),
          );
          label.textContent =
            (predicted.chimney
              ? "Pipe · "
              : deliveryRef.current.houseScores[house.id]?.distance <= 10
                ? "Levert · "
                : "") +
            range +
            " m · +" +
            predicted.pointsValue;
        }
      }
      voice?.setSurface(
        next.stage === "landed" ||
          (next.stage === "takeoff" && next.velocity[1] === 0),
      );
      soundRef.current?.setRegion(
        ROUTE_STOPS.indexOf(routeStopAt(next.distance)),
      );
      soundRef.current?.setMusic(config.prefs.music);
      soundRef.current?.setFlight(
        next.heading,
        next.pitch,
        environment.night,
        environment.snowfall,
      );
      soundRef.current?.setWeather(environment.windX);
      soundRef.current?.setSpeed(next.phase === "flying" ? next.speed : 0);
      if (now - lastUI > 80 || next.phase !== state.phase) {
        setAdventure(episode);
        setFlight({ ...next });
        setDelivery(deliveryRef.current);
        setAimView({ prediction: predictionRef.current, charge });
        lastUI = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      scene.dispose();
      surface.removeEventListener("webglcontextlost", onLost);
      surface.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [clearInput, commit, beginThrow, releaseThrow, changeProfiles, cast]);
  useEffect(() => () => soundRef.current?.dispose(), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const controlled = [
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
      "w",
      "a",
      "s",
      "d",
      "shift",
      " ",
      "i",
      "j",
      "k",
      "l",
      "e",
    ];
    const down = (event: KeyboardEvent) => {
      if (!root.current?.contains(document.activeElement) || sceneError) return;
      if (
        story.current.prompt ||
        (event.target instanceof HTMLInputElement && event.key !== "Escape")
      )
        return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (photo && (key === "escape" || key === "p")) {
        setPhoto(false);
        return;
      }
      if ((key === "escape" || key === "p") && !event.repeat) {
        event.preventDefault();
        if (dialog) {
          setDialog(null);
          return;
        }
        if (stateRef.current.phase === "flying") pause();
        else if (stateRef.current.phase === "paused") resume();
        return;
      }
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return;
      if (!event.repeat && stateRef.current.phase === "flying") {
        if (key === "c") cycleView();
        if (key === "q") cycleKind();
        if (key === "f") {
          pause();
          orbit.current = { photoYaw: 0, photoPitch: 0.25, photoDistance: 32 };
          setSubject("team");
          setPhoto(true);
        }
        if (key === "h")
          setPrefs((old) => ({ ...old, cinematic: !old.cinematic }));
      }
      if (controlled.includes(key) && stateRef.current.phase === "flying") {
        if (key === " " && event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        keys.current.add(key);
        if (key === "e" && !event.repeat) beginThrow();
      }
    };
    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      keys.current.delete(key);
      if (key === "e") releaseThrow();
    };
    const blur = () => {
      clearInput();
      if (stateRef.current.phase === "flying") pause();
    };
    const visibility = () => {
      if (document.hidden) blur();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [
    pause,
    resume,
    clearInput,
    dialog,
    sceneError,
    beginThrow,
    releaseThrow,
    photo,
    cycleKind,
    cycleView,
  ]);
  // Keep focus inside overlays and restore it to the simulator when they close.
  const dialogBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (adventure.prompt) return;
    if (!dialog && phase !== "paused" && !showResults && !sceneError) return;
    const simulator = root.current;
    const previous = document.activeElement as HTMLElement | null;
    const box = dialogBox.current;
    const primary = box?.querySelector<HTMLButtonElement>(
      showResults ? ".sl-launch" : "button:not(:disabled)",
    );
    (primary ?? box)?.focus({ preventScroll: true });
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !box) return;
      const controls = box.querySelectorAll<HTMLElement>(
        "button:enabled,input:enabled,select:enabled",
      );
      if (controls.length === 0) {
        event.preventDefault();
        return;
      }
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      if (stateRef.current.phase === "flying") simulator?.focus();
      else if (previous?.isConnected) previous.focus();
      else simulator?.focus();
    };
  }, [dialog, phase, sceneError, showResults, photo, adventure.prompt]);
  const touchButton = (
    label: string,
    axis: "steer" | "climb" | "boost" | "brake",
    value: number | boolean,
    content: React.ReactNode,
  ) => (
    <button
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        Object.assign(touch.current, { [axis]: value });
      }}
      onPointerUp={() =>
        Object.assign(touch.current, {
          [axis]: typeof value === "boolean" ? false : 0,
        })
      }
      onPointerCancel={() =>
        Object.assign(touch.current, {
          [axis]: typeof value === "boolean" ? false : 0,
        })
      }
    >
      {content}
    </button>
  );
  const unlimited = run.mode === "free" || run.mode === "endless";
  const routePercent = Math.max(
    0,
    Math.min(100, (flight.distance / run.routeLength) * 100),
  );
  const environment = getEnvironment(flight.elapsed, {
    deadline: run.seconds ?? undefined,
    progress: flight.distance,
    x: flight.x,
    elevation: flight.altitude,
    timeMode: run.mode === "daily" ? "auto" : timeMode,
    weatherMode:
      run.mode === "storm"
        ? "storm"
        : run.mode === "daily"
          ? "auto"
          : weatherMode,
  });
  const routeStop = routeStopAt(flight.distance);
  const courseDelta =
    Math.atan2(
      valleyCenter(LAUNCH_APPROACH - flight.distance - 180) +
        (flight.stage === "airborne" ? detour * 58 : 0) -
        flight.x,
      180,
    ) - flight.yaw;
  const courseCue =
    courseDelta > 0.14
      ? "Dalen svinger mot høyre →"
      : courseDelta < -0.14
        ? "← Dalen svinger mot venstre"
        : "Følg dalens svinger";
  const cue =
    flight.stage === "takeoff"
      ? "Hold ↑ / W for å lette"
      : flight.stage === "landing"
        ? "Brems · land under 145 km/t og 5 m/s ned"
        : run.mode === "school"
          ? delivery.thrown === 0
            ? "Sikt med musen. Hold og slipp E."
            : delivery.deliveries
              ? "Følg dalen til landingsplassen"
              : "Treff innen 10 m fra et hus"
          : run.mode === "free"
            ? "Utforsk fritt · avslutt i pausemenyen"
            : courseCue;
  const remaining =
    run.seconds === null ? null : Math.max(0, run.seconds - flight.elapsed);
  const missionLabel =
    modes[run.mode][0] +
    (run.goal ? " · " + delivery.deliveries + "/" + run.goal + " hus" : "");
  const inventory =
    delivery.reload > 0
      ? "Lader " + delivery.reload.toFixed(1) + " s"
      : run.mode === "precision"
        ? 15 - delivery.thrown + " kast igjen"
        : delivery.inventory + "/" + delivery.capacity + " gaver";
  const forecast = getEnvironment(flight.elapsed + 20, {
    weatherMode:
      run.mode === "storm"
        ? "storm"
        : run.mode === "daily"
          ? "auto"
          : weatherMode,
    progress: flight.distance + (flight.speed / 3.6) * 20,
    x: flight.x,
    elevation: flight.altitude,
  });
  const routeKm = (run.routeLength / 1000).toLocaleString("nb-NO", {
    maximumFractionDigits: 1,
  });
  return (
    <main
      className={`sl-simulator sl-third-person ${photo ? "sl-photo" : ""} ${prefs.highContrast ? "sl-contrast" : ""} ${prefs.cinematic && flying ? "sl-cinema" : ""} ${className} ${ready ? "is-ready" : "is-active"} ${gentle ? "sl-gentle" : ""}`}
      ref={root}
      tabIndex={-1}
      aria-label="Julius sin sledesimulator"
      onPointerMove={(event) => {
        if (
          event.pointerType !== "mouse" ||
          stateRef.current.phase !== "flying" ||
          dialog ||
          map ||
          sceneError
        )
          return;
        if (
          (event.target as HTMLElement).closest(
            "button,select,input,.sl-overlay,.sl-map",
          )
        )
          return;
        const bounds = event.currentTarget.getBoundingClientRect();
        aimTargetRef.current = pointerAim(
          0.5 +
            ((event.clientX - bounds.left) / bounds.width - 0.5) *
              prefs.sensitivity,
          0.5 +
            ((event.clientY - bounds.top) / bounds.height - 0.5) *
              prefs.sensitivity,
        );
      }}
      onPointerDown={(event) => {
        if (
          event.pointerType !== "mouse" ||
          event.button !== 0 ||
          dialog ||
          map ||
          sceneError ||
          stateRef.current.phase !== "flying"
        )
          return;
        if (
          (event.target as HTMLElement).closest(
            "button,select,input,.sl-overlay,.sl-map",
          )
        )
          return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        beginThrow(event.pointerId);
      }}
      onPointerUp={(event) => releaseThrow(event.pointerId)}
      onPointerCancel={() => {
        chargeRef.current = null;
      }}
    >
      <canvas
        ref={canvas}
        className="sl-scene"
        aria-label="En tredimensjonal Snøfall-dal med Julius og hjelperen hans i en treslede trukket av tre animerte reinsdyr."
        role="img"
      />
      <div className="sl-shade" />
      {flying && environment.snowfall > 0.45 && (
        <div
          aria-hidden="true"
          className="sl-frost"
          style={{ opacity: (environment.snowfall - 0.45) * 0.75 }}
        />
      )}
      <div
        hidden
        ref={targetLabel}
        className="sl-target-label"
        aria-hidden="true"
      />
      {sceneError && (
        <div className="sl-overlay">
          <div
            className="sl-dialog"
            ref={dialogBox}
            tabIndex={-1}
            role="alertdialog"
            aria-modal="true"
            aria-label="3D-visningen er avbrutt"
          >
            <span className="sl-eyebrow">3D-VISNINGEN</span>
            <h2>Et lite teknisk pusterom.</h2>
            <p>{sceneError}</p>
            {!cast && (
              <button
                className="sl-launch"
                onClick={() => {
                  setSceneError("");
                  setRetry((n) => n + 1);
                }}
              >
                Prøv igjen
              </button>
            )}
            <p>
              Kontroller at WebGL og maskinvareakselerasjon er tilgjengelig i
              nettleseren.
            </p>
          </div>
        </div>
      )}
      {flying && (
        <div className="sl-flight-tools">
          <button
            onClick={() => {
              cycleKind();
              root.current?.focus();
            }}
            title="Bytt gave (Q)"
          >
            Q · {PACKAGE_LABELS[kind]}
          </button>
          <button
            onClick={() => {
              cycleView();
              root.current?.focus();
            }}
            title="Bytt kamera (C)"
          >
            C · {views[view]}
          </button>
          <button
            onClick={() => {
              pause();
              orbit.current = {
                photoYaw: 0,
                photoPitch: 0.25,
                photoDistance: 32,
              };
              setSubject("team");
              setPhoto(true);
            }}
            aria-label="Fotomodus"
          >
            Foto
          </button>
          <button
            onClick={() => {
              preference("cinematic", !prefs.cinematic);
              root.current?.focus();
            }}
          >
            {prefs.cinematic ? "Vis instrumenter" : "Skjul"}
          </button>
        </div>
      )}
      <header className="sl-header">
        <button
          className="sl-brand"
          onClick={reset}
          aria-label="Snøfall – tilbake til start"
        >
          <Icon name="snow" size={29} />
          <span>
            SNØFALL<span>EN MAGISK REISE</span>
          </span>
        </button>
        <div className="sl-header-center">
          <span className="sl-status-dot" />
          SLEDEVERKSTEDET <span className="sl-header-slash">/</span> SIMULATOR
          01
        </div>
        <div className="sl-header-tools">
          {ready && (
            <button
              className="sl-pilot-open"
              onClick={() => openDialog("career")}
              title={pilot?.name}
            >
              ✦ Min slede
            </button>
          )}
          <button
            className="sl-icon-button"
            onClick={toggleSound}
            aria-label={sound ? "Slå av lyd" : "Slå på lyd"}
            aria-pressed={sound}
          >
            <Icon name={sound ? "sound" : "muted"} />
          </button>
          <span className="sl-tool-divider" />
          <button
            className="sl-icon-button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Avslutt fullskjerm" : "Åpne fullskjerm"}
          >
            <Icon name="expand" />
          </button>
        </div>
      </header>
      <div
        className="sl-weather"
        aria-label={`${environment.periodLabel}, klokken ${environment.clock}, ${environment.weatherLabel}, ${environment.temperature} grader`}
      >
        <Icon
          name={
            environment.snowfall > 0.25
              ? "snow"
              : environment.night > 0.5
                ? "moon"
                : "sun"
          }
          size={30}
        />
        <div>
          <strong>{environment.temperature}°</strong>
          <span>
            {environment.clock} · {environment.periodLabel.toUpperCase()}
          </span>
          <small className="sl-weather-detail">
            {environment.weatherLabel.toUpperCase()}
            {environment.aurora > 0.25 ? " · NORDLYS" : ""}
            {flying && forecast.weatherLabel !== environment.weatherLabel
              ? " → " + forecast.weatherLabel.toUpperCase()
              : ""}
          </small>
        </div>
      </div>
      {ready && (
        <section className="sl-intro" aria-labelledby="sl-title">
          <div className="sl-eyebrow">
            <span /> JULIUS SIN SLEDESIMULATOR
          </div>
          <h1 id="sl-title">
            Det er noe
            <br />
            magisk <em>i lufta.</em>
          </h1>
          <p>{modes[mode][1]}</p>
          <div className="sl-pickers">
            <label>
              Flytur
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
              >
                {Object.entries(modes).map(([key, [title]]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vanskelighetsgrad
              <select
                disabled={mode === "school" || mode === "daily"}
                value={
                  mode === "school"
                    ? "easy"
                    : mode === "daily"
                      ? "normal"
                      : prefs.difficulty
                }
                onChange={(e) => {
                  const difficulty = e.target.value as typeof prefs.difficulty;
                  const next = {
                    ...prefs,
                    difficulty,
                    assist: difficulty === "easy",
                    magnet: difficulty === "easy",
                    slow: difficulty === "easy",
                  };
                  setPrefs(next);
                  saveLocal("preferences", next);
                }}
              >
                <option value="easy">Lett</option>
                <option value="normal">Normal</option>
                <option value="expert">Ekspert</option>
              </select>
            </label>
          </div>
          <button
            className="sl-launch"
            disabled={!cast}
            onClick={() => {
              launch();
              root.current?.focus();
            }}
          >
            <Icon name="sled" size={24} />
            <span>{cast ? "La eventyret begynne" : "Gjør sleden klar …"}</span>
            <Icon name="arrow" size={22} />
          </button>
          <div className="sl-start-note">
            <span className="sl-status-dot" />{" "}
            {mode === "daily"
              ? "DAGENS RUTE · UTEN HJELP"
              : mode === "school"
                ? "2,4 KM · ETT HUS · AUTOMATISK LANDING"
                : mode === "precision"
                  ? "4 KM · 15 KAST · TRE HUS"
                  : mode === "free"
                    ? "FRI FLYGING · INGEN TIDSGRENSE"
                    : mode === "endless"
                      ? "FLY SÅ LANGT DU KAN"
                      : (prefs.difficulty === "easy"
                          ? "5"
                          : prefs.difficulty === "normal"
                            ? "12"
                            : "24") + " HUS · 18 KM"}
          </div>
          <div className="sl-briefing">
            <div className="sl-portrait">
              <JuliusPortrait />
            </div>
            <div>
              <span>ET LITE RÅD FRA JULIUS</span>
              <blockquote>
                «En god gave fortjener
                <br /> en myk landing.»
              </blockquote>
            </div>
          </div>
        </section>
      )}
      {!ready && (
        <>
          <Instruments
            flight={flight}
            delivery={delivery}
            targets={targets}
            wind={{ x: environment.windX, z: environment.windZ }}
            mission={missionLabel}
            remaining={remaining}
            inventory={inventory}
            combo={delivery.combo}
            cue={cue}
          />
          <div className="sl-flight-status">
            <div>
              <span className="sl-eyebrow">GAVEPOENG</span>
              <strong>
                {(delivery.score + adventure.bonus).toLocaleString("nb-NO")}
                <small>poeng</small>
              </strong>
            </div>
            <div>
              <span className="sl-eyebrow">HUS MED GAVER</span>
              <strong>
                {delivery.deliveries}
                <small>{unlimited ? "levert" : "/ " + targets.length}</small>
              </strong>
            </div>
            <div>
              <span className="sl-eyebrow">SLEDENS TILSTAND</span>
              <span
                className="sl-lives"
                aria-label={
                  run.mode === "free" ? "Ubegrenset liv" : `${flight.lives} liv`
                }
              >
                {run.mode === "free"
                  ? "∞"
                  : Array.from(
                      { length: run.difficulty === "easy" ? 5 : 3 },
                      (_, i) => i,
                    ).map((i) => (
                      <Icon
                        name="sled"
                        key={i}
                        size={run.difficulty === "easy" ? 17 : 25}
                        className={i < flight.lives ? "" : "is-lost"}
                      />
                    ))}
              </span>
            </div>
          </div>
          {flying && (
            <button
              className="sl-pause sl-icon-button"
              onClick={pause}
              aria-label="Sett flyturen på pause"
            >
              <Icon name="pause" />
            </button>
          )}
          {flying && (
            <div className="sl-delivery-aim" aria-label="Kastesikte">
              <span className="sl-eyebrow">
                {delivery.reload > 0
                  ? inventory
                  : delivery.cooldown > 0
                    ? "KLARGJØR GAVE"
                    : "FORVENTET LANDING"}
              </span>
              <strong>
                {aimView.prediction?.distance == null
                  ? flight.stage === "takeoff"
                    ? "Trekk opp for å lette"
                    : "Ingen kast igjen"
                  : aimView.prediction.distance < 0.5
                    ? "Rett på huset"
                    : `${Math.round(aimView.prediction.distance)} m fra huset`}
              </strong>
              <span>
                {aimView.prediction?.pointsValue
                  ? `${aimView.prediction.pointsValue} mulige poeng`
                  : "Sirkelen viser hvor pakken lander"}
              </span>
              <div
                className="sl-charge"
                role="meter"
                aria-label="Kastestyrke"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(aimView.charge * 100)}
              >
                <i style={{ width: `${aimView.charge * 100}%` }} />
              </div>
              <small>
                {aimView.charge > 0
                  ? "SLIPP FOR Å KASTE"
                  : "SIKT MED MUS / I J K L · HOLD OG SLIPP E / MUSEKNAPP"}
              </small>
            </div>
          )}
          {phase === "complete" && !showResults && (
            <div className="sl-settling" role="status">
              De siste gavene er fortsatt i lufta …
            </div>
          )}
          {flying && (
            <div className="sl-touch-controls" aria-label="Berøringskontroller">
              <div className="sl-dpad">
                {touchButton("Fly høyere", "climb", 1, "↑")}
                {touchButton("Styr til venstre", "steer", -1, "←")}
                {touchButton("Fly lavere", "climb", -1, "↓")}
                {touchButton("Styr til høyre", "steer", 1, "→")}
              </div>
              <div className="sl-touch-delivery">
                <button
                  className="sl-aim-pad"
                  aria-label="Dra for å sikte med pakken"
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    aimDragRef.current = {
                      pointerId: event.pointerId,
                      x: event.clientX,
                      y: event.clientY,
                      start: { ...aimTargetRef.current },
                    };
                  }}
                  onPointerMove={(event) => {
                    const drag = aimDragRef.current;
                    if (
                      !drag ||
                      drag.pointerId !== event.pointerId ||
                      !event.currentTarget.hasPointerCapture(event.pointerId)
                    )
                      return;
                    const bounds = event.currentTarget.getBoundingClientRect();
                    aimTargetRef.current = dragAim(
                      drag.start,
                      ((event.clientX - drag.x) / bounds.width) *
                        prefs.sensitivity,
                      ((event.clientY - drag.y) / bounds.height) *
                        prefs.sensitivity,
                    );
                  }}
                  onPointerUp={() => {
                    aimDragRef.current = null;
                  }}
                  onPointerCancel={() => {
                    aimDragRef.current = null;
                  }}
                >
                  ⌖<small>DRA · SIKT</small>
                </button>
                <button
                  className="sl-throw-button"
                  aria-label="Hold og slipp for å kaste en gave"
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    beginThrow(event.pointerId);
                  }}
                  onPointerUp={(event) => releaseThrow(event.pointerId)}
                  onPointerCancel={() => {
                    chargeRef.current = null;
                  }}
                  onClick={(event) => {
                    if (
                      event.detail === 0 &&
                      stateRef.current.phase === "flying"
                    )
                      throwQueueRef.current = 36;
                  }}
                >
                  {aimView.charge > 0 ? "SLIPP!" : "HOLD · KAST"}
                </button>
                <div className="sl-touch-speed">
                  {touchButton("Brems", "brake", true, "BREMS")}
                  {touchButton("Øk farten", "boost", true, "FART +")}
                </div>
              </div>
            </div>
          )}
        </>
      )}
      <div className="sl-location">
        <span className="sl-location-mark">✦</span>
        <div>
          <span>DU ER HER</span>
          <strong>{routeStop.name}</strong>
        </div>
        <button
          onClick={() => setMap(!map)}
          aria-expanded={map}
          aria-label="Vis flyruten"
        >
          <Icon name="compass" size={18} />
        </button>
      </div>
      {map && (
        <aside className="sl-map">
          <div className="sl-map-header">
            <span>EN LANG REISE GJENNOM SNØFALL</span>
            <button
              className="sl-icon-button"
              onClick={() => setMap(false)}
              aria-label="Lukk flyruten"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <h3>Gaver til hele dalen.</h3>
          {flying && run.mode !== "daily" && run.mode !== "free" && (
            <div className="sl-actions" aria-label="Velg flytrasé">
              {([-1, 0, 1] as const).map((side) => (
                <button
                  key={side}
                  aria-pressed={side === detour}
                  onClick={() => {
                    setDetour(side);
                    setMap(false);
                    root.current?.focus();
                  }}
                >
                  {["Vestlia", "Elva", "Østlia"][side + 1]}
                </button>
              ))}
            </div>
          )}
          <ol>
            {ROUTE_STOPS.filter((stop) => stop.distance < run.routeLength).map(
              (stop, i) => (
                <li
                  key={stop.distance}
                  className={
                    flight.distance >= stop.distance ? "is-visited" : ""
                  }
                >
                  <span>
                    {i === ROUTE_STOPS.length - 1 ? (
                      <Icon name="snow" size={13} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <div>
                    {stop.name}
                    <small>{stop.description.toUpperCase()}</small>
                  </div>
                </li>
              ),
            )}
          </ol>
          <p>
            {unlimited
              ? "Åpen rute"
              : routeKm + " km · " + targets.length + " hus"}{" "}
            · Rute {run.seed}
          </p>
        </aside>
      )}
      <div className="sl-bottom">
        <div className="sl-wood-rail">
          <i />
          <i />
          <i />
          <i />
          <span>JULIUS · SNØFALL</span>
        </div>
        <div className="sl-cockpit">
          <div className="sl-cockpit-left">
            <div className="sl-ready-light">
              <span className="sl-status-dot" />
              <span>
                {flying
                  ? "ALLE SYSTEMER KLARE"
                  : phase === "paused"
                    ? "SIMULATOR PÅ PAUSE"
                    : phase === "complete"
                      ? "GAVENE LANDER"
                      : "KLAR FOR AVREISE"}
              </span>
            </div>
            <div className="sl-reindeer-status">
              <Icon name="check" size={13} /> TRE REINSDYR. ETT EVENTYR.
            </div>
            <button
              className="sl-text-button"
              onClick={() => openDialog("help")}
            >
              <Icon name="help" size={15} /> Slik flyr du{" "}
              <Icon name="chevron" size={13} />
            </button>
          </div>
          <div className="sl-instruments">
            <Gauge label="FART" value={flight.speed} max={400} unit="km/t" />
            <div className="sl-compass">
              <div className="sl-compass-face">
                <span>N</span>
                <i
                  style={{
                    transform: `rotate(${(flight.yaw * 180) / Math.PI}deg)`,
                  }}
                />
                <small>SNØFALL</small>
              </div>
            </div>
            <Gauge
              label="HØYDE"
              value={flight.altitude}
              max={FLIGHT_CEILING}
              unit="m"
            />
          </div>
          <div className="sl-cockpit-right">
            <div className="sl-route-label">
              <span>{unlimited ? "FLØYET" : "HJEM TIL SNØFALL"}</span>
              <span>
                {((unlimited ? flight.travelled : flight.distance) / 1000)
                  .toFixed(1)
                  .replace(".", ",")}{" "}
                <small>{unlimited ? "KM" : "/ " + routeKm + " KM"}</small>
              </span>
            </div>
            <div className="sl-progress">
              <span style={{ width: `${routePercent}%` }} />
              <Icon name="snow" size={14} />
            </div>
            <div className="sl-bottom-links">
              <span>{views[view].toUpperCase()}</span>
              <button
                className="sl-icon-button"
                aria-label="Innstillinger"
                onClick={() => openDialog("settings")}
              >
                <Icon name="settings" size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>
      {ready && (
        <div className="sl-key-hint">
          <kbd>W</kbd>
          <span>eller</span>
          <kbd>↑</kbd>
          <span>Trekk opp for å lette.</span>
        </div>
      )}
      {flying && (
        <div className="sl-key-hint">
          <kbd>W A S D</kbd>
          <span>styr</span>
          <kbd>SHIFT</kbd>
          <span>fart</span>
          <kbd>MELLOMROM</kbd>
          <span>brems</span>
          <kbd>I J K L</kbd>
          <span>sikt</span>
          <kbd>E</kbd>
          <span>hold · kast</span>
          <kbd>P</kbd>
          <span>pause</span>
        </div>
      )}
      <div
        className={`sl-notice ${notice && phase !== "complete" ? "is-visible" : ""}`}
        role="status"
      >
        {notice}
      </div>
      {audioError && (
        <div className="sl-audio-error" role="status">
          Lyd kunne ikke startes. Prøv lydknappen igjen.
        </div>
      )}
      {photo && (
        <div
          className="sl-photo-tools"
          ref={dialogBox}
          role="dialog"
          aria-label="Fotomodus"
        >
          <button onClick={() => setPhoto(false)}>Tilbake</button>
          <button
            onClick={() => {
              savePhoto.current = true;
            }}
          >
            Lagre bilde
          </button>
          <select
            aria-label="Fotomotiv"
            value={subject}
            onChange={(e) => {
              const focus = e.target.value as typeof subject;
              setSubject(focus);
              orbit.current = {
                subject: focus,
                photoYaw:
                  focus === "crew"
                    ? 3.14
                    : focus === "deer"
                      ? 2.48
                      : focus === "coach"
                        ? 0.65
                        : 0,
                photoPitch: focus === "crew" ? 0.32 : 0.19,
                photoDistance:
                  (focus === "team"
                    ? 32
                    : focus === "crew"
                      ? 5.1
                      : focus === "deer"
                        ? 15
                        : 17) * (window.innerWidth < 650 ? 1.95 : 1),
              };
            }}
          >
            <option value="team">Hele spannet</option>
            <option value="crew">Julius og hjelperen</option>
            <option value="deer">Reinsdyr</option>
            <option value="coach">Sleden</option>
          </select>
          <label key={"angle" + subject}>
            Vinkel
            <input
              type="range"
              min="-3.14"
              max="3.14"
              step=".01"
              defaultValue={
                subject === "crew"
                  ? 3.14
                  : subject === "deer"
                    ? 2.48
                    : subject === "coach"
                      ? 0.65
                      : 0
              }
              onChange={(e) =>
                (orbit.current.photoYaw = Number(e.target.value))
              }
            />
          </label>
          <label key={"height" + subject}>
            Høyde
            <input
              type="range"
              min="-.2"
              max="1.3"
              step=".01"
              defaultValue={
                subject === "crew" ? 0.32 : subject === "team" ? 0.25 : 0.19
              }
              onChange={(e) =>
                (orbit.current.photoPitch = Number(e.target.value))
              }
            />
          </label>
          <label key={"distance" + subject}>
            Avstand
            <input
              type="range"
              min={subject === "team" ? 10 : 3}
              step=".1"
              max="120"
              defaultValue={
                subject === "team"
                  ? 32
                  : (subject === "crew" ? 5.1 : subject === "deer" ? 15 : 17) *
                    (window.innerWidth < 650 ? 1.95 : 1)
              }
              onChange={(e) =>
                (orbit.current.photoDistance = Number(e.target.value))
              }
            />
          </label>
        </div>
      )}
      {(flying || adventure.prompt) && !sceneError && (
        <Adventure
          state={adventure}
          onChoose={(index) => {
            const updated = chooseAdventure(
              story.current,
              index,
              stateRef.current,
              deliveryRef.current,
            );
            story.current = updated;
            setAdventure(updated);
            setDetour(updated.branch ?? 0);
            if (updated.dialogue)
              soundRef.current?.speak(
                updated.dialogue.speaker,
                updated.dialogue.line,
              );
            resume();
            root.current?.focus();
          }}
        />
      )}
      {phase === "paused" &&
        !adventure.prompt &&
        !photo &&
        !dialog &&
        !sceneError && (
          <div
            className="sl-overlay"
            ref={dialogBox}
            role="dialog"
            aria-modal="true"
            aria-label="Flyturen er på pause"
          >
            <section
              className="sl-dialog sl-pause-dialog"
              aria-label="Flyturen er på pause"
            >
              <Icon name="snow" size={33} />
              <span className="sl-eyebrow">SNØFALL VENTER PÅ DEG</span>
              <h2>Et lite pusterom.</h2>
              <p>
                Reinsdyrene tar en velfortjent pause.
                <br />
                Vi fortsetter når du er klar.
              </p>
              <button
                className="sl-launch"
                onClick={() => {
                  resume();
                  root.current?.focus();
                }}
              >
                <Icon name="play" />
                <span>Fortsett reisen</span>
                <Icon name="arrow" />
              </button>
              <div className="sl-actions">
                <button
                  onClick={() => {
                    orbit.current = {
                      photoYaw: 0,
                      photoPitch: 0.25,
                      photoDistance: 32,
                    };
                    setSubject("team");
                    setPhoto(true);
                  }}
                >
                  Fotomodus
                </button>
                <button onClick={() => setDialog("settings")}>
                  Innstillinger
                </button>
                {unlimited && (
                  <button
                    onClick={() => commit(finishFlight(stateRef.current))}
                  >
                    Avslutt turen
                  </button>
                )}
              </div>
              <button className="sl-text-button" onClick={reset}>
                Tilbake til verkstedet
              </button>
            </section>
          </div>
        )}
      {showResults && !sceneError && (
        <div
          className="sl-overlay"
          ref={dialogBox}
          role="dialog"
          aria-modal="true"
          aria-label="Flyturen er ferdig"
        >
          <section
            className="sl-dialog sl-pause-dialog"
            aria-label="Flyturen er ferdig"
          >
            <Icon
              name={flight.outcome === "arrived" ? "star" : "sled"}
              size={36}
            />
            <span className="sl-eyebrow">
              {flight.outcome === "arrived"
                ? result.timedOut
                  ? "TIDEN ER UTE"
                  : unlimited
                    ? "FLYLOGG"
                    : "VELKOMMEN HJEM"
                : "VI PRØVER IGJEN"}
            </span>
            <h2>
              {result.timedOut
                ? "Klokken slo tolv"
                : unlimited
                  ? "Turen er over"
                  : result.success
                    ? "God jul, sledefører!"
                    : result.landed
                      ? "Trygt hjemme"
                      : "Prøv en gang til"}
            </h2>
            <p>
              {result.rank} · {result.deliveredHouses} hus fikk gaver fra{" "}
              {result.packagesThrown} kast.
              <br />
              {run.goal > 0 &&
                (result.success
                  ? "Oppdraget er fullført."
                  : "Målet var " + run.goal + " hus og en trygg landing.")}
            </p>
            <div className="sl-result-score">
              {result.points.toLocaleString("nb-NO")} <span>gavepoeng</span>
            </div>
            <div className="sl-report">
              <span>Treff {result.accuracy}%</span>
              <span>Beste serie {result.bestCombo}</span>
              <span>Pipekast {result.chimneys}</span>
              <span>Bom {result.misses}</span>
              <span>
                Snittavstand {result.averageDistance?.toFixed(1) ?? "–"} m
              </span>
              <span>
                {unlimited
                  ? "Utforsket"
                  : "Ubesøkte hus " +
                    (result.totalHouses - result.deliveredHouses)}
              </span>
              <span>Toppfart {result.topSpeed} km/t</span>
              <span>Landing +{result.bonus}</span>
              <span>{(flight.travelled / 1000).toFixed(1)} km</span>
              <span>{Math.round(result.elapsed)} sekunder</span>
            </div>
            {run.mode !== "free" && (
              <p>
                Beste turer på denne enheten
                <br />
                {records.map((r) => r.points).join(" · ")}
              </p>
            )}
            <p>
              {adventure.completed} sideoppdrag · +{adventure.bonus} poeng ·
              Rute {run.seed}
            </p>
            {earned && <p>Ny slede i verkstedet · {earned}</p>}
            {pilot && run.mode !== "free" && (
              <Board pilot={pilot} board={run.key} result={result} />
            )}
            {checkpoint && !result.arrived && (
              <button className="sl-launch" onClick={restore}>
                Fortsett fra siste etappe
              </button>
            )}
            <button
              className="sl-launch"
              onClick={() => {
                launch(true);
                root.current?.focus();
              }}
            >
              <Icon name="sled" />
              <span>Fly en gang til</span>
              <Icon name="arrow" />
            </button>
            <button className="sl-text-button" onClick={reset}>
              <Icon name="back" size={16} /> Tilbake til verkstedet
            </button>
          </section>
        </div>
      )}
      {dialog && !sceneError && (
        <div
          className="sl-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialog(null);
          }}
        >
          <div
            className="sl-dialog"
            ref={dialogBox}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sl-dialog-title"
          >
            <button
              className="sl-dialog-close sl-icon-button"
              aria-label="Lukk"
              onClick={() => setDialog(null)}
            >
              <Icon name="close" />
            </button>
            <span className="sl-eyebrow">FRA JULIUS SITT VERKSTED</span>
            <h2 id="sl-dialog-title">
              {dialog === "career"
                ? "Flygeboka"
                : dialog === "help"
                  ? "Alle kan lære å fly."
                  : "Gjør reisen til din."}
            </h2>
            {dialog === "career" ? (
              <Career
                pilots={profiles.list}
                active={profiles.active}
                change={changeProfiles}
                board={
                  mode === "free"
                    ? null
                    : mission(mode, prefs.difficulty, 0).key
                }
              />
            ) : dialog === "help" ? (
              <>
                <p>
                  Kast gaver til husene med gullmerke. Den buede siktelinjen
                  viser hvor pakken vil lande. Treff huset for 1000 poeng; nærme
                  landinger gir også poeng. Innenfor 10 meter får huset en gave
                  og merket blir grønt. Bare det beste kastet til hvert hus
                  teller.
                </p>
                <p>
                  A/D lener sleden inn i svingen. Slipp for å rette opp
                  krengningen; motstyr for å endre kurs tilbake. Fart, vind og
                  tyngde påvirker flyturen. Hold god høyde over terreng og
                  hustak. Åpne kartet for å velge vestlia, elva eller østlia. Se
                  etter skjulte gullgaver ved skogkanten.
                </p>
                <p>
                  Q bytter gave. Tunge pakker tåler vind, skjøre må lande uten
                  sprett, magiske svever og ekspress gir bonus før tre sekunder.
                  Treff pipa for 2 000 poeng. Fem og ti leveringer på rad gir
                  høyere poeng.
                </p>
                <p>
                  C bytter kamera, F åpner fotomodus og H skjuler instrumentene.
                  Med håndkontroller styrer du med venstre spak, sikter med
                  høyre, kaster med A og bruker avtrekkerne for fart og brems.
                </p>
                <div className="sl-controls-list">
                  <div>
                    <span>
                      <kbd>W A S D</kbd> / <kbd>↑ ← ↓ →</kbd>
                    </span>
                    <span>Sving med krengning og endre stigning</span>
                  </div>
                  <div>
                    <kbd>MUS</kbd> / <kbd>I J K L</kbd>
                    <span>Sikt til siden og opp eller ned</span>
                  </div>
                  <div>
                    <kbd>E</kbd> / <kbd>MUSEKNAPP</kbd>
                    <span>Hold for mer kraft, slipp for å kaste</span>
                  </div>
                  <div>
                    <kbd>SHIFT</kbd>
                    <span>Gi reinsdyrene litt ekstra fart</span>
                  </div>
                  <div>
                    <kbd>MELLOMROM</kbd>
                    <span>Senk farten</span>
                  </div>
                  <div>
                    <kbd>P</kbd> / <kbd>ESC</kbd>
                    <span>Ta en pause</span>
                  </div>
                </div>
                <p className="sl-small-copy">
                  Pakken arver sledens fart og påvirkes av tyngdekraft og vind.
                  Brems før huset for mer tid til å sikte. På mobil drar du i
                  siktefeltet og holder og slipper kasteknappen. Hold deg over
                  tretoppene og innenfor dalen. Når sekken er tom, fyller
                  hjelperen den igjen.
                </p>
                <button
                  className="sl-launch"
                  onClick={() => {
                    setDialog(null);
                    if (stateRef.current.phase === "paused") {
                      resume();
                      root.current?.focus();
                    }
                  }}
                >
                  <span>Det høres magisk ut</span>
                  <Icon name="check" />
                </button>
              </>
            ) : (
              <>
                <p>
                  Litt roligere bevegelser, eller mer vintermagi?
                  <br />
                  Finn stemningen som passer deg.
                </p>
                <label className="sl-setting sl-select-setting">
                  <strong>Grafikk</strong>
                  <select
                    value={prefs.quality}
                    onChange={(e) =>
                      preference(
                        "quality",
                        e.target.value as typeof prefs.quality,
                      )
                    }
                  >
                    <option value="auto">Automatisk</option>
                    <option value="mobile">Mobil</option>
                    <option value="medium">Middels</option>
                    <option value="high">Høy</option>
                    <option value="ultra">Ultra</option>
                  </select>
                </label>
                {ready && seed === undefined && mode !== "daily" && (
                  <label className="sl-setting">
                    <strong>Rutenummer</strong>
                    <input
                      inputMode="numeric"
                      placeholder="Tilfeldig"
                      maxLength={8}
                      value={routeSeed}
                      onChange={(e) =>
                        setSeed(e.target.value.replace(/[^0-9]/g, ""))
                      }
                    />
                  </label>
                )}
                {(
                  [
                    "assist",
                    "magnet",
                    "slow",
                    "music",
                    "voices",
                    "invert",
                    "highContrast",
                  ] as const
                ).map((key) => (
                  <label key={key} className="sl-setting">
                    <strong>
                      {
                        {
                          assist: "Flyhjelp",
                          magnet: "Siktehjelp",
                          slow: "Sakte film ved kast",
                          music: "Musikk med lyd",
                          voices: "Norske stemmer",
                          invert: "Omvendt høydekontroll",
                          highContrast: "Høy kontrast",
                        }[key]
                      }
                    </strong>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={prefs[key]}
                      disabled={
                        mode === "daily" &&
                        ["assist", "magnet", "slow"].includes(key)
                      }
                      onChange={(e) => preference(key, e.target.checked)}
                    />
                  </label>
                ))}
                <label className="sl-setting">
                  <strong>Siktefølsomhet</strong>
                  <input
                    type="range"
                    min=".4"
                    max="1.6"
                    step=".1"
                    value={prefs.sensitivity}
                    onChange={(e) =>
                      preference("sensitivity", Number(e.target.value))
                    }
                  />
                </label>
                <label className="sl-setting sl-select-setting">
                  <span>
                    <strong>Tid på døgnet</strong>
                    <small>Se solen gå ned og nordlyset komme frem</small>
                  </span>
                  <select
                    disabled={mode === "daily"}
                    value={mode === "daily" ? "auto" : timeMode}
                    onChange={(e) => setTimeMode(e.target.value as TimeMode)}
                    aria-label="Tid på døgnet"
                  >
                    <option value="auto">Dag og natt</option>
                    <option value="day">Dag</option>
                    <option value="night">Natt</option>
                  </select>
                </label>
                <label className="sl-setting sl-select-setting">
                  <span>
                    <strong>Vær</strong>
                    <small>Skiftende vintervær gjennom dalen</small>
                  </span>
                  <select
                    disabled={mode === "daily" || mode === "storm"}
                    value={
                      mode === "daily"
                        ? "auto"
                        : mode === "storm"
                          ? "storm"
                          : weatherMode
                    }
                    onChange={(e) =>
                      setWeatherMode(e.target.value as WeatherMode)
                    }
                    aria-label="Vær"
                  >
                    <option value="auto">Skiftende vær</option>
                    <option value="clear">Klart</option>
                    <option value="snow">Snøvær</option>
                    <option value="storm">Snøbyger</option>
                  </select>
                </label>
                <label className="sl-setting">
                  <span>
                    <strong>Rolige bevegelser</strong>
                    <small>Reduserer sledens krenging og vugging</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={gentle}
                    onChange={(e) => setGentle(e.target.checked)}
                  />
                </label>
                <label className="sl-setting">
                  <span>
                    <strong>Vis snøfnugg</strong>
                    <small>Snø og vind følger været på reisen</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={snow}
                    onChange={(e) => setSnow(e.target.checked)}
                  />
                </label>
                <label className="sl-setting">
                  <span>
                    <strong>Lyden av Snøfall</strong>
                    <small>Vind og myke sledebjeller</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={sound}
                    onChange={toggleSound}
                  />
                </label>
                <p className="sl-small-copy">
                  Flyhjelp, grafikk og kontrollvalg huskes på denne enheten.
                </p>
                <button className="sl-launch" onClick={() => setDialog(null)}>
                  <span>Tilbake til sleden</span>
                  <Icon name="arrow" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <span className="sl-sr-only" aria-live="polite">
        {showResults
          ? `Flytur ferdig. ${result.points} gavepoeng. ${delivery.deliveries} hus fikk gaver.`
          : phase === "paused"
            ? "Flyturen er på pause."
            : phase === "flying"
              ? "Flyturen har begynt. Bruk piltastene eller W A S D."
              : ""}
      </span>
    </main>
  );
}
