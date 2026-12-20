export type Car = { plate: string; model: string; color: string; type: string };
export type Ticket = {
  id: string;
  place: string;
  plate: string;
  start: number;
  end: number;
  status: string;
  qr: string;
  mine: boolean;
  payment?: {
    method: "test" | "onsite" | "stripe" | "paypal" | "stripe_ok" | "paypal_ok";
    cents: number;
    receipt: string;
  };
  arrival?: number;
  departure?: number;
};
export type Data = {
  user: { name: string; email: string; phone: string; role: string };
  oversight?:
    | {
        id: string;
        place: string;
        start: number;
        end: number;
        status: string;
        method?: string;
        cents?: number;
      }[]
    | null;
  rows: Ticket[];
  cars: Car[];
  rate: number;
  providers?: { paypal?: string; stripe?: string };
  contact?: { email: string; phone: string; hours: string; address: string };
  maxHours?: number;
  spots?: {
    last: "free" | "occupied" | null;
    at: number | null;
    raw?: number | null;
    reason: string;
  }[];
  sensors: (number | null)[];
  simulation?: {mode:string; bays?:Record<string,string>; lane?:string};
  source: string;
  gates: Record<string, string>;
};
export const places = ["P1", "P2", "P3", "P4"],
  min = 60000,
  hour = 60 * min;
export const active = (r: Ticket) =>
  ["CONFIRMED", "PENDING"].includes(r.status);
export function conflict(
  rows: Ticket[],
  place: string,
  start: number,
  end: number,
  id = "",
  plate = "",
) {
  return rows.some(
    (r) =>
      active(r) &&
      r.id !== id &&
      (r.place === place || (!!plate && r.plate === plate)) &&
      r.start < end &&
      r.end > start,
  );
}
export function state(v: number | null, i: number) {
  return v == null || !Number.isFinite(v) || v < 2 || v > 400
    ? "unknown"
    : v < (i < 4 ? 15 : 20)
      ? "busy"
      : "free";
}
export function sample(): Data {
  return {
    user: {
      name: "Jihane",
      email: "demo@example.org",
      phone: "",
      role: "admin",
    },
    rows: [],
    cars: [
      {
        plate: "12345-A-6",
        model: "Renault Clio",
        color: "Bleu",
        type: "Citadine",
      },
    ],
    rate: 5,
    sensors: [9, 42, 11, 53, 8, 8],
    source: "Simulation",
    gates: { entry: "SIM", exit: "SIM", mode: "SIM" },
  };
}
export function forecast(i: number, at: number) {
  return (
    [48, 78, 55, 92][i] -
    Math.round(12 * Math.abs(Math.sin((new Date(at).getHours() - 14) * 0.4)))
  );
}
export const fee = (s: number, e: number, rate: number) =>
  Math.round(((e - s) / hour) * rate * 100) / 100;
export const stamp = (n: number) =>
  new Date(n).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
export const day = (n: number) => {
  let d = new Date(n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export const clock = (n: number) => new Date(n).toTimeString().slice(0, 5);
export function parse(date: string, time: string) {
  let n = Date.parse(date + "T" + time + ":00");
  return isFinite(n) && day(n) === date && clock(n) === time ? n : NaN;
}
export const elapsed = (n: number) =>
  [Math.floor(n / hour), Math.floor(n / min) % 60, Math.floor(n / 1000) % 60]
    .map((x) => String(Math.max(0, x)).padStart(2, "0"))
    .join(":");
