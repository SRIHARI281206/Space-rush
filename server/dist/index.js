import http from 'node:http';
import express from 'express';
import cors from 'cors';
import colyseus from 'colyseus';
const { Server } = colyseus;
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DEFAULT_SERVER_PORT, RACE_ROOM_NAME } from '@obby-race/shared';
import { RaceRoom } from './rooms/RaceRoom.js';
import { MatchmakingService } from './services/MatchmakingService.js';
import { initDatabase } from './db/postgres.js';
import { PostgresProfileRepository } from './repositories/PostgresProfileRepository.js';
import { InMemoryAccountRepository } from './repositories/InMemoryAccountRepository.js';
import { AuthService } from './services/AuthService.js';
import { ProfileService } from './services/ProfileService.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createProfileRouter } from './routes/profileRoutes.js';
const PORT = Number(process.env.PORT ?? DEFAULT_SERVER_PORT);
const CORS_ORIGIN = process.env.CORS_ORIGIN || true;
const app = express();
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '64kb' }));
app.get('/health', (_req, res) => {
    res.json({
        ok: true,
        service: 'ultimate-obby-race-server',
        activePlayers: MatchmakingService.getInstance().getActiveCount(),
    });
});
async function bootstrap() {
    const pool = await initDatabase();
    const repo = pool
        ? new PostgresProfileRepository(pool)
        : new InMemoryAccountRepository();
    AuthService.getInstance().setRepository(repo);
    ProfileService.getInstance().setRepository(repo);
    app.use('/api/auth', createAuthRouter());
    app.use('/api/profile', createProfileRouter());
    const httpServer = http.createServer(app);
    const gameServer = new Server({
        transport: new WebSocketTransport({
            server: httpServer,
        }),
    });
    gameServer.define(RACE_ROOM_NAME, RaceRoom);
    httpServer.listen(PORT, () => {
        console.log(`[RaceServer] Listening on ws://localhost:${PORT} (room: ${RACE_ROOM_NAME}, storage: ${pool ? 'postgresql' : 'in-memory'})`);
    });
}
bootstrap().catch((err) => {
    console.error('[RaceServer] Failed to start:', err);
    process.exit(1);
});
