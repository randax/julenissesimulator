import { Orchestra, SCORE_LENGTH, scoreStep } from "./score.ts";
import { Narrator, type Speaker } from "./voices.ts";

const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12);
const unit = (n: number) =>
  Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;

/** All nodes are local to one simulator and created only after a user gesture. */
export class SleighAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private wind: GainNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private active = false;
  private paused = false;
  private musicEnabled = true;
  private weatherWind = 0;
  private speed = 0;
  private night = 0;
  private snowfall = 0;
  private strain = 0;
  private beat = 0;
  private orchestra: Orchestra | null = null;
  private voicesEnabled = true;
  private speaking = false;
  private grounded = false;
  private nextHooves = 0;
  private nextBreath = 0;
  private nextTower = 0;
  private bank = 0;
  private airPan: StereoPannerNode | null = null;
  private narrator = new Narrator((active) => {
    this.speaking = active;
    this.mixMusic();
  });

  private mixMusic() {
    if (this.context)
      this.music?.gain.setTargetAtTime(
        this.musicEnabled ? (this.speaking ? 0.23 : 1) : 0,
        this.context.currentTime,
        0.085,
      );
  }
  setVoices(enabled: boolean) {
    this.voicesEnabled = enabled;
    if (!enabled) this.narrator.stop();
  }
  speak(speaker: Speaker, line: string) {
    if (this.active && !this.paused && this.voicesEnabled)
      this.narrator.speak(speaker, line);
  }
  setSurface(grounded: boolean) {
    if (grounded && !this.grounded && this.speed > 0.08) {
      this.rustle(2250, 190, 0.9, 0.56);
      this.tone(115, 0.14, 0.38, 0, "triangle", 48);
    }
    this.grounded = grounded;
  }
  private region = 0;
  setRegion(index: number) {
    if (this.region === index) return;
    this.region = index;
    this.beat = 0;
    if (index > 0) this.bell(330 + index * 55, 0.18);
  }
  miss() {
    this.tone(330, 0.09, 0.4, 0, "triangle", 196);
  }

  private nextBeat = 0;
  private nextJingle = 0;
  private nextCreak = 0;

  async enable() {
    if (!this.context) {
      const ctx = new AudioContext();
      this.context = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -16;
      limiter.ratio.value = 5;
      this.master.connect(limiter).connect(ctx.destination);
      this.music = ctx.createGain();
      this.music.gain.value = this.musicEnabled ? 1 : 0;
      this.music.connect(this.master);
      this.orchestra = new Orchestra(ctx, this.music);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      this.airFilter = ctx.createBiquadFilter();
      this.airFilter.type = "lowpass";
      this.airFilter.frequency.value = 420;
      this.wind = ctx.createGain();
      this.wind.gain.value = 0.08;
      this.airPan = ctx.createStereoPanner();
      source
        .connect(this.airFilter)
        .connect(this.wind)
        .connect(this.airPan)
        .connect(this.master);
      source.start();
    }
    const ctx = this.context;
    await ctx.resume();
    if (this.context !== ctx) return;
    this.active = true;
    this.master?.gain.setTargetAtTime(
      this.paused ? 0 : 0.22,
      ctx.currentTime,
      0.035,
    );
    this.nextBeat = this.nextJingle = ctx.currentTime + 0.05;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 80);
  }

  setPaused(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) this.narrator.stop();
    if (this.context && this.active) {
      const now = this.context.currentTime;
      this.master?.gain.setTargetAtTime(paused ? 0 : 0.22, now, 0.04);
      this.nextBeat = this.nextJingle = now + 0.05;
    }
  }

  setMusic(enabled: boolean) {
    if (enabled === this.musicEnabled) return;
    this.musicEnabled = enabled;
    this.mixMusic();
  }

  setWeather(wind: number) {
    this.weatherWind = unit(Math.abs(wind) / 16);
  }

  setSpeed(speed: number) {
    this.speed = unit(speed / 340);
  }

  setFlight(bank: number, pitch: number, night: number, snowfall: number) {
    this.bank = Number.isFinite(bank) ? Math.max(-1, Math.min(1, bank)) : 0;
    this.strain = unit(Math.abs(bank) * 1.7 + Math.abs(pitch) * 2.5);
    this.night = unit(night);
    this.snowfall = unit(snowfall);
  }

  private tone(
    hz: number,
    volume: number,
    duration: number,
    delay = 0,
    wave: OscillatorType = "sine",
    endHz = hz,
    instrumental = false,
    attack = 0.008,
  ) {
    const ctx = this.context,
      output = instrumental ? this.music : this.master;
    if (!ctx || !output || !this.active || this.paused) return;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator(),
      gain = ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(hz, start);
    if (endHz !== hz)
      oscillator.frequency.exponentialRampToValueAtTime(
        endHz,
        start + duration,
      );
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(output);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  private rustle(from: number, to: number, duration: number, volume: number) {
    const ctx = this.context;
    if (!ctx || !this.master || !this.noise || !this.active || this.paused)
      return;
    const start = ctx.currentTime;
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    source.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + duration * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start, Math.random());
    source.stop(start + duration);
  }

  private schedule() {
    const ctx = this.context;
    if (!ctx || !this.active || this.paused) return;
    const now = ctx.currentTime;
    this.wind?.gain.setTargetAtTime(
      0.06 + this.speed * 0.42 + this.weatherWind * 0.17,
      now,
      0.2,
    );
    this.airFilter?.frequency.setTargetAtTime(
      260 + this.speed * 590 + this.snowfall * 320,
      now,
      0.25,
    );
    this.airPan?.pan.setTargetAtTime(-this.bank * 0.65, now, 0.18);
    if (this.speed > 0.04 && this.grounded && now >= this.nextHooves) {
      this.rustle(1700, 380, 0.19, 0.24);
      this.tone(117, 0.11, 0.125, 0, "triangle", 58);
      this.tone(99, 0.09, 0.11, 0.072, "triangle", 46);
      this.nextHooves = now + Math.max(0.18, 0.42 - this.speed * 0.35);
    }
    if (this.speed > 0.1 && now >= this.nextBreath) {
      this.rustle(760, 310, 0.52, 0.11 + this.strain * 0.08);
      this.nextBreath = now + 2.8 - this.speed * 1.7 + Math.random() * 0.22;
    }
    if (
      (this.region === 4 || this.region === 0) &&
      now >= this.nextTower &&
      this.speed > 0.12
    ) {
      this.bell(293.66, 0.082);
      this.tone(438, 0.036, 3, 0.1, "sine", 438, false, 0.08);
      this.nextTower = now + 19;
    }
    if (now >= this.nextJingle && this.speed > 0.08) {
      this.bell(960 + Math.random() * 275, 0.04 + this.strain * 0.02);
      this.tone(1640 + Math.random() * 190, 0.017, 0.26, 0.086);
      this.nextJingle = now + 1.45 - 0.93 * this.speed + 0.08 * Math.random();
    }
    if (this.strain > 0.24 && now >= this.nextCreak) {
      this.tone(165, 0.045 * this.strain, 0.27, 0, "triangle", 96);
      this.rustle(900, 220, 0.29, 0.13 * this.strain);
      this.nextCreak = now + 0.65 + Math.random() * 1.15;
    }
    if (!this.musicEnabled || now + 0.14 < this.nextBeat) return;
    // Schedule ahead on the audio clock, avoiding bursts after a background tab stall.
    const start = Math.max(now, this.nextBeat),
      delay = start - now;
    const event = scoreStep(
      this.beat,
      this.region,
      this.night,
      this.snowfall,
      this.speed,
    );
    for (const note of event.notes)
      this.orchestra?.play(note, start, event.duration);
    if (this.snowfall > 0.65 && this.beat % 6 === 0) {
      this.tone(84, 0.11, 0.58, delay, "sine", 41, true);
    }
    this.nextBeat = start + event.duration;
    this.beat = (this.beat + 1) % SCORE_LENGTH;
  }

  bell(hz = 1320, volume = 0.16) {
    for (const ratio of [1, 2.76, 4.1])
      this.tone(hz * ratio, volume / (ratio * 2), 1.28);
  }

  throwGift() {
    this.rustle(420, 2900, 0.32, 0.48);
    this.tone(205, 0.07, 0.19, 0, "triangle", 95);
  }

  impact() {
    this.rustle(1200, 110, 0.6, 0.89);
    this.tone(135, 0.31, 0.38, 0, "triangle", 39);
    this.tone(235, 0.085, 0.32, 0.08, "triangle", 79);
  }

  success(perfect = false) {
    const notes = perfect ? [74, 78, 81, 86] : [74, 81];
    notes.forEach((key, i) => {
      const hz = frequency(key);
      this.tone(hz, 0.14, 1.2, i * 0.105);
      this.tone(hz * 2.76, 0.032, 0.63, i * 0.105);
    });
  }

  disable() {
    this.active = false;
    this.narrator.stop();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.context && this.context.state !== "closed")
      void this.context.suspend().catch(() => {});
  }

  dispose() {
    this.disable();
    if (this.context && this.context.state !== "closed")
      void this.context.close().catch(() => {});
    this.orchestra = this.airPan = null;
    this.context =
      this.master =
      this.music =
      this.wind =
      this.airFilter =
      this.noise =
        null;
  }
}
