import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FleetService } from '../../core/services/fleet.service';

@Component({
  selector: 'app-mobile-tabs',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="h-screen w-screen flex flex-col bg-slate-950 text-white overflow-hidden select-none">
      <!-- Main Page Router Outlet Area -->
      <main class="flex-1 overflow-y-auto overflow-x-hidden relative">
        <router-outlet></router-outlet>
      </main>

      <!-- Bottom Floating / Fixed Native Navigation Bar -->
      <nav class="pb-safe bg-slate-900/95 backdrop-blur-xl border-t border-white/10 z-30 shrink-0">
        <div class="flex items-center justify-around h-16 px-2 max-w-md mx-auto">
          <!-- 1. Fleet List Tab -->
          <a
            routerLink="/tabs/fleet"
            routerLinkActive="text-indigo-400 font-bold"
            [routerLinkActiveOptions]="{ exact: true }"
            class="flex-1 flex flex-col items-center justify-center py-1 text-slate-400 hover:text-slate-200 transition-colors relative group"
          >
            <span class="text-xl mb-0.5 group-active:scale-90 transition-transform">🚗</span>
            <span class="text-[10px] font-mono tracking-tight">Fleet</span>
            @if (fleet.totalCount() > 0) {
              <span class="absolute top-1.5 right-4 w-4 h-4 rounded-full bg-indigo-600 text-white font-mono font-bold text-[9px] flex items-center justify-center shadow-xs">
                {{ fleet.totalCount() }}
              </span>
            }
          </a>

          <!-- 2. Master Map Tab -->
          <a
            routerLink="/tabs/map"
            routerLinkActive="text-indigo-400 font-bold"
            class="flex-1 flex flex-col items-center justify-center py-1 text-slate-400 hover:text-slate-200 transition-colors relative group"
          >
            <span class="text-xl mb-0.5 group-active:scale-90 transition-transform">🗺️</span>
            <span class="text-[10px] font-mono tracking-tight">Live Map</span>
            <span class="absolute top-2 right-5 w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
          </a>

          <!-- 3. Reports Tab -->
          <a
            routerLink="/tabs/reports"
            routerLinkActive="text-indigo-400 font-bold"
            class="flex-1 flex flex-col items-center justify-center py-1 text-slate-400 hover:text-slate-200 transition-colors relative group"
          >
            <span class="text-xl mb-0.5 group-active:scale-90 transition-transform">📊</span>
            <span class="text-[10px] font-mono tracking-tight">Reports</span>
          </a>

          <!-- 4. Settings Tab -->
          <a
            routerLink="/tabs/settings"
            routerLinkActive="text-indigo-400 font-bold"
            class="flex-1 flex flex-col items-center justify-center py-1 text-slate-400 hover:text-slate-200 transition-colors relative group"
          >
            <span class="text-xl mb-0.5 group-active:scale-90 transition-transform">⚙️</span>
            <span class="text-[10px] font-mono tracking-tight">Settings</span>
          </a>
        </div>
      </nav>
    </div>
  `,
})
export class MobileTabsComponent {
  fleet = inject(FleetService);
}
