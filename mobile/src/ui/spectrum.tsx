import { View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { FACE, mix, useTheme } from "./theme";
import { T } from "./bits";

/** The six hues that say Dime runs a team by itself, on the website too. */
function useSpectrum(): string[] {
  const { c } = useTheme();
  return [c.spectrum1, c.spectrum2, c.spectrum3, c.spectrum4, c.spectrum5, c.spectrum6];
}

/** Words that go through the middle of it, a letter at a time. */
export function SpectrumText({ children, size, face = "semi" }: { children: string; size: number; face?: keyof typeof FACE }) {
  const inks = useSpectrum().slice(2, 5);
  const last = Math.max(1, children.length - 1);
  return (
    <T size={size} face={face} lines={1} grows={1.15}>
      {[...children].map((letter, i) => {
        const at = (i / last) * (inks.length - 1);
        const from = Math.min(inks.length - 2, Math.floor(at));
        return <T key={i} size={size} face={face} grows={1.15} style={{ color: mix(inks[from + 1]!, inks[from]!, at - from) }}>{letter}</T>;
      })}
    </T>
  );
}

/** A line of all six. */
export function SpectrumLine({ width, height }: { width: number; height: number }) {
  const inks = useSpectrum();
  return (
    <View accessibilityElementsHidden style={{ width, height }}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="spectrum" x1="0" y1="0" x2="1" y2="0">
            {inks.map((ink, i) => <Stop key={ink} offset={i / (inks.length - 1)} stopColor={ink} />)}
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#spectrum)" />
      </Svg>
    </View>
  );
}
