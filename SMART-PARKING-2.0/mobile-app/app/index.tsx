import { City, Mark, TopCar } from "../src/Artwork";
import { useFonts } from "expo-font";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { useWindowDimensions } from "react-native";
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
import { Schedule } from "../src/Schedule";
import { Directions } from "../src/Directions";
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
  navy = "#15152c",
  blue = "#5846ea";
export default function Mobile() {
  const [loaded] = useFonts({
    Heavy: Manrope_800ExtraBold,
    Body: Manrope_500Medium,
  });
  const compact = useWindowDimensions().width < 365;
  const qrRef = useRef<any>(null),
    [simAI, setSimAI] = useState(false),
    [originAI, sourceAI] = useState("loading"),
    [fromAI, chosenAI] = useState(false);
  const [page, P] = useState("splash"),
    [history, H] = useState<string[]>([]),
    scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [d, D] = useState<Data>(sample),
    [method, setMethod] = useState<"test" | "onsite" | "paypal" | "stripe">(
      "onsite",
    ),
    [decline, setDecline] = useState(false),
    [demo, M] = useState(true),
    [token, T] = useState(""),
    [online, O] = useState(true),
    [busy, B] = useState(false);
  const dark = false,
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
    [future, setFuture] = useState<(number | null)[][]>([]);
  const fade = useRef(new Animated.Value(0)).current,
    session = useRef(0),
    mounted = useRef(false);
  const tr = (fr: string, en: string, ar: string) => [fr, en, ar][lang];
  const rtl = lang === 2,
    bg = dark ? "#0f101b" : "#f6f7fb",
    card = dark ? "#1c1d31" : "#ffffff",
    ink = dark ? "#edf6ff" : navy,
    dim = dark ? "#adbed4" : "#646781",
    border = dark ? "#32344c" : "#e5e6f0",
    accent = dark ? "#b7afff" : blue;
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
    agent = tr("Administration", "Administration", "الإدارة"),
    profile = tr("Mon compte", "Account", "حسابي"),
    sim = tr("Simulation", "Simulation", "محاكاة"),
    invalid = tr("Vérifiez les champs", "Check the fields", "تحقق من البيانات"),
    ticket = tr("Ticket numérique", "Digital ticket", "التذكرة"),
    access = tr("Accès", "Access", "الدخول"),
    sessionTitle = tr("Stationnement", "Parking session", "مدة الوقوف"),
    free = tr("Libre", "Free", "شاغر"),
    occupied = tr("Occupée", "Occupied", "مشغول"),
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

    J("");
    E("");
    await tokenStore("");
    root("login");
  }
  useEffect(() => {
    Animated.timing(fade, {
      toValue: 1,
      duration: 600,
      useNativeDriver: Platform.OS !== "web",
    }).start();
    const t = setInterval(() => N(Date.now()), 1000);
    const delay = setTimeout(async () => {
      const pref = JSON.parse((await Store.getItem("prefs2")) || "{}");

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
  useEffect(() => {
    if (
      demo &&
      !busy &&
      page !== "splash" &&
      d.rows.some(
        (r) => r.mine && active(r) && !r.arrival && now >= r.start + 10 * min,
      )
    )
      void local({
        ...d,
        rows: d.rows.map((r) =>
          r.mine && active(r) && !r.arrival && now >= r.start + 10 * min
            ? { ...r, status: "CANCELLED" }
            : r,
        ),
      });
  }, [demo, busy, page, now, d.rows]);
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
  const virtual = !demo && !stale && d.source === "SIM" ? d.simulation?.bays : undefined;
  const states = places.map((p, i) => virtual ? (virtual[p]==="occupied" ? "busy" : "free") : state(vs[i], i)),
    count = states.filter(
      (x, i) => x === "free" && virtual?.[places[i]]!=="reserved" && !conflict(d.rows, places[i], now, now + 1),
    ).length;
  const missing = states.filter((x) => x === "unknown").length;
  function signal(i: number) {
    const info = d.spots?.[i];
    if (stale) return tr("Hors ligne", "Offline", "غير متصل");
    if (info?.reason === "stale") return tr("Mesure ancienne", "Stale data", "قراءة قديمة");
    if (info?.reason === "missing") return tr("Aucune mesure", "No data", "لا توجد قراءة");
    if (info?.raw && (info.raw < 2 || info.raw > 400))
      return (
        tr("Hors plage", "Out of range", "خارج النطاق") +
        " · " +
        (info.raw < 2 ? "< 2" : "> 400") + " (" + String(info.raw) + ")" +
        " cm"
      );
    return info?.reason === "echo"
      ? tr("Sans écho", "No echo", "لا صدى")
      : tr("Non confirmée", "Unconfirmed", "غير مؤكدة");
  }
  const urgent = own.filter(
    (r) =>
      active(r) &&
      !r.departure &&
      r.end > now &&
      (r.arrival ? r.end - now <= 10 * min : r.start - now <= 15 * min),
  );
  const start = parse(date, time),
    end = start + Number(duration) * min,
    amount = fee(start, end, d.rate);
  useEffect(() => {
    setFuture([]);
    sourceAI("loading");
    if (demo || !token || page !== "results" || !Number.isSafeInteger(start))
      return;
    const controller = new AbortController();
    let alive = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetch(base + "/mobile/recommendations/" + start + "?simulation=" + simAI, {
      headers: { Authorization: "Bearer " + token },
      signal: controller.signal,
    })
      .then(async (r) => {
        if (r.status === 404) throw Error("missing-route");
        if (!r.ok) throw Error();
        const { values, source } = await r.json();
        if (
          !["simulation", "history", "fallback"].includes(source) ||
          !Array.isArray(values) ||
          values.length !== 7 ||
          !values.every(
            (row: any) =>
              Array.isArray(row) &&
              row.length === 4 &&
              row.every(
                (n) => n === null || (Number.isFinite(n) && n >= 0 && n <= 100),
              ),
          )
        )
          throw Error();
        if (alive) {
          setFuture(values);
          sourceAI(source);
        }
      })
      .catch((e) => {
        if (alive) sourceAI(e.message === "missing-route" ? "missing" : "error");
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      alive = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [start, page, demo, token, simAI]);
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
          : page === "results"
            ? (future[(s - start) / (30 * min)]?.[i] ?? null)
            : null,
      }))
      .filter((x) => !conflict(d.rows, x.p, s, e, ref, vehicle))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const options = ranking(start, end, edit, plate),
    best = ranking(now + hour, now + 2 * hour)[0];
  function book(p = "", r?: Ticket) {
    setSimAI(false);
    chosenAI(false);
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
        end - start > (d.maxHours ?? 24) * hour ||
        !plate ||
        conflict(d.rows, sel, start, end, edit, plate)
      )
        throw Error(invalid);
      if (method === "test" && decline)
        throw Error(
          tr(
            "Carte de test refusée. Changez de carte ou payez sur place.",
            "Test card declined. Change card or pay on site.",
            "البطاقة التجريبية مرفوضة",
          ),
        );
      const cents = Math.round(amount * 100);
      let row: Ticket = {
        payment: {
          method,
          cents,
          receipt: "SPM-" + Crypto.randomUUID().slice(0, 8).toUpperCase(),
        },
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
        let x = await api("book", {
          method,
          cents,
          id: edit,
          place: sel,
          start,
          end,
          plate,
        });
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
        !virtual && (state(vs[i], i) !== "busy" ||
        (!r.arrival && states[places.indexOf(r.place)] !== "free"))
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
          { ...(byScan ? { scan } : { id: r.id }), simulation: !!virtual },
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
        fontFamily: loaded && !rtl ? (bold ? "Heavy" : "Body") : undefined,
        fontWeight: loaded && !rtl ? undefined : bold ? "700" : "400",
        letterSpacing: rtl ? 0 : size > 22 ? -0.95 : bold ? -0.28 : 0,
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
        borderRadius: 24,
        boxShadow: dark ? "none" : "0px 5px 16px #16103308",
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
        borderRadius: 17,
        borderWidth: secondary ? 1 : 0,
        borderColor: border,
        minHeight: 54,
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
        paddingVertical: 3,
      }}
    >
      <View style={{ borderRadius: 12, backgroundColor: soft, padding: 10 }}>
        <Icon name={ic} size={18} color={accent} />
      </View>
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
        backgroundColor: on ? blue : bg,
        paddingVertical: 10,
        paddingHorizontal: compact ? 8 : 11,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: on ? blue : border,
      }}
    >
      {txt(s, compact ? 12 : 13, true, on ? "white" : ink)}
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

  const soft = dark ? "#2b2850" : "#eeecff";
  const flow = rtl ? "row-reverse" : "row";
  const identity = () =>
    row(
      <>
        <Mark />
        {txt("Smart Parking 2.9", 17, true)}
      </>,
    );
  const badge = (s: string, c = accent, b = soft) => (
    <View
      style={{
        flexDirection: flow,
        alignItems: "center",
        gap: 6,
        backgroundColor: b,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 20,
      }}
    >
      <View
        style={{ width: 6, height: 6, borderRadius: 6, backgroundColor: c }}
      />
      {txt(s, 11, true, c)}
    </View>
  );
  const status = (
    <Pressable
      accessibilityRole="button"
      onPress={() => (demo ? page !== "sensors" && go("sensors") : refresh())}
    >
      {badge(
        stale ? "Offline" : demo ? sim : d.source,
        stale ? "#bb3849" : accent,
      )}
    </Pressable>
  );
  const hero = () => (
    <View
      style={{
        borderRadius: 27,
        overflow: "hidden",
        backgroundColor: "#5946eb",
        minHeight: 198,
      }}
    >
      <View
        style={{
          position: "absolute",
          width: compact ? "55%" : "59%",
          aspectRatio: 300 / 230,
          bottom: 0,
          right: rtl ? undefined : -3,
          left: rtl ? -3 : undefined,
        }}
      >
        <City />
      </View>
      <View
        style={{
          padding: 20,
          gap: 3,
          alignItems: rtl ? "flex-end" : "flex-start",
        }}
      >
        {row(
          <>
            <Icon name="map-pin" size={15} color="white" />
            {txt("FS · El Jadida", 14, true, "white")}
          </>,
        )}
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          {txt(missing === 4 ? "—" : count, 51, true, "white")}
          {txt("/ 4", 23, true, "#d6d1ff")}
        </View>
        {txt(
          missing
            ? tr(
                "places libres confirmées",
                "confirmed free",
                "أماكن متاحة مؤكدة",
              )
            : tr(
                count === 1 ? "place libre" : "places libres",
                count === 1 ? "free space" : "free spaces",
                "أماكن شاغرة",
              ),
          15,
          true,
          "white",
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => book()}
          style={({ pressed }) => ({
            backgroundColor: pressed ? "#dedcff" : "white",
            paddingHorizontal: compact ? 10 : 16,
            paddingVertical: 12,
            borderRadius: 15,
            marginTop: 13,
            gap: compact ? 5 : 10,
            flexDirection: flow,
            alignItems: "center",
          })}
        >
          {txt(reserve, 15, true, blue)}
          <Icon
            name={rtl ? "arrow-left" : "arrow-right"}
            size={17}
            color={blue}
          />
        </Pressable>
      </View>
    </View>
  );
  const plan = () => (
    <View
      style={{
        borderRadius: 24,
        padding: 12,
        backgroundColor: card,
        borderWidth: 1,
        borderColor: border,
        gap: 9,
      }}
    >
      {[0, 2].map((j) => (
        <React.Fragment key={j}>
          {j === 2 && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 6,
              }}
            >
              <Icon name="arrow-right" size={17} color={dim} />
              <View
                style={{
                  flex: 1,
                  borderBottomWidth: 1,
                  borderColor: dark ? "#565970" : "#c8cadb",
                  borderStyle: "dashed",
                }}
              />
              <Icon name="arrow-right" size={17} color={dim} />
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 11 }}>
            {[j, j + 1].map((i) => {
              const p = places[i],
                b = virtual ? virtual[p]==="reserved" : conflict(d.rows, p, now, now + 1),
                st = states[i],
                open = st === "free" && !b;
              const col =
                st === "busy"
                  ? dark
                    ? "#ff9985"
                    : "#ba483a"
                  : st === "unknown"
                    ? dim
                    : b
                      ? dark
                        ? "#ffcb77"
                        : "#975905"
                      : dark
                        ? "#75edc3"
                        : "#047459";
              return (
                <Pressable
                  key={p}
                  accessibilityRole="button"
                  onPress={() => {
                    S(p);
                    go("detail");
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    opacity: pressed ? 0.6 : 1,
                    paddingHorizontal: compact ? 8 : 12,
                    paddingVertical: 12,
                    gap: 6,
                    borderRadius: 15,
                    minHeight: 80,
                    backgroundColor: open ? (dark ? "#123d37" : "#e2f9f1") : bg,
                    borderColor: open ? (dark ? "#278674" : "#6ecaae") : bg,
                    borderWidth: 1.3,
                    borderStyle: open ? "dashed" : "solid",
                  })}
                >
                  <View
                    style={{
                      flexDirection: flow,
                      alignItems: "center",
                      justifyContent: "space-between",
                      height: 34,
                    }}
                  >
                    {txt(p, 20, true)}
                    {st === "busy" ? (
                      <View style={{ width: "60%", height: 34 }}>
                        <TopCar red={i === 2} />
                      </View>
                    ) : (
                      <Icon
                        name={
                          open
                            ? "plus-circle"
                            : st === "unknown"
                              ? "help-circle"
                              : "clock"
                        }
                        size={20}
                        color={col}
                      />
                    )}
                  </View>
                  {txt(
                    (st === "busy"
                      ? occupied
                      : st === "unknown"
                        ? signal(i)
                        : open
                          ? free
                          : reserved) +
                      (b && st !== "free" ? " · " + reserved : ""),
                    12,
                    true,
                    col,
                  )}
                </Pressable>
              );
            })}
          </View>
        </React.Fragment>
      ))}
      {virtual && note(tr("Simulation · Les réservations à venir sont protégées. L’entrée et la sortie se simulent depuis le ticket.", "Simulation · Future bookings protected. Use your ticket to enter or exit.", "محاكاة • الدخول والخروج من التذكرة"))}
      {!!missing &&
        note(
          tr(
            "Les places exigent une mesure de moins de 15 s entre 2 et 400 cm. Les prévisions simulées ne modifient pas ce plan.",
            "Last known states are not live. Tap a space for details.",
            "البيانات السابقة ليست مباشرة. اضغط للتفاصيل.",
          ),
        )}
    </View>
  );
  const strip = (ic: I, title: string, sub: string, action: () => void) => (
    <Pressable
      onPress={action}
      style={{
        backgroundColor: soft,
        borderRadius: 21,
        flexDirection: flow,
        padding: 15,
        alignItems: "center",
        gap: 12,
      }}
    >
      <View style={{ borderRadius: 14, padding: 11, backgroundColor: blue }}>
        <Icon name={ic} size={20} color="white" />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {txt(title, 15, true)}
        {note(sub)}
      </View>
      <Icon
        name={rtl ? "chevron-left" : "chevron-right"}
        color={accent}
        size={18}
      />
    </Pressable>
  );
  const steps = () => (
    <View style={{ gap: 10 }}>
      {row(
        [reserve, ai, tr("Confirmation", "Review", "تأكيد")].map((s, i) => (
          <View key={i} style={{ flex: 1, gap: 6 }}>
            <View
              style={{
                backgroundColor:
                  i <= ["book", "results", "confirm"].indexOf(page)
                    ? blue
                    : border,
                height: 4,
                borderRadius: 5,
              }}
            />
            {txt(
              s,
              compact ? 10 : 11,
              true,
              i === ["book", "results", "confirm"].indexOf(page) ? accent : dim,
            )}
          </View>
        )),
      )}
    </View>
  );
  function hosted(r: Ticket) {
    const pay = r.payment;
    if (!pay || !["stripe", "paypal"].includes(pay.method)) return null;
    const key = "checkout:" + pay.receipt,
      brand = pay.method === "paypal" ? "PayPal" : "Stripe";
    return (
      <View style={{ gap: 8 }}>
        {btn(
          tr("Ouvrir", "Open", "فتح") + " " + brand + " · TEST",
          () =>
            run(async () => {
              const result = await api("checkout", { id: r.id });
              if (
                !/^https:\/\/(checkout\.stripe\.com|www\.sandbox\.paypal\.com)\//.test(
                  result.url,
                )
              )
                throw Error(invalid);
              await Store.setItem(key, result.session);
              await Linking.openURL(result.url);
            }),
          "external-link",
        )}
        {note(
          tr(
            "Après le test, revenez ici pour vérifier le paiement.",
            "Return here after checkout to verify.",
            "ارجع للتحقق بعد الدفع",
          ),
        )}
        {btn(
          tr("Vérifier le paiement", "Verify payment", "تحقق من الدفع"),
          () =>
            run(async () => {
              const session = await Store.getItem(key);
              if (!session)
                throw Error(
                  tr(
                    "Ouvrez le paiement d’abord",
                    "Start checkout first",
                    "ابدأ الدفع أولاً",
                  ),
                );
              await api("settle", { id: r.id, session });
              await Store.removeItem(key);
            }),
          "shield",
          true,
        )}
      </View>
    );
  }
  function receipt(r: Ticket) {
    const pay = r.payment;
    if (!pay) return null;
    const state =
      r.status === "CANCELLED"
        ? tr("Règlement annulé", "Voided", "ملغى")
        : ["stripe", "stripe_ok", "paypal", "paypal_ok"].includes(pay.method)
          ? (pay.method.startsWith("stripe") ? "Stripe" : "PayPal") +
            " · " +
            (pay.method.endsWith("_ok")
              ? tr(
                  "Test validé · aucun débit",
                  "Test verified · no charge",
                  "تم الاختبار",
                )
              : tr("Test en attente", "Test pending", "قيد الانتظار"))
          : pay.method === "test"
            ? tr(
                "Paiement simulé • aucun débit",
                "Test payment • no charge",
                "دفع تجريبي",
              )
            : tr(
                "Sur place • encaissement non vérifié",
                "On site • collection unverified",
                "في الموقع • غير مؤكد",
              );
    return (
      <View style={{ gap: 5, paddingVertical: 8 }}>
        {txt(state, 14, true, accent)}
        {note(pay.receipt)}
      </View>
    );
  }
  const bookingCard = (r: Ticket) => (
    <View key={r.id}>
      {box(
        <>
          {row(
            <>
              {badge(r.place)}
              {txt(
                r.departure
                  ? "✓"
                  : r.status === "CANCELLED"
                    ? tr("Annulée", "Cancelled", "ملغى")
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
          {receipt(r)}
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
    chosenAI(page === "results" && originAI === "simulation");
    S(p);
    setMethod(editing?.payment?.method === "test" ? "test" : "onsite");
    setDecline(false);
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
            {row(
              <>
                {identity()}
                {chip(login, () => root("login"))}
              </>,
              true,
            )}
            <View
              style={{
                backgroundColor: blue,
                borderRadius: 30,
                overflow: "hidden",
                height: compact ? 220 : 268,
              }}
            >
              <View style={{ height: "100%", width: "100%" }}>
                <City />
              </View>
            </View>
            <View style={{ flexDirection: flow, gap: 5 }}>
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={{
                    height: 6,
                    borderRadius: 6,
                    width: i === slide ? 28 : 7,
                    backgroundColor: i === slide ? blue : "#cac9e4",
                  }}
                />
              ))}
            </View>
            {txt(
              [
                tr("Trouvez votre place.", "Find your spot.", "ابحث عن موقفك"),
                tr("Réservez à l’avance.", "Book ahead.", "احجز مسبقاً"),
                tr(
                  "Préparez votre arrivée.",
                  "Plan your arrival.",
                  "خطط لوصولك",
                ),
              ][slide],
              compact ? 27 : 31,
              true,
            )}
            {txt(
              [
                tr(
                  "Consultez les places libres sur le campus d’El Jadida en un coup d’œil.",
                  "Check open spaces on the El Jadida campus at a glance.",
                  "تعرف على الأماكن المتاحة في الحرم الجامعي بالجديدة.",
                ),
                tr(
                  "Choisissez un créneau et gardez votre ticket QR sur votre téléphone.",
                  "Pick a time and keep the QR ticket on your phone.",
                  "اختر وقتاً واحتفظ بالتذكرة على هاتفك.",
                ),
                tr(
                  "Comparez les disponibilités et retrouvez vos réservations.",
                  "Compare availability and review your bookings.",
                  "قارن الخيارات واطلع على حجوزاتك.",
                ),
              ][slide],
              16,
              false,
              dim,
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
            {langs()}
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
            <View style={{ flexDirection: flow, alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1 }}>
                {txt(
                  tr("Bonjour", "Hello", "مرحبا") +
                    " " +
                    d.user.name.split(" ")[0],
                  compact ? 23 : 27,
                  true,
                )}
              </View>
              <Pressable
                accessibilityLabel={ai}
                onPress={() => book()}
                style={{
                  backgroundColor: soft,
                  paddingVertical: 9,
                  paddingHorizontal: 13,
                  borderRadius: 15,
                  flexDirection: flow,
                  gap: 6,
                  alignItems: "center",
                }}
              >
                <Icon name="zap" color={accent} size={16} />
                {txt("ParkAI", 14, true, accent)}
              </Pressable>
            </View>
            {hero()}
            {live && btn(sessionTitle, () => open(live, "session"), "clock")}
            {row(
              <>
                {txt(
                  tr("Plan du parking", "Parking map", "خريطة الموقف"),
                  19,
                  true,
                )}
                <Pressable
                  onPress={() => go("maps")}
                  style={{
                    flexDirection: flow,
                    gap: 6,
                    alignItems: "center",
                    paddingVertical: 6,
                  }}
                >
                  <Icon name="navigation" color={accent} size={15} />
                  {txt(maps, 13, true, accent)}
                </Pressable>
              </>,
              true,
            )}
            {plan()}
            {strip(
              "trending-up",
              ai +
                (best?.score != null
                  ? "   ·   " +
                    best.p +
                    (best.score ? "   " + best.score + " %" : "")
                  : ""),
              stamp(now + hour) +
                "   ·   " +
                (demo ? sim : tr("Calendrier", "Calendar", "التقويم")),
              () => {
                book();
                Z(day(now + hour));
                X(clock(now + hour));
                V("60");
              },
            )}
            {upcoming[0] && bookingCard(upcoming[0])}
            {note(
              states.includes("unknown")
                ? tr("Mesures en direct", "Live readings", "قياسات مباشرة") +
                    " · " +
                    (4 - missing) +
                    "/4"
                : tr("Occupation", "Occupancy", "الإشغال") +
                    " · " +
                    states.filter((x) => x === "busy").length * 25 +
                    " %",
            )}
          </>
        );
      case "parking":
        return (
          <>
            {txt("FS · El Jadida", 23, true)}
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
            {box(
              <>
                {txt(
                  tr(
                    "Informations pratiques",
                    "Visitor information",
                    "معلومات الموقف",
                  ),
                  19,
                  true,
                )}
                {txt("Faculté des Sciences · El Jadida", 16, true, accent)}
                {note(
                  d.contact?.address || "Boulevard Driss Chraïbi · El Jadida",
                )}
                {note(
                  places.length +
                    " " +
                    tr("places", "spaces", "أماكن") +
                    "   ·   " +
                    d.rate +
                    " MAD/h",
                )}
                {note(
                  d.contact?.hours ||
                    tr(
                      "Horaires à confirmer",
                      "Hours to be confirmed",
                      "ساعات غير مؤكدة",
                    ),
                )}
                {d.contact?.phone
                  ? link(d.contact.phone, "phone", () =>
                      run(() =>
                        Linking.openURL(
                          "tel:" + d.contact!.phone.replace(/[^+0-9]/g, ""),
                        ),
                      ),
                    )
                  : note(
                      tr(
                        "Téléphone non renseigné",
                        "Phone not provided",
                        "الهاتف غير متوفر",
                      ),
                    )}
                {d.contact?.email
                  ? link(d.contact.email, "mail", () =>
                      run(() =>
                        Linking.openURL(
                          "mailto:" +
                            encodeURIComponent(d.contact!.email).replace(
                              "%40",
                              "@",
                            ),
                        ),
                      ),
                    )
                  : note(
                      tr(
                        "E-mail non renseigné",
                        "Email not provided",
                        "البريد غير متوفر",
                      ),
                    )}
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
                {txt(
                  virtual?.[sel]==="reserved" ? reserved : states[i] === "unknown"
                    ? signal(i)
                    : states[i] === "busy"
                      ? occupied
                      : free,
                  19,
                  true,
                )}
                {states[i] === "unknown" &&
                  note(
                    (d.spots?.[i]?.at && d.spots[i].last
                      ? tr("Historique", "History", "السجل") +
                        " · " +
                        stamp(d.spots[i].at!) +
                        " · " +
                        (d.spots[i].last === "free" ? free : occupied) +
                        "\n"
                      : "") +
                      (!d.spots?.[i]?.raw && d.spots?.[i]?.reason === "echo"
                        ? tr("Sans écho. ", "No echo. ", "لا صدى. ")
                        : "") +
                      tr(
                        "Occupation à vérifier. Consultez le capteur et sa connexion.",
                        "Occupancy unconfirmed. Check the sensor and its connection.",
                        "تحقق من اتصال المستشعر.",
                      ),
                  )}
                {link(maps, "navigation", () => go("maps"))}
                {note(
                  virtual ? d.rate + " MAD/h · Simulation" : d.rate +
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
                {row(
                  <>
                    <Icon name="map-pin" size={20} color={accent} />
                    {txt("FS · El Jadida", 19, true)}
                  </>,
                )}
                <Schedule
                  date={date}
                  time={time}
                  duration={duration}
                  locked={!!editing?.arrival}
                  lang={lang}
                  dark={dark}
                  change={(a, b, c) => {
                    Z(a);
                    X(b);
                    V(c);
                    F("");
                  }}
                />
                {Number.isFinite(end) &&
                  note("→ " + stamp(end) + "   •   " + amount + " MAD")}
                {row(
                  <>
                    {txt(car, 16, true)}
                    {chip(tr("+ Ajouter", "+ Add", "+ إضافة"), () => {
                      CI(-1);
                      go("editCar");
                    })}
                  </>,
                  true,
                )}
                {!d.cars.length &&
                  note(
                    tr(
                      "Ajoutez votre véhicule pour réserver.",
                      "Add a vehicle to book a space.",
                      "أضف مركبة للحجز",
                    ),
                  )}
                {row(
                  d.cars.map((c) =>
                    chip(c.plate, () => C(c.plate), plate === c.plate),
                  ),
                )}

                {row(
                  <>
                    {chip(
                      tr("Manuel", "Manual", "يدوي"),
                      () => MA(true),
                      manual,
                    )}
                    {chip(
                      tr("Recommandation", "Best spot", "اقتراح"),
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
                if (!plate) {
                  if (!d.cars.length) {
                    CI(-1);
                    go("editCar");
                    return;
                  }
                  return F(
                    tr(
                      "Sélectionnez un véhicule.",
                      "Choose a vehicle.",
                      "اختر مركبة",
                    ),
                  );
                }
                if (!editing?.arrival && start <= Date.now())
                  return F(
                    tr(
                      "Choisissez une heure future.",
                      "Choose a future arrival.",
                      "اختر وقتاً لاحقاً",
                    ),
                  );
                if (end - start > (d.maxHours ?? 24) * hour)
                  return F(
                    tr("Durée maximale", "Maximum duration", "المدة القصوى") +
                      " · " +
                      (d.maxHours ?? 24) +
                      " h",
                  );
                if (
                  !Number.isSafeInteger(end) ||
                  end <= start ||
                  end - start > (d.maxHours ?? 24) * hour ||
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
        const comparison = Array.from(
          { length: 7 },
          (_, i) => start + i * 30 * min,
        ).map((t) => ({
          t,
          pick: ranking(t, t + end - start, edit, plate)[0],
        }));
        const suggestion = comparison
          .filter((x) => x.pick?.score != null)
          .sort((a, b) => (b.pick.score ?? -1) - (a.pick.score ?? -1))[0];
        let alt = Array.from(
          { length: 48 },
          (_, i) => start + (i + 1) * 30 * min,
        ).find((x) => ranking(x, x + end - start, edit, plate).length);
        return (
          <>
            {txt(stamp(start) + " → " + stamp(end), 18, true)}
            {!demo &&
              row(
                <>
                  {chip(
                    tr("Historique", "History", "السجل"),
                    () => {
                      if (simAI) {
                        setFuture([]);
                        sourceAI("loading");
                        setSimAI(false);
                      }
                    },
                    !simAI,
                  )}
                  {chip(
                    "XGBoost · " + tr("Simulation", "Simulation", "محاكاة"),
                    () => {
                      if (!simAI) {
                        setFuture([]);
                        sourceAI("loading");
                        setSimAI(true);
                      }
                    },
                    simAI,
                  )}
                </>,
              )}
            {note(
              demo
                ? tr(
                    "Simulation locale • données fictives",
                    "Local demo • fictional data",
                    "محاكاة محلية",
                  )
                : originAI === "loading"
                  ? "…"
                  : originAI === "missing" ? tr("API de prévisions introuvable (404). Relancez le backend 2.9 sur le port 8000. Calendrier uniquement.", "Forecast API missing (404). Start backend 2.9 on port 8000. Calendar only.", "خدمة التوقعات غير متاحة. شغل الخادم 2.9")
                  : originAI === "error"
                    ? tr(
                        "Prévisions indisponibles. Calendrier uniquement.",
                        "Forecast unavailable. Calendar only.",
                        "التقويم فقط",
                      )
                    : originAI === "simulation"
                      ? tr(
                          "Simulation XGBoost • 7 h–20 h au Maroc. Scores fictifs, indépendants des capteurs. La réservation sera enregistrée sur le serveur.",
                          "Synthetic XGBoost scores • 07–20 Morocco time. Booking will be saved on the server.",
                          "توقعات تجريبية والحجز يسجل على الخادم",
                        )
                      : (originAI === "fallback"
                          ? tr(
                              "Modèle indisponible. ",
                              "Model unavailable. ",
                              "النموذج غير متاح ",
                            )
                          : "") +
                        tr(
                          "Historique sur 60 jours • 3 jours comparables requis par place.",
                          "60-day history • 3 comparable days per spot required.",
                          "سجل 60 يوما، 3 أيام متشابهة مطلوبة",
                        ),
            )}
            {!demo &&
              originAI !== "loading" &&
              originAI !== "error" && originAI !== "missing" &&
              !future.flat().some((v) => v != null) &&
              note(
                tr(
                  "Aucun score pour ces horaires. Essayez XGBoost · Simulation entre 7 h et 20 h ou choisissez une place ci-dessous. Le calendrier ne garantit pas une place libre.",
                  "No score. Calendar conflicts only.",
                  "لا توجد توقعات",
                ),
              )}
            {suggestion &&
              box(
                <>
                  {txt(
                    suggestion.pick.score == null
                      ? tr(
                          "Premier créneau possible",
                          "Earliest opening",
                          "أقرب موعد",
                        )
                      : tr(
                          "Arrivée conseillée",
                          "Suggested arrival",
                          "وقت الوصول المقترح",
                        ),
                    17,
                    true,
                    accent,
                  )}
                  {txt(
                    stamp(suggestion.t) +
                      " · " +
                      suggestion.pick.p +
                      (suggestion.pick.score == null
                        ? ""
                        : " · " + suggestion.pick.score + " %"),
                    18,
                    true,
                  )}
                  {note(
                    tr(
                      "Comparaison sur 3 h par pas de 30 min",
                      "3 hours in 30 min steps",
                      "مقارنة على مدى 3 ساعات",
                    ),
                  )}
                  {comparison.map(({ t, pick }) => (
                    <View
                      key={t}
                      style={{
                        flexDirection: flow,
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      {txt(clock(t), 13, true)}
                      {txt(pick?.score == null ? "—" : pick.p, 13, true, dim)}
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: border,
                          height: 8,
                          borderRadius: 6,
                        }}
                      >
                        <View
                          style={{
                            height: 8,
                            borderRadius: 6,
                            backgroundColor:
                              t === suggestion.t ? "#10866a" : blue,
                            width: ((pick?.score ?? 0) + "%") as any,
                          }}
                        />
                      </View>
                      {txt(
                        pick?.score == null ? "—" : pick.score + " %",
                        13,
                        true,
                      )}
                    </View>
                  ))}
                  {note(
                    tr(
                      "Chaque ligne montre la meilleure place sans conflit pour la durée choisie. Le score concerne l’arrivée. Un tiret indique une estimation absente.",
                      "Best conflict-free spot for your duration. Scores apply at arrival. A dash means no estimate.",
                      "أفضل مكان متاح لكل موعد، النسبة تخص وقت الوصول فقط",
                    ),
                  )}
                  {btn(
                    tr(
                      "Vérifier ce choix",
                      "Review this choice",
                      "راجع الاختيار",
                    ),
                    () => {
                      Z(day(suggestion.t));
                      X(clock(suggestion.t));
                      result(suggestion.pick.p);
                    },
                    "arrow-right",
                  )}
                </>,
              )}
            {!suggestion && options.length > 0 && txt(tr("Places sans conflit de réservation", "No booking conflict", "أماكن بلا حجز متعارض"), 17, true)}
            {options.map(({ p, score, i }, j) => (
              <View key={p}>
                {box(
                  <>
                    {row(
                      <>
                        {txt(p, 27, true)}
                        {txt(
                          score != null
                            ? score + " %"
                            : tr("Calendrier", "Calendar", "التقويم"),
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
            {fromAI &&
              note(
                tr(
                  "Le score était simulé. Confirmer enregistre cette réservation dans votre compte.",
                  "The score was simulated. Confirmation saves this booking to your account.",
                  "التوقع تجريبي والتأكيد يسجل الحجز في حسابك.",
                ),
              )}
            {note(
              tr(
                "Arrivez dans les 10 minutes suivant l’heure réservée pour éviter l’annulation.",
                "Check in within 10 minutes of your start time.",
                "سجل الدخول خلال عشر دقائق لتفادي الإلغاء",
              ),
            )}
            {box(
              <>
                {row(
                  <>
                    {txt(sel, 38, true)}
                    <View style={{ width: 105, height: 56 }}>
                      <TopCar />
                    </View>
                  </>,
                  true,
                )}
                {txt(plate, 20, true)}
                {txt(stamp(start) + " → " + stamp(end))}
              </>,
            )}
            {box(
              <>
                {txt(
                  tr("Mode de paiement", "Payment method", "طريقة الدفع"),
                  19,
                  true,
                )}
                {btn(
                  tr("Sur place", "On site", "في الموقع"),
                  () => setMethod("onsite"),
                  method === "onsite" ? "check" : "map-pin",
                  method !== "onsite",
                )}
                {btn(
                  tr("Carte de test", "Test card", "بطاقة تجريبية"),
                  () => setMethod("test"),
                  method === "test" ? "check" : "credit-card",
                  method !== "test",
                )}
                {(["stripe", "paypal"] as const).map((m) =>
                  !demo && d.providers?.[m] ? (
                    <View key={m}>
                      {btn(
                        (m === "stripe"
                          ? tr(
                              "Carte bancaire · Stripe",
                              "Card · Stripe",
                              "بطاقة · Stripe",
                            )
                          : "PayPal") + " · Sandbox",
                        () => setMethod(m),
                        method === m ? "check" : "shield",
                        method !== m,
                      )}
                    </View>
                  ) : null,
                )}
                {(!d.providers?.stripe || !d.providers?.paypal) &&
                  note(
                    tr(
                      "Stripe et PayPal nécessitent des clés de test côté serveur.",
                      "Stripe and PayPal require server test credentials.",
                      "يتطلب إعداد حساب تجريبي",
                    ),
                  )}
                {method === "paypal" || method === "stripe" ? (
                  note(
                    tr(
                      "Réservation confirmée avant le test. Ouvrez le paiement sécurisé depuis le ticket. Aucun débit réel.",
                      "Book first, then open test checkout from your ticket. No real charge.",
                      "أكّد الحجز ثم افتح الدفع التجريبي من التذكرة",
                    ) +
                      (method === "paypal"
                        ? " · ≈ " +
                          (amount / Number(d.providers?.paypal)).toFixed(2) +
                          " USD (1 USD = " +
                          d.providers?.paypal +
                          " MAD)"
                        : ""),
                  )
                ) : method === "test" ? (
                  <>
                    {note(
                      tr(
                        "Simulation sans débit. Choisissez une carte fictive.",
                        "No charge. Choose a simulated card.",
                        "اختر بطاقة وهمية",
                      ),
                    )}
                    {row([
                      chip("•••• 4242 ✓", () => setDecline(false), !decline),
                      chip("•••• 0002 ×", () => setDecline(true), decline),
                    ])}
                  </>
                ) : (
                  note(
                    tr(
                      "Montant à régler au parking. Aucun débit en ligne.",
                      "Pay at the parking facility.",
                      "الدفع في الموقف",
                    ),
                  )
                )}
              </>,
            )}
            {btn(
              method === "paypal" || method === "stripe"
                ? tr("Réserver", "Book", "حجز") + " · " + amount + " MAD"
                : method === "test"
                  ? tr(
                      "Simuler le paiement",
                      "Simulate payment",
                      "محاكاة الدفع",
                    ) +
                    " · " +
                    amount +
                    " MAD"
                  : tr("Confirmer", "Confirm", "تأكيد"),
              saveBooking,
              "check",
            )}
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
                <>
                  <View
                    style={{
                      height: 142,
                      backgroundColor: blue,
                      borderRadius: 18,
                    }}
                  >
                    <City />
                  </View>
                  {note(
                    tr(
                      "Aucune réservation ici.",
                      "No bookings here.",
                      "لا حجوزات هنا.",
                    ),
                  )}
                </>,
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
                <View
                  style={{
                    backgroundColor: blue,
                    padding: 18,
                    borderRadius: 19,
                    gap: 8,
                  }}
                >
                  {row(
                    <>
                      {txt(r.place, 34, true, "white")}
                      {badge(
                        r.status === "CONFIRMED"
                          ? tr("Confirmée", "Confirmed", "مؤكد")
                          : r.status === "CANCELLED"
                            ? tr("Annulée", "Cancelled", "ملغى")
                            : r.status,
                        r.status === "CANCELLED" ? "#892b26" : "#164e40",
                        r.status === "CANCELLED" ? "#ffe3df" : "#ccf9e8",
                      )}
                    </>,
                    true,
                  )}
                  {txt("Faculté des Sciences · El Jadida", 15, true, "white")}
                  {txt(r.plate, 18, true, "white")}
                </View>
                {row(
                  <>
                    <View>
                      {note(tr("Arrivée", "Arrival", "الوصول"))}
                      {txt(stamp(r.start), 15, true)}
                    </View>
                    <Icon name="arrow-right" size={16} color={accent} />
                    <View>
                      {note(tr("Départ", "Departure", "المغادرة"))}
                      {txt(stamp(r.end), 15, true)}
                    </View>
                  </>,
                  true,
                )}
                {row(
                  <>
                    {txt(
                      Math.round((r.end - r.start) / min) + " min",
                      15,
                      true,
                    )}
                    {txt(
                      (r.payment
                        ? r.payment.cents / 100
                        : fee(r.start, r.end, d.rate)
                      ).toFixed(2) + " MAD",
                      21,
                      true,
                      accent,
                    )}
                  </>,
                  true,
                )}
                <View
                  style={{
                    borderBottomWidth: 1,
                    borderStyle: "dashed",
                    borderColor: dim,
                  }}
                />
                {receipt(r)}
                {page === "ticket" && valid && (
                  <View
                    style={{
                      alignSelf: "center",
                      backgroundColor: "white",
                      padding: 16,
                      borderRadius: 12,
                    }}
                  >
                    <View nativeID="pass-qr">
                      <QRCode
                        getRef={(v: any) => (qrRef.current = v)}
                        value={r.qr}
                        size={164}
                      />
                    </View>
                  </View>
                )}
                <View style={{ alignItems: "center" }}>
                  {txt(r.id, 14, true, dim)}
                  {valid && link(maps, "navigation", () => go("maps"))}
                </View>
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
            {page === "ticket" && valid && hosted(r)}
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
                  virtual ? tr("Simulation • Aucun mouvement physique. Votre ticket sera mis à jour.", "Simulation • Your ticket will change. No physical action.", "محاكاة فقط") : "S" +
                    (r.arrival ? 6 : 5) +
                    " · " +
                    (vs[r.arrival ? 5 : 4] ?? "—") +
                    " cm   /   " +
                    d.gates.mode,
                )}
                {btn(
                  virtual ? (r.arrival ? tr("Simuler la sortie","Simulate exit","محاكاة الخروج") : tr("Simuler l’arrivée","Simulate arrival","محاكاة الدخول")) : tr("Demander l’ouverture", "Request opening", "طلب الفتح"),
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

                {link(maps, "navigation", () => go("maps"))}
                {d.user.role === "admin" &&
                  link(agent, "shield", () => go("agent"))}
              </>,
            )}
            {box(
              <View key="profile-options" style={{ gap: 14 }}>
                {langs()}
                {link((alerts ? "✓ " : "") + labels[3], "bell", () =>
                  A(!alerts),
                )}
              </View>,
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
            {alerts && urgent.length
              ? urgent.map((r) => (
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
                            r.arrival
                              ? tr(
                                  "Fin dans moins de 10 min",
                                  "Ends within 10 min",
                                  "تنتهي خلال 10 دقائق",
                                )
                              : r.start < now
                                ? tr(
                                    "Arrivée attendue",
                                    "Arrival due",
                                    "موعد الوصول",
                                  )
                                : tr(
                                    "Arrivée dans 15 min ou moins",
                                    "Arrive within 15 min",
                                    "الوصول خلال 15 دقيقة",
                                  ),
                            17,
                            true,
                            accent,
                          )}
                        {link(ticket, "arrow-right", () => open(r))}
                      </>,
                    )}
                  </View>
                ))
              : note(
                  alerts
                    ? tr(
                        "Aucune alerte urgente. Rappels 15 min avant l’arrivée et 10 min avant la fin.",
                        "No urgent alerts. Reminders 15 min before arrival and 10 min before expiry.",
                        "لا تنبيهات عاجلة",
                      )
                    : tr(
                        "Alertes désactivées",
                        "Alerts off",
                        "الإشعارات معطلة",
                      ),
                )}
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
      case "maps":
        return <Directions lang={lang} dark={dark} />;
      case "agent": {
        if (d.user.role !== "admin") return note("403");
        const adminRows =
          d.oversight ??
          own.map((r) => ({
            ...r,
            method: r.payment?.method,
            cents: r.payment?.cents,
          }));
        return (
          <>
            {box(
              <>
                {txt(tr("Supervision", "Overview", "المراقبة"), 22, true)}
                {note(
                  d.rate +
                    " MAD/h  ·  " +
                    (d.maxHours ?? 24) +
                    " h max  ·  " +
                    tr("Retard 10 min", "10 min late limit", "تأخير 10 دقائق"),
                )}
                {link(titles.sensors, "activity", () => go("sensors"))}
                {demo &&
                  link(titles.scan, "camera", () => {
                    SC("");
                    R(undefined);
                    go("scan");
                  })}
                {demo && link(titles.gates, "sliders", () => go("gates"))}
                {note("S5 · " + enter + "   /   S6 · " + exit)}
              </>,
            )}
            {txt(labels[2] + " · " + adminRows.length, 19, true)}
            {adminRows.map((r) => (
              <View key={r.id}>
                {box(
                  <>
                    {txt(r.place + " · " + r.status, 16, true, accent)}
                    {note(stamp(r.start) + " → " + stamp(r.end))}
                    {note(r.id)}
                    {r.cents != null &&
                      note(
                        (r.cents / 100).toFixed(2) +
                          " MAD · " +
                          (r.method &&
                          r.method !== "onsite" &&
                          r.method !== "test"
                            ? r.method + " · Sandbox"
                            : r.method === "test"
                              ? sim
                              : tr("Sur place", "On site", "في الموقع")),
                      )}
                  </>,
                )}
              </View>
            ))}
          </>
        );
      }
      case "sensors":
        return (
          <>
            {virtual && note("ESP32 · "+tr("Mesures physiques uniquement", "Hardware readings only","القياسات الحقيقية"))}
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
                        (v == null
                          ? demo
                            ? "NO ECHO"
                            : stale
                              ? "Offline"
                              : !d.spots?.[i]?.raw &&
                                  d.spots?.[i]?.reason === "echo"
                                ? "NO ECHO"
                                : tr("Signal absent", "No signal", "لا إشارة")
                          : v + " cm"),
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
            style={{
              paddingHorizontal: 18,
              paddingVertical: 12,
              flexDirection: flow,
              alignItems: "center",
              gap: 10,
            }}
          >
            {page === "home" ? (
              identity()
            ) : (
              <>
                <Pressable
                  accessibilityLabel="Retour"
                  hitSlop={6}
                  onPress={back}
                  style={{
                    padding: 10,
                    borderRadius: 14,
                    backgroundColor: card,
                  }}
                >
                  <Icon
                    name={rtl ? "arrow-right" : "arrow-left"}
                    size={19}
                    color={ink}
                  />
                </Pressable>
                {txt(head, 18, true)}
              </>
            )}
            <View style={{ flex: 1 }} />
            {status}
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
          {["book", "results", "confirm"].includes(page) && steps()}
          {content()}
        </ScrollView>
        {nav && (
          <View
            style={{
              flexDirection: rtl ? "row-reverse" : "row",
              backgroundColor: card,
              borderTopWidth: 1,
              borderColor: border,
              paddingVertical: 8,
              borderTopLeftRadius: 25,
              borderTopRightRadius: 25,
              boxShadow: "0px -4px 22px #17144008",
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
                <View
                  style={{
                    paddingVertical: 5,
                    paddingHorizontal: 14,
                    backgroundColor: page === p ? soft : "transparent",
                    borderRadius: 20,
                  }}
                >
                  <Icon
                    name={icons[i]}
                    size={20}
                    color={page === p ? accent : dim}
                  />
                </View>
                {txt(
                  labels[i],
                  compact ? 10 : 11,
                  true,
                  page === p ? accent : dim,
                )}
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
