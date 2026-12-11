/** Original 16-bar waltz. Notes are MIDI keys, dynamics use a 0–1 scale. */
export type Instrument =
  "cello" | "viola" | "flute" | "horn" | "harp" | "chime";
export type ScoreNote = {
  instrument: Instrument;
  key: number;
  volume: number;
  beats: number;
  delay: number;
};

const harmony = [
  [50, 57, 62, 66],
  [47, 54, 59, 62],
  [43, 50, 59, 62],
  [45, 52, 57, 64],
  [42, 49, 57, 62],
  [43, 50, 59, 64],
  [45, 52, 61, 67],
  [50, 57, 62, 66],
  [47, 54, 62, 66],
  [43, 50, 59, 62],
  [50, 57, 61, 66],
  [45, 52, 61, 64],
  [40, 47, 55, 59],
  [43, 50, 59, 62],
  [45, 52, 61, 67],
  [50, 57, 62, 66],
];

const theme = [
  [74, 0, 76, 78, 81, 0],
  [83, 81, 78, 76, 74, 0],
  [71, 0, 74, 78, 79, 0],
  [81, 0, 76, 73, 69, 0],
  [74, 78, 81, 85, 86, 0],
  [83, 81, 79, 76, 74, 0],
  [73, 76, 79, 81, 73, 0],
  [74, 0, 0, 69, 0, 0],
  [71, 0, 74, 78, 83, 0],
  [83, 81, 79, 78, 74, 0],
  [81, 0, 0, 78, 76, 73],
  [76, 0, 0, 0, 73, 69],
  [67, 0, 71, 74, 76, 0],
  [79, 78, 76, 74, 71, 0],
  [69, 73, 76, 79, 81, 0],
  [78, 0, 74, 0, 0, 0],
];

// Each valley has a lead voice, chord voicing, pacing and accompaniment pattern.
const regions = [
  { lead: "flute", shift: 0, pace: 1, harp: [0, 2, 4], bells: true },
  { lead: "viola", shift: 5, pace: 1.09, harp: [0, 3, 5], bells: false },
  { lead: "horn", shift: -2, pace: 0.94, harp: [0, 4], bells: false },
  { lead: "harp", shift: 3, pace: 1.12, harp: [0, 1, 2, 3, 4, 5], bells: true },
  { lead: "chime", shift: 7, pace: 0.93, harp: [0, 2, 3, 4], bells: true },
  {
    lead: "flute",
    shift: 0,
    pace: 1.02,
    harp: [0, 1, 2, 3, 4, 5],
    bells: true,
  },
] as const;
export const SCORE_LENGTH = theme.length * 6;

export function scoreStep(
  index: number,
  region: number,
  night: number,
  snow: number,
  speed: number,
) {
  const part = regions[region] ?? regions[0];
  const bar = Math.floor(index / 6) % theme.length,
    beat = index % 6;
  const chord = harmony[bar],
    tune = theme[bar];
  const duration =
    (0.364 + night * 0.042 - snow * 0.037 - speed * 0.038) * part.pace;
  const notes: ScoreNote[] = [];
  const play = (
    instrument: Instrument,
    key: number,
    volume: number,
    beats: number,
    delay = 0,
  ) => {
    notes.push({ instrument, key: key + part.shift, volume, beats, delay });
  };
  if (beat === 0) {
    play("cello", chord[0] - 12, 0.082, 6.8);
    play("viola", chord[2], 0.036, 6.5, 0.03);
    play("viola", chord[3], 0.029, 6.6, 0.08);
    if (region === 2 || region === 5 || snow > 0.66)
      play("horn", chord[1], 0.044, 5.5, 0.04);
    if (part.bells && bar % 2 === 0)
      play("chime", chord[3] + 12, 0.028 + night * 0.012, 5);
  }
  if ((part.harp as readonly number[]).includes(beat)) {
    play(
      "harp",
      chord[[0, 1, 2, 3, 2, 1][beat]] + (beat % 2 ? 12 : 0),
      0.046,
      2.15,
      0.035,
    );
  }
  if (tune[beat]) {
    let length = 1;
    while (beat + length < 6 && !tune[beat + length]) length++;
    play(
      part.lead,
      tune[beat] - (part.lead === "horn" || part.lead === "viola" ? 12 : 0),
      0.081,
      length + 0.55,
    );
    if (region === 5) play("horn", tune[beat] - 12, 0.038, length + 0.8, 0.04);
    else if (region === 4 && beat % 2 === 0)
      play("flute", tune[beat] - 12, 0.038, length + 0.4, 0.09);
  }
  if (snow > 0.55 && (beat === 0 || beat === 3))
    play("cello", chord[0] - 12, 0.043 * snow, 0.68, 0.04);
  return { duration, notes };
}

/** Partial amplitudes model warm bowed bass, breathy woodwind and round brass. */
const voices: Record<
  Instrument,
  { partials: number[]; pan: number; attack: number; sustain: number }
> = {
  cello: {
    partials: [1, 0.72, 0.56, 0.37, 0.22, 0.13, 0.1, 0.08, 0.03],
    pan: -0.29,
    attack: 0.13,
    sustain: 0.61,
  },
  viola: {
    partials: [1, 0.57, 0.31, 0.35, 0.21, 0.15, 0.09, 0.08, 0.05, 0.026],
    pan: 0.36,
    attack: 0.18,
    sustain: 0.7,
  },
  flute: {
    partials: [1, 0.17, 0.06, 0.035, 0.01],
    pan: -0.13,
    attack: 0.052,
    sustain: 0.63,
  },
  horn: {
    partials: [1, 0.68, 0.36, 0.23, 0.12, 0.05, 0.03],
    pan: 0.18,
    attack: 0.09,
    sustain: 0.54,
  },
  harp: {
    partials: [1, 0.44, 0.18, 0.09, 0.06, 0.02],
    pan: -0.46,
    attack: 0.006,
    sustain: 0.14,
  },
  chime: {
    partials: [1, 0.08, 0.02, 0.23, 0.02, 0.035],
    pan: 0.47,
    attack: 0.004,
    sustain: 0.19,
  },
};

export class Orchestra {
  private waves = new Map<Instrument, PeriodicWave>();
  private sections = new Map<Instrument, AudioNode>();
  private ctx: AudioContext;
  constructor(ctx: AudioContext, output: GainNode) {
    this.ctx = ctx;
    const room = ctx.createConvolver();
    const tail = ctx.createBuffer(
      2,
      Math.floor(ctx.sampleRate * 1.45),
      ctx.sampleRate,
    );
    for (let side = 0; side < 2; side++) {
      const data = tail.getChannelData(side);
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate;
        data[i] = t < 0.028 ? 0 : (Math.random() * 2 - 1) * Math.exp(-4.2 * t);
      }
    }
    room.buffer = tail;
    const wet = ctx.createGain();
    wet.gain.value = 0.23;
    room.connect(wet).connect(output);
    for (const key of Object.keys(voices) as Instrument[]) {
      const section = voices[key];
      const imag = new Float32Array([0, ...section.partials]);
      this.waves.set(
        key,
        ctx.createPeriodicWave(new Float32Array(imag.length), imag),
      );
      const pan = ctx.createStereoPanner();
      pan.pan.value = section.pan;
      pan.connect(output);
      pan.connect(room);
      this.sections.set(key, pan);
    }
  }

  play(note: ScoreNote, now: number, beat: number) {
    const ctx = this.ctx,
      section = voices[note.instrument];
    const hz = 440 * 2 ** ((note.key - 69) / 12);
    const start = now + beat * note.delay,
      length = note.beats * beat;
    const attack = Math.min(section.attack, length * 0.26);
    const gain = ctx.createGain();
    gain.connect(this.sections.get(note.instrument)!);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(note.volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(
      note.volume * section.sustain,
      start + length * 0.67,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.waves.get(note.instrument)!);
    osc.frequency.value = hz;
    if (section.sustain > 0.5) {
      for (let t = 0; t < length; t += 0.04) {
        osc.detune.linearRampToValueAtTime(
          Math.sin(t * 30 + note.key) * Math.min(4, t * 16),
          start + t,
        );
      }
    }
    osc.connect(gain);
    osc.start(start);
    osc.stop(start + length);
  }
}
