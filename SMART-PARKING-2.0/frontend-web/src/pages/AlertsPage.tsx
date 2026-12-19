import { tabs, size, type View, type useAlerts } from "./useAlerts";
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, ChevronRight, RefreshCw } from "lucide-react";
import "./AlertsPage.css";
const paths: Record<string,string> = {payment:"Payments", capacity:"Parking", device:"Barriers", sensor:"Sensors", mqtt:"Dashboard"};
const stamp = (date:string) => new Date(date).toLocaleString("fr-FR");
export default function AlertsPage({alerts:a,navigate}:{
  alerts:ReturnType<typeof useAlerts>; navigate:(page:string)=>void
}) {
  const s=a.summary;
  const pages=Math.max(1,Math.ceil((a.list?.total??0)/size));
  return <section className="alerts-page">
    <header>
      <div><small>OPERATIONS / ALERTS</small><h2>Notification center</h2>
        <p aria-live="polite">{a.failed?"Monitoring unavailable":s?.last_scan ?
          "Last check · "+stamp(s.last_scan) : "Waiting for the first check…"}</p>
      </div>
      <div className="alerts-tools">
        <button onClick={a.refresh}><RefreshCw size={15}/>Refresh</button>
        <button disabled={a.failed || a.saving || !s?.unread} onClick={()=>void a.mark()}><CheckCheck size={16}/>Mark all as read</button>
      </div>
    </header>
    {a.failed ? <p role="alert">Cannot reach alerts. Check FastAPI and migration 006. Displayed records may be outdated.</p> :
     s && !s.monitoring && <p role="status">{s.last_scan ? "Monitoring delayed. Check the backend logs." :
        "Monitoring starts 15 seconds after FastAPI starts."}</p>}
    {a.error && <p role="alert">{a.error}</p>}
    <div className="alerts-summary">
      {(["unread","active","critical","resolved"] as const).map(key=>
        <button key={key} onClick={()=>a.select(key)} data-view={key}>
          {key==="resolved"?<CheckCircle2/>:key==="unread"?<Bell/>:<AlertTriangle/>}
          {tabs[key]}<strong>{s && !a.failed ? s[key] : "—"}</strong>
        </button>)}
    </div>
    <article>
      <div className="alerts-tools">
        {(Object.keys(tabs) as View[]).map(v=><button key={v} aria-pressed={v===a.view} onClick={()=>a.select(v)}>{tabs[v]}</button>)}
      </div>
      <p>Active incidents appear first. Short signal interruptions are filtered. Select Resolved for the archive.</p>
      {!a.list && !a.failed && <p role="status">Loading alerts…</p>}
      {a.list && !a.list.total && !a.failed && <p className="alerts-empty">No alerts in this view.</p>}
      {a.list?.items.map(row=>
        <div className="alerts-row" key={row.id} data-level={row.resolved_at?"resolved":row.severity}>
          <div className="alerts-symbol">{row.resolved_at?<CheckCircle2 size={19}/>:<AlertTriangle size={19}/>}</div>
          <div>
            <div className="alerts-title"><h3>{row.title}</h3>
              <span>{row.resolved_at?"Resolved":row.severity}</span>{!row.resolved_at && !row.read_at && <b>Unread</b>}
            </div>
            <p>{row.description}</p>
            <div className="alerts-meta">#{row.id} · {row.source} · {stamp(row.created_at)}
              {row.resolved_at && " · Resolved "+stamp(row.resolved_at)}</div>
          </div>
          <div className="alerts-tools">
            {!row.resolved_at && !row.read_at && <button disabled={a.saving || a.failed} onClick={()=>void a.mark(row.id)}>Mark read</button>}
            {paths[row.kind] && <button onClick={()=>navigate(paths[row.kind])}>{paths[row.kind]}<ChevronRight size={14}/></button>}
          </div>
        </div>)}
      {pages>1 && <div className="alerts-tools">
        <button disabled={a.page<=1} onClick={()=>a.select(a.view,a.page-1)}>Previous</button>
        Page {a.page} of {pages}
        <button disabled={a.page>=pages} onClick={()=>a.select(a.view,a.page+1)}>Next</button>
      </div>}
    </article>
  </section>;
}
