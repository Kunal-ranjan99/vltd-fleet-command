import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

export interface TcpPacketItem {
  id: string;
  timestamp: string;
  remote_addr: string;
  imei: string;
  vehicle_reg_no?: string;
  packet_type: string;
  vendor_id?: string;
  raw: string;
  speed_kph?: number;
  latitude?: number;
  latitude_dir?: string;
  longitude?: number;
  longitude_dir?: string;
  heading_deg?: number;
  altitude?: number;
  satellite_count?: number;
  ignition?: boolean;
  main_input_voltage?: number;
  battery_voltage?: number;
  network_operator?: string;
  gsm_signal_strength?: number;
  valid?: boolean;
}

@Component({
  selector: 'app-tcp-stream',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6 font-sans">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-indigo-600 dark:text-indigo-400">⚡</span> Rust TCP Hardware Ingestion Monitor
            </h2>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              PORT 5001 (ACTIVE)
            </span>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time feed of incoming AIS-140 GPS hardware packets. Strictly capped to the <span class="font-semibold text-slate-700 dark:text-slate-300">latest 10 records</span> in an in-memory rolling buffer — zero disk log accumulation.
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button
            (click)="toggleAutoRefresh()"
            class="btn btn-sm text-xs font-semibold"
            [class.btn-primary]="isAutoRefreshing()"
            [class.btn-outline]="!isAutoRefreshing()"
          >
            <span>{{ isAutoRefreshing() ? '⏸ Pause Stream' : '▶ Resume Auto-Refresh' }}</span>
          </button>

          <button
            (click)="loadPackets()"
            class="btn btn-outline btn-sm text-xs font-semibold"
            [disabled]="loading()"
            title="Fetch latest 10 packets"
          >
            🔄 Refresh
          </button>

          <button
            (click)="sendTestPacket()"
            class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
            [disabled]="injecting()"
          >
            ⚡ Send Test Packet
          </button>
        </div>
      </div>

      <!-- System Health & Architecture Summary -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <!-- Metric 1: Listening TCP Socket -->
        <div class="glass-panel p-4 rounded-xl border-l-4 border-l-indigo-500 bg-white dark:bg-slate-900 shadow-xs">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>TCP LISTENER</span>
            <span class="text-indigo-600 dark:text-indigo-400 font-bold">PORT 5001</span>
          </div>
          <div class="text-lg font-black text-slate-800 dark:text-white font-mono mt-1">0.0.0.0:5001</div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Accepts MoRTH AIS-140 GPS raw sockets</p>
        </div>

        <!-- Metric 2: Rolling Buffer Depth -->
        <div class="glass-panel p-4 rounded-xl border-l-4 border-l-emerald-500 bg-white dark:bg-slate-900 shadow-xs">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>BUFFER DEPTH</span>
            <span class="text-emerald-600 dark:text-emerald-400 font-bold">RING QUEUE</span>
          </div>
          <div class="text-lg font-black text-slate-800 dark:text-white font-mono mt-1">
            {{ packets().length }} / 10 <span class="text-xs font-normal text-slate-400">Records Max</span>
          </div>
          <p class="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">Automatic LTRIM FIFO capping</p>
        </div>

        <!-- Metric 3: Disk Space Protection -->
        <div class="glass-panel p-4 rounded-xl border-l-4 border-l-amber-500 bg-white dark:bg-slate-900 shadow-xs">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>DISK PROTECTION</span>
            <span class="text-amber-600 dark:text-amber-400 font-bold">SAFE</span>
          </div>
          <div class="text-lg font-black text-slate-800 dark:text-white font-mono mt-1">Zero-Disk Logging</div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">No disk log files will fill server disk</p>
        </div>

        <!-- Metric 4: Auto-Refresh Status -->
        <div class="glass-panel p-4 rounded-xl border-l-4 border-l-sky-500 bg-white dark:bg-slate-900 shadow-xs">
          <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>STREAM REFRESH</span>
            <span class="text-sky-600 dark:text-sky-400 font-bold">{{ isAutoRefreshing() ? 'ACTIVE' : 'PAUSED' }}</span>
          </div>
          <div class="text-lg font-black text-slate-800 dark:text-white font-mono mt-1">
            Every 2 Seconds
          </div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Last synced: {{ lastSyncedTime() }}</p>
        </div>
      </div>

      <!-- Device Connection Quick Help -->
      <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <span class="text-base">📡</span>
          <span><strong>Physical Hardware Configuration:</strong> Point GPS trackers to <code class="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded font-mono text-indigo-600 dark:text-indigo-400">&lt;SERVER_IP&gt;:5001</code> (Protocol: <strong>TCP</strong>).</span>
        </div>
        <div class="flex items-center gap-2 font-mono text-[11px]">
          <span>Test via terminal:</span>
          <button
            (click)="copyTerminalCommand()"
            class="px-2 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1 transition-colors"
          >
            📋 Copy netcat command
          </button>
        </div>
      </div>

      <!-- Latest 10 Incoming Packets Feed -->
      <div class="glass-panel rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-[#111827] shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/20">
          <div class="flex items-center gap-2">
            <span class="font-bold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300 font-mono">
              Incoming TCP Packets (Latest 10)
            </span>
            <span class="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
              FIFO BUFFER
            </span>
          </div>
          <span class="text-xs text-slate-400 font-mono">Showing {{ packets().length }} of 10 max</span>
        </div>

        @if (packets().length === 0) {
          <!-- Empty State -->
          <div class="py-16 text-center space-y-3 px-4">
            <div class="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/50 flex items-center justify-center text-2xl shadow-xs">
              📡
            </div>
            <h3 class="text-sm font-bold text-slate-800 dark:text-white font-mono">
              Waiting for Incoming GPS TCP Packets on Port 5001
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              No hardware devices have sent packets yet. As soon as a tracker or simulator connects to TCP port 5001, the raw packet will appear here instantly.
            </p>
            <div class="pt-2">
              <button (click)="sendTestPacket()" class="btn btn-primary btn-xs text-xs font-semibold">
                ⚡ Inject Sample AIS-140 Packet Now
              </button>
            </div>
          </div>
        } @else {
          <!-- Packets List -->
          <div class="divide-y divide-slate-100 dark:divide-slate-800/60">
            @for (pkt of packets(); track pkt.id; let idx = $index) {
              <div class="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors space-y-2.5">
                <!-- Top Row: Index, Time, IP, IMEI, Type -->
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-center border border-slate-200 dark:border-slate-700">
                      #{{ idx + 1 }}
                    </span>

                    <span class="font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                      {{ formatTime(pkt.timestamp) }}
                    </span>

                    <span class="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono text-[11px] border border-slate-200 dark:border-slate-700" title="Remote Client Socket">
                      Client: {{ pkt.remote_addr }}
                    </span>

                    <span class="px-2 py-0.5 rounded font-mono font-bold text-xs bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      IMEI: {{ pkt.imei }}
                    </span>

                    <!-- Packet Type Badge -->
                    <span
                      class="px-2 py-0.5 rounded font-mono font-bold text-[11px] uppercase border"
                      [ngClass]="{
                        'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800': pkt.packet_type === 'PVT',
                        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800 animate-pulse': pkt.packet_type === 'EPB' || pkt.packet_type === 'EMR',
                        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800': pkt.packet_type === 'ALT',
                        'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800': pkt.packet_type === 'LOGIN' || pkt.packet_type === 'LGN',
                        'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700': pkt.packet_type !== 'PVT' && pkt.packet_type !== 'EPB' && pkt.packet_type !== 'ALT' && pkt.packet_type !== 'LOGIN' && pkt.packet_type !== 'LGN'
                      }"
                    >
                      {{ pkt.packet_type }}
                    </span>
                  </div>

                  <!-- Validity & Telemetry Quick Tag -->
                  <div class="flex items-center gap-2">
                    @if (pkt.valid !== false) {
                      <span class="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        Valid AIS-140
                      </span>
                    } @else {
                      <span class="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-600 dark:text-amber-400">
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                        Raw / Custom
                      </span>
                    }

                    <button
                      (click)="copyRaw(pkt.raw)"
                      class="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded text-[11px] font-mono text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
                      title="Copy raw packet string"
                    >
                      Copy
                    </button>
                  </div>
                </div>

                <!-- Parsed Telemetry Attributes (If Available) -->
                @if (pkt.latitude !== undefined && pkt.latitude !== null) {
                  <div class="flex flex-wrap items-center gap-3 text-[11px] font-mono bg-slate-50 dark:bg-slate-800/40 px-3 py-1.5 rounded-lg border border-slate-200/70 dark:border-slate-800/70 text-slate-600 dark:text-slate-300">
                    <span class="flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
                      📍 <strong>Coords:</strong> {{ pkt.latitude | number:'1.6-6' }},{{ pkt.latitude_dir || 'N' }},{{ pkt.longitude | number:'1.6-6' }},{{ pkt.longitude_dir || 'E' }}
                    </span>
                    @if (pkt.vehicle_reg_no) {
                      <span class="flex items-center gap-1 text-slate-900 dark:text-white font-bold">
                        🚛 {{ pkt.vehicle_reg_no }}
                      </span>
                    }
                    <span class="flex items-center gap-1">
                      ⚡ <strong>Speed:</strong> {{ pkt.speed_kph || 0 }} km/h
                    </span>
                    <span class="flex items-center gap-1">
                      🔑 <strong>Ignition:</strong>
                      <span [class.text-emerald-500]="pkt.ignition" [class.text-slate-400]="!pkt.ignition">
                        {{ pkt.ignition ? 'ON' : 'OFF' }}
                      </span>
                    </span>
                    @if (pkt.main_input_voltage) {
                      <span class="flex items-center gap-1">
                        🔋 <strong>Main:</strong> {{ pkt.main_input_voltage }}V
                      </span>
                    }
                    @if (pkt.battery_voltage) {
                      <span class="flex items-center gap-1">
                        📱 <strong>Device:</strong> {{ pkt.battery_voltage }}V
                      </span>
                    }
                    @if (pkt.satellite_count) {
                      <span class="flex items-center gap-1">
                        🛰️ <strong>Sats:</strong> {{ pkt.satellite_count }}
                      </span>
                    }
                    @if (pkt.altitude) {
                      <span class="flex items-center gap-1">
                        🏔️ <strong>Alt:</strong> {{ pkt.altitude }}m
                      </span>
                    }
                    @if (pkt.network_operator) {
                      <span class="flex items-center gap-1 uppercase">
                        📶 {{ pkt.network_operator }} ({{ pkt.gsm_signal_strength || 21 }}/31)
                      </span>
                    }
                  </div>
                }

                <!-- Raw Packet String Display -->
                <div class="relative bg-slate-900 rounded-lg p-2.5 font-mono text-[11px] text-emerald-400 overflow-x-auto select-all border border-slate-800">
                  <span class="text-slate-500 select-none mr-2">$</span>{{ pkt.raw.startsWith('$') ? pkt.raw.slice(1) : pkt.raw }}
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class TcpStreamComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  packets = signal<TcpPacketItem[]>([]);
  loading = signal<boolean>(false);
  injecting = signal<boolean>(false);
  isAutoRefreshing = signal<boolean>(true);
  lastSyncedTime = signal<string>('Just now');

  private refreshIntervalId: any = null;

  ngOnInit() {
    this.loadPackets();
    this.startAutoRefresh();
  }

  ngOnDestroy() {
    this.stopAutoRefresh();
  }

  loadPackets() {
    this.loading.set(true);
    this.api.get<{ count: number; packets: TcpPacketItem[]; timestamp: string }>('telemetry/tcp-stream', { limit: 10 })
      .subscribe({
        next: (res) => {
          this.packets.set(res.packets || []);
          this.lastSyncedTime.set(new Date().toLocaleTimeString('en-IN', { hour12: false }));
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          // Gracefully handle offline or network delay without spamming toasts
        },
      });
  }

  toggleAutoRefresh() {
    if (this.isAutoRefreshing()) {
      this.stopAutoRefresh();
      this.isAutoRefreshing.set(false);
      this.toast.info('Auto-refresh paused.');
    } else {
      this.startAutoRefresh();
      this.isAutoRefreshing.set(true);
      this.loadPackets();
      this.toast.success('Auto-refresh resumed (every 2s).');
    }
  }

  startAutoRefresh() {
    this.stopAutoRefresh();
    this.refreshIntervalId = setInterval(() => {
      this.loadPackets();
    }, 2000);
  }

  stopAutoRefresh() {
    if (this.refreshIntervalId) {
      clearInterval(this.refreshIntervalId);
      this.refreshIntervalId = null;
    }
  }

  sendTestPacket() {
    this.injecting.set(true);
    const sampleImei = `86832908${String(Math.floor(1000000 + Math.random() * 8999999))}`;
    const sampleSpeed = (Math.floor(10 + Math.random() * 600) / 10).toFixed(1);
    const samplePacket = `$PVT,TRAXINA,4.1.01,NR,02,L,${sampleImei},BR24GA1732,1,06102026,124951,25.616653,N,85.109353,E,${sampleSpeed},091.11,24,023.6,01.0,00.6,airtel,1,1,24.1,4.3,0,C,21,405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE*`;

    this.api.post('telemetry/tcp-stream/test-packet', { packet: samplePacket })
      .subscribe({
        next: () => {
          this.injecting.set(false);
          this.toast.success('Test AIS-140 packet injected into TCP rolling stream!');
          this.loadPackets();
        },
        error: (err) => {
          this.injecting.set(false);
          this.toast.error('Failed to inject test packet: ' + err.message);
        },
      });
  }

  copyRaw(raw: string) {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(raw);
      this.toast.success('Raw packet copied to clipboard.');
    }
  }

  copyTerminalCommand() {
    const cmd = `echo '$PVT,TRAXINA,4.1.01,NR,02,H,868329087775858,BR24GA1732,1,06102026,124951,25.616653,N,85.109353,E,0.2,091.11,24,023.6,01.0,00.6,airtel,0,1,24.1,4.3,0,C,21,405,52,0643,b05d,b054,643,17,178c,643,13,b059,643,11,0,0,0,0000,00,000107,2FDE*' | nc -w1 localhost 5001`;
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(cmd);
      this.toast.success('Terminal netcat command copied to clipboard.');
    }
  }

  formatTime(isoString: string): string {
    if (!isoString) return '--';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('en-IN', { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
    } catch {
      return isoString;
    }
  }
}
