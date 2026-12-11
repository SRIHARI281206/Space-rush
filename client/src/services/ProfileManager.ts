import {
  SPACESHIP_CATALOG,
  calculateAndApplyRaceReward,
  claimDailyMission,
  createDefaultProfile,
  getSpaceshipDefinition,
  getUtcDateString,
  purchaseSpaceship,
  resetDailyMissionsIfNeeded,
  selectSpaceship,
  type PlayerProfileData,
  type RaceResult,
  type RaceRewardSummary,
  type SpaceshipDefinition,
} from '@obby-race/shared';

const STORAGE_KEY = 'obby_race_profile_v1';

/**
 * Client-side persistent guest profile manager (localStorage) powered by the
 * central shared economy engine.
 */
export class ProfileManager {
  private static instance: ProfileManager;
  private profile: PlayerProfileData;

  private constructor() {
    this.profile = this.loadProfile();
    if (resetDailyMissionsIfNeeded(this.profile, getUtcDateString(), Date.now())) {
      this.saveProfile();
    }
  }

  public static getInstance(): ProfileManager {
    if (!ProfileManager.instance) {
      ProfileManager.instance = new ProfileManager();
    }
    return ProfileManager.instance;
  }

  private getOrCreateLocalPlayerId(): string {
    const key = 'obby_race_player_id';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = `pilot_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  private loadProfile(): PlayerProfileData {
    const playerId = this.getOrCreateLocalPlayerId();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PlayerProfileData;
        if (parsed && Array.isArray(parsed.unlockedShips) && Array.isArray(parsed.missions)) {
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt storage
    }
    const fresh = createDefaultProfile(playerId, true, getUtcDateString(), Date.now());
    this.saveProfile(fresh);
    return fresh;
  }

  private saveProfile(target = this.profile): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    } catch {
      // Ignore storage quota errors
    }
  }

  public getProfile(): PlayerProfileData {
    if (resetDailyMissionsIfNeeded(this.profile, getUtcDateString(), Date.now())) {
      this.saveProfile();
    }
    return this.profile;
  }

  public getSelectedShip(): SpaceshipDefinition {
    return getSpaceshipDefinition(this.profile.selectedShipId);
  }

  public getSelectedShipId(): string {
    return this.getSelectedShip().id;
  }

  public getCatalog(): SpaceshipDefinition[] {
    return SPACESHIP_CATALOG;
  }

  public buyShip(shipId: string): { ok: boolean; reason?: string } {
    const res = purchaseSpaceship(this.profile, shipId);
    if (res.ok) {
      this.saveProfile();
    }
    return res;
  }

  public equipShip(shipId: string): { ok: boolean; reason?: string } {
    const res = selectSpaceship(this.profile, shipId);
    if (res.ok) {
      this.saveProfile();
    }
    return res;
  }

  public claimMission(missionId: string): {
    ok: boolean;
    coinsAwarded: number;
    reason?: string;
  } {
    const res = claimDailyMission(
      this.profile,
      missionId,
      getUtcDateString(),
      Date.now()
    );
    if (res.ok) {
      this.saveProfile();
    }
    return res;
  }

  /**
   * Applies race completion rewards once per unique raceId.
   * Online mode strictly uses server-validated rewards from serverRewardsByPlayerId
   * and never computes or trusts client-side online rewards independently.
   */
  public applyRaceResult(result: RaceResult): RaceRewardSummary {
    const raceId =
      result.raceId ??
      `${result.mode}_${result.seed}_${result.durationMs}`;

    const localPlayer =
      result.players.find((p) => p.isLocal) ?? result.players[0];

    if (result.mode === 'online') {
      const serverSummary = localPlayer
        ? result.serverRewardsByPlayerId?.[localPlayer.id]
        : undefined;

      if (!serverSummary) {
        return {
          raceId,
          alreadyRewarded: false,
          abandoned: true,
          completionCoins: 0,
          placementCoins: 0,
          personalBestCoins: 0,
          totalCoinsEarned: 0,
          isNewPersonalBest: false,
          previousBestTimeMs: this.profile.bestRaceTimeMs,
          newBestTimeMs: this.profile.bestRaceTimeMs,
          updatedCoins: this.profile.coins,
          excludedFromHumanLeaderboards: result.isBotMatch,
        };
      }

      resetDailyMissionsIfNeeded(this.profile, getUtcDateString(), Date.now());

      if (
        serverSummary.alreadyRewarded ||
        serverSummary.abandoned ||
        this.profile.rewardedRaceIds.includes(serverSummary.raceId)
      ) {
        return {
          ...serverSummary,
          alreadyRewarded: true,
          totalCoinsEarned: 0,
          updatedCoins: this.profile.coins,
        };
      }

      const prevBest = this.profile.bestRaceTimeMs;
      const clientPB =
        serverSummary.newBestTimeMs > 0 &&
        (prevBest === 0 || serverSummary.newBestTimeMs < prevBest);

      this.profile.coins += serverSummary.totalCoinsEarned;
      this.profile.racesCompleted += 1;
      if ((localPlayer?.rank ?? 2) === 1) {
        this.profile.wins += 1;
      } else {
        this.profile.losses += 1;
      }
      if (clientPB) {
        this.profile.bestRaceTimeMs = serverSummary.newBestTimeMs;
      }
      this.profile.totalDistance += Math.max(0, Math.round(localPlayer?.distance ?? 0));
      this.profile.rewardedRaceIds.push(serverSummary.raceId);
      if (this.profile.rewardedRaceIds.length > 50) {
        this.profile.rewardedRaceIds.shift();
      }

      for (const m of this.profile.missions) {
        if (m.metric === 'racesCompleted') {
          m.progress = Math.min(m.target, m.progress + 1);
        } else if (m.metric === 'wins' && (localPlayer?.rank ?? 2) === 1) {
          m.progress = Math.min(m.target, m.progress + 1);
        } else if (m.metric === 'distance') {
          m.progress = Math.min(
            m.target,
            m.progress + Math.max(0, Math.round(localPlayer?.distance ?? 0))
          );
        }
      }

      this.saveProfile();
      return {
        ...serverSummary,
        previousBestTimeMs: prevBest,
        newBestTimeMs: this.profile.bestRaceTimeMs,
        updatedCoins: this.profile.coins,
      };
    }

    const summary = calculateAndApplyRaceReward(
      this.profile,
      {
        raceId,
        finished: Boolean(localPlayer?.finished),
        rank: localPlayer?.rank ?? 2,
        finishTimeMs: localPlayer?.finishTimeMs ?? 0,
        distance: localPlayer?.distance ?? 0,
        isBotMatch: result.isBotMatch,
      },
      getUtcDateString(),
      Date.now()
    );

    if (!summary.alreadyRewarded && !summary.abandoned) {
      this.saveProfile();
    }
    return summary;
  }
}
