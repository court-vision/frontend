import type { ComponentType } from "react";
import { ScrollView } from "react-native";
import { useDemoAdding, useLiveAdding, type Adding } from "@cv/core/desks/account/adding";
import type { Loaded } from "@cv/core/desks/account/model";
import { ACCOUNT } from "@cv/core/desks/desk/routes";
import { loaded, ready } from "@cv/core/desks/account/settings";
import { useConnectionsQuery } from "@cv/core/hooks/useConnections";
import { useAuth } from "@cv/core/platform/auth";
import type { ProviderConnection } from "@cv/core/types/connections";
import { useDemo } from "~/demo";
import { canSignInToMove, useMayMove } from "~/session";
import { openOnSite } from "~/site";
import { Say } from "~/ui/page";
import { SignInAgain } from "~/ui/sign-in-again";
import { useTheme } from "~/ui/theme";

export interface AddingPage {
  adding: Adding;
  /** The accounts that are connected, or that they aren't read yet. */
  accounts: Loaded<ProviderConnection[]>;
}
type AddingView = ComponentType<AddingPage>;

/**
 * A page of adding a team, on the account's own or the sample one's. Each of them needs a key that may change things, so a phone
 * whose key only reads is asked to sign in again in its place. Somebody else signing in there starts it afresh.
 */
export const withAdding = (View: AddingView) =>
  function WithAdding() {
    const { userId } = useAuth();
    const may = useMayMove();
    if (useDemo((s) => s.on)) return <Sample View={View} />;
    return may ? <Mine key={userId} View={View} /> : <Again />;
  };

/** An id out of a page's address, where anything can stand. */
export const idOf = (said: string | undefined): number | null => (said && /^\d{1,15}$/.test(said) ? Number(said) : null);

const Mine = ({ View }: { View: AddingView }) => <View adding={useLiveAdding({ silent: true })} accounts={loaded(useConnectionsQuery())} />;
function Sample({ View }: { View: AddingView }) {
  const adding = useDemoAdding({ silent: true });
  return <View adding={adding} accounts={ready(adding.connections)} />;
}

/** An iOS from before 17.4 never gets a key that may: its person adds teams on the website. */
function Again() {
  const { c } = useTheme();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16 }}>
      {canSignInToMove() ? (
        <SignInAgain open then={() => {}} />
      ) : (
        <Say title="Add it on the website" say="Adding a team or signing in to ESPN here takes iOS 17.4 or later." door="Open the website" onPress={() => openOnSite(ACCOUNT.href)} />
      )}
    </ScrollView>
  );
}
