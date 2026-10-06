import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LayoutService } from '../../core/services/layout.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <!-- Mobile Backdrop Overlay -->
    @if (layoutService.mobileSidebarOpen()) {
      <div
        (click)="layoutService.closeMobileSidebar()"
        class="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40 lg:hidden transition-opacity"
      ></div>
    }

    <!-- Sidebar Container -->
    <aside
      class="fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#111827] border-r border-slate-200/90 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 flex flex-col h-screen select-none transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 shadow-lg lg:shadow-none"
      [class.-translate-x-full]="!layoutService.mobileSidebarOpen()"
      [class.translate-x-0]="layoutService.mobileSidebarOpen()"
    >
      <!-- App Header / Logo -->
      <div class="p-4 border-b border-slate-200/90 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
        <div class="flex items-center space-x-3">
          <div class="w-9 h-9 rounded-xl bg-indigo-600 dark:bg-indigo-500 flex items-center justify-center shadow-xs text-white font-black text-lg">
            ⚡
          </div>
          <div>
            <h1 class="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-1 font-mono">
              FLEET<span class="text-indigo-600 dark:text-indigo-400">COMMAND</span>
            </h1>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 font-mono font-medium">AIS-140 CLOUD</p>
            </div>
          </div>
        </div>

        <!-- Mobile Close Button -->
        <button
          (click)="layoutService.closeMobileSidebar()"
          class="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 lg:hidden rounded-lg"
          aria-label="Close navigation"
        >
          ✕
        </button>
      </div>

      <!-- Navigation Links -->
      <div class="flex-1 overflow-y-auto py-3 px-3 space-y-1">
        <div class="px-2 pt-1 pb-1 text-[11px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase font-mono">
          Operations Hub
        </div>

        <a
          routerLink="/dashboard"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">📊</span>
          <span class="flex-1 font-medium">Dashboard</span>
        </a>

        <a
          routerLink="/tracker"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">🛰️</span>
          <span class="flex-1 font-medium">Master Live Map</span>
          <span class="flex items-center gap-1">
            <span class="px-1.5 py-0.2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/60 rounded text-[10px] font-mono font-bold">LIVE</span>
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          </span>
        </a>

        <a
          routerLink="/tcp-stream"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">⚡</span>
          <span class="flex-1 font-medium">Live TCP Stream</span>
          <span class="px-1.5 py-0.2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/60 rounded text-[10px] font-mono font-bold">5001</span>
        </a>

        <a
          routerLink="/unlisted"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">📡</span>
          <span class="flex-1 font-medium">Hardware Staging</span>
          <span class="px-1.5 py-0.2 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/60 rounded text-[10px] font-mono font-bold">UNLISTED</span>
        </a>

        <a
          routerLink="/inventory"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">📦</span>
          <span class="flex-1 font-medium">Device Inventory</span>
        </a>

        <a
          routerLink="/whitelisting"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">📋</span>
          <span class="flex-1 font-medium">Device Whitelisting</span>
          <span class="px-1.5 py-0.2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-800/60 rounded text-[10px] font-mono font-bold">5-STEP</span>
        </a>

        <div class="px-2 pt-4 pb-1 text-[11px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase font-mono">
          CRM & Subscriptions
        </div>

        <a
          routerLink="/customers"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">👥</span>
          <span class="flex-1 font-medium">Customer CRM</span>
        </a>

        <a
          routerLink="/expiry"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">⏳</span>
          <span class="flex-1 font-medium">Expiry Center</span>
          <span class="px-1.5 py-0.2 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/60 rounded font-mono text-[10px]">15d Window</span>
        </a>

        <a
          routerLink="/recharge-orders"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">🔄</span>
          <span class="flex-1 font-medium">Recharge Orders</span>
        </a>

        <div class="px-2 pt-4 pb-1 text-[11px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase font-mono">
          Finance & Service
        </div>

        <a
          routerLink="/payments"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">💳</span>
          <span class="flex-1 font-medium">Payments & Receipts</span>
        </a>

        <a
          routerLink="/tickets"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">🛠️</span>
          <span class="flex-1 font-medium">Service Tickets</span>
        </a>

        <div class="px-2 pt-4 pb-1 text-[11px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase font-mono">
          Administration
        </div>

        <a
          routerLink="/masters"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">⚙️</span>
          <span class="flex-1 font-medium">System Masters</span>
        </a>

        <a
          routerLink="/settings"
          (click)="layoutService.closeMobileSidebar()"
          routerLinkActive="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 font-semibold border-r-2 border-indigo-600 dark:border-indigo-500"
          class="flex items-center px-3 py-2 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <span class="mr-3 text-base">📡</span>
          <span class="flex-1 font-medium">Administration & Integrations</span>
        </a>
      </div>

      <!-- Live System Status Widget -->
      <div class="p-3 border-t border-slate-200/90 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/20">
        <div class="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5 shadow-xs">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Rust TCP Stream
            </span>
            <span class="text-emerald-600 dark:text-emerald-400 font-mono font-semibold">Port 5001</span>
          </div>
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
              <span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
              Log Protection
            </span>
            <span class="text-indigo-600 dark:text-indigo-400 font-mono font-semibold">10-Item Cap</span>
          </div>
        </div>
      </div>
    </aside>
  `,
})
export class SidebarComponent {
  auth = inject(AuthService);
  layoutService = inject(LayoutService);
}
