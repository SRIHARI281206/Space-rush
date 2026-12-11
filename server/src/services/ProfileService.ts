import type {
  PlayerProfileData,
  RaceRewardInput,
  RaceRewardSummary,
} from '@obby-race/shared';
import type { IAccountRepository } from '../repositories/IAccountRepository.js';
import { InMemoryAccountRepository } from '../repositories/InMemoryAccountRepository.js';

/**
 * Coordinates authoritative online player progression & reward transactions.
 * Registered accounts persist via the configured repository (PostgreSQL or fallback);
 * temporary online guests do not receive persistent account rewards.
 */
export class ProfileService {
  private static instance: ProfileService;
  private repo: IAccountRepository = new InMemoryAccountRepository();

  private constructor() {}

  public static getInstance(): ProfileService {
    if (!ProfileService.instance) {
      ProfileService.instance = new ProfileService();
    }
    return ProfileService.instance;
  }

  public setRepository(repo: IAccountRepository): void {
    this.repo = repo;
  }

  public getRepository(): IAccountRepository {
    return this.repo;
  }

  public async getAccountProfile(playerId: string): Promise<PlayerProfileData | null> {
    return this.repo.getProgression(playerId);
  }

  public async awardRaceCompletion(
    playerId: string,
    input: RaceRewardInput,
    isAuthenticatedAccount: boolean
  ): Promise<RaceRewardSummary> {
    if (!isAuthenticatedAccount) {
      // Guest online players are temporary and do not receive persistent account rewards
      return {
        raceId: input.raceId,
        alreadyRewarded: false,
        abandoned: !input.finished,
        completionCoins: 0,
        placementCoins: 0,
        personalBestCoins: 0,
        totalCoinsEarned: 0,
        isNewPersonalBest: false,
        previousBestTimeMs: 0,
        newBestTimeMs: 0,
        updatedCoins: 0,
        excludedFromHumanLeaderboards: input.isBotMatch,
      };
    }

    return this.repo.awardRaceReward(playerId, input);
  }

  public async purchaseSpaceship(
    playerId: string,
    shipId: string
  ): Promise<{ ok: boolean; profile?: PlayerProfileData; reason?: string }> {
    return this.repo.purchaseSpaceship(playerId, shipId);
  }

  public async selectSpaceship(
    playerId: string,
    shipId: string
  ): Promise<{ ok: boolean; profile?: PlayerProfileData; reason?: string }> {
    return this.repo.selectSpaceship(playerId, shipId);
  }

  public async claimDailyMission(
    playerId: string,
    missionId: string
  ): Promise<{ ok: boolean; coinsAwarded: number; profile?: PlayerProfileData; reason?: string }> {
    return this.repo.claimDailyMission(playerId, missionId);
  }
}
