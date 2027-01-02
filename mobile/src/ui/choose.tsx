import { useRef, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Rule, T } from "./bits";
import { useTheme } from "./theme";

export interface Choice<K> {
  key: K;
  title: string;
  /** Under the title. */
  say?: string | null;
  /** At the row's end: a result, a number. */
  aside?: ReactNode;
  /** Shown, and not to be picked: `say` has why. */
  shut?: boolean;
}

interface ChooseProps<K> {
  title: string;
  open: boolean;
  onClose: () => void;
  of: ReadonlyArray<Choice<K>>;
  value: K | null;
  onPick: (key: K) => void;
  /** Over the list, where it stays however far the list is scrolled. */
  head?: ReactNode;
  /** Under the list. */
  foot?: ReactNode;
}

/** One of a list, picked on a sheet that comes up over the page. It opens at the one picked now. */
export function Choose<K extends string | number>({ title, open, onClose, of, value, onPick, head, foot }: ChooseProps<K>) {
  const { c } = useTheme();
  const bottom = useSafeAreaInsets().bottom;
  const list = useRef<ScrollViewInstance>(null);
  return (
    <Modal visible={open} onRequestClose={onClose} animationType="slide" presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 20, paddingRight: 8, paddingTop: 14, paddingBottom: 8 }}>
          <View accessible accessibilityRole="header"><T size={19} face="semi">{title}</T></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="xmark" size={16} />
          </Pressable>
        </View>
        {head}
        <ScrollView ref={list} contentContainerStyle={{ paddingBottom: bottom + 16 }}>
          {of.map((o, i) => {
            const on = o.key === value;
            return (
              <View key={o.key} onLayout={on ? (e) => list.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 160), animated: false }) : undefined}>
                {i ? <Rule /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: o.shut }}
                  disabled={o.shut}
                  onPress={() => {
                    onPick(o.key);
                    onClose();
                  }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 20, paddingVertical: 9, opacity: o.shut ? 0.5 : pressed ? 0.6 : 1, backgroundColor: on ? c.today : "transparent" })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15.5} face="medium">{o.title}</T>
                    {o.say ? <T size={12.5} ink="text2" lines={1}>{o.say}</T> : null}
                  </View>
                  {o.aside}
                  <View style={{ width: 16 }}>{on ? <Icon name="checkmark" size={14} ink="accent" /> : null}</View>
                </Pressable>
              </View>
            );
          })}
          {foot}
        </ScrollView>
      </View>
    </Modal>
  );
}
