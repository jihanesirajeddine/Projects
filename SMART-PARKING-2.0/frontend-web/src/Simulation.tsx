import {useEffect,useState,useRef} from 'react'
import {api,message} from './services/api'
import './simulation.css'

type Mode='manual'|'auto'|'real'
type Config={mode:Mode,rev:number,seconds:number,bays?:Record<string,string>,locked?:string[],lane?:string}
const url='/api/v1/simulation'
export function useParkingMode(){
  const [cfg,set]=useState<Config>(), [offline,fail]=useState(false)
  const seq=useRef(0)
  useEffect(()=>{
    let alive=true
    async function read(){
      const id=++seq.current
      try{
        const {data}=await api.get<Config>(url,{timeout:2400})
        if(alive && id===seq.current){set(data);fail(false)}
      }catch{if(alive && id===seq.current)fail(true)}
    }
    void read()
    const t=setInterval(read,3000)
    return ()=>{alive=false;clearInterval(t)}
  },[])
  return {cfg,offline,accept:(data:Config)=>{seq.current++;set(data);fail(false)}}
}
export function Simulation({state,edit=false}:{state:ReturnType<typeof useParkingMode>,edit?:boolean}){
  const {cfg,offline,accept}=state
  const [seconds,input]=useState(''),[pending,wait]=useState(false),[err,error]=useState('')
  if(!cfg||offline)return <p role="status">{offline?'Mode unavailable · Check the API connection':'Loading mode…'}</p>
  const {mode,bays,rev}=cfg
  async function apply(next:Mode,place?:string){
    if(!cfg||pending)return
    const interval=next==='auto'&&!place&&seconds!==''?Number(seconds):cfg.seconds
    if(!Number.isInteger(interval)||interval<5||interval>3600){error('Choose 5 to 3600 whole seconds.');return}
    wait(true);error('')
    try{
      const r=await api.put<Config>(url,{mode:next,seconds:interval,rev,place,occupied:place?bays?.[place]!=='occupied':undefined})
      accept(r.data);input('')
    }catch(e){error(message(e))}finally{wait(false)}
  }
  return <section className="sim29">
    <small>{edit?'ADMINISTRATION · SITE MODE':'SIMULATED PARKING'}</small>
    <h2>{mode==='real'?'ESP32 · Live sensors':mode==='manual'?'Manual simulation':'Automatic simulation · '+cfg.seconds+' s'}</h2>
    {edit&&<>
      <div className="sim-actions">
        <button disabled={pending} aria-pressed={mode==='real'} onClick={()=>apply('real')}>ESP32</button>
        <button disabled={pending} aria-pressed={mode==='manual'} onClick={()=>apply('manual')}>Manual</button>
        <label>Interval (s) <input type="number" min="5" max="3600" value={seconds||cfg.seconds} onChange={e=>input(e.target.value)}/></label>
        <button disabled={pending} aria-pressed={mode==='auto'} onClick={()=>apply('auto')}>{mode==='auto'?'Apply interval':'Automatic'}</button>
      </div>
      <p>Applies to all devices. Automatic mode changes one bay per step, skipping protected bays. Manual changes restart the timer. Only an administrator can return to ESP32.</p>
    </>}
    {err&&<p role="alert">{err}</p>}
    {bays&&<>
      <div className="sim-grid">{Object.entries(bays).map(([p,s])=>
        <div key={p} className={'sim-'+s}>
          <b>{p}</b><strong>{s==='occupied'?'Occupied':s==='reserved'?'Reserved':'Available'}</strong>
          {edit&&(cfg.locked?.includes(p)?<span>Ticket protected</span>:<button disabled={pending} onClick={()=>apply(mode,p)}>{s==='occupied'?'Release':'Occupy'} {p}</button>)}
        </div>)}</div>
      <p>Future bookings are protected until arrival or cancellation. Use the mobile ticket for entry and exit. Bookings are saved in the active database.</p>
      <small>VIRTUAL GATES · {cfg.lane?cfg.lane.toUpperCase()+' OPEN':'CLOSED'}</small>
    </>}
  </section>
}
