import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="h-screen w-screen flex flex-col justify-between bg-slate-950 text-white relative overflow-hidden select-none px-6">
      <!-- Ambient Glow Effects -->
      <div class="absolute -top-40 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-indigo-600/25 blur-[120px] pointer-events-none"></div>

      <!-- Top Spacer / Safe Area -->
      <div class="pt-safe"></div>

      <!-- Center Auth Card -->
      <div class="w-full max-w-sm mx-auto z-10 space-y-5">
        <!-- Logo & Branding Header -->
        <div class="text-center space-y-1.5">
          <div class="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-400 text-white flex items-center justify-center text-2xl font-black mx-auto shadow-lg shadow-indigo-600/30 border border-white/20">
            ⚡
          </div>
          <div>
            <h1 class="text-2xl font-black tracking-tight font-mono text-white">
              FLEET<span class="text-indigo-400">COMMAND</span>
            </h1>
            <p class="text-xs font-mono text-slate-400 mt-0.5">
              Commercial AIS-140 Driver & Fleet Mobile App
            </p>
          </div>
        </div>

        <!-- Frosted Glass Login Box -->
        <div class="p-6 rounded-3xl bg-slate-900/85 backdrop-blur-xl border border-white/10 shadow-2xl space-y-4">
          <form (ngSubmit)="handleLogin()" class="space-y-4">
            <!-- 10-Digit Mobile Number (Mandatory) -->
            <div class="space-y-1.5">
              <div class="flex justify-between items-center">
                <label class="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200">
                  Mobile Number <span class="text-rose-400">*</span>
                </label>
                <span class="text-[10px] font-mono text-amber-400">Mandatory Login</span>
              </div>

              <!-- Indian Mobile Number Input with +91 Country Flag Badge -->
              <div class="flex items-center rounded-xl bg-slate-950/80 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 transition-all overflow-hidden">
                <div class="px-3 py-3 bg-slate-900/90 border-r border-slate-800 text-slate-300 font-mono text-xs flex items-center gap-1.5 shrink-0 select-none">
                  <span class="text-sm">🇮🇳</span>
                  <span class="font-bold text-white">+91</span>
                </div>
                <input
                  type="tel"
                  inputmode="numeric"
                  maxlength="10"
                  pattern="[0-9]*"
                  [(ngModel)]="mobile"
                  name="mobile"
                  required
                  placeholder="10-digit mobile number"
                  class="w-full px-3 py-3 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none font-mono tracking-wider text-sm font-semibold"
                />
              </div>
            </div>

            <!-- Password with Reveal Toggle -->
            <div class="space-y-1.5">
              <div class="flex justify-between items-center">
                <label class="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200">
                  Password <span class="text-rose-400">*</span>
                </label>
                <a
                  routerLink="/auth/forgot-password"
                  class="text-[11px] text-indigo-400 hover:text-indigo-300 font-mono"
                >
                  Forgot?
                </a>
              </div>
              <div class="relative">
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  [(ngModel)]="password"
                  name="password"
                  required
                  placeholder="••••••••••••"
                  class="w-full px-4 py-3 bg-slate-950/80 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-mono pr-10"
                />
                <button
                  type="button"
                  (click)="showPassword.set(!showPassword())"
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs p-1"
                >
                  {{ showPassword() ? '👁️' : '🔒' }}
                </button>
              </div>
            </div>

            <!-- Remember Credentials Checkbox -->
            <div class="flex items-center gap-2 pt-0.5">
              <input
                type="checkbox"
                id="rememberMe"
                [(ngModel)]="rememberMe"
                name="rememberMe"
                class="checkbox checkbox-xs checkbox-primary rounded"
              />
              <label for="rememberMe" class="text-xs text-slate-400 select-none cursor-pointer">
                Keep mobile signed in
              </label>
            </div>

            <!-- Submit Sign-In Button -->
            <button
              type="submit"
              [disabled]="isLoading() || !mobile || mobile.length !== 10 || !password"
              class="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 disabled:opacity-40 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 text-xs transition-all font-mono flex items-center justify-center gap-2 active:scale-98"
            >
              @if (isLoading()) {
                <span class="loading loading-spinner loading-xs"></span>
                <span>Authenticating Mobile...</span>
              } @else {
                <span>Sign In via Mobile</span>
                <span>→</span>
              }
            </button>
          </form>
        </div>

        <!-- Quick Fill Helpers for Driver, Admin, and Demo Testing -->
        <div class="space-y-2 text-center">
          <p class="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
            Quick Test Mobile Accounts
          </p>
          <div class="grid grid-cols-3 gap-2">
            <button
              type="button"
              (click)="fillCredentials('9811122233', 'Driver@12345')"
              class="px-2 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-indigo-500/50 text-[10px] font-mono text-slate-300 hover:text-white transition-all flex flex-col items-center gap-0.5"
            >
              <span class="font-bold text-emerald-400">🚚 Driver</span>
              <span class="text-[9px] text-slate-400">9811122233</span>
            </button>

            <button
              type="button"
              (click)="fillCredentials('9800000000', 'Admin@12345')"
              class="px-2 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-indigo-500/50 text-[10px] font-mono text-slate-300 hover:text-white transition-all flex flex-col items-center gap-0.5"
            >
              <span class="font-bold text-indigo-400">⚡ SuperAdmin</span>
              <span class="text-[9px] text-slate-400">9800000000</span>
            </button>

            <button
              type="button"
              (click)="fillCredentials('9822233344', 'Demo@12345')"
              class="px-2 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-indigo-500/50 text-[10px] font-mono text-slate-300 hover:text-white transition-all flex flex-col items-center gap-0.5"
            >
              <span class="font-bold text-amber-400">🚛 Demo Owner</span>
              <span class="text-[9px] text-slate-400">9822233344</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Bottom Server Connection Badge -->
      <div class="pb-safe text-center z-10 pb-4">
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono bg-slate-900 border border-white/10 text-slate-400">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          Connected: http://98.130.113.96/api
        </span>
      </div>
    </div>
  `,
})
export class MobileLoginComponent {
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);

  mobile = '9811122233';
  password = 'Driver@12345';
  rememberMe = true;
  showPassword = signal<boolean>(false);
  isLoading = signal<boolean>(false);

  fillCredentials(mob: string, pass: string) {
    this.mobile = mob;
    this.password = pass;
    this.toast.info(`Loaded Mobile +91 ${mob}`);
  }

  handleLogin() {
    const cleanMobile = this.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      this.toast.error('Please enter a valid 10-digit mobile number');
      return;
    }

    this.isLoading.set(true);
    this.auth.login({ mobile: cleanMobile, password: this.password }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/tabs/fleet']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.error(err.message || 'Login failed. Check mobile number or password.');
      },
    });
  }
}
