import { Redirect } from "expo-router";

/** An address the app has no screen for, such as the sign-in's own opened a second time. */
export default function NotFound() {
  return <Redirect href="/" />;
}
