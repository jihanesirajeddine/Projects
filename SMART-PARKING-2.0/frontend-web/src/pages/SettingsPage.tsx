import {useEffect,useState,type FormEvent} from "react";
import {RefreshCw, ShieldCheck} from "lucide-react";
import {api,message} from "../services/api";
import type {User,Config,AccessProps} from "./Access";
type Account=Pick<User,"id"|"role"|"username">&{active:boolean};
const roles=["admin","operator","viewer"];
const fields=[
  ["hourly_rate","Hourly rate (DH)",0.01,99999.99,0.01],
  ["grace_minutes","Free stay threshold (min)",0,60,1],
  ["max_booking_hours","Max booking (hours, 0 = unlimited)",0,8760,1],
  ["sensor_seconds","Missing sensor alert (sec)",5,300,1],
  ["payment_minutes","Payment alert delay (min)",0,1440,1],
] as const;
export default function SettingsPage({user,config,setUser,setConfig,logout}:AccessProps){
  const admin=user.role==="admin";
  const [site,setSite]=useState(config.site);
  const [users,setUsers]=useState<Account[]>([]);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [infra,setInfra]=useState(config.infrastructure);
  const [offline,setOffline]=useState(false);
  const [tab,setTab]=useState("Parking");
  const [preferences,setPreferences]=useState({badge:user.badge,compact:user.compact});
  const loadUsers=async()=>setUsers((await api.get<Account[]>("/api/v1/auth/users")).data);
  useEffect(()=>{
    const first=window.setTimeout(()=>{if(admin)void loadUsers().catch(e=>setError(message(e)));},0);
    const poll=()=>api.get<Config>("/api/v1/settings/").then(r=>{setInfra(r.data.infrastructure);setOffline(false);}).catch(()=>setOffline(true));
    void poll();const timer=setInterval(poll,10000);return ()=>{clearTimeout(first);clearInterval(timer);};
  },[admin]);
  async function run(action:()=>Promise<void>,success="Saved"){
    setError("");setNotice("");setBusy(true);
    try{await action();setNotice(success);}catch(err){setError(message(err));}finally{setBusy(false);}
  }
  function submit(e:FormEvent<HTMLFormElement>,action:(values:Record<string,FormDataEntryValue>)=>Promise<void>){
    e.preventDefault();const form=e.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    void run(async()=>{await action(values);form.reset();});
  }
  function update(account:Account,change:Partial<Account>){
    void run(async()=>{
      await api.patch("/api/v1/auth/users/"+account.id,{role:account.role,active:account.active,...change});
      await loadUsers();
    });
  }
  return <section className="prefs">
    <header><div><small>ADMINISTRATION</small><h2>Settings</h2></div>
      <button disabled={busy} onClick={()=>void run(async()=>{
        const next=(await api.get<Config>("/api/v1/settings/")).data;
        setConfig(next);setSite(next.site);setInfra(next.infrastructure);if(admin)await loadUsers();
      },"Settings reloaded")}><RefreshCw size={15}/>Reload</button></header>
    <nav>{["Parking","Profile","Infrastructure",...(admin?["Users"]:[])].map(name=>
      <button key={name} aria-pressed={tab===name} onClick={()=>{setTab(name);setError("");setNotice("");}}>{name}</button>)}</nav>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {tab==="Parking" && <article><h3>Parking & billing</h3>
      <p>{admin?"Changes apply to new entries. Existing sessions retain their rate.":"Only administrators can change these settings."}</p>
      <form onSubmit={e=>{e.preventDefault();void run(async()=>{
        const saved=(await api.put<Config>("/api/v1/settings/",site)).data;
        setSite(saved.site);setConfig(saved);
      });}}>
        <fieldset className="prefs-grid" disabled={!admin||busy}>
          <label>Parking name<input required maxLength={60} value={site.name} onChange={e=>setSite({...site,name:e.target.value})}/></label>
          <label>Address<input maxLength={180} value={site.address} onChange={e=>setSite({...site,address:e.target.value})}/></label>
          {fields.map(([key,title,min,max,step])=><label key={key}>{title}
            <input type="number" required min={min} max={max} step={step} value={Number.isNaN(site[key])?"":site[key]}
              onChange={e=>setSite({...site,[key]:e.target.valueAsNumber})}/></label>)}
        </fieldset>
        <p>Stays within a positive free threshold are waived. Longer stays are charged from entry for every started hour.</p>
        {admin && <button disabled={busy} className="access-primary">Save settings</button>}
      </form>
    </article>}
    {tab==="Profile" && <>
      <article><h3>{user.username} · {user.role}</h3>
        <label><input type="checkbox" checked={preferences.badge} onChange={e=>setPreferences({...preferences,badge:e.target.checked})}/> Show unread count</label>
        <label><input type="checkbox" checked={preferences.compact} onChange={e=>setPreferences({...preferences,compact:e.target.checked})}/> Compact navigation and tables</label>
        <button disabled={busy} className="access-primary" onClick={()=>void run(async()=>setUser((await api.put<User>("/api/v1/auth/preferences",preferences)).data))}>Save preferences</button>
        <button onClick={logout}>Sign out</button>
      </article>
      <article><h3>Change password</h3><p>Changing your password signs you out on every device.</p>
        <form onSubmit={e=>submit(e,async values=>{
          if(values.new!==values.confirm)throw new Error("Passwords do not match.");
          await api.post("/api/v1/auth/password",{current:values.current,new:values.new});
          window.dispatchEvent(new Event("parking-signout"));
        })}>
          <div className="prefs-grid">
            <label>Current password<input name="current" type="password" required autoComplete="current-password"/></label>
            <label>New password<input name="new" type="password" minLength={12} maxLength={128} required autoComplete="new-password"/></label>
            <label>Confirm password<input name="confirm" type="password" minLength={12} maxLength={128} required autoComplete="new-password"/></label>
          </div><button disabled={busy}>Update password</button>
        </form>
      </article></>}
    {tab==="Infrastructure" && <article><h3>Infrastructure</h3><p>Automatic updates every 10 seconds. Capacity follows the ESP32 configuration.</p>
      {offline?<p role="alert">Status unavailable</p>:Object.entries({
        PostgreSQL:infra.database, MQTT:infra.mqtt?"Connected":"Disconnected",
        ESP32:infra.esp32?"Recent signal":"No recent signal", "MQTT TLS":infra.tls?"Enabled":"Disabled",
        "Barrier access":infra.commands?"Administrator controls":"Read only", Spaces:infra.spaces,Sensors:infra.sensors,
        "Report time zone":"Africa/Casablanca"
      }).map(([k,v])=><div className="prefs-line" key={k}><span>{k}</span><strong>{v}</strong></div>)}
    </article>}
    {tab==="Users" && admin && <>
      <article><h3>Create account</h3><p>Viewers monitor the site. Operators manage visits and payments. Administrators also manage accounts, settings and authorized barrier controls.</p>
        <form onSubmit={e=>submit(e,async values=>{await api.post("/api/v1/auth/users",values);await loadUsers();})}>
          <div className="prefs-grid">
            <label>Username<input name="username" required minLength={3} maxLength={48} autoComplete="off"/></label>
            <label>Initial password · 12+ characters<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label>
            <label>Role<select name="role" defaultValue="viewer">{roles.map(role=><option key={role}>{role}</option>)}</select></label>
          </div><button disabled={busy} className="access-primary">Create account</button>
        </form>
      </article>
      <article><h3>Accounts</h3>{users.map(u=><div key={u.id} className="prefs-line">
        <strong><ShieldCheck size={15}/> {u.username} {user.id===u.id?"(you)":""}</strong>
        <select aria-label={"Role of "+u.username} disabled={busy||u.id===user.id} value={u.role} onChange={e=>update(u,{role:e.target.value as User["role"]})}>
          {roles.map(role=><option key={role}>{role}</option>)}</select>
        <button disabled={busy||u.id===user.id} onClick={()=>update(u,{active:!u.active})}>{u.active?"Disable":"Enable"}</button>
      </div>)}</article>
    </>}
  </section>;
}
