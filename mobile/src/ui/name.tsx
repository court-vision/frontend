import type { ComponentProps } from "react";
import { View, useWindowDimensions, type StyleProp, type TextStyle } from "react-native";
import { initialOf, printedName, type PrintedName } from "@cv/core/lib/names";
import { T } from "./bits";

interface NameProps extends Pick<ComponentProps<typeof T>, "size" | "face" | "ink" | "grows" | "fits"> {
  /** His whole name, or both ways it is printed, from `listNames`, where he stands in a list with others. */
  of: string | PrintedName;
  /** Words before it in the same line: "Start", "for". They stay whatever the room. */
  lead?: string;
  /** Against the right side of the room it has. */
  right?: boolean;
  /** Of the letters: the color, the spacing. */
  style?: StyleProp<TextStyle>;
}

/**
 * A player's name: "D. White", and "White" where that doesn't fit. Nothing is measured, so nothing jumps: the initial and
 * the surname are two words that wrap, in a box as high as one line which shows its last one. A surname that is still too
 * long gets smaller (`fits`), then it is cut. The room it has is that of the box it stands in.
 */
export function Name({ of, lead, right, size = 15, grows = 1.35, fits = 0.8, style, ...type }: NameProps) {
  const name = typeof of === "string" ? printedName(of) : of;
  const scale = Math.min(useWindowDimensions().fontScale, grows);
  const line = Math.round(size * 1.27);
  const space = size * 0.25 * scale;
  const initial = initialOf(name);
  const word = (say: string, more: TextStyle, smaller?: number) => <T {...type} size={size} grows={grows} fits={smaller} lines={1} style={[{ lineHeight: line }, style, more]}>{say}</T>;
  return (
    <View accessible accessibilityLabel={[lead, name.short].filter(Boolean).join(" ")} style={{ flexDirection: "row", flexShrink: 1, justifyContent: right ? "flex-end" : "flex-start" }}>
      {lead ? word(lead, { marginRight: space, flexShrink: 0 }) : null}
      <View style={{ height: line * scale, flexShrink: 1, flexDirection: "row", flexWrap: "wrap", alignContent: "flex-end", justifyContent: right ? "flex-end" : "flex-start", overflow: "hidden" }}>
        {initial ? word(initial, { marginRight: space }) : null}
        {word(name.last, { maxWidth: "100%" }, fits)}
      </View>
    </View>
  );
}
