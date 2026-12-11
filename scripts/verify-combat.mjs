import assert from 'node:assert/strict';
import {
  ATTACK_COOLDOWN_MS,
  PROJECTILE_KNOCKBACK_DISTANCE,
  PROJECTILE_LIFETIME_MS,
  PROJECTILE_RECOVERY_MS,
  createProjectile,
  stepProjectilesAndCollisions,
  tryActivateAttack,
} from '../shared/dist/index.js';

function makePlayer(id, overrides = {}) {
  return {
    id,
    lane: 1,
    lanePosition: 1,
    distance: 500,
    finished: false,
    colorHex: 0x00e5ff,
    isJumping: false,
    isRolling: false,
    recoveryUntil: 0,
    lastHitTime: 0,
    lastHitObstacleId: '',
    attackCooldownUntil: 0,
    lastAttackTime: 0,
    lastAttackerHitTime: 0,
    ...overrides,
  };
}

// 1. Attack cooldown enforcement (5000ms)
const p1 = makePlayer('p1', { distance: 400 });
const p2 = makePlayer('p2', { distance: 520 });

assert.equal(tryActivateAttack(p1, 1000), true, 'First attack should succeed');
assert.equal(p1.attackCooldownUntil, 1000 + ATTACK_COOLDOWN_MS);
assert.equal(tryActivateAttack(p1, 3000), false, 'Attack during 5000ms cooldown must be rejected');
assert.equal(tryActivateAttack(p1, 1000 + ATTACK_COOLDOWN_MS), true, 'Attack after cooldown should succeed');

// 2. Projectile cannot hit its owner & expires after lifetime
const projSelf = createProjectile(p1, 1000, 1);
let hits = stepProjectilesAndCollisions([projSelf], [p1], 0.05, 1050, 16000);
assert.equal(hits.length, 0, 'Projectile must never hit its owner');
assert.equal(projSelf.active, true);

hits = stepProjectilesAndCollisions([projSelf], [p1], 0.05, 1000 + PROJECTILE_LIFETIME_MS, 16000);
assert.equal(projSelf.active, false, 'Projectile must expire after lifetime');

// 3. Different-lane miss
const projMiss = createProjectile(p1, 2000, 2);
p2.lanePosition = 0; // LEFT lane while proj is in CENTER lane
hits = stepProjectilesAndCollisions([projMiss], [p1, p2], 0.1, 2100, 16000);
assert.equal(hits.length, 0, 'Projectile in different lane must miss');

// 4. Jump & Roll evasion
p2.lanePosition = 1;
p2.distance = 520;
const projJump = createProjectile(p1, 2000, 3);
p2.isJumping = true;
hits = stepProjectilesAndCollisions([projJump], [p1, p2], 0.1, 2100, 16000);
assert.equal(hits.length, 0, 'Jumping player must evade projectile');
assert.equal(projJump.active, true);

p2.isJumping = false;
p2.isRolling = true;
hits = stepProjectilesAndCollisions([projJump], [p1, p2], 0.05, 2150, 16000);
assert.equal(hits.length, 0, 'Rolling player must evade projectile');

// 5. Direct hit -> knockback, recovery, attacker confirmation, single-target deactivation
p2.isRolling = false;
p2.distance = 620;
const projHit = createProjectile(p1, 3000, 4);
hits = stepProjectilesAndCollisions([projHit], [p1, p2], 0.2, 3200, 16000);
assert.equal(hits.length, 1, 'Projectile must hit opponent in same lane');
assert.equal(projHit.active, false, 'Projectile must deactivate after impact');
assert.equal(p2.distance, 620 - PROJECTILE_KNOCKBACK_DISTANCE, 'Target must receive projectile knockback');
assert.equal(p2.recoveryUntil, 3200 + PROJECTILE_RECOVERY_MS, 'Target must enter recovery window');
assert.equal(p1.lastAttackerHitTime, 3200, 'Attacker must receive hit confirmation timestamp');

// 6. Recovery protection blocks repeated projectile hits
const projSpam = createProjectile(p1, 3300, 5);
projSpam.distance = p2.distance - 20;
hits = stepProjectilesAndCollisions([projSpam], [p1, p2], 0.05, 3350, 16000);
assert.equal(hits.length, 0, 'Recovery window must protect against repeated projectile hits');

console.log('ALL MILESTONE 4 COMBAT UNIT TESTS PASSED!');
