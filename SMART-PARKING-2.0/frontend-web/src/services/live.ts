// Same limits as mobile_api.measurements. A timeout cannot confirm a free bay.
export function liveStatus(x?:{distance_cm:number|string|null;measured_at:string},now=Date.now()) {
  const cm=Number(x?.distance_cm)
  const age=now-Date.parse(x?.measured_at??"")
  if(!(cm>=2 && cm<=400 && age>=0 && age<15000))return "unknown"
  return cm<15?"occupied":"free"
}
