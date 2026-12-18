import * as Secure from "expo-secure-store";
import { Platform } from "react-native";
export const base = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
export const tokenStore = async (value?: string) => {
  const k = "smartparking.v2";
  if (Platform.OS === "web") {
    if (value != null) sessionStorage.setItem(k, value);
    return sessionStorage.getItem(k) || "";
  }
  if (value != null) await Secure.setItemAsync(k, value);
  return (await Secure.getItemAsync(k)) || "";
};
export async function request(op: string, data: object = {}, token = "") {
  const ctrl = new AbortController(),
    t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(base + "/mobile/" + op, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(data),
      signal: ctrl.signal,
    });
    const json = await r.json();
    if (!r.ok)
      throw Error(r.status === 401 ? "401" : String(json.detail || r.status));
    return json;
  } finally {
    clearTimeout(t);
  }
}
