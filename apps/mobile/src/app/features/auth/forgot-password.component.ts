import { IconComponent } from '../../shared/ui/icon.component';
import { Component, inject, signal, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-forgot-password',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterModule],
  templateUrl: './forgot-password.component.html',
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
