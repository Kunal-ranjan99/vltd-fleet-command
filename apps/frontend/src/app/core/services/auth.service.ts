import { Injectable, signal, computed } from '@angular/core';
import { Router } from '@angular/router';

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  organizationName: string;
  branchId?: string;
  branchName?: string;
  roles: string[];
  permissions: string[];
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly TOKEN_KEY = 'vltd_auth_token';
  private readonly USER_KEY = 'vltd_auth_user';

  token = signal<string | null>(this.getInitialToken());
  currentUser = signal<UserSession | null>(this.getInitialUser());

  isAuthenticated = computed(() => !!this.token());
  isSuperAdmin = computed(() => this.currentUser()?.roles.includes('SUPER_ADMIN') ?? false);

  constructor(private router: Router) {}

  private getInitialToken(): string | null {
    const stored = localStorage.getItem(this.TOKEN_KEY);
    // Ignore legacy dummy tokens so that login page is always displayed first
    if (!stored || stored.startsWith('demo-')) {
      localStorage.removeItem(this.TOKEN_KEY);
      return null;
    }
    return stored;
  }

  private getInitialUser(): UserSession | null {
    if (!this.getInitialToken()) {
      localStorage.removeItem(this.USER_KEY);
      return null;
    }
    const stored = localStorage.getItem(this.USER_KEY);
    return stored ? JSON.parse(stored) : null;
  }

  getApiBase(): string {
    if (typeof window === 'undefined') return 'http://localhost:3000/api';
    const { hostname, port, protocol } = window.location;
    if (port && port !== '3000' && port !== '80' && port !== '443') {
      return `${protocol}//${hostname}:3000/api`;
    }
    return '/api';
  }

  async login(identifier: string, pass: string): Promise<{ success: boolean; error?: string }> {
    try {
      const primaryBase = this.getApiBase();
      const loginUrls = [`${primaryBase}/auth/login`];
      if (primaryBase !== '/api') {
        loginUrls.push('/api/auth/login');
      }

      let lastError = 'Invalid credentials or inactive account';
      for (const loginUrl of loginUrls) {
        try {
          const res = await fetch(loginUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              identifier: (identifier || '').trim(),
              email: (identifier || '').trim(),
              mobile: (identifier || '').trim(),
              password: pass,
              client: 'web',
            }),
          });

          if (res.ok) {
            const data = await res.json();
            this.setSession(data.accessToken, data.user);
            return { success: true };
          }

          if (res.status === 502 || res.status === 503 || res.status === 504) {
            lastError = `API server is restarting or temporarily unreachable (${res.status}). Please retry in a moment.`;
            continue;
          }
          const errData = await res.json().catch(() => ({}));
          lastError = errData.message || lastError;
          if (res.status === 401 || res.status === 403) {
            return { success: false, error: lastError };
          }
        } catch {
          continue;
        }
      }

      return {
        success: false,
        error: lastError,
      };
    } catch {
      return {
        success: false,
        error: 'Unable to reach authentication server. Please check your network or server status.',
      };
    }
  }

  setSession(token: string, user: UserSession) {
    this.token.set(token);
    this.currentUser.set(user);
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  }

  logout() {
    this.token.set(null);
    this.currentUser.set(null);
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.router.navigate(['/login']);
  }

  hasPermission(resourceAction: string): boolean {
    if (this.isSuperAdmin()) return true;
    const permissions = this.currentUser()?.permissions || [];
    return permissions.includes('*') || permissions.includes(resourceAction);
  }
}
