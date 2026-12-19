import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import Icon from "@expo/vector-icons/Feather";
import { day } from "./domain";
type Props = {
  date: string;
  time: string;
  duration: string;
  lang: number;
  dark: boolean;
  locked: boolean;
  change: (d: string, t: string, v: string) => void;
};
const pad = (n: number) => String(n).padStart(2, "0");
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export function Schedule({
  date,
  time,
  duration,
  lang,
  dark,
  locked,
  change,
}: Props) {
  const [mode, set] = useState(0),
    [month, M] = useState(0),
    [value, V] = useState(0);
  const tr = (...s: string[]) => s[lang],
    locale = ["fr-FR", "en-GB", "ar-MA"][lang];
  const ink = dark ? "#fcfcff" : "#16162e",
    dim = dark ? "#c0bfd8" : "#646781",
    bg = dark ? "#282841" : "#f5f6fc",
    card = dark ? "#1b1b30" : "white",
    brand = "#5846ea",
    accent = dark ? "#c2baff" : brand;
  const today = day(Date.now()),
    dateObj = new Date(date + "T12:00:00");
  const year = Math.floor(month / 12),
    mo = month % 12,
    first = new Date(year, mo, 1),
    offset = (first.getDay() + 6) % 7,
    days = new Date(year, mo + 1, 0).getDate();
  const labels = [
    "",
    tr("Date", "Date", "التاريخ"),
    tr("Arrivée", "Arrival", "الوصول"),
    tr("Durée", "Duration", "المدة"),
  ];
  const label = (s: string, color = ink, size = 15) => (
    <Text style={{ fontFamily: "Heavy", color, fontSize: size }}>{s}</Text>
  );
  const fmt = (m: number) =>
    [
      m >= 60 ? Math.floor(m / 60) + tr(" h", " h", " س") : "",
      m % 60 ? (m % 60) + tr(" min", " min", " د") : "",
    ]
      .filter(Boolean)
      .join(" ");
  const tm = (n: number) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
  const open = (i: number) => {
    M(dateObj.getFullYear() * 12 + dateObj.getMonth());
    V(
      i === 2
        ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
        : Number(duration),
    );
    set(i);
  };
  const field = (
    i: number,
    s: string,
    ic: React.ComponentProps<typeof Icon>["name"],
  ) => (
    <Pressable
      disabled={locked && i !== 3}
      accessibilityRole="button"
      accessibilityLabel={labels[i] + " " + s}
      onPress={() => open(i)}
      style={{
        flexGrow: 1,
        backgroundColor: bg,
        padding: 13,
        borderRadius: 16,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <Icon name={ic} color={accent} size={16} />
        {label(labels[i], dim, 13)}
        <Icon
          name={locked && i !== 3 ? "lock" : "chevron-down"}
          color={dim}
          style={{ marginLeft: "auto" }}
          size={15}
        />
      </View>
      {label(s, ink, 16)}
    </Pressable>
  );
  const arrow = (right: boolean, onPress: () => void, disabled = false) => (
    <Pressable
      disabled={disabled}
      accessibilityLabel={right ? "+" : "−"}
      onPress={onPress}
      style={{
        padding: 10,
        backgroundColor: bg,
        borderRadius: 12,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <Icon
        name={right ? "chevron-right" : "chevron-left"}
        size={22}
        color={accent}
      />
    </Pressable>
  );
  const choice = (n: number, on: boolean, f: () => void, s: string) => (
    <Pressable
      key={n}
      onPress={f}
      style={{
        padding: 11,
        minWidth: 44,
        alignItems: "center",
        backgroundColor: on ? brand : bg,
        borderRadius: 12,
      }}
    >
      {label(s, on ? "white" : ink, 14)}
    </Pressable>
  );
  const flex = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  };
  const grid = {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    gap: 6,
  };
  const changeDay = (d: string) => {
    change(d, time, duration);
    set(0);
  };
  return (
    <>
      {field(
        1,
        dateObj.toLocaleDateString(locale, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        "calendar",
      )}
      {!locked && (
        <View style={grid}>
          {range(3).map((i) => {
            const a = new Date();
            a.setDate(a.getDate() + i);
            const iso = day(+a);
            return choice(
              i,
              date === iso,
              () => changeDay(iso),
              [
                tr("Aujourd’hui", "Today", "اليوم"),
                tr("Demain", "Tomorrow", "غداً"),
                pad(a.getDate()) + "/" + pad(a.getMonth() + 1),
              ][i],
            );
          })}
        </View>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {field(2, time, "clock")}
        {field(3, fmt(+duration), "watch")}
      </View>
      <View style={grid}>
        {[30, 60, 120, 180].map((n) =>
          choice(
            n,
            +duration === n,
            () => change(date, time, String(n)),
            fmt(n),
          ),
        )}
      </View>
      <Modal
        transparent
        visible={!!mode}
        onRequestClose={() => set(0)}
        animationType="fade"
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "#10112b88",
            padding: 14,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 425,
              maxHeight: "90%",
              borderRadius: 24,
              backgroundColor: card,
              padding: 18,
            }}
          >
            <View style={{ ...flex, marginBottom: 12 }}>
              {label(labels[mode], ink, 21)}
              <Pressable hitSlop={10} onPress={() => set(0)}>
                <Icon name="x" size={24} color={dim} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 14 }}>
              {mode === 1 ? (
                <>
                  <View style={flex}>
                    {arrow(
                      false,
                      () => M(month - 1),
                      month <=
                        new Date().getFullYear() * 12 + new Date().getMonth(),
                    )}
                    {label(
                      first.toLocaleDateString(locale, {
                        month: "long",
                        year: "numeric",
                      }),
                      accent,
                      18,
                    )}
                    {arrow(true, () => M(month + 1))}
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                    {range(7).map((i) => (
                      <View
                        key={"w" + i}
                        style={{
                          width: "14.285%",
                          alignItems: "center",
                          paddingBottom: 8,
                        }}
                      >
                        {label(
                          new Date(2024, 0, i + 1).toLocaleDateString(locale, {
                            weekday: "short",
                          }),
                          dim,
                          11,
                        )}
                      </View>
                    ))}
                    {range(offset + days).map((i) => {
                      const n = i - offset + 1,
                        iso = day(+new Date(year, mo, n, 12)),
                        on = iso === date;
                      return (
                        <Pressable
                          accessibilityLabel={iso}
                          key={i}
                          disabled={n < 1 || iso < today}
                          onPress={() => changeDay(iso)}
                          style={{
                            width: "14.285%",
                            height: 44,
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 14,
                            backgroundColor: on ? brand : bg,
                            borderColor: iso === today ? accent : card,
                            borderWidth: 2,
                            opacity: n < 1 ? 0 : iso < today ? 0.3 : 1,
                          }}
                        >
                          {label(String(n), on ? "white" : ink)}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <>
                  <View style={flex}>
                    {arrow(
                      false,
                      () => V(value - 1),
                      value <= (mode === 2 ? 0 : 1),
                    )}
                    {label(mode === 2 ? tm(value) : fmt(value), accent, 28)}
                    {arrow(
                      true,
                      () => V(value + 1),
                      value >= (mode === 2 ? 1439 : 1440),
                    )}
                  </View>
                  {mode === 2 ? (
                    <>
                      {label(tr("Heures", "Hours", "الساعات"), dim, 13)}
                      <View style={grid}>
                        {range(24).map((h) =>
                          choice(
                            h,
                            Math.floor(value / 60) === h,
                            () => V(h * 60 + (value % 60)),
                            pad(h),
                          ),
                        )}
                      </View>
                      {label(tr("Minutes", "Minutes", "الدقائق"), dim, 13)}
                      <View style={grid}>
                        {range(12).map((i) =>
                          choice(
                            i,
                            value % 60 === 5 * i,
                            () => V(Math.floor(value / 60) * 60 + 5 * i),
                            pad(5 * i),
                          ),
                        )}
                      </View>
                    </>
                  ) : (
                    <>
                      <View style={grid}>
                        {[
                          15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720,
                          1440,
                        ].map((n) =>
                          choice(n, value === n, () => V(n), fmt(n)),
                        )}
                      </View>
                      <View style={grid}>
                        {[-60, -15, 15, 60].map((n) =>
                          choice(
                            n,
                            false,
                            () => V(Math.min(1440, Math.max(1, value + n))),
                            (n > 0 ? "+" : "") + n + " min",
                          ),
                        )}
                      </View>
                    </>
                  )}
                  <Pressable
                    style={{
                      backgroundColor: brand,
                      padding: 16,
                      alignItems: "center",
                      borderRadius: 15,
                    }}
                    onPress={() => {
                      change(
                        date,
                        mode === 2 ? tm(value) : time,
                        mode === 3 ? String(value) : duration,
                      );
                      set(0);
                    }}
                  >
                    {label(tr("Valider", "Apply", "تأكيد"), "white")}
                  </Pressable>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
