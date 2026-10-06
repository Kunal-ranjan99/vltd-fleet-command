import { IconComponent } from '../../shared/ui/icon.component';
import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-fleet-list',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterModule],
  templateUrl: './fleet-list.component.html',
})
export class MobileFleetListComponent implements OnInit, OnDestroy {
  fleet = inject(FleetService);
  private router = inject(Router);
  private toast = inject(ToastService);

  private query = signal('');
  get searchQuery() { return this.query(); }
  set searchQuery(value: string) { this.query.set(value); }
  loadError = signal(false);
  selectedCategory = signal<string>('ALL');
  private pollInterval: any = null;

  filteredDevices = computed(() => {
    let list = this.fleet.devices();
    const cat = this.selectedCategory();
    if (cat !== 'ALL') {
      list = list.filter((d) => d.category === cat);
    }

    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.vehicleRegistration?.toLowerCase().includes(q) ||
          d.imei.toLowerCase().includes(q) ||
          d.customerName?.toLowerCase().includes(q) ||
          d.oemName?.toLowerCase().includes(q) ||
          d.modelName?.toLowerCase().includes(q)
      );
    }

    return list;
  });

  ngOnInit() {
    this.loadFleet();
    this.startPolling();
  }

  ngOnDestroy() {
    this.stopPolling();
  }

  private startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => {
      this.loadFleet();
    }, 15000);
  }

  private stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  private loadFleet() {
    this.fleet.loadLatestPositions().subscribe({
      next: () => this.loadError.set(false),
      error: () => this.loadError.set(true),
    });
  }

  refresh() {
    this.fleet.loadLatestPositions().subscribe({
      next: () => { this.loadError.set(false); this.toast.success('Fleet updated'); },
      error: () => { this.loadError.set(true); this.toast.error('Couldn’t refresh your fleet'); },
    });
  }

  viewAllOnMap() {
    this.router.navigate(['/tabs/map']);
  }

  openLiveTrack(v: MobileDevicePosition) {
    this.router.navigate(['/device', v.deviceId || v.imei, 'track']);
  }

  openPlayback(v: MobileDevicePosition) {
    this.router.navigate(['/device', v.deviceId || v.imei, 'playback']);
  }

  openSupport(v: MobileDevicePosition) {
    this.router.navigate(['/tabs/support'], { queryParams: { deviceId: v.deviceId, imei: v.imei } });
  }

  formatLastSeen(d: any): string {
    if (!d) return 'Never';
    try {
      const now = Date.now();
      const pt = new Date(d).getTime();
      const diffSec = Math.floor((now - pt) / 1000);

      if (diffSec < 60) return `${diffSec}s ago`;
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      return `${Math.floor(diffSec / 3600)}h ago`;
    } catch {
      return 'Recent';
    }
  }
}
