import { BASE_SPEED, INPUT_RATE_LIMIT_MS, applyLaneChange, evaluatePlayerCollisions, getEffectiveSpeed, stepPlayerMovement, tryActivateAttack, tryActivateJump, tryActivateRoll, updatePlayerAbilities, } from '@obby-race/shared';
export class MovementSystem {
    constructor() {
        this.lastInputTimeByPlayer = new Map();
        this.hitObstaclesByPlayer = new Map();
    }
    /**
     * Validates and processes a client lane-change input on the server.
     */
    handleLaneInput(player, direction, seq, nowMs) {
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
        return applyLaneChange(player, direction);
    }
    /**
     * Validates and activates jump on the server using server-authoritative raceElapsedMs.
     */
    handleJumpInput(player, seq, raceElapsedMs, nowWallMs) {
        if (player.finished || player.isBot)
            return false;
        const lastInput = this.lastInputTimeByPlayer.get(`${player.id}:jump`) ?? 0;
        if (nowWallMs - lastInput < INPUT_RATE_LIMIT_MS)
            return false;
        this.lastInputTimeByPlayer.set(`${player.id}:jump`, nowWallMs);
        if (typeof seq === 'number' && Number.isFinite(seq)) {
            if (seq <= player.lastProcessedSeq)
                return false;
            player.lastProcessedSeq = seq;
        }
        return tryActivateJump(player, raceElapsedMs);
    }
    /**
     * Validates and activates roll on the server using server-authoritative raceElapsedMs.
     */
    handleRollInput(player, seq, raceElapsedMs, nowWallMs) {
        if (player.finished || player.isBot)
            return false;
        const lastInput = this.lastInputTimeByPlayer.get(`${player.id}:roll`) ?? 0;
        if (nowWallMs - lastInput < INPUT_RATE_LIMIT_MS)
            return false;
        this.lastInputTimeByPlayer.set(`${player.id}:roll`, nowWallMs);
        if (typeof seq === 'number' && Number.isFinite(seq)) {
            if (seq <= player.lastProcessedSeq)
                return false;
            player.lastProcessedSeq = seq;
        }
        return tryActivateRoll(player, raceElapsedMs);
    }
    /**
     * Updates active jump/roll states based on server raceElapsedMs.
     */
    stepAbilities(player, raceElapsedMs) {
        updatePlayerAbilities(player, raceElapsedMs);
    }
    /**
     * Validates and activates attack on the server using server-authoritative raceElapsedMs.
     */
    handleAttackInput(player, seq, raceElapsedMs, nowWallMs) {
        if (player.finished || player.isBot)
            return false;
        const lastInput = this.lastInputTimeByPlayer.get(`${player.id}:attack`) ?? 0;
        if (nowWallMs - lastInput < INPUT_RATE_LIMIT_MS)
            return false;
        this.lastInputTimeByPlayer.set(`${player.id}:attack`, nowWallMs);
        if (typeof seq === 'number' && Number.isFinite(seq)) {
            if (seq <= player.lastProcessedSeq)
                return false;
            player.lastProcessedSeq = seq;
        }
        return tryActivateAttack(player, raceElapsedMs);
    }
    /**
     * Advances a player's authoritative position for a server tick.
     */
    stepPlayer(player, dtSeconds, raceElapsedMs, totalDistance) {
        player.speed = getEffectiveSpeed(BASE_SPEED, player, raceElapsedMs);
        stepPlayerMovement(player, dtSeconds, raceElapsedMs, totalDistance);
    }
    checkCollisions(player, prevDistance, obstacles, raceElapsedMs) {
        let hitSet = this.hitObstaclesByPlayer.get(player.id);
        if (!hitSet) {
            hitSet = new Set();
            this.hitObstaclesByPlayer.set(player.id, hitSet);
        }
        return evaluatePlayerCollisions(player, prevDistance, obstacles, hitSet, raceElapsedMs);
    }
    clearPlayer(playerId) {
        this.lastInputTimeByPlayer.delete(playerId);
        this.lastInputTimeByPlayer.delete(`${playerId}:jump`);
        this.lastInputTimeByPlayer.delete(`${playerId}:roll`);
        this.lastInputTimeByPlayer.delete(`${playerId}:attack`);
        this.hitObstaclesByPlayer.delete(playerId);
    }
}
