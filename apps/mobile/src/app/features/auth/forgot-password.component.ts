import { Component, inject, signal, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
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
      <div class="pt-safe flex items-center justify-between z-10 pt-4">
        <a
          routerLink="/auth/login"
          class="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white font-mono transition-colors"
        >
          <span>←</span> Back to Login
        </a>
      </div>

      <!-- Center Recovery Card -->
      <div class="w-full max-w-sm mx-auto z-10 space-y-5 my-auto">
        <div class="text-center space-y-1.5">
          <div class="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-2xl font-bold mx-auto shadow-lg">
            🔑
          </div>
          <div>
            <h1 class="text-xl font-bold tracking-tight font-mono text-white">
              Reset Fleet Access
            </h1>
            <p class="text-xs font-mono text-slate-400 mt-1">
              {{
                step() === 'SEND_OTP'
                  ? 'Enter your registered mobile or official email to receive a secure OTP.'
                  : step() === 'VERIFY_OTP'
                  ? 'Enter the 6-digit OTP code sent to your mobile.'
                  : 'Enter your new secure password to restore access.'
              }}
            </p>
          </div>
        </div>

        <div class="p-6 rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl space-y-4">
          <!-- STEP 1: Enter Mobile / Send OTP -->
          @if (step() === 'SEND_OTP') {
            <form (ngSubmit)="handleSendOtp()" class="space-y-4">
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
                [disabled]="isLoading() || !identifier || identifier.length !== 10"
                class="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 text-xs transition-all font-mono flex items-center justify-center gap-2 active:scale-98"
              >
                @if (isLoading()) {
                  <span class="loading loading-spinner loading-xs"></span>
                  <span>Sending OTP...</span>
                } @else {
                  <span>Send Verification OTP</span>
                  <span>📲</span>
                }
              </button>
            </form>
          }

          <!-- STEP 2: Verify 6-Digit OTP -->
          @if (step() === 'VERIFY_OTP') {
            <div class="space-y-4 text-center">
              <div class="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 font-mono">
                OTP sent successfully to +91 {{ identifier }}
              </div>

              <div class="space-y-2">
                <label class="block text-[11px] font-mono text-slate-400">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  inputmode="numeric"
                  maxlength="6"
                  [(ngModel)]="otpCode"
                  placeholder="123456"
                  class="w-full text-center tracking-[0.5em] px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xl font-mono text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="button"
                (click)="handleVerifyOtp()"
                [disabled]="isLoading() || otpCode.length !== 6"
                class="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs font-mono transition-all flex items-center justify-center gap-2 active:scale-98"
              >
                @if (isLoading()) {
                  <span class="loading loading-spinner loading-xs"></span>
                  <span>Verifying Code...</span>
                } @else {
                  <span>Verify OTP</span>
                  <span>✓</span>
                }
              </button>

              <!-- Cooldown & Resend -->
              <div class="pt-2 text-xs font-mono">
                @if (cooldownTimer() > 0) {
                  <span class="text-slate-500">Resend OTP in {{ cooldownTimer() }}s</span>
                } @else {
                  <button
                    type="button"
                    (click)="handleSendOtp()"
                    [disabled]="isLoading()"
                    class="text-indigo-400 hover:text-indigo-300 underline"
                  >
                    Resend OTP
                  </button>
                }
              </div>
            </div>
          }

          <!-- STEP 3: Enter New Password -->
          @if (step() === 'NEW_PASSWORD') {
            <form (ngSubmit)="handleResetPassword()" class="space-y-4">
              <div class="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xs text-indigo-400 font-mono text-center">
                Identity verified! Create your new password.
              </div>

              <div class="space-y-1.5">
                <label class="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200">
                  New Password <span class="text-rose-400">*</span>
                </label>
                <input
                  type="password"
                  [(ngModel)]="newPassword"
                  name="newPassword"
                  required
                  minlength="6"
                  placeholder="At least 6 characters"
                  class="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              <div class="space-y-1.5">
                <label class="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200">
                  Confirm New Password <span class="text-rose-400">*</span>
                </label>
                <input
                  type="password"
                  [(ngModel)]="confirmPassword"
                  name="confirmPassword"
                  required
                  minlength="6"
                  placeholder="Repeat new password"
                  class="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              <button
                type="submit"
                [disabled]="isLoading() || !newPassword || newPassword.length < 6 || newPassword !== confirmPassword"
                class="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 text-xs transition-all font-mono flex items-center justify-center gap-2 active:scale-98"
              >
                @if (isLoading()) {
                  <span class="loading loading-spinner loading-xs"></span>
                  <span>Updating Password...</span>
                } @else {
                  <span>Update Password</span>
                  <span>🔒</span>
                }
              </button>
            </form>
          }
        </div>
      </div>

      <!-- Bottom Spacer -->
      <div class="pb-safe pb-4"></div>
    </div>
  `,
})
export class MobileForgotPasswordComponent implements OnDestroy {
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);

  step = signal<'SEND_OTP' | 'VERIFY_OTP' | 'NEW_PASSWORD'>('SEND_OTP');
  isLoading = signal<boolean>(false);
  cooldownTimer = signal<number>(0);

  identifier = '';
  otpCode = '';
  resetToken = '';
  newPassword = '';
  confirmPassword = '';

  private timerInterval: any = null;

  ngOnDestroy() {
    this.stopCooldown();
  }

  handleSendOtp() {
    const clean = this.identifier.replace(/\D/g, '');
    if (clean.length !== 10) {
      this.toast.error('Please enter a valid 10-digit mobile number');
      return;
    }

    this.isLoading.set(true);
    this.auth.sendOtp(clean).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.toast.success(res?.message || 'OTP dispatched to your mobile number');
        this.step.set('VERIFY_OTP');
        this.startCooldown(res?.cooldownSeconds || 45);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.error(err.error?.message || err.message || 'Failed to send OTP. Please try again.');
      },
    });
  }

  handleVerifyOtp() {
    const cleanOtp = this.otpCode.trim();
    if (cleanOtp.length !== 6) {
      this.toast.error('Please enter the 6-digit OTP code');
      return;
    }

    this.isLoading.set(true);
    this.auth.verifyOtp(this.identifier.replace(/\D/g, ''), cleanOtp).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res?.resetToken) {
          this.resetToken = res.resetToken;
          this.toast.success('OTP verified successfully!');
          this.step.set('NEW_PASSWORD');
          this.stopCooldown();
        } else {
          this.toast.error('Invalid response from server');
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.error(err.error?.message || err.message || 'Invalid or expired OTP code');
      },
    });
  }

  handleResetPassword() {
    if (!this.newPassword || this.newPassword.length < 6) {
      this.toast.error('Password must be at least 6 characters');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.toast.error('Passwords do not match');
      return;
    }

    this.isLoading.set(true);
    this.auth.resetPasswordWithToken(this.resetToken, this.newPassword).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.toast.success(res?.message || 'Password reset successfully! Please sign in.');
        this.router.navigate(['/auth/login']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.error(err.error?.message || err.message || 'Failed to reset password. Please try again.');
      },
    });
  }

  private startCooldown(seconds: number) {
    this.stopCooldown();
    this.cooldownTimer.set(seconds);
    this.timerInterval = setInterval(() => {
      const cur = this.cooldownTimer();
      if (cur <= 1) {
        this.cooldownTimer.set(0);
        this.stopCooldown();
      } else {
        this.cooldownTimer.set(cur - 1);
      }
    }, 1000);
  }

  private stopCooldown() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}
