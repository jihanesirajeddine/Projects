import { exportTicket, reminders } from "../src/extras";
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  Share,
  Linking,
  KeyboardAvoidingView,
  Platform,
  BackHandler,
  Image,
  Animated,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import Icon from "@expo/vector-icons/Feather";
import QRCode from "react-native-qrcode-svg";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import * as Photos from "expo-image-picker";
import * as Crypto from "expo-crypto";
import Store from "@react-native-async-storage/async-storage";
import {
  Car,
  Ticket,
  Data,
  places,
  active,
  conflict,
  state,
  sample,
  forecast,
  fee,
  day,
  clock,
  stamp,
  parse,
  elapsed,
  hour,
  min,
} from "../src/domain";
import { base, tokenStore, request } from "../src/api";

const blank: Car = { model: "", plate: "", color: "", type: "" };
const initial = () => Math.ceil((Date.now() + 5 * min) / min) * min;
const tabs = ["home", "parking", "bookings", "alerts", "profile"];
type I = React.ComponentProps<typeof Icon>["name"];
const icons: I[] = ["home", "grid", "calendar", "bell", "user"];
const key = "SPdemo2";
const cyan = "#2ee5cc",
  navy = "#0a203c",
  blue = "#2461e8";
export default function Mobile() {
  const qrRef = useRef<any>(null),
    [model, setModel] = useState<number[]>([]);
  const [page, P] = useState("splash"),
    [history, H] = useState<string[]>([]),
    scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [d, D] = useState<Data>(sample),
    [demo, M] = useState(true),
    [token, T] = useState(""),
    [online, O] = useState(true),
    [busy, B] = useState(false);
  const [dark, K] = useState(false),
    [lang, L] = useState(0),
    [alerts, A] = useState(true),
    [now, N] = useState(Date.now()),
    [msg, F] = useState(""),
    [last, U] = useState(Date.now());
  const [form, G] = useState<Record<string, string>>({}),
    [photo, Y] = useState(""),
    [slide, W] = useState(0),
    [sel, S] = useState("P4"),
    [edit, E] = useState(""),
    [id, J] = useState(""),
    [filter, Q] = useState(0);
  const [date, Z] = useState(day(initial())),
    [time, X] = useState(clock(initial())),
    [duration, V] = useState("120"),
    [plate, C] = useState(""),
    [carIndex, CI] = useState(-1),
    [manual, MA] = useState(false);
  const [perm, ask] = useCameraPermissions(),
    [scan, SC] = useState(""),
    [verified, R] = useState<Ticket>(),
    [answer, AN] = useState(""),
    [distance, DI] = useState("");
  const fade = useRef(new Animated.Value(0)).current,
    session = useRef(0),
    mounted = useRef(false);
  const tr = (fr: string, en: string, ar: string) => [fr, en, ar][lang];
  const rtl = lang === 2,
    bg = dark ? "#0b1526" : "#f3f6fb",
    card = dark ? "#152741" : "#ffffff",
    ink = dark ? "#edf6ff" : navy,
    dim = dark ? "#adbed4" : "#546781",
    border = dark ? "#2c425c" : "#dae3ee",
    accent = dark ? "#87b4ff" : blue;
  const labels = [
    tr("Accueil", "Home", "الرئيسية"),
    tr("Parking", "Parking", "الموقف"),
    tr("Réservations", "Bookings", "الحجوزات"),
    tr("Alertes", "Alerts", "تنبيهات"),
    tr("Profil", "Profile", "حسابي"),
  ];
  const login = tr("Connexion", "Sign in", "دخول"),
    reg = tr("Créer un compte", "Create account", "إنشاء حساب"),
    forgot = tr("Mot de passe oublié", "Forgot password", "نسيت كلمة المرور"),
    reserve = tr("Réserver", "Book", "احجز"),
    save = tr("Enregistrer", "Save", "حفظ"),
    cancel = tr("Annuler", "Cancel", "إلغاء"),
    modify = tr("Modifier", "Edit", "تعديل"),
    remove = tr("Supprimer", "Delete", "حذف"),
    car = tr("Véhicules", "Vehicles", "المركبات"),
    agent = tr("Espace agent", "Agent tools", "فضاء الموظف"),
    profile = tr("Mon compte", "Account", "حسابي"),
    sim = tr("Simulation", "Simulation", "محاكاة"),
    invalid = tr("Vérifiez les champs", "Check the fields", "تحقق من البيانات"),
    ticket = tr("Ticket numérique", "Digital ticket", "التذكرة"),
    access = tr("Accès", "Access", "الدخول"),
    sessionTitle = tr("Stationnement", "Parking session", "مدة الوقوف"),
    free = tr("Libre", "Free", "شاغر"),
    occupied = tr("Occupée", "Occupied", "مشغول"),
    unknown = tr("Inconnue", "Unknown", "غير معروف"),
    reserved = tr("Réservée", "Reserved", "محجوز"),
    ai = tr("Prévisions", "Forecasts", "التوقعات"),
    maps = tr("Itinéraire", "Directions", "الاتجاهات"),
    stats = tr("Historique", "History", "السجل"),
    enter = tr("Entrée", "Entry", "الدخول"),
    exit = tr("Sortie", "Exit", "الخروج");
  const titles: Record<string, string> = {
    login,
    register: reg,
    forgot,
    reset: forgot,
    book: reserve,
    detail: sel,
    results: ai,
    confirm: tr("Confirmation", "Review", "تأكيد"),
    ticket,
    access,
    session: sessionTitle,
    cars: car,
    editCar: car,
    agent,
    scan: tr("Vérifier un ticket", "Verify ticket", "التحقق من التذكرة"),
    sensors: tr("Capteurs", "Sensors", "المستشعرات"),
    gates: tr("Barrières", "Gates", "الحواجز"),
    prefs: profile,
    maps,
    stats,
    chat: "ParkAI",
    delete: remove,
  };
  const head = titles[page] || labels[tabs.indexOf(page)];
  function show(p: string) {
    P(p);
    F("");
    G({});
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function go(p: string) {
    H((h) => [...h, page]);
    show(p);
  }
  function root(p = "home") {
    H([]);
    show(p);
  }
  function back() {
    H((h) => h.slice(0, -1));
    show(history.at(-1) || "home");
  }
  useEffect(() => {
    const b = BackHandler.addEventListener("hardwareBackPress", () => {
      if (history.length) {
        back();
        return true;
      }
      return false;
    });
    return () => b.remove();
  }, [history]);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => F(""), 6000);
      return () => clearTimeout(t);
    }
  }, [msg]);
  async function startDemo() {
    session.current++;
    M(true);
    T("");
    O(true);
    D(JSON.parse((await Store.getItem(key)) || "null") || sample());
    root();
  }
  async function logout() {
    reminders([], false, lang);
    session.current++;
    T("");
    M(true);
    D(sample());
    Y("");
    R(undefined);
    SC("");
    AN("");
    J("");
    E("");
    await tokenStore("");
    root("login");
  }
  useEffect(() => {
    Animated.timing(fade, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
    const t = setInterval(() => N(Date.now()), 1000);
    const delay = setTimeout(async () => {
      const pref = JSON.parse((await Store.getItem("prefs2")) || "{}");
      K(!!pref.dark);
      L(pref.lang || 0);
      A(pref.alerts !== false);
      mounted.current = true;
      const v = await tokenStore();
      if (v && base)
        try {
          const x = await request("state", {}, v);
          T(v);
          M(false);
          D(x);
          root();
          return;
        } catch {}
      root(pref.seen ? "login" : "intro");
    }, 900);
    return () => {
      clearInterval(t);
      clearTimeout(delay);
    };
  }, []);
  useEffect(() => {
    if (mounted.current && page !== "intro" && page !== "splash")
      Store.setItem(
        "prefs2",
        JSON.stringify({ dark, lang, alerts, seen: true }),
      );
  }, [dark, lang, alerts, page]);
  useEffect(() => {
    if (token || page === "home")
      Store.getItem("photo:" + d.user.email).then((x) => Y(x || ""));
  }, [token, d.user.email, page === "home"]);
  const refresh = async () => {
    if (!token || busy) return;
    const rev = session.current;
    try {
      let x = await request("state", {}, token);
      if (rev === session.current) {
        D(x);
        O(true);
        U(Date.now());
      }
    } catch (e: any) {
      if (rev === session.current) {
        O(false);
        if (e.message === "401") logout();
      }
    }
  };
  useEffect(() => {
    if (!token) return;
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [token, busy]);
  async function local(x: Data) {
    D(x);
    await Store.setItem(key, JSON.stringify(x));
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    B(true);
    session.current++;
    F("");
    try {
      await fn();
    } catch (e: any) {
      F(
        e.message === "401"
          ? tr("Connexion refusée", "Login failed", "تعذر الدخول")
          : e.message || invalid,
      );
    } finally {
      B(false);
    }
  }
  async function api(op: string, data: object = {}) {
    if (!base)
      throw Error(
        tr(
          "Configurez EXPO_PUBLIC_API_URL ou utilisez la démo.",
          "Set EXPO_PUBLIC_API_URL or try the demo.",
          "اضبط عنوان الخادم أو استخدم العرض.",
        ),
      );
    const x = await request(op, data, token);
    if (x.logout) {
      await logout();
      return x;
    }
    if (x.token) {
      await tokenStore(x.token);
      T(x.token);
      M(false);
    }
    if (x.rows) {
      D(x);
      O(true);
      U(Date.now());
    }
    return x;
  }
  const own = d.rows.filter((r) => r.mine).sort((a, b) => a.start - b.start),
    live = own.find((r) => r.arrival && !r.departure),
    upcoming = own.filter((r) => active(r) && r.end > now && !r.arrival),
    current = own.find((r) => r.id === id),
    editing = own.find((r) => r.id === edit);
  const stale = !demo && (!online || now - last > 16000);
  const vs = stale ? Array(6).fill(null) : d.sensors;
  const states = places.map((_, i) => state(vs[i], i)),
    count = states.filter((x) => x === "free").length;
  const start = parse(date, time),
    end = start + Number(duration) * min,
    amount = fee(start, end, d.rate);
  useEffect(() => {
    let valid = true;
    setModel([]);
    if (!demo && token && page === "results" && Number.isSafeInteger(start)) {
      fetch(base + "/mobile/forecast/" + start, {
        headers: { Authorization: "Bearer " + token },
      })
        .then((r) => (r.ok ? r.json() : []))
        .then((v) => {
          if (valid && Array.isArray(v) && v.length === 4) setModel(v);
        })
        .catch(() => {});
    }
    return () => {
      valid = false;
    };
  }, [start, page, demo, token]);
  const schedule = JSON.stringify(
    own.map((r) => [r.id, r.start, r.end, r.status]),
  );
  useEffect(() => {
    if (token || page === "home") reminders(own, alerts, lang);
  }, [schedule, alerts, lang, token]);
  const ranking = (s: number, e: number, ref = "", vehicle = "") =>
    places
      .map((p, i) => ({
        p,
        i,
        score: demo
          ? forecast(i, s)
          : page === "results" && s === start
            ? (model[i] ?? null)
            : null,
      }))
      .filter((x) => !conflict(d.rows, x.p, s, e, ref, vehicle))
      .sort((a, b) => (b.score || 0) - (a.score || 0));
  const options = ranking(start, end, edit, plate),
    best = ranking(now + hour, now + 2 * hour)[0];
  function book(p = "", r?: Ticket) {
    let s = r?.start || initial();
    E(r?.id || "");
    S(p || r?.place || "P4");
    MA(!!p || !!r);
    Z(day(s));
    X(clock(s));
    V(
      String(
        r ? Math.round((r.end - r.start) / min) + (r.arrival ? 30 : 0) : 120,
      ),
    );
    C(r?.plate || d.cars[0]?.plate || "");
    go("book");
  }
  function open(r: Ticket, p = "ticket") {
    J(r.id);
    go(p);
  }
  function saveBooking() {
    run(async () => {
      if (
        !Number.isSafeInteger(end) ||
        (!editing?.arrival && start <= Date.now()) ||
        end <= start ||
        !plate ||
        conflict(d.rows, sel, start, end, edit, plate)
      )
        throw Error(invalid);
      let row: Ticket = {
        id: edit || "SP-" + Crypto.randomUUID().slice(0, 8).toUpperCase(),
        qr: editing?.qr || Crypto.randomUUID(),
        place: sel,
        start,
        end,
        plate,
        status: "CONFIRMED",
        mine: true,
        arrival: editing?.arrival,
      };
      if (demo)
        await local({
          ...d,
          rows: [...d.rows.filter((r) => r.id !== edit), row],
        });
      else {
        let x = await api("book", { id: edit, place: sel, start, end, plate });
        row = x.rows.find(
          (r: Ticket) =>
            r.mine && r.place === sel && r.start === start && active(r),
        );
      }
      reminders([...own.filter((x) => x.id !== edit), row], alerts, lang, true);
      J(row.id);
      E("");
      Q(row.arrival ? 1 : 0);
      H(["bookings"]);
      show("ticket");
    });
  }
  function passage(r: Ticket, byScan = false) {
    run(async () => {
      const i = r.arrival ? 5 : 4;
      if (!r.arrival && (now < r.start - 15 * min || now >= r.end))
        throw Error(
          tr(
            "Accès dès 15 min avant le début",
            "Access from 15 min before start",
            "الدخول قبل 15 دقيقة",
          ),
        );
      if (
        state(vs[i], i) !== "busy" ||
        (!r.arrival && states[places.indexOf(r.place)] !== "free")
      )
        throw Error(
          tr(
            "Vérifiez la voie et la place",
            "Check lane and spot",
            "تحقق من المدخل والمكان",
          ),
        );
      if (demo) {
        const sensors = d.sensors.slice();
        sensors[places.indexOf(r.place)] = r.arrival ? 50 : 8;
        await local({
          ...d,
          sensors,
          rows: d.rows.map((x) =>
            x.id !== r.id
              ? x
              : r.arrival
                ? { ...x, departure: now, status: "COMPLETED" }
                : { ...x, arrival: now },
          ),
        });
      } else
        await api(
          r.arrival ? "exit" : "entry",
          byScan ? { scan } : { id: r.id },
        );
      R(undefined);
      SC("");
      J(r.id);
      root(byScan ? "agent" : r.arrival ? "stats" : "session");
      F(tr("Commande enregistrée", "Command recorded", "تم تسجيل الأمر"));
    });
  }
  const txt = (s: any, size = 15, bold = false, color = ink) => (
    <Text
      style={{
        fontSize: size,
        lineHeight: Math.round(size * 1.32),
        fontWeight: bold ? "700" : "400",
        color,
        textAlign: rtl ? "right" : "left",
        flexShrink: 1,
      }}
    >
      {s}
    </Text>
  );
  const row = (children: React.ReactNode, spread = false) => (
    <View
      style={{
        flexDirection: rtl ? "row-reverse" : "row",
        gap: 10,
        alignItems: "center",
        justifyContent: spread ? "space-between" : "flex-start",
        flexWrap: "wrap",
      }}
    >
      {children}
    </View>
  );
  const box = (children: React.ReactNode, color = card) => (
    <View
      style={{
        backgroundColor: color,
        padding: 18,
        borderRadius: 22,
        gap: 14,
        borderWidth: 1,
        borderColor: color === card ? border : color,
      }}
    >
      {children}
    </View>
  );
  const btn = (
    s: string,
    f: () => void,
    ic?: I,
    secondary = false,
    red = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={f}
      style={({ pressed }) => ({
        backgroundColor: secondary ? card : red ? "#be3046" : blue,
        borderRadius: 15,
        borderWidth: secondary ? 1 : 0,
        borderColor: border,
        minHeight: 50,
        padding: 14,
        opacity: pressed || busy ? 0.65 : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        justifyContent: "center",
      })}
    >
      {ic && <Icon name={ic} size={19} color={secondary ? accent : "white"} />}
      {txt(s, 15, true, secondary ? accent : "white")}
    </Pressable>
  );
  const link = (s: string, ic: I, f: () => void) => (
    <Pressable
      onPress={f}
      style={{
        flexDirection: rtl ? "row-reverse" : "row",
        gap: 12,
        alignItems: "center",
        paddingVertical: 9,
      }}
    >
      <Icon name={ic} size={21} color={accent} />
      <View style={{ flex: 1 }}>{txt(s, 16, true)}</View>
      <Icon
        name={rtl ? "chevron-left" : "chevron-right"}
        color={dim}
        size={18}
      />
    </Pressable>
  );
  const chip = (s: string, f: () => void, on = false) => (
    <Pressable
      key={s}
      onPress={f}
      style={{
        backgroundColor: on ? blue : card,
        paddingVertical: 10,
        paddingHorizontal: 13,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: on ? blue : border,
      }}
    >
      {txt(s, 13, true, on ? "white" : ink)}
    </Pressable>
  );
  const field = (
    k: string,
    label: string,
    value = form[k] || "",
    change = (v: string) => G({ ...form, [k]: v }),
    secret = false,
  ) => (
    <View style={{ gap: 6 }}>
      {txt(label, 13, true, dim)}
      <TextInput
        accessibilityLabel={label}
        secureTextEntry={secret}
        autoCapitalize="none"
        placeholderTextColor={dim}
        value={value}
        onChangeText={change}
        style={{
          textAlign: rtl ? "right" : "left",
          color: ink,
          backgroundColor: bg,
          padding: 14,
          fontSize: 16,
          borderWidth: 1,
          borderColor: border,
          borderRadius: 13,
        }}
      />
    </View>
  );
  const langs = () =>
    row(
      ["Français", "English", "العربية"].map((s, i) =>
        chip(s, () => L(i), lang === i),
      ),
    );
  const note = (s: string) => txt(s, 13, false, dim);
  const identity = () =>
    row(
      <>
        <View
          style={{
            backgroundColor: cyan,
            borderRadius: 13,
            paddingHorizontal: 12,
            paddingVertical: 5,
          }}
        >
          {txt("P", 25, true, navy)}
        </View>
        {txt("Smart Parking  2.0", 19, true)}
      </>,
    );
  const plan = () => (
    <View style={{ gap: 10 }}>
      {[0, 2].map((j) => (
        <View key={j} style={{ flexDirection: "row", gap: 12 }}>
          {[j, j + 1].map((i) => {
            const p = places[i],
              b = conflict(d.rows, p, now, now + 1),
              st = states[i],
              col =
                st === "busy"
                  ? "#bd3b48"
                  : st === "unknown"
                    ? "#556981"
                    : b
                      ? "#a85d04"
                      : "#087461";
            return (
              <Pressable
                key={p}
                onPress={() => {
                  S(p);
                  go("detail");
                }}
                style={{
                  flex: 1,
                  gap: 6,
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor:
                    st === "busy"
                      ? "#ffe4e8"
                      : st === "unknown"
                        ? "#e2e8f0"
                        : b
                          ? "#fff0cc"
                          : "#d6faef",
                }}
              >
                {row(
                  <>
                    {txt(p, 25, true, col)}
                    <Icon
                      name={
                        st === "busy"
                          ? "truck"
                          : st === "unknown"
                            ? "help-circle"
                            : b
                              ? "clock"
                              : "check-circle"
                      }
                      color={col}
                      size={23}
                    />
                  </>,
                  true,
                )}
                {txt(
                  (st === "busy"
                    ? occupied
                    : st === "unknown"
                      ? unknown
                      : free) + (b ? " · " + reserved : ""),
                  13,
                  true,
                  col,
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
  const bookingCard = (r: Ticket) => (
    <View key={r.id}>
      {box(
        <>
          {row(
            <>
              {txt(r.place, 23, true)}
              {txt(
                r.departure
                  ? "✓"
                  : r.status === "CANCELLED"
                    ? cancel + " ✕"
                    : r.arrival
                      ? sessionTitle
                      : r.end < now
                        ? "—"
                        : reserved,
                14,
                true,
                accent,
              )}
            </>,
            true,
          )}
          {txt(stamp(r.start) + " → " + stamp(r.end), 15, true)}
          {note(r.plate + "   •   " + r.id)}
          {btn(ticket, () => open(r), "credit-card", true)}
        </>,
      )}
    </View>
  );
  const logo = <View style={{ paddingTop: 12 }}>{identity()}</View>;
  const auth = ["login", "register", "forgot", "reset"].includes(page);
  function verify(v: string) {
    if (!v || busy) return;
    SC(v);
    run(async () => {
      R(undefined);
      const r = demo
        ? own.find((x) => x.qr === v && active(x))
        : await api("verify", { scan: v });
      if (!r) throw Error(invalid);
      R(r);
    });
  }
  const result = (p: string) => {
    S(p);
    go("confirm");
  };
  function content(): React.ReactNode {
    switch (page) {
      case "splash":
        return (
          <Animated.View
            style={{ opacity: fade, alignItems: "center", paddingTop: "50%" }}
          >
            {logo}
          </Animated.View>
        );
      case "intro":
        return (
          <>
            {logo}
            {langs()}
            {box(
              <>
                <View style={{ paddingVertical: 50, alignItems: "center" }}>
                  <Icon
                    name={(["map", "calendar", "zap"] as I[])[slide]}
                    size={95}
                    color={cyan}
                  />
                </View>
                {txt(
                  [
                    tr(
                      "Une place en un regard.",
                      "Find your spot.",
                      "ابحث عن موقفك",
                    ),
                    tr(
                      "Votre créneau, à l’avance.",
                      "Reserve ahead.",
                      "احجز مسبقاً",
                    ),
                    tr(
                      "Anticipez votre arrivée.",
                      "Plan your arrival.",
                      "خطط لوصولك",
                    ),
                  ][slide],
                  31,
                  true,
                  "white",
                )}
                {txt(["● ○ ○", "○ ● ○", "○ ○ ●"][slide], 18, true, cyan)}
              </>,
              navy,
            )}
            {btn(
              slide === 2 ? login : tr("Suivant", "Next", "التالي"),
              () => (slide === 2 ? root("login") : W(slide + 1)),
              "arrow-right",
            )}
            {btn(
              tr("Essayer la démo", "Try demo", "تجربة العرض"),
              startDemo,
              "play-circle",
              true,
            )}
            {link(login, "log-in", () => root("login"))}
          </>
        );
      case "login":
      case "register":
      case "forgot":
      case "reset":
        return (
          <>
            {logo}
            {langs()}
            {box(
              <>
                {txt(head, 24, true)}
                {page === "register" && (
                  <>
                    {field(
                      "name",
                      tr("Nom complet", "Full name", "الاسم الكامل"),
                    )}
                    {field("phone", tr("Téléphone", "Phone", "الهاتف"))}
                  </>
                )}
                {field("email", "E-mail")}
                {page === "reset" && field("code", "Code")}
                {page !== "forgot" &&
                  field(
                    "password",
                    tr(
                      "Mot de passe · 8 caractères min.",
                      "Password · 8 characters min.",
                      "كلمة المرور · 8 أحرف",
                    ),
                    undefined,
                    undefined,
                    true,
                  )}
                {["register", "reset"].includes(page) &&
                  field(
                    "repeat",
                    tr(
                      "Confirmer le mot de passe",
                      "Repeat password",
                      "تأكيد كلمة المرور",
                    ),
                    undefined,
                    undefined,
                    true,
                  )}
                {page === "register" &&
                  chip(
                    (form.ok ? "✓ " : "") +
                      tr(
                        "J’accepte les conditions du prototype",
                        "I accept prototype terms",
                        "أقبل شروط النموذج",
                      ),
                    () => G({ ...form, ok: form.ok ? "" : "1" }),
                    !!form.ok,
                  )}
                {page === "register" &&
                  note(
                    tr(
                      "Maquette universitaire. Paiements fictifs. Utilisez des données de test.",
                      "University demo. Simulated billing. Use test data.",
                      "نموذج جامعي. استخدم بيانات تجريبية فقط.",
                    ),
                  )}
                {btn(
                  page === "forgot"
                    ? tr("Envoyer le code", "Send code", "أرسل الرمز")
                    : page === "reset"
                      ? save
                      : head,
                  () =>
                    run(async () => {
                      if (
                        (page === "register" && !form.ok) ||
                        (["register", "reset"].includes(page) &&
                          form.repeat !== form.password)
                      )
                        throw Error(invalid);
                      await api(page, form);
                      if (page === "forgot") {
                        go("reset");
                        G({ email: form.email });
                      } else if (page === "reset") root("login");
                      else root();
                    }),
                  "arrow-right",
                )}
                {page === "login" && (
                  <>
                    {link(reg, "user-plus", () => go("register"))}
                    {link(forgot, "key", () => go("forgot"))}
                  </>
                )}
              </>,
            )}
            {btn(
              tr(
                "Explorer la démo hors ligne",
                "Explore offline demo",
                "عرض دون اتصال",
              ),
              startDemo,
              "play-circle",
              true,
            )}
            {!base &&
              note(
                tr(
                  "Mode local. Le serveur est requis pour les comptes.",
                  "Local mode. Accounts require the server.",
                  "الحسابات تحتاج إلى خادم.",
                ),
              )}
          </>
        );
      case "home":
        return (
          <>
            {row(
              <>
                <View>
                  {note("EL JADIDA    /    FS")}
                  {txt(
                    tr("Bonjour", "Hello", "مرحبا") +
                      " " +
                      d.user.name.split(" ")[0],
                    27,
                    true,
                  )}
                </View>
                {chip("ParkAI ✦", () => go("chat"))}
              </>,
              true,
            )}
            {box(
              <>
                {row(
                  <>
                    {txt("SMART PARKING  2.0", 13, true, cyan)}
                    <Icon name="navigation" color={cyan} size={20} />
                  </>,
                  true,
                )}
                {row(
                  <>
                    {txt(String(count), 55, true, "white")}
                    {txt(
                      "/ 4   " +
                        tr("places libres", "free spaces", "أماكن شاغرة"),
                      17,
                      true,
                      "#d2e2fc",
                    )}
                  </>,
                )}
                <View style={{ flexDirection: "row", gap: 7 }}>
                  {states.map((s, i) => (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        borderRadius: 5,
                        height: 7,
                        backgroundColor:
                          s === "free"
                            ? cyan
                            : s === "busy"
                              ? "#fb7a87"
                              : "#75869c",
                      }}
                    />
                  ))}
                </View>
                {txt(
                  states.includes("unknown")
                    ? unknown +
                        " · " +
                        states.filter((x) => x === "unknown").length
                    : tr("Occupation", "Occupancy", "الإشغال") +
                        "  " +
                        (4 - count) * 25 +
                        " %",
                  14,
                  true,
                  "#d2e2fc",
                )}
                {btn(reserve, () => book(), "plus")}
              </>,
              navy,
            )}
            {live && btn(sessionTitle, () => open(live, "session"), "clock")}
            {row(
              <>
                {txt(labels[1], 20, true)}
                {chip(maps, () => go("maps"))}
              </>,
              true,
            )}
            {plan()}
            {box(
              <>
                {link(
                  ai +
                    "  ·  " +
                    (best
                      ? best.p + (best.score ? "   " + best.score + " %" : "")
                      : "—"),
                  "zap",
                  () => {
                    book();
                    Z(day(now + hour));
                    X(clock(now + hour));
                    V("60");
                  },
                )}
                {note(
                  stamp(now + hour) +
                    " · " +
                    (demo
                      ? sim
                      : tr(
                          "Calendrier uniquement",
                          "Calendar only",
                          "التقويم فقط",
                        )),
                )}
              </>,
            )}
            {upcoming[0] && bookingCard(upcoming[0])}
          </>
        );
      case "parking":
        return (
          <>
            {txt("FS   /   El Jadida", 23, true)}
            {note(
              tr(
                "Touchez une place pour voir son calendrier.",
                "Tap a spot for its calendar.",
                "اختر مكاناً لعرض التقويم.",
              ),
            )}
            {plan()}
            {box(
              <>
                {row(
                  <>
                    {txt("↑ " + enter, 16, true)}
                    {txt(exit + " ↓", 16, true)}
                  </>,
                  true,
                )}
                {link(maps, "map-pin", () => go("maps"))}
                {link(ai, "zap", () => book())}
              </>,
            )}
            {btn(reserve, () => book(), "calendar")}
          </>
        );
      case "detail": {
        let i = places.indexOf(sel);
        return (
          <>
            {box(
              <>
                {txt(sel, 42, true, accent)}
                {txt({ busy: occupied, free, unknown }[states[i]], 19, true)}
                {note(
                  d.rate +
                    " MAD/h   ·   S" +
                    (i + 1) +
                    "   " +
                    (vs[i] ?? "—") +
                    " cm",
                )}
              </>,
            )}
            {box(
              <>
                {txt(
                  tr("Prochaines heures", "Next hours", "الساعات القادمة"),
                  19,
                  true,
                )}
                {Array.from({ length: 6 }, (_, j) => {
                  const s = initial() + j * hour,
                    b = conflict(d.rows, sel, s, s + hour);
                  return (
                    <View key={s}>
                      {row(
                        <>
                          {note(clock(s) + " – " + clock(s + hour))}
                          {txt(
                            b
                              ? reserved
                              : tr("Sans conflit", "No conflict", "متاح للحجز"),
                            14,
                            true,
                            b ? "#cc8911" : accent,
                          )}
                        </>,
                        true,
                      )}
                    </View>
                  );
                })}
              </>,
            )}
            {btn(reserve + " " + sel, () => book(sel), "calendar")}
          </>
        );
      }
      case "book":
        return (
          <>
            {box(
              <>
                {txt("FS  ·  El Jadida", 20, true)}
                {field(
                  "date",
                  tr(
                    "Date · AAAA-MM-JJ",
                    "Date · YYYY-MM-DD",
                    "التاريخ YYYY-MM-DD",
                  ),
                  date,
                  Z,
                )}
                {row(
                  [0, 1, 2].map((i) =>
                    chip(
                      day(now + i * 24 * hour),
                      () => Z(day(now + i * 24 * hour)),
                      date === day(now + i * 24 * hour),
                    ),
                  ),
                )}
                {field(
                  "time",
                  tr("Arrivée · HH:MM", "Arrival · HH:MM", "الوصول HH:MM"),
                  time,
                  X,
                )}
                {field(
                  "duration",
                  tr("Durée (minutes)", "Duration (minutes)", "المدة بالدقائق"),
                  duration,
                  V,
                )}
                {row(
                  [30, 60, 120, 180].map((v) =>
                    chip(
                      v + " min",
                      () => V(String(v)),
                      Number(duration) === v,
                    ),
                  ),
                )}
                {Number.isFinite(end) &&
                  note("→ " + stamp(end) + "   •   " + amount + " MAD")}
                {txt(car, 16, true)}
                {row(
                  d.cars.map((c) =>
                    chip(c.plate, () => C(c.plate), plate === c.plate),
                  ),
                )}
                {link("+ " + car, "truck", () => {
                  CI(-1);
                  go("editCar");
                })}
                {row(
                  <>
                    {chip(
                      tr("Manuel", "Manual", "يدوي"),
                      () => MA(true),
                      manual,
                    )}
                    {chip(
                      demo ? "ParkAI" : labels[1],
                      () => MA(false),
                      !manual,
                    )}
                  </>,
                )}
                {manual &&
                  row(places.map((p) => chip(p, () => S(p), p === sel)))}
              </>,
            )}
            {btn(
              tr("Rechercher", "Search", "بحث"),
              () => {
                if (
                  !plate ||
                  !Number.isSafeInteger(end) ||
                  end <= start ||
                  (!editing?.arrival && start <= Date.now())
                )
                  return F(invalid);
                if (
                  editing?.arrival &&
                  (editing.start !== start ||
                    end <= editing.end ||
                    plate !== editing.plate ||
                    sel !== editing.place ||
                    !manual ||
                    !options.some((x) => x.p === sel))
                )
                  return F(invalid);
                if (manual && options.some((x) => x.p === sel)) result(sel);
                else go("results");
              },
              "search",
            )}
          </>
        );
      case "results": {
        let alt = Array.from(
          { length: 48 },
          (_, i) => start + (i + 1) * 30 * min,
        ).find((x) => ranking(x, x + end - start, edit, plate).length);
        return (
          <>
            {txt(stamp(start) + " → " + stamp(end), 18, true)}
            {note(
              model.length
                ? tr(
                    "Modèle expérimental · estimation à l’arrivée",
                    "Experimental arrival model",
                    "نموذج تجريبي",
                  )
                : demo
                  ? tr(
                      "Simulation pédagogique • probabilités fictives à l’arrivée",
                      "Simulated probabilities at arrival",
                      "احتمالات محاكاة عند الوصول",
                    )
                  : tr(
                      "Créneaux compatibles. Aucun modèle validé.",
                      "Calendar availability. No validated model.",
                      "حسب الحجوزات دون نموذج تنبؤ.",
                    ),
            )}
            {options.map(({ p, score, i }, j) => (
              <View key={p}>
                {box(
                  <>
                    {row(
                      <>
                        {txt(p, 27, true)}
                        {txt(
                          score != null ? score + " %" : free,
                          20,
                          true,
                          accent,
                        )}
                      </>,
                      true,
                    )}
                    {score != null && (
                      <>
                        <View
                          style={{
                            height: 8,
                            borderRadius: 9,
                            backgroundColor: bg,
                          }}
                        >
                          <View
                            style={{
                              height: 8,
                              borderRadius: 9,
                              backgroundColor: "#8b5cf6",
                              width: (score + "%") as any,
                            }}
                          />
                        </View>
                        {demo &&
                          note(
                            [1, 2, 3]
                              .map(
                                (h) =>
                                  clock(start + h * hour) +
                                  " · " +
                                  forecast(i, start + h * hour) +
                                  "%",
                              )
                              .join("    "),
                          )}
                      </>
                    )}
                    {btn(
                      (j === 0 && score ? "★ " : "") + reserve + " " + p,
                      () => result(p),
                      "check",
                      j !== 0,
                    )}
                  </>,
                )}
              </View>
            ))}
            {places
              .filter((p) => !options.some((x) => x.p === p))
              .map((p) => (
                <View key={p}>{note(p + " · " + reserved)}</View>
              ))}
            {!options.length &&
              alt &&
              btn(stamp(alt) + " →", () => {
                Z(day(alt));
                X(clock(alt));
              })}
            {btn(modify, back, "edit", true)}
          </>
        );
      }
      case "confirm":
        return (
          <>
            {box(
              <>
                {txt(sel, 38, true)}
                {txt(plate, 20, true)}
                {txt(stamp(start) + " → " + stamp(end))}
                {note(duration + " min   ×   " + d.rate + " MAD/h")}
                {txt(amount + " MAD", 26, true, accent)}
                {note(
                  tr(
                    "Paiement simulé, sans débit.",
                    "Simulated payment, no charge.",
                    "محاكاة الدفع بدون خصم.",
                  ),
                )}
              </>,
            )}
            {btn(tr("Confirmer", "Confirm", "تأكيد"), saveBooking, "check")}
            {btn(modify, back, "edit", true)}
          </>
        );
      case "bookings": {
        const list =
          filter === 0
            ? upcoming
            : filter === 1
              ? own.filter((x) => x.arrival && !x.departure)
              : own
                  .filter((x) => !active(x) || (!x.arrival && x.end <= now))
                  .reverse();
        return (
          <>
            {row(
              [
                tr("À venir", "Upcoming", "القادمة"),
                tr("En cours", "Active", "الحالية"),
                stats,
              ].map((s, i) => chip(s, () => Q(i), filter === i)),
            )}
            {!list.length &&
              box(
                note(
                  tr(
                    "Aucune réservation ici.",
                    "No bookings here.",
                    "لا حجوزات هنا.",
                  ),
                ),
              )}
            {list.map(bookingCard)}
            {btn(reserve, () => book(), "plus")}
          </>
        );
      }
      case "ticket":
      case "session":
      case "access": {
        const r = current;
        if (!r) return note("—");
        const valid = active(r) && (r.end > now || !!r.arrival);
        return (
          <>
            {box(
              <>
                {row(
                  <>
                    {txt(r.place, 30, true)}
                    {note(r.status)}
                  </>,
                  true,
                )}
                {txt(r.plate, 18, true)}
                {note(stamp(r.start) + " → " + stamp(r.end))}
                {txt(fee(r.start, r.end, d.rate) + " MAD • " + sim, 14, true)}
                {page === "ticket" && valid && (
                  <View
                    style={{
                      alignSelf: "center",
                      backgroundColor: "white",
                      padding: 16,
                      borderRadius: 12,
                    }}
                  >
                    <QRCode
                      getRef={(v: any) => (qrRef.current = v)}
                      value={r.qr}
                      size={175}
                    />
                  </View>
                )}
                {note(r.id)}
                {r.arrival && !r.departure && (
                  <>
                    {txt(elapsed(now - r.arrival), 33, true, accent)}
                    {note(
                      tr("Temps restant", "Remaining", "المتبقي") +
                        " " +
                        elapsed(r.end - now),
                    )}
                  </>
                )}
              </>,
            )}
            {page === "ticket" &&
              valid &&
              btn(
                tr("Ticket PDF", "PDF ticket", "تذكرة PDF"),
                () => run(() => exportTicket(r, qrRef.current)),
                "share",
                true,
              )}
            {valid &&
              page !== "access" &&
              btn(
                access + " · " + (r.arrival ? exit : enter),
                () => open(r, "access"),
                "unlock",
              )}
            {page === "access" && valid && (
              <>
                {note(
                  "S" +
                    (r.arrival ? 6 : 5) +
                    " · " +
                    (vs[r.arrival ? 5 : 4] ?? "—") +
                    " cm   /   " +
                    d.gates.mode,
                )}
                {btn(
                  tr("Demander l’ouverture", "Request opening", "طلب الفتح"),
                  () => passage(r),
                  "unlock",
                )}
              </>
            )}
            {valid &&
              page !== "access" &&
              btn(
                r.arrival ? tr("Prolonger", "Extend", "تمديد") : modify,
                () => book(r.place, r),
                "edit",
                true,
              )}
            {valid &&
              !r.arrival &&
              page === "ticket" &&
              btn(
                form.confirm
                  ? tr(
                      "Confirmer l’annulation",
                      "Confirm cancellation",
                      "تأكيد الإلغاء",
                    )
                  : cancel,
                () => {
                  if (!form.confirm) return G({ confirm: "1" });
                  run(async () => {
                    if (demo)
                      await local({
                        ...d,
                        rows: d.rows.map((x) =>
                          x.id === id ? { ...x, status: "CANCELLED" } : x,
                        ),
                      });
                    else await api("cancel", { id });
                    root("bookings");
                  });
                },
                "x",
                false,
                true,
              )}
          </>
        );
      }
      case "profile":
        return (
          <>
            {box(
              <>
                {row(
                  <>
                    {photo ? (
                      <Image
                        source={{ uri: photo }}
                        style={{ width: 54, height: 54, borderRadius: 27 }}
                      />
                    ) : (
                      <Icon name="user" size={32} color={accent} />
                    )}
                    {txt(d.user.name, 22, true)}
                  </>,
                )}
                {note(d.user.email)}
                {link(profile, "edit", () => {
                  go("prefs");
                  G({ ...d.user });
                })}
                {link(car, "truck", () => go("cars"))}
                {link(stats, "bar-chart-2", () => go("stats"))}
                {link("ParkAI", "zap", () => go("chat"))}
                {link(maps, "navigation", () => go("maps"))}
                {d.user.role === "agent" &&
                  link(agent, "shield", () => go("agent"))}
              </>,
            )}
            {box(
              <>
                {langs()}
                {link(
                  (dark ? "✓ " : "") +
                    tr("Mode sombre", "Dark mode", "الوضع الداكن"),
                  "moon",
                  () => K(!dark),
                )}
                {link((alerts ? "✓ " : "") + labels[3], "bell", () =>
                  A(!alerts),
                )}
              </>,
            )}
            {btn(tr("Déconnexion", "Log out", "خروج"), logout, "log-out", true)}
          </>
        );
      case "prefs":
        return (
          <>
            {box(
              <>
                {field("name", profile)}
                {field("phone", tr("Téléphone", "Phone", "الهاتف"))}
                {btn(
                  tr("Photo locale", "Local photo", "صورة محلية"),
                  () =>
                    run(async () => {
                      let x = await Photos.launchImageLibraryAsync({
                        quality: 0.45,
                      });
                      if (!x.canceled) {
                        Y(x.assets[0].uri);
                        await Store.setItem(
                          "photo:" + d.user.email,
                          x.assets[0].uri,
                        );
                      }
                    }),
                  "image",
                  true,
                )}
                {!demo && (
                  <>
                    {field(
                      "old",
                      tr(
                        "Mot de passe actuel",
                        "Old password",
                        "كلمة المرور الحالية",
                      ),
                      undefined,
                      undefined,
                      true,
                    )}
                    {field(
                      "password",
                      tr(
                        "Nouveau mot de passe (facultatif)",
                        "New password (optional)",
                        "كلمة مرور جديدة",
                      ),
                      undefined,
                      undefined,
                      true,
                    )}
                  </>
                )}
                {btn(
                  save,
                  () =>
                    run(async () => {
                      if (!form.name?.trim()) throw Error(invalid);
                      if (demo)
                        await local({
                          ...d,
                          user: {
                            ...d.user,
                            name: form.name,
                            phone: form.phone,
                          },
                        });
                      else if ((await api("profile", form)).logout) return;
                      back();
                    }),
                  "save",
                )}
              </>,
            )}
            {note(
              tr(
                "Compte et réservations enregistrés sur le serveur en mode connecté.",
                "Online accounts and bookings are stored on server.",
                "الحساب والحجوزات تحفظ على الخادم عند الاتصال.",
              ),
            )}
            {btn(
              demo
                ? tr("Réinitialiser la démo", "Reset demo", "إعادة ضبط العرض")
                : remove,
              () => go("delete"),
              "trash",
              true,
            )}
          </>
        );
      case "delete":
        return (
          <>
            {txt(
              tr(
                "Cette action est irréversible.",
                "This cannot be undone.",
                "لا يمكن التراجع.",
              ),
              18,
              true,
            )}
            {!demo &&
              field(
                "password",
                tr("Mot de passe", "Password", "كلمة المرور"),
                undefined,
                undefined,
                true,
              )}
            {btn(
              remove,
              () =>
                run(async () => {
                  if (demo) {
                    await Store.removeItem(key);
                    await logout();
                  } else await api("delete", form);
                  await Store.removeItem("photo:" + d.user.email);
                }),
              "trash",
              false,
              true,
            )}
          </>
        );
      case "cars":
      case "editCar": {
        const update = (cars: Car[]) =>
          run(async () => {
            if (
              new Set(cars.map((c) => c.plate)).size !== cars.length ||
              cars.some((c) => c.plate.length < 2) ||
              upcoming
                .concat(live ? [live] : [])
                .some((r) => !cars.some((c) => c.plate === r.plate))
            )
              throw Error(invalid);
            if (demo) await local({ ...d, cars });
            else await api("cars", { cars });
            if (page === "editCar") {
              C(form.plate?.toUpperCase().trim() || "");
              back();
            }
          });
        if (page === "editCar")
          return box(
            <>
              {field("plate", tr("Immatriculation", "Plate", "اللوحة"))}
              {field(
                "model",
                tr("Marque et modèle", "Make and model", "النوع والطراز"),
              )}
              {field("color", tr("Couleur", "Colour", "اللون"))}
              {field("type", tr("Type", "Type", "الصنف"))}
              {btn(
                save,
                () => {
                  let c = {
                    ...blank,
                    ...form,
                    plate: (form.plate || "").toUpperCase().trim(),
                  };
                  update(
                    carIndex < 0
                      ? [...d.cars, c]
                      : d.cars.map((x, i) => (i === carIndex ? c : x)),
                  );
                },
                "save",
              )}
            </>,
          );
        return (
          <>
            {d.cars.map((c, i) => (
              <View key={c.plate}>
                {box(
                  <>
                    {txt((i === 0 ? "★ " : "") + c.plate, 20, true)}
                    {note([c.model, c.color, c.type].join("  "))}
                    {row(
                      <>
                        {chip(modify, () => {
                          CI(i);
                          go("editCar");
                          G({ ...c });
                        })}
                        {chip(remove, () =>
                          update(d.cars.filter((x) => x !== c)),
                        )}
                        {i > 0 &&
                          chip("★", () =>
                            update([c, ...d.cars.filter((x) => x !== c)]),
                          )}
                      </>,
                    )}
                  </>,
                )}
              </View>
            ))}
            {btn(
              "+ " + car,
              () => {
                CI(-1);
                go("editCar");
              },
              "truck",
            )}
          </>
        );
      }
      case "alerts":
        return (
          <>
            {link((alerts ? "✓ " : "") + labels[3], "bell", () => A(!alerts))}
            {alerts && own.length
              ? own
                  .slice()
                  .reverse()
                  .map((r) => (
                    <View key={r.id}>
                      {box(
                        <>
                          {txt(
                            r.place +
                              "   " +
                              (r.departure
                                ? stats
                                : r.arrival
                                  ? sessionTitle
                                  : r.status),
                            16,
                            true,
                          )}
                          {note(stamp(r.start) + " → " + stamp(r.end))}
                          {active(r) &&
                            r.end > now &&
                            (r.arrival
                              ? r.end - now <= 10 * min
                              : r.start - now <= 15 * min) &&
                            txt(
                              r.arrival ? "≤ 10 min" : "≤ 15 min",
                              17,
                              true,
                              accent,
                            )}
                          {link(ticket, "arrow-right", () => open(r))}
                        </>,
                      )}
                    </View>
                  ))
              : note("—")}
          </>
        );
      case "stats": {
        const done = own.filter((r) => r.departure),
          total = done.reduce((s, r) => s + r.departure! - r.arrival!, 0);
        return (
          <>
            {box(
              <>
                {txt(done.length + "   /   " + elapsed(total), 23, true)}
                {note(
                  tr(
                    "Visites et durée totale",
                    "Visits and total time",
                    "الزيارات والمدة",
                  ),
                )}
                {txt(
                  done
                    .reduce((s, r) => s + fee(r.start, r.end, d.rate), 0)
                    .toFixed(2) +
                    " MAD · " +
                    sim,
                )}
                {row(
                  Array.from({ length: 7 }, (_, i) => {
                    let k = day(now - (6 - i) * 24 * hour),
                      n = done.filter((r) => day(r.arrival!) === k).length;
                    return (
                      <View
                        key={i}
                        style={{
                          alignItems: "center",
                          justifyContent: "flex-end",
                          height: 110,
                        }}
                      >
                        {note(n + "")}
                        <View
                          style={{
                            width: 19,
                            height: Math.min(58, 4 + n * 12),
                            backgroundColor: blue,
                            borderRadius: 4,
                          }}
                        />
                        {note(k.slice(8))}
                      </View>
                    );
                  }),
                  true,
                )}
              </>,
            )}
            {done.reverse().map(bookingCard)}
          </>
        );
      }
      case "maps": {
        const dest =
          process.env.EXPO_PUBLIC_DESTINATION ||
          "Faculté des Sciences El Jadida Maroc";
        return (
          <>
            {box(
              <>
                <Icon name="map-pin" size={34} color={accent} />
                {txt(dest, 22, true)}
                {note(distance)}
                {btn(
                  maps + " · Google Maps",
                  () =>
                    Linking.openURL(
                      "https://www.google.com/maps/dir/?api=1&destination=" +
                        encodeURIComponent(dest),
                    ),
                  "navigation",
                )}
                {btn(
                  tr(
                    "Distance à vol d’oiseau",
                    "Straight line distance",
                    "المسافة المباشرة",
                  ),
                  () =>
                    run(async () => {
                      if (
                        !(await Location.requestForegroundPermissionsAsync())
                          .granted
                      )
                        throw Error("GPS");
                      const a = (await Location.getCurrentPositionAsync())
                          .coords,
                        b = (await Location.geocodeAsync(dest))[0];
                      if (!b) throw Error("Google Maps");
                      const rad = Math.PI / 180;
                      DI(
                        (
                          12742 *
                          Math.asin(
                            Math.sqrt(
                              Math.sin(((a.latitude - b.latitude) * rad) / 2) **
                                2 +
                                Math.cos(a.latitude * rad) *
                                  Math.cos(b.latitude * rad) *
                                  Math.sin(
                                    ((a.longitude - b.longitude) * rad) / 2,
                                  ) **
                                    2,
                            ),
                          )
                        ).toFixed(2) + " km",
                      );
                    }),
                  "target",
                  true,
                )}
              </>,
            )}
          </>
        );
      }
      case "agent":
        return box(
          <>
            {link(titles.scan, "camera", () => {
              SC("");
              R(undefined);
              go("scan");
            })}
            {link(titles.sensors, "activity", () => go("sensors"))}
            {link(titles.gates, "sliders", () => go("gates"))}
          </>,
        );
      case "sensors":
        return (
          <>
            {demo &&
              note(
                tr(
                  "Touchez une mesure pour la simuler.",
                  "Tap a value to simulate it.",
                  "اختر قيمة للمحاكاة.",
                ),
              )}
            {vs.map((v: number | null, i: number) => (
              <View key={i}>
                {box(
                  <>
                    {txt(
                      "S" +
                        (i + 1) +
                        "  /  " +
                        (places[i] || [enter, exit][i - 4]) +
                        "   ·   " +
                        (v == null ? "NO ECHO" : v + " cm"),
                      17,
                      true,
                    )}
                    {demo &&
                      row(
                        [8, 50, null].map((n) =>
                          chip(
                            n === null ? "NO ECHO" : n + " cm",
                            () => {
                              const sensors = d.sensors.slice();
                              sensors[i] = n;
                              local({ ...d, sensors });
                            },
                            v === n,
                          ),
                        ),
                      )}
                  </>,
                )}
              </View>
            ))}
          </>
        );
      case "gates":
        return (
          <>
            {note(
              d.gates.mode +
                " • " +
                tr(
                  "Commandes, position mécanique non vérifiée",
                  "Commands, physical position unverified",
                  "أوامر دون تأكيد الموضع",
                ),
            )}
            {["entry", "exit"].map((side, i) => (
              <View key={side}>
                {box(
                  <>
                    {txt([enter, exit][i] + " · " + d.gates[side], 18, true)}
                    {btn(
                      titles.scan,
                      () => {
                        SC("");
                        R(undefined);
                        go("scan");
                      },
                      "camera",
                    )}
                    {btn(
                      tr(
                        "Fermer la voie dégagée",
                        "Close clear lane",
                        "إغلاق الممر الخالي",
                      ),
                      () =>
                        run(async () => {
                          if (state(vs[4 + i], 4 + i) !== "free")
                            throw Error(invalid);
                          if (!demo) await api("close", { side });
                          F("✓");
                        }),
                      "lock",
                      true,
                    )}
                  </>,
                )}
              </View>
            ))}
          </>
        );
      case "scan":
        return (
          <>
            {!perm?.granted
              ? btn(
                  tr("Autoriser la caméra", "Allow camera", "تفعيل الكاميرا"),
                  () => ask(),
                  "camera",
                )
              : !scan && (
                  <CameraView
                    style={{ height: 270 }}
                    barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                    onBarcodeScanned={(e) => verify(e.data)}
                  />
                )}
            {field("qr", "Code QR")}
            {btn(
              tr("Vérifier", "Verify", "تحقق"),
              () => verify(form.qr),
              "check",
            )}
            {scan &&
              btn(
                "↻ QR",
                () => {
                  SC("");
                  R(undefined);
                },
                "refresh-cw",
                true,
              )}
            {demo &&
              upcoming.map((r) => (
                <View key={r.id}>
                  {chip(sim + " " + r.id, () => verify(r.qr))}
                </View>
              ))}
            {verified &&
              box(
                <>
                  {txt(verified.place + " · " + verified.plate, 18, true)}
                  {note(stamp(verified.start) + " → " + stamp(verified.end))}
                  {btn(
                    verified.arrival ? exit : enter,
                    () => passage(verified, true),
                    "unlock",
                  )}
                </>,
              )}
          </>
        );
      case "chat": {
        const reply = (s: string) =>
          AN(
            /tarif|prix|cost|price|سعر/.test(s)
              ? d.rate + " MAD/h"
              : /réserv|book|حجز|fin/.test(s)
                ? live
                  ? stamp(live.end)
                  : upcoming[0]
                    ? stamp(upcoming[0].start)
                    : reserve
                : /prévi|meilleur|best|forecast|توقع/.test(s)
                  ? best
                    ? best.p +
                      " · " +
                      stamp(now + hour) +
                      (best.score ? " · " + sim + " " + best.score + "%" : "")
                    : "—"
                  : count + " / 4   ·   " + free,
          );
        return (
          <>
            {box(
              <>
                <Icon name="zap" size={34} color={cyan} />
                {txt(
                  tr(
                    "Comment puis-je vous aider ?",
                    "How can I help?",
                    "كيف أساعدك؟",
                  ),
                  24,
                  true,
                  "white",
                )}
                {txt(
                  tr(
                    "Assistant local par mots-clés",
                    "Local keyword assistant",
                    "مساعد محلي بالكلمات المفتاحية",
                  ),
                  14,
                  false,
                  cyan,
                )}
              </>,
              navy,
            )}
            {row(
              [free, ai, labels[2], tr("Tarif", "Price", "سعر")].map((s) =>
                chip(s, () => reply(s.toLowerCase())),
              ),
            )}
            {answer && box(txt(answer, 20, true))}
            {field("question", "ParkAI")}
            {btn(
              tr("Envoyer", "Send", "إرسال"),
              () => reply((form.question || "").toLowerCase()),
              "send",
            )}
            {btn(reserve, () => book(), "calendar", true)}
          </>
        );
      }
    }
  }
  const nav = !!head && !auth;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar style={dark ? "light" : "dark"} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, width: "100%", maxWidth: 620, alignSelf: "center" }}
      >
        {nav && (
          <View
            style={{ paddingHorizontal: 18, paddingTop: 9, paddingBottom: 8 }}
          >
            {row(
              <>
                {page !== "home" && (
                  <Pressable
                    accessibilityLabel="Retour"
                    hitSlop={10}
                    onPress={back}
                  >
                    <Icon name="arrow-left" size={22} color={ink} />
                  </Pressable>
                )}
                {txt(page === "home" ? "Smart Parking" : head, 18, true)}
                <View style={{ flex: 1 }} />
                <Pressable
                  onPress={() =>
                    demo ? page !== "sensors" && go("sensors") : refresh()
                  }
                >
                  {txt(
                    stale ? "● Offline" : demo ? "● " + sim : "● " + d.source,
                    12,
                    true,
                    stale ? "#df6767" : accent,
                  )}
                </Pressable>
              </>,
            )}
          </View>
        )}
        {(!!msg || busy) && (
          <View style={{ padding: 13, backgroundColor: navy }}>
            {txt(busy ? "…" : msg, 15, true, "white")}
          </View>
        )}
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 18, gap: 15, paddingBottom: 44 }}
        >
          {content()}
        </ScrollView>
        {nav && (
          <View
            style={{
              flexDirection: rtl ? "row-reverse" : "row",
              backgroundColor: card,
              borderTopWidth: 1,
              borderColor: border,
              paddingVertical: 10,
            }}
          >
            {tabs.map((p, i) => (
              <Pressable
                key={p}
                accessibilityRole="tab"
                onPress={() => root(p)}
                style={{
                  flex: i === 2 ? 1.4 : 1,
                  alignItems: "center",
                  gap: 5,
                  paddingVertical: 4,
                }}
              >
                <Icon
                  name={icons[i]}
                  size={21}
                  color={page === p ? accent : dim}
                />
                {txt(labels[i], 10, page === p, page === p ? accent : dim)}
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
