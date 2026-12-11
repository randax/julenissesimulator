import test from "node:test";
import assert from "node:assert/strict";
import { scoreStep, SCORE_LENGTH } from "./score.ts";
import { Narrator, norwegianVoice } from "./voices.ts";

test("six arrangements have distinct instrument patterns and playable note envelopes", () => {
  const patterns = new Set<string>();
  for (let region = 0; region < 6; region++) {
    const arrangement = [];
    for (let i = 0; i < SCORE_LENGTH; i++) {
      const { notes, duration } = scoreStep(i, region, 0, 0, 0);
      assert.ok(duration > 0.29 && duration < 0.5);
      for (const note of notes) {
        assert.ok(note.key >= 24 && note.key <= 100);
        assert.ok(note.volume > 0 && note.beats > 0);
      }
      arrangement.push(notes.map((n) => n.instrument).join("-"));
    }
    patterns.add(arrangement.join("/"));
  }
  assert.equal(patterns.size, 6);
  assert.ok(
    scoreStep(0, 0, 0, 1, 1).duration < scoreStep(0, 0, 0, 0, 0).duration,
  );
});

test("speech picks Norwegian voices, preferring installed voices and preserving fallback", () => {
  const voice = (name: string, lang: string, localService: boolean) =>
    ({ name, lang, localService }) as SpeechSynthesisVoice;
  const a = voice("A", "nb-NO", true),
    b = voice("B", "no_NO", true),
    c = voice("C", "nn-NO", false);
  assert.equal(norwegianVoice([c, a, b], "Julius"), a);
  assert.equal(norwegianVoice([c, a, b], "Hjelperen"), b);
  assert.equal(norwegianVoice([a], "Hjelperen"), a);
  assert.equal(
    norwegianVoice([voice("D", "en-US", true)], "Julius"),
    undefined,
  );
});

test("narration rolls back music ducking on cancellation and ignores stale utterance callbacks", () => {
  const levels: boolean[] = [];
  const spoken: SpeechSynthesisUtterance[] = [];
  let cancelled = 0;
  const speechSynthesis = {
    getVoices: () => [],
    speaking: false,
    pending: false,
    speak: (v: SpeechSynthesisUtterance) => {
      spoken.push(v);
      v.onstart?.(new Event("start") as SpeechSynthesisEvent);
    },
    cancel: () => {
      cancelled++;
    },
  };
  const narrator = new Narrator((v) => levels.push(v));
  const original = Object.getOwnPropertyDescriptors(globalThis);
  Object.defineProperties(globalThis, {
    window: { value: { speechSynthesis }, configurable: true },
    SpeechSynthesisUtterance: {
      value: class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
      configurable: true,
    },
  });
  try {
    narrator.speak("Julius", "God jul!");
    narrator.speak("Julius", "God jul!");
    assert.equal(spoken.length, 1);
    narrator.speak("Hjelperen", "Vi er klare!");
    assert.equal(cancelled, 1);
    assert.ok(spoken[0].pitch < spoken[1].pitch);
    assert.equal(spoken[1].lang, "nb-NO");
    spoken[0].onend?.(new Event("end") as SpeechSynthesisEvent);
    assert.deepEqual(levels, [true, false, true]);
    narrator.stop();
    assert.deepEqual(levels, [true, false, true, false]);
    assert.equal(cancelled, 2);
    speechSynthesis.speaking = true;
    narrator.speak("Julius", "Nå flyr vi!");
    narrator.stop();
    assert.equal(cancelled, 2);
  } finally {
    narrator.stop();
    for (const key of ["window", "SpeechSynthesisUtterance"] as const) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
