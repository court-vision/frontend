import type { ComponentType } from "react";
import { SPORTS } from "@cv/core/lib/sports";
import { useDemoHome, useLiveHome, type HomeModel } from "@cv/core/desks/home/model";
import { useDemo } from "~/demo";

type HomeView = ComponentType<{ model: HomeModel }>;

/** A screen drawn from Home's model: the account's teams, or the sample ones while looking around. */
export const withHome = (View: HomeView) =>
  function WithHome() {
    return useDemo((s) => s.on) ? <Sample View={View} /> : <Mine View={View} />;
  };

const Mine = ({ View }: { View: HomeView }) => <View model={useLiveHome()} />;
const Sample = ({ View }: { View: HomeView }) => <View model={useDemoHome(SPORTS.nba.key)} />;
