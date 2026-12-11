import { InMemoryAccountRepository } from '../repositories/InMemoryAccountRepository.js';
/**
 * Coordinates authoritative online player progression & reward transactions.
 * Registered accounts persist via the configured repository (PostgreSQL or fallback);
 * temporary online guests do not receive persistent account rewards.
 */
export class ProfileService {
    constructor() {
        this.repo = new InMemoryAccountRepository();
    }
    static getInstance() {
        if (!ProfileService.instance) {
            ProfileService.instance = new ProfileService();
        }
        return ProfileService.instance;
    }
    setRepository(repo) {
        this.repo = repo;
    }
    getRepository() {
        return this.repo;
    }
    async getAccountProfile(playerId) {
        return this.repo.getProgression(playerId);
    }
    async awardRaceCompletion(playerId, input, isAuthenticatedAccount) {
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
    async purchaseSpaceship(playerId, shipId) {
        return this.repo.purchaseSpaceship(playerId, shipId);
    }
    async selectSpaceship(playerId, shipId) {
        return this.repo.selectSpaceship(playerId, shipId);
    }
    async claimDailyMission(playerId, missionId) {
        return this.repo.claimDailyMission(playerId, missionId);
    }
}
