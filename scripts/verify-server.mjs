import { Client } from 'colyseus.js';
import assert from 'node:assert/strict';

const SERVER_URL = 'ws://localhost:2567';
const ROOM_NAME = 'race_room';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function testHumanVsHuman() {
  console.log('--- Test 1: Human vs Human Matchmaking & Authoritative Movement ---');
  const c1 = new Client(SERVER_URL);
  const c2 = new Client(SERVER_URL);

  const r1 = await c1.joinOrCreate(ROOM_NAME, {
    playerId: 'test_h1_' + Date.now(),
    playerName: 'Tester1',
    shipId: 'crimson_hawk',
  });
  const r2 = await c2.joinOrCreate(ROOM_NAME, {
    playerId: 'test_h2_' + Date.now(),
    playerName: 'Tester2',
    shipId: 'invalid_hacked_ship',
  });

  assert.equal(r1.roomId, r2.roomId, 'Both humans should join the same RaceRoom');

  // Wait for countdown -> racing (3s countdown + buffer)
  await sleep(3500);

  assert.equal(r1.state.seed, r2.state.seed, 'Both players must receive the same course seed');
  assert.equal(r1.state.isBotMatch, false, 'Should not be marked as bot match');
  assert.equal(r1.state.isGenuineHumanMatch, true, 'Should be marked as genuine human match');
  assert.equal(r1.state.phase, 'racing', 'Race should transition to racing after countdown');

  // Send lane changes: P1 left (-1 -> lane 0), P2 right (+1 -> lane 2)
  r1.send('lane_change', { type: 'lane_change', direction: -1, seq: 1, timestamp: Date.now() });
  r2.send('lane_change', { type: 'lane_change', direction: 1, seq: 1, timestamp: Date.now() });
  // Send out-of-bounds lane change (-1 again for P1 -> must clamp at 0)
  await sleep(100);
  r1.send('lane_change', { type: 'lane_change', direction: -1, seq: 2, timestamp: Date.now() });
  // Send invalid direction (99) -> must be ignored
  r2.send('lane_change', { type: 'lane_change', direction: 99, seq: 2, timestamp: Date.now() });

  await sleep(400);

  const players1 = [];
  r1.state.players.forEach((p) => players1.push(p));
  const p1 = players1.find((p) => p.slotIndex === 0);
  const p2 = players1.find((p) => p.slotIndex === 1);

  assert.equal(p1.lane, 0, 'P1 should be in LEFT lane (0) and clamped');
  assert.equal(p2.lane, 2, 'P2 should be in RIGHT lane (2) and ignore invalid direction');
  assert.equal(p1.shipId, 'crimson_hawk', 'Server must sync valid selected shipId');
  assert.equal(p2.shipId, 'interceptor', 'Server must reject invalid shipId and fall back to default');
  assert.ok(p1.distance > 0 && p2.distance > 0, 'Server must advance both players forward');

  // Test Jump & Roll server-authoritative activation + cooldown + lane switch during ability
  r1.send('jump', { type: 'jump', seq: 3, timestamp: Date.now() });
  r2.send('roll', { type: 'roll', seq: 3, timestamp: Date.now() });
  await sleep(150);

  assert.equal(p1.isJumping, true, 'P1 should be jumping');
  assert.equal(p2.isJumping, false, 'P2 should NOT be jumping (independent)');
  assert.equal(p2.isRolling, true, 'P2 should be rolling');
  assert.equal(p1.isRolling, false, 'P1 should NOT be rolling (independent)');

  const firstJumpCooldown = p1.jumpCooldownUntil;
  const firstRollCooldown = p2.rollCooldownUntil;

  // Attempt spam jump/roll while active -> must be rejected
  r1.send('jump', { type: 'jump', seq: 4, timestamp: Date.now() });
  r2.send('roll', { type: 'roll', seq: 4, timestamp: Date.now() });
  // Lane switch during jump/roll -> must succeed
  r1.send('lane_change', { type: 'lane_change', direction: 1, seq: 5, timestamp: Date.now() });
  await sleep(150);

  assert.equal(p1.jumpCooldownUntil, firstJumpCooldown, 'Spam jump must not reset cooldown');
  assert.equal(p2.rollCooldownUntil, firstRollCooldown, 'Spam roll must not reset cooldown');
  assert.equal(p1.lane, 1, 'P1 should be able to switch lanes while jumping');

  // Wait for roll (500ms) and jump (800ms) to finish, then verify cooldown still blocks early reactivation
  await sleep(750);
  assert.equal(p1.isJumping, false, 'Server should end P1 jump after 800ms');
  assert.equal(p2.isRolling, false, 'Server should end P2 roll after 500ms');

  r1.send('jump', { type: 'jump', seq: 6, timestamp: Date.now() });
  await sleep(120);
  assert.equal(p1.isJumping, false, 'Server must enforce 1500ms jump cooldown');

  // Test server-authoritative Attack & Projectile spawn + cooldown enforcement
  r1.send('attack', { type: 'attack', seq: 7, timestamp: Date.now() });
  await sleep(120);
  assert.ok(p1.lastAttackTime > 0, 'Server must record lastAttackTime');
  assert.ok(p1.attackCooldownUntil > p1.lastAttackTime, 'Server must set 5000ms attack cooldown');
  assert.ok(r1.state.projectiles.size >= 1, 'Server must spawn authoritative projectile');

  const prevCooldown = p1.attackCooldownUntil;
  r1.send('attack', { type: 'attack', seq: 8, timestamp: Date.now() });
  await sleep(100);
  assert.equal(p1.attackCooldownUntil, prevCooldown, 'Server must reject attack during cooldown');

  // Test duplicate player join rejection
  const cDup = new Client(SERVER_URL);
  let dupRejected = false;
  try {
    await cDup.create(ROOM_NAME, { playerId: p1.id, playerName: 'Dup' });
  } catch {
    dupRejected = true;
  }
  assert.equal(dupRejected, true, 'Duplicate active player must be prevented from joining another room');

  // Test disconnect handling
  await r2.leave(true);
  await sleep(250);
  assert.equal(p2.isBot, true, 'Disconnected human during race should convert to bot');

  await r1.leave(true);
  console.log('PASS: Human vs Human, Seed Sync, Authoritative Movement, Duplicate Guard, Disconnect');
}

async function testBotFallback() {
  console.log('--- Test 2: Bot Fallback Matchmaking ---');
  const c1 = new Client(SERVER_URL);
  const r1 = await c1.joinOrCreate(ROOM_NAME, {
    playerId: 'test_bot_host_' + Date.now(),
    playerName: 'SoloOnline',
    botDifficulty: 'hard',
    matchmakingTimeoutMs: 1200,
  });

  // Wait for 1.2s matchmaking timeout + 3s countdown + 0.5s race
  await sleep(4800);

  assert.equal(r1.state.isBotMatch, true, 'Should be marked as bot match');
  assert.equal(r1.state.isGenuineHumanMatch, false, 'Bot match must not be genuine human match');
  assert.equal(r1.state.players.size, 2, 'Room should have 1 human + 1 bot');

  const players = [];
  r1.state.players.forEach((p) => players.push(p));
  const bot = players.find((p) => p.isBot);
  assert.ok(bot, 'Bot player should exist');
  assert.ok(bot.distance > 0, 'Bot should move forward automatically');

  await r1.leave(true);
  console.log('PASS: Bot Fallback & Bot Movement');
}

(async () => {
  try {
    await testHumanVsHuman();
    await testBotFallback();
    console.log('ALL SERVER INTEGRATION TESTS PASSED!');
    process.exit(0);
  } catch (err) {
    console.error('TEST FAILED:', err);
    process.exit(1);
  }
})();
