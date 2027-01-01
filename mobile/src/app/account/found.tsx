import { useLocalSearchParams } from "expo-router";
import { FoundScreen } from "~/screens/account/add/Found";
import { idOf, withAdding } from "~/screens/account/add/with-adding";

export default withAdding(function Found(page) {
  return <FoundScreen {...page} connection={idOf(useLocalSearchParams<{ connection?: string }>().connection)} />;
});
