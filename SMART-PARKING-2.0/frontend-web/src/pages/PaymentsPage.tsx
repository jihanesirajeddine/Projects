import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { isAxiosError } from "axios";
import { Banknote, Clock, Printer, ReceiptText, RefreshCw, Search, X } from "lucide-react";
import { api } from "../services/api";
import "./PaymentsPage.css";

type Bill = {
  session_id: number; reference: string; vehicle_plate: string | null;
  place_code: string; customer_name: string | null; booking: string | null;
  entry_at: string; exit_at: string | null; total_due: number | null;
  paid_after: number; balance: number | null;
};
type Receipt = Omit<Bill, "balance"> & {
  receipt_id: string; amount: number; method: string;
  external_ref: string | null; recorded_at: string;
};
type Overview = { hourly_rate: number; pending: Bill[]; receipts: Receipt[] };
const money = (n: number | null) => n == null ? "—" : Number(n).toFixed(2) + " DH";
const date = (s: string | null) => s ? new Date(s).toLocaleString("fr-FR") : "—";
const minutes = (s: Bill | Receipt) => s.exit_at && s.entry_at
  ? Math.ceil((Date.parse(s.exit_at) - Date.parse(s.entry_at)) / 60000) + " min" : "—";

export default function PaymentsPage() {
  const [data, setData] = useState<Overview>();
  const [tab, setTab] = useState<"pending" | "receipts">("pending");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bill, setBill] = useState<Bill>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [ref, setRef] = useState("");
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setData((await api.get<Overview>("/api/v1/payments/")).data);
    } catch {
      setError("Could not load payments. Check the API and database migration 004.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer); }, []);

  function open(row: Bill) {
    setBill(row);
    setAmount(Number(row.balance).toFixed(2));
    setMethod("CASH");
    setRef("");
    setWarning("");
    setKey(crypto.randomUUID());
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!bill || saving) return;
    setSaving(true);
    setWarning("");
    try {
      const response = await api.post<Receipt>("/api/v1/payments/", {
        session_id: bill.session_id, amount, expected_balance: bill.balance,
        method, receipt_id: key, external_ref: ref.trim() || null,
      });
      setBill(undefined);
      setReceipt(response.data);
      await load();
    } catch (err) {
      const detail = isAxiosError(err) && err.response?.data?.detail;
      setWarning(typeof detail === "string" ? detail :
        "Payment not confirmed. Check receipts before recording again.");
    } finally { setSaving(false); }
  }
  const pending = data?.pending ?? [];
  const receipts = data?.receipts ?? [];
  const rows = (tab === "pending" ? pending : receipts).filter(row => {
    const kind = "method" in row ? row.method : !row.exit_at ? "Waiting" : row.paid_after > 0 ? "Partial" : "Unpaid";
    return (!filter || kind === filter) &&
      Object.values(row).join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });
  const close = () => { if (!saving) { setReceipt(undefined); setBill(undefined); } };
  return <section className="cash">
    <header><div><small>MANAGEMENT / PAYMENTS</small><h2>Payments & receipts</h2>
      <p>{data && money(data.hourly_rate) + " per started hour for new entries · "}Final amount calculated at confirmed exit.</p></div>
      <button disabled={loading} onClick={load}><RefreshCw size={16}/> Refresh</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className="cash-metrics">
      <article><Banknote/>Recorded payments<strong>{data ? money(receipts.reduce((n,r)=>n + Number(r.amount),0)) : "—"}</strong></article>
      <article><Clock/>Outstanding after exit<strong>{data ? money(pending.reduce((n,r)=>n + Number(r.balance),0)) : "—"}</strong></article>
      <article><ReceiptText/>Receipts issued<strong>{data ? receipts.length : "—"}</strong></article>
    </div>
    <article>
      <div className="cash-tools">
        {(["pending","receipts"] as const).map(t=><button key={t} aria-pressed={tab===t}
          onClick={()=>{setTab(t);setFilter("");setQuery("");}}>
          {t==="pending" ? "To collect" : "Receipts"}</button>)}
        <label><Search size={16}/><input aria-label="Search" placeholder="Session, plate, reference…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <select aria-label="Filter" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="">All {tab==="pending"?"statuses":"methods"}</option>
          {(tab==="pending"?["Waiting","Partial","Unpaid"]:["CASH","CARD","TRANSFER"]).map(item=><option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="cash-scroll"><table><thead><tr>
        <th>Session / Place</th><th>Customer / Plate</th><th>{tab==="pending"?"Exit":"Recorded"}</th>
        <th>{tab==="pending"?"Total":"Method"}</th><th>{tab==="pending"?"Balance":"Payment"}</th><th>Action</th>
      </tr></thead><tbody>
        {rows.map(row=><tr key={"receipt_id" in row?row.receipt_id:row.session_id}>
          <td><b>{row.reference}</b><span>{row.place_code} · {minutes(row)}</span></td>
          <td>{row.customer_name || "Walk-in"}<span>{row.vehicle_plate || "No plate"}</span></td>
          {"receipt_id" in row ? <>
            <td>{date(row.recorded_at)}</td><td>{row.method}<span>{row.external_ref}</span></td>
            <td><b>{money(row.amount)}</b></td><td><button onClick={()=>setReceipt(row)}>View receipt</button></td>
          </> : <>
            <td>{date(row.exit_at)}</td><td>{money(row.total_due)}</td><td><b>{money(row.balance)}</b>
              <span>{!row.exit_at ? "Awaiting exit" : row.paid_after>0 ? "Partial":"Unpaid"}</span></td>
            <td>{row.balance != null && row.balance>0 ? <button disabled={loading || !!error} onClick={()=>open(row)}>Record payment</button>
              : row.exit_at ? "Review session" : "Confirm in Sessions"}</td>
          </>}
        </tr>)}
      </tbody></table></div>
      {loading ? <p role="status">Loading…</p> : !rows.length && !error && <p>No matching records.</p>}
    </article>
    {(bill || receipt) && createPortal(<dialog className="cash cash-modal"
      ref={node=>{if(node && !node.open)node.showModal();}} aria-label={bill?"Record payment":"Payment receipt"}
      onCancel={e=>{e.preventDefault();close();}}>
      <button className="cash-close" aria-label="Close" onClick={close} disabled={saving}><X size={16}/></button>
      {bill && <form onSubmit={submit}>
        <small>{bill.reference} · {bill.place_code}</small><h2>Record payment</h2>
        <p>{bill.vehicle_plate} · {minutes(bill)} · Balance {money(bill.balance)}</p>
        <label>Amount received (DH)<input type="number" required min="0.01" max={bill.balance ?? 0} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label>Method<select value={method} onChange={e=>{setMethod(e.target.value);setRef("");}}>
          <option value="CASH">Cash</option><option value="CARD">External card terminal</option><option value="TRANSFER">Bank transfer</option>
        </select></label>
        {method!=="CASH" && <label>External reference<input required maxLength={100} value={ref} onChange={e=>setRef(e.target.value)} placeholder="Transaction ID only"/></label>}
        <label className="cash-check"><input required type="checkbox"/> I have received this amount. No card will be charged.</label>
        {warning && <p role="alert">{warning}</p>}
        <button disabled={saving} type="submit">{saving?"Saving…":"Save & issue receipt"}</button>
      </form>}
      {receipt && <>
        <small>SMART PARKING 2.0</small><h2>Payment receipt</h2>
        <p>{receipt.receipt_id}</p><p>{date(receipt.recorded_at)}</p>
        <dl>{Object.entries({
          Session:receipt.reference, Booking:receipt.booking, Customer:receipt.customer_name,
          Vehicle:receipt.vehicle_plate, Place:receipt.place_code, Entry:date(receipt.entry_at),
          Exit:date(receipt.exit_at), Duration:minutes(receipt), Method:receipt.method,
          Reference:receipt.external_ref, Total:money(receipt.total_due),
          "This payment":money(receipt.amount),"Paid to date":money(receipt.paid_after),
          "Balance at issue":money(Number(receipt.total_due)-receipt.paid_after),
          Status:Number(receipt.total_due)===Number(receipt.paid_after)?"Paid":"Partial"
        }).map(([k,v])=>v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <button onClick={()=>window.print()}><Printer size={16}/> Print / PDF</button>
      </>}
    </dialog>,document.body)}
  </section>;
}
