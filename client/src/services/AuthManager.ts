import {
  DEFAULT_SERVER_PORT,
  type PlayerProfileData,
} from '@obby-race/shared';

export interface PublicAccount {
  id: string;
  username: string;
  status: string;
}

const REFRESH_TOKEN_KEY = 'obby_race_refresh_token';

/**
 * Manages authenticated online account sessions and server-authoritative profile sync.
 * Passwords are never stored in localStorage.
 */
export class AuthManager {
  private static instance: AuthManager;

  private readonly apiBaseUrl: string;
  private accessToken: string | null = null;
  private account: PublicAccount | null = null;
  private onlineProfile: PlayerProfileData | null = null;
  private initPromise: Promise<void> | null = null;

  private constructor() {
    const wsUrl =
      (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SERVER_URL ??
      `ws://${window.location.hostname || 'localhost'}:${DEFAULT_SERVER_PORT}`;
    this.apiBaseUrl = wsUrl.replace(/^ws(s?):\/\//, 'http$1://');
  }

  public static getInstance(): AuthManager {
    if (!AuthManager.instance) {
      AuthManager.instance = new AuthManager();
    }
    return AuthManager.instance;
  }

  public isLoggedIn(): boolean {
    return Boolean(this.accessToken && this.account);
  }

  public getAccessToken(): string | null {
    return this.accessToken;
  }

  public getAccount(): PublicAccount | null {
    return this.account;
  }

  public getAccountId(): string | null {
    return this.account?.id ?? null;
  }

  public getOnlineProfile(): PlayerProfileData | null {
    return this.onlineProfile;
  }

  private saveRefreshToken(token: string | null): void {
    try {
      if (token) {
        localStorage.setItem(REFRESH_TOKEN_KEY, token);
      } else {
        localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private getStoredRefreshToken(): string | null {
    try {
      return localStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  }

  public initSession(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const refreshToken = this.getStoredRefreshToken();
      if (!refreshToken) return;
      try {
        await this.refreshSession();
      } catch {
        this.clearSession();
      }
    })();
    return this.initPromise;
  }

  private clearSession(): void {
    this.accessToken = null;
    this.account = null;
    this.onlineProfile = null;
    this.saveRefreshToken(null);
  }

  public async register(
    email: string,
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.apiBaseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'Registration failed.' };
      }
      this.accessToken = data.accessToken;
      this.account = data.account;
      this.onlineProfile = data.profile;
      this.saveRefreshToken(data.refreshToken);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach game server.' };
    }
  }

  public async login(
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.apiBaseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'Invalid credentials.' };
      }
      this.accessToken = data.accessToken;
      this.account = data.account;
      this.onlineProfile = data.profile;
      this.saveRefreshToken(data.refreshToken);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach game server.' };
    }
  }

  public async refreshSession(): Promise<boolean> {
    const refreshToken = this.getStoredRefreshToken();
    if (!refreshToken) {
      this.clearSession();
      return false;
    }

    const res = await fetch(`${this.apiBaseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      this.clearSession();
      return false;
    }

    const data = await res.json();
    this.accessToken = data.accessToken;
    this.account = data.account;
    this.onlineProfile = data.profile;
    this.saveRefreshToken(data.refreshToken);
    return true;
  }

  public async logout(): Promise<void> {
    const refreshToken = this.getStoredRefreshToken();
    this.clearSession();
    if (refreshToken) {
      try {
        await fetch(`${this.apiBaseUrl}/api/auth/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
      } catch {
        // Ignore network errors on logout
      }
    }
  }

  private async authedFetch(path: string, init?: RequestInit): Promise<Response> {
    const doReq = () =>
      fetch(`${this.apiBaseUrl}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
          ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
        },
      });

    let res = await doReq();
    if (res.status === 401 && (await this.refreshSession())) {
      res = await doReq();
    }
    return res;
  }

  public async fetchOnlineProfile(): Promise<PlayerProfileData | null> {
    if (!this.isLoggedIn()) return null;
    try {
      const res = await this.authedFetch('/api/profile');
      if (!res.ok) return null;
      const data = await res.json();
      this.onlineProfile = data.profile;
      return this.onlineProfile;
    } catch {
      return null;
    }
  }

  public async purchaseShipOnline(
    shipId: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.authedFetch('/api/profile/ships/purchase', {
        method: 'POST',
        body: JSON.stringify({ shipId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'Purchase failed.' };
      }
      this.onlineProfile = data.profile;
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error during purchase.' };
    }
  }

  public async selectShipOnline(
    shipId: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.authedFetch('/api/profile/ships/select', {
        method: 'POST',
        body: JSON.stringify({ shipId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'Selection failed.' };
      }
      this.onlineProfile = data.profile;
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error during selection.' };
    }
  }

  public async claimMissionOnline(
    missionId: string
  ): Promise<{ ok: boolean; coinsAwarded?: number; error?: string }> {
    try {
      const res = await this.authedFetch('/api/profile/missions/claim', {
        method: 'POST',
        body: JSON.stringify({ missionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error ?? 'Claim failed.' };
      }
      this.onlineProfile = data.profile;
      return { ok: true, coinsAwarded: data.coinsAwarded };
    } catch {
      return { ok: false, error: 'Network error during mission claim.' };
    }
  }
}
