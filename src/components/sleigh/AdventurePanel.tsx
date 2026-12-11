"use client";

import { useEffect, useId, useRef } from "react";
import { JuliusPortrait } from "./icons";
import type { AdventureState } from "./adventure";
import "./adventure.css";

export interface AdventureProps {
  state: AdventureState;
  onChoose: (choice: 0 | 1) => void;
}

export function Adventure({ state, onChoose }: AdventureProps) {
  const title = useId(),
    description = useId();
  const first = useRef<HTMLButtonElement>(null),
    second = useRef<HTMLButtonElement>(null);
  const { prompt, dialogue, goal } = state;
  useEffect(() => {
    if (prompt) first.current?.focus({ preventScroll: true });
  }, [prompt]);
  if (prompt) {
    return (
      <div className="sl-overlay sl-story-overlay">
        <section
          className="sl-dialog sl-story-letter"
          role="dialog"
          aria-modal="true"
          aria-labelledby={title}
          aria-describedby={description}
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              event.preventDefault();
              (event.target === first.current
                ? second
                : first
              ).current?.focus();
            }
            if (event.key === "Escape" || event.key.toLowerCase() === "p")
              event.stopPropagation();
          }}
        >
          <div className="sl-story-heading">
            {prompt.speaker === "Julius" ? (
              <div className="sl-portrait" aria-hidden="true">
                <JuliusPortrait />
              </div>
            ) : (
              <svg
                aria-hidden="true"
                width="48"
                height="44"
                viewBox="0 0 48 44"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <g transform="rotate(-8 24 22)">
                  <rect x="3" y="8" width="42" height="29" rx="2" />
                  <path d="m4 10 20 15 20-15M4 36l15-15m25 15L29 21" />
                  <circle cx="24" cy="24" r="6" fill="#8b452e" />
                  <path d="m24 20 1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
                </g>
              </svg>
            )}
            <span>
              <small>
                JULEBREV FRA {prompt.place.toLocaleUpperCase("nb-NO")}
              </small>
              <h2 id={title}>{prompt.speaker}</h2>
            </span>
          </div>
          <p id={description}>«{prompt.line}»</p>
          {prompt.choices.map((option, i) => (
            <button
              type="button"
              key={option.name}
              ref={i === 0 ? first : second}
              onClick={() => onChoose(i === 0 ? 0 : 1)}
            >
              <span>
                <strong>{option.name}</strong>
                <small>{option.detail}</small>
              </span>
              <b>+{option.reward}</b>
            </button>
          ))}
        </section>
      </div>
    );
  }
  const metres =
    state.mode === "endless" || state.mode === "storm"
      ? 2000
      : state.chapter === "fjord" && state.choice !== null
        ? 250
        : 0;
  return (
    <>
      {goal && (
        <div className="sl-story-goal">
          <span aria-hidden="true">✧</span> {goal}
          {metres > 0 && (
            <b>
              {Math.floor(state.progress)} / {metres} m
            </b>
          )}
        </div>
      )}
      {dialogue && (
        <div className="sl-story-subtitle" role="status" aria-live="polite">
          <strong>{dialogue.speaker}</strong> {dialogue.line}
        </div>
      )}
    </>
  );
}
