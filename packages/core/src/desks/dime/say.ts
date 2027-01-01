/** What the Dime desk says, on the website and in the app. */

/** What a failed answer's code means to the user, where the server's own message isn't enough. */
export const OUTCOME_COPY: Record<string, string> = {
  AI_TIMEOUT: "Dime took too long and stopped. Try a narrower question.",
  AI_DECLINED: "Dime couldn't help with that one.",
  AI_INCOMPLETE: "The answer was cut off. Try a narrower question.",
  AI_BUSY: "Dime is busy. Try again in a minute.",
};
export const UNFINISHED = "This answer didn't finish.";

/** What every waiting ask says it will spend. */
export const ASK_SPEND = "Runs one Dime turn on the check-ins budget.";

/** What the user presses under an ask's move. Dime names the first in chat, as the backend tells it (services/dime/asks.py). */
export const LET_DIME_SEND = "Let Dime send it";
export const TAKE_BACK = "Take it back";

/** A path inside the app. Anything else the server should never have sent is shown without a link. */
export const APP_PATH = /^\/(?!\/)[^\s\\]*$/;
