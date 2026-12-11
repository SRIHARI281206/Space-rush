/**
 * Tracks active players across matchmaking queues and active race rooms
 * to prevent a player from entering multiple queues or rooms simultaneously.
 */
export class MatchmakingService {
    constructor() {
        this.activePlayers = new Map(); // playerId -> roomId
    }
    static getInstance() {
        if (!MatchmakingService.instance) {
            MatchmakingService.instance = new MatchmakingService();
        }
        return MatchmakingService.instance;
    }
    isPlayerActive(playerId) {
        return this.activePlayers.has(playerId);
    }
    getPlayerRoom(playerId) {
        return this.activePlayers.get(playerId);
    }
    registerPlayer(playerId, roomId) {
        const existingRoom = this.activePlayers.get(playerId);
        if (existingRoom && existingRoom !== roomId) {
            return false;
        }
        this.activePlayers.set(playerId, roomId);
        return true;
    }
    unregisterPlayer(playerId, roomId) {
        const existingRoom = this.activePlayers.get(playerId);
        if (!roomId || existingRoom === roomId) {
            this.activePlayers.delete(playerId);
        }
    }
    getActiveCount() {
        return this.activePlayers.size;
    }
}
