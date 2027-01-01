import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { narrowTable } from "@cv/core/desks/dime/table";
import { barSpan, categoryX, chartTable, formatValue, linePath, linePoints, niceScale, position, shortCategory, xTickIndexes } from "@cv/core/lib/ai-chart";
import type { AiChart, AiTable } from "@cv/core/types/ai";
import { T } from "~/ui/bits";
import { FACE, mix, useGrounds, useTheme } from "~/ui/theme";

/** A number's column. */
const COL = 58;

const cutOf = (title: string, shown: number, total: number) => (total > shown ? `${title} · ${shown} of ${total}` : title);

/** Rows over the whole width: who, what else is known of him, and up to three numbers. */
export function TableBlock({ table }: { table: Pick<AiTable, "title" | "columns" | "rows" | "total_rows"> }) {
  const { c } = useTheme();
  const { heads, rows } = narrowTable(table);
  const line = { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 } as const;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line2 }}>
      <View style={[{ flexDirection: "row", alignItems: "flex-end", gap: 4, paddingLeft: 16, paddingRight: 14, paddingVertical: 4 }, line]}>
        <T size={11.5} face="medium" ink="text2" grows={1.2} style={{ flex: 1 }}>{cutOf(table.title, table.rows.length, table.total_rows)}</T>
        {heads.map((h, i) => <T key={i} size={10.5} face="medium" ink="text2" lines={2} grows={1.1} style={{ width: COL, textAlign: "right" }}>{h}</T>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} accessible accessibilityLabel={[r.title, r.sub, ...r.cells.map((v, k) => `${heads[k]} ${v}`)].filter(Boolean).join(", ")} style={[{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 41, paddingLeft: 16, paddingRight: 14, paddingVertical: 5 }, line]}>
          <View style={{ flex: 1, gap: 1 }}>
            <T size={14.5} face="semi" lines={2} grows={1.2}>{r.title}</T>
            {r.sub ? <T size={11.5} ink="text2" grows={1.2}>{r.sub}</T> : null}
          </View>
          {r.cells.map((v, k) => <T key={k} size={r.cells.length > 2 ? 14 : 15.5} face="monoSemi" ink={v === "–" ? "text2" : "text"} lines={1} grows={1.1} fits={0.7} style={{ width: COL, textAlign: "right", letterSpacing: -0.7 }}>{v}</T>)}
        </View>
      ))}
    </View>
  );
}

function useSeries() {
  const { c } = useTheme();
  const { you } = useGrounds();
  return [you.bg, mix(c.text3, c.bg, 0.85), c.preview, c.warn];
}

/** What each colour stands for, where there is more than one. */
function Legend({ chart, inks }: { chart: AiChart; inks: string[] }) {
  if (chart.series.length < 2) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4, paddingHorizontal: 16 }}>
      {chart.series.map((s, k) => (
        <View key={s.key} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: inks[k] }} />
          <T size={12} ink="text2" grows={1.2}>{s.label}</T>
        </View>
      ))}
    </View>
  );
}

export function ChartBlock({ chart }: { chart: AiChart }) {
  const { c } = useTheme();
  const inks = useSeries();
  const [asTable, setAsTable] = useState(false);
  const title = cutOf(chart.title, chart.categories.length, chart.total_rows);
  if (asTable) {
    return (
      <View style={{ gap: 4 }}>
        <TableBlock table={{ ...chartTable(chart), title, total_rows: 0 }} />
        <Turn say="Show the chart" onPress={() => setAsTable(false)} />
      </View>
    );
  }
  return (
    <View style={{ gap: 9, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 }}>
      <T size={11.5} face="medium" ink="text2" grows={1.2} style={{ paddingHorizontal: 16 }}>{title}</T>
      <Legend chart={chart} inks={inks} />
      {chart.kind === "bar" ? <Bars chart={chart} inks={inks} /> : <Lines chart={chart} inks={inks} />}
      {chart.kind === "line" ? <Turn say="Show the numbers" onPress={() => setAsTable(true)} /> : null}
    </View>
  );
}

const Turn = ({ say, onPress }: { say: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 30, justifyContent: "center", paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
    <T size={12.5} face="medium" ink="text2">{say}</T>
  </Pressable>
);

/** A bar for each value with its number at the end: there is no pointer to ask one with. */
function Bars({ chart, inks }: { chart: AiChart; inks: string[] }) {
  const { c } = useTheme();
  const scale = niceScale(chart.series.flatMap((s) => s.values));
  const zero = position(0, scale);
  const thick = chart.series.length > 1 ? 13 : 19;
  return (
    <View style={{ paddingLeft: 16, paddingRight: 14, gap: chart.series.length > 1 ? 9 : 4 }}>
      {chart.categories.map((name, i) => (
        <View key={i} accessible accessibilityLabel={[name, ...chart.series.map((s) => `${s.label} ${formatValue(s.values[i])}`)].join(", ")} style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
          <T size={12.5} face="medium" lines={2} grows={1.15} style={{ width: 84 }}>{shortCategory(name)}</T>
          <View style={{ flex: 1, gap: 2, marginRight: 44, marginLeft: scale.ticks.some((t) => t < 0) ? 40 : 0 }}>
            <View style={{ position: "absolute", left: `${zero * 100}%`, top: -3, bottom: -3, width: 1, backgroundColor: c.line2 }} />
            {chart.series.map((s, k) => {
              const v = s.values[i];
              const { start, width } = v == null ? { start: zero, width: 0 } : barSpan(v, scale);
              const under = v != null && v < 0;
              return (
                <View key={s.key} style={{ height: thick, justifyContent: "center" }}>
                  <View style={{ position: "absolute", left: `${start * 100}%`, width: `${width * 100}%`, top: 0, bottom: 0, backgroundColor: inks[k], borderTopRightRadius: under ? 0 : 3, borderBottomRightRadius: under ? 0 : 3, borderTopLeftRadius: under ? 3 : 0, borderBottomLeftRadius: under ? 3 : 0 }} />
                  <T size={11.5} face="monoMed" ink="text2" lines={1} grows={1} style={[{ position: "absolute", width: 60, letterSpacing: -0.5 }, under ? { right: `${(1 - start) * 100}%`, paddingRight: 5, textAlign: "right" } : { left: `${(start + width) * 100}%`, paddingLeft: 5 }]}>{v == null ? "–" : formatValue(v)}</T>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const HIGH = 172;

/** A line for each series. Its numbers are in the table behind it. */
function Lines({ chart, inks }: { chart: AiChart; inks: string[] }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const count = chart.categories.length;
  const scale = niceScale(chart.series.flatMap((s) => s.values), 4);
  const plot = { x: 44, y: 8, w: width - 44 - 18, h: HIGH - 8 - 24 };
  const text = { fontFamily: FACE.monoMed, fontSize: 10.5, fill: c.text2 };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${chart.title}, as a line chart`}>
      <Svg width={width} height={HIGH}>
        {scale.ticks.map((t) => {
          const y = plot.y + (1 - position(t, scale)) * plot.h;
          return [
            <Line key={`l${t}`} x1={plot.x} x2={plot.x + plot.w} y1={y} y2={y} stroke={t === 0 ? c.text3 : c.line2} strokeWidth={t === 0 ? 1 : StyleSheet.hairlineWidth} />,
            <SvgText key={`t${t}`} {...text} x={plot.x - 7} y={y + 3.5} textAnchor="end">{formatValue(t)}</SvgText>,
          ];
        })}
        {xTickIndexes(count, 5).map((i) => <SvgText key={i} {...text} x={categoryX(i, count, plot)} y={HIGH - 6} textAnchor={i === 0 ? "start" : i === count - 1 ? "end" : "middle"}>{shortCategory(chart.categories[i]!)}</SvgText>)}
        {chart.series.map((s, k) => {
          const points = linePoints(s.values, scale, plot);
          const last = points.findLast((p) => p != null);
          return [
            <Path key={`p${s.key}`} d={linePath(points)} fill="none" stroke={inks[k]} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />,
            last ? <Circle key={`c${s.key}`} cx={last.x} cy={last.y} r={4} fill={inks[k]} /> : null,
          ];
        })}
      </Svg>
    </View>
  );
}
