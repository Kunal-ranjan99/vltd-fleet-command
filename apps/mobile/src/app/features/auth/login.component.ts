import { IconComponent } from '../../shared/ui/icon.component';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-login',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterModule],
  templateUrl: './login.component.html',
})
export class MobileLoginComponent {
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);

  mobile = '';
  password = '';
  rememberMe = true;
  showPassword = signal<boolean>(false);
  isLoading = signal<boolean>(false);

  fillCredentials(mob: string, pass: string) {
    this.mobile = mob;
    this.password = pass;
    this.toast.info(`Loaded Mobile +91 ${mob}`);
  }

  handleLogin() {
    const cleanMobile = this.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      this.toast.error('Please enter a valid 10-digit mobile number');
      return;
    }

    this.isLoading.set(true);
    this.auth.login({ mobile: cleanMobile, password: this.password }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/tabs/fleet']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.error(err.message || 'Login failed. Check mobile number or password.');
      },
    });
  }
}
