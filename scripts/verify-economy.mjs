import assert from 'node:assert/strict';
import {
  ECONOMY_CONFIG,
  SPACESHIP_CATALOG,
  calculateAndApplyRaceReward,
  claimDailyMission,
  createDefaultProfile,
  purchaseSpaceship,
  resetDailyMissionsIfNeeded,
  selectSpaceship,
} from '../shared/dist/index.js';
import { ProfileService } from '../server/dist/services/ProfileService.js';

const DAY_1 = '2026-12-11';
const DAY_2 = '2026-12-12';
const DAY_0 = '2026-12-10';
const T1 = 1797000000000;
const T2 = T1 + 86400000;

const profile = createDefaultProfile('test_pilot', true, DAY_1, T1);
assert.equal(profile.coins, 0);
assert.deepEqual(profile.unlockedShips, ['interceptor']);
assert.equal(profile.selectedShipId, 'interceptor');

// 1. Abandoned race gives 0 coins
const abandoned = calculateAndApplyRaceReward(
  profile,
  { raceId: 'r_abandoned', finished: false, rank: 2, finishTimeMs: 0, distance: 4000, isBotMatch: false },
  DAY_1,
  T1
);
assert.equal(abandoned.abandoned, true);
assert.equal(abandoned.totalCoinsEarned, 0);
assert.equal(profile.coins, 0);

// 2. Win + Completion + First Personal Best
const win1 = calculateAndApplyRaceReward(
  profile,
  { raceId: 'r1', finished: true, rank: 1, finishTimeMs: 36000, distance: 16000, isBotMatch: true },
  DAY_1,
  T1
);
assert.equal(win1.completionCoins, ECONOMY_CONFIG.RACE_COMPLETION_COINS);
assert.equal(win1.placementCoins, ECONOMY_CONFIG.FIRST_PLACE_BONUS_COINS);
assert.equal(win1.personalBestCoins, ECONOMY_CONFIG.PERSONAL_BEST_BONUS_COINS);
assert.equal(win1.isNewPersonalBest, true);
assert.equal(win1.excludedFromHumanLeaderboards, true, 'Bot match excluded from human leaderboards');
assert.equal(profile.coins, 25 + 35 + 30); // 90
assert.equal(profile.wins, 1);
assert.equal(profile.bestRaceTimeMs, 36000);

// 3. Duplicate raceId prevention
const dup = calculateAndApplyRaceReward(
  profile,
  { raceId: 'r1', finished: true, rank: 1, finishTimeMs: 35000, distance: 16000, isBotMatch: false },
  DAY_1,
  T1
);
assert.equal(dup.alreadyRewarded, true);
assert.equal(dup.totalCoinsEarned, 0);
assert.equal(profile.coins, 90);

// 4. Runner-up (2nd place) without beating PB
const runnerUp = calculateAndApplyRaceReward(
  profile,
  { raceId: 'r2', finished: true, rank: 2, finishTimeMs: 38000, distance: 16000, isBotMatch: false },
  DAY_1,
  T1
);
assert.equal(runnerUp.placementCoins, ECONOMY_CONFIG.SECOND_PLACE_BONUS_COINS);
assert.equal(runnerUp.personalBestCoins, 0);
assert.equal(profile.coins, 90 + 25 + 15); // 130
assert.equal(profile.losses, 1);

// 5. Locked ship selection prevented, insufficient coins prevented, valid purchase succeeds
assert.equal(selectSpaceship(profile, 'crimson_hawk').ok, false, 'Cannot select locked ship');
assert.equal(purchaseSpaceship(profile, 'nebula_apex').ok, false, 'Cannot buy ship without enough coins');
assert.equal(profile.coins, 130, 'Balance must not go negative');

assert.equal(SPACESHIP_CATALOG.length >= 5, true, 'At least 5 spaceship designs');
const buyRes = purchaseSpaceship(profile, 'crimson_hawk'); // costs 120
assert.equal(buyRes.ok, true);
assert.equal(profile.coins, 10);
assert.equal(profile.selectedShipId, 'crimson_hawk');
assert.equal(purchaseSpaceship(profile, 'crimson_hawk').ok, false, 'Cannot buy same ship twice');
assert.equal(selectSpaceship(profile, 'interceptor').ok, true);
assert.equal(selectSpaceship(profile, 'crimson_hawk').ok, true);

// 6. Mission progress & claiming (win_1_race + travel_32000_u already complete after 2x 16000u races!)
const claimWin = claimDailyMission(profile, 'daily_1_win', DAY_1, T1);
assert.equal(claimWin.ok, true);
assert.equal(claimWin.coinsAwarded, 50);
assert.equal(claimDailyMission(profile, 'daily_1_win', DAY_1, T1).ok, false, 'Cannot claim mission twice');

const claimDist = claimDailyMission(profile, 'daily_32k_dist', DAY_1, T1);
assert.equal(claimDist.ok, true);
assert.equal(claimDist.coinsAwarded, 70);

// 7. Clock rollback must NOT reset missions; advancing to DAY_2 resets missions
assert.equal(resetDailyMissionsIfNeeded(profile, DAY_0, T1 - 10000), false, 'Clock rollback blocked');
assert.equal(resetDailyMissionsIfNeeded(profile, DAY_2, T2), true, 'New day resets missions');
assert.equal(profile.missions.every((m) => m.progress === 0 && !m.claimed), true);

// 8. Server-side ProfileService reward validation, duplicate prevention, guest exclusion & concurrency
const svc = ProfileService.getInstance();
const srvReward1 = await svc.awardRaceCompletion('srv_p1', {
  raceId: 'online_room1_999',
  finished: true,
  rank: 1,
  finishTimeMs: 35500,
  distance: 16000,
  isBotMatch: true,
}, true);
assert.equal(srvReward1.totalCoinsEarned, 90);
assert.equal(srvReward1.excludedFromHumanLeaderboards, true);

const srvRewardDup = await svc.awardRaceCompletion('srv_p1', {
  raceId: 'online_room1_999',
  finished: true,
  rank: 1,
  finishTimeMs: 35500,
  distance: 16000,
  isBotMatch: true,
}, true);
assert.equal(srvRewardDup.alreadyRewarded, true);
assert.equal(srvRewardDup.totalCoinsEarned, 0);

// Guest player must receive 0 persistent account rewards
const guestReward = await svc.awardRaceCompletion('guest_p1', {
  raceId: 'online_room2_1000',
  finished: true,
  rank: 1,
  finishTimeMs: 35500,
  distance: 16000,
  isBotMatch: false,
}, false);
assert.equal(guestReward.totalCoinsEarned, 0);

// Concurrent reward + concurrent purchase checks
const [rA, rB] = await Promise.all([
  svc.awardRaceCompletion('srv_p1', {
    raceId: 'online_room3_concurrent',
    finished: true,
    rank: 2,
    finishTimeMs: 38000,
    distance: 16000,
    isBotMatch: false,
  }, true),
  svc.awardRaceCompletion('srv_p1', {
    raceId: 'online_room3_concurrent',
    finished: true,
    rank: 2,
    finishTimeMs: 38000,
    distance: 16000,
    isBotMatch: false,
  }, true),
]);
assert.equal(rA.totalCoinsEarned + rB.totalCoinsEarned, 40, 'Concurrent duplicate raceId must only award once');

const [buyA, buyB] = await Promise.all([
  svc.purchaseSpaceship('srv_p1', 'crimson_hawk'),
  svc.purchaseSpaceship('srv_p1', 'crimson_hawk'),
]);
assert.equal(Number(buyA.ok) + Number(buyB.ok), 1, 'Concurrent duplicate purchase must succeed only once');

console.log('ALL MILESTONE 8 & 9 ECONOMY & PROGRESSION TESTS PASSED!');
