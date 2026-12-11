export type Speaker = "Julius" | "Hjelperen";

/** Prefer installed Bokmål voices. The system can expose the list asynchronously. */
export function norwegianVoice(
  voices: SpeechSynthesisVoice[],
  speaker: Speaker,
) {
  const norwegian = voices.filter((v) => /^(nb|nn|no)(-|_|$)/i.test(v.lang));
  norwegian.sort((a, b) => Number(b.localService) - Number(a.localService));
  const installed = norwegian.filter((v) => v.localService);
  const candidates = installed.length ? installed : norwegian;
  return candidates[speaker === "Julius" ? 0 : 1] ?? candidates[0];
}

/** Speech is separate from the Web Audio graph, so it must also respond to pause and mute. */
export class Narrator {
  private current: SpeechSynthesisUtterance | null = null;
  private duck: (active: boolean) => void;
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  constructor(duck: (active: boolean) => void) {
    this.duck = duck;
  }

  speak(speaker: Speaker, line: string) {
    if (
      !line.trim() ||
      typeof window === "undefined" ||
      !window.speechSynthesis ||
      typeof SpeechSynthesisUtterance === "undefined"
    )
      return;
    const synth = window.speechSynthesis;
    if (this.current?.text === line) return;
    this.stop();
    // Do not interrupt unrelated narration belonging to the embedding page.
    if (synth.speaking || synth.pending) return;
    const utterance = new SpeechSynthesisUtterance(line);
    const available = synth.getVoices();
    const voice = norwegianVoice(available, speaker);
    if (available.length && !voice) return;
    utterance.lang = voice?.lang ?? "nb-NO";
    if (voice) utterance.voice = voice;
    utterance.pitch = speaker === "Julius" ? 0.76 : 1.09;
    utterance.rate = speaker === "Julius" ? 0.88 : 1.02;
    utterance.volume = 0.78;
    this.current = utterance;
    const finish = () => {
      if (this.current !== utterance) return;
      this.current = null;
      if (this.watchdog) clearTimeout(this.watchdog);
      this.watchdog = null;
      this.duck(false);
    };
    utterance.onstart = () => {
      if (this.current === utterance) this.duck(true);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    this.watchdog = setTimeout(
      () => this.stop(),
      Math.max(12000, line.length * 170),
    );
    try {
      synth.speak(utterance);
    } catch {
      finish();
    }
  }
  stop() {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = null;
    if (!this.current) return;
    this.current = null;
    this.duck(false);
    window.speechSynthesis.cancel();
  }
}
