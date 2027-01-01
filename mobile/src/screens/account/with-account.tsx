import type { ComponentType } from "react";
import { useDemoAccount, useLiveAccount, type AccountSource } from "@cv/core/desks/account/useTable";
import { useAuth } from "@cv/core/platform/auth";
import { useDemo } from "~/demo";

type AccountView = ComponentType<{ source: AccountSource }>;

/**
 * A page of Account: the account's own settings, or the sample one's while looking around. Signing in again on it as somebody else
 * starts it afresh: what was picked and waited for that was picked by the one before.
 */
export const withAccount = (View: AccountView) =>
  function WithAccount() {
    const { userId } = useAuth();
    return useDemo((s) => s.on) ? <Sample View={View} /> : <Mine key={userId} View={View} />;
  };

const Mine = ({ View }: { View: AccountView }) => <View source={useLiveAccount()} />;
const Sample = ({ View }: { View: AccountView }) => <View source={useDemoAccount()} />;
