import assert from 'node:assert/strict';
import { Client } from 'colyseus.js';

const API_URL = 'http://localhost:2567';
const WS_URL = 'ws://localhost:2567';

async function api(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  const ts = Date.now();
  const email = `Pilot_${ts}@Example.com`;
  const username = `Pilot_${ts}`;
  const password = 'StrongPassword123!';

  // 1. Successful registration
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, username, password }),
  });
  assert.equal(reg.status, 201, 'Registration must return 201');
  assert.ok(reg.data.accessToken, 'Must issue accessToken');
  assert.ok(reg.data.refreshToken, 'Must issue refreshToken');
  assert.equal(reg.data.account.username, username);
  assert.equal(reg.data.account.passwordHash, undefined, 'Never expose passwordHash');
  assert.equal(reg.data.profile.coins, 0);

  // 2. Duplicate email & username rejection
  const dupEmail = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: email.toLowerCase(), username: `Other_${ts}`, password }),
  });
  assert.equal(dupEmail.status, 409, 'Duplicate normalized email must be rejected');

  const dupUser = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: `other_${ts}@example.com`, username: username.toLowerCase(), password }),
  });
  assert.equal(dupUser.status, 409, 'Duplicate normalized username must be rejected');

  // 3. Invalid password & valid login
  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: username, password: 'WrongPassword!' }),
  });
  assert.equal(badLogin.status, 401, 'Invalid password must return 401');

  const goodLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: email, password }),
  });
  assert.equal(goodLogin.status, 200, 'Login with normalized email must succeed');
  const { accessToken, refreshToken } = goodLogin.data;

  // 4. Unauthorized & invalid token protection
  const unauth = await api('/api/profile');
  assert.equal(unauth.status, 401, 'Unauthorized /api/profile must return 401');

  const badToken = await api('/api/profile', {
    headers: { Authorization: 'Bearer invalid.jwt.token' },
  });
  assert.equal(badToken.status, 401, 'Invalid JWT must return 401');

  const authedProfile = await api('/api/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  assert.equal(authedProfile.status, 200);
  assert.equal(authedProfile.data.profile.coins, 0);

  // 5. Locked ship selection & insufficient coin purchase rejection
  const lockedSelect = await api('/api/profile/ships/select', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ shipId: 'crimson_hawk' }),
  });
  assert.equal(lockedSelect.status, 400, 'Locked ship selection must be rejected');

  const poorBuy = await api('/api/profile/ships/purchase', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ shipId: 'crimson_hawk' }),
  });
  assert.equal(poorBuy.status, 400, 'Purchase with insufficient coins must be rejected');

  // 6. Refresh token rotation & reuse detection
  const rotated = await api('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
  assert.equal(rotated.status, 200, 'Refresh rotation must succeed');
  assert.notEqual(rotated.data.refreshToken, refreshToken, 'Must issue a new refresh token');

  // Replaying old refreshToken must fail & revoke all sessions
  const reuse = await api('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
  assert.equal(reuse.status, 401, 'Reused refresh token must be rejected');

  const afterReuse = await api('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: rotated.data.refreshToken }),
  });
  assert.equal(afterReuse.status, 401, 'Reuse detection must revoke rotated session too');

  // Re-login for Colyseus test
  const relogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: username, password }),
  });
  assert.equal(relogin.status, 200);
  const freshAccess = relogin.data.accessToken;
  const accountId = relogin.data.account.id;

  // 7. Colyseus authentication: invalid token rejected, valid token loads authoritative identity
  const colClient = new Client(WS_URL);
  let rejectedInvalidWs = false;
  try {
    await colClient.joinOrCreate('race_room', { accessToken: 'bad_jwt' });
  } catch {
    rejectedInvalidWs = true;
  }
  assert.equal(rejectedInvalidWs, true, 'Colyseus must reject invalid accessToken');

  const authedRoom = await colClient.joinOrCreate('race_room', {
    accessToken: freshAccess,
    playerId: 'spoofed_id',
    playerName: 'SpoofedName',
    shipId: 'nebula_apex', // locked ship spoof attempt!
    matchmakingTimeoutMs: 1000,
  });

  await new Promise((r) => setTimeout(r, 200));
  const joinedPlayer = authedRoom.state.players.get(accountId);
  assert.ok(joinedPlayer, 'Server must use verified account ID, ignoring spoofed playerId');
  assert.equal(joinedPlayer.name, username, 'Server must use verified username');
  assert.equal(joinedPlayer.shipId, 'interceptor', 'Server must ignore spoofed locked shipId');

  await authedRoom.leave(true);

  // 8. Logout revokes refresh token
  await api('/api/auth/logout', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: relogin.data.refreshToken }),
  });
  const afterLogout = await api('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: relogin.data.refreshToken }),
  });
  assert.equal(afterLogout.status, 401, 'Logged-out refresh token must be rejected');

  console.log('ALL MILESTONE 9 AUTH & SECURITY TESTS PASSED!');
  process.exit(0);
}

run().catch((err) => {
  console.error('AUTH TEST FAILED:', err);
  process.exit(1);
});
