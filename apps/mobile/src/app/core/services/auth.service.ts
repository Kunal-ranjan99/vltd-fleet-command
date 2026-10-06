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
      mobile: credentials.mobile || credentials.phone,
      phone: credentials.phone || credentials.mobile,
      email: credentials.email,
      password: credentials.password,
    };
    return this.api.post<any>('auth/login', payload).pipe(
      tap((res) => {
        if (res?.accessToken) {
          localStorage.setItem('fleetcommand_jwt', res.accessToken);
          const profile: UserProfile = res.user || {
            id: 'usr_mobile',
            phone: credentials.mobile || credentials.phone,
            email: credentials.email || '',
            role: 'SUPER_ADMIN',
          };
          localStorage.setItem('fleetcommand_user', JSON.stringify(profile));
          this.currentUser.set(profile);
          this.isAuthenticated.set(true);
          this.toast.success('Welcome back to FleetCommand!');
        }
      })
    );
  }

  forgotPassword(identifier: string): Observable<any> {
    // Simulates or dispatches password reset OTP
    return this.api.post<any>('auth/forgot-password', { identifier });
  }

  markOnboardingSeen() {
    localStorage.setItem('fleetcommand_seen_onboarding', 'true');
    this.hasSeenOnboarding.set(true);
  }

  logout() {
    localStorage.removeItem('fleetcommand_jwt');
    localStorage.removeItem('fleetcommand_user');
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.toast.info('Signed out of FleetCommand');
    this.router.navigate(['/auth/login']);
  }
}
