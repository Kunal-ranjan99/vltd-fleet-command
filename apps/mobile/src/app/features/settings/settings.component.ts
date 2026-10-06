import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ThemeService, AppThemeMode } from '../../core/services/theme.service';
import { FleetService } from '../../core/services/fleet.service';

@Component({
  selector: 'app-mobile-settings',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="min-h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-32 select-none transition-colors duration-200">
      <!-- Top Sticky Header -->
      <div class="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200 dark:border-white/10 pt-safe px-4 pb-3 shadow-sm dark:shadow-xl">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 dark:border-indigo-500/30 flex items-center justify-center text-lg font-bold">
            ⚙️
          </span>
          <div>
            <h2 class="text-sm font-bold font-mono tracking-tight text-slate-900 dark:text-white">
              System Settings & Preferences
            </h2>
            <span class="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              FleetCommand Native v1.2
            </span>
          </div>
        </div>
      </div>

      <div class="px-4 pt-4 space-y-4 flex-1">
        <!-- 1. User Profile Card -->
        <div class="p-4 rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 flex items-center gap-3.5 shadow-sm dark:shadow-md">
          <div class="w-13 h-13 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center font-bold text-lg font-mono shadow-md">
            {{ userInitial() }}
          </div>
          <div class="flex-1 min-w-0">
            <h3 class="text-xs font-bold font-mono text-slate-900 dark:text-white truncate">
              {{ auth.currentUser()?.fullName || (auth.currentUser()?.phone ? '+91 ' + auth.currentUser()?.phone : auth.currentUser()?.email) || 'Fleet Operator' }}
            </h3>
            <div class="flex items-center gap-2 mt-1">
              <span class="inline-block px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-500/20">
                {{ auth.currentUser()?.role || 'DRIVER' }}
              </span>
              @if (auth.currentUser()?.phone) {
                <span class="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  📱 +91 {{ auth.currentUser()?.phone }}
                </span>
              }
            </div>
          </div>
        </div>

        <!-- 2. Appearance & Theme Selector (Light vs Dark Mode) -->
        <div class="p-4 rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 space-y-3 shadow-sm dark:shadow-md">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-bold font-mono text-slate-900 dark:text-white flex items-center gap-2">
              <span>🎨</span> Display Theme
            </h4>
            <span class="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 capitalize font-bold">
              Active: {{ theme.currentTheme() }}
            </span>
          </div>

          <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Customize the app appearance for optimal road clarity during day driving or night operations.
          </p>

          <!-- 3-Segment Theme Picker -->
          <div class="grid grid-cols-3 gap-2 font-mono text-xs pt-1">
            <!-- Dark Mode -->
            <button
              (click)="theme.setTheme('dark')"
              class="p-2.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-1 active:scale-95 text-center"
              [ngClass]="
                theme.currentTheme() === 'dark'
                  ? 'bg-slate-950 text-white border-indigo-500 shadow-md ring-2 ring-indigo-500/30'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5 hover:border-slate-400'
              "
            >
              <span class="text-lg">🌙</span>
              <span class="text-[11px] font-bold">Dark Mode</span>
              <span class="text-[9px] text-slate-400">Night Obsidian</span>
            </button>

            <!-- Light Mode -->
            <button
              (click)="theme.setTheme('light')"
              class="p-2.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-1 active:scale-95 text-center"
              [ngClass]="
                theme.currentTheme() === 'light'
                  ? 'bg-indigo-50 text-indigo-900 border-indigo-500 shadow-md ring-2 ring-indigo-500/30'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5 hover:border-slate-400'
              "
            >
              <span class="text-lg">☀️</span>
              <span class="text-[11px] font-bold">Light Mode</span>
              <span class="text-[9px] text-slate-400">Day High-Contrast</span>
            </button>

            <!-- System Mode -->
            <button
              (click)="theme.setTheme('system')"
              class="p-2.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-1 active:scale-95 text-center"
              [ngClass]="
                theme.currentTheme() === 'system'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md ring-2 ring-indigo-500/30'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5 hover:border-slate-400'
              "
            >
              <span class="text-lg">📱</span>
              <span class="text-[11px] font-bold">Auto System</span>
              <span class="text-[9px] opacity-75">OS Default</span>
            </button>
          </div>
        </div>

        <!-- 3. Secure Fleet Cloud Status -->
        <div class="p-4 rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 space-y-3 shadow-sm dark:shadow-md">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-bold font-mono text-slate-900 dark:text-white flex items-center gap-2">
              <span>🌐</span> Fleet Cloud Network
            </h4>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Synchronized
            </span>
          </div>

          <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Encrypted telemetry stream connected via dedicated M2M Telematics Cloud. Real-time GPS packet processing and AIS-140 state machine active.
          </p>

          <button
            (click)="testPing()"
            [disabled]="isPinging()"
            class="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-98 text-slate-800 dark:text-slate-200 rounded-2xl text-xs font-mono font-semibold border border-slate-200 dark:border-white/10 transition-all flex items-center justify-center gap-2"
          >
            <span>{{ isPinging() ? '🔄 Testing Gateway...' : '⚡ Test Connection Ping' }}</span>
          </button>
        </div>

        <!-- 4. Support Desk Shortcut -->
        <div class="p-4 rounded-3xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/20 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-bold font-mono text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>🛠️</span> 24/7 Support Helpline
            </h4>
            <a
              [href]="'tel:' + fleet.helplinePhone"
              class="px-3 py-1 bg-emerald-600 text-white rounded-xl text-[10px] font-mono font-bold"
            >
              Call Helpline
            </a>
          </div>
          <p class="text-[11px] text-slate-600 dark:text-slate-300">
            Need device re-fitment, panic SOS repair, or urgent telemetry verification? Reach out immediately.
          </p>
        </div>

        <!-- 5. Logout Action Button -->
        <div class="pt-2">
          <button
            (click)="auth.logout()"
            class="w-full py-3.5 bg-rose-600/10 dark:bg-rose-600/20 hover:bg-rose-600/20 dark:hover:bg-rose-600/30 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-2xl text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 active:scale-98"
          >
            <span>Sign Out of FleetCommand</span>
            <span>🚪</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class MobileSettingsComponent implements OnInit {
  auth = inject(AuthService);
  theme = inject(ThemeService);
  fleet = inject(FleetService);
  private api = inject(ApiService);
  private toast = inject(ToastService);

  isPinging = signal<boolean>(false);

  ngOnInit() {}

  userInitial(): string {
    const user = this.auth.currentUser();
    if (user?.fullName) return user.fullName.charAt(0).toUpperCase();
    if (user?.phone) return '📱';
    if (user?.email) return user.email.charAt(0).toUpperCase();
    return '👤';
  }

  testPing() {
    this.isPinging.set(true);
    const start = performance.now();
    this.api.get<any>('telemetry/gateway-status').subscribe({
      next: (res) => {
        const latencyMs = Math.round(performance.now() - start);
        this.isPinging.set(false);
        const socketInfo = res?.activeConnections !== undefined ? ` • ${res.activeConnections} gateways active` : '';
        this.toast.success(`Gateway responsive • ${latencyMs}ms latency${socketInfo}`);
      },
      error: (err) => {
        const latencyMs = Math.round(performance.now() - start);
        this.isPinging.set(false);
        this.toast.error(`Gateway check failed (${latencyMs}ms): ${err.message || 'Server unreachable'}`);
      },
    });
  }
}
