import {
  calculateAndApplyRaceReward,
  claimDailyMission,
  createDefaultProfile,
  getUtcDateString,
  purchaseSpaceship,
  resetDailyMissionsIfNeeded,
  selectSpaceship,
  type PlayerProfileData,
  type RaceRewardInput,
  type RaceRewardSummary,
} from '@obby-race/shared';
import type {
  AccountRecord,
  CreateAccountInput,
  IAccountRepository,
  RefreshSessionRecord,
} from './IAccountRepository.js';

/**
 * In-memory IAccountRepository used for isolated tests and local development
 * when PostgreSQL (DATABASE_URL) is not configured.
 */
export class InMemoryAccountRepository implements IAccountRepository {
  private accounts = new Map<string, AccountRecord>();
  private progressions = new Map<string, PlayerProfileData>();
  private sessions = new Map<string, RefreshSessionRecord>();

  public async createPlayer(input: CreateAccountInput): Promise<AccountRecord> {
    for (const acc of this.accounts.values()) {
      if (acc.emailNormalized === input.emailNormalized) {
        throw new Error('DUPLICATE_EMAIL');
      }
      if (acc.usernameNormalized === input.usernameNormalized) {
        throw new Error('DUPLICATE_USERNAME');
      }
    }

    const record: AccountRecord = {
      ...input,
      status: 'active',
      createdAt: new Date(),
      lastLoginAt: null,
    };
    this.accounts.set(record.id, record);
    this.progressions.set(
      record.id,
      createDefaultProfile(record.id, false, getUtcDateString(), Date.now())
    );
    return record;
  }

  public async findPlayerById(playerId: string): Promise<AccountRecord | null> {
    return this.accounts.get(playerId) ?? null;
  }

  public async findPlayerByIdentifier(
    identifierNormalized: string
  ): Promise<AccountRecord | null> {
    for (const acc of this.accounts.values()) {
      if (
        acc.emailNormalized === identifierNormalized ||
        acc.usernameNormalized === identifierNormalized
      ) {
        return acc;
      }
    }
    return null;
  }

  public async updateLastLogin(playerId: string): Promise<void> {
    const acc = this.accounts.get(playerId);
    if (acc) {
      acc.lastLoginAt = new Date();
    }
  }

  public async getProgression(playerId: string): Promise<PlayerProfileData | null> {
    const prog = this.progressions.get(playerId);
    if (!prog) return null;
    resetDailyMissionsIfNeeded(prog, getUtcDateString(), Date.now());
    return structuredClone(prog);
  }

  public async awardRaceReward(
    playerId: string,
    input: RaceRewardInput
  ): Promise<RaceRewardSummary> {
    let prog = this.progressions.get(playerId);
    if (!prog) {
      prog = createDefaultProfile(playerId, true, getUtcDateString(), Date.now());
      this.progressions.set(playerId, prog);
    }
    return calculateAndApplyRaceReward(prog, input, getUtcDateString(), Date.now());
  }

  public async purchaseSpaceship(
    playerId: string,
    shipId: string
  ): Promise<{ ok: boolean; profile?: PlayerProfileData; reason?: string }> {
    const prog = this.progressions.get(playerId);
    if (!prog) return { ok: false, reason: 'Profile not found.' };
    const res = purchaseSpaceship(prog, shipId);
    return res.ok
      ? { ok: true, profile: structuredClone(prog) }
      : { ok: false, reason: res.reason };
  }

  public async selectSpaceship(
    playerId: string,
    shipId: string
  ): Promise<{ ok: boolean; profile?: PlayerProfileData; reason?: string }> {
    const prog = this.progressions.get(playerId);
    if (!prog) return { ok: false, reason: 'Profile not found.' };
    const res = selectSpaceship(prog, shipId);
    return res.ok
      ? { ok: true, profile: structuredClone(prog) }
      : { ok: false, reason: res.reason };
  }

  public async claimDailyMission(
    playerId: string,
    missionId: string
  ): Promise<{ ok: boolean; coinsAwarded: number; profile?: PlayerProfileData; reason?: string }> {
    const prog = this.progressions.get(playerId);
    if (!prog) return { ok: false, coinsAwarded: 0, reason: 'Profile not found.' };
    const res = claimDailyMission(prog, missionId, getUtcDateString(), Date.now());
    return res.ok
      ? { ok: true, coinsAwarded: res.coinsAwarded, profile: structuredClone(prog) }
      : { ok: false, coinsAwarded: 0, reason: res.reason };
  }

  public async createRefreshSession(
    session: Omit<RefreshSessionRecord, 'revokedAt'>
  ): Promise<void> {
    this.sessions.set(session.tokenHash, { ...session, revokedAt: null });
  }

  public async findRefreshSessionByHash(
    tokenHash: string
  ): Promise<RefreshSessionRecord | null> {
    return this.sessions.get(tokenHash) ?? null;
  }

  public async revokeRefreshSession(sessionId: string): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.id === sessionId) {
        s.revokedAt = new Date();
      }
    }
  }

  public async revokeAllRefreshSessionsForPlayer(playerId: string): Promise<void> {
    const now = new Date();
    for (const s of this.sessions.values()) {
      if (s.playerId === playerId && !s.revokedAt) {
        s.revokedAt = now;
      }
    }
  }
}
