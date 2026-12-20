import {Simulation,useParkingMode} from "./Simulation";
import {liveStatus,measurement} from "./services/live";
import { lazy, Suspense } from "react";
import { useCallback, useEffect, useState } from "react";

import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bell,
  BarChart3,
  Building2,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock3,
  CreditCard,
  Database,
  Gauge,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  ParkingCircle,
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,

  Wifi,
  X,
  Zap,
} from "lucide-react";

import { api } from "./services/api";

const ParkingPage = lazy(() => import("./pages/ParkingPage"));
const SensorsPage = lazy(() => import("./pages/SensorsPage"));
const BarriersPage = lazy(() => import("./pages/BarriersPage"));
const ReservationsPage = lazy(() => import("./pages/ReservationsPage"));
const SessionsPage = lazy(() => import("./pages/SessionsPage")); 
const VehiclesPage = lazy(() => import("./pages/VehiclesPage"));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage"));
import AlertsPage from "./pages/AlertsPage";
import { useAlerts } from "./pages/useAlerts";
const HistoryPage = lazy(() => import("./pages/HistoryPage"));

import "./App.css";
import Access, {type AccessProps} from "./pages/Access";
const SettingsPage=lazy(()=>import("./pages/SettingsPage"));

const Predictions = lazy(() => import("./pages/Predictions"));
const StatisticsPage = lazy(() => import("./pages/StatisticsPage"));

interface ParkingStatistics {
  total_places: number;
  free_places: number;
  occupied_places: number;
  occupancy_rate: number;
  last_updated?: string | null;
}

interface SensorReading {
  id: number;
  sensor_number: number;
  distance_cm: string | number | null;
  detected: boolean;
  measured_at: string;
}

interface ParkingEvent {
  id: number;
  place_code: string;
  event_type: string;
  occurred_at: string;
}

interface HealthResponse {
  status: string;
  database: string;
  mqtt: string;
}

type PageName =
  | "Dashboard"
  | "Parking"
  | "Sensors"
  | "Barriers"
  | "Reservations"
  | "Sessions"
  | "Vehicles"
  | "Payments"
  | "Alerts"
  | "History"
  | "Statistics"
  | "AI Predictions"
  | "Settings";

const navigation = [
  {
    title: "OVERVIEW",
    items: [
      { name: "Dashboard", icon: <LayoutDashboard size={18} /> },
      { name: "Parking", icon: <ParkingCircle size={18} /> },
      { name: "Sensors", icon: <Radio size={18} /> },
      { name: "Barriers", icon: <ShieldCheck size={18} /> },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { name: "Reservations", icon: <CalendarDays size={18} /> },
      { name: "Sessions", icon: <Clock3 size={18} /> },
      { name: "Vehicles", icon: <Car size={18} /> },
      { name: "Payments", icon: <CreditCard size={18} /> },
    ],
  },
  {
    title: "ANALYTICS",
    items: [
      { name: "Alerts", icon: <Bell size={18} /> },
      { name: "History", icon: <History size={18} /> },
      { name: "AI Predictions", icon: <Zap size={18} /> },
      { name: "Statistics", icon: <BarChart3 size={18} /> },
    ],
  },
];

function formatDate(value?: string | null) {
  if (!value) return "Non disponible";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Non disponible";

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function App(){
  return <Access>{props=><Workspace key={props.user.id} {...props} />}</Access>;
}

function Workspace(props:AccessProps) {
  const {user,config,logout}=props;
  const [folded,setFolded]=useState(false);
  const modeState=useParkingMode()
  const simulated=!!modeState.cfg?.bays
  const viewer=user.role==="viewer";
  const [activePage, setActivePage] = useState<PageName>("Dashboard");

  const alerts = useAlerts(activePage === "Alerts");
  const unread = alerts.summary?.unread ?? 0;
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [statistics, setStatistics] =
    useState<ParkingStatistics | null>(null);

  const [sensors, setSensors] = useState<SensorReading[]>([]);

  const [history, setHistory] = useState<ParkingEvent[]>([]);

  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const loadDashboard = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);

    const [statsResponse, sensorsResponse, historyResponse, healthResponse] =
      await Promise.all([
        api.get<ParkingStatistics>("/api/v1/statistics/").catch(() => null),

        api.get<SensorReading[]>("/api/v1/sensors/latest").catch(() => null),

        api
          .get<ParkingEvent[]>("/api/v1/parking/history/", {
            params: { limit: 5, current_only: true },
          })
          .catch(() => null),

        api.get<HealthResponse>("/health").catch(() => null),
      ]);

    if (statsResponse) setStatistics(statsResponse.data);
    if (sensorsResponse) setSensors(sensorsResponse.data);
    if (historyResponse) setHistory(historyResponse.data);
    setHealth(healthResponse?.data ?? null);

    const successfulRequests = [
      statsResponse,
      sensorsResponse,
      historyResponse,
      healthResponse,
    ].filter(Boolean).length;

    if (successfulRequests === 0) {
      setError("Impossible de contacter le Backend.");
    } else if (successfulRequests < 4) {
      setError("Certaines données ne sont pas disponibles.");
    } else {
      setError(null);
    }

    setLastRefresh(new Date());
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    if (activePage!=="Dashboard") {
      const check=()=>api.get<HealthResponse>("/health").then(r=>setHealth(r.data)).catch(()=>setHealth(null));
      void check();
      const timer=setInterval(check,15000);
      return ()=>clearInterval(timer);
    }
    const initial = window.setTimeout(() => void loadDashboard(true), 0);

    const interval = window.setInterval(() => {
      void loadDashboard(false);
    }, 5000);

    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [loadDashboard,activePage]);

  const apiOnline = health !== null;
  const times = [statistics?.last_updated, ...sensors.map(s => s.measured_at)];
  const outdated = health?.mqtt !== "connected" || sensors.length < 6 ||
    times.some(t => {
      const age = (lastRefresh?.getTime() ?? 0) - Date.parse(t ?? "");
      return !(age >= -2000 && age <= config.site.sensor_seconds * 1000);
    });

  const parkingSpaces = Array.from(
    { length: statistics?.total_places ?? 4 },
    (_, index) => {
      const reading = sensors.find(
        (sensor) => sensor.sensor_number === index + 1
      );

      return {
        id: index + 1,
        code: `P${index + 1}`,
        reading,
        status: liveStatus(reading,lastRefresh?.getTime()),
      };
    }
  );

  const liveFree=parkingSpaces.filter(x=>x.status==="free").length;
  const liveBusy=parkingSpaces.filter(x=>x.status==="occupied").length;
  const occupancyRate=liveBusy*25;
  const sensorLocations = [
    "Parking P1",
    "Parking P2",
    "Parking P3",
    "Parking P4",
    "Entrée",
    "Sortie",
  ];

  const navigate = (page: string) => {
    if(viewer && ["Reservations","Sessions","Vehicles","Payments","Statistics","AI Predictions"].includes(page))return;
    setActivePage(page as PageName);
    window.scrollTo(0,0);
    setSidebarOpen(false);
  };

  return (
    <div className={["app-shell",user.compact?"compact":"",folded?"folded":""].join(" ")}>

      {/* SIDEBAR */}

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>

        <div className="brand">
          <div className="brand-icon">
            <ParkingCircle size={27} />
          </div>

          <div>
            <h2 title={config.site.name}>{config.site.name}</h2>
            <span>MANAGEMENT SYSTEM</span>
          </div>

          <button
            className="mobile-close" aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="sidebar-content">

          {navigation.filter(g=>!viewer || g.title!=="MANAGEMENT").map((group) => (
            <div className="nav-group" key={group.title}>

              <p className="nav-title">{group.title}</p>

              {group.items.filter(i=>!viewer || !["Statistics","AI Predictions"].includes(i.name)).map((item) => (
                <button
                  key={item.name}
                  className={`nav-item ${
                    activePage === item.name ? "active" : ""
                  }`}
                  onClick={() => navigate(item.name)}
                >
                  {item.icon}
                  <span>{item.name}</span>
                </button>
              ))}

            </div>
          ))}

          <div className="nav-group">
            <p className="nav-title">SYSTEM</p>

            <button
              className={`nav-item ${
                activePage === "Settings" ? "active" : ""
              }`}
              onClick={() => navigate("Settings")}
            >
              <Settings size={18} />
              <span>Settings</span>
            </button>
          </div>

        </div>

        <div className="sidebar-bottom">
          <div className="support-card">
            <div className="support-icon">
              <Zap size={18} />
            </div>

            <strong>SMART PARKING 2.0</strong>
            <p>Intelligent parking management.</p>
            <span>Version 1.0.0</span>
          </div>

          <button className="profile-button" title="Sign out" aria-label="Sign out" onClick={logout}>
            <div className="avatar">{user.username.slice(0,2).toUpperCase()}</div>

            <div className="profile-info">
              <strong>{user.username}</strong>
              <span>{user.role} · Sign out</span>
            </div>

            <LogOut size={17} />
          </button>
        </div>

      </aside>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* MAIN AREA */}

      <main className="main-area">

        {/* TOPBAR */}

        <header className="topbar">

          <div className="topbar-left">

            <button
              className="mobile-menu"
              aria-label="Toggle navigation"
              onClick={() => window.innerWidth>760 ? setFolded(v=>!v) : setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>

            <div>
              <div className="breadcrumb">
                Management / <strong>{activePage}</strong>
              </div>

              <h1>{activePage}</h1>
            </div>

          </div>

          <div className="topbar-actions">

            <div
              className={`connection-badge ${
                apiOnline ? "online" : "offline"
              }`}
            >
              <span className="status-dot" />
              {apiOnline ? "Backend Connected" : "Backend Offline"}
            </div>

            <button
              className="icon-button"
              title="Refresh data"
              onClick={() => { void loadDashboard(true); alerts.refresh(); }}
              disabled={refreshing}
            >
              <RefreshCw
                size={18}
                className={refreshing ? "spin" : ""}
              />
            </button>

            <button className="icon-button" title="Notifications" onClick={() => navigate("Alerts")}
              aria-label={alerts.failed ? "Alerts unavailable" : `Notifications, ${unread} unread`}>
              <Bell size={19} />
              {alerts.failed ? <span className="alert-count">!</span> :
                user.badge && unread > 0 ? <span className="alert-count">{unread > 99 ? "99+" : unread}</span> : null}
            </button>

          </div>

        </header>

        {/* CONTENT */}

        <div className="page-content">
          <Suspense fallback={<p role="status">Loading…</p>}>

          {modeState.offline?<div className="sim-label">Site mode unavailable · Check the API</div>:simulated&&<div className="sim-label">SIMULATION · Parking and gates only. Sensor readings and history remain separate.</div>}
          {activePage === "Dashboard" ? (

            <>

              {/* WELCOME */}

              <section className="welcome-section">

                <div>
                  <h2>Parking Overview</h2>

                  <p>
                    Monitor your parking activity and system performance.
                  </p>
                </div>

                <div className="last-update">
                  <Clock3 size={15} />
                  Last API check:{" "}
                  {lastRefresh
                    ? lastRefresh.toLocaleTimeString("fr-FR")
                    : "--:--"}
                </div>

              </section>

              {error && (
                <div className="error-banner">
                  <AlertCircle size={18} />
                  {error}
                </div>
              )}

              {!simulated && (outdated || error) && (
                <div className="error-banner" role="status">
                  <AlertCircle size={18} />
                  Data may be outdated. Last parking update: {statistics?.last_updated
                    ? new Date(statistics.last_updated).toLocaleString("fr-FR") : "Unknown"}
                </div>
              )}

              {simulated ? <Simulation state={modeState}/> : <section className="stats-grid">

                <div className="stat-card">

                  <div className="stat-top">
                    <span>Total Spaces</span>
                    <div className="stat-icon blue">
                      <ParkingCircle size={21} />
                    </div>
                  </div>

                  <h3>
                    {loading ? "--" : statistics?.total_places ?? "--"}
                  </h3>

                  <p className="stat-description">
                    Registered · {parkingSpaces.length-liveFree-liveBusy} unconfirmed
                  </p>

                </div>

                <div className="stat-card">

                  <div className="stat-top">
                    <span>Available Spaces</span>
                    <div className="stat-icon green">
                      <CheckCircle2 size={21} />
                    </div>
                  </div>

                  <h3>
                    {loading ? "--" : liveFree}
                  </h3>

                  <p className="stat-description">
                    Confirmed by recent readings
                  </p>

                </div>

                <div className="stat-card">

                  <div className="stat-top">
                    <span>Occupied Spaces</span>
                    <div className="stat-icon red">
                      <Car size={21} />
                    </div>
                  </div>

                  <h3>
                    {loading ? "--" : liveBusy}
                  </h3>

                  <p className="stat-description">
                    Confirmed by recent readings
                  </p>

                </div>

                <div className="stat-card">

                  <div className="stat-top">
                    <span>Occupancy Rate</span>
                    <div className="stat-icon purple">
                      <Gauge size={21} />
                    </div>
                  </div>

                  <h3>
                    {loading || liveFree+liveBusy!==4 ? "--" : `${occupancyRate.toFixed(1)}%`}
                  </h3>

                  <p className="stat-description">
                    Current parking utilization
                  </p>

                </div>

              </section>}

              {/* MAIN DASHBOARD GRID */}

              <section className="dashboard-grid">

                {/* PARKING LAYOUT */}

                {simulated ? <div className="panel parking-panel"><h3>Simulated capacity</h3>{["free","reserved","occupied"].map(k=><p key={k} style={{marginTop:18}}>{k.toUpperCase()} · {Object.values(modeState.cfg?.bays||{}).filter(v=>v===k).length} / 4</p>)}</div> : <div className="panel parking-panel">

                  <div className="panel-header">

                    <div>
                      <h3>Parking Layout</h3>
                      <p>Last readings · valid for 15 s at 2–400 cm</p>
                    </div>

                    <button
                      className="more-button"
                      onClick={() => navigate("Parking")}
                    >
                      View all
                      <ArrowUpRight size={16} />
                    </button>

                  </div>

                  <div className="parking-legend">

                    <span>
                      <i className="legend-dot free-dot" />
                      Available
                    </span>

                    <span>
                      <i className="legend-dot occupied-dot" />
                      Occupied
                    </span>

                    <span>
                      <i className="legend-dot unknown-dot" />
                      Unknown
                    </span>

                  </div>

                  <div className="parking-grid">

                    {parkingSpaces.map((space) => (

                      <div
                        key={space.code}
                        className={`parking-space ${space.status}`}
                      >

                        <div className="space-top">
                          <span>{space.code}</span>

                          {space.status === "occupied" ? (
                            <Car size={22} />
                          ) : space.status === "free" ? (
                            <CheckCircle2 size={22} />
                          ) : (
                            <AlertCircle size={22} />
                          )}
                        </div>

                        <div className="space-status">
                          {space.status === "occupied"
                            ? "OCCUPIED"
                            : space.status === "free"
                              ? "AVAILABLE"
                              : measurement(space.reading,lastRefresh?.getTime()).toUpperCase()}
                        </div>

                        <div className="space-distance">
                          Sensor {space.id} ·{" "}
                          {space.reading?.distance_cm != null
                            ? `${Number(
                                space.reading.distance_cm
                              ).toString()} cm`
                            : "--"}
                        </div>

                      </div>

                    ))}

                  </div>

                  <div className="parking-footer">
                    <Building2 size={16} />
                    Parking zone A
                    <span>·</span>
                    {parkingSpaces.length} spaces configured
                  </div>

                </div>}

                {/* SYSTEM STATUS */}

                <div className="panel system-panel">

                  <div className="panel-header">
                    <div>
                      <h3>System Health</h3>
                      <p>Infrastructure connectivity</p>
                    </div>

                    <MoreHorizontal size={21} />
                  </div>

                  <div className="system-list">

                    <div className="system-row">
                      <div className="system-icon">
                        <Activity size={19} />
                      </div>

                      <div className="system-info">
                        <strong>FastAPI Backend</strong>
                        <span>Application server</span>
                      </div>

                      <span className={`system-status ${
                        apiOnline ? "connected" : "disconnected"
                      }`}>
                        {apiOnline ? "Online" : "Offline"}
                      </span>
                    </div>

                    <div className="system-row">
                      <div className="system-icon">
                        <Database size={19} />
                      </div>

                      <div className="system-info">
                        <strong>PostgreSQL</strong>
                        <span>Database connection</span>
                      </div>

                      <span className={`system-status ${
                        health?.database === "connected"
                          ? "connected"
                          : "disconnected"
                      }`}>
                        {health?.database === "connected"
                          ? "Online"
                          : "Unknown"}
                      </span>
                    </div>

                    <div className="system-row">
                      <div className="system-icon">
                        <Wifi size={19} />
                      </div>

                      <div className="system-info">
                        <strong>MQTT Broker</strong>
                        <span>Message communication</span>
                      </div>

                      <span className={`system-status ${
                        health?.mqtt === "connected"
                          ? "connected"
                          : "disconnected"
                      }`}>
                        {health?.mqtt === "connected"
                          ? "Online"
                          : "Unknown"}
                      </span>
                    </div>

                  </div>

                  <div className="system-note">
                    <ShieldCheck size={17} />
                    Infrastructure monitoring
                  </div>

                </div>

              </section>

              {/* SECOND ROW */}

              <section className="bottom-grid">

                {/* SENSOR MONITORING */}

                <div className="panel sensors-panel">

                  <div className="panel-header">

                    <div>
                      <h3>Sensor Monitoring</h3>
                      <p>Latest ultrasonic measurements</p>
                    </div>

                    <button
                      className="more-button"
                      onClick={() => navigate("Sensors")}
                    >
                      View all
                      <ArrowUpRight size={16} />
                    </button>

                  </div>

                  <div className="table-container">

                    <table>

                      <thead>
                        <tr>
                          <th>Sensor</th>
                          <th>Location</th>
                          <th>Distance</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>

                        {Array.from({ length: 6 }, (_, index) => {

                          const sensor = sensors.find(
                            (item) => item.sensor_number === index + 1
                          );

                          return (
                            <tr key={index}>

                              <td>
                                <strong>S{index + 1}</strong>
                              </td>

                              <td>{sensorLocations[index]}</td>

                              <td>
                                {sensor?.distance_cm != null
                                  ? `${Number(
                                      sensor.distance_cm
                                    ).toString()} cm`
                                  : "--"}
                              </td>

                              <td>
                                <span className={`table-status ${liveStatus(sensor,lastRefresh?.getTime())}`}>
                                  {measurement(sensor,lastRefresh?.getTime())}
                                </span>
                              </td>

                            </tr>
                          );

                        })}

                      </tbody>

                    </table>

                  </div>

                </div>

                {/* RECENT ACTIVITY */}

                <div className="panel activity-panel">

                  <div className="panel-header">

                    <div>
                      <h3>Recent Activity</h3>
                      <p>Latest parking events</p>
                    </div>

                    <button
                      className="more-button"
                      onClick={() => navigate("History")}
                    >
                      View all
                      <ArrowUpRight size={16} />
                    </button>

                  </div>

                  <div className="activity-list">

                    {history.length === 0 ? (

                      <div className="empty-state">
                        No recent parking events.
                      </div>

                    ) : (

                      history.map((event) => (

                        <div className="activity-item" key={event.id}>

                          <div className={`activity-icon ${
                            event.event_type === "occupied"
                              ? "activity-red"
                              : "activity-green"
                          }`}>
                            {event.event_type === "occupied"
                              ? <Car size={17} />
                              : <CheckCircle2 size={17} />}
                          </div>

                          <div className="activity-info">
                            <strong>
                              {event.place_code}{" "}
                              {event.event_type === "occupied"
                                ? "Occupied"
                                : event.event_type === "freed"
                                  ? "Released"
                                  : event.event_type}
                            </strong>

                            <span>
                              {formatDate(event.occurred_at)}
                            </span>
                          </div>

                        </div>

                      ))

                    )}

                  </div>

                </div>

              </section>

              {/* FOOTER */}

              <footer className="dashboard-footer">
                <span>SMART PARKING 2.0 © 2026</span>
                <span>Intelligent Parking Management System</span>
              </footer>

            </>

          ) : activePage === "Parking" ? (

            simulated ? <Simulation state={modeState}/> : <ParkingPage />

          ) : activePage === "Sensors" ? (

            <SensorsPage />

          ) : activePage === "Barriers" ? (

            simulated ? <Simulation state={modeState}/> : <BarriersPage authorized={config.infrastructure.commands} />

          ) : activePage === "Reservations" ? (

            <ReservationsPage />

          ) : activePage === "Vehicles" ? (

            <VehiclesPage />

          ) : activePage === "Alerts" ? (
            <AlertsPage alerts={alerts} navigate={navigate} />
          ) : activePage === "AI Predictions" ? (
            <Suspense fallback={<p>Loading…</p>}><Predictions /></Suspense>
          ) : activePage === "Statistics" ? (
            <Suspense fallback={<p>Loading reports…</p>}><StatisticsPage /></Suspense>
          ) : activePage === "History" ? (
            <HistoryPage />
          ) : activePage === "Payments" ? (
            <PaymentsPage />
          ) : activePage === "Sessions" ? (

            <SessionsPage />

          ) : (
            <>{user.role==="admin" && <Simulation state={modeState} edit/>}<SettingsPage {...props} /></>
          )}
          </Suspense>
        </div>

      </main>

    </div>
  );
}

export default App;
