import { useLocalSearchParams } from "expo-router";
import { EspnScreen } from "~/screens/account/add/Espn";
import { idOf, withAdding } from "~/screens/account/add/with-adding";

export default withAdding(function Espn(page) {
  return <EspnScreen {...page} team={idOf(useLocalSearchParams<{ team?: string }>().team)} />;
});
