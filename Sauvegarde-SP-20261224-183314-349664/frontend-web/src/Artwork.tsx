import React from "react";
import Svg, {
  G,
  Path,
  Rect,
  Ellipse,
  Circle,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";

export function Mark() {
  return (
    <Svg width={35} height={35} viewBox="0 0 36 36">
      <Rect width={36} height={36} rx={12} fill="#5946eb" />
      <Path
        fill="white"
        fillRule="evenodd"
        d="M8 28 L13 8 H22 A7.3 7.3 0 0 1 22 22.6 H16 L14.6 28Z M17 17.5 H21 A2.1 2.1 0 0 0 21 13.3 H18Z"
      />
      <Circle cx={24.5} cy={26.5} r={2.5} fill="#baf6c4" />
    </Svg>
  );
}

export const City = React.memo(function City() {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 300 230"
      preserveAspectRatio="xMidYMid meet"
    >
      <Defs>
        <LinearGradient id="metal" x2="0%" y2="100%">
          <Stop stopColor="#fff" />
          <Stop offset="0.48" stopColor="#e4e9ff" />
          <Stop offset="0.7" stopColor="#96a6db" />
          <Stop offset="1" stopColor="#586494" />
        </LinearGradient>
        <LinearGradient id="glass" x2="100%" y2="60%">
          <Stop stopColor="#7995cd" />
          <Stop offset="0.54" stopColor="#253256" />
          <Stop offset="1" stopColor="#10172d" />
        </LinearGradient>
      </Defs>
      <Circle cx={203} cy={122} r={105} fill="#aea2ff" opacity="0.35" />
      <Circle cx={203} cy={122} r={88} fill="#bfb5ff" opacity="0.37" />
      <Circle cx={203} cy={122} r={69} fill="#dedbff" opacity="0.51" />
      {[85, 60, 80, 101, 54, 125, 78, 114, 65].map((h, i) => (
        <G
          key={i}
          transform={"translate(" + (43 + i * 31) + " " + (175 - h) + ")"}
        >
          <Rect width={30} height={h} fill={i % 2 ? "#7260e9" : "#897afa"} />
          <Rect x={21} width={9} height={h} fill="#4332c2" opacity="0.36" />
          {Array.from({ length: Math.floor(h / 11) }, (_, k) => (
            <Path
              key={k}
              d={"M4 " + (6 + k * 10) + " h4 m4 0h4"}
              stroke="#e1dfff"
              strokeWidth={3}
              opacity={k % 3 ? "0.41" : "0.16"}
            />
          ))}
        </G>
      ))}
      <Path d="M10 180L300 137V230H55Z" fill="#4537bf" />
      <Path
        d="M54 176L300 139M22 208L300 160M136 230L300 195"
        stroke="#b5adff"
        strokeWidth={3}
        opacity="0.7"
      />
      <Path d="M258 81V162" stroke="#292374" strokeWidth={6} />
      <Rect x={230} y={31} rx={11} width={51} height={55} fill="#251d93" />
      <Rect
        x={227}
        y={28}
        rx={11}
        width={51}
        height={54}
        fill="#4236cb"
        stroke="#eeeaff"
        strokeWidth={3}
      />
      <Path
        d="M243 71V40H255A11 11 0 0 1 255 62H250V71Z M250 47V55H255A4 4 0 0 0 255 47Z"
        fill="white"
        fillRule="evenodd"
      />
      <Ellipse
        cx={159}
        cy={179}
        rx={134}
        ry={21}
        fill="#1d146c"
        opacity="0.73"
        transform="rotate(-6 159 179)"
      />
      <G transform="translate(0 2)">
        <Path
          d="M30 164L90 131L240 110L278 139L266 167L124 193L42 183Z"
          fill="#161a36"
        />
        {[
          [62, 173, 13],
          [153, 173, 21],
          [249, 152, 17],
        ].map(([x, y, r]) => (
          <G key={x} transform={"translate(" + x + " " + y + ") skewY(-10)"}>
            <Ellipse cx={-6} rx={r * 0.78} ry={r} fill="#121628" />
            <Ellipse rx={r * 0.77} ry={r} fill="#232642" />
            <Ellipse rx={r * 0.55} ry={r * 0.76} fill="#a0abc9" />
            <Ellipse rx={r * 0.46} ry={r * 0.66} fill="#363d58" />
            <G transform="scale(.7 1)">
              {Array.from({ length: 7 }, (_, k) => (
                <Path
                  key={k}
                  d={"M0 0L-1 -" + r * 0.65 + " L3 -" + r * 0.65 + "Z"}
                  transform={"rotate(" + (k * 360) / 7 + ")"}
                  fill="#d3dafa"
                />
              ))}
            </G>
            <Circle r={3} fill="#c5cdea" />
          </G>
        ))}
        <Path
          d="M26 167L29 144Q30 134 54 127L91 118Q123 91 145 88Q172 84 209 90Q228 93 251 109L271 112L279 133L276 151L265 155Q264 126 248 130Q233 133 232 162L172 176Q173 144 153 147Q134 149 132 183L118 188L36 178Q23 176 26 167Z"
          fill="url(#metal)"
        />
        <Path
          d="M28 145L114 151L137 141L129 174L114 184L36 177L27 172Z"
          fill="#e7edff"
        />
        <Path
          d="M90 119Q129 87 150 91L181 94L145 124Z"
          fill="url(#glass)"
          stroke="#f5f6ff"
          strokeWidth={2}
        />
        <Path
          d="M103 115L139 93L149 93L120 117Z"
          fill="#9eb6ef"
          opacity="0.26"
        />
        <Path d="M151 124Q177 94 190 95Q223 94 245 111Z" fill="url(#glass)" />
        <Path d="M205 95L208 117" stroke="#dee3ff" strokeWidth={4} />
        <Path d="M33 144L85 122L146 127L114 148Z" fill="white" />
        <Path
          d="M32 143L45 149L51 155L33 151M84 154L109 148L131 143L119 154L94 158Z"
          fill="#111939"
        />
        <Path d="M89 154L116 149L123 147" stroke="#79edff" strokeWidth={3} />
        <Path
          d="M28 165L38 162L45 173L100 178L111 165L129 160L121 180L112 184L34 176Z"
          fill="#212641"
        />
        <Path d="M51 164L95 168L99 175L49 171Z" fill="#3b476b" />
        <Path d="M151 132L265 114L237 123L171 141Z" fill="#fcfeff" />
        <Path d="M174 166L230 148L228 159L175 170Z" fill="#65749f" />
        <Path
          d="M207 119L210 161M234 116L237 131"
          stroke="#626e9e"
          strokeWidth={1.2}
        />
        <Path
          d="M192 130L200 129M218 126L226 125"
          stroke="#374362"
          strokeWidth={2.4}
        />
        <Path d="M152 126L157 116L173 115L172 124Z" fill="#1e2442" />
        <Path d="M265 116L273 115L275 124L268 124Z" fill="#ff594c" />
      </G>
    </Svg>
  );
});

export function TopCar({ red = false }: { red?: boolean }) {
  const body = red ? "#ee7858" : "#53617c",
    shine = red ? "#ffa68a" : "#95a4c3";
  return (
    <Svg width="100%" height="100%" viewBox="0 0 106 52">
      <Rect
        x={5}
        y={6}
        width={99}
        height={44}
        rx={16}
        fill="#202243"
        opacity="0.16"
      />
      <Rect
        x={2}
        y={3}
        width={100}
        height={44}
        rx={15}
        fill={body}
        stroke={red ? "#bb493e" : "#283657"}
      />
      <Path
        d="M8 10 Q15 5 30 6 H75Q95 5 98 15 M8 40Q15 45 30 44H75Q95 45 98 35"
        stroke={shine}
        strokeWidth={2}
        fill="none"
      />
      <Path
        d="M21 8H69 Q85 9 84 26 Q85 41 69 42 H21 Q11 30 21 8Z"
        fill="#17253d"
      />
      <Path d="M70 10L82 25V33L67 15 M19 15L29 22V31L18 20" fill="#4e6481" />
      <Path
        d="M26 12L19 6H69L62 12 M26 38L19 44H69L62 38"
        fill="#24334f"
        stroke={body}
        strokeWidth={2}
      />
      <Rect x={29} y={10} width={36} height={30} rx={6} fill={body} />
      <Rect x={32} y={12} width={29} height={2} rx={1} fill={shine} />
      <Path
        d="M74 9L70 2M74 41L70 48"
        stroke={body}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Path d="M92 7L99 15 M92 43L99 35" stroke="#fff" strokeWidth={3} />
      <Path d="M6 10L5 17 M6 40L5 33" stroke="#ff404d" strokeWidth={3} />
    </Svg>
  );
}
