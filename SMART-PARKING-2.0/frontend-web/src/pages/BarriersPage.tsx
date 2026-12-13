import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock3,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Wifi,
  WifiOff,
} from "lucide-react";

import { api } from "../services/api";
import "./BarriersPage.css";

type BarrierMode = "AUTO" | "MANUAL";
type BarrierPosition = "OPEN" | "CLOSED" | "UNKNOWN";
type BarrierName = "entry" | "exit";
type BarrierAction = "OPEN" | "CLOSE";

interface BarrierStatus {
  mqtt_connected: boolean;
  device_online: boolean;
  mode: BarrierMode | "UNKNOWN";
  entry: BarrierPosition | null;
  exit: BarrierPosition | null;
  last_updated: string | null;
  stale: boolean;
}

function formatTimestamp(value: string | null) {
  if (!value) return "No status received";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No status received";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function BarriersPage({authorized}:{authorized:boolean}) {
  const [status, setStatus] = useState<BarrierStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadStatus = useCallback(async (manualRefresh = false) => {
    if (manualRefresh) setRefreshing(true);
    try {
      const response = await api.get<BarrierStatus>("/api/v1/barriers/status");
      setStatus(response.data);
      setError(null);
    } catch {
      setError("Impossible de récupérer l'état des barrières depuis le Backend.");
      setStatus(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void loadStatus(), 0);
    const interval = window.setInterval(() => void loadStatus(), 2500);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [loadStatus]);

  const deviceReady = Boolean(
    status?.mqtt_connected && status.device_online && !status.stale
  );
  const manualControlsEnabled = authorized && deviceReady && status?.mode === "MANUAL";

  async function verifyState(field:"mode" | BarrierName, expected:string){
    const before=status?.last_updated;
    setFeedback("Published · waiting for controller feedback…");
    for(let i=0;i<6;i++){
      await new Promise(resolve=>setTimeout(resolve,1000));
      const next=(await api.get<BarrierStatus>("/api/v1/barriers/status")).data;
      setStatus(next);
      if(next.device_online && next.last_updated!==before && next[field]===expected){
        setFeedback("Controller reports "+field+" · "+expected);
        return;
      }
    }
    setFeedback("No confirmation received. Check the controller before retrying.");
  }

  const changeMode = async (mode: BarrierMode) => {
    if (!authorized || !window.confirm("Switch barrier mode to " + mode + "?")) return;
    setBusyAction(`mode-${mode}`);
    setFeedback(null);
    setError(null);
    try {
      await api.post("/api/v1/barriers/mode", { mode });
      await verifyState("mode",mode);
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.detail ||
          "La demande de changement de mode n'a pas pu être envoyée."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const sendCommand = async (barrier: BarrierName, action: BarrierAction) => {
    if (!manualControlsEnabled || !window.confirm(action+" "+barrier+" barrier?")) return;
    const actionKey = `${barrier}-${action}`;
    setBusyAction(actionKey);
    setFeedback(null);
    setError(null);
    try {
      await api.post(
        "/api/v1/barriers/command", { barrier, action }
      );
      await verifyState(barrier,action==="OPEN"?"OPEN":"CLOSED");
    } catch (requestError: any) {
      setError(
        requestError?.response?.data?.detail ||
          "La commande n'a pas pu être envoyée."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const renderBarrierCard = (
    barrier: BarrierName,
    title: string,
    position: BarrierPosition | null
  ) => {
    const isOpen = position === "OPEN";
    const isKnown = position !== null && position !== "UNKNOWN";

    return (
      <article className="barrier-card" key={barrier}>
        <div className="barrier-card-top">
          <div className="barrier-card-heading">
            <div className="barrier-icon"><ShieldCheck size={21} /></div>
            <div>
              <span className="barrier-eyebrow">{barrier === "entry" ? "GATE 01" : "GATE 02"}</span>
              <h3>{title}</h3>
            </div>
          </div>
          <span className={`barrier-position ${!isKnown ? "unknown" : isOpen ? "open" : "closed"}`}>
            <span className="barrier-position-dot" />
            {position ?? "UNKNOWN"}
          </span>
        </div>

        <div className={`barrier-visual ${!isKnown ? "visual-unknown" : isOpen ? "visual-open" : "visual-closed"}`}>
          <div className="barrier-lane">
            <div className="barrier-post" />
            <div className={`barrier-arm ${isOpen ? "arm-open" : ""}`} />
            <div className="barrier-road-line" />
          </div>
          <div className="barrier-visual-caption">
            {isOpen ? "Passage autorisé" : isKnown ? "Passage fermé" : "En attente du signal ESP32"}
          </div>
        </div>

        <div className="barrier-actions">
          <button
            className="barrier-action-button open-button"
            onClick={() => void sendCommand(barrier, "OPEN")}
            disabled={!manualControlsEnabled || busyAction !== null}
          >
            {busyAction === `${barrier}-OPEN` ? <RefreshCw size={16} className="spin" /> : <ArrowUp size={16} />}
            Open
          </button>
          <button
            className="barrier-action-button close-button"
            onClick={() => void sendCommand(barrier, "CLOSE")}
            disabled={!manualControlsEnabled || busyAction !== null}
          >
            {busyAction === `${barrier}-CLOSE` ? <RefreshCw size={16} className="spin" /> : <ArrowDown size={16} />}
            Close
          </button>
        </div>
        {!manualControlsEnabled && (
          <p className="barrier-disabled-hint">
            {!authorized ? "Read only · Private MQTT and administrator access required." : !deviceReady
              ? "Contrôle indisponible : vérifiez la connexion ESP32 / MQTT."
              : "Passez en mode MANUAL pour utiliser les commandes."}
          </p>
        )}
      </article>
    );
  };

  return (
    <div className="barriers-page">
      <section className="barriers-intro">
        <div>
          <div className="barriers-kicker">ACCESS CONTROL</div>
          <h2>Barrier Management</h2>
          <p>Surveillez les barrières d'entrée et de sortie et gérez leur mode de fonctionnement.</p>
        </div>
        <button className="barriers-refresh" onClick={() => void loadStatus(true)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? "spin" : ""} />
          Refresh
        </button>
      </section>

      {error && <div className="barriers-alert error"><AlertTriangle size={18} />{error}</div>}
      {feedback && <div role="status" className="barriers-alert"><ShieldCheck size={18} />{feedback}</div>}

      <section className="barrier-connectivity-grid">
        <div className="barrier-connectivity-card">
          <div className="connectivity-icon"><Wifi size={19} /></div>
          <div><span>MQTT Broker</span><strong className={status?.mqtt_connected ? "text-online" : "text-offline"}>{status?.mqtt_connected ? "Connected" : "Disconnected"}</strong></div>
          {status?.mqtt_connected ? <Wifi size={17} className="text-online" /> : <WifiOff size={17} className="text-offline" />}
        </div>
        <div className="barrier-connectivity-card">
          <div className="connectivity-icon"><ShieldCheck size={19} /></div>
          <div><span>ESP32 Controller</span><strong className={status?.device_online ? "text-online" : "text-offline"}>{status?.device_online ? "Online" : "Offline / Unknown"}</strong></div>
          <span className={`mini-status-dot ${status?.device_online ? "online" : "offline"}`} />
        </div>
        <div className="barrier-connectivity-card">
          <div className="connectivity-icon"><Clock3 size={19} /></div>
          <div><span>Last status update</span><strong>{loading ? "Loading..." : formatTimestamp(status?.last_updated ?? null)}</strong></div>
        </div>
      </section>

      <section className="barrier-mode-panel">
        <div className="barrier-mode-copy">
          <div className="barrier-mode-icon"><Lock size={20} /></div>
          <div>
            <h3>Operating mode</h3>
            <p>{authorized ? "Automatic mode follows the sensors. Manual mode enables dashboard commands." : "Read only. Commands require an administrator and an authorized private MQTT connection."}</p>
          </div>
        </div>
        <div className="barrier-mode-controls">
          <button
            className={`mode-button ${status?.mode === "AUTO" ? "selected" : ""}`}
            onClick={() => void changeMode("AUTO")}
            disabled={!authorized || !deviceReady || busyAction !== null || status?.mode === "AUTO"}
          >
            <Lock size={16} /> AUTO
          </button>
          <button
            className={`mode-button ${status?.mode === "MANUAL" ? "selected" : ""}`}
            onClick={() => void changeMode("MANUAL")}
            disabled={!authorized || !deviceReady || busyAction !== null || status?.mode === "MANUAL"}
          >
            <Unlock size={16} /> MANUAL
          </button>
        </div>
        <div className={`mode-current ${status?.mode === "MANUAL" ? "manual" : status?.mode === "AUTO" ? "auto" : "unknown"}`}>
          Current: {status?.mode ?? "UNKNOWN"}
        </div>
      </section>

      <section className="barrier-cards-grid">
        {renderBarrierCard("entry", "Entry Barrier", status?.entry ?? null)}
        {renderBarrierCard("exit", "Exit Barrier", status?.exit ?? null)}
      </section>

      <section className="barriers-safety-note">
        <AlertTriangle size={19} />
        <div>
          <strong>Safety rules</strong>
          <p>Manual commands are available only when the ESP32 is online and MANUAL mode is confirmed. Opening the entry barrier is blocked when the parking is full or when recent availability data is missing. The ESP32 also applies its own opening and timeout checks.</p>
        </div>
      </section>
    </div>
  );
}

export default BarriersPage;
