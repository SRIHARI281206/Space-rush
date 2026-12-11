import colyseus from 'colyseus';
const { Room } = colyseus;
import { BASE_SPEED, BOT_DIFFICULTIES, DEFAULT_LANE, DISCONNECT_GRACE_PERIOD_MS, MATCHMAKING_TIMEOUT_MS, RACE_DISTANCE, SERVER_TICK_RATE, SHIP_COLORS, SPACESHIP_CATALOG, createProjectile, generateCourse, generateMatchSeed, stepProjectilesAndCollisions, } from '@obby-race/shared';
import { PlayerState, ProjectileState, RaceState } from './schema/PlayerState.js';
import { MovementSystem } from '../systems/MovementSystem.js';
import { RaceStateManager } from '../systems/RaceStateManager.js';
import { BotController } from '../ai/BotController.js';
import { MatchmakingService } from '../services/MatchmakingService.js';
import { AuthService } from '../services/AuthService.js';
import { ProfileService } from '../services/ProfileService.js';
export class RaceRoom extends Room {
    constructor() {
        super(...arguments);
        this.maxClients = 2;
        this.movementSystem = new MovementSystem();
        this.raceStateManager = new RaceStateManager();
        this.botController = new BotController('normal');
        this.matchmaking = MatchmakingService.getInstance();
        this.matchmakingTimer = null;
        this.matchmakingCountdownInterval = null;
        this.clientToPlayerId = new Map();
        this.clientIdentityBySession = new Map();
        this.authenticatedPlayerIds = new Set();
        this.matchmakingTimeoutMs = MATCHMAKING_TIMEOUT_MS;
        this.projectileSeq = 0;
        this.finishBroadcasted = false;
    }
    onCreate(options) {
        const state = new RaceState();
        state.seed = generateMatchSeed();
        state.totalDistance = RACE_DISTANCE;
        state.phase = 'waiting';
        state.matchmakingStatus = 'searching';
        const requestedDiff = options?.botDifficulty;
        if (requestedDiff && BOT_DIFFICULTIES.includes(requestedDiff)) {
            state.botDifficulty = requestedDiff;
            this.botController.setDifficulty(requestedDiff);
        }
        if (typeof options?.matchmakingTimeoutMs === 'number' &&
            options.matchmakingTimeoutMs >= 500 &&
            options.matchmakingTimeoutMs <= 30000) {
            this.matchmakingTimeoutMs = options.matchmakingTimeoutMs;
        }
        state.matchmakingRemainingMs = this.matchmakingTimeoutMs;
        this.setState(state);
        this.course = generateCourse(state.seed, state.totalDistance);
        this.onMessage('lane_change', (client, message) => {
            if (this.state.phase !== 'racing')
                return;
            const playerId = this.clientToPlayerId.get(client.sessionId);
            if (!playerId)
                return;
            const player = this.state.players.get(playerId);
            if (!player)
                return;
            this.movementSystem.handleLaneInput(player, message?.direction, message?.seq, Date.now());
        });
        this.onMessage('jump', (client, message) => {
            if (this.state.phase !== 'racing')
                return;
            const playerId = this.clientToPlayerId.get(client.sessionId);
            if (!playerId)
                return;
            const player = this.state.players.get(playerId);
            if (!player)
                return;
            this.movementSystem.handleJumpInput(player, message?.seq, this.state.raceElapsedMs, Date.now());
        });
        this.onMessage('roll', (client, message) => {
            if (this.state.phase !== 'racing')
                return;
            const playerId = this.clientToPlayerId.get(client.sessionId);
            if (!playerId)
                return;
            const player = this.state.players.get(playerId);
            if (!player)
                return;
            this.movementSystem.handleRollInput(player, message?.seq, this.state.raceElapsedMs, Date.now());
        });
        this.onMessage('attack', (client, message) => {
            if (this.state.phase !== 'racing')
                return;
            const playerId = this.clientToPlayerId.get(client.sessionId);
            if (!playerId)
                return;
            const player = this.state.players.get(playerId);
            if (!player)
                return;
            const activated = this.movementSystem.handleAttackInput(player, message?.seq, this.state.raceElapsedMs, Date.now());
            if (!activated)
                return;
            this.projectileSeq += 1;
            const projData = createProjectile(player, this.state.raceElapsedMs, this.projectileSeq);
            const proj = new ProjectileState();
            proj.id = projData.id;
            proj.ownerId = projData.ownerId;
            proj.lane = projData.lane;
            proj.distance = projData.distance;
            proj.speed = projData.speed;
            proj.colorHex = projData.colorHex;
            proj.createdAt = projData.createdAt;
            proj.expiresAt = projData.expiresAt;
            proj.active = true;
            this.state.projectiles.set(proj.id, proj);
        });
        const tickMs = Math.round(1000 / SERVER_TICK_RATE);
        this.setSimulationInterval((dtMs) => this.update(dtMs), tickMs);
    }
    async onAuth(client, options) {
        let playerId;
        let username;
        let shipId = SPACESHIP_CATALOG[0].id;
        let isAuthenticated = false;
        if (typeof options?.accessToken === 'string' && options.accessToken.trim()) {
            const payload = AuthService.getInstance().verifyAccessToken(options.accessToken.trim());
            const profile = await ProfileService.getInstance().getAccountProfile(payload.sub);
            if (!profile) {
                throw new Error('Authenticated account profile not found.');
            }
            playerId = payload.sub;
            username = payload.username;
            shipId = profile.unlockedShips.includes(profile.selectedShipId)
                ? profile.selectedShipId
                : SPACESHIP_CATALOG[0].id;
            isAuthenticated = true;
        }
        else {
            // Guest online play: temporary identity, validated cosmetic shipId, no persistent account rewards
            playerId = options?.playerId?.trim() || `guest_${client.sessionId}`;
            username = (options?.playerName?.trim() || 'Guest Pilot').slice(0, 20);
            const validGuestShip = SPACESHIP_CATALOG.find((s) => s.id === options?.shipId);
            shipId = validGuestShip ? validGuestShip.id : SPACESHIP_CATALOG[0].id;
        }
        if (this.matchmaking.isPlayerActive(playerId)) {
            const existingRoom = this.matchmaking.getPlayerRoom(playerId);
            if (existingRoom && existingRoom !== this.roomId) {
                throw new Error('Player is already in another active matchmaking queue or race room.');
            }
        }
        this.clientIdentityBySession.set(client.sessionId, {
            playerId,
            username,
            shipId,
            isAuthenticated,
        });
        return true;
    }
    onJoin(client) {
        const identity = this.clientIdentityBySession.get(client.sessionId);
        const playerId = identity?.playerId ?? `guest_${client.sessionId}`;
        this.matchmaking.registerPlayer(playerId, this.roomId);
        this.clientToPlayerId.set(client.sessionId, playerId);
        if (identity?.isAuthenticated) {
            this.authenticatedPlayerIds.add(playerId);
        }
        // Reconnection check: if player already exists in state
        const existing = this.state.players.get(playerId);
        if (existing) {
            existing.connected = true;
            existing.isBot = false;
            return;
        }
        const slotIndex = this.state.players.size === 0 ? 0 : 1;
        const player = new PlayerState();
        player.id = playerId;
        player.slotIndex = slotIndex;
        player.name = identity?.username ?? `Pilot ${slotIndex + 1}`;
        player.isBot = false;
        player.connected = true;
        player.lane = DEFAULT_LANE;
        player.lanePosition = DEFAULT_LANE;
        player.distance = 0;
        player.speed = BASE_SPEED;
        player.colorHex = slotIndex === 0 ? SHIP_COLORS.PLAYER_1 : SHIP_COLORS.PLAYER_2;
        player.shipId = identity?.shipId ?? SPACESHIP_CATALOG[0].id;
        player.rank = slotIndex + 1;
        this.state.players.set(playerId, player);
        if (this.state.players.size === 1) {
            this.startMatchmakingTimer();
        }
        else if (this.state.players.size === 2) {
            this.clearMatchmakingTimers();
            this.lock();
            this.state.isBotMatch = false;
            this.state.isGenuineHumanMatch = true;
            this.state.matchmakingStatus = 'opponent_found';
            this.state.matchmakingRemainingMs = 0;
            this.raceStateManager.startCountdown(this.state);
        }
    }
    startMatchmakingTimer() {
        this.clearMatchmakingTimers();
        const startedAt = Date.now();
        this.state.matchmakingStatus = 'searching';
        this.state.matchmakingRemainingMs = this.matchmakingTimeoutMs;
        this.matchmakingCountdownInterval = setInterval(() => {
            const elapsed = Date.now() - startedAt;
            this.state.matchmakingRemainingMs = Math.max(0, this.matchmakingTimeoutMs - elapsed);
        }, 250);
        this.matchmakingTimer = setTimeout(() => {
            this.clearMatchmakingTimers();
            if (this.state.phase !== 'waiting' || this.state.players.size >= 2) {
                return;
            }
            this.spawnBotOpponent();
            this.lock();
            this.raceStateManager.startCountdown(this.state);
        }, this.matchmakingTimeoutMs);
    }
    spawnBotOpponent() {
        const botId = `bot_${this.roomId}`;
        const bot = new PlayerState();
        bot.id = botId;
        bot.slotIndex = 1;
        bot.name = `Bot (${this.state.botDifficulty.toUpperCase()})`;
        bot.isBot = true;
        bot.connected = true;
        bot.lane = DEFAULT_LANE;
        bot.lanePosition = DEFAULT_LANE;
        bot.distance = 0;
        bot.speed = BASE_SPEED;
        bot.colorHex = SHIP_COLORS.BOT;
        bot.rank = 2;
        this.state.players.set(botId, bot);
        this.state.isBotMatch = true;
        this.state.isGenuineHumanMatch = false;
        this.state.matchmakingStatus = 'bot_fallback';
        this.state.matchmakingRemainingMs = 0;
    }
    clearMatchmakingTimers() {
        if (this.matchmakingTimer) {
            clearTimeout(this.matchmakingTimer);
            this.matchmakingTimer = null;
        }
        if (this.matchmakingCountdownInterval) {
            clearInterval(this.matchmakingCountdownInterval);
            this.matchmakingCountdownInterval = null;
        }
    }
    update(dtMs) {
        const dtSeconds = Math.min(dtMs, 100) / 1000;
        if (this.state.phase === 'racing') {
            const allPlayers = [];
            const activeProjectiles = [];
            this.state.players.forEach((pl) => allPlayers.push(pl));
            this.state.projectiles.forEach((pr) => activeProjectiles.push(pr));
            this.state.players.forEach((player) => {
                if (player.isBot) {
                    const action = this.botController.updateBot(player, dtMs, this.course, this.state.raceElapsedMs, allPlayers, activeProjectiles);
                    if (action.shouldFire) {
                        this.projectileSeq += 1;
                        const projData = createProjectile(player, this.state.raceElapsedMs, this.projectileSeq);
                        const proj = new ProjectileState();
                        proj.id = projData.id;
                        proj.ownerId = projData.ownerId;
                        proj.lane = projData.lane;
                        proj.distance = projData.distance;
                        proj.speed = projData.speed;
                        proj.colorHex = projData.colorHex;
                        proj.createdAt = projData.createdAt;
                        proj.expiresAt = projData.expiresAt;
                        proj.active = true;
                        this.state.projectiles.set(proj.id, proj);
                    }
                }
                const prevDistance = player.distance;
                this.movementSystem.stepPlayer(player, dtSeconds, this.state.raceElapsedMs, this.state.totalDistance);
                this.movementSystem.stepAbilities(player, this.state.raceElapsedMs);
                this.movementSystem.checkCollisions(player, prevDistance, this.course.obstacles, this.state.raceElapsedMs);
            });
            // Server-authoritative projectile advancement & hit detection
            const projList = [];
            const playerList = [];
            this.state.projectiles.forEach((p) => projList.push(p));
            this.state.players.forEach((pl) => playerList.push(pl));
            if (projList.length > 0) {
                stepProjectilesAndCollisions(projList, playerList, dtSeconds, this.state.raceElapsedMs, this.state.totalDistance);
                for (const p of projList) {
                    if (!p.active) {
                        this.state.projectiles.delete(p.id);
                    }
                }
            }
        }
        const justFinished = this.raceStateManager.tickPhase(this.state, dtMs);
        if (justFinished && !this.finishBroadcasted) {
            this.finishBroadcasted = true;
            void this.raceStateManager
                .buildResult(this.state, `online_${this.roomId}_${this.state.seed}`, this.authenticatedPlayerIds)
                .then((result) => {
                this.broadcast('race_finished', result);
            })
                .catch((err) => {
                console.error('[RaceRoom] Failed to build/persist race result:', err);
            });
        }
    }
    async onLeave(client, consented) {
        const playerId = this.clientToPlayerId.get(client.sessionId);
        if (!playerId)
            return;
        const player = this.state.players.get(playerId);
        if (!player) {
            this.matchmaking.unregisterPlayer(playerId, this.roomId);
            return;
        }
        player.connected = false;
        if (this.state.phase === 'waiting') {
            this.state.players.delete(playerId);
            this.matchmaking.unregisterPlayer(playerId, this.roomId);
            this.clientToPlayerId.delete(client.sessionId);
            this.clearMatchmakingTimers();
            return;
        }
        if (!consented && (this.state.phase === 'countdown' || this.state.phase === 'racing')) {
            try {
                await this.allowReconnection(client, DISCONNECT_GRACE_PERIOD_MS / 1000);
                player.connected = true;
                return;
            }
            catch {
                // Reconnection grace period expired -> convert disconnected human into a bot
                player.isBot = true;
                player.name = `${player.name} (Bot)`;
                this.state.isBotMatch = true;
                this.state.isGenuineHumanMatch = false;
                this.matchmaking.unregisterPlayer(playerId, this.roomId);
                this.clientToPlayerId.delete(client.sessionId);
            }
        }
        else {
            if (this.state.phase === 'racing' || this.state.phase === 'countdown') {
                player.isBot = true;
                player.name = `${player.name} (Bot)`;
                this.state.isBotMatch = true;
                this.state.isGenuineHumanMatch = false;
            }
            this.matchmaking.unregisterPlayer(playerId, this.roomId);
            this.clientToPlayerId.delete(client.sessionId);
        }
    }
    onDispose() {
        this.clearMatchmakingTimers();
        this.state.players.forEach((player) => {
            if (!player.isBot) {
                this.matchmaking.unregisterPlayer(player.id, this.roomId);
            }
            this.movementSystem.clearPlayer(player.id);
            this.botController.removeBot(player.id);
        });
        this.clientToPlayerId.clear();
        this.clientIdentityBySession.clear();
        this.authenticatedPlayerIds.clear();
    }
}
