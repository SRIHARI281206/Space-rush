import { Schema, MapSchema, type } from '@colyseus/schema';
import {
  BASE_SPEED,
  COUNTDOWN_SECONDS,
  DEFAULT_LANE,
  RACE_DISTANCE,
  SHIP_COLORS,
  type Lane,
  type RacePhase,
} from '@obby-race/shared';

export class PlayerState extends Schema {
  @type('string') id: string = '';
  @type('number') slotIndex: number = 0;
  @type('string') name: string = 'Player';
  @type('boolean') isBot: boolean = false;
  @type('boolean') connected: boolean = true;
  @type('number') lane: number = DEFAULT_LANE;
  @type('number') lanePosition: number = DEFAULT_LANE;
  @type('number') distance: number = 0;
  @type('number') speed: number = BASE_SPEED;
  @type('boolean') finished: boolean = false;
  @type('number') finishTimeMs: number = 0;
  @type('number') rank: number = 1;
  @type('number') colorHex: number = SHIP_COLORS.PLAYER_1;
  @type('string') shipId: string = 'interceptor';
  @type('number') lastProcessedSeq: number = 0;

  @type('boolean') isJumping: boolean = false;
  @type('number') jumpStartTime: number = 0;
  @type('number') jumpCooldownUntil: number = 0;
  @type('boolean') isRolling: boolean = false;
  @type('number') rollStartTime: number = 0;
  @type('number') rollCooldownUntil: number = 0;

  @type('number') recoveryUntil: number = 0;
  @type('number') lastHitTime: number = 0;
  @type('string') lastHitObstacleId: string = '';

  @type('number') attackCooldownUntil: number = 0;
  @type('number') lastAttackTime: number = 0;
  @type('number') lastAttackerHitTime: number = 0;

  get targetLane(): Lane {
    return this.lane as Lane;
  }
}

export class ProjectileState extends Schema {
  @type('string') id: string = '';
  @type('string') ownerId: string = '';
  @type('number') lane: number = 1;
  @type('number') distance: number = 0;
  @type('number') speed: number = 1150;
  @type('number') colorHex: number = SHIP_COLORS.PLAYER_1;
  @type('number') createdAt: number = 0;
  @type('number') expiresAt: number = 0;
  @type('boolean') active: boolean = true;
}

export class RaceState extends Schema {
  @type('string') phase: RacePhase = 'waiting';
  @type('number') countdownSeconds: number = COUNTDOWN_SECONDS;
  @type('number') seed: number = 1;
  @type('number') totalDistance: number = RACE_DISTANCE;
  @type('number') raceElapsedMs: number = 0;
  @type('boolean') isBotMatch: boolean = false;
  @type('boolean') isGenuineHumanMatch: boolean = false;
  @type('string') botDifficulty: string = 'normal';
  @type('string') matchmakingStatus: string = 'searching';
  @type('number') matchmakingRemainingMs: number = 0;
  @type('string') winnerId: string = '';
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: ProjectileState }) projectiles = new MapSchema<ProjectileState>();
}
