import { useState } from "react";
import { useIsFocused } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { seedAiDemo } from "@cv/core/lib/ai-demo";
import { DemoAuth } from "@cv/core/lib/demo-auth";
import { useDemo } from "~/demo";
import { DimeGate, DimeScreen } from "~/screens/dime/Dime";

export default function Dime() {
  const seen = useIsFocused();
  const demo = useDemo((s) => s.on);
  // Every tab is there from the start: this one reads nothing before it is first opened
  const [opened, setOpened] = useState(seen);
  if (seen && !opened) setOpened(true);
  if (!opened) return null;
  return demo ? <Sample seen={seen} /> : <DimeGate seen={seen} />;
}

/** The website's sample of Dime: a store of its own that holds it all, where nothing is asked for and nothing is sent. */
function Sample({ seen }: { seen: boolean }) {
  const [client] = useState(() => {
    const c = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    seedAiDemo(c);
    return c;
  });
  return (
    <QueryClientProvider client={client}>
      <DemoAuth>
        <DimeScreen seen={seen} demo />
      </DemoAuth>
    </QueryClientProvider>
  );
}
