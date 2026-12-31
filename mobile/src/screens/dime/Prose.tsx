import { memo } from "react";
import { Text, View, type TextStyle } from "react-native";
import { prose, type ProseSpan } from "@cv/core/lib/ai-prose";
import { localizeProseClocks } from "@cv/core/lib/local-time";
import { FACE, useTheme } from "~/ui/theme";

/** Dime's words. Their clock times are Eastern, and read in the phone's own zone. `date`: the day they were written on. */
export const Prose = memo(function Prose({ text, date }: { text: string; date?: string }) {
  const { c } = useTheme();
  const style: TextStyle = { fontFamily: FACE.sans, fontSize: 15.5, lineHeight: 22, color: c.text, letterSpacing: -0.1 };
  const said = (spans: ProseSpan[]) => spans.map((s, i) => <Text key={i} style={s.bold ? { fontFamily: FACE.semi } : null}>{s.text}</Text>);
  return (
    <View style={{ gap: 10, paddingHorizontal: 16 }}>
      {prose(localizeProseClocks(text, date)).map((b, i) =>
        b.kind === "p" ? (
          <Text key={i} selectable maxFontSizeMultiplier={1.5} style={style}>{said(b.spans)}</Text>
        ) : (
          <View key={i} style={{ gap: 6 }}>
            {b.items.map((item, j) => (
              <View key={j} style={{ flexDirection: "row", gap: 9 }}>
                <View style={{ width: 5, height: 5, borderRadius: 1.5, marginTop: 9, backgroundColor: c.text3 }} />
                <Text selectable maxFontSizeMultiplier={1.5} style={[style, { flex: 1 }]}>{said(item)}</Text>
              </View>
            ))}
          </View>
        )
      )}
    </View>
  );
});
