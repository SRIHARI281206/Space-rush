import {
  COUNTDOWN_SECONDS,
  computeRanks,
  type PlayerData,
  type RaceResult,
  type RaceRewardSummary,
} from '@obby-race/shared';
import type { PlayerState, RaceState } from '../rooms/schema/PlayerState.js';
import { ProfileService } from '../services/ProfileService.js';

export class RaceStateManager {
  private countdownAccumMs = 0;

  public startCountdown(state: RaceState): void {
    state.phase = 'countdown';
    state.countdownSeconds = COUNTDOWN_SECONDS;
    state.matchmakingStatus = 'ready';
    this.countdownAccumMs = 0;
  }

  /**
   * Advances countdown or active race timer. Returns true when race transitions to finished.
   */
  public tickPhase(state: RaceState, dtMs: number): boolean {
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

      const playerList: PlayerState[] = [];
      state.players.forEach((p) => playerList.push(p));

      computeRanks(
        playerList as unknown as Array<
          Pick<PlayerData, 'id' | 'distance' | 'finished' | 'finishTimeMs' | 'rank'>
        >
      );

      const allFinished =
        playerList.length > 0 && playerList.every((p) => p.finished);

      if (allFinished) {
        state.phase = 'finished';
        const winner = playerList.find((p) => p.rank === 1) ?? playerList[0];
        state.winnerId = winner?.id ?? '';
        return true;
      }
    }

    return false;
  }

  public async buildResult(
    state: RaceState,
    raceId?: string,
    authenticatedIds: Set<string> = new Set()
  ): Promise<RaceResult> {
    const players: PlayerData[] = [];
    const serverRewardsByPlayerId: Record<string, RaceRewardSummary> = {};
    const profileService = ProfileService.getInstance();
    const resolvedRaceId = raceId ?? `online_${state.seed}`;

    const rawPlayers: PlayerState[] = [];
    state.players.forEach((p) => rawPlayers.push(p));

    for (const p of rawPlayers) {
      players.push({
        id: p.id,
        slotIndex: p.slotIndex as 0 | 1,
        name: p.name,
        isBot: p.isBot,
        isLocal: false,
        connected: p.connected,
        lane: p.lane as 0 | 1 | 2,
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
        serverRewardsByPlayerId[p.id] = await profileService.awardRaceCompletion(
          p.id,
          {
            raceId: resolvedRaceId,
            finished: p.finished,
            rank: p.rank,
            finishTimeMs: p.finishTimeMs,
            distance: p.distance,
            isBotMatch: state.isBotMatch,
          },
          isAuth
        );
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
