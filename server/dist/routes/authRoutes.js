import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
export function createAuthRouter() {
    const router = Router();
    const authService = AuthService.getInstance();
    const authRateLimiter = createRateLimiter(25, 60 * 1000);
    router.post('/register', authRateLimiter, async (req, res) => {
        try {
            const { email, username, password } = req.body ?? {};
            const result = await authService.register(email, username, password);
            res.status(201).json(result);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : 'Registration failed.';
            if (msg === 'DUPLICATE_EMAIL') {
                res.status(409).json({ error: 'An account with this email already exists.' });
                return;
            }
            if (msg === 'DUPLICATE_USERNAME') {
                res.status(409).json({ error: 'This username is already taken.' });
                return;
            }
            if (msg.startsWith('INVALID_INPUT:')) {
                res.status(400).json({ error: msg.slice('INVALID_INPUT:'.length) });
                return;
            }
            res.status(500).json({ error: 'Registration failed.' });
        }
    });
    router.post('/login', authRateLimiter, async (req, res) => {
        try {
            const { identifier, password } = req.body ?? {};
            const result = await authService.login(identifier, password);
            res.json(result);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : 'Invalid credentials.';
            if (msg.startsWith('INVALID_CREDENTIALS:')) {
                res.status(401).json({ error: 'Invalid credentials.' });
                return;
            }
            res.status(500).json({ error: 'Login failed.' });
        }
    });
    router.post('/refresh', async (req, res) => {
        try {
            const { refreshToken } = req.body ?? {};
            const result = await authService.refresh(refreshToken);
            res.json(result);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : 'Invalid refresh token.';
            if (msg.startsWith('INVALID_REFRESH:')) {
                res.status(401).json({ error: msg.slice('INVALID_REFRESH:'.length) });
                return;
            }
            res.status(500).json({ error: 'Session refresh failed.' });
        }
    });
    router.post('/logout', async (req, res) => {
        try {
            const { refreshToken } = req.body ?? {};
            await authService.logout(refreshToken);
            res.json({ ok: true });
        }
        catch {
            res.status(500).json({ error: 'Logout failed.' });
        }
    });
    router.get('/me', requireAuth, async (req, res) => {
        try {
            const data = await authService.getCurrentAccount(req.auth.playerId);
            if (!data) {
                res.status(404).json({ error: 'Account not found.' });
                return;
            }
            res.json(data);
        }
        catch {
            res.status(500).json({ error: 'Failed to load account.' });
        }
    });
    return router;
}
