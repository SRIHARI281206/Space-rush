import crypto from 'node:crypto';
import { calculateAndApplyRaceReward, claimDailyMission, createDefaultProfile, getUtcDateString, purchaseSpaceship, resetDailyMissionsIfNeeded, selectSpaceship, } from '@obby-race/shared';
/**
 * PostgreSQL-backed transactional repository for persistent player accounts,
 * progression, reward transaction ledger, and refresh sessions.
 */
export class PostgresProfileRepository {
    constructor(pool) {
        this.pool = pool;
    }
    mapAccount(row) {
        return {
            id: String(row.id),
            emailNormalized: String(row.email_normalized),
            username: String(row.username),
            usernameNormalized: String(row.username_normalized),
            passwordHash: String(row.password_hash),
            status: String(row.status),
            createdAt: new Date(String(row.created_at)),
            lastLoginAt: row.last_login_at ? new Date(String(row.last_login_at)) : null,
        };
    }
    mapProgression(row) {
        return {
            playerId: String(row.player_id),
            isGuest: false,
            coins: Number(row.coins),
            racesCompleted: Number(row.races_completed),
            wins: Number(row.wins),
            losses: Number(row.losses),
            bestRaceTimeMs: Number(row.best_race_time_ms),
            totalDistance: Number(row.total_distance),
            unlockedShips: Array.isArray(row.unlocked_ships)
                ? row.unlocked_ships
                : ['interceptor'],
            selectedShipId: String(row.selected_ship_id),
            dailyMissionDate: String(row.daily_mission_date),
            lastMissionResetTimestamp: Number(row.last_mission_reset_ts),
            missions: row.missions ?? [],
            rewardedRaceIds: [],
        };
    }
    async createPlayer(input) {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            const res = await client.query(`INSERT INTO players (id, email_normalized, username, username_normalized, password_hash)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`, [
                input.id,
                input.emailNormalized,
                input.username,
                input.usernameNormalized,
                input.passwordHash,
            ]);
            const def = createDefaultProfile(input.id, false, getUtcDateString(), Date.now());
            await client.query(`INSERT INTO player_progression (
           player_id, coins, races_completed, wins, losses, best_race_time_ms,
           total_distance, unlocked_ships, selected_ship_id,
           daily_mission_date, last_mission_reset_ts, missions
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [
                def.playerId,
                def.coins,
                def.racesCompleted,
                def.wins,
                def.losses,
                def.bestRaceTimeMs,
                def.totalDistance,
                def.unlockedShips,
                def.selectedShipId,
                def.dailyMissionDate,
                def.lastMissionResetTimestamp,
                JSON.stringify(def.missions),
            ]);
            await client.query('COMMIT');
            return this.mapAccount(res.rows[0]);
        }
        catch (err) {
            await client.query('ROLLBACK');
            const pgErr = err;
            if (pgErr?.code === '23505') {
                if (pgErr.constraint?.includes('email'))
                    throw new Error('DUPLICATE_EMAIL');
                throw new Error('DUPLICATE_USERNAME');
            }
            throw err;
        }
        finally {
            client.release();
        }
    }
    async findPlayerById(playerId) {
        const res = await this.pool.query('SELECT * FROM players WHERE id = $1', [playerId]);
        return res.rowCount ? this.mapAccount(res.rows[0]) : null;
    }
    async findPlayerByIdentifier(identifierNormalized) {
        const res = await this.pool.query(`SELECT * FROM players
       WHERE email_normalized = $1 OR username_normalized = $1
       LIMIT 1`, [identifierNormalized]);
        return res.rowCount ? this.mapAccount(res.rows[0]) : null;
    }
    async updateLastLogin(playerId) {
        await this.pool.query('UPDATE players SET last_login_at = NOW() WHERE id = $1', [playerId]);
    }
    async getProgression(playerId) {
        const res = await this.pool.query('SELECT * FROM player_progression WHERE player_id = $1', [playerId]);
        if (!res.rowCount)
            return null;
        const prog = this.mapProgression(res.rows[0]);
        if (resetDailyMissionsIfNeeded(prog, getUtcDateString(), Date.now())) {
            await this.pool.query(`UPDATE player_progression
         SET daily_mission_date = $2, last_mission_reset_ts = $3, missions = $4, updated_at = NOW()
         WHERE player_id = $1`, [
                playerId,
                prog.dailyMissionDate,
                prog.lastMissionResetTimestamp,
                JSON.stringify(prog.missions),
            ]);
        }
        return prog;
    }
    async awardRaceReward(playerId, input) {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            const progRes = await client.query('SELECT * FROM player_progression WHERE player_id = $1 FOR UPDATE', [playerId]);
            if (!progRes.rowCount) {
                await client.query('ROLLBACK');
                throw new Error('Progression record not found');
            }
            const prog = this.mapProgression(progRes.rows[0]);
            // Database uniqueness check for duplicate race reward prevention
            const txCheck = await client.query(`SELECT 1 FROM reward_transactions
         WHERE player_id = $1 AND race_id = $2 AND reason = 'race_completion'`, [playerId, input.raceId]);
            if (txCheck.rowCount && txCheck.rowCount > 0) {
                prog.rewardedRaceIds.push(input.raceId);
            }
            const summary = calculateAndApplyRaceReward(prog, input, getUtcDateString(), Date.now());
            if (!summary.alreadyRewarded && !summary.abandoned) {
                await client.query(`INSERT INTO reward_transactions (id, player_id, race_id, amount, reason)
           VALUES ($1, $2, $3, $4, 'race_completion')`, [crypto.randomUUID(), playerId, input.raceId, summary.totalCoinsEarned]);
                await client.query(`UPDATE player_progression
           SET coins = $2, races_completed = $3, wins = $4, losses = $5,
               best_race_time_ms = $6, total_distance = $7,
               daily_mission_date = $8, last_mission_reset_ts = $9,
               missions = $10, updated_at = NOW()
           WHERE player_id = $1`, [
                    playerId,
                    prog.coins,
                    prog.racesCompleted,
                    prog.wins,
                    prog.losses,
                    prog.bestRaceTimeMs,
                    prog.totalDistance,
                    prog.dailyMissionDate,
                    prog.lastMissionResetTimestamp,
                    JSON.stringify(prog.missions),
                ]);
            }
            await client.query('COMMIT');
            return summary;
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
    async purchaseSpaceship(playerId, shipId) {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            const res = await client.query('SELECT * FROM player_progression WHERE player_id = $1 FOR UPDATE', [playerId]);
            if (!res.rowCount) {
                await client.query('ROLLBACK');
                return { ok: false, reason: 'Profile not found.' };
            }
            const prog = this.mapProgression(res.rows[0]);
            const outcome = purchaseSpaceship(prog, shipId);
            if (!outcome.ok) {
                await client.query('ROLLBACK');
                return { ok: false, reason: outcome.reason };
            }
            await client.query(`UPDATE player_progression
         SET coins = $2, unlocked_ships = $3, selected_ship_id = $4, updated_at = NOW()
         WHERE player_id = $1`, [playerId, prog.coins, prog.unlockedShips, prog.selectedShipId]);
            await client.query('COMMIT');
            return { ok: true, profile: prog };
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
    async selectSpaceship(playerId, shipId) {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            const res = await client.query('SELECT * FROM player_progression WHERE player_id = $1 FOR UPDATE', [playerId]);
            if (!res.rowCount) {
                await client.query('ROLLBACK');
                return { ok: false, reason: 'Profile not found.' };
            }
            const prog = this.mapProgression(res.rows[0]);
            const outcome = selectSpaceship(prog, shipId);
            if (!outcome.ok) {
                await client.query('ROLLBACK');
                return { ok: false, reason: outcome.reason };
            }
            await client.query(`UPDATE player_progression
         SET selected_ship_id = $2, updated_at = NOW()
         WHERE player_id = $1`, [playerId, prog.selectedShipId]);
            await client.query('COMMIT');
            return { ok: true, profile: prog };
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
    async claimDailyMission(playerId, missionId) {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            const res = await client.query('SELECT * FROM player_progression WHERE player_id = $1 FOR UPDATE', [playerId]);
            if (!res.rowCount) {
                await client.query('ROLLBACK');
                return { ok: false, coinsAwarded: 0, reason: 'Profile not found.' };
            }
            const prog = this.mapProgression(res.rows[0]);
            const outcome = claimDailyMission(prog, missionId, getUtcDateString(), Date.now());
            if (!outcome.ok) {
                await client.query('ROLLBACK');
                return { ok: false, coinsAwarded: 0, reason: outcome.reason };
            }
            await client.query(`INSERT INTO reward_transactions (id, player_id, race_id, amount, reason)
         VALUES ($1, $2, $3, $4, 'mission_claim')`, [
                crypto.randomUUID(),
                playerId,
                `mission_${missionId}_${prog.dailyMissionDate}`,
                outcome.coinsAwarded,
            ]);
            await client.query(`UPDATE player_progression
         SET coins = $2, daily_mission_date = $3, last_mission_reset_ts = $4,
             missions = $5, updated_at = NOW()
         WHERE player_id = $1`, [
                playerId,
                prog.coins,
                prog.dailyMissionDate,
                prog.lastMissionResetTimestamp,
                JSON.stringify(prog.missions),
            ]);
            await client.query('COMMIT');
            return { ok: true, coinsAwarded: outcome.coinsAwarded, profile: prog };
        }
        catch (err) {
            await client.query('ROLLBACK');
            throw err;
        }
        finally {
            client.release();
        }
    }
    async createRefreshSession(session) {
        await this.pool.query(`INSERT INTO refresh_sessions (id, player_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`, [session.id, session.playerId, session.tokenHash, session.expiresAt]);
    }
    async findRefreshSessionByHash(tokenHash) {
        const res = await this.pool.query('SELECT * FROM refresh_sessions WHERE token_hash = $1 LIMIT 1', [tokenHash]);
        if (!res.rowCount)
            return null;
        const row = res.rows[0];
        return {
            id: String(row.id),
            playerId: String(row.player_id),
            tokenHash: String(row.token_hash),
            expiresAt: new Date(String(row.expires_at)),
            revokedAt: row.revoked_at ? new Date(String(row.revoked_at)) : null,
        };
    }
    async revokeRefreshSession(sessionId) {
        await this.pool.query('UPDATE refresh_sessions SET revoked_at = NOW() WHERE id = $1', [sessionId]);
    }
    async revokeAllRefreshSessionsForPlayer(playerId) {
        await this.pool.query('UPDATE refresh_sessions SET revoked_at = NOW() WHERE player_id = $1 AND revoked_at IS NULL', [playerId]);
    }
}
