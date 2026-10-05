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

  async login(email: string, pass: string): Promise<{ success: boolean; error?: string }> {
    try {
      const loginUrl = typeof window !== 'undefined' && window.location.port === '4200'
        ? 'http://localhost:3000/api/auth/login'
        : '/api/auth/login';

      const res = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: pass }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return {
          success: false,
          error: errData.message || 'Invalid credentials or inactive account',
        };
      }

      const data = await res.json();
      this.setSession(data.accessToken, data.user);
      return { success: true };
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
