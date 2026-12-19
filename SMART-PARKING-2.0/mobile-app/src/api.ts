import * as Secure from "expo-secure-store";
import { Platform } from "react-native";
import Constants from "expo-constants";
const host =
  Platform.OS === "web"
    ? typeof window !== "undefined"
      ? window.location.hostname
      : "localhost"
    : Constants.expoConfig?.hostUri?.split(":")[0];
const local =
  host &&
  /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host);
export const base =
  process.env.EXPO_PUBLIC_DEMO === "1"
    ? ""
    : (
        process.env.EXPO_PUBLIC_API_URL ||
        (local ? "http://" + host + ":8000" : "")
      ).replace(/\/$/, "");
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
    t = setTimeout(
      () => ctrl.abort(),
      op === "settle" ? 30000 : op === "checkout" ? 16000 : 12000,
    );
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
  } catch (e) {
    if (e instanceof TypeError || ctrl.signal.aborted)
      throw Error(
        "API inaccessible. Ouvrez " +
          base +
          "/health sur cet appareil et vérifiez le Wi-Fi.",
      );
    throw e;
  } finally {
    clearTimeout(t);
  }
}
