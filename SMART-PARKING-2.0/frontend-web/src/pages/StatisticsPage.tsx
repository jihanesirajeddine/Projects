import { useEffect, useState } from "react";
import { BarChart, Bar, LineChart, Line, ResponsiveContainer, Tooltip, CartesianGrid, XAxis, YAxis } from "recharts";
import { Download, Printer, RefreshCw } from "lucide-react";
import { api } from "../services/api";
import "./StatisticsPage.css";

type Daily = { day:string; samples:number; occupancy:number|null; sessions:number; revenue:number; reservations:number };
type Hour = { hour:number; occupancy:number|null; samples:number };
type Report = {
  start:string; end:string; timezone:string; occupancy:number|null; samples:number;
  revenue:number; sessions:number; minutes:number|null; exits:number;
  daily:Daily[]; hourly:Hour[]; monthly:Record<string, number>; spaces:Record<string, number>;
  bookings:Record<string, number>; methods:Record<string, number>;
};
const money = (n:number) => Number(n).toFixed(2)+" DH";
const pct = (n:number|null) => n===null ? "—" : n+"%";
const hour = (n:number) => String(n).padStart(2,"0")+":00";
function period(length:number) {
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Casablanca"}).format(new Date());
  const start = new Date(today+"T00:00:00Z");
  start.setUTCDate(start.getUTCDate()-length+1);
  return {start:start.toISOString().slice(0,10), end:today};
}
function csv(r:Report) {
  const lines = [
    ["Smart Parking 2.0",r.start,r.end,r.timezone],
    ["Average occupancy (%)","Samples","Receipts (DH)","Entries","Exits","Average stay (minutes)"],
    [r.occupancy,r.samples,Number(r.revenue).toFixed(2),r.sessions,r.exits,r.minutes],[],
    ["Day","Occupancy (%)","Samples","Entries","Bookings starting","Receipts (DH)"],
    ...r.daily.map(d=>[d.day,d.occupancy,d.samples,d.sessions,d.reservations,Number(d.revenue).toFixed(2)]),
    [],["Hour","Occupancy (%)","Samples"],...r.hourly.map(h=>[hour(h.hour),h.occupancy,h.samples]),
    [],["Month","Receipts (DH)"],...Object.entries(r.monthly),
    [],["Space","Occupancy events"],...Object.entries(r.spaces),
    [],["Method","Receipts (DH)"],...Object.entries(r.methods),
    [],["Booking status","Count"],...Object.entries(r.bookings),
  ];
  const content = lines.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(";")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\ufeff",content],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url; link.download="smart-parking-"+r.start+"-"+r.end+".csv";
  link.click(); setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function Trend({title,points,color,percent=false}:{
  title:string; points:{label:string; value:number|null}[]; color:string; percent?:boolean;
}) {
  const axes = <>
    <CartesianGrid vertical={false} stroke="#edf1f7"/>
    <XAxis dataKey="label" tick={{fontSize:11}} minTickGap={18} tickLine={false} axisLine={false}/>
    <YAxis width={48} tick={{fontSize:11}} axisLine={false} tickLine={false}
      domain={percent?[0,100]:[0,"auto"]} unit={percent?"%":""} allowDecimals={false}/>
    <Tooltip/>
  </>;
  return <article><h3>{title}</h3>
    {points.every(p=>p.value===null)?<p className="rp-empty">No valid measurements for this period.</p>:
      <ResponsiveContainer width="100%" height={200} minWidth={0}>
        {percent ? <LineChart data={points}>{axes}
          <Line isAnimationActive={false} name="Occupancy" dataKey="value" unit="%" stroke={color} strokeWidth={2.5} dot={{r:2}} connectNulls={false}/>
        </LineChart> : <BarChart data={points}>{axes}
          <Bar isAnimationActive={false} name={title} dataKey="value" fill={color} maxBarSize={34} radius={[4,4,0,0]}/>
        </BarChart>}
      </ResponsiveContainer>}
  </article>;
}

function Breakdown({title,values,currency=false}:{title:string;values:Record<string,number>;currency?:boolean}) {
  const top=Math.max(1,...Object.values(values).map(Number));
  return <article><h3>{title}</h3>{Object.entries(values).sort((a,b)=>Number(b[1])-Number(a[1])).map(([k,v])=>
    <div className="rp-row" key={k}><span>{k}</span><meter min={0} max={top} value={Number(v)} aria-label={k}/><b>{currency?money(v):v}</b></div>
  )}</article>;
}

export default function StatisticsPage(){
  const [range,setRange]=useState(()=>period(30));
  const [draft,setDraft]=useState(range);
  const [report,setReport]=useState<Report>();
  const [error,setError]=useState("");
  const [monthly,setMonthly]=useState(false);
  const invalid=!draft.start || !draft.end || draft.start>draft.end ||
    Date.parse(draft.end)-Date.parse(draft.start)>365*86400000;
  useEffect(()=>{
    const controller=new AbortController();
    api.get<Report>("/api/v1/statistics/report",{params:range,signal:controller.signal,timeout:60000})
      .then(res=>{if(!controller.signal.aborted)setReport(res.data);})
      .catch(()=>{if(!controller.signal.aborted)setError("Could not load report. Check FastAPI and migration 004, then retry.");});
    return ()=>controller.abort();
  },[range]);
  function apply(next:typeof range){
    setError("");setReport(undefined);setDraft(next);setRange({...next});
  }
  const r=report;
  const peak=r?.hourly.filter(h=>h.occupancy!==null).sort((a,b)=>Number(b.occupancy)-Number(a.occupancy))[0];
  return <section className="rp">
    <header><div><small>SMART PARKING 2.0 / REPORTS</small><h2>Statistics & reports</h2>
      <p>{range.start} — {range.end} · Africa/Casablanca</p></div>
      <div className="rp-actions">
        <button disabled={!r} onClick={()=>r && csv(r)}><Download size={15}/>CSV</button>
        <button disabled={!r} onClick={()=>window.print()}><Printer size={15}/>Print / PDF</button>
      </div>
    </header>
    <form onSubmit={e=>{e.preventDefault();if(!invalid)apply(draft);}}>
      {[7,30,90].map(n=><button type="button" key={n} onClick={()=>apply(period(n))}>{n} days</button>)}
      <label>From<input type="date" required value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/></label>
      <label>Through<input type="date" required value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/></label>
      <button disabled={invalid} className="rp-apply"><RefreshCw size={14}/>Apply</button>
      {invalid && <span role="alert">Choose 1 to 366 consecutive days.</span>}
    </form>
    {error ? <p role="alert">{error}</p> : !r ? <p role="status">Preparing report…</p> : <>
      <div className="rp-kpis">
        <article>Average occupancy<strong>{pct(r.occupancy)}</strong>{r.samples.toLocaleString()} valid samples</article>
        <article>Payments received<strong>{money(r.revenue)}</strong>By payment date</article>
        <article>Parking sessions<strong>{r.sessions}</strong>Confirmed entries</article>
        <article>Average stay<strong>{r.minutes===null?"—":r.minutes+" min"}</strong>{r.exits} confirmed exits</article>
      </div>
      <div className="rp-grid">
        <Trend title="Daily occupancy" color="#3769da" percent points={r.daily.map(d=>({label:d.day.slice(5),value:d.occupancy}))}/>
        <div className="rp-revenue"><button onClick={()=>setMonthly(!monthly)}>{monthly?"Show days":"Show months"}</button>
          <Trend title={monthly?"Monthly receipts (DH)":"Daily receipts (DH)"} color="#139775"
            points={monthly?Object.entries(r.monthly).map(([label,n])=>({label,value:Number(n)})):
              r.daily.map(d=>({label:d.day.slice(5),value:Number(d.revenue)}))}/></div>
        <Trend title="Sessions by entry date" color="#7266da" points={r.daily.map(d=>({label:d.day.slice(5),value:d.sessions}))}/>
        <Trend title={peak?"Peak hour · "+hour(peak.hour)+" · "+pct(peak.occupancy):"Occupancy by hour"} percent color="#d78417"
          points={r.hourly.map(h=>({label:hour(h.hour),value:h.occupancy}))}/>
        <Breakdown title="Occupancy events by space" values={r.spaces}/>
        <Breakdown title="Payments by method" values={r.methods} currency/>
        <Breakdown title={"Bookings by start date · "+Object.values(r.bookings).reduce((a,b)=>a+b,0)} values={r.bookings}/>
        <article><h3>Monthly receipts · selected dates</h3>{Object.entries(r.monthly).map(([m,v])=>
          <div className="rp-row" key={m}><span>{m}</span><b>{money(v)}</b></div>)}</article>
      </div>
      <p>Occupancy averages four-space readings. Gaps indicate missing measurements. Peak hour uses the highest measured average. Booking counts use current status.</p>
      <article className="rp-table"><h3>Daily breakdown</h3><table>
        <thead><tr>{["Date","Occupancy","Samples","Entries","Bookings","Received"].map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody>{r.daily.map(d=><tr key={d.day}><td>{d.day}</td><td>{pct(d.occupancy)}</td><td>{d.samples}</td>
          <td>{d.sessions}</td><td>{d.reservations}</td><td>{money(d.revenue)}</td></tr>)}</tbody>
      </table></article>
    </>}
  </section>;
}
