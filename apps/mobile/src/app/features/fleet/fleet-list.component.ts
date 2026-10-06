import { Component, OnInit, inject, signal, computed } from '@angular/core';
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
    <div class="min-h-full flex flex-col bg-slate-950 text-white font-sans pb-6">
      <!-- Fixed Sticky Header -->
      <div class="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-xl border-b border-white/10 pt-safe px-4 pb-3 shadow-md">
        <!-- Brand & Quick Action Bar -->
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-lg bg-indigo-600/30 text-indigo-400 border border-indigo-500/30 flex items-center justify-center text-xs font-mono font-bold">
              ⚡
            </span>
            <div>
              <h2 class="text-sm font-bold font-mono tracking-tight text-white">
                Fleet Devices
              </h2>
              <span class="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                {{ fleet.totalCount() }} Connected Hardware
              </span>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <!-- Manual Refresh -->
            <button
              (click)="refresh()"
              class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 flex items-center justify-center text-xs transition-colors"
              title="Refresh Telemetry"
            >
              🔄
            </button>

            <!-- Show All on Map Button -->
            <button
              (click)="viewAllOnMap()"
              class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-sm shadow-indigo-600/30 transition-all font-mono flex items-center gap-1.5"
            >
              <span>🗺️</span>
              <span>All on Map</span>
            </button>
          </div>
        </div>

        <!-- Search Input -->
        <div class="mt-3 relative">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            placeholder="Search Vehicle Plate or IMEI..."
            class="w-full pl-9 pr-4 py-2 bg-slate-950/80 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono transition-all"
          />
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">🔍</span>
          @if (searchQuery) {
            <button
              (click)="searchQuery = ''"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
            >
              ✕
            </button>
          }
        </div>

        <!-- Filter Status Horizontal Carousel -->
        <div class="flex items-center gap-2 mt-3 overflow-x-auto pb-1 no-scrollbar">
          <button
            (click)="selectedCategory.set('ALL')"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'ALL'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-slate-800/80 text-slate-400 border border-white/5'"
          >
            <span>All</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-900/60">{{ fleet.totalCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('MOVING')"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'MOVING'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-800/80 text-slate-400 border border-white/5'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>Moving</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-900/60">{{ fleet.movingCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('IDLE')"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'IDLE'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-slate-800/80 text-slate-400 border border-white/5'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            <span>Idle</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-900/60">{{ fleet.idleCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('STOPPED')"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'STOPPED'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'bg-slate-800/80 text-slate-400 border border-white/5'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
            <span>Stopped</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-900/60">{{ fleet.stoppedCount() }}</span>
          </button>

          <button
            (click)="selectedCategory.set('OFFLINE')"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0 flex items-center gap-1"
            [ngClass]="selectedCategory() === 'OFFLINE'
              ? 'bg-slate-600 text-white shadow-xs'
              : 'bg-slate-800/80 text-slate-400 border border-white/5'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            <span>Offline</span>
            <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-900/60">{{ fleet.offlineCount() }}</span>
          </button>
        </div>
      </div>

      <!-- Main Devices List -->
      <div class="px-4 pt-4 space-y-3 flex-1">
        @if (fleet.isLoading() && filteredDevices().length === 0) {
          <!-- Loading State Skeletons -->
          <div class="space-y-3">
            @for (i of [1, 2, 3]; track i) {
              <div class="p-4 rounded-2xl bg-slate-900/60 border border-white/5 animate-pulse space-y-3">
                <div class="h-6 w-32 bg-slate-800 rounded"></div>
                <div class="h-10 w-full bg-slate-800/60 rounded-xl"></div>
                <div class="h-8 w-full bg-slate-800/40 rounded-xl"></div>
              </div>
            }
          </div>
        } @else if (filteredDevices().length === 0) {
          <!-- Empty State -->
          <div class="text-center py-16 px-4 space-y-3">
            <div class="w-16 h-16 rounded-2xl bg-slate-900 border border-white/10 text-slate-500 mx-auto flex items-center justify-center text-3xl">
              🚗
            </div>
            <div class="space-y-1">
              <h3 class="text-sm font-bold font-mono text-slate-300">No Vehicles Found</h3>
              <p class="text-xs text-slate-500 max-w-xs mx-auto">
                No active devices match the current filter or search criteria.
              </p>
            </div>
          </div>
        } @else {
          <!-- Vehicle Cards -->
          @for (v of filteredDevices(); track v.deviceId) {
            <div class="p-4 rounded-2xl bg-slate-900/80 border border-white/10 shadow-sm space-y-3 hover:border-indigo-500/40 transition-all">
              <!-- Top Row: Registration Plate & Speed/Status Pill -->
              <div class="flex items-start justify-between gap-2">
                <div>
                  <!-- Indian HSRP Plate Style -->
                  <div class="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-slate-950 rounded-md border border-slate-950 font-mono font-black text-xs tracking-wider shadow-inner">
                    <span class="text-[9px] px-0.5 bg-blue-900 text-white rounded font-sans font-bold">IND</span>
                    <span>{{ v.vehicleRegistration }}</span>
                  </div>
                  <div class="text-[11px] font-mono text-slate-400 mt-1">
                    {{ v.customerName }} • <span class="select-all">{{ v.imei }}</span>
                  </div>
                </div>

                <!-- Status Badge -->
                <div class="text-right space-y-1">
                  <span
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                    [ngClass]="{
                      'bg-emerald-500/20 text-emerald-300 border-emerald-500/30': v.category === 'MOVING',
                      'bg-amber-500/20 text-amber-300 border-amber-500/30': v.category === 'IDLE',
                      'bg-rose-500/20 text-rose-300 border-rose-500/30': v.category === 'STOPPED',
                      'bg-slate-500/20 text-slate-400 border-slate-500/30': v.category === 'OFFLINE'
                    }"
                  >
                    <span class="w-1.5 h-1.5 rounded-full" [ngClass]="{
                      'bg-emerald-400 animate-pulse': v.category === 'MOVING',
                      'bg-amber-400': v.category === 'IDLE',
                      'bg-rose-400': v.category === 'STOPPED',
                      'bg-slate-400': v.category === 'OFFLINE'
                    }"></span>
                    {{ v.category === 'MOVING' ? (v.speedKph + ' km/h') : v.category }}
                  </span>
                  <div class="text-[10px] font-mono text-slate-500">
                    {{ formatLastSeen(v.eventTime) }}
                  </div>
                </div>
              </div>

              <!-- Quick Telemetry Stats Grid -->
              <div class="grid grid-cols-3 gap-2 p-2.5 bg-slate-950/70 rounded-xl border border-white/5 text-[11px] font-mono">
                <div>
                  <span class="text-slate-500 text-[10px] block font-sans">Ignition</span>
                  <span [ngClass]="v.ignition ? 'text-emerald-400 font-bold' : 'text-slate-400'">
                    {{ v.ignition ? '⚡ ON' : '⭕ OFF' }}
                  </span>
                </div>

                <div>
                  <span class="text-slate-500 text-[10px] block font-sans">Battery</span>
                  <span class="text-slate-300">
                    {{ v.batteryVoltage || 12.6 }}V
                  </span>
                </div>

                <div>
                  <span class="text-slate-500 text-[10px] block font-sans">Satellites</span>
                  <span class="text-slate-300">
                    {{ v.satelliteCount || 12 }} Sats
                  </span>
                </div>
              </div>

              <!-- Coordinates & Action Buttons -->
              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="text-[10px] font-mono text-slate-400 truncate max-w-[140px] select-all">
                  📍 {{ v.latitude | number:'1.4-4' }}, {{ v.longitude | number:'1.4-4' }}
                </span>

                <div class="flex items-center gap-1.5">
                  <!-- Playback Button -->
                  <button
                    (click)="openPlayback(v)"
                    class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-mono border border-white/10 flex items-center gap-1 transition-colors"
                  >
                    <span>⏪</span> Playback
                  </button>

                  <!-- Live Track Button -->
                  <button
                    (click)="openLiveTrack(v)"
                    class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-mono font-bold shadow-xs flex items-center gap-1 transition-colors"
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
export class MobileFleetListComponent implements OnInit {
  fleet = inject(FleetService);
  private router = inject(Router);
  private toast = inject(ToastService);

  searchQuery = '';
  selectedCategory = signal<string>('ALL');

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
          d.customerName?.toLowerCase().includes(q)
      );
    }
    return list;
  });

  ngOnInit() {
    this.refresh();
  }

  refresh() {
    this.fleet.loadLatestPositions().subscribe({
      error: (err) => {
        this.toast.error('Failed to sync fleet: ' + err.message);
      },
    });
  }

  viewAllOnMap() {
    this.router.navigate(['/tabs/map']);
  }

  openLiveTrack(device: MobileDevicePosition) {
    this.fleet.selectedDevice.set(device);
    this.router.navigate(['/device', device.deviceId, 'track']);
  }

  openPlayback(device: MobileDevicePosition) {
    this.fleet.selectedDevice.set(device);
    this.router.navigate(['/device', device.deviceId, 'playback']);
  }

  formatLastSeen(dateStr: any): string {
    if (!dateStr) return 'Just now';
    try {
      const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
      if (diff < 10) return 'Just now';
      if (diff < 60) return `${diff}s ago`;
      if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
      return `${Math.floor(diff / 3600)}h ago`;
    } catch {
      return 'Just now';
    }
  }
}
