import { APP_ID } from "@cv/core/lib/app-sign-in";

/**
 * Which app this website is of. Apple reads it when the app is installed, and from then on iOS hands the end of a sign-in
 * (APP_LINK) to that app and no other. `webcredentials` is the part that a sign-in sheet goes by. There is no `applinks`,
 * which would open the website's pages in the app.
 */
export const dynamic = "force-static";

export function GET() {
  return Response.json({ webcredentials: { apps: [APP_ID] } });
}
