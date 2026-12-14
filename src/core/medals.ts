// The Hall of Fallen Foes' medals: our own rules, not the app's (Mark, 2026-12-13: "medals can be custom and ranked
// based on set rules, no need for Nintendo here"). A foe's class comes from the game's own name for its time trial;
// each class has its own times for Bronze, Silver, Gold and Master; a best time at or under a tier's time earns it.
// Change the times here, in one place, if the community settles on others.

export type Medal = "Bronze" | "Silver" | "Gold" | "Master";
export type FoeClass = "foe" | "miniboss" | "boss" | "final" | "trial";

/** Seconds at or under which each medal is earned, by class (ours: a little room at Bronze, a real feat at Master). */
export const MEDAL_TIMES: Record<FoeClass, Record<Medal, number>> = {
  foe: { Bronze: 90, Silver: 60, Gold: 40, Master: 25 },
  miniboss: { Bronze: 120, Silver: 90, Gold: 60, Master: 40 },
  boss: { Bronze: 240, Silver: 180, Gold: 120, Master: 80 },
  final: { Bronze: 360, Silver: 270, Gold: 180, Master: 120 },
  trial: { Bronze: 1200, Silver: 900, Gold: 720, Master: 540 },
};

const ORDER: Medal[] = ["Master", "Gold", "Silver", "Bronze"];

/** A time trial's class, from its key in the save (DreamWorld_TimeTrial.<key>, or a boss rush's best time). */
export function foeClass(key: string): FoeClass {
  if (/BossRush|Bossrush/.test(key)) return "trial";
  if (/DungeonBoss_(Ganon|Ganondorf)$/.test(key)) return "final";
  if (/DungeonBoss_|EnemyTeam_Twinrova/.test(key)) return "boss";
  if (/MiddleBoss_|DeadHand/.test(key)) return "miniboss";
  return "foe";
}

/** The best medal a time earns (seconds), or null for none (or no time). */
export function medalFor(key: string, seconds: number | null): Medal | null {
  if (seconds === null || !(seconds > 0)) return null;
  const times = MEDAL_TIMES[foeClass(key)];
  return ORDER.find((m) => seconds <= times[m]) ?? null;
}
