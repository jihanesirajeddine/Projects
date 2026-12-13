import { useEffect, useRef, useState } from "react";
import { Car, CheckCircle2, ChevronLeft, ChevronRight, Download, History, RefreshCw, Search } from "lucide-react";
import { api } from "../services/api";
import "./HistoryPage.css";

type EventRow = { id: number; place_code: string; event_type: string; occurred_at: string };
type Result = { snapshot: number; total: number; occupied: number; freed: number; places: string[]; items: EventRow[] };
const current = ["P1", "P2", "P3", "P4"];
const initial = { scope: "current", place: "", kind: "", q: "", start: "", end: "" };
const base = "/api/v1/parking/history/";

function params(f: typeof initial) {
  const end = f.end ? new Date(f.end + "T00:00:00") : null;
  if (end) end.setDate(end.getDate() + 1);
  return {
    scope: f.scope, place: f.place || undefined, kind: f.kind || undefined,
    q: f.q.trim() || undefined,
    start: f.start ? new Date(f.start + "T00:00:00").toISOString() : undefined,
    end: end?.toISOString(),
  };
}

export default function HistoryPage() {
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [data, setData] = useState<Result>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const snapshot = useRef<number | undefined>(undefined);

  function update(changes: Partial<typeof initial>) {
    setPage(1);
    snapshot.current = undefined;
    setFilters({ ...filters, ...changes });
    setLoading(true);
    setExportError("");
  }

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setError("");
      if (filters.start && filters.end && filters.start > filters.end) {
        setError("Choose an end date on or after the start date.");
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const response = await api.get<Result>(base + "search", {
          signal: controller.signal,
          params: { ...params(filters), page, size, snapshot: snapshot.current },
        });
        if (controller.signal.aborted) return;
        snapshot.current = response.data.snapshot;
        setData(response.data);
      } catch {
        if (!controller.signal.aborted) setError("Unable to load history. Check the API and refresh.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.q ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page, size]);

  async function download() {
    setExportError("");
    setExporting(true);
    try {
      const response = await api.get<Blob>(base + "export.csv", {
        params: { ...params(filters), snapshot: data?.snapshot }, responseType: "blob", timeout: 120000,
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "parking-history-" + filters.scope + ".csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setExportError("CSV export failed. Try again or narrow the date range.");
    } finally { setExporting(false); }
  }

  const places = (data?.places ?? current).filter(p => filters.scope === "all" ||
    current.includes(p) === (filters.scope === "current"));
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / size));
  const ready = !loading && !error;
  return <section className="event-log">
    <header>
      <div><small>REPORTS / HISTORY</small><h2>Parking history</h2>
        <p>Space changes · {Intl.DateTimeFormat().resolvedOptions().timeZone} · CSV timestamps in UTC</p>
      </div>
      <div className="log-buttons">
        <button onClick={()=>update({})} disabled={loading}><RefreshCw size={16}/>Refresh</button>
        <button className="log-primary" disabled={!ready || !total || exporting} onClick={download}>
          <Download size={16}/>{exporting ? "Exporting…" : "Export CSV"}</button>
      </div>
    </header>
    <div className="log-summary">
      <article><History/>Matching events<strong>{ready ? total : "—"}</strong></article>
      <article><Car/>Occupied<strong>{ready ? data?.occupied : "—"}</strong></article>
      <article><CheckCircle2/>Released<strong>{ready ? data?.freed : "—"}</strong></article>
    </div>
    <article>
      <div className="log-filters">
        <label>Scope<select value={filters.scope} onChange={e=>update({scope:e.target.value,place:""})}>
          <option value="current">Current · P1–P4</option><option value="archived">Archived spaces</option><option value="all">All spaces</option>
        </select></label>
        <label>Space<select value={filters.place} onChange={e=>update({place:e.target.value})}>
          <option value="">Any space</option>{places.map(p=><option key={p}>{p}</option>)}
        </select></label>
        <label>Event<select value={filters.kind} onChange={e=>update({kind:e.target.value})}>
          <option value="">All events</option><option value="occupied">Occupied</option><option value="freed">Released</option>
        </select></label>
        <label>From<input type="date" value={filters.start} onChange={e=>update({start:e.target.value})}/></label>
        <label>Through<input type="date" value={filters.end} onChange={e=>update({end:e.target.value})}/></label>
      </div>
      <div className="log-tools">
        <label><Search size={16}/><input type="search" maxLength={80} aria-label="Search events" placeholder="Event ID, space or event" value={filters.q} onChange={e=>update({q:e.target.value})}/></label>
        <button onClick={()=>update(initial)}>Reset filters</button>
      </div>
      {(error || exportError) && <p role="alert">{error || exportError}</p>}
      {loading && <p role="status">Loading events…</p>}
      {ready && !total && <p role="status">No events match these filters.</p>}
      {ready && total>0 && <>
        <div className="log-scroll"><table>
          <thead><tr><th>Event ID</th><th>Space</th><th>Event</th><th>Date</th><th>Time</th></tr></thead>
          <tbody>{data?.items.map(row=>{
            const time = new Date(row.occurred_at);
            return <tr key={row.id}><td>#{row.id}</td><td><b>{row.place_code}</b>
              {!current.includes(row.place_code) && <em>Archived</em>}</td>
              <td><span data-kind={row.event_type}>{row.event_type==="occupied"?"Occupied":row.event_type==="freed"?"Released":row.event_type}</span></td>
              <td>{time.toLocaleDateString("fr-FR")}</td><td>{time.toLocaleTimeString("fr-FR")}</td></tr>;
          })}</tbody>
        </table></div>
        <div className="log-tools">
          <label>Rows<select value={size} onChange={e=>{setSize(Number(e.target.value));setPage(1);}}>
            {[10,20,50,100].map(n=><option key={n}>{n}</option>)}
          </select></label>
          <div className="log-buttons">
            <button aria-label="Previous page" disabled={page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button>
            <span>Page {page} of {pages}</span>
            <button aria-label="Next page" disabled={page>=pages} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button>
          </div>
        </div>
      </>}
    </article>
  </section>;
}
