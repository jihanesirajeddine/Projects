import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform, Share } from "react-native";
import { active, stamp, Ticket, min } from "./domain";
let queue = Promise.resolve();
export function reminders(
  rows: Ticket[],
  enabled: boolean,
  lang: number,
  ask = false,
) {
  if (Platform.OS === "web") return;
  queue = queue
    .then(async () => {
      const n = await import("expo-notifications");
      await n.cancelAllScheduledNotificationsAsync();
      if (!enabled) return;
      let channelId: string | undefined;
      if (
        Platform.OS === "android" &&
        Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
      ) {
        try {
          const channel = await n.setNotificationChannelAsync("parking", {
            name: "Parking",
            importance: n.AndroidImportance.DEFAULT,
          });
          if (channel) channelId = channel.id;
        } catch {
          console.warn(
            "Canal Parking indisponible, utilisation du canal par défaut.",
          );
        }
      }
      let p = await n.getPermissionsAsync();
      if (!p.granted && ask) p = await n.requestPermissionsAsync();
      if (!p.granted) return;
      for (const r of rows
        .filter(
          (r) => r.mine && active(r) && !r.departure && r.end > Date.now(),
        )
        .slice(0, 24)) {
        for (const [date, body] of [
          [
            r.arrival ? 0 : r.start - 15 * min,
            [
              "Début dans 15 minutes",
              "Starts in 15 minutes",
              "البداية بعد 15 دقيقة",
            ][lang],
          ],
          [
            r.end - 10 * min,
            [
              "Fin dans 10 minutes",
              "Ends in 10 minutes",
              "النهاية بعد 10 دقائق",
            ][lang],
          ],
        ] as const) {
          if (date > Date.now())
            await n.scheduleNotificationAsync({
              content: { title: "Smart Parking • " + r.place, body },
              trigger: {
                type: n.SchedulableTriggerInputTypes.DATE,
                date: new Date(date),
                ...(channelId ? { channelId } : {}),
              },
            });
        }
      }
    })
    .catch((e) => console.warn("Notifications", String(e)));
}
export async function exportTicket(r: Ticket, svg: any) {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const web = Platform.OS === "web";
  let qr = "";
  if (web) {
    const el = document.querySelector("#pass-qr svg");
    if (!el) throw Error("QR indisponible");
    qr = new XMLSerializer().serializeToString(el);
  } else {
    const png = await new Promise<string>((resolve, reject) => {
      if (!svg) reject(Error("QR indisponible"));
      else svg.toDataURL(resolve, { width: 480, height: 480 });
    });
    qr = '<img width="196" src="data:image/png;base64,' + png + '">';
  }
  const pay = r.payment,
    method = pay?.method;
  const label =
    method === "onsite"
      ? "Sur place · encaissement à vérifier"
      : method === "test"
        ? "Carte fictive · aucun débit"
        : method
          ? (method.startsWith("paypal") ? "PayPal" : "Stripe") +
            (method.endsWith("_ok") ? " · test validé" : " · test en attente")
          : "Non renseigné";
  const field = (title: string, v: string) =>
    "<div><small>" + title + "</small><strong>" + esc(v) + "</strong></div>";
  const date = (t: number) =>
    new Date(t).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Ticket Smart Parking</title>
 <style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{color:#171836;font:16px Helvetica,Arial;margin:0}
 main{max-width:540px;margin:18px auto;border:1px solid #d9dbee;border-top:7px solid #5545ed;border-radius:18px;padding:26px;break-inside:avoid}
 header,section{display:flex;justify-content:space-between;align-items:center;gap:18px}header{color:#4936da;font-weight:bold}header b{font-size:38px}
 h2{font-size:21px}section{border-top:1px solid #e7e9f6;padding:16px 0}section div:last-child{text-align:right}
 small{display:block;color:#555a75;font-size:12px;margin-bottom:6px;text-transform:uppercase;letter-spacing:1px}
 footer{text-align:center;border-top:2px dashed #c3c7dc;padding:24px 0 0}footer svg,footer img{width:196px;height:196px;display:block;margin:0 auto 20px}p{font-size:13px;color:#535774}</style>
 <main><header>SMART PARKING  /  EL JADIDA<b>${esc(r.place)}</b></header><h2>Faculté des Sciences · Ticket de réservation</h2>
 <section>${field("Véhicule", r.plate)}${field("Réservation", r.status === "CONFIRMED" ? "Confirmée" : r.status)}</section>
 <section>${field("Arrivée", date(r.start))}${field("Départ", date(r.end))}</section>
 <section>${field("Durée", Math.round((r.end - r.start) / min) + " min")}${field("Montant", pay ? (pay.cents / 100).toFixed(2) + " MAD" : "—")}</section>
 <section>${field("Règlement", label)}${field("Référence", pay?.receipt || "—")}</section>
 <footer>${qr}<strong>${esc(r.id)}</strong><p>Présentez ce QR code à l’entrée. Ne le partagez pas.</p><p>Ce ticket ne constitue pas une preuve de paiement.</p></footer></main></html>`;
  if (web) {
    const frame = document.createElement("iframe");
    frame.style.cssText =
      "position:fixed;left:-1500px;width:850px;height:1100px;border:0";
    frame.onload = () => {
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 60000);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
    return;
  }
  const Print = await import("expo-print"),
    Sharing = await import("expo-sharing");
  const file = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf" });
  else await Share.share({ message: r.id, url: file.uri });
}
