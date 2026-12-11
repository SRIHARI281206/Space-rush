import {
  KNOCKBACK_DISTANCE,
  KNOCKBACK_RECOVERY_MS,
  KNOCKBACK_SPEED_MULTIPLIER,
  MOVING_GATE_PERIOD_MS,
} from './constants.js';
import type { ObstacleData, PlayerData } from './types.js';

export type CollidablePlayer = Pick<
  PlayerData,
  | 'distance'
  | 'lanePosition'
  | 'finished'
  | 'isJumping'
  | 'isRolling'
  | 'recoveryUntil'
  | 'lastHitTime'
  | 'lastHitObstacleId'
>;

const SHIP_HALF_LENGTH = 22;

/**
 * Returns 0 (fully open) to 1 (fully closed) for a MOVING_GATE at raceElapsedMs.
 */
export function getMovingGateClosedRatio(
  obstacle: ObstacleData,
  raceElapsedMs: number
): number {
  const period = obstacle.timingPeriodMs ?? MOVING_GATE_PERIOD_MS;
  const offset = obstacle.timingPhaseOffsetMs ?? 0;
  const phase = ((raceElapsedMs + offset) % period) / period;
  // Smooth cosine wave: 1 = closed, 0 = open
  return 0.5 + 0.5 * Math.cos(phase * Math.PI * 2);
}

export function isObstacleHazardousAtTime(
  obstacle: ObstacleData,
  raceElapsedMs: number
): boolean {
  if (!obstacle.active) return false;
  if (obstacle.type === 'MOVING_GATE') {
    return getMovingGateClosedRatio(obstacle, raceElapsedMs) > 0.45;
  }
  return true;
}

export function doesPlayerEvadeObstacle(
  player: Pick<PlayerData, 'isJumping' | 'isRolling'>,
  obstacle: ObstacleData
): boolean {
  switch (obstacle.type) {
    case 'LOW_BARRIER':
      return player.isJumping;
    case 'OVERHEAD_LASER':
      return player.isRolling;
    case 'TRACK_GAP':
      return player.isJumping;
    case 'ASTEROID':
    case 'MOVING_GATE':
      return false;
  }
}

/**
 * Computes effective forward speed, smoothly restoring from knockback slowdown
 * over KNOCKBACK_RECOVERY_MS.
 */
export function getEffectiveSpeed(
  baseSpeed: number,
  player: Pick<PlayerData, 'recoveryUntil' | 'lastHitTime'>,
  raceElapsedMs: number
): number {
  if (raceElapsedMs >= player.recoveryUntil || player.recoveryUntil <= player.lastHitTime) {
    return baseSpeed;
  }
  const progress = Math.max(
    0,
    Math.min(1, (raceElapsedMs - player.lastHitTime) / KNOCKBACK_RECOVERY_MS)
  );
  const mult =
    KNOCKBACK_SPEED_MULTIPLIER + (1 - KNOCKBACK_SPEED_MULTIPLIER) * progress;
  return baseSpeed * mult;
}

/**
 * Checks swept forward collision against all active obstacles in the player's lane.
 * Applies knockback and recovery penalty once per obstacle ID.
 */
export function evaluatePlayerCollisions(
  player: CollidablePlayer,
  prevDistance: number,
  obstacles: ObstacleData[],
  hitObstacleIds: Set<string>,
  raceElapsedMs: number
): ObstacleData | null {
  if (player.finished || raceElapsedMs < player.recoveryUntil) {
    return null;
  }

  const sweepMin = Math.min(prevDistance, player.distance) - SHIP_HALF_LENGTH;
  const sweepMax = Math.max(prevDistance, player.distance) + SHIP_HALF_LENGTH;

  for (const obs of obstacles) {
    if (!obs.active || hitObstacleIds.has(obs.id)) continue;

    const obsMin = obs.distance - obs.length * 0.5;
    const obsMax = obs.distance + obs.length * 0.5;
    if (sweepMax < obsMin || sweepMin > obsMax) continue;

    if (Math.abs(player.lanePosition - obs.lane) >= obs.widthLanes) continue;
    if (!isObstacleHazardousAtTime(obs, raceElapsedMs)) continue;
    if (doesPlayerEvadeObstacle(player, obs)) continue;

    // Collision confirmed: apply controlled knockback + recovery window
    hitObstacleIds.add(obs.id);
    player.distance = Math.max(0, player.distance - KNOCKBACK_DISTANCE);
    player.recoveryUntil = raceElapsedMs + KNOCKBACK_RECOVERY_MS;
    player.lastHitTime = raceElapsedMs;
    player.lastHitObstacleId = obs.id;
    return obs;
  }

  return null;
}
