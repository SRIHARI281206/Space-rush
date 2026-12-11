export type SpaceshipShape = 'delta' | 'swept' | 'twin_prong' | 'diamond' | 'apex';

export interface SpaceshipDefinition {
  id: string;
  name: string;
  description: string;
  cost: number;
  colorHex: number;
  shape: SpaceshipShape;
}

export const SPACESHIP_CATALOG: SpaceshipDefinition[] = [
  {
    id: 'interceptor',
    name: 'Star Interceptor',
    description: 'Standard-issue hyper-lane delta racer.',
    cost: 0,
    colorHex: 0x00e5ff,
    shape: 'delta',
  },
  {
    id: 'crimson_hawk',
    name: 'Crimson Hawk',
    description: 'Swept-wing interceptor with neon crimson trim.',
    cost: 120,
    colorHex: 0xff3d8b,
    shape: 'swept',
  },
  {
    id: 'solar_viper',
    name: 'Solar Viper',
    description: 'Twin-prong racer forged in solar flare alloys.',
    cost: 220,
    colorHex: 0xffbe0b,
    shape: 'twin_prong',
  },
  {
    id: 'emerald_spectre',
    name: 'Emerald Spectre',
    description: 'Stealth diamond hull with emerald plasma core.',
    cost: 350,
    colorHex: 0x00ff88,
    shape: 'diamond',
  },
  {
    id: 'nebula_apex',
    name: 'Nebula Apex',
    description: 'Elite experimental wing from the outer nebula.',
    cost: 500,
    colorHex: 0xc77dff,
    shape: 'apex',
  },
];

export const ECONOMY_CONFIG = {
  RACE_COMPLETION_COINS: 25,
  FIRST_PLACE_BONUS_COINS: 35,
  SECOND_PLACE_BONUS_COINS: 15,
  PERSONAL_BEST_BONUS_COINS: 30,
  MAX_REWARDED_RACE_HISTORY: 50,
} as const;

export type MissionMetric = 'racesCompleted' | 'wins' | 'distance';

export interface DailyMissionTemplate {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  metric: MissionMetric;
}

export const DAILY_MISSION_TEMPLATES: DailyMissionTemplate[] = [
  {
    id: 'daily_3_races',
    title: 'Track Veteran',
    description: 'Complete 3 races',
    target: 3,
    rewardCoins: 60,
    metric: 'racesCompleted',
  },
  {
    id: 'daily_1_win',
    title: 'Apex Victory',
    description: 'Finish 1 race in 1st place',
    target: 1,
    rewardCoins: 50,
    metric: 'wins',
  },
  {
    id: 'daily_32k_dist',
    title: 'Hyper-Lane Voyager',
    description: 'Travel 32,000 total units',
    target: 32000,
    rewardCoins: 70,
    metric: 'distance',
  },
];

export interface DailyMissionState extends DailyMissionTemplate {
  progress: number;
  claimed: boolean;
}

export interface PlayerProfileData {
  playerId: string;
  isGuest: boolean;
  coins: number;
  racesCompleted: number;
  wins: number;
  losses: number;
  bestRaceTimeMs: number;
  totalDistance: number;
  unlockedShips: string[];
  selectedShipId: string;
  dailyMissionDate: string;
  lastMissionResetTimestamp: number;
  missions: DailyMissionState[];
  rewardedRaceIds: string[];
}

export interface RaceRewardInput {
  raceId: string;
  finished: boolean;
  rank: number;
  finishTimeMs: number;
  distance: number;
  isBotMatch: boolean;
}

export interface RaceRewardSummary {
  raceId: string;
  alreadyRewarded: boolean;
  abandoned: boolean;
  completionCoins: number;
  placementCoins: number;
  personalBestCoins: number;
  totalCoinsEarned: number;
  isNewPersonalBest: boolean;
  previousBestTimeMs: number;
  newBestTimeMs: number;
  updatedCoins: number;
  excludedFromHumanLeaderboards: boolean;
}

export function getUtcDateString(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getSpaceshipDefinition(shipId: string): SpaceshipDefinition {
  return (
    SPACESHIP_CATALOG.find((s) => s.id === shipId) ?? SPACESHIP_CATALOG[0]
  );
}

export function createDailyMissions(): DailyMissionState[] {
  return DAILY_MISSION_TEMPLATES.map((t) => ({
    ...t,
    progress: 0,
    claimed: false,
  }));
}

export function createDefaultProfile(
  playerId: string,
  isGuest = true,
  dateStr = getUtcDateString(),
  nowMs = Date.now()
): PlayerProfileData {
  return {
    playerId,
    isGuest,
    coins: 0,
    racesCompleted: 0,
    wins: 0,
    losses: 0,
    bestRaceTimeMs: 0,
    totalDistance: 0,
    unlockedShips: [SPACESHIP_CATALOG[0].id],
    selectedShipId: SPACESHIP_CATALOG[0].id,
    dailyMissionDate: dateStr,
    lastMissionResetTimestamp: nowMs,
    missions: createDailyMissions(),
    rewardedRaceIds: [],
  };
}

/**
 * Resets daily missions only when dateStr advances monotonically (prevents clock-rollback abuse).
 */
export function resetDailyMissionsIfNeeded(
  profile: PlayerProfileData,
  dateStr = getUtcDateString(),
  nowMs = Date.now()
): boolean {
  if (
    dateStr > profile.dailyMissionDate &&
    nowMs >= profile.lastMissionResetTimestamp
  ) {
    profile.dailyMissionDate = dateStr;
    profile.lastMissionResetTimestamp = nowMs;
    profile.missions = createDailyMissions();
    return true;
  }
  return false;
}

export function calculateAndApplyRaceReward(
  profile: PlayerProfileData,
  input: RaceRewardInput,
  dateStr = getUtcDateString(),
  nowMs = Date.now()
): RaceRewardSummary {
  resetDailyMissionsIfNeeded(profile, dateStr, nowMs);

  const prevBest = profile.bestRaceTimeMs;

  if (!input.finished || input.finishTimeMs <= 0) {
    return {
      raceId: input.raceId,
      alreadyRewarded: false,
      abandoned: true,
      completionCoins: 0,
      placementCoins: 0,
      personalBestCoins: 0,
      totalCoinsEarned: 0,
      isNewPersonalBest: false,
      previousBestTimeMs: prevBest,
      newBestTimeMs: prevBest,
      updatedCoins: profile.coins,
      excludedFromHumanLeaderboards: input.isBotMatch,
    };
  }

  if (profile.rewardedRaceIds.includes(input.raceId)) {
    return {
      raceId: input.raceId,
      alreadyRewarded: true,
      abandoned: false,
      completionCoins: 0,
      placementCoins: 0,
      personalBestCoins: 0,
      totalCoinsEarned: 0,
      isNewPersonalBest: false,
      previousBestTimeMs: prevBest,
      newBestTimeMs: prevBest,
      updatedCoins: profile.coins,
      excludedFromHumanLeaderboards: input.isBotMatch,
    };
  }

  const completionCoins = ECONOMY_CONFIG.RACE_COMPLETION_COINS;
  const placementCoins =
    input.rank === 1
      ? ECONOMY_CONFIG.FIRST_PLACE_BONUS_COINS
      : input.rank === 2
        ? ECONOMY_CONFIG.SECOND_PLACE_BONUS_COINS
        : 0;

  const isNewPersonalBest =
    prevBest === 0 || input.finishTimeMs < prevBest;
  const personalBestCoins = isNewPersonalBest
    ? ECONOMY_CONFIG.PERSONAL_BEST_BONUS_COINS
    : 0;

  const totalCoinsEarned = completionCoins + placementCoins + personalBestCoins;

  profile.coins += totalCoinsEarned;
  profile.racesCompleted += 1;
  if (input.rank === 1) {
    profile.wins += 1;
  } else {
    profile.losses += 1;
  }
  if (isNewPersonalBest) {
    profile.bestRaceTimeMs = input.finishTimeMs;
  }
  profile.totalDistance += Math.max(0, Math.round(input.distance));

  profile.rewardedRaceIds.push(input.raceId);
  if (profile.rewardedRaceIds.length > ECONOMY_CONFIG.MAX_REWARDED_RACE_HISTORY) {
    profile.rewardedRaceIds.shift();
  }

  // Update daily mission progress
  for (const m of profile.missions) {
    if (m.metric === 'racesCompleted') {
      m.progress = Math.min(m.target, m.progress + 1);
    } else if (m.metric === 'wins' && input.rank === 1) {
      m.progress = Math.min(m.target, m.progress + 1);
    } else if (m.metric === 'distance') {
      m.progress = Math.min(m.target, m.progress + Math.max(0, Math.round(input.distance)));
    }
  }

  return {
    raceId: input.raceId,
    alreadyRewarded: false,
    abandoned: false,
    completionCoins,
    placementCoins,
    personalBestCoins,
    totalCoinsEarned,
    isNewPersonalBest,
    previousBestTimeMs: prevBest,
    newBestTimeMs: profile.bestRaceTimeMs,
    updatedCoins: profile.coins,
    excludedFromHumanLeaderboards: input.isBotMatch,
  };
}

export function purchaseSpaceship(
  profile: PlayerProfileData,
  shipId: string
): { ok: boolean; reason?: string } {
  const ship = SPACESHIP_CATALOG.find((s) => s.id === shipId);
  if (!ship) {
    return { ok: false, reason: 'Spaceship not found.' };
  }
  if (profile.unlockedShips.includes(shipId)) {
    return { ok: false, reason: 'Spaceship is already unlocked.' };
  }
  if (profile.coins < ship.cost) {
    return {
      ok: false,
      reason: `Need ${ship.cost - profile.coins} more coins.`,
    };
  }

  profile.coins -= ship.cost;
  profile.unlockedShips.push(shipId);
  profile.selectedShipId = shipId;
  return { ok: true };
}

export function selectSpaceship(
  profile: PlayerProfileData,
  shipId: string
): { ok: boolean; reason?: string } {
  if (!profile.unlockedShips.includes(shipId)) {
    return { ok: false, reason: 'Spaceship is locked.' };
  }
  profile.selectedShipId = shipId;
  return { ok: true };
}

export function claimDailyMission(
  profile: PlayerProfileData,
  missionId: string,
  dateStr = getUtcDateString(),
  nowMs = Date.now()
): { ok: boolean; coinsAwarded: number; reason?: string } {
  resetDailyMissionsIfNeeded(profile, dateStr, nowMs);

  const mission = profile.missions.find((m) => m.id === missionId);
  if (!mission) {
    return { ok: false, coinsAwarded: 0, reason: 'Mission not found.' };
  }
  if (mission.claimed) {
    return { ok: false, coinsAwarded: 0, reason: 'Mission already claimed.' };
  }
  if (mission.progress < mission.target) {
    return { ok: false, coinsAwarded: 0, reason: 'Mission not completed yet.' };
  }

  mission.claimed = true;
  profile.coins += mission.rewardCoins;
  return { ok: true, coinsAwarded: mission.rewardCoins };
}
