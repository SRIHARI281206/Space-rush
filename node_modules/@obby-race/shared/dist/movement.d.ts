import type { LaneDirection, PlayerData } from './types.js';
export type AbilityPlayer = Pick<PlayerData, 'finished' | 'isJumping' | 'jumpStartTime' | 'jumpCooldownUntil' | 'isRolling' | 'rollStartTime' | 'rollCooldownUntil'>;
export declare function tryActivateJump(player: AbilityPlayer, nowMs: number): boolean;
export declare function tryActivateRoll(player: AbilityPlayer, nowMs: number): boolean;
export declare function updatePlayerAbilities(player: AbilityPlayer, nowMs: number): void;
export type MovablePlayer = Pick<PlayerData, 'lane' | 'lanePosition' | 'distance' | 'speed' | 'finished' | 'finishTimeMs'>;
/**
 * Validates and applies a discrete lane change (-1 left, +1 right), clamping to [0, 2].
 * Returns true if the target lane actually changed.
 */
export declare function applyLaneChange(player: Pick<PlayerData, 'lane'>, direction: LaneDirection): boolean;
/**
 * Advances a player's forward distance and smooth lane interpolation using delta time (seconds).
 * Designed to be deterministic and shared between local simulation and server-authoritative ticks.
 */
export declare function stepPlayerMovement(player: MovablePlayer, dtSeconds: number, raceElapsedMs: number, totalDistance?: number): void;
/**
 * Computes 1-based ranks for a list of players based on finishTimeMs (for finished)
 * or descending distance (for active racers).
 */
export declare function computeRanks<T extends Pick<PlayerData, 'id' | 'distance' | 'finished' | 'finishTimeMs' | 'rank'>>(players: T[]): void;
