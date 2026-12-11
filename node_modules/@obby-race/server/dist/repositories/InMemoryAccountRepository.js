import { calculateAndApplyRaceReward, claimDailyMission, createDefaultProfile, getUtcDateString, purchaseSpaceship, resetDailyMissionsIfNeeded, selectSpaceship, } from '@obby-race/shared';
/**
 * In-memory IAccountRepository used for isolated tests and local development
 * when PostgreSQL (DATABASE_URL) is not configured.
 */
export class InMemoryAccountRepository {
    constructor() {
        this.accounts = new Map();
        this.progressions = new Map();
        this.sessions = new Map();
    }
    async createPlayer(input) {
        for (const acc of this.accounts.values()) {
            if (acc.emailNormalized === input.emailNormalized) {
                throw new Error('DUPLICATE_EMAIL');
            }
            if (acc.usernameNormalized === input.usernameNormalized) {
                throw new Error('DUPLICATE_USERNAME');
            }
        }
        const record = {
            ...input,
            status: 'active',
            createdAt: new Date(),
            lastLoginAt: null,
        };
        this.accounts.set(record.id, record);
        this.progressions.set(record.id, createDefaultProfile(record.id, false, getUtcDateString(), Date.now()));
        return record;
    }
    async findPlayerById(playerId) {
        return this.accounts.get(playerId) ?? null;
    }
    async findPlayerByIdentifier(identifierNormalized) {
        for (const acc of this.accounts.values()) {
            if (acc.emailNormalized === identifierNormalized ||
                acc.usernameNormalized === identifierNormalized) {
                return acc;
            }
        }
        return null;
    }
    async updateLastLogin(playerId) {
        const acc = this.accounts.get(playerId);
        if (acc) {
            acc.lastLoginAt = new Date();
        }
    }
    async getProgression(playerId) {
        const prog = this.progressions.get(playerId);
        if (!prog)
            return null;
        resetDailyMissionsIfNeeded(prog, getUtcDateString(), Date.now());
        return structuredClone(prog);
    }
    async awardRaceReward(playerId, input) {
        let prog = this.progressions.get(playerId);
        if (!prog) {
            prog = createDefaultProfile(playerId, true, getUtcDateString(), Date.now());
            this.progressions.set(playerId, prog);
        }
        return calculateAndApplyRaceReward(prog, input, getUtcDateString(), Date.now());
    }
    async purchaseSpaceship(playerId, shipId) {
        const prog = this.progressions.get(playerId);
        if (!prog)
            return { ok: false, reason: 'Profile not found.' };
        const res = purchaseSpaceship(prog, shipId);
        return res.ok
            ? { ok: true, profile: structuredClone(prog) }
            : { ok: false, reason: res.reason };
    }
    async selectSpaceship(playerId, shipId) {
        const prog = this.progressions.get(playerId);
        if (!prog)
            return { ok: false, reason: 'Profile not found.' };
        const res = selectSpaceship(prog, shipId);
        return res.ok
            ? { ok: true, profile: structuredClone(prog) }
            : { ok: false, reason: res.reason };
    }
    async claimDailyMission(playerId, missionId) {
        const prog = this.progressions.get(playerId);
        if (!prog)
            return { ok: false, coinsAwarded: 0, reason: 'Profile not found.' };
        const res = claimDailyMission(prog, missionId, getUtcDateString(), Date.now());
        return res.ok
            ? { ok: true, coinsAwarded: res.coinsAwarded, profile: structuredClone(prog) }
            : { ok: false, coinsAwarded: 0, reason: res.reason };
    }
    async createRefreshSession(session) {
        this.sessions.set(session.tokenHash, { ...session, revokedAt: null });
    }
    async findRefreshSessionByHash(tokenHash) {
        return this.sessions.get(tokenHash) ?? null;
    }
    async revokeRefreshSession(sessionId) {
        for (const s of this.sessions.values()) {
            if (s.id === sessionId) {
                s.revokedAt = new Date();
            }
        }
    }
    async revokeAllRefreshSessionsForPlayer(playerId) {
        const now = new Date();
        for (const s of this.sessions.values()) {
            if (s.playerId === playerId && !s.revokedAt) {
                s.revokedAt = now;
            }
        }
    }
}
