/**
 * Tracks active players across matchmaking queues and active race rooms
 * to prevent a player from entering multiple queues or rooms simultaneously.
 */
export class MatchmakingService {
  private static instance: MatchmakingService;
  private activePlayers = new Map<string, string>(); // playerId -> roomId

  public static getInstance(): MatchmakingService {
    if (!MatchmakingService.instance) {
      MatchmakingService.instance = new MatchmakingService();
    }
    return MatchmakingService.instance;
  }

  public isPlayerActive(playerId: string): boolean {
    return this.activePlayers.has(playerId);
  }

  public getPlayerRoom(playerId: string): string | undefined {
    return this.activePlayers.get(playerId);
  }

  public registerPlayer(playerId: string, roomId: string): boolean {
    const existingRoom = this.activePlayers.get(playerId);
    if (existingRoom && existingRoom !== roomId) {
      return false;
    }
    this.activePlayers.set(playerId, roomId);
    return true;
  }

  public unregisterPlayer(playerId: string, roomId?: string): void {
    const existingRoom = this.activePlayers.get(playerId);
    if (!roomId || existingRoom === roomId) {
      this.activePlayers.delete(playerId);
    }
  }

  public getActiveCount(): number {
    return this.activePlayers.size;
  }
}
