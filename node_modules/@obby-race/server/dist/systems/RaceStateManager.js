import { COUNTDOWN_SECONDS, computeRanks, } from '@obby-race/shared';
import { ProfileService } from '../services/ProfileService.js';
export class RaceStateManager {
    constructor() {
        this.countdownAccumMs = 0;
    }
    startCountdown(state) {
        state.phase = 'countdown';
        state.countdownSeconds = COUNTDOWN_SECONDS;
        state.matchmakingStatus = 'ready';
        this.countdownAccumMs = 0;
    }
    /**
     * Advances countdown or active race timer. Returns true when race transitions to finished.
     */
    tickPhase(state, dtMs) {
        if (state.phase === 'countdown') {
            this.countdownAccumMs += dtMs;
            if (this.countdownAccumMs >= 1000) {
                this.countdownAccumMs -= 1000;
                state.countdownSeconds = Math.max(0, state.countdownSeconds - 1);
                if (state.countdownSeconds <= 0) {
                    state.phase = 'racing';
                    state.raceElapsedMs = 0;
                }
            }
            return false;
        }
        if (state.phase === 'racing') {
            state.raceElapsedMs += dtMs;
            const playerList = [];
            state.players.forEach((p) => playerList.push(p));
            computeRanks(playerList);
            const allFinished = playerList.length > 0 && playerList.every((p) => p.finished);
            if (allFinished) {
                state.phase = 'finished';
                const winner = playerList.find((p) => p.rank === 1) ?? playerList[0];
                state.winnerId = winner?.id ?? '';
                return true;
            }
        }
        return false;
    }
    async buildResult(state, raceId, authenticatedIds = new Set()) {
        const players = [];
        const serverRewardsByPlayerId = {};
        const profileService = ProfileService.getInstance();
        const resolvedRaceId = raceId ?? `online_${state.seed}`;
        const rawPlayers = [];
        state.players.forEach((p) => rawPlayers.push(p));
        for (const p of rawPlayers) {
            players.push({
                id: p.id,
                slotIndex: p.slotIndex,
                name: p.name,
                isBot: p.isBot,
                isLocal: false,
                connected: p.connected,
                lane: p.lane,
                lanePosition: p.lanePosition,
                distance: p.distance,
                speed: p.speed,
                finished: p.finished,
                finishTimeMs: p.finishTimeMs,
                rank: p.rank,
                colorHex: p.colorHex,
                shipId: p.shipId,
                isJumping: p.isJumping,
                jumpStartTime: p.jumpStartTime,
                jumpCooldownUntil: p.jumpCooldownUntil,
                isRolling: p.isRolling,
                rollStartTime: p.rollStartTime,
                rollCooldownUntil: p.rollCooldownUntil,
                recoveryUntil: p.recoveryUntil,
                lastHitTime: p.lastHitTime,
                lastHitObstacleId: p.lastHitObstacleId,
                attackCooldownUntil: p.attackCooldownUntil,
                lastAttackTime: p.lastAttackTime,
                lastAttackerHitTime: p.lastAttackerHitTime,
            });
            if (!p.isBot) {
                const isAuth = authenticatedIds.has(p.id);
                serverRewardsByPlayerId[p.id] = await profileService.awardRaceCompletion(p.id, {
                    raceId: resolvedRaceId,
                    finished: p.finished,
                    rank: p.rank,
                    finishTimeMs: p.finishTimeMs,
                    distance: p.distance,
                    isBotMatch: state.isBotMatch,
                }, isAuth);
            }
        }
        players.sort((a, b) => a.rank - b.rank);
        return {
            raceId: resolvedRaceId,
            mode: 'online',
            seed: state.seed,
            isBotMatch: state.isBotMatch,
            isGenuineHumanMatch: state.isGenuineHumanMatch,
            winnerId: state.winnerId,
            players,
            durationMs: Math.round(state.raceElapsedMs),
            serverRewardsByPlayerId,
        };
    }
}
