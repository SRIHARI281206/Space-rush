import {
  BASE_SPEED,
  INPUT_RATE_LIMIT_MS,
  applyLaneChange,
  evaluatePlayerCollisions,
  getEffectiveSpeed,
  stepPlayerMovement,
  tryActivateAttack,
  tryActivateJump,
  tryActivateRoll,
  updatePlayerAbilities,
  type AbilityPlayer,
  type CollidablePlayer,
  type CombatPlayer,
  type LaneDirection,
  type ObstacleData,
} from '@obby-race/shared';
import type { PlayerState } from '../rooms/schema/PlayerState.js';

export class MovementSystem {
  private lastInputTimeByPlayer = new Map<string, number>();
  private hitObstaclesByPlayer = new Map<string, Set<string>>();

  /**
   * Validates and processes a client lane-change input on the server.
   */
  public handleLaneInput(
    player: PlayerState,
    direction: unknown,
    seq: unknown,
    nowMs: number
  ): boolean {
    if (player.finished || player.isBot) {
      return false;
    }

    if (direction !== -1 && direction !== 1) {
      return false;
    }

    const lastInput = this.lastInputTimeByPlayer.get(player.id) ?? 0;
    if (nowMs - lastInput < INPUT_RATE_LIMIT_MS) {
      return false;
    }
    this.lastInputTimeByPlayer.set(player.id, nowMs);

    if (typeof seq === 'number' && Number.isFinite(seq)) {
      if (seq <= player.lastProcessedSeq) {
        return false;
      }
      player.lastProcessedSeq = seq;
    }

    return applyLaneChange(player as unknown as { lane: 0 | 1 | 2 }, direction as LaneDirection);
  }

  /**
   * Validates and activates jump on the server using server-authoritative raceElapsedMs.
   */
  public handleJumpInput(
    player: PlayerState,
    seq: unknown,
    raceElapsedMs: number,
    nowWallMs: number
  ): boolean {
    if (player.finished || player.isBot) return false;
    const lastInput = this.lastInputTimeByPlayer.get(`${player.id}:jump`) ?? 0;
    if (nowWallMs - lastInput < INPUT_RATE_LIMIT_MS) return false;
    this.lastInputTimeByPlayer.set(`${player.id}:jump`, nowWallMs);

    if (typeof seq === 'number' && Number.isFinite(seq)) {
      if (seq <= player.lastProcessedSeq) return false;
      player.lastProcessedSeq = seq;
    }

    return tryActivateJump(player as unknown as AbilityPlayer, raceElapsedMs);
  }

  /**
   * Validates and activates roll on the server using server-authoritative raceElapsedMs.
   */
  public handleRollInput(
    player: PlayerState,
    seq: unknown,
    raceElapsedMs: number,
    nowWallMs: number
  ): boolean {
    if (player.finished || player.isBot) return false;
    const lastInput = this.lastInputTimeByPlayer.get(`${player.id}:roll`) ?? 0;
    if (nowWallMs - lastInput < INPUT_RATE_LIMIT_MS) return false;
    this.lastInputTimeByPlayer.set(`${player.id}:roll`, nowWallMs);

    if (typeof seq === 'number' && Number.isFinite(seq)) {
      if (seq <= player.lastProcessedSeq) return false;
      player.lastProcessedSeq = seq;
    }

    return tryActivateRoll(player as unknown as AbilityPlayer, raceElapsedMs);
  }

  /**
   * Updates active jump/roll states based on server raceElapsedMs.
   */
  public stepAbilities(player: PlayerState, raceElapsedMs: number): void {
    updatePlayerAbilities(player as unknown as AbilityPlayer, raceElapsedMs);
  }

  /**
   * Validates and activates attack on the server using server-authoritative raceElapsedMs.
   */
  public handleAttackInput(
    player: PlayerState,
    seq: unknown,
    raceElapsedMs: number,
    nowWallMs: number
  ): boolean {
    if (player.finished || player.isBot) return false;
    const lastInput = this.lastInputTimeByPlayer.get(`${player.id}:attack`) ?? 0;
    if (nowWallMs - lastInput < INPUT_RATE_LIMIT_MS) return false;
    this.lastInputTimeByPlayer.set(`${player.id}:attack`, nowWallMs);

    if (typeof seq === 'number' && Number.isFinite(seq)) {
      if (seq <= player.lastProcessedSeq) return false;
      player.lastProcessedSeq = seq;
    }

    return tryActivateAttack(player as unknown as CombatPlayer, raceElapsedMs);
  }

  /**
   * Advances a player's authoritative position for a server tick.
   */
  public stepPlayer(
    player: PlayerState,
    dtSeconds: number,
    raceElapsedMs: number,
    totalDistance: number
  ): void {
    player.speed = getEffectiveSpeed(BASE_SPEED, player, raceElapsedMs);
    stepPlayerMovement(
      player as unknown as {
        lane: 0 | 1 | 2;
        lanePosition: number;
        distance: number;
        speed: number;
        finished: boolean;
        finishTimeMs: number;
      },
      dtSeconds,
      raceElapsedMs,
      totalDistance
    );
  }

  public checkCollisions(
    player: PlayerState,
    prevDistance: number,
    obstacles: ObstacleData[],
    raceElapsedMs: number
  ): ObstacleData | null {
    let hitSet = this.hitObstaclesByPlayer.get(player.id);
    if (!hitSet) {
      hitSet = new Set<string>();
      this.hitObstaclesByPlayer.set(player.id, hitSet);
    }
    return evaluatePlayerCollisions(
      player as unknown as CollidablePlayer,
      prevDistance,
      obstacles,
      hitSet,
      raceElapsedMs
    );
  }

  public clearPlayer(playerId: string): void {
    this.lastInputTimeByPlayer.delete(playerId);
    this.lastInputTimeByPlayer.delete(`${playerId}:jump`);
    this.lastInputTimeByPlayer.delete(`${playerId}:roll`);
    this.lastInputTimeByPlayer.delete(`${playerId}:attack`);
    this.hitObstaclesByPlayer.delete(playerId);
  }
}
