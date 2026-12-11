import {
  ATTACK_COOLDOWN_MS,
  JUMP_EVADES_PROJECTILE,
  PROJECTILE_KNOCKBACK_DISTANCE,
  PROJECTILE_LENGTH,
  PROJECTILE_LIFETIME_MS,
  PROJECTILE_RECOVERY_MS,
  PROJECTILE_SPEED,
  PROJECTILE_WIDTH_LANES,
  ROLL_EVADES_PROJECTILE,
} from './constants.js';
import type { PlayerData, ProjectileData } from './types.js';

export type CombatPlayer = Pick<
  PlayerData,
  | 'id'
  | 'lane'
  | 'lanePosition'
  | 'distance'
  | 'finished'
  | 'colorHex'
  | 'isJumping'
  | 'isRolling'
  | 'recoveryUntil'
  | 'lastHitTime'
  | 'lastHitObstacleId'
  | 'attackCooldownUntil'
  | 'lastAttackTime'
  | 'lastAttackerHitTime'
>;

export function tryActivateAttack(
  player: Pick<CombatPlayer, 'finished' | 'attackCooldownUntil' | 'lastAttackTime'>,
  raceElapsedMs: number
): boolean {
  if (player.finished || raceElapsedMs < player.attackCooldownUntil) {
    return false;
  }
  player.attackCooldownUntil = raceElapsedMs + ATTACK_COOLDOWN_MS;
  player.lastAttackTime = raceElapsedMs;
  return true;
}

export function createProjectile(
  owner: Pick<CombatPlayer, 'id' | 'lane' | 'distance' | 'colorHex'>,
  raceElapsedMs: number,
  seq: number
): ProjectileData {
  return {
    id: `proj_${owner.id}_${seq}_${Math.round(raceElapsedMs)}`,
    ownerId: owner.id,
    lane: owner.lane,
    distance: owner.distance + 45,
    speed: PROJECTILE_SPEED,
    colorHex: owner.colorHex,
    createdAt: raceElapsedMs,
    expiresAt: raceElapsedMs + PROJECTILE_LIFETIME_MS,
    active: true,
  };
}

export interface ProjectileHitEvent {
  projectileId: string;
  attackerId: string;
  targetId: string;
}

/**
 * Advances active projectiles, expires them past lifetime or track end,
 * and checks logical-coordinate collisions against opposing players.
 */
export function stepProjectilesAndCollisions(
  projectiles: ProjectileData[],
  players: CombatPlayer[],
  dtSeconds: number,
  raceElapsedMs: number,
  totalDistance: number
): ProjectileHitEvent[] {
  const hits: ProjectileHitEvent[] = [];
  const halfLen = PROJECTILE_LENGTH * 0.5;
  const shipHalfLen = 28;

  for (const proj of projectiles) {
    if (!proj.active) continue;

    if (raceElapsedMs >= proj.expiresAt || proj.distance > totalDistance + 200) {
      proj.active = false;
      continue;
    }

    const prevDist = proj.distance;
    proj.distance += proj.speed * dtSeconds;

    const sweepMin = Math.min(prevDist, proj.distance) - halfLen;
    const sweepMax = Math.max(prevDist, proj.distance) + halfLen;

    for (const target of players) {
      if (target.id === proj.ownerId || target.finished) continue;
      if (raceElapsedMs < target.recoveryUntil) continue;

      // Forward swept overlap check
      if (sweepMax < target.distance - shipHalfLen || sweepMin > target.distance + shipHalfLen) {
        continue;
      }

      // Logical lane overlap check
      if (Math.abs(target.lanePosition - proj.lane) >= PROJECTILE_WIDTH_LANES) {
        continue;
      }

      // Jump and Roll evasion checks
      if (JUMP_EVADES_PROJECTILE && target.isJumping) continue;
      if (ROLL_EVADES_PROJECTILE && target.isRolling) continue;

      // Confirmed hit: deactivate projectile (single target) and apply knockback + recovery
      proj.active = false;
      target.distance = Math.max(0, target.distance - PROJECTILE_KNOCKBACK_DISTANCE);
      target.recoveryUntil = raceElapsedMs + PROJECTILE_RECOVERY_MS;
      target.lastHitTime = raceElapsedMs;
      target.lastHitObstacleId = proj.id;

      const attacker = players.find((p) => p.id === proj.ownerId);
      if (attacker) {
        attacker.lastAttackerHitTime = raceElapsedMs;
      }

      hits.push({
        projectileId: proj.id,
        attackerId: proj.ownerId,
        targetId: target.id,
      });
      break;
    }
  }

  return hits;
}
