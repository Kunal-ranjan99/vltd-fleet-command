import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { WebSocketService } from '../../core/services/websocket.service';
import { LayoutService } from '../../core/services/layout.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <header class="h-16 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800/80 px-4 sm:px-6 flex items-center justify-between select-none relative z-30 transition-colors duration-150">
      <!-- Left: Mobile Menu Trigger & Branch / Telemetry Status -->
      <div class="flex items-center space-x-2 sm:space-x-3">
        <!-- Mobile Drawer Hamburger Button -->
        <button
          (click)="layoutService.toggleMobileSidebar()"
          class="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 lg:hidden rounded-lg transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path>
          </svg>
        </button>

        <!-- Branch Selector Badge -->
        <div class="hidden sm:flex items-center space-x-2 text-xs bg-slate-100/80 dark:bg-slate-800/60 px-3 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60 text-slate-700 dark:text-slate-300">
          <span class="text-slate-400 dark:text-slate-500">Branch:</span>
          <span class="font-medium text-slate-900 dark:text-slate-100">Delhi Hub</span>
          <span class="px-1.5 py-0.2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-800/60 rounded text-[10px] font-mono font-semibold">DL-HUB</span>
        </div>

        <!-- Telemetry Connection Badge -->
        <div class="flex items-center space-x-2 text-xs px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
          @if (ws.isConnected()) {
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span class="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono font-medium hidden sm:inline">Gateway Live</span>
            <span class="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono font-medium sm:hidden">Live</span>
          } @else {
            <span class="inline-block h-2 w-2 rounded-full bg-amber-400"></span>
            <span class="text-[11px] text-amber-600 dark:text-amber-400 font-mono font-medium hidden sm:inline">Gateway Standby</span>
            <span class="text-[11px] text-amber-600 dark:text-amber-400 font-mono font-medium sm:hidden">Standby</span>
          }
        </div>
      </div>

      <!-- Right: Controls, Theme Switcher & User Profile -->
      <div class="flex items-center space-x-2 sm:space-x-3">
        <!-- Live System Clock in Asia/Kolkata -->
        <div class="hidden lg:flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/60 px-3 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60">
          <span class="text-slate-400 dark:text-slate-500">IST:</span>
          <span class="text-indigo-600 dark:text-indigo-400 font-semibold">{{ currentTime }}</span>
        </div>

        <!-- Sleek Light / Dark Mode Toggle Button -->
        <button
          (click)="theme.toggleLightDark()"
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium transition-all shadow-xs cursor-pointer active:scale-95"
          [title]="theme.isDark() ? 'Switch to Light Theme' : 'Switch to Dark Theme'"
        >
          @if (theme.isDark()) {
            <!-- Sun Icon for switching to light -->
            <svg class="w-4 h-4 text-amber-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <span class="hidden md:inline text-[11px]">Light</span>
          } @else {
            <!-- Moon Icon for switching to dark -->
            <svg class="w-4 h-4 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
            <span class="hidden md:inline text-[11px]">Dark</span>
          }
        </button>

        <!-- User Profile & Sign Out -->
        <div class="flex items-center space-x-2 sm:space-x-3 sm:border-l sm:border-slate-200 dark:sm:border-slate-800 sm:pl-3">
          <div class="text-right hidden sm:block">
            <div class="text-xs font-semibold text-slate-900 dark:text-slate-100">{{ auth.currentUser()?.fullName || 'Vikramaditya Sharma' }}</div>
            <div class="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono uppercase font-semibold">
              {{ auth.currentUser()?.roles?.[0] || 'SUPER_ADMIN' }}
            </div>
          </div>

          <!-- Avatar -->
          <div class="w-8 h-8 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center font-bold text-xs font-mono shadow-xs">
            {{ getUserInitials() }}
          </div>

          <!-- Sign Out Button -->
          <button
            (click)="handleLogout()"
            class="flex items-center gap-1 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-medium py-1 px-2 rounded-lg transition-colors cursor-pointer"
            title="Sign out of FleetCommand"
          >
            <span>⏻</span>
            <span class="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  `,
})
export class TopbarComponent {
  auth = inject(AuthService);
  ws = inject(WebSocketService);
  layoutService = inject(LayoutService);
  theme = inject(ThemeService);

  currentTime = this.getIstTime();

  constructor() {
    setInterval(() => {
      this.currentTime = this.getIstTime();
    }, 1000);
  }

  private getIstTime(): string {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date());
  }

  getUserInitials(): string {
    const name = this.auth.currentUser()?.fullName || 'Admin User';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  }

  handleLogout() {
    this.auth.logout();
  }
}
