import { useState, useEffect } from "react";
import { Sparkles, RefreshCw, Database, FlaskConical } from "lucide-react";
import { api, message } from "../services/api";
import "./predictions.css";
type N = number | null;
type Report = {
  dates: string[];
  source: string;
  values: N[][];
  quality: { total: number; valid: number }[];
  metrics: {
    modele: string;
    brier: string;
    exactitude: string;
    rappel_libre: string;
    f1: string;
  }[];
};
const hours = Array.from({ length: 13 }, (_, i) => i + 7);
function mean(a: N[]): N {
  return a.includes(null) || !a.length
    ? null
    : Math.round((a as number[]).reduce((s, x) => s + x, 0) / a.length);
}
function percent(n: N) {
  return n === null ? "—" : n + "%";
}
function label(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Casablanca",
}).format(new Date());
export default function Predictions() {
  const [day, setDay] = useState(today),
    [sim, setSim] = useState(false),
    [data, setData] = useState<Report>(),
    [err, error] = useState(""),
    [revision, refresh] = useState(0),
    [cell, select] = useState(4);
  useEffect(() => {
    const c = new AbortController();
    setData(undefined);
    error("");
    if (!day) {
      error("Select the first day of the week.");
      return;
    }
    api
      .get<Report>("/api/v1/ai/week", {
        params: { start: day, simulation: sim },
        signal: c.signal,
      })
      .then((r) => {
        if (!c.signal.aborted) setData(r.data);
      })
      .catch((e) => {
        if (!c.signal.aborted) error(e.response?.status === 404 ? "Forecast API not found (404). Stop the old API on port 8000 and run 02-LANCER.cmd from SmartParking29." : message(e));
      });
    return () => c.abort();
  }, [day, sim, revision]);
  const availability = data?.values.map(mean) ?? [];
  const estimates = availability.filter((n): n is number => n !== null);
  const d = Math.floor(cell / 13),
    h = cell % 13;
  const peak = estimates.length
    ? availability.indexOf(Math.min(...estimates))
    : -1;
  const total = data?.quality.reduce((a, q) => a + q.total, 0) || 0;
  const valid = data?.quality.reduce((a, q) => a + q.valid, 0) || 0;
  return (
    <div className="pred29">
      <div className="p29-row">
        <div>
          <small>PLANNING　/　EL JADIDA</small>
          <h2>Parking outlook</h2>
        </div>
        <div className="p29-bar">
          <button aria-pressed={!sim} onClick={() => setSim(false)}>
            <Database size={16} />
            History
          </button>
          <button aria-pressed={sim} onClick={() => setSim(true)}>
            <FlaskConical size={16} />
            XGBoost simulation
          </button>
        </div>
      </div>
      <div className="p29-row">
        <label>
          Week starting{" "}
          <input
            type="date"
            min="2000-01-01"
            max="2099-12-24"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <button onClick={() => refresh(revision + 1)}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      {err ? (
        <p role="alert">{err}</p>
      ) : !data ? (
        <p>Loading estimates…</p>
      ) : (
        <>
          <div className="p29-tip">
            <Sparkles size={20} />
            <span>
              {data.source === "simulation"
                ? "SIMULATION · Trained on fictional 2026 patterns, repeated annually. No live occupancy or booking data."
                : (data.source === "fallback"
                    ? "Simulation unavailable. Using history. "
                    : "") +
                  "DATABASE · Last 60 days. Each space needs three matching days at the same hour, weekday or weekend. No booking data."}
            </span>
          </div>
          {data.source === "history" && estimates.length === 0 && (
            <div className="p29-bar">
              <p>No hour has estimates for all four spaces. Select a cell for individual scores, or try simulated data.</p>
              <button onClick={() => setSim(true)}>Show simulated week</button>
            </div>
          )}
          <div className="p29-summary">
            <div>
              <p>Estimated peak occupancy</p>
              <strong>
                {peak < 0 ? "—" : percent(100 - availability[peak]!)}
              </strong>
              <p>
                {peak < 0
                  ? "No complete slot"
                  : label(data.dates[Math.floor(peak / 13)]) +
                    " · " +
                    hours[peak % 13] +
                    ":00"}
              </p>
            </div>
            <div>
              <p>Complete time slots</p>
              <strong>{estimates.length} / 91</strong>
              <p>All four spaces scored</p>
            </div>
            <div>
              <p>Valid sensor readings</p>
              <strong>
                {percent(total ? Math.round((100 * valid) / total) : null)}
              </strong>
              <p>Database · {total.toLocaleString()} readings / 60 days</p>
            </div>
          </div>
          <article>
            <div className="p29-row">
              <h3>Hourly occupancy</h3>
              <p>Morocco time · select a cell</p>
            </div>
            <div className="p29-scroll">
              <div className="p29-map">
                <span />
                {hours.map((t) => (
                  <b key={t}>{t}h</b>
                ))}
                {data.dates.map((dt, i) => (
                  <div key={dt} style={{ display: "contents" }}>
                    <b>{label(dt)}</b>
                    {hours.map((t, j) => {
                      const k = i * 13 + j,
                        v = availability[k],
                        o = v === null ? null : 100 - v;
                      return (
                        <button
                          key={k}
                          aria-pressed={cell === k}
                          aria-label={label(dt) + " " + t + "h " + percent(o)}
                          style={{
                            background:
                              o === null
                                ? "#f1f3fa"
                                : "hsl(248 74% " + (96 - o * 0.55) + "%)",
                            color: o !== null && o >= 54 ? "white" : "#39366b",
                          }}
                          onClick={() => select(k)}
                        >
                          {o === null ? data.values[k].filter(n=>n!==null).length + "/4" : percent(o)}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <p>
              Average probability of occupation across P1–P4. Darker cells
              indicate busier hours. For incomplete hours, n/4 counts spaces with an estimate. It does not count free spaces.
            </p>
            <h3>
              Chance of a free space · {label(data.dates[d])} at {hours[h]}:00
            </h3>
            <div className="p29-spots">
              {data.values[cell].map((v, i) => (
                <div key={i}>
                  <div className="p29-row">
                    <b>P{i + 1}</b>
                    <strong>{percent(v)}</strong>
                  </div>
                  <div className="p29-track">
                    <div style={{ width: (v ?? 0) + "%" }} />
                  </div>
                  <p>
                    {data.quality[i].valid} / {data.quality[i].total} valid
                    readings
                  </p>
                </div>
              ))}
            </div>
          </article>
          <article>
            <small>BENCHMARK　/　SYNTHETIC DATA ONLY</small>
            <h3>Model comparison</h3>
            <p>
              6,344 simulated observations · November–December 2026. Lower Brier
              is better. The model was selected on September–October.
            </p>
            <div className="p29-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Brier ↓</th>
                    <th>Accuracy</th>
                    <th>Free recall</th>
                    <th>F1</th>
                  </tr>
                </thead>
                <tbody>
                  {data.metrics.map((m) => (
                    <tr
                      key={m.modele}
                      className={m.modele === "XGBoost" ? "p29-winner" : ""}
                    >
                      <td>{m.modele}</td>
                      <td>{Number(m.brier).toFixed(4)}</td>
                      <td>{(100 * Number(m.exactitude)).toFixed(1)}%</td>
                      <td>{(100 * Number(m.rappel_libre)).toFixed(1)}%</td>
                      <td>{Number(m.f1).toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
    </div>
  );
}
