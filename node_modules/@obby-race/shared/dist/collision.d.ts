import type { ObstacleData, PlayerData } from './types.js';
export type CollidablePlayer = Pick<PlayerData, 'distance' | 'lanePosition' | 'finished' | 'isJumping' | 'isRolling' | 'recoveryUntil' | 'lastHitTime' | 'lastHitObstacleId'>;
/**
 * Returns 0 (fully open) to 1 (fully closed) for a MOVING_GATE at raceElapsedMs.
 */
export declare function getMovingGateClosedRatio(obstacle: ObstacleData, raceElapsedMs: number): number;
export declare function isObstacleHazardousAtTime(obstacle: ObstacleData, raceElapsedMs: number): boolean;
export declare function doesPlayerEvadeObstacle(player: Pick<PlayerData, 'isJumping' | 'isRolling'>, obstacle: ObstacleData): boolean;
/**
 * Computes effective forward speed, smoothly restoring from knockback slowdown
 * over KNOCKBACK_RECOVERY_MS.
 */
export declare function getEffectiveSpeed(baseSpeed: number, player: Pick<PlayerData, 'recoveryUntil' | 'lastHitTime'>, raceElapsedMs: number): number;
/**
 * Checks swept forward collision against all active obstacles in the player's lane.
 * Applies knockback and recovery penalty once per obstacle ID.
 */
export declare function evaluatePlayerCollisions(player: CollidablePlayer, prevDistance: number, obstacles: ObstacleData[], hitObstacleIds: Set<string>, raceElapsedMs: number): ObstacleData | null;
