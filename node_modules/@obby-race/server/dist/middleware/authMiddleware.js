import { AuthService } from '../services/AuthService.js';
export function requireAuth(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const token = header.slice('Bearer '.length).trim();
    try {
        const payload = AuthService.getInstance().verifyAccessToken(token);
        req.auth = {
            playerId: payload.sub,
            username: payload.username,
        };
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid or expired access token.' });
    }
}
