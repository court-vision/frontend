import { AI_DESK } from "@cv/core/desks/desk/routes";
import { OnSite } from "~/screens/OnSite";

export default function Dime() {
  return <OnSite desk={AI_DESK} name="Dime" say="Ask Dime about your teams. It is on the website for now, and comes to the app after the Week desk." />;
}
