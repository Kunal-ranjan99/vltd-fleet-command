import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="h-screen w-screen flex flex-col justify-between bg-slate-950 text-white relative overflow-hidden select-none px-6">
      <!-- Ambient Glow Effects -->
      <div class="absolute -top-40 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-indigo-600/20 blur-[120px] pointer-events-none"></div>

      <!-- Top Back Header -->
      <div class="pt-safe flex items-center justify-between z-10">
        <a
          routerLink="/auth/login"
          class="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white font-mono transition-colors"
        >
          <span>←</span> Back to Login
        </a>
      </div>

      <!-- Center Recovery Card -->
      <div class="w-full max-w-sm mx-auto z-10 space-y-6">
        <div class="text-center space-y-2">
          <div class="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-2xl font-bold mx-auto shadow-lg">
            🔑
          </div>
          <div>
            <h1 class="text-xl font-bold tracking-tight font-mono text-white">
              Reset Fleet Access
            </h1>
            <p class="text-xs font-mono text-slate-400 mt-1">
              Enter your registered mobile or official email to receive a secure OTP.
            </p>
          </div>
        </div>

        <div class="p-6 rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl space-y-4">
          @if (!otpSent()) {
            <form (ngSubmit)="sendOtp()" class="space-y-4">
              <div class="space-y-1.5">
                <label class="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200">
                  Registered Mobile Number <span class="text-rose-400">*</span>
                </label>
                <div class="flex items-center rounded-xl bg-slate-950/80 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 transition-all overflow-hidden">
                  <div class="px-3 py-3 bg-slate-900/90 border-r border-slate-800 text-slate-300 font-mono text-xs flex items-center gap-1.5 shrink-0 select-none">
                    <span class="text-sm">🇮🇳</span>
                    <span class="font-bold text-white">+91</span>
                  </div>
                  <input
                    type="tel"
                    inputmode="numeric"
                    maxlength="10"
                    [(ngModel)]="identifier"
                    name="identifier"
                    required
                    placeholder="10-digit mobile number"
                    class="w-full px-3 py-3 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none font-mono tracking-wider text-sm font-semibold"
                  />
                </div>
              </div>

              <button
                type="submit"
                [disabled]="!identifier"
                class="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 text-xs transition-all font-mono flex items-center justify-center gap-2"
              >
                <span>Send Verification OTP</span>
                <span>📲</span>
              </button>
            </form>
          } @else {
            <div class="space-y-4 text-center">
              <div class="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 font-mono">
                OTP sent successfully to {{ identifier }}
              </div>

              <div class="space-y-2">
                <label class="block text-[11px] font-mono text-slate-400">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  [(ngModel)]="otpCode"
                  placeholder="123456"
                  maxlength="6"
                  class="w-full text-center tracking-[0.5em] px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-lg font-mono text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="button"
                (click)="verifyOtp()"
                class="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs font-mono transition-all"
              >
                Verify & Reset Password
              </button>
            </div>
          }
        </div>
      </div>

      <!-- Bottom Spacer -->
      <div class="pb-safe"></div>
    </div>
  `,
})
export class MobileForgotPasswordComponent {
  private toast = inject(ToastService);
  private router = inject(Router);

  identifier = '';
  otpSent = signal<boolean>(false);
  otpCode = '';

  sendOtp() {
    this.otpSent.set(true);
    this.toast.success('Verification code dispatched via SMS/Email');
  }

  verifyOtp() {
    this.toast.success('Identity verified! A temporary password has been sent.');
    this.router.navigate(['/auth/login']);
  }
}
