import { progress } from "./progress";
import React, { useState, useEffect } from "react";
import { View, Text, Pressable, TextInput, Image } from "react-native";
import * as Location from "expo-location";
import Store from "@react-native-async-storage/async-storage";
import Svg, { Polyline, Circle } from "react-native-svg";
import Icon from "@expo/vector-icons/Feather";
type Point = [number, number]; // longitude, latitude
type Step = {
  distance: number;
  name: string;
  maneuver: { type: string; modifier?: string; exit?: number };
};
type Route = {
  geometry: { coordinates: Point[] };
  distance: number;
  duration: number;
  legs: { steps: Step[] }[];
};
const near: Point = [-8.4860991, 33.2265328],
  key = "sp.entry.position.v1";
const valid = (p: Point) =>
  p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) < 85;
const project = ([lon, lat]: Point): Point => [
  (lon + 180) / 360,
  (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2,
];
function MapView({
  end,
  route,
  position,
  follow,
}: {
  position?: Point;
  follow: boolean;
  end: Point;
  route?: Route;
}) {
  const [width, W] = useState(320),
    [extra, Z] = useState(0),
    [failed, B] = useState(false);
  const points = (route?.geometry.coordinates || [end]).map(project);
  let x1 = 1,
    y1 = 1,
    x2 = 0,
    y2 = 0;
  for (const [x, y] of points) {
    x1 = Math.min(x, x1);
    x2 = Math.max(x, x2);
    y1 = Math.min(y, y1);
    y2 = Math.max(y, y2);
  }
  if (follow && position) {
    const center = project(position);
    x1 = x2 = center[0];
    y1 = y2 = center[1];
  }
  const zoom = Math.min(
    18,
    Math.max(
      1,
      Math.min(
        18,
        Math.floor(
          Math.log2(Math.min((width - 54) / (x2 - x1), 188 / (y2 - y1)) / 256),
        ),
        route ? 17 : 16,
      ) + extra,
    ),
  );
  useEffect(() => B(false), [zoom]);
  const scale = 256 * 2 ** zoom,
    left = ((x1 + x2) * scale) / 2 - width / 2,
    top = ((y1 + y2) * scale) / 2 - 120;
  const xy = points.map(([x, y]) => [x * scale - left, y * scale - top]);
  const tiles = [];
  for (let x = Math.floor(left / 256); x < Math.ceil((left + width) / 256); x++)
    for (let y = Math.floor(top / 256); y < Math.ceil((top + 240) / 256); y++)
      tiles.push(
        <Image
          key={zoom + "/" + x + "/" + y}
          source={{
            uri: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${y}/${x}`,
          }}
          onError={() => B(true)}
          style={{
            position: "absolute",
            left: x * 256 - left,
            top: y * 256 - top,
            width: 256,
            height: 256,
          }}
        />,
      );
  return (
    <View
      onLayout={(e) => W(Math.max(100, e.nativeEvent.layout.width))}
      style={{
        backgroundColor: "#e5e8f4",
        height: 240,
        borderRadius: 20,
        overflow: "hidden",
      }}
    >
      {tiles}
      <Svg
        style={{ position: "absolute", top: 0, left: 0 }}
        width={width}
        height={240}
      >
        {route && (
          <>
            <Polyline
              points={xy.map((p) => p.join(",")).join(" ")}
              stroke="white"
              strokeWidth={9}
              fill="none"
            />
            <Polyline
              points={xy.map((p) => p.join(",")).join(" ")}
              stroke="#5846ea"
              strokeWidth={5}
              fill="none"
              strokeLinejoin="round"
            />
            <Circle
              cx={position ? project(position)[0] * scale - left : xy[0][0]}
              cy={position ? project(position)[1] * scale - top : xy[0][1]}
              r={7}
              stroke="white"
              strokeWidth={3}
              fill="#05775b"
            />
          </>
        )}
        <Circle
          cx={xy[xy.length - 1][0]}
          cy={xy[xy.length - 1][1]}
          r={9}
          fill="#5846ea"
          stroke="white"
          strokeWidth={3}
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: 8,
          top: 8,
          backgroundColor: "white",
          borderRadius: 12,
        }}
      >
        {[1, -1].map((v) => (
          <Pressable
            key={v}
            style={{ padding: 10 }}
            onPress={() => Z(Math.max(-3, Math.min(2, extra + v)))}
          >
            <Icon name={v > 0 ? "plus" : "minus"} size={18} color="#282343" />
          </Pressable>
        ))}
      </View>
      <Text
        style={{
          position: "absolute",
          bottom: 0,
          right: 0,
          backgroundColor: "#ffffffea",
          padding: 3,
          color: "#262241",
          fontSize: 10,
        }}
      >
        {failed ? "⚠  " : ""}© Esri, HERE, Garmin · OSRM © OpenStreetMap
      </Text>
    </View>
  );
}
export function Directions({ lang, dark }: { lang: number; dark: boolean }) {
  const tr = (...a: string[]) => a[lang];
  const [end, E] = useState(near),
    [route, R] = useState<Route>(),
    [edit, A] = useState(false),
    [lat, Y] = useState(""),
    [lon, X] = useState(""),
    [error, F] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    Store.getItem(key)
      .then((s) => {
        if (s) {
          const p = JSON.parse(s);
          if (Array.isArray(p) && p.length === 2 && valid(p as Point))
            E(p as Point);
        }
      })
      .catch(() => {});
  }, []);
  const ink = dark ? "white" : "#15152c",
    card = dark ? "#1c1d31" : "white",
    accent = dark ? "#c3bfff" : "#5846ea";
  const txt = (s: string, size = 14, color = ink) => (
    <Text
      style={{
        fontFamily: size >= 16 ? "Heavy" : "Body",
        fontSize: size,
        color,
        lineHeight: size + 7,
      }}
    >
      {s}
    </Text>
  );
  const btn = (s: string, fn: () => void, primary = false) => (
    <Pressable
      disabled={busy}
      onPress={fn}
      style={{
        backgroundColor: primary ? "#5846ea" : dark ? "#302950" : "#eeecff",
        padding: 13,
        alignItems: "center",
        borderRadius: 14,
      }}
    >
      {txt(s, 16, primary ? "white" : accent)}
    </Pressable>
  );
  const gps = async (): Promise<Point> => {
    if (!(await Location.requestForegroundPermissionsAsync()).granted)
      throw Error("GPS");
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return [coords.longitude, coords.latitude];
  };
  const [tracking, track] = useState(false),
    [position, locate] = useState<Point>();
  const current = React.useRef(route);
  current.current = route;
  const [close, focus] = useState(true);
  const [precision, accuracy] = useState<number | null>(null);
  useEffect(() => {
    if (!tracking) return;
    let alive = true,
      watch: Location.LocationSubscription | undefined,
      last = Date.now() - 16000,
      refreshing = false;
    const fail = () => {
      if (alive) {
        track(false);
        F(tr("GPS indisponible", "GPS unavailable", "الموقع غير متاح"));
      }
    };
    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: 3,
        timeInterval: 1500,
      },
      async ({ coords }) => {
        if (!alive) return;
        const point: Point = [coords.longitude, coords.latitude];
        accuracy(coords.accuracy);
        locate(point);
        if (coords.accuracy && coords.accuracy > 70) return;
        const path = current.current;
        const off =
          path &&
          progress(path.geometry.coordinates, point, path.legs[0].steps).gap >
            55;
        if ((!path || off) && Date.now() - last >= 12000 && !refreshing) {
          last = Date.now();
          refreshing = true;
          try {
            await run(false, point, () => alive);
          } finally {
            refreshing = false;
          }
        }
      },
      fail,
    )
      .then((w) => {
        if (alive) watch = w;
        else w.remove();
      })
      .catch(fail);
    return () => {
      alive = false;
      watch?.remove();
    };
  }, [tracking, end]);
  async function run(saveOnly = false, point?: Point, active = () => true) {
    if (!point) {
      B(true);
      R(undefined);
      locate(undefined);
      track(false);
    }
    F("");
    try {
      const start = point ?? (await gps());
      if (saveOnly) {
        Y(String(start[1]));
        X(String(start[0]));
        return;
      }
      const ctrl = new AbortController(),
        timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetch(
          "https://router.project-osrm.org/route/v1/driving/" +
            start.join(",") +
            ";" +
            end.join(",") +
            "?overview=full&geometries=geojson&steps=true",
          { signal: ctrl.signal },
        );
        const data = await res.json();
        if (!res.ok || !data.routes?.[0]?.geometry?.coordinates?.length)
          throw Error();
        if (active()) {
          R(data.routes[0]);
          if (!point) locate(start);
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      if (active())
        F(
          tr(
            "Vérifiez la localisation, Internet et les coordonnées, puis réessayez.",
            "Check location access, network and coordinates, then retry.",
            "تحقق من الموقع والإنترنت والإحداثيات.",
          ),
        );
    } finally {
      if (!point) B(false);
    }
  }
  async function save(p: Point) {
    if (!valid(p) || (p[1] === 0 && p[0] === 0))
      return F(
        tr(
          "Coordonnées invalides",
          "Invalid coordinates",
          "إحداثيات غير صالحة",
        ),
      );
    try {
      if (p === near) await Store.removeItem(key);
      else await Store.setItem(key, JSON.stringify(p));
      E(p);
      A(false);
      F("");
      R(undefined);
    } catch {
      F(tr("Échec de sauvegarde", "Save failed", "تعذر الحفظ"));
    }
  }
  const distance = (n: number) =>
    n < 1000 ? Math.round(n) + " m" : (n / 1000).toFixed(1) + " km";
  const turn = (m: Step["maneuver"]) => {
    if (m.type === "arrive") return tr("Arrivée", "Arrive", "وصول");
    if (m.type === "depart") return tr("Départ", "Start", "انطلاق");
    if (m.type.includes("roundabout") || m.type === "rotary")
      return (
        tr("Rond-point", "Roundabout", "مدار") +
        (m.exit ? tr(", sortie ", ", exit ", " المخرج ") + m.exit : "")
      );
    if (m.modifier === "uturn") return tr("Demi-tour", "U-turn", "استدر");
    if (m.modifier?.includes("right")) return tr("À droite", "Right", "يمين");
    if (m.modifier?.includes("left")) return tr("À gauche", "Left", "يسار");
    return tr("Continuez", "Continue", "واصل");
  };
  const steps = route?.legs[0].steps || [];
  const nav =
    route && position
      ? progress(route.geometry.coordinates, position, steps)
      : null;
  const next = steps[(nav?.index || 0) + 1] || steps.at(-1);
  const left = (route?.distance || 0) * (1 - (nav?.fraction || 0));
  const minutes = Math.max(
    1,
    Math.round(((route?.duration || 0) * (1 - (nav?.fraction || 0))) / 60),
  );
  const eta = new Date(Date.now() + minutes * 60000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const arrived = nav && left < 25 && nav.gap < 35 && (precision ?? 0) < 50;
  return (
    <View style={{ gap: 12 }}>
      {txt("Faculté des Sciences · El Jadida", 20)}
      {txt(
        end === near
          ? tr(
              "Point d’approche • arrêt Faculté des Sciences, boulevard Driss Chraïbi",
              "Nearby stop • Faculté des Sciences, Boulevard Driss Chraïbi",
              "محطة كلية العلوم، شارع إدريس الشرايبي",
            )
          : tr("Entrée enregistrée", "Saved entrance", "المدخل المحفوظ") +
              " · " +
              end[1].toFixed(5) +
              ", " +
              end[0].toFixed(5),
      )}
      {tracking && route && nav && next && (
        <View
          style={{
            backgroundColor: "#322598",
            padding: 16,
            gap: 5,
            borderRadius: 20,
          }}
        >
          {txt(
            (precision || 0) > 70
              ? tr("GPS imprécis", "Low GPS accuracy", "دقة ضعيفة")
              : nav.gap > 55
                ? tr(
                    "Hors trajet · recalcul…",
                    "Off route · rerouting…",
                    "إعادة الحساب",
                  )
                : arrived
                  ? tr(
                      "Destination à proximité",
                      "Near destination",
                      "قرب الوجهة",
                    )
                  : distance(nav.next) + "  ·  " + turn(next.maneuver),
            21,
            "white",
          )}
          {nav.gap <= 55 &&
            !arrived &&
            !!next.name &&
            txt(next.name, 16, "white")}
          {txt(
            distance(left) +
              "   ·   " +
              minutes +
              " min   ·   ≈ " +
              eta +
              (precision ? "   ±" + Math.round(precision) + " m" : ""),
            14,
            "#edeaff",
          )}
        </View>
      )}
      <MapView
        follow={tracking && close}
        key={JSON.stringify(end) + (route ? "r" : "")}
        end={end}
        route={route}
        position={position}
      />
      {tracking &&
        btn(
          close
            ? tr("Vue d’ensemble", "Overview", "نظرة عامة")
            : tr("Recentrer", "Recenter", "توسيط"),
          () => focus(!close),
        )}
      {!tracking &&
        btn(tr("Configurer l’entrée", "Set entrance", "ضبط المدخل"), () => {
          track(false);
          locate(undefined);
          A(!edit);
          Y(String(end[1]));
          X(String(end[0]));
          F("");
        })}
      {edit && (
        <View
          style={{
            padding: 14,
            borderRadius: 15,
            gap: 10,
            backgroundColor: card,
          }}
        >
          {txt(
            tr(
              "Latitude, puis longitude • sur cet appareil",
              "Latitude, then longitude • on this device",
              "خط العرض ثم الطول على هذا الجهاز",
            ),
          )}
          <TextInput
            accessibilityLabel="Latitude"
            value={lat}
            onChangeText={Y}
            style={{
              color: ink,
              padding: 12,
              borderWidth: 1,
              borderColor: accent,
              borderRadius: 10,
            }}
          />
          <TextInput
            accessibilityLabel="Longitude"
            value={lon}
            onChangeText={X}
            style={{
              color: ink,
              padding: 12,
              borderWidth: 1,
              borderColor: accent,
              borderRadius: 10,
            }}
          />
          {btn(
            tr(
              "Je suis à l’entrée • utiliser mon GPS",
              "At entrance • use my GPS",
              "أنا عند المدخل",
            ),
            () => run(true),
          )}
          {btn(
            tr("Enregistrer", "Save", "حفظ"),
            () =>
              save([
                lon.trim() ? Number(lon.replace(",", ".")) : NaN,
                lat.trim() ? Number(lat.replace(",", ".")) : NaN,
              ]),
            true,
          )}
          {btn(
            tr("Revenir au point d’approche", "Reset destination", "إعادة ضبط"),
            () => save(near),
          )}
        </View>
      )}
      {!!error && txt(error, 14, dark ? "#ffa188" : "#a4342d")}
      {!edit && (
        <>
          {txt(
            tr(
              "Le calcul envoie votre position et la destination au service public OSRM.",
              "Routing shares your location and destination with the public OSRM service.",
              "سيتم إرسال موقعك ووجهتك لخدمة OSRM العامة.",
            ),
            12,
          )}
          {!tracking &&
            btn(
              busy
                ? "…"
                : tr(
                    "Calculer depuis ma position",
                    "Route from my location",
                    "المسار من موقعي",
                  ),
              () => run(),
              true,
            )}
        </>
      )}
      {route &&
        !edit &&
        btn(
          tracking
            ? tr("Arrêter le suivi", "Stop tracking", "إيقاف التتبع")
            : tr("Démarrer le suivi GPS", "Start GPS tracking", "تشغيل التتبع"),
          () => {
            focus(true);
            track(!tracking);
          },
          true,
        )}
      {tracking &&
        txt(
          tr(
            "Suivi sur cet écran · recalcul en cas de déviation · sans trafic en direct",
            "Foreground guidance · automatic rerouting · no live traffic",
            "تتبع على هذه الشاشة فقط",
          ),
        )}
      {route && (
        <View
          style={{
            padding: 16,
            gap: 15,
            borderRadius: 18,
            backgroundColor: card,
          }}
        >
          {txt(distance(left) + "   ·   " + minutes + " min", 22, accent)}
          {steps.slice(nav?.index || 0).map((step, i) => (
            <View key={i} style={{ gap: 3 }}>
              {txt(
                i +
                  1 +
                  ". " +
                  turn(step.maneuver) +
                  (step.name ? " · " + step.name : ""),
                16,
              )}
              {step.distance > 0 && txt(distance(step.distance), 13, accent)}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
