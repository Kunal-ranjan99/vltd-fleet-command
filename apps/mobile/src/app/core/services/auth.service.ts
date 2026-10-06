import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { ApiService } from './api.service';
import { ToastService } from './toast.service';

export interface UserProfile {
  id: string;
  email?: string;
  phone?: string;
  mobile?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  role: string;
  organizationId?: string;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private router = inject(Router);

  currentUser = signal<UserProfile | null>(null);
  isAuthenticated = signal<boolean>(false);
  hasSeenOnboarding = signal<boolean>(false);

  constructor() {
    this.checkSession();
  }

  checkSession() {
    const token = localStorage.getItem('fleetcommand_jwt');
    const userStr = localStorage.getItem('fleetcommand_user');
    const seenOnboarding = localStorage.getItem('fleetcommand_seen_onboarding');

    this.hasSeenOnboarding.set(seenOnboarding === 'true');

    if (token && userStr) {
      try {
        const user = JSON.parse(userStr);
        this.currentUser.set(user);
        this.isAuthenticated.set(true);
      } catch {
        this.logout();
      }
    } else {
      this.currentUser.set(null);
      this.isAuthenticated.set(false);
    }
  }

  login(credentials: { mobile?: string; phone?: string; email?: string; password: string }): Observable<any> {
    const payload = {
      client: 'mobile',
      mobile: credentials.mobile || credentials.phone,
      phone: credentials.phone || credentials.mobile,
      email: credentials.email,
      password: credentials.password,
    };
    return this.api.post<any>('auth/login', payload).pipe(
      tap((res) => {
        const userRoles = res?.user?.roles || [res?.user?.role];
        const isStrictSuperAdminOnly = userRoles.includes('SUPER_ADMIN') && !userRoles.includes('FLEET_OPERATOR') && !userRoles.includes('DRIVER');
        if (isStrictSuperAdminOnly) {
          this.toast.error('Super Admin access is restricted to the Web Portal. Please sign in via the web application.');
          throw new Error('Super Admin access restricted to Web Portal.');
        }

        if (res?.accessToken) {
          localStorage.setItem('fleetcommand_jwt', res.accessToken);
          const profile: UserProfile = res.user || {
            id: 'usr_mobile',
            phone: credentials.mobile || credentials.phone,
            email: credentials.email || '',
            role: 'FLEET_OPERATOR',
          };
          localStorage.setItem('fleetcommand_user', JSON.stringify(profile));
          this.currentUser.set(profile);
          this.isAuthenticated.set(true);
          this.toast.success('Welcome back to FleetCommand!');
        }
      })
    );
  }

  sendOtp(identifier: string): Observable<{ success: boolean; message: string; cooldownSeconds?: number }> {
    return this.api.post<{ success: boolean; message: string; cooldownSeconds?: number }>('auth/otp/send', { identifier });
  }

  verifyOtp(identifier: string, otp: string): Observable<{ success: boolean; resetToken: string; message: string }> {
    return this.api.post<{ success: boolean; resetToken: string; message: string }>('auth/otp/verify', { identifier, otp });
  }

  resetPasswordWithToken(resetToken: string, newPassword: string): Observable<{ success: boolean; message: string }> {
    return this.api.post<{ success: boolean; message: string }>('auth/otp/reset-password', { resetToken, newPassword });
  }

  forgotPassword(identifier: string): Observable<any> {
    return this.sendOtp(identifier);
  }

  markOnboardingSeen() {
    localStorage.setItem('fleetcommand_seen_onboarding', 'true');
    this.hasSeenOnboarding.set(true);
  }

  logout() {
    localStorage.removeItem('fleetcommand_jwt');
    localStorage.removeItem('fleetcommand_user');
    sessionStorage.clear();
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.toast.info('Signed out of FleetCommand');
    this.router.navigate(['/auth/login']);
  }
}
