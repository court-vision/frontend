import { useState } from "react";
import { ScrollView } from "react-native";
import type { AccountSource } from "@cv/core/desks/account/useTable";
import { FEATURE_SAY } from "@cv/core/desks/account/table";
import { userMessage } from "@cv/core/lib/api-error";
import { toast } from "@cv/core/platform/toast";
import type { AiFeatures } from "@cv/core/types/ai";
import { T } from "~/ui/bits";
import { Say } from "~/ui/page";
import { Toggle } from "~/ui/toggle";
import { useTheme } from "~/ui/theme";
import { useGate } from "./gate";

/** What Dime has a hand in besides the teams' moves: its notes, and draft rooms. Both are the account's. */
export function DimeScreen({ source }: { source: AccountSource }) {
  const { c } = useTheme();
  const { ask, door } = useGate(source.demo);
  const dime = source.useDime();
  const [saving, setSaving] = useState<Partial<AiFeatures> | null>(null);
  const stored = dime.data?.features ?? null;
  const change = (to: Partial<AiFeatures>) =>
    ask(() => {
      setSaving(to);
      source
        .setFeatures(to)
        .catch((error: unknown) => toast.error("That didn't change", { description: userMessage(error, "Try again in a moment.") }))
        .finally(() => setSaving(null));
    });
  const now = stored && { ...stored, ...saving };
  return (
    <>
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}>
        {now ? (
          (["memory", "draft_rooms"] as const).map((key) => (
            <Toggle key={key} label={FEATURE_SAY[key].label} say={FEATURE_SAY[key][now[key] ? "on" : "off"]} on={now[key]} busy={saving != null} onChange={(on) => change({ [key]: on })} />
          ))
        ) : dime.error ? (
          <Say title="Dime's settings could not be read" say={dime.error} door="Try again" onPress={dime.refetch} />
        ) : (
          <T size={15} ink="text2" style={{ padding: 16 }}>{dime.loading ? "Reading…" : "Dime isn't on for this account."}</T>
        )}
      </ScrollView>
      {door}
    </>
  );
}
