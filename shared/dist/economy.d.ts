export type SpaceshipShape = 'delta' | 'swept' | 'twin_prong' | 'diamond' | 'apex';
export interface SpaceshipDefinition {
    id: string;
    name: string;
    description: string;
    cost: number;
    colorHex: number;
    shape: SpaceshipShape;
}
export declare const SPACESHIP_CATALOG: SpaceshipDefinition[];
export declare const ECONOMY_CONFIG: {
    readonly RACE_COMPLETION_COINS: 25;
    readonly FIRST_PLACE_BONUS_COINS: 35;
    readonly SECOND_PLACE_BONUS_COINS: 15;
    readonly PERSONAL_BEST_BONUS_COINS: 30;
    readonly MAX_REWARDED_RACE_HISTORY: 50;
};
export type MissionMetric = 'racesCompleted' | 'wins' | 'distance';
export interface DailyMissionTemplate {
    id: string;
    title: string;
    description: string;
    target: number;
    rewardCoins: number;
    metric: MissionMetric;
}
export declare const DAILY_MISSION_TEMPLATES: DailyMissionTemplate[];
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
export declare function getUtcDateString(nowMs?: number): string;
export declare function getSpaceshipDefinition(shipId: string): SpaceshipDefinition;
export declare function createDailyMissions(): DailyMissionState[];
export declare function createDefaultProfile(playerId: string, isGuest?: boolean, dateStr?: string, nowMs?: number): PlayerProfileData;
/**
 * Resets daily missions only when dateStr advances monotonically (prevents clock-rollback abuse).
 */
export declare function resetDailyMissionsIfNeeded(profile: PlayerProfileData, dateStr?: string, nowMs?: number): boolean;
export declare function calculateAndApplyRaceReward(profile: PlayerProfileData, input: RaceRewardInput, dateStr?: string, nowMs?: number): RaceRewardSummary;
export declare function purchaseSpaceship(profile: PlayerProfileData, shipId: string): {
    ok: boolean;
    reason?: string;
};
export declare function selectSpaceship(profile: PlayerProfileData, shipId: string): {
    ok: boolean;
    reason?: string;
};
export declare function claimDailyMission(profile: PlayerProfileData, missionId: string, dateStr?: string, nowMs?: number): {
    ok: boolean;
    coinsAwarded: number;
    reason?: string;
};
