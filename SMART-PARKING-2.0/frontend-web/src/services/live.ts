type Reading = {distance_cm:number|string|null; measured_at:string; sensor_number?:number; detected?:boolean};
export function measurement(x?:Reading, now=Date.now(), historical=false) {
  if (!x) return "No data";
  const age=now-Date.parse(x.measured_at);
  if (!historical && !(age>=0 && age<15000)) return "Stale data";
  const cm=Number(x.distance_cm);
  if (!cm || !Number.isFinite(cm)) return "No echo";
  if (cm<2 || cm>400) return "Out of range";
  const hit=(x.sensor_number??1)<=4 ? cm<15 : x.detected;
  return hit===undefined ? "Unknown" : hit ? "Detected" : "Clear";
}
export function liveStatus(x?:Reading,now=Date.now()) {
  const s=measurement(x,now);
  return s==="Detected"?"occupied":s==="Clear"?"free":"unknown";
}
export function chip(s:string) {
  return s==="Detected"?"detected":s==="Clear"?"clear":"unknown";
}
