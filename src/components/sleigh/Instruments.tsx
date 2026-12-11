import { useId } from "react";
import { DELIVERED_DISTANCE, type DeliveryState } from "./delivery";
import type { FlightState } from "./flight";
import type { DeliveryTarget } from "./houses";
import { LAUNCH_APPROACH } from "./route";
import {
  streamCenter,
  terrainHeight,
  valleyCenter,
  valleyWidth,
} from "./terrain";
import "./instruments.css";

export interface InstrumentsProps {
  flight: FlightState;
  delivery: DeliveryState;
  targets: readonly DeliveryTarget[];
  wind: { x: number; z: number };
  mission: string;
  remaining: number | null;
  inventory: string;
  combo: number;
  cue: string;
}

const degrees = 180 / Math.PI;
const mapScale = 0.163;

function ValleyMap({
  flight,
  delivery,
  targets,
}: Pick<InstrumentsProps, "flight" | "delivery" | "targets">) {
  const z = LAUNCH_APPROACH - flight.distance;
  const mask = useId();
  const rows = Array.from({ length: 37 }, (_, index) => z + (index - 18) * 30);
  const edge = (side: number) =>
    rows.map(
      (row) => [valleyCenter(row) + side * valleyWidth(row), row] as const,
    );
  const corridor = [...edge(1), ...edge(-1).reverse()];
  const course = flight.yaw * degrees;
  const xy = ([x, depth]: readonly [number, number]) =>
    ((x - flight.x) * mapScale).toFixed(2) +
    "," +
    ((depth - z) * mapScale).toFixed(2);
  return (
    <svg
      className="sl-nav-map"
      viewBox="0 0 112 112"
      role="img"
      aria-label={`Flyrute og hus i nærheten. Kurs ${Math.round((course + 360) % 360)} grader`}
    >
      <defs>
        <clipPath id={mask}>
          <circle cx="56" cy="56" r="50" />
        </clipPath>
      </defs>
      <circle
        cx="56"
        cy="56"
        r="54"
        fill="#10282e"
        stroke="#c6a569"
        strokeWidth="1.5"
      />
      <g clipPath={`url(#${mask})`}>
        <circle cx="56" cy="56" r="50" fill="#203c45" />
        <g transform={`translate(56 75) rotate(${-course})`}>
          <polygon
            points={corridor.map(xy).join(" ")}
            stroke="#81a8aa"
            strokeWidth="0.9"
            fill="#49666d"
          />
          <polyline
            points={rows.map((row) => xy([streamCenter(row), row])).join(" ")}
            stroke="#8ac7d5"
            strokeWidth="1.5"
            fill="none"
          />
          <polyline
            points={rows.map((row) => xy([valleyCenter(row), row])).join(" ")}
            stroke="#f8e7b2"
            strokeDasharray="1.4 3"
            fill="none"
          />
          {targets.map((house) => {
            const x = (house.x - flight.x) * mapScale;
            const y = (house.z - z) * mapScale;
            if (
              house.secret &&
              Math.abs(house.distance - flight.distance) > 170
            )
              return null;
            if (x * x + y * y > 74 ** 2) return null;
            const served =
              (delivery.houseScores[house.id]?.distance ?? Infinity) <=
              DELIVERED_DISTANCE;
            return (
              <g
                key={house.id}
                transform={`translate(${x} ${y}) rotate(${course})`}
              >
                <path
                  d="M-3 3V-1L0-4 3-1V3Z"
                  fill={served ? "#85d6ad" : "#ffd181"}
                  stroke="#10282e"
                  strokeWidth="1"
                />
                {served && (
                  <path d="M-1.7 0 0 1.5 2-1" fill="none" stroke="#10282e" />
                )}
              </g>
            );
          })}
        </g>
        <path d="M56 75 31 34Q56 22 81 34Z" fill="#ffebba" opacity=".1" />
        <circle
          cx="56"
          cy="75"
          r="27"
          fill="none"
          stroke="#fff1c4"
          strokeOpacity=".27"
          strokeWidth=".7"
        />
        <path
          d="M56 67 61 81 56 78 51 81Z"
          fill="#fff8d8"
          stroke="#1c3536"
          strokeWidth="1.5"
        />
      </g>
      <g transform={`rotate(${-course} 56 56)`}>
        <path d="M56 3 60 11H52Z" fill="#e98e69" />
        <text
          x="56"
          y="20"
          textAnchor="middle"
          fill="#fff8df"
          fontSize="9"
          fontWeight="bold"
          transform={`rotate(${course} 56 17)`}
        >
          N
        </text>
      </g>
    </svg>
  );
}

function Horizon({ flight }: Pick<InstrumentsProps, "flight">) {
  const mask = useId();
  return (
    <svg
      className="sl-nav-horizon"
      viewBox="0 0 60 60"
      role="img"
      aria-label="Kunstig horisont"
    >
      <defs>
        <clipPath id={mask}>
          <circle cx="30" cy="30" r="26" />
        </clipPath>
      </defs>
      <circle
        cx="30"
        cy="30"
        r="28"
        fill="#10282e"
        stroke="#c6a569"
        strokeWidth="1.3"
      />
      <g clipPath={`url(#${mask})`}>
        <g
          transform={`translate(30 30) rotate(${flight.heading * degrees}) translate(0 ${flight.pitch * 39})`}
        >
          <rect x="-50" y="-60" width="100" height="60" fill="#54819a" />
          <rect x="-50" width="100" height="60" fill="#76513e" />
          <path
            d="M-40 0H40 M-6-8H6 M-6 8H6 M-3-16H3 M-3 16H3"
            stroke="#fff8dc"
            fill="none"
          />
        </g>
      </g>
      <path
        d="M9 30H21L24 33 M51 30H39L36 33 M30 4V10"
        stroke="#ffda8a"
        strokeWidth="2.6"
        fill="none"
      />
      <circle cx="30" cy="30" r="2" fill="#ffda8a" stroke="#203139" />
    </svg>
  );
}

export function Instruments({
  flight,
  delivery,
  targets,
  wind,
  mission,
  remaining,
  inventory,
  combo,
  cue,
}: InstrumentsProps) {
  const ground = terrainHeight(flight.x, LAUNCH_APPROACH - flight.distance);
  const clearance = Math.max(0, Math.round(flight.altitude - ground));
  const vertical = Math.round(flight.velocity[1]);
  const windAngle = (Math.atan2(wind.x, -wind.z) - flight.yaw) * degrees;
  const stamina = Math.round(flight.stamina * 100);
  const seconds = Math.max(0, Math.ceil(remaining ?? 0));
  const [name, goal] = mission.split(" · ");
  const timer =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  return (
    <section className="sl-nav" aria-label="Navigasjon og oppdrag">
      <ValleyMap flight={flight} delivery={delivery} targets={targets} />
      <div className="sl-nav-details">
        <div className="sl-nav-line">
          <strong title={mission}>{name}</strong>
          {remaining !== null && (
            <time className={seconds < 30 ? "sl-nav-alert" : ""}>{timer}</time>
          )}
        </div>
        <div className="sl-nav-cargo">
          <svg
            viewBox="0 0 20 20"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M3 9V18H17V9 M2 6H18V10H2Z M10 6V18 M10 6C4 6 3 1 6 1Q9 1 10 6C16 6 17 1 14 1Q11 1 10 6Z" />
          </svg>
          <span>{inventory}</span>
          {goal && <span className="sl-nav-goal">{goal}</span>}
          {combo > 0 && <b aria-label={`${combo} på rad`}>×{combo}</b>}
        </div>
        <div className="sl-nav-readouts">
          <span
            className={
              clearance < 12 && flight.stage === "airborne"
                ? "sl-nav-alert"
                : ""
            }
            title="Høyde over bakken"
          >
            ↕ {clearance} m
          </span>
          <span title="Stigning">
            {vertical < 0 ? "↓" : vertical > 0 ? "↑" : "↔"} {Math.abs(vertical)}{" "}
            m/s
          </span>
          <span title="Vindretning og vindstyrke">
            <i style={{ transform: `rotate(${windAngle}deg)` }}>↑</i>{" "}
            {Math.round(Math.hypot(wind.x, wind.z))} m/s
          </span>
        </div>
        <div className="sl-nav-stamina">
          <span>Reinsdyr</span>
          <div
            role="meter"
            aria-label="Reinsdyrenes krefter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={stamina}
          >
            <i
              style={{
                width: stamina + "%",
                background: stamina < 20 ? "#ff997c" : undefined,
              }}
            />
          </div>
          <span>{stamina}%</span>
        </div>
        <div className="sl-nav-cue" title={cue}>
          {cue}
        </div>
      </div>
      <Horizon flight={flight} />
    </section>
  );
}

export default Instruments;
