import type { PlayerData, ProjectileData } from './types.js';
export type CombatPlayer = Pick<PlayerData, 'id' | 'lane' | 'lanePosition' | 'distance' | 'finished' | 'colorHex' | 'isJumping' | 'isRolling' | 'recoveryUntil' | 'lastHitTime' | 'lastHitObstacleId' | 'attackCooldownUntil' | 'lastAttackTime' | 'lastAttackerHitTime'>;
export declare function tryActivateAttack(player: Pick<CombatPlayer, 'finished' | 'attackCooldownUntil' | 'lastAttackTime'>, raceElapsedMs: number): boolean;
export declare function createProjectile(owner: Pick<CombatPlayer, 'id' | 'lane' | 'distance' | 'colorHex'>, raceElapsedMs: number, seq: number): ProjectileData;
export interface ProjectileHitEvent {
    projectileId: string;
    attackerId: string;
    targetId: string;
}
/**
 * Advances active projectiles, expires them past lifetime or track end,
 * and checks logical-coordinate collisions against opposing players.
 */
export declare function stepProjectilesAndCollisions(projectiles: ProjectileData[], players: CombatPlayer[], dtSeconds: number, raceElapsedMs: number, totalDistance: number): ProjectileHitEvent[];
