import { WEEK_DESK } from "@cv/core/desks/desk/routes";
import { OnSite } from "~/screens/OnSite";

export default function Week() {
  return <OnSite desk={WEEK_DESK} name="Week" say="Your lineup day by day, the matchup and the market. It is on the website for now, and comes to the app next." />;
}
