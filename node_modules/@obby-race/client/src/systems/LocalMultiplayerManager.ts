import {
  BASE_SPEED,
  COUNTDOWN_SECONDS,
  DEFAULT_LANE,
  RACE_DISTANCE,
  SHIP_COLORS,
  applyLaneChange,
  computeRanks,
  createProjectile,
  evaluatePlayerCollisions,
  generateCourse,
  generateMatchSeed,
  getEffectiveSpeed,
  stepPlayerMovement,
  stepProjectilesAndCollisions,
  tryActivateAttack,
  tryActivateJump,
  tryActivateRoll,
  updatePlayerAbilities,
  type AbilityType,
  type CourseConfig,
  type GameMode,
  type LaneDirection,
  type PlayerData,
  type ProjectileData,
  type RacePhase,
  type RaceResult,
} from '@obby-race/shared';
import { ProfileManager } from '../services/ProfileManager.ts';

/**
 * Manages Solo and Local 2-Player race state using the shared deterministic movement,
 * ability, and course generation utilities.
 */
export class LocalMultiplayerManager {
  public readonly mode: Extract<GameMode, 'solo' | 'local'>;
  public readonly seed: number;
  public readonly raceId: string;
  public readonly course: CourseConfig;
  public readonly players: PlayerData[] = [];
  public projectiles: ProjectileData[] = [];

  public phase: RacePhase = 'countdown';
  public countdownSeconds: number = COUNTDOWN_SECONDS;
  public raceElapsedMs = 0;

  private countdownAccumMs = 0;
  private projectileSeq = 0;
  private devSpeedTestEnabled = false;
  private speedMultipliers: [number, number] = [1, 1];
  private hitObstaclesByPlayer = new Map<string, Set<string>>();

  constructor(mode: Extract<GameMode, 'solo' | 'local'>, seed = generateMatchSeed()) {
    this.mode = mode;
    this.seed = seed;
    this.raceId = `${mode}_${seed}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.course = generateCourse(seed, RACE_DISTANCE);

    const selectedShip = ProfileManager.getInstance().getSelectedShip();
    this.players.push(
      this.createPlayer(
        'local_p1',
        0,
        mode === 'local' ? 'Player 1' : 'Pilot 1',
        selectedShip.colorHex,
        selectedShip.id
      )
    );

    if (mode === 'local') {
      this.players.push(
        this.createPlayer('local_p2', 1, 'Player 2', SHIP_COLORS.PLAYER_2)
      );
    } else if (mode === 'solo') {
      const dummy = this.createPlayer('solo_dummy', 1, 'Target Dummy', SHIP_COLORS.BOT);
      dummy.isBot = true;
      dummy.isLocal = false;
      dummy.distance = 320;
      dummy.speed = BASE_SPEED * 0.94;
      this.players.push(dummy);
    }
  }

  private createPlayer(
    id: string,
    slotIndex: 0 | 1,
    name: string,
    colorHex: number,
    shipId = 'interceptor'
  ): PlayerData {
    return {
      id,
      slotIndex,
      name,
      isBot: false,
      isLocal: true,
      connected: true,
      lane: DEFAULT_LANE,
      lanePosition: DEFAULT_LANE,
      distance: 0,
      speed: BASE_SPEED,
      finished: false,
      finishTimeMs: 0,
      rank: slotIndex + 1,
      colorHex,
      shipId,
      isJumping: false,
      jumpStartTime: 0,
      jumpCooldownUntil: 0,
      isRolling: false,
      rollStartTime: 0,
      rollCooldownUntil: 0,
      recoveryUntil: 0,
      lastHitTime: 0,
      lastHitObstacleId: '',
      attackCooldownUntil: 0,
      lastAttackTime: 0,
      lastAttackerHitTime: 0,
    };
  }

  public handleLaneInput(slotIndex: 0 | 1, direction: LaneDirection): void {
    if (this.phase !== 'racing') return;
    const player = this.players[slotIndex];
    if (!player || player.finished) return;
    applyLaneChange(player, direction);
  }

  public handleAbilityInput(slotIndex: 0 | 1, ability: AbilityType): void {
    if (this.phase !== 'racing') return;
    const player = this.players[slotIndex];
    if (!player || player.finished) return;

    if (ability === 'jump') {
      tryActivateJump(player, this.raceElapsedMs);
    } else if (ability === 'roll') {
      tryActivateRoll(player, this.raceElapsedMs);
    } else if (ability === 'attack') {
      if (tryActivateAttack(player, this.raceElapsedMs)) {
        this.projectileSeq += 1;
        this.projectiles.push(
          createProjectile(player, this.raceElapsedMs, this.projectileSeq)
        );
      }
    }
  }

  public isDevSpeedTestEnabled(): boolean {
    return this.devSpeedTestEnabled;
  }

  public setDevSpeedTestEnabled(enabled: boolean): void {
    if (this.mode !== 'local') return;
    this.devSpeedTestEnabled = enabled;
    if (!enabled) {
      this.resetSpeedMultipliers();
    }
  }

  public adjustSpeedMultiplier(slotIndex: 0 | 1, delta: number): void {
    if (this.mode !== 'local' || !this.devSpeedTestEnabled) return;
    const next = Math.round((this.speedMultipliers[slotIndex] + delta) * 100) / 100;
    this.speedMultipliers[slotIndex] = Math.max(0.25, Math.min(3.0, next));
  }

  public resetSpeedMultipliers(): void {
    this.speedMultipliers = [1, 1];
    for (const player of this.players) {
      player.speed = BASE_SPEED;
    }
  }

  public getSpeedMultipliers(): [number, number] {
    return [...this.speedMultipliers] as [number, number];
  }

  /**
   * Advances countdown or race simulation. Returns RaceResult when all players finish.
   */
  public update(dtMs: number): RaceResult | null {
    if (this.phase === 'countdown') {
      this.countdownAccumMs += dtMs;
      if (this.countdownAccumMs >= 1000) {
        this.countdownAccumMs -= 1000;
        this.countdownSeconds = Math.max(0, this.countdownSeconds - 1);
        if (this.countdownSeconds <= 0) {
          this.phase = 'racing';
          this.raceElapsedMs = 0;
        }
      }
      return null;
    }

    if (this.phase === 'racing') {
      const dtSeconds = dtMs / 1000;
      this.raceElapsedMs += dtMs;

      for (const player of this.players) {
        const isSoloDummy = this.mode === 'solo' && player.id === 'solo_dummy';
        const basePlayerSpeed = isSoloDummy
          ? BASE_SPEED * 0.94
          : this.mode === 'local' && this.devSpeedTestEnabled
            ? BASE_SPEED * this.speedMultipliers[player.slotIndex]
            : BASE_SPEED;
        player.speed = getEffectiveSpeed(basePlayerSpeed, player, this.raceElapsedMs);

        const prevDistance = player.distance;
        stepPlayerMovement(player, dtSeconds, this.raceElapsedMs, this.course.totalDistance);
        updatePlayerAbilities(player, this.raceElapsedMs);

        if (!isSoloDummy) {
          let hitSet = this.hitObstaclesByPlayer.get(player.id);
          if (!hitSet) {
            hitSet = new Set<string>();
            this.hitObstaclesByPlayer.set(player.id, hitSet);
          }
          evaluatePlayerCollisions(
            player,
            prevDistance,
            this.course.obstacles,
            hitSet,
            this.raceElapsedMs
          );
        }
      }

      if (this.projectiles.length > 0) {
        stepProjectilesAndCollisions(
          this.projectiles,
          this.players,
          dtSeconds,
          this.raceElapsedMs,
          this.course.totalDistance
        );
        this.projectiles = this.projectiles.filter((p) => p.active);
      }

      computeRanks(this.players);

      const humanRacers =
        this.mode === 'solo' ? [this.players[0]] : this.players;
      if (humanRacers.every((p) => p.finished)) {
        this.phase = 'finished';
        const sorted = [...this.players].sort((a, b) => a.rank - b.rank);
        return {
          raceId: this.raceId,
          mode: this.mode,
          seed: this.seed,
          isBotMatch: false,
          isGenuineHumanMatch: false,
          winnerId: sorted[0]?.id ?? '',
          players: sorted,
          durationMs: Math.round(this.raceElapsedMs),
        };
      }
    }

    return null;
  }
}
