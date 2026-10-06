import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen w-full bg-slate-50 dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 sm:p-6 lg:p-8 relative overflow-hidden font-sans transition-colors duration-150">
      <!-- Sun/Moon Toggle in Top Right -->
      <div class="absolute top-4 right-4 z-20">
        <button
          (click)="themeService.toggleLightDark()"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-medium transition-all shadow-xs cursor-pointer active:scale-95"
          [title]="themeService.isDark() ? 'Switch to Light Theme' : 'Switch to Dark Theme'"
        >
          @if (themeService.isDark()) {
            <svg class="w-4 h-4 text-amber-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <span class="text-[11px]">Light Mode</span>
          } @else {
            <svg class="w-4 h-4 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
            <span class="text-[11px]">Dark Mode</span>
          }
        </button>
      </div>

      <!-- Main Container Card -->
      <div class="w-full max-w-4xl rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 relative z-10">
        
        <!-- Left Hero Branding Column -->
        <div class="lg:col-span-5 p-8 lg:p-10 flex flex-col justify-between bg-slate-50/70 dark:bg-slate-800/20 border-b lg:border-b-0 lg:border-r border-slate-200/90 dark:border-slate-800">
          <div>
            <div class="flex items-center gap-3 mb-4">
              <div class="w-10 h-10 rounded-xl bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 text-xl font-black">
                ⚡
              </div>
              <div>
                <h1 class="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-1 font-mono">
                  FLEET<span class="text-indigo-600 dark:text-indigo-400">COMMAND</span>
                </h1>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 font-mono font-medium">AIS-140 OPERATIONS</p>
              </div>
            </div>

            <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-4">
              Mission-critical operations platform for VLTD device inwarding, regulatory AIS-140 compliance whitelisting, telecom renewals, and live telemetry tracking.
            </p>
          </div>

          <div class="my-6 space-y-3">
            <div class="p-3 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs shadow-2xs">
              <h4 class="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">Device Inventory & Inwarding</h4>
              <p class="text-slate-500 dark:text-slate-400 text-[11px]">Receive hardware, track stock, and correct IMEI/serial numbers with full audit trails.</p>
            </div>

            <div class="p-3 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs shadow-2xs">
              <h4 class="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">Regulatory Whitelisting</h4>
              <p class="text-slate-500 dark:text-slate-400 text-[11px]">5-step compliance wizard with Luhn checksum validation and Redis operational set sync.</p>
            </div>

            <div class="p-3 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs shadow-2xs">
              <h4 class="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">Decoupled Billing & OTA</h4>
              <p class="text-slate-500 dark:text-slate-400 text-[11px]">Financial payments post directly to ledgers; validity extensions execute independently upon telecom confirmation.</p>
            </div>
          </div>

          <!-- Bottom: Status Badges -->
          <div class="pt-4 border-t border-slate-200/90 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">AIS-140 Compliant</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">OpenStreetMap Free</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60">Asia/Kolkata IST</span>
          </div>
        </div>

        <!-- Right Login Form Column -->
        <div class="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-center bg-white dark:bg-[#111827]">
          <div class="max-w-sm mx-auto w-full">
            <div class="mb-6">
              <h2 class="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Sign In</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Enter your credentials to access the operational workspace.</p>
            </div>

            <!-- Error Banner -->
            <div *ngIf="errorMessage()" class="p-3 mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <span>⚠️</span>
              <span>{{ errorMessage() }}</span>
            </div>

            <form (ngSubmit)="handleLogin()" class="space-y-4">
              <!-- Email / Username / Phone Input -->
              <div>
                <label class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Work Email, Username, or Mobile
                </label>
                <input
                  type="text"
                  [(ngModel)]="email"
                  name="email"
                  required
                  autocomplete="username"
                  placeholder="admin@fleetcommand.in, superuser, or 9800000000"
                  class="input input-sm"
                />
              </div>

              <!-- Password Input -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                </div>
                <div class="relative">
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    [(ngModel)]="password"
                    name="password"
                    required
                    autocomplete="current-password"
                    placeholder="Enter your password"
                    class="input input-sm pr-12"
                  />
                  <button
                    type="button"
                    (click)="showPassword.set(!showPassword())"
                    class="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs cursor-pointer"
                  >
                    {{ showPassword() ? 'Hide' : 'Show' }}
                  </button>
                </div>
              </div>

              <!-- Submit Button -->
              <button
                type="submit"
                [disabled]="loading() || !email || !password"
                class="btn btn-primary w-full mt-2 font-semibold text-xs tracking-wide"
              >
                <span *ngIf="loading()" class="loading loading-spinner"></span>
                <span *ngIf="!loading()">Sign In →</span>
              </button>
            </form>

            <!-- Development / Demo Personas -->
            <div class="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800">
              <div class="flex items-center justify-between mb-2">
                <span class="text-[11px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500 font-semibold">
                  Demo Fast Fill
                </span>
                <span class="px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded text-[10px] font-mono">1-Click</span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="fillCredentials('admin@fleetcommand.in', 'Admin@12345')"
                  class="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 text-left transition-colors cursor-pointer group"
                >
                  <span class="text-base">👑</span>
                  <div>
                    <div class="text-[11px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">Super Admin (Email)</div>
                    <div class="text-[9px] text-slate-500 dark:text-slate-400 font-mono">admin&#64;fleetcommand.in</div>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="fillCredentials('superuser', 'Admin@12345')"
                  class="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 text-left transition-colors cursor-pointer group"
                >
                  <span class="text-base">⚡</span>
                  <div>
                    <div class="text-[11px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">Superuser (Username)</div>
                    <div class="text-[9px] text-slate-500 dark:text-slate-400 font-mono">username: superuser</div>
                  </div>
                </button>
              </div>
            </div>

            <!-- Server Connection Indicator -->
            <div class="mt-6 flex items-center justify-between text-[11px] font-mono text-slate-400 dark:text-slate-500">
              <span class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                Port 3000 API Online
              </span>
              <span>v1.0.0</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  `,
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  public themeService = inject(ThemeService);

  email = '';
  password = '';
  showPassword = signal<boolean>(false);
  loading = signal<boolean>(false);
  errorMessage = signal<string>('');

  fillCredentials(userEmail: string, userPass: string) {
    this.email = userEmail;
    this.password = userPass;
    this.errorMessage.set('');
  }

  async handleLogin() {
    this.loading.set(true);
    this.errorMessage.set('');

    const res = await this.auth.login(this.email, this.password);
    this.loading.set(false);

    if (res.success) {
      this.toast.success('Authentication confirmed! Welcome to FleetCommand.');
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
      this.router.navigateByUrl(returnUrl);
    } else {
      this.errorMessage.set(res.error || 'Authentication failed. Please verify credentials.');
      this.toast.error(this.errorMessage());
    }
  }
}
