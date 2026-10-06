import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-fleet-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="min-h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-32 select-none transition-colors duration-200">
      <!-- Fixed Sticky Header -->
      <div class="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border-b border-slate-200 dark:border-white/10 pt-safe px-4 pb-3 shadow-sm dark:shadow-xl space-y-3 transition-colors duration-200">
        <!-- Brand & Quick Action Bar -->
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span class="w-9 h-9 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 dark:border-indigo-500/30 flex items-center justify-center text-lg font-bold">
              ⚡
            </span>
            <div>
              <h2 class="text-sm font-bold font-mono tracking-tight text-slate-900 dark:text-white">
                Fleet Telematics
              </h2>
              <span class="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                {{ fleet.totalCount() }} Active Hardware Units
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1.5">
            <!-- Manual Refresh Button -->
            <button
              (click)="refresh()"
              class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 flex items-center justify-center text-xs active:scale-95 transition-all"
              title="Refresh Telemetry"
            >
              🔄
            </button>

            <!-- Show All on Map Button -->
            <button
              (click)="viewAllOnMap()"
              class="px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all font-mono flex items-center gap-1.5 active:scale-95"
            >
              <span>🗺️</span>
              <span>All on Map</span>
            </button>
          </div>
        </div>

        <!-- Search Input -->
        <div class="relative">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            placeholder="Search Vehicle Plate, IMEI, or Model..."
            class="w-full pl-9 pr-8 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 font-mono transition-all"
          />
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">🔍</span>
          @if (searchQuery) {
            <button
              (click)="searchQuery = ''"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs"
            >
              ✕
            </button>
          }
        </div>

        <!-- Status Filter Horizontal Chips -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            (click)="selectedCategory.set('ALL')"
            class="px-3 py-1 rounded-xl text-[10px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'ALL'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            <span>All</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-200 dark:bg-slate-900">{{ fleet.totalCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('MOVING')"
            class="px-3 py-1 rounded-xl text-[10px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'MOVING'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>Moving</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-200 dark:bg-slate-900">{{ fleet.movingCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('IDLE')"
            class="px-3 py-1 rounded-xl text-[10px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'IDLE'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            <span>Idle</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-200 dark:bg-slate-900">{{ fleet.idleCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('STOPPED')"
            class="px-3 py-1 rounded-xl text-[10px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'STOPPED'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
            <span>Stopped</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-200 dark:bg-slate-900">{{ fleet.stoppedCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('OFFLINE')"
            class="px-3 py-1 rounded-xl text-[10px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'OFFLINE'
              ? 'bg-slate-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            <span>Offline</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-200 dark:bg-slate-900">{{ fleet.offlineCount() }}</span>
          </button>
        </div>
      </div>

      <!-- Main Devices List -->
      <div class="px-4 pt-4 space-y-3.5 flex-1">
        @if (fleet.isLoading() && filteredDevices().length === 0) {
          <!-- Skeletons -->
          <div class="space-y-3">
            @for (i of [1, 2, 3]; track i) {
              <div class="p-4 rounded-3xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 animate-pulse space-y-3 shadow-sm">
                <div class="h-6 w-32 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
                <div class="h-10 w-full bg-slate-100 dark:bg-slate-800/60 rounded-xl"></div>
              </div>
            }
          </div>
        } @else if (filteredDevices().length === 0) {
          <!-- Empty State -->
          <div class="text-center py-20 px-4 space-y-3">
            <div class="w-16 h-16 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-400 mx-auto flex items-center justify-center text-3xl shadow-sm">
              🚗
            </div>
            <div class="space-y-1">
              <h3 class="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">No Vehicles Found</h3>
              <p class="text-xs text-slate-500 max-w-xs mx-auto">
                No active devices match your search or selected filter.
              </p>
            </div>
          </div>
        } @else {
          <!-- Vehicle Cards -->
          @for (v of filteredDevices(); track v.deviceId) {
            <div class="p-4 rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-md space-y-3 hover:border-indigo-500/40 transition-all">
              <!-- Top Row: Registration Plate & Speed / Status Pill -->
              <div class="flex items-start justify-between gap-2">
                <div class="space-y-1">
                  <!-- Indian HSRP Plate -->
                  <div class="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-slate-950 rounded-lg border border-slate-950 font-mono font-black text-xs tracking-wider shadow-inner">
                    <span class="text-[9px] px-0.5 bg-blue-900 text-white rounded font-sans font-bold">IND</span>
                    <span>{{ v.vehicleRegistration }}</span>
                  </div>

                  <div class="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                    <span>{{ v.customerName }}</span>
                    <span>•</span>
                    <span class="text-[10px] select-all font-semibold text-slate-700 dark:text-slate-300">IMEI: {{ v.imei }}</span>
                    @if (v.oemName) {
                      <span class="px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-[9px] border border-indigo-200 dark:border-indigo-800">
                        {{ v.oemName }}
                      </span>
                    }
                  </div>
                </div>

                <!-- Status Badge -->
                <div class="text-right space-y-1">
                  <span
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                    [ngClass]="{
                      'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/30': v.category === 'MOVING',
                      'bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/30': v.category === 'IDLE',
                      'bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-500/30': v.category === 'STOPPED',
                      'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30': v.category === 'OFFLINE'
                    }"
                  >
                    <span class="w-1.5 h-1.5 rounded-full" [ngClass]="{
                      'bg-emerald-500 animate-pulse': v.category === 'MOVING',
                      'bg-amber-500': v.category === 'IDLE',
                      'bg-rose-500': v.category === 'STOPPED',
                      'bg-slate-400': v.category === 'OFFLINE'
                    }"></span>
                    {{ v.category === 'MOVING' ? (v.speedKph + ' km/h') : v.category }}
                  </span>
                  <div class="text-[9px] font-mono text-slate-400 dark:text-slate-500">
                    {{ formatLastSeen(v.eventTime) }}
                  </div>
                </div>
              </div>

              <!-- Quick Telemetry Stats Grid -->
              <div class="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-white/5 text-[11px] font-mono">
                <div>
                  <span class="text-slate-400 dark:text-slate-500 text-[10px] block font-sans">Ignition</span>
                  <span [ngClass]="v.ignition === null ? 'text-slate-400' : (v.ignition ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400')">
                    {{ v.ignition === null ? 'Unavailable' : (v.ignition ? '⚡ ON' : '⭕ OFF') }}
                  </span>
                </div>

                <div>
                  <span class="text-slate-400 dark:text-slate-500 text-[10px] block font-sans">Battery</span>
                  <span class="text-slate-700 dark:text-slate-300 font-semibold">
                    {{ v.batteryVoltage !== undefined ? (v.batteryVoltage + 'V') : 'Unavailable' }}
                  </span>
                </div>

                <div>
                  <span class="text-slate-400 dark:text-slate-500 text-[10px] block font-sans">Satellites</span>
                  <span class="text-slate-700 dark:text-slate-300 font-semibold">
                    {{ v.satelliteCount !== undefined ? (v.satelliteCount + ' Sats') : 'Unavailable' }}
                  </span>
                </div>
              </div>

              <!-- Action Buttons Row -->
              <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/5">
                <span class="text-[10px] font-mono text-slate-400 truncate max-w-[110px] select-all">
                  📍 {{ v.latitude | number:'1.4-4' }}, {{ v.longitude | number:'1.4-4' }}
                </span>

                <div class="flex items-center gap-1.5">
                  <!-- Support Ticket Shortcut -->
                  <button
                    (click)="openSupport(v)"
                    class="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-mono border border-slate-200 dark:border-white/10 flex items-center gap-1 transition-all active:scale-95"
                    title="Raise Support Request"
                  >
                    <span>🛠️</span>
                  </button>

                  <!-- Playback Button -->
                  <button
                    (click)="openPlayback(v)"
                    class="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-mono border border-slate-200 dark:border-white/10 flex items-center gap-1 transition-all active:scale-95"
                  >
                    <span>⏪</span> Replay
                  </button>

                  <!-- Live Track Button -->
                  <button
                    (click)="openLiveTrack(v)"
                    class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-mono font-bold shadow-sm shadow-indigo-600/30 flex items-center gap-1 transition-all active:scale-95"
                  >
                    <span>🛰️</span> Track
                  </button>
                </div>
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class MobileFleetListComponent implements OnInit, OnDestroy {
  fleet = inject(FleetService);
  private router = inject(Router);
  private toast = inject(ToastService);

  searchQuery = '';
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
    this.fleet.loadLatestPositions().subscribe();
    this.startPolling();
  }

  ngOnDestroy() {
    this.stopPolling();
  }

  private startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => {
      this.fleet.loadLatestPositions().subscribe();
    }, 15000);
  }

  private stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  refresh() {
    this.fleet.loadLatestPositions().subscribe({
      next: () => this.toast.success('Telemetry synchronized'),
      error: () => this.toast.error('Failed to update telemetry'),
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
