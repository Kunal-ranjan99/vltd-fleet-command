import { IconComponent } from '../../shared/ui/icon.component';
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
  imports: [IconComponent, CommonModule],
  templateUrl: './settings.component.html',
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
