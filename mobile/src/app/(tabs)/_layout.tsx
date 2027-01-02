import { NativeTabs } from "expo-router/native-tabs";
import { useLeagueWire } from "@cv/core/hooks/useLeagueWire";
import { TABS } from "~/ui/tabs";
import { useTheme } from "~/ui/theme";

export default function Tabs() {
  const { c } = useTheme();
  // A league that changes is read again on whichever tab is open
  useLeagueWire();
  return (
    <NativeTabs tintColor={c.accent}>
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name}>
          <NativeTabs.Trigger.Icon sf={t.sf} md={t.md} />
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
      <NativeTabs.Trigger name="search" role="search">
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
