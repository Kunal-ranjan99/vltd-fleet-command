import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SidebarComponent } from './sidebar/sidebar.component';
import { TopbarComponent } from './topbar/topbar.component';
import { ToastService } from '../core/services/toast.service';
import { LayoutService } from '../core/services/layout.service';
import { LoadingService } from '../core/services/loading.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, SidebarComponent, TopbarComponent],
  template: `
    <!-- Global Top Progress Loading Bar -->
    @if (loadingService.isLoading()) {
      <div class="top-progress-bar"></div>
    }

    <div class="flex h-screen bg-slate-50 dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 overflow-hidden font-sans transition-colors duration-150">
      <!-- Responsive Sidebar -->
      <app-sidebar></app-sidebar>

      <!-- Main Content Area -->
      <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
        <app-topbar></app-topbar>

        <main class="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 md:p-6 relative bg-slate-50 dark:bg-[#0b0f19]">
          <div class="relative z-10 max-w-7xl mx-auto w-full animate-fade-in-up">
            <router-outlet></router-outlet>
          </div>
        </main>
      </div>

      <!-- Toast Container -->
      <div class="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        @for (toast of toastService.toasts(); track toast.id) {
          <div
            class="pointer-events-auto flex items-center justify-between gap-3 text-xs py-2.5 px-4 rounded-xl border shadow-lg transition-all duration-200 backdrop-blur-md"
            [ngClass]="{
              'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-200 dark:border-emerald-800': toast.type === 'success',
              'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/90 dark:text-rose-200 dark:border-rose-800': toast.type === 'error',
              'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/90 dark:text-amber-200 dark:border-amber-800': toast.type === 'warning',
              'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/90 dark:text-sky-200 dark:border-sky-800': toast.type === 'info'
            }"
          >
            <span>{{ toast.message }}</span>
            <button (click)="toastService.dismiss(toast.id)" class="text-current opacity-70 hover:opacity-100 p-0.5">✕</button>
          </div>
        }
      </div>
    </div>
  `,
})
export class LayoutComponent {
  toastService = inject(ToastService);
  layoutService = inject(LayoutService);
  loadingService = inject(LoadingService);
}
