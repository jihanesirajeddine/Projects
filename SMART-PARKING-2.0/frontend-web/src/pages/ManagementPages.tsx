import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, AlertTriangle, BarChart3, CheckCircle2, Clock3, CreditCard,
  Plus, RefreshCw, Search, Settings as SettingsIcon, ShieldCheck, Trash2,
  Pencil, X, Car, CalendarDays, History as HistoryIcon,
} from "lucide-react";
import { api } from "../services/api";
import "./ManagementPages.css";

type ModuleKey = "Barriers" | "Reservations" | "Sessions" | "Vehicles" | "Payments" | "History" | "Statistics" | "Settings";
type FieldType = "text" | "number" | "datetime-local" | "select" | "textarea";
interface FormField {
  name: string; label: string; type?: FieldType; required?: boolean;
  placeholder?: string; options?: { label: string; value: string }[];
  min?: number; maxLength?: number;
}
interface Column { key: string; label: string; kind?: "status" | "date" | "money" }
interface ModuleConfig {
  title: string; eyebrow: string; description: string; endpoint: string;
  singular: string; searchKeys: string[]; columns: Column[]; fields: FormField[];
  allowCreate?: boolean; allowEdit?: boolean; allowDelete?: boolean;
  emptyTitle: string; emptyDescription: string;
}
type RowData = Record<string, unknown>;
const places = ["P1", "P2", "P3", "P4"].map(value => ({ label: value, value }));

const configs: Record<ModuleKey, ModuleConfig> = {
  Barriers: {
    title: "Barriers Management", eyebrow: "SYSTEM CONTROL",
    description: "Monitor the entrance and exit barriers and their reported status.",
    endpoint: "/api/v1/barriers/status", singular: "barrier",
    searchKeys: ["barrier_code", "name", "status", "location"],
    columns: [
      { key: "barrier_code", label: "Barrier" }, { key: "location", label: "Location" },
      { key: "status", label: "Status", kind: "status" },
      { key: "last_changed_at", label: "Last update", kind: "date" },
    ],
    fields: [], emptyTitle: "No barrier status available",
    emptyDescription: "Barrier information will appear when the backend endpoint is available.",
  },
  Reservations: {
    title: "Reservations Management", eyebrow: "MANAGEMENT",
    description: "Create, review and manage planned parking reservations.",
    endpoint: "/api/v1/reservations/", singular: "reservation",
    searchKeys: ["reference", "vehicle_plate", "plate_number", "place_code", "status"],
    columns: [
      { key: "reference", label: "Reference" }, { key: "vehicle_plate", label: "Vehicle plate" },
      { key: "place_code", label: "Place" }, { key: "start_at", label: "Start", kind: "date" },
      { key: "end_at", label: "End", kind: "date" }, { key: "status", label: "Status", kind: "status" },
    ],
    fields: [
      { name: "vehicle_plate", label: "Vehicle plate", required: true, placeholder: "e.g. 12345-A-6" },
      { name: "place_code", label: "Parking place", type: "select", required: true, options: places },
      { name: "start_at", label: "Reservation start", type: "datetime-local", required: true },
      { name: "end_at", label: "Reservation end", type: "datetime-local", required: true },
      { name: "notes", label: "Notes", type: "textarea", maxLength: 1000 },
    ],
    allowCreate: true, allowEdit: true, allowDelete: true,
    emptyTitle: "No reservations found",
    emptyDescription: "Add a reservation to start managing planned parking visits.",
  },
  Sessions: {
    title: "Parking Sessions", eyebrow: "MANAGEMENT",
    description: "Track vehicle entry, parking duration, exit and payment status.",
    endpoint: "/api/v1/sessions/", singular: "session",
    searchKeys: ["reference", "vehicle_plate", "place_code", "status", "entry_source"],
    columns: [
      { key: "reference", label: "Reference" }, { key: "vehicle_plate", label: "Vehicle plate" },
      { key: "place_code", label: "Place" }, { key: "entry_source", label: "Source" },
      { key: "entry_at", label: "Entry", kind: "date" }, { key: "exit_at", label: "Exit", kind: "date" },
      { key: "status", label: "Status", kind: "status" },
      { key: "payment_status", label: "Payment", kind: "status" },
    ],
    fields: [
      { name: "reservation_id", label: "Reservation ID", type: "number", min: 1, placeholder: "Optional" },
      { name: "vehicle_plate", label: "Vehicle plate", placeholder: "e.g. 12345-A-6" },
      { name: "place_code", label: "Parking place", type: "select", required: true, options: places },
      { name: "entry_source", label: "Entry source", type: "select", required: true, options: [
        { label: "Anonymous", value: "ANONYMOUS" }, { label: "Reservation", value: "RESERVATION" },
        { label: "Manual", value: "MANUAL" },
      ]},
      { name: "notes", label: "Notes", type: "textarea", maxLength: 1000 },
    ],
    allowCreate: true, allowEdit: true, allowDelete: false,
    emptyTitle: "No parking sessions found",
    emptyDescription: "Sessions will appear when vehicles enter the parking area or are registered manually.",
  },
  Vehicles: {
    title: "Vehicles Management", eyebrow: "MANAGEMENT",
    description: "Manage registered vehicles and their identification information.",
    endpoint: "/api/v1/vehicles/", singular: "vehicle",
    searchKeys: ["plate_number", "vehicle_plate", "brand", "model", "color"],
    columns: [
      { key: "plate_number", label: "Plate number" }, { key: "brand", label: "Brand" },
      { key: "model", label: "Model" }, { key: "color", label: "Color" },
      { key: "user_id", label: "Owner ID" }, { key: "created_at", label: "Registered", kind: "date" },
    ],
    fields: [
      { name: "plate_number", label: "Vehicle plate", required: true, placeholder: "e.g. 12345-A-6", maxLength: 30 },
      { name: "brand", label: "Brand", placeholder: "e.g. Renault", maxLength: 80 },
      { name: "model", label: "Model", placeholder: "e.g. Clio", maxLength: 80 },
      { name: "color", label: "Color", placeholder: "e.g. White", maxLength: 40 },
    ],
    allowCreate: true, allowEdit: true, allowDelete: true,
    emptyTitle: "No vehicles found", emptyDescription: "Register a vehicle to get started.",
  },
  Payments: {
    title: "Payments Management", eyebrow: "MANAGEMENT",
    description: "Review parking charges, received amounts and outstanding balances.",
    endpoint: "/api/v1/payments/", singular: "payment",
    searchKeys: ["reference", "vehicle_plate", "payment_reference", "payment_status", "status"],
    columns: [
      { key: "reference", label: "Session / Reference" }, { key: "vehicle_plate", label: "Vehicle" },
      { key: "amount_due", label: "Amount due", kind: "money" },
      { key: "amount_paid", label: "Amount paid", kind: "money" },
      { key: "balance_due", label: "Balance", kind: "money" },
      { key: "payment_status", label: "Status", kind: "status" },
      { key: "payment_reference", label: "Payment reference" },
    ],
    fields: [], allowCreate: false, allowEdit: false, allowDelete: false,
    emptyTitle: "No payment records found",
    emptyDescription: "Payment records will appear after a parking session is settled.",
  },
  History: {
    title: "Parking History", eyebrow: "ANALYTICS",
    description: "Explore recent parking events and changes recorded by the system.",
    endpoint: "/api/v1/parking/history/", singular: "event",
    searchKeys: ["place_code", "event_type", "vehicle_plate", "reference"],
    columns: [
      { key: "place_code", label: "Place" }, { key: "event_type", label: "Event", kind: "status" },
      { key: "vehicle_plate", label: "Vehicle" }, { key: "occurred_at", label: "Date", kind: "date" },
    ],
    fields: [], allowCreate: false, allowEdit: false, allowDelete: false,
    emptyTitle: "No history events found",
    emptyDescription: "Parking events will be listed here as the system receives activity.",
  },
  Statistics: {
    title: "Parking Statistics", eyebrow: "ANALYTICS",
    description: "Review occupancy, parking activity and operational indicators.",
    endpoint: "/api/v1/statistics/", singular: "statistic",
    searchKeys: [], columns: [], fields: [], allowCreate: false, allowEdit: false, allowDelete: false,
    emptyTitle: "Statistics unavailable",
    emptyDescription: "Statistics will appear when the backend provides aggregated parking data.",
  },
  Settings: {
    title: "System Settings", eyebrow: "SYSTEM",
    description: "Review application connectivity and environment information.",
    endpoint: "/health", singular: "setting",
    searchKeys: [], columns: [], fields: [], allowCreate: false, allowEdit: false, allowDelete: false,
    emptyTitle: "System information unavailable",
    emptyDescription: "The health endpoint did not return system information.",
  },
};

function record(value: unknown): RowData {
  return value && typeof value === "object" ? value as RowData : {};
}
function normalizeRows(data: unknown): RowData[] {
  if (Array.isArray(data)) return data.map(record);
  const obj = record(data);
  for (const key of ["items", "results", "data", "records"]) {
    if (Array.isArray(obj[key])) return (obj[key] as unknown[]).map(record);
  }
  return Object.keys(obj).length ? [obj] : [];
}
function rowId(row: RowData): string | number | null {
  const id = row.id ?? row.vehicle_id ?? row.reservation_id ?? row.session_id;
  return typeof id === "string" || typeof id === "number" ? id : null;
}
function errorText(error: unknown): string {
  const e = error as { response?: { data?: { detail?: string; message?: string } }; message?: string };
  return e?.response?.data?.detail || e?.response?.data?.message || e?.message || "Unexpected error.";
}
function valueText(value: unknown, kind?: Column["kind"]): string {
  if (value === null || value === undefined || value === "") return "—";
  if (kind === "date") {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) :
      new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }
  if (kind === "money") {
    const amount = Number(value);
    return Number.isFinite(amount) ? `${amount.toFixed(2)} DH` : String(value);
  }
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
function Status({ value }: { value: unknown }) {
  const text = String(value ?? "UNKNOWN");
  const normalized = text.toLowerCase();
  const tone = ["active", "paid", "free", "available", "open", "connected", "completed", "closed"].includes(normalized)
    ? "success"
    : ["pending", "pending_entry", "payment_pending", "partial", "reserved", "occupied"].includes(normalized)
      ? "warning"
      : ["disputed", "unpaid", "failed", "offline", "error", "cancelled"].includes(normalized) ? "danger" : "neutral";
  return <span className={`mp-status ${tone}`}>{text.replaceAll("_", " ")}</span>;
}
function Metric({ label, value, icon }: { label: string; value: string | number; icon: ReactNode }) {
  return <div className="mp-metric"><div className="mp-metric-icon">{icon}</div><div><span>{label}</span><strong>{value}</strong></div></div>;
}

export default function ManagementPage({ page }: { page: ModuleKey }) {
  const config = configs[page];
  const [rows, setRows] = useState<RowData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RowData | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true); else setLoading(true);
    try {
      const response = await api.get(config.endpoint);
      setRows(normalizeRows(response.data));
      setError(null);
    } catch (err) {
      setRows([]);
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [config.endpoint]);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(row => config.searchKeys.some(key => String(row[key] ?? "").toLowerCase().includes(q)));
  }, [rows, search, config.searchKeys]);

  const create = () => { setEditing(null); setActionError(null); setForm({}); setModalOpen(true); };
  const edit = (row: RowData) => {
    setEditing(row); setActionError(null);
    const values: Record<string, string> = {};
    config.fields.forEach(field => { values[field.name] = row[field.name] == null ? "" : String(row[field.name]); });
    setForm(values); setModalOpen(true);
  };
  const close = () => { if (!saving) { setModalOpen(false); setEditing(null); } };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setActionError(null);
    const payload: Record<string, unknown> = {};
    config.fields.forEach(field => {
      const raw = form[field.name] ?? "";
      if (raw !== "") payload[field.name] = field.type === "number" ? Number(raw) : raw;
    });
    try {
      const id = editing ? rowId(editing) : null;
      if (editing && id !== null) await api.put(`${config.endpoint.replace(/\/$/, "")}/${id}`, payload);
      else await api.post(config.endpoint, payload);
      setModalOpen(false); setEditing(null); await load(true);
    } catch (err) { setActionError(errorText(err)); }
    finally { setSaving(false); }
  };

  const remove = async (row: RowData) => {
    const id = rowId(row);
    if (id === null) { setError("This record has no identifier and cannot be deleted."); return; }
    if (!window.confirm(`Delete this ${config.singular}? This action cannot be undone.`)) return;
    try { await api.delete(`${config.endpoint.replace(/\/$/, "")}/${id}`); await load(true); }
    catch (err) { setError(errorText(err)); }
  };

  if (page === "Statistics") return <SpecialPage page={page} config={config} rows={rows} loading={loading} error={error} refreshing={refreshing} onRefresh={() => void load(true)} />;
  if (page === "Settings") return <SpecialPage page={page} config={config} rows={rows} loading={loading} error={error} refreshing={refreshing} onRefresh={() => void load(true)} />;

  return <section className="mp-page">
    <div className="mp-page-heading">
      <div><span className="mp-eyebrow">{config.eyebrow}</span><h2>{config.title}</h2><p>{config.description}</p></div>
      <div className="mp-heading-actions">
        <button className="mp-button mp-button-light" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={17} className={refreshing ? "mp-spin" : ""} />Refresh</button>
        {config.allowCreate && <button className="mp-button mp-button-primary" onClick={create}><Plus size={18} />Add {config.singular}</button>}
      </div>
    </div>

    {error && <div className="mp-alert"><AlertTriangle size={18} /><div><strong>Unable to load {page.toLowerCase()} data.</strong><span>{error}</span></div></div>}

    <div className="mp-metrics-grid">
      <Metric label={`Total ${page}`} value={loading ? "—" : rows.length} icon={<Activity size={20} />} />
      {page === "Vehicles" && <>
        <Metric label="Registered vehicles" value={loading ? "—" : rows.filter(row => row.user_id != null).length} icon={<Car size={20} />} />
        <Metric label="Anonymous vehicles" value={loading ? "—" : rows.filter(row => row.user_id == null).length} icon={<Car size={20} />} />
      </>}
      {page === "Sessions" && <>
        <Metric label="Active sessions" value={loading ? "—" : rows.filter(row => String(row.status).toUpperCase() === "ACTIVE").length} icon={<Clock3 size={20} />} />
        <Metric label="Payment pending" value={loading ? "—" : rows.filter(row => String(row.status).toUpperCase() === "PAYMENT_PENDING").length} icon={<CreditCard size={20} />} />
      </>}
      {page === "Reservations" && <Metric label="Pending reservations" value={loading ? "—" : rows.filter(row => String(row.status).toLowerCase().includes("pending")).length} icon={<CalendarDays size={20} />} />}
    </div>

    <div className="mp-panel">
      <div className="mp-panel-header">
        <div><h3>{page === "History" ? "Event Log" : page === "Payments" ? "Payment Directory" : page === "Barriers" ? "Barrier Status" : `${page} Directory`}</h3><p>{filtered.length} {config.singular}{filtered.length === 1 ? "" : "s"} displayed</p></div>
        <label className="mp-search"><Search size={18} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${page.toLowerCase()}...`} /></label>
      </div>
      {loading ? <div className="mp-state"><RefreshCw className="mp-spin" size={28} /><strong>Loading data...</strong></div>
      : filtered.length === 0 ? <div className="mp-state">
        {page === "Vehicles" ? <Car size={34} /> : page === "History" ? <HistoryIcon size={34} /> : page === "Payments" ? <CreditCard size={34} /> : page === "Reservations" ? <CalendarDays size={34} /> : <ShieldCheck size={34} />}
        <strong>{search ? "No matching records" : config.emptyTitle}</strong><span>{search ? "Try another search term." : config.emptyDescription}</span>
        {config.allowCreate && !search && <button className="mp-button mp-button-primary" onClick={create}><Plus size={17} />Add {config.singular}</button>}
      </div> : <div className="mp-table-wrap"><table className="mp-table"><thead><tr>
        {config.columns.map(column => <th key={column.key}>{column.label}</th>)}
        {(config.allowEdit || config.allowDelete) && <th className="mp-actions-head">Actions</th>}
      </tr></thead><tbody>
        {filtered.map((row, index) => <tr key={String(rowId(row) ?? index)}>
          {config.columns.map(column => <td key={column.key}>{column.kind === "status" ? <Status value={row[column.key]} /> : valueText(row[column.key], column.kind)}</td>)}
          {(config.allowEdit || config.allowDelete) && <td><div className="mp-row-actions">
            {config.allowEdit && <button className="mp-icon-action" title="Edit" onClick={() => edit(row)}><Pencil size={16} /></button>}
            {config.allowDelete && <button className="mp-icon-action danger" title="Delete" onClick={() => void remove(row)}><Trash2 size={16} /></button>}
          </div></td>}
        </tr>)}
      </tbody></table></div>}
    </div>

    {modalOpen && <div className="mp-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="mp-modal" role="dialog" aria-modal="true" aria-labelledby="mp-modal-title">
        <div className="mp-modal-header"><div><span className="mp-eyebrow">{editing ? "UPDATE RECORD" : "NEW RECORD"}</span><h3 id="mp-modal-title">{editing ? `Edit ${config.singular}` : `Add ${config.singular}`}</h3></div><button className="mp-icon-action" onClick={close}><X size={19} /></button></div>
        <form onSubmit={submit}><div className="mp-form-grid">
          {config.fields.map(field => <label className={`mp-field ${field.type === "textarea" ? "wide" : ""}`} key={field.name}>
            <span>{field.label}{field.required ? " *" : ""}</span>
            {field.type === "textarea" ? <textarea value={form[field.name] ?? ""} onChange={event => setForm(current => ({ ...current, [field.name]: event.target.value }))} placeholder={field.placeholder} maxLength={field.maxLength} />
            : field.type === "select" ? <select value={form[field.name] ?? ""} onChange={event => setForm(current => ({ ...current, [field.name]: event.target.value }))} required={field.required}>
              <option value="">Select...</option>{(field.options ?? []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            : <input type={field.type ?? "text"} value={form[field.name] ?? ""} onChange={event => setForm(current => ({ ...current, [field.name]: event.target.value }))} placeholder={field.placeholder} required={field.required} min={field.min} maxLength={field.maxLength} />}
          </label>)}
        </div>
        {actionError && <div className="mp-form-error">{actionError}</div>}
        <div className="mp-modal-footer"><button type="button" className="mp-button mp-button-light" onClick={close} disabled={saving}>Cancel</button><button type="submit" className="mp-button mp-button-primary" disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : `Create ${config.singular}`}</button></div>
        </form>
      </div>
    </div>}
  </section>;
}

function SpecialPage({ page, config, rows, loading, error, refreshing, onRefresh }: {
  page: "Statistics" | "Settings"; config: ModuleConfig; rows: RowData[];
  loading: boolean; error: string | null; refreshing: boolean; onRefresh: () => void;
}) {
  const data = rows[0] ?? {};
  if (page === "Statistics") {
    const metrics = [
      { key: "total_places", label: "Total spaces", icon: <BarChart3 size={20} /> },
      { key: "free_places", label: "Available spaces", icon: <CheckCircle2 size={20} /> },
      { key: "occupied_places", label: "Occupied spaces", icon: <Car size={20} /> },
      { key: "occupancy_rate", label: "Occupancy rate", icon: <Activity size={20} />, suffix: "%" },
    ];
    return <section className="mp-page">
      <Heading config={config} refreshing={refreshing} onRefresh={onRefresh} />
      {error && <div className="mp-alert"><AlertTriangle size={18} /><div><strong>Statistics unavailable.</strong><span>{error}</span></div></div>}
      <div className="mp-metrics-grid mp-metrics-four">{metrics.map(metric => <Metric key={metric.key} label={metric.label} value={loading ? "—" : `${data[metric.key] ?? "—"}${metric.suffix ?? ""}`} icon={metric.icon} />)}</div>
      <div className="mp-panel"><div className="mp-panel-header"><div><h3>Operational indicators</h3><p>Values returned by the statistics API</p></div></div>
        {loading ? <div className="mp-state"><RefreshCw className="mp-spin" size={28} /><strong>Loading statistics...</strong></div>
        : !Object.keys(data).length ? <div className="mp-state"><BarChart3 size={34} /><strong>{config.emptyTitle}</strong><span>{config.emptyDescription}</span></div>
        : <div className="mp-kv-grid">{Object.entries(data).map(([key, value]) => <div className="mp-kv" key={key}><span>{key.replaceAll("_", " ")}</span><strong>{typeof value === "object" ? JSON.stringify(value) : String(value ?? "—")}</strong></div>)}</div>}
      </div>
    </section>;
  }

  const healthItems = [
    { key: "status", label: "Application status" }, { key: "database", label: "Database" },
    { key: "mqtt", label: "MQTT broker" }, { key: "database_name", label: "Database name" },
    { key: "database_user", label: "Database user" },
  ];
  return <section className="mp-page">
    <Heading config={config} refreshing={refreshing} onRefresh={onRefresh} />
    {error && <div className="mp-alert"><AlertTriangle size={18} /><div><strong>Unable to load system health.</strong><span>{error}</span></div></div>}
    <div className="mp-panel"><div className="mp-panel-header"><div><h3>Infrastructure health</h3><p>Live information from the FastAPI health endpoint</p></div><ShieldCheck size={21} /></div>
      {loading ? <div className="mp-state"><RefreshCw className="mp-spin" size={28} /><strong>Checking system...</strong></div>
      : <div className="mp-health-list">{healthItems.map(item => <div className="mp-health-row" key={item.key}><div><ShieldCheck size={18} /><span>{item.label}</span></div><strong>{healthValue(data[item.key])}</strong></div>)}</div>}
    </div>
    <div className="mp-panel"><div className="mp-panel-header"><div><h3>Frontend configuration</h3><p>Runtime connection settings</p></div><SettingsIcon size={21} /></div>
      <div className="mp-kv-grid">
        <div className="mp-kv"><span>API base URL</span><strong>{import.meta.env.VITE_API_BASE_URL?.trim() || "Relative URL (Vite proxy)"}</strong></div>
        <div className="mp-kv"><span>Environment</span><strong>{import.meta.env.MODE}</strong></div>
        <div className="mp-kv"><span>Application</span><strong>SMART PARKING 2.0</strong></div>
        <div className="mp-kv"><span>Version</span><strong>1.0.0</strong></div>
      </div>
    </div>
    <p className="mp-settings-note"><AlertTriangle size={16} /> Sensitive server configuration is not editable from this screen. Configure backend secrets in the backend environment file.</p>
  </section>;
}
function healthValue(value: unknown) { return value === undefined || value === null ? "Not provided" : String(value); }
function Heading({ config, refreshing, onRefresh }: { config: ModuleConfig; refreshing: boolean; onRefresh: () => void }) {
  return <div className="mp-page-heading"><div><span className="mp-eyebrow">{config.eyebrow}</span><h2>{config.title}</h2><p>{config.description}</p></div><button className="mp-button mp-button-light" onClick={onRefresh} disabled={refreshing}><RefreshCw size={17} className={refreshing ? "mp-spin" : ""} />Refresh</button></div>;
}
export type { ModuleKey as ManagementModuleKey };
