var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Schema, MapSchema, type } from '@colyseus/schema';
import { BASE_SPEED, COUNTDOWN_SECONDS, DEFAULT_LANE, RACE_DISTANCE, SHIP_COLORS, } from '@obby-race/shared';
export class PlayerState extends Schema {
    constructor() {
        super(...arguments);
        this.id = '';
        this.slotIndex = 0;
        this.name = 'Player';
        this.isBot = false;
        this.connected = true;
        this.lane = DEFAULT_LANE;
        this.lanePosition = DEFAULT_LANE;
        this.distance = 0;
        this.speed = BASE_SPEED;
        this.finished = false;
        this.finishTimeMs = 0;
        this.rank = 1;
        this.colorHex = SHIP_COLORS.PLAYER_1;
        this.shipId = 'interceptor';
        this.lastProcessedSeq = 0;
        this.isJumping = false;
        this.jumpStartTime = 0;
        this.jumpCooldownUntil = 0;
        this.isRolling = false;
        this.rollStartTime = 0;
        this.rollCooldownUntil = 0;
        this.recoveryUntil = 0;
        this.lastHitTime = 0;
        this.lastHitObstacleId = '';
        this.attackCooldownUntil = 0;
        this.lastAttackTime = 0;
        this.lastAttackerHitTime = 0;
    }
    get targetLane() {
        return this.lane;
    }
}
__decorate([
    type('string'),
    __metadata("design:type", String)
], PlayerState.prototype, "id", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "slotIndex", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], PlayerState.prototype, "name", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], PlayerState.prototype, "isBot", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], PlayerState.prototype, "connected", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "lane", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "lanePosition", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "distance", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "speed", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], PlayerState.prototype, "finished", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "finishTimeMs", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "rank", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "colorHex", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], PlayerState.prototype, "shipId", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "lastProcessedSeq", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], PlayerState.prototype, "isJumping", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "jumpStartTime", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "jumpCooldownUntil", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], PlayerState.prototype, "isRolling", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "rollStartTime", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "rollCooldownUntil", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "recoveryUntil", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "lastHitTime", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], PlayerState.prototype, "lastHitObstacleId", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "attackCooldownUntil", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "lastAttackTime", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], PlayerState.prototype, "lastAttackerHitTime", void 0);
export class ProjectileState extends Schema {
    constructor() {
        super(...arguments);
        this.id = '';
        this.ownerId = '';
        this.lane = 1;
        this.distance = 0;
        this.speed = 1150;
        this.colorHex = SHIP_COLORS.PLAYER_1;
        this.createdAt = 0;
        this.expiresAt = 0;
        this.active = true;
    }
}
__decorate([
    type('string'),
    __metadata("design:type", String)
], ProjectileState.prototype, "id", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], ProjectileState.prototype, "ownerId", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], ProjectileState.prototype, "lane", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], ProjectileState.prototype, "distance", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], ProjectileState.prototype, "speed", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], ProjectileState.prototype, "colorHex", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], ProjectileState.prototype, "createdAt", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], ProjectileState.prototype, "expiresAt", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], ProjectileState.prototype, "active", void 0);
export class RaceState extends Schema {
    constructor() {
        super(...arguments);
        this.phase = 'waiting';
        this.countdownSeconds = COUNTDOWN_SECONDS;
        this.seed = 1;
        this.totalDistance = RACE_DISTANCE;
        this.raceElapsedMs = 0;
        this.isBotMatch = false;
        this.isGenuineHumanMatch = false;
        this.botDifficulty = 'normal';
        this.matchmakingStatus = 'searching';
        this.matchmakingRemainingMs = 0;
        this.winnerId = '';
        this.players = new MapSchema();
        this.projectiles = new MapSchema();
    }
}
__decorate([
    type('string'),
    __metadata("design:type", String)
], RaceState.prototype, "phase", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], RaceState.prototype, "countdownSeconds", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], RaceState.prototype, "seed", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], RaceState.prototype, "totalDistance", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], RaceState.prototype, "raceElapsedMs", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], RaceState.prototype, "isBotMatch", void 0);
__decorate([
    type('boolean'),
    __metadata("design:type", Boolean)
], RaceState.prototype, "isGenuineHumanMatch", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], RaceState.prototype, "botDifficulty", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], RaceState.prototype, "matchmakingStatus", void 0);
__decorate([
    type('number'),
    __metadata("design:type", Number)
], RaceState.prototype, "matchmakingRemainingMs", void 0);
__decorate([
    type('string'),
    __metadata("design:type", String)
], RaceState.prototype, "winnerId", void 0);
__decorate([
    type({ map: PlayerState }),
    __metadata("design:type", Object)
], RaceState.prototype, "players", void 0);
__decorate([
    type({ map: ProjectileState }),
    __metadata("design:type", Object)
], RaceState.prototype, "projectiles", void 0);
