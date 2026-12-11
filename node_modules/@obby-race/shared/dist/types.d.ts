import type { BotDifficulty, Lane } from './constants.js';
import type { RaceRewardSummary } from './economy.js';
export type GameMode = 'solo' | 'local' | 'online';
export type RacePhase = 'waiting' | 'countdown' | 'racing' | 'finished';
export type LaneDirection = -1 | 1;
export type AbilityType = 'jump' | 'roll' | 'attack';
export interface ProjectileData {
    id: string;
    ownerId: string;
    lane: Lane;
    distance: number;
    speed: number;
    colorHex: number;
    createdAt: number;
    expiresAt: number;
    active: boolean;
}
export type ObstacleType = 'LOW_BARRIER' | 'OVERHEAD_LASER' | 'ASTEROID' | 'TRACK_GAP' | 'MOVING_GATE';
export interface ObstacleData {
    id: string;
    type: ObstacleType;
    lane: Lane;
    distance: number;
    length: number;
    widthLanes: number;
    active: boolean;
    timingPeriodMs?: number;
    timingPhaseOffsetMs?: number;
}
export interface PlayerData {
    id: string;
    slotIndex: 0 | 1;
    name: string;
    isBot: boolean;
    isLocal: boolean;
    connected: boolean;
    lane: Lane;
    lanePosition: number;
    distance: number;
    speed: number;
    finished: boolean;
    finishTimeMs: number;
    rank: number;
    colorHex: number;
    shipId?: string;
    isJumping: boolean;
    jumpStartTime: number;
    jumpCooldownUntil: number;
    isRolling: boolean;
    rollStartTime: number;
    rollCooldownUntil: number;
    recoveryUntil: number;
    lastHitTime: number;
    lastHitObstacleId: string;
    attackCooldownUntil: number;
    lastAttackTime: number;
    lastAttackerHitTime: number;
}
export interface LaneChangeInput {
    type: 'lane_change';
    direction: LaneDirection;
    seq: number;
    timestamp: number;
}
export interface AbilityInput {
    type: AbilityType;
    seq: number;
    timestamp: number;
}
export type ClientInputMessage = LaneChangeInput | AbilityInput;
export interface MatchmakingStatusPayload {
    status: 'searching' | 'opponent_found' | 'bot_fallback' | 'ready';
    elapsedMs: number;
    timeoutMs: number;
    roomId?: string;
    isBotMatch: boolean;
    botDifficulty?: BotDifficulty;
}
export interface RaceResult {
    raceId?: string;
    mode: GameMode;
    seed: number;
    isBotMatch: boolean;
    isGenuineHumanMatch: boolean;
    winnerId: string;
    players: PlayerData[];
    durationMs: number;
    serverRewardsByPlayerId?: Record<string, RaceRewardSummary>;
}
