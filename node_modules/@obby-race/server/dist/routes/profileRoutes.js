import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { ProfileService } from '../services/ProfileService.js';
export function createProfileRouter() {
    const router = Router();
    const profileService = ProfileService.getInstance();
    router.use(requireAuth);
    router.get('/', async (req, res) => {
        try {
            const profile = await profileService.getAccountProfile(req.auth.playerId);
            if (!profile) {
                res.status(404).json({ error: 'Profile not found.' });
                return;
            }
            res.json({ profile });
        }
        catch {
            res.status(500).json({ error: 'Failed to load profile.' });
        }
    });
    router.post('/ships/purchase', async (req, res) => {
        try {
            const { shipId } = req.body ?? {};
            if (typeof shipId !== 'string' || !shipId) {
                res.status(400).json({ error: 'shipId is required.' });
                return;
            }
            const result = await profileService.purchaseSpaceship(req.auth.playerId, shipId);
            if (!result.ok) {
                res.status(400).json({ error: result.reason ?? 'Purchase failed.' });
                return;
            }
            res.json({ profile: result.profile });
        }
        catch {
            res.status(500).json({ error: 'Spaceship purchase failed.' });
        }
    });
    router.post('/ships/select', async (req, res) => {
        try {
            const { shipId } = req.body ?? {};
            if (typeof shipId !== 'string' || !shipId) {
                res.status(400).json({ error: 'shipId is required.' });
                return;
            }
            const result = await profileService.selectSpaceship(req.auth.playerId, shipId);
            if (!result.ok) {
                res.status(400).json({ error: result.reason ?? 'Ship selection failed.' });
                return;
            }
            res.json({ profile: result.profile });
        }
        catch {
            res.status(500).json({ error: 'Spaceship selection failed.' });
        }
    });
    router.post('/missions/claim', async (req, res) => {
        try {
            const { missionId } = req.body ?? {};
            if (typeof missionId !== 'string' || !missionId) {
                res.status(400).json({ error: 'missionId is required.' });
                return;
            }
            const result = await profileService.claimDailyMission(req.auth.playerId, missionId);
            if (!result.ok) {
                res.status(400).json({ error: result.reason ?? 'Mission claim failed.' });
                return;
            }
            res.json({
                coinsAwarded: result.coinsAwarded,
                profile: result.profile,
            });
        }
        catch {
            res.status(500).json({ error: 'Mission claim failed.' });
        }
    });
    return router;
}
