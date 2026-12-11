import {
  JUMP_COOLDOWN_MS,
  JUMP_DURATION_MS,
  LANE,
  LANE_SWITCH_SPEED,
  RACE_DISTANCE,
  ROLL_COOLDOWN_MS,
  ROLL_DURATION_MS,
  type Lane,
} from './constants.js';
import type { LaneDirection, PlayerData } from './types.js';

export type AbilityPlayer = Pick<
  PlayerData,
  | 'finished'
  | 'isJumping'
  | 'jumpStartTime'
  | 'jumpCooldownUntil'
  | 'isRolling'
  | 'rollStartTime'
  | 'rollCooldownUntil'
>;

export function tryActivateJump(player: AbilityPlayer, nowMs: number): boolean {
  if (player.finished || player.isJumping || nowMs < player.jumpCooldownUntil) {
    return false;
  }
  player.isJumping = true;
  player.jumpStartTime = nowMs;
  player.jumpCooldownUntil = nowMs + JUMP_COOLDOWN_MS;
  return true;
}

export function tryActivateRoll(player: AbilityPlayer, nowMs: number): boolean {
  if (player.finished || player.isRolling || nowMs < player.rollCooldownUntil) {
    return false;
  }
  player.isRolling = true;
  player.rollStartTime = nowMs;
  player.rollCooldownUntil = nowMs + ROLL_COOLDOWN_MS;
  return true;
}

export function updatePlayerAbilities(player: AbilityPlayer, nowMs: number): void {
  if (player.isJumping && nowMs - player.jumpStartTime >= JUMP_DURATION_MS) {
    player.isJumping = false;
  }
  if (player.isRolling && nowMs - player.rollStartTime >= ROLL_DURATION_MS) {
    player.isRolling = false;
  }
}

export type MovablePlayer = Pick<
  PlayerData,
  'lane' | 'lanePosition' | 'distance' | 'speed' | 'finished' | 'finishTimeMs'
>;

/**
 * Validates and applies a discrete lane change (-1 left, +1 right), clamping to [0, 2].
 * Returns true if the target lane actually changed.
 */
export function applyLaneChange(
  player: Pick<PlayerData, 'lane'>,
  direction: LaneDirection
): boolean {
  if (direction !== -1 && direction !== 1) {
    return false;
  }
  const next = player.lane + direction;
  if (next < LANE.LEFT || next > LANE.RIGHT) {
    return false;
  }
  player.lane = next as Lane;
  return true;
}

/**
 * Advances a player's forward distance and smooth lane interpolation using delta time (seconds).
 * Designed to be deterministic and shared between local simulation and server-authoritative ticks.
 */
export function stepPlayerMovement(
  player: MovablePlayer,
  dtSeconds: number,
  raceElapsedMs: number,
  totalDistance = RACE_DISTANCE
): void {
  if (dtSeconds <= 0) return;

  // Smoothly interpolate visual/logical lanePosition toward target discrete lane
  const laneDiff = player.lane - player.lanePosition;
  if (Math.abs(laneDiff) > 0.0001) {
    const maxStep = LANE_SWITCH_SPEED * dtSeconds;
    if (Math.abs(laneDiff) <= maxStep) {
      player.lanePosition = player.lane;
    } else {
      player.lanePosition += Math.sign(laneDiff) * maxStep;
    }
  } else {
    player.lanePosition = player.lane;
  }

  if (player.finished) {
    return;
  }

  player.distance = Math.min(totalDistance, player.distance + player.speed * dtSeconds);

  if (player.distance >= totalDistance) {
    player.distance = totalDistance;
    player.finished = true;
    player.finishTimeMs = Math.round(raceElapsedMs);
  }
}

/**
 * Computes 1-based ranks for a list of players based on finishTimeMs (for finished)
 * or descending distance (for active racers).
 */
export function computeRanks<
  T extends Pick<PlayerData, 'id' | 'distance' | 'finished' | 'finishTimeMs' | 'rank'>,
>(players: T[]): void {
  const sorted = [...players].sort((a, b) => {
    if (a.finished && b.finished) {
      return a.finishTimeMs - b.finishTimeMs;
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });

  sorted.forEach((p, idx) => {
    p.rank = idx + 1;
  });
}
