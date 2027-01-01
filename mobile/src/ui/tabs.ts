import { AI_DESK, HOME_DESK, SCOUT_DESK, TEAM_DESK, WEEK_DESK } from "@cv/core/desks/desk/routes";

/** The app's tabs: the desks used on a phone. Names and addresses are the website's, so its links open here. */
export const TABS = [
  { name: "home", href: HOME_DESK, label: "Home", sf: "square.grid.2x2", md: "grid_view" },
  { name: "week", href: WEEK_DESK, label: "Week", sf: "calendar", md: "calendar_today" },
  { name: "team", href: TEAM_DESK, label: "Team", sf: "person", md: "person" },
  { name: "scout", href: SCOUT_DESK, label: "Scout", sf: "chart.bar", md: "bar_chart" },
  { name: "ai", href: AI_DESK, label: "Dime", sf: "bubble.left", md: "chat_bubble" },
] as const;
