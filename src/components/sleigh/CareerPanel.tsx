import { useState, useEffect } from "react";
import {
  finishes,
  medals,
  newPilot,
  unlocked,
  type Pilot,
  type Livery,
} from "./career";
import type { FlightReport } from "./mission";
import "./career.css";

type Entry = { name: string; points: number; houses: number };
export function Board({
  board,
  pilot,
  result,
}: {
  board: string;
  pilot: Pilot;
  result?: FlightReport;
}) {
  const [rows, setRows] = useState<Entry[]>([]),
    [state, status] = useState("Henter resultater …");
  const url = "/api/sleigh-scores?board=" + encodeURIComponent(board);
  useEffect(() => {
    const ctl = new AbortController();
    fetch(url, { signal: ctl.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!Array.isArray(data.results)) throw Error();
        setRows(data.results);
        status(data.results.length ? "" : "Ingen har delt en tur ennå.");
      })
      .catch(() => {
        if (!ctl.signal.aborted)
          status(
            "Topplisten er ikke tilgjengelig. Rekordene dine lagres lokalt.",
          );
      });
    return () => ctl.abort();
  }, [url]);
  async function share() {
    if (!result) return;
    status("Sender …");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: pilot.token,
          points: result.points,
          houses: result.deliveredHouses,
          throws: result.packagesThrown,
          seconds: Math.ceil(result.elapsed),
        }),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      setRows(data.results);
      status("Resultatet er delt.");
    } catch {
      status("Kunne ikke dele. Prøv igjen senere.");
    }
  }
  return (
    <section className="sl-board">
      <h3>Toppliste · beste turer</h3>
      {rows.map((r, i) => (
        <div key={i}>
          <span>
            {i + 1}. {r.name}
          </span>
          <span>{r.houses} hus</span>
          <b>{r.points.toLocaleString("nb-NO")}</b>
        </div>
      ))}
      <small role="status">{state}</small>
      {result && state !== "Resultatet er delt." && (
        <button disabled={state === "Sender …"} onClick={share}>
          Del beste poengsum med automatisk nissenavn
        </button>
      )}
    </section>
  );
}
export function Career({
  pilots,
  active,
  change,
  board,
}: {
  pilots: Pilot[];
  active: number;
  change: (pilots: Pilot[], active: number) => void;
  board: string | null;
}) {
  const pilot = pilots[active],
    [name, setName] = useState("");
  if (!pilot) return null;
  return (
    <div className="sl-career">
      <div className="sl-pilot-list">
        {pilots.map((p, i) => (
          <button
            key={p.token}
            aria-pressed={i === active}
            onClick={() => change(pilots, i)}
          >
            {p.name}
          </button>
        ))}
      </div>
      {pilots.length < 8 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) {
              change([...pilots, newPilot(name.trim())], pilots.length);
              setName("");
            }
          }}
        >
          <input
            maxLength={20}
            aria-label="Lokalt kallenavn"
            placeholder="Lokalt kallenavn"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={!name.trim()}>Ny pilot</button>
        </form>
      )}
      <p>
        {pilot.flights} turer · {pilot.homes} hus ·{" "}
        {pilot.best.toLocaleString("nb-NO")} poeng i rekord
      </p>
      <h3>Velg slede</h3>
      {(Object.keys(finishes) as Livery[]).map((key) => (
        <button
          key={key}
          className="sl-finish"
          aria-pressed={pilot.livery === key}
          disabled={!unlocked(pilot, key)}
          onClick={() =>
            change(
              pilots.map((p, i) => (i === active ? { ...p, livery: key } : p)),
              active,
            )
          }
        >
          <i className={"sl-paint-" + key} />
          {finishes[key]}{" "}
          <small>
            {!unlocked(pilot, key)
              ? key === "midnight"
                ? "Land én gang"
                : "Lever til 10 hus og fullfør ett sideoppdrag"
              : pilot.livery === key
                ? "Valgt"
                : "Tilgjengelig"}
          </small>
        </button>
      ))}
      <h3>Merker</h3>
      <div className="sl-medals">
        {medals(pilot).map(([label, n, max]) => (
          <span key={label} data-won={n >= max}>
            {n >= max ? "✦" : "◇"} {label} · {Math.min(n, max)}/{max}
          </span>
        ))}
      </div>
      {board && <Board key={board + pilot.token} board={board} pilot={pilot} />}
      <p>
        Kallenavn og merker lagres på denne enheten. Bare poeng du velger å
        dele, vises på nett.
      </p>
    </div>
  );
}
