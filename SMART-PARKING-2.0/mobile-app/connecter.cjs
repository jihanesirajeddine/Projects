const os = require("node:os"),
  { spawnSync } = require("node:child_process");
function lan() {
  const list = Object.entries(os.networkInterfaces()).flatMap(([name, ips]) =>
    ips
      .filter(
        (a) =>
          a.family === "IPv4" &&
          !a.internal &&
          /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
      )
      .map((a) => ({ name, ip: a.address })),
  );
  const arg = process.argv.find((x) => x.startsWith("--ip="));
  if (arg) {
    const ip = arg.slice(5);
    if (!list.some((x) => x.ip === ip))
      throw Error("Adresse absente du PC. Vérifiez ipconfig.");
    return ip;
  }
  const choices = list.filter(
    (x) =>
      !/vmware|virtual|vbox|wsl|vpn|vethernet|host-only|hyper-v|bluetooth/i.test(
        x.name,
      ),
  );
  const wifi = choices.filter((x) =>
    /wi.?fi|wlan|sans fil|wireless/i.test(x.name),
  );
  if (wifi.length === 1) return wifi[0].ip;
  if (process.platform === "win32") {
    const ip = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Sort-Object { $_.NetIPv4Interface.InterfaceMetric } | Select-Object -First 1).IPv4Address.IPAddress",
      ],
      { encoding: "utf8" },
    ).stdout?.trim();
    if (choices.some((x) => x.ip === ip)) return ip;
  }
  if (choices.length === 1) return choices[0].ip;
  console.table(list);
  throw Error(
    "Plusieurs réseaux ou aucun Wi-Fi. Utilisez node connecter.cjs --ip=ADRESSE_WIFI ou --web.",
  );
}
async function launch() {
  const web = process.argv.includes("--web"),
    demo = process.argv.includes("--demo");
  const ip = web ? "127.0.0.1" : lan();
  const base = "http://" + ip + ":8000";
  if (!demo) {
    console.log("Test API", base + "/health");
    const r = await fetch(base + "/health", {
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok || (await r.json()).database !== "connected")
      throw Error("Base indisponible");
    const spec = await fetch(base + "/openapi.json", {signal: AbortSignal.timeout(6000)});
    if (!spec.ok || !(await spec.json()).paths?.["/mobile/recommendations/{ts}"]?.get)
      throw Error("API 2.9 manquante. Relancez 02-LANCER.cmd depuis SmartParking29.");
    const probe = await fetch(base + "/mobile/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(6000),
    });
    if (probe.status !== 401)
      throw Error("API mobile absente ou incompatible.");
    if (!web) console.log("Testez aussi sur le téléphone", base + "/health");
  }
  console.log("Expo", ip, demo ? "• Essayer la démo" : "• API prête");
  const env = {
    ...process.env,
    EXPO_PUBLIC_API_URL: demo ? "" : base,
    EXPO_PUBLIC_DEMO: demo ? "1" : "0",
  };
  if (!web) env.REACT_NATIVE_PACKAGER_HOSTNAME = ip;
  const run = spawnSync(
    process.execPath,
    [
      require.resolve("expo/bin/cli"),
      "start",
      "--clear",
      "--port",
      "8081",
      ...(web ? ["--web", "--localhost"] : ["--lan"]),
    ],
    { stdio: "inherit", env },
  );
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
}
if (require.main === module)
  launch().catch((e) => {
    console.error(
      e.message,
      "Vérifiez le serveur sur le port 8000. Démo PC disponible avec npm.cmd run demo",
    );
    process.exitCode = 1;
  });
module.exports = lan;
