import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/services/toast.service';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Capacitor } from '@capacitor/core';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="h-full w-full bg-slate-950 text-slate-100 flex flex-col font-sans select-none overflow-hidden">
      <!-- In-app Premium Toast Notifications (top floating overlay) -->
      <div class="fixed top-safe inset-x-0 z-50 pointer-events-none p-4 flex flex-col items-center gap-2">
        @for (toast of toastService.toasts(); track toast.id) {
          <div
            class="pointer-events-auto max-w-sm w-full p-3.5 rounded-2xl shadow-2xl backdrop-blur-xl border flex items-center gap-3 transition-all transform duration-300 animate-slide-down"
            [ngClass]="{
              'bg-emerald-950/90 border-emerald-500/40 text-emerald-200 shadow-emerald-900/30': toast.type === 'success',
              'bg-rose-950/90 border-rose-500/40 text-rose-200 shadow-rose-900/30': toast.type === 'error',
              'bg-amber-950/90 border-amber-500/40 text-amber-200 shadow-amber-900/30': toast.type === 'warning',
              'bg-slate-900/90 border-cyan-500/40 text-cyan-200 shadow-cyan-900/30': toast.type === 'info'
            }"
          >
            <!-- Toast Icon -->
            <div class="p-1.5 rounded-xl shrink-0"
              [ngClass]="{
                'bg-emerald-500/20 text-emerald-400': toast.type === 'success',
                'bg-rose-500/20 text-rose-400': toast.type === 'error',
                'bg-amber-500/20 text-amber-400': toast.type === 'warning',
                'bg-cyan-500/20 text-cyan-400': toast.type === 'info'
              }"
            >
              @if (toast.type === 'success') {
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
              } @else if (toast.type === 'error') {
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/></svg>
              } @else if (toast.type === 'warning') {
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              } @else {
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              }
            </div>

            <!-- Toast Content -->
            <div class="flex-1 text-xs font-semibold leading-relaxed">
              {{ toast.message }}
            </div>

            <!-- Dismiss Button -->
            <button
              (click)="toastService.dismiss(toast.id)"
              class="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
        }
      </div>

      <!-- Main Router Outlet Container -->
      <main class="flex-1 w-full relative overflow-hidden">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    @keyframes slideDown {
      from {
        opacity: 0;
        transform: translateY(-16px) scale(0.96);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }
    .animate-slide-down {
      animation: slideDown 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
  `]
})
export class AppComponent implements OnInit {
  toastService = inject(ToastService);

  async ngOnInit() {
    if (Capacitor.isNativePlatform()) {
      try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: '#020617' });
        await StatusBar.setOverlaysWebView({ overlay: false });
      } catch (err) {
        console.warn('Native StatusBar initialization skipped on web', err);
      }
    }
  }
}
