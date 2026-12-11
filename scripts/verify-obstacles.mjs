import assert from 'node:assert/strict';
import {
  BASE_SPEED,
  KNOCKBACK_DISTANCE,
  KNOCKBACK_RECOVERY_MS,
  KNOCKBACK_SPEED_MULTIPLIER,
  MOVING_GATE_PERIOD_MS,
  OBSTACLE_MIN_REACTION_GAP,
  evaluatePlayerCollisions,
  generateCourse,
  getEffectiveSpeed,
  getMovingGateClosedRatio,
} from '../shared/dist/index.js';

function makePlayer(overrides = {}) {
  return {
    distance: 0,
    lanePosition: 1,
    finished: false,
    isJumping: false,
    isRolling: false,
    recoveryUntil: 0,
    lastHitTime: 0,
    lastHitObstacleId: '',
    ...overrides,
  };
}

// 1. Deterministic course & all 5 obstacle types
const c1 = generateCourse(98765);
const c2 = generateCourse(98765);
assert.deepEqual(c1.obstacles, c2.obstacles, 'Same seed must produce identical obstacles');

const types = new Set(c1.obstacles.map((o) => o.type));
for (const t of ['LOW_BARRIER', 'OVERHEAD_LASER', 'ASTEROID', 'TRACK_GAP', 'MOVING_GATE']) {
  assert.ok(types.has(t), `Course must contain obstacle type ${t}`);
}

// Verify every wave has <= 2 obstacles (at least 1 clear lane) and respects reaction gap
const byDist = new Map();
for (const obs of c1.obstacles) {
  if (!byDist.has(obs.distance)) byDist.set(obs.distance, []);
  byDist.get(obs.distance).push(obs);
}
const sortedDists = [...byDist.keys()].sort((a, b) => a - b);
for (let i = 0; i < sortedDists.length; i++) {
  const wave = byDist.get(sortedDists[i]);
  assert.ok(wave.length <= 2, 'Every wave must leave at least 1 clear lane');
  if (i > 0) {
    assert.ok(
      sortedDists[i] - sortedDists[i - 1] >= OBSTACLE_MIN_REACTION_GAP,
      'Waves must respect minimum reaction gap'
    );
  }
}

// 2. Ability interaction rules
const obsLow = { id: 'o1', type: 'LOW_BARRIER', lane: 1, distance: 1000, length: 45, widthLanes: 0.42, active: true };
const obsLaser = { id: 'o2', type: 'OVERHEAD_LASER', lane: 1, distance: 1000, length: 45, widthLanes: 0.42, active: true };
const obsAsteroid = { id: 'o3', type: 'ASTEROID', lane: 1, distance: 1000, length: 75, widthLanes: 0.42, active: true };
const obsGap = { id: 'o4', type: 'TRACK_GAP', lane: 1, distance: 1000, length: 135, widthLanes: 0.42, active: true };
const obsGate = { id: 'o5', type: 'MOVING_GATE', lane: 1, distance: 1000, length: 50, widthLanes: 0.42, active: true, timingPeriodMs: MOVING_GATE_PERIOD_MS, timingPhaseOffsetMs: 0 };

// Jump avoids LOW_BARRIER & TRACK_GAP, NOT OVERHEAD_LASER or ASTEROID
assert.equal(evaluatePlayerCollisions(makePlayer({ distance: 1005, isJumping: true }), 980, [obsLow], new Set(), 2000), null);
assert.equal(evaluatePlayerCollisions(makePlayer({ distance: 1005, isJumping: true }), 980, [obsGap], new Set(), 2000), null);
assert.ok(evaluatePlayerCollisions(makePlayer({ distance: 1005, isJumping: true }), 980, [obsLaser], new Set(), 2000));
assert.ok(evaluatePlayerCollisions(makePlayer({ distance: 1005, isJumping: true }), 980, [obsAsteroid], new Set(), 2000));

// Roll avoids OVERHEAD_LASER, NOT LOW_BARRIER, TRACK_GAP, or ASTEROID
assert.equal(evaluatePlayerCollisions(makePlayer({ distance: 1005, isRolling: true }), 980, [obsLaser], new Set(), 2000), null);
assert.ok(evaluatePlayerCollisions(makePlayer({ distance: 1005, isRolling: true }), 980, [obsLow], new Set(), 2000));
assert.ok(evaluatePlayerCollisions(makePlayer({ distance: 1005, isRolling: true }), 980, [obsGap], new Set(), 2000));

// Lane switch avoids ASTEROID
assert.equal(evaluatePlayerCollisions(makePlayer({ distance: 1005, lanePosition: 0 }), 980, [obsAsteroid], new Set(), 2000), null);

// MOVING_GATE timing: at t=0 (closedRatio=1 -> hazardous), at t=period/2 (closedRatio=0 -> open)
assert.ok(getMovingGateClosedRatio(obsGate, 0) > 0.45);
assert.ok(evaluatePlayerCollisions(makePlayer({ distance: 1005 }), 980, [obsGate], new Set(), 0));
assert.ok(getMovingGateClosedRatio(obsGate, MOVING_GATE_PERIOD_MS / 2) <= 0.45);
assert.equal(evaluatePlayerCollisions(makePlayer({ distance: 1005 }), 980, [obsGate], new Set(), MOVING_GATE_PERIOD_MS / 2), null);

// 3. Knockback, recovery, speed restoration & no repeat hit on same obstacle
const hitSet = new Set();
const p = makePlayer({ distance: 1010 });
const hit = evaluatePlayerCollisions(p, 970, [obsAsteroid], hitSet, 3000);
assert.ok(hit, 'Should register collision');
assert.equal(p.distance, 1010 - KNOCKBACK_DISTANCE, 'Should apply knockback distance');
assert.equal(p.recoveryUntil, 3000 + KNOCKBACK_RECOVERY_MS, 'Should set recovery window');
assert.equal(getEffectiveSpeed(BASE_SPEED, p, 3000), BASE_SPEED * KNOCKBACK_SPEED_MULTIPLIER, 'Should apply initial speed reduction');
assert.ok(getEffectiveSpeed(BASE_SPEED, p, 3000 + KNOCKBACK_RECOVERY_MS / 2) > BASE_SPEED * KNOCKBACK_SPEED_MULTIPLIER, 'Should smoothly restore speed');
assert.equal(getEffectiveSpeed(BASE_SPEED, p, 3000 + KNOCKBACK_RECOVERY_MS), BASE_SPEED, 'Should fully restore speed after recovery');

// Even after recovery expires, the same obstacle must never hit the same player again
p.distance = 1010;
assert.equal(evaluatePlayerCollisions(p, 970, [obsAsteroid], hitSet, 3000 + KNOCKBACK_RECOVERY_MS + 500), null, 'Same obstacle cannot penalize twice');

console.log('ALL MILESTONE 3 OBSTACLE & COLLISION UNIT TESTS PASSED!');
