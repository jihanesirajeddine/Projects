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
      for (const r of rows.filter((r) => r.mine && active(r)).slice(0, 24)) {
        for (const [date, body] of [
          [
            r.start - 15 * min,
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
  if (Platform.OS === "web") {
    window.print();
    return;
  }
  const Print = await import("expo-print"),
    Sharing = await import("expo-sharing");
  const png = await new Promise<string>((resolve, reject) => {
    if (!svg) reject(Error("QR"));
    else svg.toDataURL(resolve, { width: 480, height: 480 });
  });
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html =
    '<html><body style="font-family:Helvetica;text-align:center;padding:60px;color:#0a203c"><h2>SMART PARKING 2.0</h2><h1>' +
    esc(r.place) +
    "</h1><h3>" +
    stamp(r.start) +
    " — " +
    stamp(r.end) +
    "</h3><p>" +
    esc(r.plate) +
    '</p><img width="230" style="margin:40px" src="data:image/png;base64,' +
    png +
    '"><p>' +
    esc(r.id) +
    (r.payment
      ? "<br>" +
        esc(r.payment.receipt) +
        " · " +
        (r.payment.cents / 100).toFixed(2) +
        " MAD<br>" +
        (r.payment.method === "test"
          ? "Simulation sans débit"
          : "Sur place • encaissement non vérifié")
      : "") +
    "</p></body></html>";
  const file = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType: "application/pdf" });
  else await Share.share({ message: r.id, url: file.uri });
}
