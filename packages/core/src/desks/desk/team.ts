/** A team as the bar's switcher shows it. */
export interface DeskTeam {
  id: number;
  name: string;
  /** "ESPN · PTS" */
  tag: string;
  /** Something the team's account needs ("ESPN rejected the cookies"); shown as a dot. */
  warn?: string | null;
}
