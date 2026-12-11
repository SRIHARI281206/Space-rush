import { Client, type Room } from 'colyseus.js';
import {
  DEFAULT_SERVER_PORT,
  RACE_ROOM_NAME,
  type AbilityType,
  type BotDifficulty,
  type Lane,
  type LaneDirection,
  type PlayerData,
  type ProjectileData,
  type RacePhase,
  type RaceResult,
} from '@obby-race/shared';
import { ProfileManager } from '../services/ProfileManager.ts';
import { AuthManager } from '../services/AuthManager.ts';

export interface OnlineStateSnapshot {
  phase: RacePhase;
  countdownSeconds: number;
  seed: number;
  totalDistance: number;
  raceElapsedMs: number;
  isBotMatch: boolean;
  isGenuineHumanMatch: boolean;
  matchmakingStatus: string;
  matchmakingRemainingMs: number;
  winnerId: string;
  players: PlayerData[];
  projectiles: ProjectileData[];
}

/**
 * Manages the WebSocket connection to the Colyseus multiplayer server.
 */
export class NetworkManager {
  private static instance: NetworkManager;

  private client: Client;
  private room: Room | null = null;
  private playerId: string;
  private inputSeq = 0;
  private joining = false;

  private constructor() {
    const serverUrl =
      (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SERVER_URL ??
      `ws://${window.location.hostname || 'localhost'}:${DEFAULT_SERVER_PORT}`;
    this.client = new Client(serverUrl);
    this.playerId = this.getOrCreatePlayerId();
  }

  public static getInstance(): NetworkManager {
    if (!NetworkManager.instance) {
      NetworkManager.instance = new NetworkManager();
    }
    return NetworkManager.instance;
  }

  private getOrCreatePlayerId(): string {
    const key = 'obby_race_player_id';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = `pilot_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  public getLocalPlayerId(): string {
    return AuthManager.getInstance().getAccountId() ?? this.playerId;
  }

  public getRoom(): Room | null {
    return this.room;
  }

  public async joinMatchmaking(
    playerName: string,
    botDifficulty: BotDifficulty = 'normal'
  ): Promise<Room> {
    if (this.joining) {
      throw new Error('Already joining a matchmaking queue.');
    }
    if (this.room) {
      await this.leaveRoom();
    }

    this.joining = true;
    try {
      this.inputSeq = 0;
      const auth = AuthManager.getInstance();
      const accessToken = auth.getAccessToken();
      this.room = await this.client.joinOrCreate(RACE_ROOM_NAME, {
        playerId: this.getLocalPlayerId(),
        playerName: auth.getAccount()?.username ?? playerName,
        shipId: ProfileManager.getInstance().getSelectedShipId(),
        ...(accessToken ? { accessToken } : {}),
        botDifficulty,
      });
      return this.room;
    } finally {
      this.joining = false;
    }
  }

  public sendLaneChange(direction: LaneDirection): void {
    if (!this.room) return;
    this.inputSeq += 1;
    this.room.send('lane_change', {
      type: 'lane_change',
      direction,
      seq: this.inputSeq,
      timestamp: Date.now(),
    });
  }

  public sendAbility(ability: AbilityType): void {
    if (!this.room) return;
    this.inputSeq += 1;
    this.room.send(ability, {
      type: ability,
      seq: this.inputSeq,
      timestamp: Date.now(),
    });
  }

  public sendAttack(): void {
    this.sendAbility('attack');
  }

  public readSnapshot(): OnlineStateSnapshot | null {
    if (!this.room || !this.room.state) return null;
    const s = this.room.state as unknown as {
      phase: RacePhase;
      countdownSeconds: number;
      seed: number;
      totalDistance: number;
      raceElapsedMs: number;
      isBotMatch: boolean;
      isGenuineHumanMatch: boolean;
      matchmakingStatus: string;
      matchmakingRemainingMs: number;
      winnerId: string;
      players: { forEach: (cb: (p: Record<string, unknown>) => void) => void };
      projectiles?: { forEach: (cb: (pr: Record<string, unknown>) => void) => void };
    };

    const players: PlayerData[] = [];
    s.players?.forEach((p) => {
      const id = String(p.id ?? '');
      players.push({
        id,
        slotIndex: Number(p.slotIndex ?? 0) === 0 ? 0 : 1,
        name: String(p.name ?? 'Pilot'),
        isBot: Boolean(p.isBot),
        isLocal: id === this.playerId,
        connected: Boolean(p.connected),
        lane: Number(p.lane ?? 1) as Lane,
        lanePosition: Number(p.lanePosition ?? 1),
        distance: Number(p.distance ?? 0),
        speed: Number(p.speed ?? 0),
        finished: Boolean(p.finished),
        finishTimeMs: Number(p.finishTimeMs ?? 0),
        rank: Number(p.rank ?? 1),
        colorHex: Number(p.colorHex ?? 0x00e5ff),
        shipId: String(p.shipId ?? 'interceptor'),
        isJumping: Boolean(p.isJumping),
        jumpStartTime: Number(p.jumpStartTime ?? 0),
        jumpCooldownUntil: Number(p.jumpCooldownUntil ?? 0),
        isRolling: Boolean(p.isRolling),
        rollStartTime: Number(p.rollStartTime ?? 0),
        rollCooldownUntil: Number(p.rollCooldownUntil ?? 0),
        recoveryUntil: Number(p.recoveryUntil ?? 0),
        lastHitTime: Number(p.lastHitTime ?? 0),
        lastHitObstacleId: String(p.lastHitObstacleId ?? ''),
        attackCooldownUntil: Number(p.attackCooldownUntil ?? 0),
        lastAttackTime: Number(p.lastAttackTime ?? 0),
        lastAttackerHitTime: Number(p.lastAttackerHitTime ?? 0),
      });
    });

    players.sort((a, b) => a.slotIndex - b.slotIndex);

    const projectiles: ProjectileData[] = [];
    s.projectiles?.forEach((pr) => {
      projectiles.push({
        id: String(pr.id ?? ''),
        ownerId: String(pr.ownerId ?? ''),
        lane: Number(pr.lane ?? 1) as Lane,
        distance: Number(pr.distance ?? 0),
        speed: Number(pr.speed ?? 1150),
        colorHex: Number(pr.colorHex ?? 0x00e5ff),
        createdAt: Number(pr.createdAt ?? 0),
        expiresAt: Number(pr.expiresAt ?? 0),
        active: Boolean(pr.active ?? true),
      });
    });

    return {
      phase: s.phase,
      countdownSeconds: s.countdownSeconds,
      seed: s.seed,
      totalDistance: s.totalDistance,
      raceElapsedMs: s.raceElapsedMs,
      isBotMatch: s.isBotMatch,
      isGenuineHumanMatch: s.isGenuineHumanMatch,
      matchmakingStatus: s.matchmakingStatus,
      matchmakingRemainingMs: s.matchmakingRemainingMs,
      winnerId: s.winnerId,
      players,
      projectiles,
    };
  }

  public onRaceFinished(cb: (result: RaceResult) => void): void {
    this.room?.onMessage('race_finished', cb);
  }

  public async leaveRoom(): Promise<void> {
    if (this.room) {
      const r = this.room;
      this.room = null;
      try {
        await r.leave(true);
      } catch {
        // Ignore already-closed room errors
      }
    }
  }
}
