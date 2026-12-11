import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
const BCRYPT_ROUNDS = 10;
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export class AuthService {
    constructor() {
        this.accessSecret =
            process.env.JWT_ACCESS_SECRET || crypto.randomBytes(32).toString('hex');
    }
    static getInstance() {
        if (!AuthService.instance) {
            AuthService.instance = new AuthService();
        }
        return AuthService.instance;
    }
    setRepository(repo) {
        this.repo = repo;
    }
    hashRefreshToken(token) {
        return crypto.createHash('sha256').update(token).digest('hex');
    }
    toPublicAccount(acc) {
        return {
            id: acc.id,
            username: acc.username,
            status: acc.status,
        };
    }
    signAccessToken(acc) {
        return jwt.sign({ sub: acc.id, username: acc.username }, this.accessSecret, { expiresIn: ACCESS_TOKEN_TTL });
    }
    async issueSessionTokens(acc) {
        const accessToken = this.signAccessToken(acc);
        const refreshToken = crypto.randomBytes(32).toString('hex');
        await this.repo.createRefreshSession({
            id: crypto.randomUUID(),
            playerId: acc.id,
            tokenHash: this.hashRefreshToken(refreshToken),
            expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        });
        return { accessToken, refreshToken };
    }
    verifyAccessToken(token) {
        const decoded = jwt.verify(token, this.accessSecret);
        if (typeof decoded !== 'object' ||
            decoded === null ||
            typeof decoded.sub !== 'string' ||
            typeof decoded.username !== 'string') {
            throw new Error('Invalid access token payload.');
        }
        return {
            sub: decoded.sub,
            username: decoded.username,
        };
    }
    async register(emailRaw, usernameRaw, passwordRaw) {
        if (typeof emailRaw !== 'string' ||
            typeof usernameRaw !== 'string' ||
            typeof passwordRaw !== 'string') {
            throw new Error('INVALID_INPUT:Email, username, and password are required.');
        }
        const emailNormalized = emailRaw.trim().toLowerCase();
        const username = usernameRaw.trim();
        const usernameNormalized = username.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized)) {
            throw new Error('INVALID_INPUT:Please provide a valid email address.');
        }
        if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
            throw new Error('INVALID_INPUT:Username must be 3-20 characters (letters, numbers, _ or -).');
        }
        if (passwordRaw.length < 6 || passwordRaw.length > 128) {
            throw new Error('INVALID_INPUT:Password must be between 6 and 128 characters.');
        }
        const passwordHash = await bcrypt.hash(passwordRaw, BCRYPT_ROUNDS);
        const account = await this.repo.createPlayer({
            id: crypto.randomUUID(),
            emailNormalized,
            username,
            usernameNormalized,
            passwordHash,
        });
        const profile = await this.repo.getProgression(account.id);
        if (!profile) {
            throw new Error('Failed to initialize player progression.');
        }
        const tokens = await this.issueSessionTokens(account);
        return {
            ...tokens,
            account: this.toPublicAccount(account),
            profile,
        };
    }
    async login(identifierRaw, passwordRaw) {
        if (typeof identifierRaw !== 'string' || typeof passwordRaw !== 'string') {
            throw new Error('INVALID_CREDENTIALS:Invalid credentials.');
        }
        const identifierNormalized = identifierRaw.trim().toLowerCase();
        if (!identifierNormalized || !passwordRaw) {
            throw new Error('INVALID_CREDENTIALS:Invalid credentials.');
        }
        const account = await this.repo.findPlayerByIdentifier(identifierNormalized);
        if (!account || account.status !== 'active') {
            throw new Error('INVALID_CREDENTIALS:Invalid credentials.');
        }
        const valid = await bcrypt.compare(passwordRaw, account.passwordHash);
        if (!valid) {
            throw new Error('INVALID_CREDENTIALS:Invalid credentials.');
        }
        await this.repo.updateLastLogin(account.id);
        const profile = await this.repo.getProgression(account.id);
        if (!profile) {
            throw new Error('Profile not found.');
        }
        const tokens = await this.issueSessionTokens(account);
        return {
            ...tokens,
            account: this.toPublicAccount(account),
            profile,
        };
    }
    async refresh(refreshTokenRaw) {
        if (typeof refreshTokenRaw !== 'string' || !refreshTokenRaw) {
            throw new Error('INVALID_REFRESH:Refresh token is required.');
        }
        const tokenHash = this.hashRefreshToken(refreshTokenRaw);
        const session = await this.repo.findRefreshSessionByHash(tokenHash);
        if (!session) {
            throw new Error('INVALID_REFRESH:Invalid refresh token.');
        }
        // Reuse detection: if a rotated/revoked token is replayed, revoke all sessions for this account
        if (session.revokedAt !== null) {
            await this.repo.revokeAllRefreshSessionsForPlayer(session.playerId);
            throw new Error('INVALID_REFRESH:Refresh token reuse detected. Please log in again.');
        }
        if (session.expiresAt.getTime() <= Date.now()) {
            await this.repo.revokeRefreshSession(session.id);
            throw new Error('INVALID_REFRESH:Refresh token expired.');
        }
        await this.repo.revokeRefreshSession(session.id);
        const account = await this.repo.findPlayerById(session.playerId);
        if (!account || account.status !== 'active') {
            throw new Error('INVALID_REFRESH:Account unavailable.');
        }
        const profile = await this.repo.getProgression(account.id);
        if (!profile) {
            throw new Error('Profile not found.');
        }
        const tokens = await this.issueSessionTokens(account);
        return {
            ...tokens,
            account: this.toPublicAccount(account),
            profile,
        };
    }
    async logout(refreshTokenRaw) {
        if (typeof refreshTokenRaw !== 'string' || !refreshTokenRaw)
            return;
        const session = await this.repo.findRefreshSessionByHash(this.hashRefreshToken(refreshTokenRaw));
        if (session && !session.revokedAt) {
            await this.repo.revokeRefreshSession(session.id);
        }
    }
    async getCurrentAccount(playerId) {
        const account = await this.repo.findPlayerById(playerId);
        if (!account)
            return null;
        const profile = await this.repo.getProgression(playerId);
        if (!profile)
            return null;
        return {
            account: this.toPublicAccount(account),
            profile,
        };
    }
}
