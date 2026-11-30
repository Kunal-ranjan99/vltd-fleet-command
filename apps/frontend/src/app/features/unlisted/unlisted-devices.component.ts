import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { isValidImei } from '@vltd/shared';

@Component({
  selector: 'app-unlisted-devices',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6 font-sans">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-amber-500">📡</span> Hardware Staging Queue
            </h2>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/60">
              QUARANTINE / UNLISTED
            </span>
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500" [class.animate-pulse]="autoRefresh()"></span>
              TCP 5001 INGEST
            </span>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Physical VLTD trackers actively transmitting to your Rust TCP Gateway that are not yet admitted into the fleet database. Verify telemetry and graduate to official fleet with 1 click.
          </p>
        </div>

        <!-- Header Actions -->
        <div class="flex items-center gap-2">
          <!-- Auto-refresh Toggle -->
          <button
            (click)="toggleAutoRefresh()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5"
            [ngClass]="autoRefresh()
              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
              : 'bg-white text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'"
          >
            <span class="w-2 h-2 rounded-full" [ngClass]="autoRefresh() ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'"></span>
            {{ autoRefresh() ? 'Auto-Sync (3s)' : 'Paused' }}
          </button>

          <!-- Refresh Button -->
          <button
            (click)="loadUnlistedDevices()"
            class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1"
          >
            <span>🔄</span> Refresh
          </button>

          <!-- Inject Test Packet Button -->
          <button
            (click)="injectTestDevice()"
            [disabled]="isInjecting()"
            class="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50"
          >
            <span>⚡</span> Inject Test Device
          </button>
        </div>
      </div>

      <!-- Quick Metrics Summary -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="p-3.5 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center text-lg font-bold">
            📡
          </div>
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Unlisted Hardware</div>
            <div class="text-xl font-bold font-mono text-slate-900 dark:text-white">{{ unlistedDevices().length }} Devices</div>
          </div>
        </div>

        <div class="p-3.5 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 flex items-center justify-center text-lg font-bold">
            🔒
          </div>
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Quarantine State</div>
            <div class="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">Zero Main Map Leakage</div>
          </div>
        </div>

        <div class="p-3.5 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center text-lg font-bold">
            ⚡
          </div>
          <div>
            <div class="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Admission Flow</div>
            <div class="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1">1-Click Stepper Onboarding</div>
          </div>
        </div>
      </div>

      <!-- Devices Grid / Table -->
      @if (unlistedDevices().length === 0) {
        <!-- Empty State with Instructions -->
        <div class="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-12 text-center space-y-4 shadow-xs">
          <div class="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 mx-auto flex items-center justify-center text-2xl font-bold">
            📡
          </div>
          <div class="max-w-md mx-auto space-y-1.5">
            <h3 class="text-base font-bold text-slate-900 dark:text-white font-mono">No Unlisted Hardware Transmitting</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              When a physical tracker connects to TCP port <strong>5001</strong> or sends test packets, it will appear here in quarantine until you choose to whitelist it.
            </p>
          </div>

          <!-- Quick Test Actions & Help Snippets -->
          <div class="pt-4 max-w-xl mx-auto space-y-3">
            <button
              (click)="injectTestDevice()"
              [disabled]="isInjecting()"
              class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all inline-flex items-center gap-2"
            >
              <span>⚡</span> Inject Sample Device Now
            </button>

            <!-- Command Line Cheat Sheet -->
            <div class="p-4 bg-slate-950 text-slate-200 rounded-xl border border-slate-800 text-left space-y-2 text-xs font-mono">
              <span class="text-[11px] text-slate-400 block font-sans">Or send a real test packet from terminal:</span>
              <div class="flex items-center justify-between bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <code class="text-[11px] text-amber-300 select-all overflow-x-auto">
                  echo -e '$PVT,860240000001017,1,061026,083015,28.6139,N,77.2090,E,45.2,180.0,1*5C\\r\\n' | nc &lt;SERVER_IP&gt; 5001
                </code>
              </div>
            </div>
          </div>
        </div>
      } @else {
        <!-- List of Unlisted Hardware -->
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          @for (device of unlistedDevices(); track device.imei) {
            <div class="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:border-amber-400/60 dark:hover:border-amber-500/40 transition-all space-y-4 relative overflow-hidden">
              <!-- Top Glow Bar -->
              <div class="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-indigo-500"></div>

              <!-- Header: IMEI & Status -->
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-mono text-slate-400">IMEI:</span>
                    <span class="text-sm font-bold font-mono text-slate-900 dark:text-white select-all">
                      {{ device.imei }}
                    </span>
                    @if (isLuhnValid(device.imei)) {
                      <span class="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300">
                        ✓ LUHN
                      </span>
                    }
                  </div>
                  <span class="text-[11px] text-slate-500 font-mono block mt-0.5">
                    Remote Socket: {{ device.remoteAddr }}
                  </span>
                </div>

                <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-400">
                  QUARANTINED
                </span>
              </div>

              <!-- Live Telemetry Card -->
              <div class="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800/80 grid grid-cols-2 gap-2 text-xs font-mono">
                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">Coordinates:</span>
                  @if (device.latitude && device.longitude) {
                    <span class="text-slate-800 dark:text-slate-200 font-semibold font-mono select-all">
                      {{ device.formattedCoordinates || (device.latitude + ',' + (device.latitudeDir || 'N') + ',' + device.longitude + ',' + (device.longitudeDir || 'E')) }}
                    </span>
                  } @else {
                    <span class="text-slate-400 italic">No GPS Fix</span>
                  }
                </div>

                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">Speed & Heading:</span>
                  <span class="text-slate-800 dark:text-slate-200 font-semibold">
                    {{ device.speedKph || 0 }} km/h ({{ device.headingDeg || 0 }}°)
                  </span>
                </div>

                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">Ignition:</span>
                  <span class="font-semibold" [ngClass]="device.ignition ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'">
                    {{ device.ignition ? '⚡ ON' : '⭕ OFF' }}
                  </span>
                </div>

                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">Battery & Sats:</span>
                  <span class="text-slate-800 dark:text-slate-200">
                    {{ device.batteryVoltage || 12.6 }}V ({{ device.satelliteCount || 12 }} sats)
                  </span>
                </div>
              </div>

              <!-- Raw Packet Preview -->
              @if (device.rawPacket) {
                <div class="p-2 bg-slate-950 text-slate-300 rounded-lg text-[10px] font-mono select-all truncate border border-slate-800" title="{{ device.rawPacket }}">
                  {{ device.rawPacket }}
                </div>
              }

              <!-- Actions -->
              <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span class="text-[10px] text-slate-400 font-mono">
                  Ping: {{ formatTime(device.lastSeen) }}
                </span>

                <div class="flex items-center gap-1.5">
                  <!-- Reject Button -->
                  <button
                    (click)="rejectDevice(device.imei)"
                    class="px-2.5 py-1.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 dark:bg-slate-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-800 rounded-lg text-xs font-medium transition-all flex items-center gap-1"
                    title="Dismiss/Reject device from staging queue"
                  >
                    <span>✕</span> Reject
                  </button>

                  <!-- 1-Click Onboard CTA -->
                  <button
                    (click)="onboardDevice(device.imei)"
                    class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 font-sans"
                  >
                    <span>⚡</span> Onboard & Whitelist
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class UnlistedDevicesComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private router = inject(Router);

  unlistedDevices = signal<any[]>([]);
  autoRefresh = signal<boolean>(true);
  isInjecting = signal<boolean>(false);
  private refreshTimer: any = null;

  ngOnInit() {
    this.loadUnlistedDevices();
    this.startAutoRefresh();
  }

  ngOnDestroy() {
    this.stopAutoRefresh();
  }

  loadUnlistedDevices() {
    this.api.get<any>('telemetry/unlisted-devices').subscribe({
      next: (res) => {
        this.unlistedDevices.set(res?.items || []);
      },
      error: () => {},
    });
  }

  toggleAutoRefresh() {
    this.autoRefresh.set(!this.autoRefresh());
    if (this.autoRefresh()) {
      this.startAutoRefresh();
      this.toast.info('Auto-refresh resumed (every 3 seconds)');
    } else {
      this.stopAutoRefresh();
      this.toast.info('Auto-refresh paused');
    }
  }

  private startAutoRefresh() {
    this.stopAutoRefresh();
    this.refreshTimer = setInterval(() => {
      this.loadUnlistedDevices();
    }, 3000);
  }

  private stopAutoRefresh() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  isLuhnValid(imei: string): boolean {
    return isValidImei(imei);
  }

  formatTime(isoString: string): string {
    if (!isoString) return 'Just now';
    try {
      const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
      if (diff < 5) return 'Just now';
      if (diff < 60) return `${diff}s ago`;
      if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
      return `${Math.floor(diff / 3600)}h ago`;
    } catch {
      return 'Just now';
    }
  }

  onboardDevice(imei: string) {
    this.router.navigate(['/whitelisting'], { queryParams: { imei } });
  }

  rejectDevice(imei: string) {
    if (!confirm(`Are you sure you want to reject and dismiss device IMEI ${imei} from staging?`)) {
      return;
    }
    this.api.delete<any>(`telemetry/unlisted-devices/${imei}`).subscribe({
      next: () => {
        this.toast.info(`Device ${imei} rejected and removed from staging queue`);
        this.unlistedDevices.update((list) => list.filter((d) => d.imei !== imei));
      },
      error: () => {
        this.toast.error(`Failed to reject device ${imei}`);
      },
    });
  }

  injectTestDevice() {
    this.isInjecting.set(true);
    // Generate a fresh test IMEI
    const testImei = '86832908' + Math.floor(1000000 + Math.random() * 8999999).toString();
    const packet = `$PVT,TRAXINA,4.1.01,NR,02,L,${testImei},BR24GA1732,1,06102026,124951,25.616653,N,85.109353,E,42.5,091.11,24,023.6,01.0,00.6,airtel,1,1,24.1,4.3,0,C,21,405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE*`;

    this.api.post<any>('telemetry/tcp-stream/test-packet', { packet }).subscribe({
      next: () => {
        this.toast.success(`Injected test device ${testImei} into Staging Queue!`);
        this.loadUnlistedDevices();
        this.isInjecting.set(false);
      },
      error: () => {
        this.toast.error('Failed to inject test device');
        this.isInjecting.set(false);
      },
    });
  }
}
