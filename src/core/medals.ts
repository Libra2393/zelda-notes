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

/** The app's own times for each trial (Muse's cross-check of Game8, GameWith, IGN and players' recorded runs,
 *  2026-12-24/25): Mark chose them over ours (Dec 24: "The stricter times are better because the game isn't that
 *  hard"). Bronze, Silver, Gold, Master in seconds. Where Game8 disagreed with everyone else (Iron Knuckle, Dark
 *  Link) the agreed numbers are used. A key not listed keeps its class's times above. */
export const FOE_TIMES: Readonly<Record<string, readonly [number, number, number, number]>> = {
  // (two Stalfos trials: Forest Temple 60/45/30/15, Shadow Temple 90/60/45/30; Mark's recorded Shadow Temple rematch
  //  moved Enemy_Stalfos, Dec 26, so _Weak is the Forest one)
  Enemy_Stalfos_Weak: [60, 45, 30, 15],
  Enemy_Stalfos: [90, 60, 45, 30],
  Enemy_Wolfos: [60, 40, 20, 10],
  Enemy_Wolfos_White: [60, 40, 20, 10],
  Enemy_Dinolfos: [60, 45, 30, 15],
  Enemy_IronKnuckle_Silver: [60, 45, 30, 20],
  Enemy_DeadHand: [60, 45, 30, 15],
  Enemy_MiddleBoss_Lizalfos: [60, 45, 30, 15],
  Enemy_MiddleBoss_Poe_Meg: [60, 45, 30, 15],
  Enemy_MiddleBoss_FlareDancer: [120, 90, 60, 45],
  Enemy_MiddleBoss_DarkLink: [90, 60, 45, 30],
  Enemy_MiddleBoss_BigOcto: [90, 60, 40, 20],
  Enemy_MiddleBoss_GerudoThief: [60, 40, 20, 10],
  Enemy_MiddleBoss_IronKnuckle_Nabooru: [60, 45, 30, 20],
  EnemyTeam_IronKnuckle: [60, 45, 30, 20],
  Enemy_DungeonBoss_Gohma: [90, 60, 40, 20],
  Enemy_DungeonBoss_Dodongo: [90, 60, 40, 20],
  Enemy_DungeonBoss_Barinade: [150, 120, 90, 60],
  Enemy_DungeonBoss_PhantomGanon: [180, 150, 120, 100],
  Enemy_DungeonBoss_Volvagia: [210, 180, 150, 105],
  Enemy_DungeonBoss_Morpha: [180, 120, 80, 40],
  Enemy_DungeonBoss_BongoBongo: [120, 90, 60, 45],
  EnemyTeam_Twinrova: [360, 300, 270, 240],
  Enemy_DungeonBoss_Ganondorf: [240, 210, 180, 150],
  Enemy_DungeonBoss_Ganon: [360, 270, 210, 150],
  // (the boss rushes: the child era's three bosses keep their best time in _01, proven by Mark's recorded rush,
  //  Dec 26. The adult era's in _02 and the whole gauntlet in the unsuffixed one are ASSUMED, not yet recorded)
  DreamWorld_BossrushBestTime_01: [240, 210, 180, 150],
  DreamWorld_BossrushBestTime_02: [960, 840, 720, 600],
  DreamWorld_BossRushBestTime: [1800, 1500, 1200, 900],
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
  const own = FOE_TIMES[key];
  const times = own ? { Bronze: own[0], Silver: own[1], Gold: own[2], Master: own[3] } : MEDAL_TIMES[foeClass(key)];
  return ORDER.find((m) => seconds <= times[m]) ?? null;
}

/** The Hall of Fallen Foes' time trials, by the game's own keys (DreamWorld_TimeTrial.<key>; Muse's flag census,
 *  Dec 21). Names only: every time is read from the player's save. */
export const TIME_TRIALS: readonly string[] = [
  "Enemy_Stalfos_Weak", "Enemy_Stalfos", "Enemy_Wolfos", "Enemy_Wolfos_White", "Enemy_Dinolfos", "Enemy_IronKnuckle_Silver",
  "Enemy_DeadHand", "Enemy_MiddleBoss_Lizalfos", "Enemy_MiddleBoss_Poe_Meg", "Enemy_MiddleBoss_FlareDancer",
  "Enemy_MiddleBoss_DarkLink", "Enemy_MiddleBoss_BigOcto", "Enemy_MiddleBoss_GerudoThief",
  "Enemy_MiddleBoss_IronKnuckle_Nabooru", "EnemyTeam_IronKnuckle",
  "Enemy_DungeonBoss_Gohma", "Enemy_DungeonBoss_Dodongo", "Enemy_DungeonBoss_Barinade", "Enemy_DungeonBoss_PhantomGanon",
  "Enemy_DungeonBoss_Volvagia", "Enemy_DungeonBoss_Morpha", "Enemy_DungeonBoss_BongoBongo", "EnemyTeam_Twinrova",
  "Enemy_DungeonBoss_Ganondorf", "Enemy_DungeonBoss_Ganon",
];

/** The boss rushes' best times (the suffixed ones spell it "Bossrush", as the save does). */
export const BOSS_RUSHES: readonly string[] = ["DreamWorld_BossrushBestTime_01", "DreamWorld_BossrushBestTime_02", "DreamWorld_BossRushBestTime"];

/** Each boss rush's own "has a recorded time" flag, by its best time's key. */
const RUSH_RECORDED: Readonly<Record<string, string>> = {
  DreamWorld_BossrushBestTime_01: "DreamBossStage_HaveRecordedTime_BossRush_01",
  DreamWorld_BossrushBestTime_02: "DreamBossStage_HaveRecordedTime_BossRush_02",
  DreamWorld_BossRushBestTime: "DreamBossStage_HaveRecordedTime_BossRush",
};

/** The save keeps these times in frames, 60 a second: Mark's Shadow Temple Stalfos rematch kept 4421 frames for the
 *  fight's own timer of 1:13.68 (Dec 26). */
export const FRAMES_PER_SECOND = 60;

/** A trial's name for the screen, from its key: "Enemy_MiddleBoss_IronKnuckle_Nabooru" → "Iron Knuckle Nabooru". */
export function trialName(key: string): string {
  if (/BossRush|Bossrush/.test(key)) {
    const n = key.match(/_(\d+)$/);
    return n?.[1] === "01" ? "Boss Rush: child era" : n?.[1] === "02" ? "Boss Rush: adult era" : "Boss Rush: all";
  }
  return key.replace(/^Enemy(Team)?_/, "").replace(/^(DungeonBoss|MiddleBoss)_/, "").split("_")
    .map((w) => w.replace(/([a-z])([A-Z])/g, "$1 $2")).join(" ");
}

export interface TrialTime { key: string; name: string; frames: number | null; seconds: number | null; medal: Medal | null; read: boolean }

/** One trial's best time from the save: null frames when none is recorded (the save keeps 0, or for a boss rush its
 *  time limit, until there is one); read false when this Longshot can't read float flags. */
export function trialTime(key: string, float: ((name: string) => number | null) | undefined,
  flag: (name: string) => number | null): TrialTime {
  const rush = /BossRush|Bossrush/.test(key);
  const best = float?.(rush ? key : `DreamWorld_TimeTrial.${key}.BestTimeFrame`) ?? null;
  const name = trialName(key);
  if (best === null) return { key, name, frames: null, seconds: null, medal: null, read: false };
  const recorded = rush ? (flag(RUSH_RECORDED[key]) ?? 0) > 0 && best > 0 && best !== (float?.("DreamWorld_BossRushTimeLimit") ?? NaN)
    : (flag(`DreamWorld_TimeTrial.${key}.HaveRecordedTime`) ?? 0) > 0 && best > 0;
  if (!recorded) return { key, name, frames: null, seconds: null, medal: null, read: true };
  const seconds = best / FRAMES_PER_SECOND;
  return { key, name, frames: best, seconds, medal: medalFor(key, seconds), read: true };
}

/** A time as m:ss.cc. */
export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}
