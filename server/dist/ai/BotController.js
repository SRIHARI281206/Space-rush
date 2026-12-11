import { BOT_DIFFICULTY_CONFIG, LANE, applyLaneChange, isObstacleHazardousAtTime, tryActivateAttack, tryActivateJump, tryActivateRoll, } from '@obby-race/shared';
/**
 * Modular, server-authoritative AI controller for race opponents.
 * Uses the exact same movement, cooldown, obstacle, and combat rules as human players.
 */
export class BotController {
    constructor(difficulty = 'normal') {
        this.states = new Map();
        this.difficulty = difficulty;
    }
    setDifficulty(difficulty) {
        this.difficulty = difficulty;
    }
    getDifficulty() {
        return this.difficulty;
    }
    updateBot(bot, dtMs, course, raceElapsedMs = 0, allPlayers = [], activeProjectiles = []) {
        if (!bot.isBot || bot.finished) {
            return { shouldFire: false };
        }
        let state = this.states.get(bot.id);
        if (!state) {
            state = { decisionTimerMs: 120, lastLaneSwitchAtMs: -1000 };
            this.states.set(bot.id, state);
        }
        state.decisionTimerMs -= dtMs;
        if (state.decisionTimerMs > 0) {
            return { shouldFire: false };
        }
        const params = BOT_DIFFICULTY_CONFIG[this.difficulty];
        state.decisionTimerMs = params.decisionIntervalMs;
        const upcoming = this.getUpcomingObstacles(course, bot.distance - 20, params.lookAheadDistance);
        // 1. Incoming projectile evasion (higher priority if bolt is closing in)
        const evadedProj = this.evadeIncomingProjectiles(bot, activeProjectiles, upcoming, raceElapsedMs, params, state);
        // 2. Upcoming obstacle avoidance & lane planning
        if (!evadedProj) {
            this.analyzeAndAvoidObstacles(bot, upcoming, raceElapsedMs, params, state);
        }
        // 3. Tactical combat attack when opponent is aligned ahead in range
        const shouldFire = this.evaluateCombatAttack(bot, allPlayers, raceElapsedMs, params);
        return { shouldFire };
    }
    evadeIncomingProjectiles(bot, projectiles, upcomingObstacles, raceElapsedMs, params, state) {
        const incoming = projectiles.find((p) => p.active &&
            p.ownerId !== bot.id &&
            p.lane === bot.lane &&
            p.distance < bot.distance &&
            bot.distance - p.distance <= 480);
        if (!incoming)
            return false;
        if (Math.random() > params.evadeProjectileChance)
            return false;
        // Prefer switching to a safe adjacent lane if not on lane-switch cooldown
        if (raceElapsedMs - state.lastLaneSwitchAtMs >= params.minLaneSwitchIntervalMs) {
            const safeLane = this.selectSafeLane(bot, upcomingObstacles, raceElapsedMs, true);
            if (safeLane !== bot.lane) {
                return this.switchTowardLane(bot, safeLane, raceElapsedMs, state);
            }
        }
        // Otherwise use Roll or Jump if available off cooldown
        if (this.tryRoll(bot, raceElapsedMs))
            return true;
        if (this.tryJump(bot, raceElapsedMs))
            return true;
        return false;
    }
    analyzeAndAvoidObstacles(bot, upcoming, raceElapsedMs, params, state) {
        const inCurrentLane = upcoming
            .filter((obs) => obs.lane === bot.lane && obs.distance >= bot.distance - 15)
            .sort((a, b) => a.distance - b.distance);
        if (inCurrentLane.length === 0) {
            return; // Current lane is safe — avoid unnecessary lane switching
        }
        const nextObs = inCurrentLane[0];
        const distToObs = nextObs.distance - bot.distance;
        if (distToObs > params.lookAheadDistance)
            return;
        // Estimate arrival time for MOVING_GATE timing check
        const etaMs = (Math.max(0, distToObs) / Math.max(120, bot.speed)) * 1000;
        if (nextObs.type === 'MOVING_GATE' &&
            !isObstacleHazardousAtTime(nextObs, raceElapsedMs + etaMs)) {
            return; // Gate will be open when bot arrives
        }
        // Difficulty accuracy check (easy bots occasionally react late / make mistakes)
        if (Math.random() > params.avoidanceAccuracy) {
            return;
        }
        // Ability evasion when within reaction distance
        if (distToObs <= params.reactionDistance) {
            if (nextObs.type === 'LOW_BARRIER' || nextObs.type === 'TRACK_GAP') {
                if (this.tryJump(bot, raceElapsedMs)) {
                    return;
                }
            }
            else if (nextObs.type === 'OVERHEAD_LASER') {
                if (this.tryRoll(bot, raceElapsedMs)) {
                    return;
                }
            }
        }
        // Otherwise switch to the safest available lane
        if (raceElapsedMs - state.lastLaneSwitchAtMs >= params.minLaneSwitchIntervalMs) {
            const safeLane = this.selectSafeLane(bot, upcoming, raceElapsedMs, false);
            if (safeLane !== bot.lane) {
                this.switchTowardLane(bot, safeLane, raceElapsedMs, state);
            }
        }
    }
    selectSafeLane(bot, upcoming, raceElapsedMs, requireChange) {
        const candidates = [LANE.LEFT, LANE.CENTER, LANE.RIGHT];
        // Sort by proximity to current lane so single-step lane switches are preferred
        candidates.sort((a, b) => Math.abs(a - bot.lane) - Math.abs(b - bot.lane));
        let bestLane = bot.lane;
        let bestScore = -Infinity;
        for (const lane of candidates) {
            if (requireChange && lane === bot.lane)
                continue;
            const laneObstacles = upcoming.filter((obs) => obs.lane === lane);
            let score = 100;
            // Prefer lanes adjacent to current lane
            score -= Math.abs(lane - bot.lane) * 8;
            for (const obs of laneObstacles) {
                const dist = Math.max(1, obs.distance - bot.distance);
                const etaMs = (dist / Math.max(120, bot.speed)) * 1000;
                if (obs.type === 'MOVING_GATE' && !isObstacleHazardousAtTime(obs, raceElapsedMs + etaMs)) {
                    continue;
                }
                // Can bot evade this obstacle with an available ability?
                const canJumpEvade = (obs.type === 'LOW_BARRIER' || obs.type === 'TRACK_GAP') &&
                    raceElapsedMs >= bot.jumpCooldownUntil;
                const canRollEvade = obs.type === 'OVERHEAD_LASER' && raceElapsedMs >= bot.rollCooldownUntil;
                if (canJumpEvade || canRollEvade) {
                    score -= 25;
                }
                else {
                    // Closer un-evadable obstacle = heavy penalty
                    score -= 200 - Math.min(150, dist * 0.25);
                }
            }
            if (score > bestScore) {
                bestScore = score;
                bestLane = lane;
            }
        }
        return bestLane;
    }
    switchTowardLane(bot, targetLane, raceElapsedMs, state) {
        if (targetLane === bot.lane)
            return false;
        const direction = targetLane > bot.lane ? 1 : -1;
        const changed = applyLaneChange(bot, direction);
        if (changed) {
            state.lastLaneSwitchAtMs = raceElapsedMs;
        }
        return changed;
    }
    evaluateCombatAttack(bot, allPlayers, raceElapsedMs, params) {
        if (raceElapsedMs < bot.attackCooldownUntil)
            return false;
        const target = allPlayers.find((p) => p.id !== bot.id &&
            !p.finished &&
            p.distance > bot.distance + 40 &&
            p.distance - bot.distance <= 1500 &&
            Math.abs(p.lanePosition - bot.lane) < 0.45);
        if (!target)
            return false;
        if (Math.random() > params.attackAccuracy)
            return false;
        return this.tryAttack(bot, raceElapsedMs);
    }
    removeBot(botId) {
        this.states.delete(botId);
    }
    tryJump(bot, raceElapsedMs) {
        return tryActivateJump(bot, raceElapsedMs);
    }
    tryRoll(bot, raceElapsedMs) {
        return tryActivateRoll(bot, raceElapsedMs);
    }
    tryAttack(bot, raceElapsedMs) {
        return tryActivateAttack(bot, raceElapsedMs);
    }
    getUpcomingObstacles(course, distance, lookAhead = 700) {
        return course.obstacles.filter((obs) => obs.active && obs.distance >= distance && obs.distance <= distance + lookAhead);
    }
}
