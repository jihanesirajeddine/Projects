import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Clock3,
  Radio,
  RefreshCw,
  Search,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { api } from "../services/api";
import "./SensorsPage.css";

const EXPECTED_SENSOR_COUNT = 6;
const REFRESH_INTERVAL_MS = 5000;
const SENSOR_STALE_AFTER_MS = 30_000;
const HISTORY_LIMIT = 120;

const SENSOR_LOCATIONS: Record<number, string> = {
  1: "Parking P1",
  2: "Parking P2",
  3: "Parking P3",
  4: "Parking P4",
  5: "Entry barrier",
  6: "Exit barrier",
};

interface SensorReading {
  id: number;
  sensor_number: number;
  distance_cm: string | number | null;
  detected: boolean;
  measured_at: string;
}

type SensorHealth = "online" | "stale" | "no-data";

function formatDistance(value?: string | number | null): string {
  if (value === null || value === undefined) return "--";
  const distance = Number(value);
  return Number.isFinite(distance) && distance >= 0
    ? `${distance.toFixed(2)} cm`
    : "--";
}

function formatDate(value?: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function getAgeLabel(value?: string | null): string {
  if (!value) return "No measurement";
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Invalid timestamp";

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 5) return "Just now";
  if (seconds < 60) return `${seconds}s ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  return `${Math.floor(hours / 24)}d ago`;
}

function getSensorHealth(reading?: SensorReading): SensorHealth {
  if (!reading) return "no-data";
  const timestamp = new Date(reading.measured_at).getTime();
  if (!Number.isFinite(timestamp)) return "no-data";

  return Date.now() - timestamp <= SENSOR_STALE_AFTER_MS
    ? "online"
    : "stale";
}

function getHealthLabel(health: SensorHealth): string {
  if (health === "online") return "Reporting";
  if (health === "stale") return "Stale data";
  return "No data";
}

function SensorsPage() {
  const [latestReadings, setLatestReadings] = useState<SensorReading[]>([]);
  const [history, setHistory] = useState<SensorReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyWarning, setHistoryWarning] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [selectedChartSensor, setSelectedChartSensor] = useState(1);
  const [historySensorFilter, setHistorySensorFilter] = useState("all");
  const [historySearch, setHistorySearch] = useState("");
  const requestInProgress = useRef(false);

  const loadSensorData = useCallback(async (showSpinner = false) => {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    if (showSpinner) setRefreshing(true);

    try {
      const [latestResult, historyResult] = await Promise.allSettled([
        api.get<SensorReading[]>("/api/v1/sensors/latest"),
        api.get<SensorReading[]>("/api/v1/sensors/history", {
          params: { limit: HISTORY_LIMIT },
        }),
      ]);

      if (latestResult.status === "fulfilled") {
        setLatestReadings(latestResult.value.data);
        setError(null);
      } else {
        console.error("Latest sensor readings error:", latestResult.reason);
        setError(
          "Unable to load the latest sensor readings. Check the backend connection."
        );
      }

      if (historyResult.status === "fulfilled") {
        setHistory(historyResult.value.data);
        setHistoryWarning(null);
      } else {
        console.error("Sensor history error:", historyResult.reason);
        setHistoryWarning(
          "Latest readings are available, but measurement history could not be loaded."
        );
      }

      setLastChecked(new Date());
    } catch (err) {
      console.error("Sensor monitoring error:", err);
      setError("An unexpected error occurred while loading sensor data.");
    } finally {
      requestInProgress.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void loadSensorData(true), 0);
    const interval = window.setInterval(
      () => void loadSensorData(false),
      REFRESH_INTERVAL_MS
    );
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [loadSensorData]);

  const sensors = useMemo(() => {
    return Array.from({ length: EXPECTED_SENSOR_COUNT }, (_, index) => {
      const sensorNumber = index + 1;
      const reading = latestReadings.find(
        (item) => item.sensor_number === sensorNumber
      );

      return {
        sensorNumber,
        location: SENSOR_LOCATIONS[sensorNumber],
        reading,
        health: getSensorHealth(reading),
      };
    });
  }, [latestReadings]);

  const onlineCount = sensors.filter((sensor) => sensor.health === "online").length;
  const staleCount = sensors.filter((sensor) => sensor.health === "stale").length;
  const noDataCount = sensors.filter((sensor) => sensor.health === "no-data").length;
  const detectedCount = sensors.filter(
    (sensor) => sensor.health === "online" && sensor.reading?.detected
  ).length;

  const chartData = useMemo(() => {
    return history
      .filter((item) => item.sensor_number === selectedChartSensor)
      .filter((item) => item.distance_cm !== null)
      .slice()
      .sort(
        (a, b) =>
          new Date(a.measured_at).getTime() -
          new Date(b.measured_at).getTime()
      )
      .slice(-30)
      .map((item) => ({
        time: new Date(item.measured_at).toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        distance: Number(item.distance_cm),
      }))
      .filter((point) => Number.isFinite(point.distance));
  }, [history, selectedChartSensor]);

  const filteredHistory = useMemo(() => {
    const search = historySearch.trim().toLowerCase();

    return history.filter((item) => {
      const matchesSensor =
        historySensorFilter === "all" ||
        item.sensor_number === Number(historySensorFilter);

      const location = SENSOR_LOCATIONS[item.sensor_number] ?? "";
      const matchesSearch =
        !search ||
        `s${item.sensor_number}`.includes(search) ||
        location.toLowerCase().includes(search);

      return matchesSensor && matchesSearch;
    });
  }, [history, historySensorFilter, historySearch]);

  return (
    <div className="sensors-page">
      <section className="welcome-section sensors-welcome">
        <div>
          <h2>Sensor Monitoring</h2>
          <p>
            Monitor all six ultrasonic sensors and inspect their latest measurements.
          </p>
        </div>

        <div className="sensors-header-actions">
          <div className="last-update">
            <Clock3 size={15} />
            Last check:{" "}
            {lastChecked ? lastChecked.toLocaleTimeString("en-GB") : "--:--:--"}
          </div>

          <button
            type="button"
            className="icon-button"
            onClick={() => void loadSensorData(true)}
            disabled={refreshing}
            title="Refresh sensor data"
            aria-label="Refresh sensor data"
          >
            <RefreshCw size={17} className={refreshing ? "spin" : ""} />
          </button>
        </div>
      </section>

      {error && (
        <div className="error-banner">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {historyWarning && (
        <div className="sensor-warning-banner">
          <AlertCircle size={18} />
          {historyWarning}
        </div>
      )}

      <div className="sensor-freshness-note">
        <Activity size={17} />
        <span>
          A sensor is considered <strong>reporting</strong> when its latest measurement
          is no more than 30 seconds old. Older measurements are marked as stale.
        </span>
      </div>

      <section className="sensor-stats-grid">
        <article className="sensor-stat-card">
          <div className="sensor-stat-heading">
            Configured sensors
            <span className="sensor-stat-icon blue"><Radio size={19} /></span>
          </div>
          <strong>{EXPECTED_SENSOR_COUNT}</strong>
          <small>Ultrasonic sensors expected</small>
        </article>

        <article className="sensor-stat-card">
          <div className="sensor-stat-heading">
            Reporting
            <span className="sensor-stat-icon green"><Wifi size={19} /></span>
          </div>
          <strong>{loading ? "--" : onlineCount}</strong>
          <small>Measurements received recently</small>
        </article>

        <article className="sensor-stat-card">
          <div className="sensor-stat-heading">
            Stale measurements
            <span className="sensor-stat-icon amber"><Clock3 size={19} /></span>
          </div>
          <strong>{loading ? "--" : staleCount}</strong>
          <small>Latest data older than 30 seconds</small>
        </article>

        <article className="sensor-stat-card">
          <div className="sensor-stat-heading">
            No data
            <span className="sensor-stat-icon red"><WifiOff size={19} /></span>
          </div>
          <strong>{loading ? "--" : noDataCount}</strong>
          <small>Sensors without a valid reading</small>
        </article>
      </section>

      <section className="panel sensors-overview-panel">
        <div className="panel-header">
          <div>
            <h3>Sensor Overview</h3>
            <p>Latest measurement and reporting status for each sensor.</p>
          </div>
          <span className="sensor-count-badge">{EXPECTED_SENSOR_COUNT} sensors</span>
        </div>

        {loading ? (
          <div className="sensor-empty-state">Loading sensor measurements...</div>
        ) : (
          <div className="sensor-card-grid">
            {sensors.map((sensor) => {
              const reading = sensor.reading;
              const selected = selectedChartSensor === sensor.sensorNumber;

              return (
                <button
                  type="button"
                  key={sensor.sensorNumber}
                  className={`sensor-device-card ${sensor.health} ${
                    selected ? "selected" : ""
                  }`}
                  onClick={() => {
                    setSelectedChartSensor(sensor.sensorNumber);
                    setHistorySensorFilter(String(sensor.sensorNumber));
                  }}
                  aria-pressed={selected}
                  title={`Show history for sensor ${sensor.sensorNumber}`}
                >
                  <div className="sensor-device-top">
                    <div className="sensor-device-id">
                      <span className="sensor-device-icon"><Radio size={19} /></span>
                      <span>
                        <strong>Sensor S{sensor.sensorNumber}</strong>
                        <small>{sensor.location}</small>
                      </span>
                    </div>

                    <span className={`sensor-health-chip ${sensor.health}`}>
                      <i />
                      {getHealthLabel(sensor.health)}
                    </span>
                  </div>

                  <div className="sensor-distance-block">
                    <strong>{formatDistance(reading?.distance_cm)}</strong>
                    <span>Latest distance</span>
                  </div>

                  <div className="sensor-device-bottom">
                    <span
                      className={`sensor-detection-chip ${
                        reading
                          ? reading.detected
                            ? "detected"
                            : "clear"
                          : "unknown"
                      }`}
                    >
                      {reading
                        ? reading.detected
                          ? "Object detected"
                          : "No object detected"
                        : "No reading"}
                    </span>
                    <span className="sensor-age">
                      {getAgeLabel(reading?.measured_at)}
                    </span>
                  </div>

                  {reading && sensor.health !== "online" && (
                    <small className="sensor-last-state-note">
                      Last recorded state — not a live status
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="sensor-overview-footer">
          <span><i className="sensor-legend-dot online" /> Reporting: {onlineCount}</span>
          <span><i className="sensor-legend-dot stale" /> Stale: {staleCount}</span>
          <span><i className="sensor-legend-dot no-data" /> No data: {noDataCount}</span>
          <span className="sensor-detected-summary">
            <Zap size={14} /> Objects detected on reporting sensors: {detectedCount}
          </span>
        </div>
      </section>

      <section className="panel sensor-chart-panel">
        <div className="panel-header sensor-chart-header">
          <div>
            <h3>Measurement Trend</h3>
            <p>Recent distance readings for the selected sensor.</p>
          </div>

          <select
            className="sensor-select"
            value={selectedChartSensor}
            onChange={(event) => {
              const number = Number(event.target.value);
              setSelectedChartSensor(number);
              setHistorySensorFilter(String(number));
            }}
            aria-label="Select sensor for measurement chart"
          >
            {sensors.map((sensor) => (
              <option key={sensor.sensorNumber} value={sensor.sensorNumber}>
                Sensor S{sensor.sensorNumber}
              </option>
            ))}
          </select>
        </div>

        {chartData.length === 0 ? (
          <div className="sensor-chart-empty">
            No distance history is available for this sensor.
          </div>
        ) : (
          <div className="sensor-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 18, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="#edf0f5" strokeDasharray="4 4" />
                <XAxis
                  dataKey="time"
                  tick={{ fill: "#8993a6", fontSize: 10 }}
                  axisLine={{ stroke: "#e9edf3" }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fill: "#8993a6", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(value: number) => `${value} cm`}
                />
                <Tooltip
                  labelFormatter={(label) => `Time: ${label}`}
                  formatter={(value) => [`${Number(value).toFixed(2)} cm`, "Distance"]}
                  contentStyle={{
                    border: "1px solid #e9edf3",
                    borderRadius: 9,
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="distance"
                  name="Distance"
                  stroke="#3268d9"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#3268d9" }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="sensor-chart-caption">
          Showing up to the latest 30 stored readings for Sensor S{selectedChartSensor}.
        </div>
      </section>

      <section className="panel sensor-history-panel">
        <div className="panel-header">
          <div>
            <h3>Measurement History</h3>
            <p>Stored measurements returned by the backend.</p>
          </div>
          <span className="sensor-count-badge">{filteredHistory.length} records</span>
        </div>

        <div className="sensor-history-toolbar">
          <label className="sensor-history-search">
            <Search size={16} />
            <input
              type="search"
              value={historySearch}
              onChange={(event) => setHistorySearch(event.target.value)}
              placeholder="Search sensor or location..."
              aria-label="Search sensor history"
            />
          </label>

          <select
            className="sensor-select"
            value={historySensorFilter}
            onChange={(event) => setHistorySensorFilter(event.target.value)}
            aria-label="Filter history by sensor"
          >
            <option value="all">All sensors</option>
            {sensors.map((sensor) => (
              <option key={sensor.sensorNumber} value={sensor.sensorNumber}>
                Sensor S{sensor.sensorNumber}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="sensor-empty-state">Loading measurement history...</div>
        ) : filteredHistory.length === 0 ? (
          <div className="sensor-empty-state">
            <AlertCircle size={22} />
            <strong>No measurements found.</strong>
            <span>Try another sensor or search term.</span>
          </div>
        ) : (
          <div className="sensor-history-table-wrap">
            <table className="sensor-history-table">
              <thead>
                <tr>
                  <th>Sensor</th>
                  <th>Location</th>
                  <th>Distance</th>
                  <th>Detection</th>
                  <th>Measured at</th>
                  <th>Freshness</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.slice(0, 60).map((reading) => {
                  const health = getSensorHealth(reading);
                  return (
                    <tr key={reading.id}>
                      <td><strong>S{reading.sensor_number}</strong></td>
                      <td>{SENSOR_LOCATIONS[reading.sensor_number] ?? "Unknown"}</td>
                      <td>{formatDistance(reading.distance_cm)}</td>
                      <td>
                        <span className={`sensor-table-detection ${
                          reading.detected ? "detected" : "clear"
                        }`}>
                          {reading.detected ? "Detected" : "Clear"}
                        </span>
                      </td>
                      <td>{formatDate(reading.measured_at)}</td>
                      <td>
                        <span className={`sensor-health-chip compact ${health}`}>
                          <i />
                          {getHealthLabel(health)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="sensor-history-footer">
          Showing up to 60 records from the {HISTORY_LIMIT} most recent measurements.
          {history.length > 0 && ` ${history.length} records loaded.`}
        </div>
      </section>

      <footer className="sensors-page-footer">
        <span>SMART PARKING 2.0 © 2026</span>
        <span>Ultrasonic sensor monitoring</span>
      </footer>
    </div>
  );
}

export default SensorsPage;
