import type { ComponentType } from "react";
import { useDemoAccount, useLiveAccount, type AccountSource } from "@cv/core/desks/account/useTable";
import { useDemo } from "~/demo";

type AccountView = ComponentType<{ source: AccountSource }>;

/** A page of Account: the account's own settings, or the sample one's while looking around. */
export const withAccount = (View: AccountView) =>
  function WithAccount() {
    return useDemo((s) => s.on) ? <Sample View={View} /> : <Mine View={View} />;
  };

const Mine = ({ View }: { View: AccountView }) => <View source={useLiveAccount()} />;
const Sample = ({ View }: { View: AccountView }) => <View source={useDemoAccount()} />;
