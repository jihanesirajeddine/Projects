import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { ParkingCircle, LockKeyhole, Eye, EyeOff } from "lucide-react";
import { api, message } from "../services/api";
import "./Access.css";

export type User = { id:number; username:string; role:"admin"|"operator"|"viewer"; compact:boolean; badge:boolean };
export type Site = { name:string; address:string; hourly_rate:number; sensor_seconds:number;
  payment_minutes:number; grace_minutes:number; max_booking_hours:number; version:number };
export type Config = {site:Site;infrastructure:{database:string;mqtt:boolean;esp32:boolean;tls:boolean;commands:boolean;spaces:number;sensors:number}};
export type AccessProps = {user:User;config:Config;setUser:(u:User)=>void;setConfig:(c:Config)=>void;logout:()=>void};

export default function Access({children}:{children:(props:AccessProps)=>ReactNode}){
  const [user,setUser]=useState<User>();
  const [config,setConfig]=useState<Config>();
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  function clear(){
    setUser(undefined);setConfig(undefined);setShow(false);
  }
  useEffect(()=>{
    const controller=new AbortController();
    const signal=controller.signal;
    const expire=()=>{clear();setError("Please sign in again.");};
    window.addEventListener("parking-signout",expire);
    api.get<User>("/api/v1/auth/me",{signal}).then(async res=>{
      const cfg=await api.get<Config>("/api/v1/settings/",{signal});
      if(!signal.aborted){setConfig(cfg.data);setUser(res.data);}
    }).catch(err=>{if(!signal.aborted)setError(err.response?.status===401?"":message(err));})
      .finally(()=>{if(!signal.aborted)setLoading(false);});
    return ()=>{controller.abort();window.removeEventListener("parking-signout",expire);};
  },[]);
  async function login(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");
    const fields=new FormData(e.currentTarget);
    try {
      const res=await api.post<User>("/api/v1/auth/login",Object.fromEntries(fields));
      const cfg=await api.get<Config>("/api/v1/settings/");
      setConfig(cfg.data);setUser(res.data);
    }catch(err){setError(message(err));}finally{setBusy(false);}
  }
  async function logout(){
    try {await api.post("/api/v1/auth/logout");clear();setError("");}
    catch{window.alert("Sign-out could not be confirmed. Reconnect and retry.");}
  }
  if(loading)return <main className="signin">Checking session…</main>;
  if(user && config)return children({user,config,setUser,setConfig,logout});
  return <main className="signin"><section>
    <div className="sign-brand"><ParkingCircle size={38}/>SMART PARKING <span>2.0</span></div>
    <form onSubmit={login}>
      <LockKeyhole size={24} color="#3165cd"/><h1>Sign in</h1>
      <p>Access your parking management dashboard.</p>
      <label>Username<input required autoComplete="username" name="username" maxLength={48} autoCapitalize="none"/></label>
      <label>Password<span className="pass-wrap"><input required name="password" type={show?"text":"password"} autoComplete="current-password"/>
        <button type="button" aria-label={show?"Hide password":"Show password"} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button>
      </span></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="access-primary">{busy?"Signing in…":"Sign in"}</button>
    </form></section></main>;
}
