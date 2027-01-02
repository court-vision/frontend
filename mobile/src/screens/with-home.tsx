import type { ComponentType } from "react";
import { SPORTS } from "@cv/core/lib/sports";
import { useDemoHome, useLiveHome, type HomeModel } from "@cv/core/desks/home/model";
import { useDemo } from "~/demo";

type HomeView<P> = ComponentType<P & { model: HomeModel }>;
interface Drawn<P> {
  View: HomeView<P>;
  props: P;
}

/** A screen drawn from Home's model: the account's teams, or the sample ones while looking around. */
export const withHome = <P extends object = object>(View: HomeView<P>) =>
  function WithHome(props: P) {
    return useDemo((s) => s.on) ? <Sample View={View} props={props} /> : <Mine View={View} props={props} />;
  };

const Mine = <P,>({ View, props }: Drawn<P>) => <View {...props} model={useLiveHome()} />;
const Sample = <P,>({ View, props }: Drawn<P>) => <View {...props} model={useDemoHome(SPORTS.nba.key)} />;
