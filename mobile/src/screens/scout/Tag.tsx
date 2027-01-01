import { View } from "react-native";
import { T } from "~/ui/bits";
import { alpha, useTheme } from "~/ui/theme";

/** A game on the night after another one. */
export const B2B = () => {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel="back to back" style={{ backgroundColor: alpha(c.text, 0.12), borderRadius: 4, paddingHorizontal: 4, height: 13, justifyContent: "center" }}>
      <T size={9} face="monoSemi" grows={1} ink="text2">B2B</T>
    </View>
  );
};
