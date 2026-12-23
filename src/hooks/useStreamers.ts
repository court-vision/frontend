// Query keys: the free-agent searches of a team, read again after a roster write.
export const streamersKeys = {
  all: ["streamers"] as const,
  /** Every search for one team — the prefix to invalidate after a roster write. */
  team: (teamId: number) => [...streamersKeys.all, "find", teamId] as const,
};
