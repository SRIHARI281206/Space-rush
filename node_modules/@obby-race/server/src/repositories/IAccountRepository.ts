import type {
  PlayerProfileData,
  RaceRewardInput,
  RaceRewardSummary,
} from '@obby-race/shared';

export interface AccountRecord {
  id: string;
  emailNormalized: string;
  username: string;
  usernameNormalized: string;
  passwordHash: string;
  status: string;
  createdAt: Date;
  lastLoginAt: Date | null;
}

export interface RefreshSessionRecord {
  id: string;
  playerId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface CreateAccountInput {
  id: string;
  emailNormalized: string;
  username: string;
  usernameNormalized: string;
  passwordHash: string;
}

export interface IAccountRepository {
  createPlayer(input: CreateAccountInput): Promise<AccountRecord>;
  findPlayerById(playerId: string): Promise<AccountRecord | null>;
  findPlayerByIdentifier(identifierNormalized: string): Promise<AccountRecord | null>;
  updateLastLogin(playerId: string): Promise<void>;

  getProgression(playerId: string): Promise<PlayerProfileData | null>;
  awardRaceReward(playerId: string, input: RaceRewardInput): Promise<RaceRewardSummary>;
  purchaseSpaceship(
    playerId: string,
    shipId: string
  ): Promise<{ ok: boolean; profile?: PlayerProfileData; reason?: string }>;
  selectSpaceship(
    playerId: string,
    shipId: string
  ): Promise<{ ok: boolean; profile?: PlayerProfileData; reason?: string }>;
  claimDailyMission(
    playerId: string,
    missionId: string
  ): Promise<{ ok: boolean; coinsAwarded: number; profile?: PlayerProfileData; reason?: string }>;

  createRefreshSession(session: Omit<RefreshSessionRecord, 'revokedAt'>): Promise<void>;
  findRefreshSessionByHash(tokenHash: string): Promise<RefreshSessionRecord | null>;
  revokeRefreshSession(sessionId: string): Promise<void>;
  revokeAllRefreshSessionsForPlayer(playerId: string): Promise<void>;
}
