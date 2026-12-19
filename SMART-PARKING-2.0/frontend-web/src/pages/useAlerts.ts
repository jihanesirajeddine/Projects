import { useState, useEffect, useCallback } from "react";
import { api } from "../services/api";

type Summary = {
  unread: number; active: number; critical: number; resolved: number;
  latest_id: number; monitoring: boolean; last_scan: string | null;
};
type Incident = {
  id: number; kind: string; severity: string; source: string; title: string;
  description: string; created_at: string; read_at: string | null; resolved_at: string | null;
};
type Result = { items: Incident[]; total: number };
export const tabs = {all:"All", unread:"Unread", active:"Active", critical:"Critical", resolved:"Resolved"};
export type View = keyof typeof tabs;
const root = "/api/v1/alerts";
export const size = 20;

export function useAlerts(visible:boolean) {
  const [view,setView] = useState<View>("active");
  const [page,setPage] = useState(1);
  const [summary,setSummary] = useState<Summary>();
  const [list,setList] = useState<Result>();
  const [failed,setFailed] = useState(false);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  const refresh = useCallback(()=>setRevision(v=>v+1),[]);

  useEffect(()=>{
    const controller = new AbortController();
    const signal = controller.signal;
    let timer: number | undefined;
    async function poll(){
      try {
        const [stats,items] = await Promise.all([
          api.get<Summary>(root+"/summary",{signal}),
          visible ? api.get<Result>(root+"/",{params:{view,page,size},signal}) : undefined,
        ]);
        if (signal.aborted) return;
        setSummary(stats.data);
        setFailed(false);
        if (items) {
          const last = Math.max(1,Math.ceil(items.data.total/size));
          if (page>last) {setList(undefined);setPage(last);}
          else setList(items.data);
        }
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) timer=window.setTimeout(poll,5000);
      }
    }
    void poll();
    return ()=>{controller.abort();window.clearTimeout(timer);};
  },[visible,view,page,revision]);

  async function mark(id?:number) {
    if (!summary || saving) return;
    setSaving(true);
    setError("");
    try {
      await api.patch(id ? root+"/"+id+"/read" : root+"/read-all?through_id="+summary.latest_id);
      refresh();
    } catch {
      setError("Unable to mark alerts as read. Please retry.");
    } finally {setSaving(false);}
  }
  function select(next:View,number=1) {
    setView(next);setPage(number);setList(undefined);setError("");refresh();
  }
  return {summary,list,view,page,failed,saving,error,refresh,mark,select};
}

