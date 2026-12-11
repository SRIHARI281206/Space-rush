import assert from 'node:assert/strict';
import {
  ATTACK_COOLDOWN_MS,
  BASE_SPEED,
  JUMP_COOLDOWN_MS,
  RACE_DISTANCE,
  ROLL_COOLDOWN_MS,
  generateCourse,
} from '../shared/dist/index.js';
import { BotController } from '../server/dist/ai/BotController.js';
import { MovementSystem } from '../server/dist/systems/MovementSystem.js';
import { PlayerState } from '../server/dist/rooms/schema/PlayerState.js';

function makeBot(id = 'bot_1', lane = 1, distance = 500) {
  const b = new PlayerState();
  b.id = id;
  b.isBot = true;
  b.lane = lane;
  b.lanePosition = lane;
  b.distance = distance;
  b.speed = BASE_SPEED;
  return b;
}

function makeCourseWith(obstacles) {
  return {
    seed: 1,
    totalDistance: RACE_DISTANCE,
    sections: [],
    obstacles,
  };
}

// 1. Bot avoids LOW_BARRIER (jumps or switches lane)
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_low', 1, 860);
  const course = makeCourseWith([
    { id: 'o_low', type: 'LOW_BARRIER', lane: 1, distance: 1000, length: 45, widthLanes: 0.42, active: true },
  ]);
  ctrl.updateBot(bot, 200, course, 2000, [bot], []);
  assert.ok(bot.isJumping || bot.lane !== 1, 'Hard bot must jump or switch lane for LOW_BARRIER');
}

// 2. Bot avoids OVERHEAD_LASER (rolls or switches lane)
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_laser', 1, 860);
  const course = makeCourseWith([
    { id: 'o_laser', type: 'OVERHEAD_LASER', lane: 1, distance: 1000, length: 45, widthLanes: 0.42, active: true },
  ]);
  ctrl.updateBot(bot, 200, course, 2000, [bot], []);
  assert.ok(bot.isRolling || bot.lane !== 1, 'Hard bot must roll or switch lane for OVERHEAD_LASER');
}

// 3. Bot avoids ASTEROID (switches lane)
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_ast', 1, 800);
  const course = makeCourseWith([
    { id: 'o_ast', type: 'ASTEROID', lane: 1, distance: 1000, length: 75, widthLanes: 0.42, active: true },
  ]);
  ctrl.updateBot(bot, 200, course, 2000, [bot], []);
  assert.notEqual(bot.lane, 1, 'Hard bot must switch lane for ASTEROID');
}

// 4. Bot handles TRACK_GAP (jumps or switches lane)
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_gap', 1, 860);
  const course = makeCourseWith([
    { id: 'o_gap', type: 'TRACK_GAP', lane: 1, distance: 1000, length: 135, widthLanes: 0.42, active: true },
  ]);
  ctrl.updateBot(bot, 200, course, 2000, [bot], []);
  assert.ok(bot.isJumping || bot.lane !== 1, 'Hard bot must jump or switch lane for TRACK_GAP');
}

// 5. Bot handles MOVING_GATE (stays when open at arrival, switches when closed)
{
  const ctrl = new BotController('hard');
  const botClosed = makeBot('b_gate_c', 1, 750);
  const gateClosed = {
    id: 'o_gate_c',
    type: 'MOVING_GATE',
    lane: 1,
    distance: 1000,
    length: 50,
    widthLanes: 0.42,
    active: true,
    timingPeriodMs: 2200,
    timingPhaseOffsetMs: 0,
  };
  // At t=1650 + eta(~555ms) = 2205ms -> phase ~ 0 -> closed!
  ctrl.updateBot(botClosed, 200, makeCourseWith([gateClosed]), 1650, [botClosed], []);
  assert.notEqual(botClosed.lane, 1, 'Bot should switch lane when MOVING_GATE will be closed at arrival');
}

// 6 & 7. Cooldowns enforced for Jump (1500ms) and Roll (3000ms)
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_cd', 1, 860);
  assert.equal(ctrl.tryJump(bot, 1000), true);
  assert.equal(bot.jumpCooldownUntil, 1000 + JUMP_COOLDOWN_MS);
  assert.equal(ctrl.tryJump(bot, 1500), false, 'Bot must respect jump cooldown');

  assert.equal(ctrl.tryRoll(bot, 1000), true);
  assert.equal(bot.rollCooldownUntil, 1000 + ROLL_COOLDOWN_MS);
  assert.equal(ctrl.tryRoll(bot, 2500), false, 'Bot must respect roll cooldown');
}

// 8 & 9. Combat targeting & 5000ms attack cooldown
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_atk', 1, 500);
  const emptyCourse = makeCourseWith([]);

  // No opponent -> must not fire
  let res = ctrl.updateBot(bot, 200, emptyCourse, 2000, [bot], []);
  assert.equal(res.shouldFire, false, 'Bot must not fire without valid target');

  // Opponent in different lane -> must not fire
  const oppDiffLane = makeBot('opp1', 0, 900);
  oppDiffLane.isBot = false;
  res = ctrl.updateBot(bot, 200, emptyCourse, 2500, [bot, oppDiffLane], []);
  assert.equal(res.shouldFire, false, 'Bot must not fire at opponent in different lane');

  // Opponent aligned ahead -> hard bot fires (try up to a few ticks for 92% accuracy)
  const oppAligned = makeBot('opp2', 1, 900);
  oppAligned.isBot = false;
  let fired = false;
  for (let i = 0; i < 8; i++) {
    const r = ctrl.updateBot(bot, 200, emptyCourse, 3000 + i * 100, [bot, oppAligned], []);
    if (r.shouldFire) {
      fired = true;
      break;
    }
  }
  assert.equal(fired, true, 'Bot must fire when opponent is aligned ahead in range');
  assert.ok(bot.attackCooldownUntil >= 3000 + ATTACK_COOLDOWN_MS - 100);

  // During 5000ms cooldown -> must not fire again
  const rDuringCd = ctrl.updateBot(bot, 200, emptyCourse, 4500, [bot, oppAligned], []);
  assert.equal(rDuringCd.shouldFire, false, 'Bot must respect 5000ms attack cooldown');
}

// 10. Incoming projectile evasion
{
  const ctrl = new BotController('hard');
  const bot = makeBot('b_evade', 1, 1000);
  const incomingProj = {
    id: 'p_in',
    ownerId: 'human_1',
    lane: 1,
    distance: 750,
    speed: 1150,
    colorHex: 0x00e5ff,
    createdAt: 1000,
    expiresAt: 2800,
    active: true,
  };
  let evaded = false;
  for (let i = 0; i < 6; i++) {
    ctrl.updateBot(bot, 100, makeCourseWith([]), 1200 + i * 100, [bot], [incomingProj]);
    if (bot.lane !== 1 || bot.isRolling || bot.isJumping) {
      evaded = true;
      break;
    }
  }
  assert.equal(evaded, true, 'Hard bot must react to incoming projectile behind it');
}

// 11 & 12. Full 16,000u race simulation across EASY, NORMAL, HARD (diff quality & completion)
function simulateRace(difficulty, seed) {
  const course = generateCourse(seed, RACE_DISTANCE);
  const ctrl = new BotController(difficulty);
  const move = new MovementSystem();
  const bot = makeBot(`sim_${difficulty}`, 1, 0);

  let elapsedMs = 0;
  let hits = 0;
  const dtMs = 33;
  const dtSec = dtMs / 1000;

  while (!bot.finished && elapsedMs < 90000) {
    elapsedMs += dtMs;
    ctrl.updateBot(bot, dtMs, course, elapsedMs, [bot], []);
    const prev = bot.distance;
    move.stepPlayer(bot, dtSec, elapsedMs, RACE_DISTANCE);
    move.stepAbilities(bot, elapsedMs);
    const hit = move.checkCollisions(bot, prev, course.obstacles, elapsedMs);
    if (hit) hits += 1;
  }

  return { finished: bot.finished, finishTimeMs: bot.finishTimeMs, hits };
}

let easyHits = 0;
let normalHits = 0;
let hardHits = 0;
const seeds = [101, 202, 303, 404, 505];

for (const s of seeds) {
  const rEasy = simulateRace('easy', s);
  const rNorm = simulateRace('normal', s);
  const rHard = simulateRace('hard', s);
  assert.equal(rEasy.finished, true, `Easy bot must finish race (seed ${s})`);
  assert.equal(rNorm.finished, true, `Normal bot must finish race (seed ${s})`);
  assert.equal(rHard.finished, true, `Hard bot must finish race (seed ${s})`);
  easyHits += rEasy.hits;
  normalHits += rNorm.hits;
  hardHits += rHard.hits;
}

console.log(`Simulated 5 full races -> Hits: EASY=${easyHits}, NORMAL=${normalHits}, HARD=${hardHits}`);
assert.ok(hardHits <= normalHits && normalHits <= easyHits, 'Hard <= Normal <= Easy obstacle hits');
assert.ok(hardHits < easyHits, 'Hard bot must significantly outperform Easy bot in obstacle avoidance');

console.log('ALL MILESTONE 6 BOT AI TESTS PASSED!');
