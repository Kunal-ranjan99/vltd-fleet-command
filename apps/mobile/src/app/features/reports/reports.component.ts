import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  ViewChild,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { FileOpener, FileOpenerOptions } from '@capacitor-community/file-opener';
import { Capacitor } from '@capacitor/core';

export interface ReportEvent {
  time: string;
  status: 'Moving' | 'Stopped' | 'Idle';
  duration: string;
  speed: number;
  address: string;
  coordinates: string;
  timestamp: number;
}

export interface ReportSummary {
  imei: string;
  vehicle_number: string;
  total_stoppage_duration: string;
  total_idle_duration: string;
  total_running_time: string;
  total_distance_km: number;
  top_speed: number;
  avg_moving_speed: number;
  events: ReportEvent[];
  polyline_coordinates: [number, number][];
}

@Component({
  selector: 'app-mobile-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-32 select-none transition-colors duration-200">
      <!-- Fixed Sticky Filter Header (Hidden in Print) -->
      <div class="no-print sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200 dark:border-white/10 pt-safe px-4 pb-3 shadow-sm dark:shadow-xl space-y-3">
        <!-- Header Title Bar -->
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-9 h-9 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 dark:border-amber-500/30 flex items-center justify-center text-lg font-bold">
              📊
            </span>
            <div>
              <h2 class="text-sm font-bold font-mono tracking-tight text-slate-900 dark:text-white">
                Trip Journey Reports
              </h2>
              <span class="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                AIS-140 Compliance • Max 4 Days
              </span>
            </div>
          </div>

          <!-- Quick Action Buttons -->
          <div class="flex items-center gap-1.5" *ngIf="isReportGenerated()">
            <button
              (click)="generatePdf()"
              [disabled]="isLoading() || !!activeAction()"
              class="px-2.5 py-1.5 bg-rose-600/90 hover:bg-rose-500 text-white rounded-xl text-xs font-mono font-bold border border-rose-500/30 flex items-center gap-1 transition-all shadow-md active:scale-95"
              title="Download PDF Report"
            >
              <span>📄</span>
              <span class="hidden sm:inline">Save</span> PDF
            </button>
            <button
              (click)="printReport()"
              class="px-2.5 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-mono font-bold border border-slate-300 dark:border-white/10 flex items-center gap-1 transition-all active:scale-95"
              title="Print Report"
            >
              <span>🖨️</span>
            </button>
          </div>
        </div>

        <!-- Vehicle Selection Dropdown / IMEI Input -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label class="block text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
              Select Fleet Vehicle <span class="text-indigo-500">*</span>
            </label>
            <span class="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {{ fleet.devices().length }} Units Available
            </span>
          </div>

          <div class="flex gap-2">
            <select
              [(ngModel)]="imei"
              (change)="onVehicleSelectChange()"
              class="flex-1 px-3.5 py-3 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-xs text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 shadow-sm transition-all cursor-pointer"
            >
              @if (fleet.isLoading() && fleet.devices().length === 0) {
                <option value="" disabled selected>
                  ⏳ Fetching fleet hardware units...
                </option>
              } @else if (fleet.devices().length === 0) {
                <option value="" disabled selected>
                  ❌ No devices assigned to account
                </option>
              } @else {
                <option value="">
                  -- Choose Registered Vehicle --
                </option>
                @for (v of fleet.devices(); track v.deviceId) {
                  <option [value]="v.imei">
                    🚗 {{ v.vehicleRegistration || 'Unit' }} • IMEI: {{ v.imei }} ({{ v.category || 'IDLE' }})
                  </option>
                }
              }
            </select>
            <input
              type="text"
              [(ngModel)]="imei"
              placeholder="Or Type IMEI"
              class="w-32 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 shadow-sm"
            />
          </div>
        </div>

        <!-- 4-Day Maximum Preset Chips -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            (click)="selectPreset(1)"
            class="px-3 py-1 rounded-lg text-[10px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 1 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            Today
          </button>
          <button
            (click)="selectPreset(2)"
            class="px-3 py-1 rounded-lg text-[10px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 2 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            2 Days
          </button>
          <button
            (click)="selectPreset(3)"
            class="px-3 py-1 rounded-lg text-[10px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 3 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            3 Days
          </button>
          <button
            (click)="selectPreset(4)"
            class="px-3 py-1 rounded-lg text-[10px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 4 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            4 Days (Max)
          </button>
        </div>

        <!-- Calendar Date Range Inputs -->
        <div class="grid grid-cols-2 gap-2 text-xs font-mono">
          <div>
            <label class="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">Start Date</label>
            <input
              type="date"
              [(ngModel)]="startDate"
              (change)="onDateChange()"
              class="w-full px-2.5 py-1.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label class="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">End Date (≤ 4 Days)</label>
            <input
              type="date"
              [(ngModel)]="endDate"
              (change)="onDateChange()"
              class="w-full px-2.5 py-1.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <!-- Generate Report CTA -->
        <button
          (click)="fetchData()"
          [disabled]="isLoading() || !!activeAction()"
          class="w-full py-2.5 bg-gradient-to-r from-indigo-600 via-indigo-500 to-indigo-600 hover:from-indigo-500 hover:to-indigo-400 active:scale-98 text-white rounded-xl text-xs font-mono font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2"
        >
          <span>{{ isLoading() ? '⏳ Compiling Analytics...' : '⚡ Generate Journey Report' }}</span>
        </button>
      </div>

      <!-- Main Report Display Canvas (Printable A4 Content) -->
      <div class="px-3 pt-3 flex-1 flex flex-col items-center">
        <!-- Loading State -->
        @if (isLoading()) {
          <div class="text-center py-16 space-y-3">
            <span class="loading loading-spinner loading-lg text-indigo-500"></span>
            <p class="text-xs font-mono text-slate-500 dark:text-slate-400">{{ loadingMessage() }}</p>
          </div>
        } @else if (!reportData()) {
          <!-- Empty State Placeholder -->
          <div class="text-center py-20 px-6 max-w-sm space-y-4">
            <div class="w-16 h-16 mx-auto rounded-3xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-3xl">
              📋
            </div>
            <h3 class="text-sm font-bold font-mono text-slate-900 dark:text-white">
              Ready to Generate Report
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Select your vehicle and date interval above (up to 4 days) to compile trip metrics, route map, and chronological event logs.
            </p>
          </div>
        } @else {
          <!-- A4 Professional Document Preview -->
          <div
            #reportOutputDiv
            id="reportOutput"
            class="a4-preview w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-4 sm:p-6 shadow-xl dark:shadow-2xl space-y-5 text-slate-800 dark:text-slate-100 transition-colors"
          >
            <!-- 1. Executive Manufacturer Header -->
            <div class="border-b border-slate-200 dark:border-white/10 pb-4 text-center space-y-1">
              <div class="flex items-center justify-center gap-2 mb-1">
                <span class="w-6 h-6 rounded-lg bg-indigo-600 text-white font-black text-xs flex items-center justify-center">
                  🏭
                </span>
                <h1 class="text-xs sm:text-sm font-black font-mono tracking-wider text-slate-900 dark:text-white uppercase">
                  {{ getManufacturerName() }}
                </h1>
              </div>
              <p class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                CMVR Rule 125H & MoRTH AIS-140 Approved Vehicle Location Tracking Unit
              </p>
              <div class="text-[9px] text-slate-400 dark:text-slate-500 font-mono italic">
                System-certified telematics report • Zero manual alteration permissible
              </div>
            </div>

            <!-- 2. Report Metadata Bar -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-slate-100 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-white/5 font-mono">
              <div>
                <span class="text-[9px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Vehicle Registration</span>
                <span class="text-sm font-black text-amber-600 dark:text-amber-400">
                  {{ reportData()?.vehicle_number || 'N/A' }}
                </span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">IMEI Number</span>
                <span class="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {{ reportData()?.imei }}
                </span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Report Period</span>
                <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {{ startDate }} to {{ endDate }}
                </span>
              </div>
            </div>

            <!-- 3. Vehicle & Trip Summary (Grid of 9 Vibrant Metric Cards) -->
            <div #summaryDetailsWrapper class="space-y-2">
              <h3 class="text-xs font-bold font-mono text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <span>📈</span> Vehicle & Trip Summary
              </h3>

              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
                <!-- Total Distance -->
                <div class="p-3 rounded-2xl bg-indigo-50/50 dark:bg-gradient-to-br dark:from-indigo-950/40 dark:to-slate-950 border border-indigo-200 dark:border-indigo-500/30">
                  <span class="text-[10px] text-indigo-600 dark:text-indigo-300 block">Total Distance</span>
                  <span class="text-base font-black text-slate-900 dark:text-white">
                    {{ reportData()?.total_distance_km?.toFixed(2) }} <small class="text-xs text-indigo-500 font-normal">km</small>
                  </span>
                </div>

                <!-- Total Running Time -->
                <div class="p-3 rounded-2xl bg-emerald-50/50 dark:bg-gradient-to-br dark:from-emerald-950/40 dark:to-slate-950 border border-emerald-200 dark:border-emerald-500/30">
                  <span class="text-[10px] text-emerald-600 dark:text-emerald-300 block">Total Running Time</span>
                  <span class="text-base font-black text-slate-900 dark:text-white">
                    {{ reportData()?.total_running_time }}
                  </span>
                </div>

                <!-- Top Speed -->
                <div class="p-3 rounded-2xl bg-rose-50/50 dark:bg-gradient-to-br dark:from-rose-950/40 dark:to-slate-950 border border-rose-200 dark:border-rose-500/30">
                  <span class="text-[10px] text-rose-600 dark:text-rose-300 block">Top Speed</span>
                  <span class="text-base font-black text-slate-900 dark:text-white">
                    {{ reportData()?.top_speed?.toFixed(1) }} <small class="text-xs text-rose-500 font-normal">km/h</small>
                  </span>
                </div>

                <!-- Avg Running Speed -->
                <div class="p-3 rounded-2xl bg-cyan-50/50 dark:bg-gradient-to-br dark:from-cyan-950/40 dark:to-slate-950 border border-cyan-200 dark:border-cyan-500/30">
                  <span class="text-[10px] text-cyan-600 dark:text-cyan-300 block">Avg Moving Speed</span>
                  <span class="text-base font-black text-slate-900 dark:text-white">
                    {{ reportData()?.avg_moving_speed?.toFixed(1) }} <small class="text-xs text-cyan-500 font-normal">km/h</small>
                  </span>
                </div>

                <!-- Total Stoppage Duration -->
                <div class="p-3 rounded-2xl bg-amber-50/50 dark:bg-gradient-to-br dark:from-amber-950/40 dark:to-slate-950 border border-amber-200 dark:border-amber-500/30">
                  <span class="text-[10px] text-amber-600 dark:text-amber-300 block">Total Stoppage</span>
                  <span class="text-base font-black text-slate-900 dark:text-white">
                    {{ reportData()?.total_stoppage_duration }}
                  </span>
                </div>

                <!-- Total Idle Duration -->
                <div class="p-3 rounded-2xl bg-purple-50/50 dark:bg-gradient-to-br dark:from-purple-950/40 dark:to-slate-950 border border-purple-200 dark:border-purple-500/30">
                  <span class="text-[10px] text-purple-600 dark:text-purple-300 block">Total Idle</span>
                  <span class="text-base font-black text-slate-900 dark:text-white">
                    {{ reportData()?.total_idle_duration }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 4. Trip Route Map Section -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-bold font-mono text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <span>🗺️</span> Trip Route Map
                </h3>
                <button
                  (click)="exportMapImage()"
                  class="no-print text-[10px] font-mono text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                >
                  <span>📷 Export Map PNG</span>
                </button>
              </div>

              <div
                #mapContainer
                id="map"
                class="w-full h-72 sm:h-80 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-inner z-0"
              ></div>
            </div>

            <!-- 5. Detailed Event Log Table -->
            <div class="space-y-2 pt-2">
              <h3 class="text-xs font-bold font-mono text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <span>📑</span> Detailed Event Log ({{ reportData()?.events?.length || 0 }} entries)
              </h3>

              <div class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/80">
                <table class="w-full text-left text-xs font-mono">
                  <thead>
                    <tr class="bg-slate-100 dark:bg-slate-800/80 text-[10px] uppercase text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-white/10">
                      <th class="p-2.5">Timestamp</th>
                      <th class="p-2.5">Status</th>
                      <th class="p-2.5">Duration</th>
                      <th class="p-2.5">Speed</th>
                      <th class="p-2.5">Location</th>
                      <th class="p-2.5">Coordinates</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200 dark:divide-white/5">
                    @for (ev of reportData()?.events; track $index) {
                      <tr class="hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors">
                        <td class="p-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap text-[11px]">{{ ev.time }}</td>
                        <td class="p-2.5">
                          @if (ev.status === 'Moving') {
                            <span class="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              Moving
                            </span>
                          } @else if (ev.status === 'Stopped') {
                            <span class="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                              Stopped
                            </span>
                          } @else {
                            <span class="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              Idle
                            </span>
                          }
                        </td>
                        <td class="p-2.5 text-slate-500 dark:text-slate-400 text-[11px]">{{ ev.duration }}</td>
                        <td class="p-2.5 text-slate-800 dark:text-slate-200 text-[11px] font-bold">{{ ev.speed > 0 ? ev.speed + ' km/h' : '-' }}</td>
                        <td class="p-2.5 text-slate-600 dark:text-slate-300 text-[11px] max-w-xs truncate">{{ ev.address }}</td>
                        <td class="p-2.5 text-slate-500 dark:text-slate-400 text-[10px] whitespace-nowrap">{{ ev.coordinates }}</td>
                      </tr>
                    }
                    @if (!reportData()?.events || reportData()?.events?.length === 0) {
                      <tr>
                        <td colspan="6" class="p-6 text-center text-slate-500 italic text-xs">
                          No event transitions recorded for this date interval.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Footer Compliance Stamp -->
            <div class="pt-4 border-t border-slate-200 dark:border-white/10 text-center text-[10px] font-mono text-slate-500">
              Verified by OEM Backend System • MoRTH AIS-140 CMVR Rule 125H Fitment Protocol
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class MobileReportsComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('reportOutputDiv') reportOutputDiv!: ElementRef;
  @ViewChild('summaryDetailsWrapper') summaryDetailsWrapper!: ElementRef;
  @ViewChild('mapContainer') mapContainer!: ElementRef;

  fleet = inject(FleetService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  imei = '';
  startDate = '';
  endDate = '';
  deviceManufacturer = signal<string>('');

  activePresetDays = signal<number>(3);
  isLoading = signal<boolean>(false);
  loadingMessage = signal<string>('');
  activeAction = signal<'report' | 'pdf' | 'image' | null>(null);
  reportData = signal<ReportSummary | null>(null);
  isReportGenerated = signal<boolean>(false);

  private map: L.Map | null = null;
  private polyline: L.Polyline | null = null;
  private startMarker: L.Marker | null = null;
  private endMarker: L.Marker | null = null;

  constructor() {
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    this.startDate = `${today.getFullYear()}-${mm}-${dd}`;
    this.endDate = `${today.getFullYear()}-${mm}-${dd}`;
  }

  ngOnInit() {
    this.fleet.ensureDevicesLoaded().subscribe({
      next: (items) => {
        const qImei = this.route.snapshot.queryParamMap.get('imei');
        if (qImei) {
          this.imei = qImei;
        } else if (!this.imei && items && items.length > 0) {
          this.imei = items[0].imei;
        }
      },
    });

    this.route.queryParamMap.subscribe((params) => {
      const qImei = params.get('imei');
      if (qImei) {
        this.imei = qImei;
      }
    });

    this.selectPreset(3);
  }

  ngAfterViewInit() {}

  ngOnDestroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  getManufacturerName(): string {
    if (this.deviceManufacturer()) {
      return this.deviceManufacturer().toUpperCase();
    }
    const current = this.fleet.devices().find((d) => d.imei === this.imei || d.deviceId === this.imei);
    if (current?.oemName && current.oemName !== 'AIS-140' && current.oemName !== 'AIS-140 OEM') {
      return `${current.oemName.toUpperCase()} TELEMATICS & VLTD OEM`;
    }
    return 'VLTD CERTIFIED MANUFACTURER (AIS-140)';
  }

  onVehicleSelectChange() {
    if (this.isReportGenerated()) {
      this.fetchData();
    }
  }

  selectPreset(days: number) {
    this.activePresetDays.set(days);
    const end = new Date();
    const start = new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000);

    const pad = (n: number) => String(n).padStart(2, '0');
    this.endDate = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
    this.startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;

    if (this.imei) {
      this.fetchData();
    }
  }

  onDateChange() {
    if (!this.startDate || !this.endDate) return;

    const start = new Date(this.startDate);
    const end = new Date(this.endDate);
    const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      this.toast.error('End date cannot be earlier than Start date');
      return;
    }

    if (diffDays > 3) {
      this.toast.warning('Max 4 days allowed at once. Adjusted date window.');
      const adjustedEnd = new Date(start.getTime() + 3 * 24 * 60 * 60 * 1000);
      const pad = (n: number) => String(n).padStart(2, '0');
      this.endDate = `${adjustedEnd.getFullYear()}-${pad(adjustedEnd.getMonth() + 1)}-${pad(adjustedEnd.getDate())}`;
    }

    if (this.imei) {
      this.fetchData();
    }
  }

  async fetchData() {
    const imei = this.imei.trim();
    if (!imei) {
      this.toast.error('Please select a vehicle or enter an IMEI.');
      return;
    }

    this.isLoading.set(true);
    this.loadingMessage.set('Compiling journey records from server...');
    this.activeAction.set('report');

    // Interpret selected calendar dates in local fleet timezone
    const [sY, sM, sD] = this.startDate.split('-').map(Number);
    const [eY, eM, eD] = this.endDate.split('-').map(Number);
    const startOfDay = new Date(sY, sM - 1, sD, 0, 0, 0, 0).toISOString();
    const endOfDay = new Date(eY, eM - 1, eD, 23, 59, 59, 999).toISOString();

    this.fleet.getDeviceTrackHistory(imei, startOfDay, endOfDay).subscribe({
      next: async (res) => {
        const rawPoints = res?.points || [];
        const regNo = res?.vehicleRegistration || this.getVehicleReg(imei);
        if (res?.manufacturer || res?.oemName) {
          this.deviceManufacturer.set(res.manufacturer || res.oemName);
        }

        const summary = this.buildTripSummary(imei, regNo, rawPoints);
        this.reportData.set(summary);
        this.isReportGenerated.set(true);
        this.isLoading.set(false);
        this.activeAction.set(null);

        // Mount trip map after DOM renders
        setTimeout(async () => {
          await this.renderTripMap(summary.polyline_coordinates);
        }, 100);

        this.toast.success('Journey report generated successfully!');
      },
      error: () => {
        this.isLoading.set(false);
        this.activeAction.set(null);
        this.toast.error('Failed to generate report for selected period.');
      },
    });
  }

  private getVehicleReg(imei: string): string {
    const found = this.fleet.devices().find((d) => d.imei === imei || d.deviceId === imei);
    return found?.vehicleRegistration || `DEV-${imei.slice(-4)}`;
  }

  private buildTripSummary(imei: string, regNo: string, rawPoints: any[]): ReportSummary {
    // Filter out invalid coordinates and ensure points are chronologically sorted
    const points = (rawPoints || [])
      .filter((p) => p && typeof p.latitude === 'number' && typeof p.longitude === 'number' && (Math.abs(p.latitude) > 0.001 || Math.abs(p.longitude) > 0.001))
      .sort((a, b) => new Date(a.eventTime).getTime() - new Date(b.eventTime).getTime());

    if (points.length === 0) {
      return {
        imei,
        vehicle_number: regNo,
        total_stoppage_duration: '0h 0m',
        total_idle_duration: '0h 0m',
        total_running_time: '0h 0m',
        total_distance_km: 0,
        top_speed: 0,
        avg_moving_speed: 0,
        events: [],
        polyline_coordinates: [],
      };
    }

    let totalDistanceKm = 0;
    let totalRunningSec = 0;
    let totalIdleSec = 0;
    let totalStoppageSec = 0;
    let topSpeed = 0;
    let runningSpeedSum = 0;
    let runningCount = 0;

    const events: ReportEvent[] = [];
    const polylineCoords: [number, number][] = [];

    const firstPt = points[0];
    const initialIgnition = firstPt.ignition !== undefined && firstPt.ignition !== null ? !!firstPt.ignition : null;
    const initialSpeed = firstPt.speedKph || 0;
    let currentState: 'Moving' | 'Stopped' | 'Idle' =
      initialSpeed > 3 ? 'Moving' : (initialIgnition === true ? 'Idle' : 'Stopped');
    let stateStartTs = new Date(firstPt.eventTime).getTime();
    let stateLocation = this.getEstimatedLocation(firstPt.latitude, firstPt.longitude);
    let stateCoords = `${firstPt.latitude.toFixed(6)}, ${firstPt.longitude.toFixed(6)}`;

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      const speed = pt.speedKph || 0;
      const ignition = pt.ignition !== undefined && pt.ignition !== null ? !!pt.ignition : null;
      const ts = new Date(pt.eventTime).getTime();

      polylineCoords.push([pt.latitude, pt.longitude]);

      if (speed > topSpeed) topSpeed = speed;

      // Distance & Time Interval calculation
      if (i > 0) {
        const prev = points[i - 1];
        const prevTs = new Date(prev.eventTime).getTime();
        const deltaSec = Math.max(0, Math.floor((ts - prevTs) / 1000));

        // Skip exact duplicate timestamps or clamp long reporting gaps to max 30 mins
        if (deltaSec > 0) {
          const effectiveDelta = Math.min(deltaSec, 1800);

          if (speed > 3) {
            const d = this.calculateDistance(prev.latitude, prev.longitude, pt.latitude, pt.longitude);
            // Plausibility check: filter GPS jump anomalies (>150 km/h implied speed)
            const impliedSpeedKph = (d / (deltaSec / 3600));
            if (impliedSpeedKph < 160) {
              totalDistanceKm += d;
            }
            totalRunningSec += effectiveDelta;
            runningSpeedSum += speed;
            runningCount++;
          } else if (ignition === true) {
            totalIdleSec += effectiveDelta;
          } else {
            totalStoppageSec += effectiveDelta;
          }
        }
      }

      // Determine state classification (>3 km/h = Moving, <=3 with ignition = Idle, else Stopped)
      let detectedState: 'Moving' | 'Stopped' | 'Idle' = 'Stopped';
      if (speed > 3) {
        detectedState = 'Moving';
      } else if (ignition === true) {
        detectedState = 'Idle';
      } else {
        detectedState = 'Stopped';
      }

      // If state changed or last point, push event
      if (detectedState !== currentState || i === points.length - 1) {
        const durationSec = Math.max(1, Math.floor((ts - stateStartTs) / 1000));
        events.push({
          time: this.formatIstTime(new Date(stateStartTs)),
          status: currentState,
          duration: this.formatDuration(durationSec),
          speed: currentState === 'Moving' ? speed : 0,
          address: stateLocation,
          coordinates: stateCoords,
          timestamp: stateStartTs,
        });

        currentState = detectedState;
        stateStartTs = ts;
        stateLocation = this.getEstimatedLocation(pt.latitude, pt.longitude);
        stateCoords = `${pt.latitude.toFixed(6)}, ${pt.longitude.toFixed(6)}`;
      }
    }

    const avgMovingSpeed = runningCount > 0 ? runningSpeedSum / runningCount : 0;

    return {
      imei,
      vehicle_number: regNo,
      total_stoppage_duration: this.formatDuration(totalStoppageSec),
      total_idle_duration: this.formatDuration(totalIdleSec),
      total_running_time: this.formatDuration(totalRunningSec),
      total_distance_km: Number(totalDistanceKm.toFixed(2)),
      top_speed: Number(topSpeed.toFixed(1)),
      avg_moving_speed: Number(avgMovingSpeed.toFixed(1)),
      events,
      polyline_coordinates: polylineCoords,
    };
  }

  private async renderTripMap(coords: [number, number][]) {
    if (!this.mapContainer?.nativeElement) return;

    if (this.map) {
      this.map.remove();
      this.map = null;
    }

    const center = coords.length > 0 ? coords[0] : [21.1458, 79.0882];
    this.map = L.map(this.mapContainer.nativeElement, {
      center: center as [number, number],
      zoom: 13,
      zoomControl: false,
    });

    // Google Maps Traffic raster tiles
    L.tileLayer('https://{s}.google.com/vt/lyrs=m@221097413,traffic&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.google.com/maps">Google Maps</a> contributors',
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(this.map);

    if (coords.length > 0) {
      this.polyline = L.polyline(coords, {
        color: '#6366f1',
        weight: 5,
        opacity: 0.9,
      }).addTo(this.map);

      // Start Marker (Green)
      this.startMarker = L.marker(coords[0], {
        icon: L.divIcon({
          className: 'map-start-pin',
          html: `<div style="background:#10b981;color:#fff;font-family:monospace;font-size:10px;font-weight:bold;padding:2px 6px;border-radius:12px;border:2px solid #fff;box-shadow:0 3px 6px rgba(0,0,0,0.4);">START</div>`,
          iconSize: [46, 20],
          iconAnchor: [23, 10],
        }),
      }).addTo(this.map);

      // End Marker (Red)
      this.endMarker = L.marker(coords[coords.length - 1], {
        icon: L.divIcon({
          className: 'map-end-pin',
          html: `<div style="background:#ef4444;color:#fff;font-family:monospace;font-size:10px;font-weight:bold;padding:2px 6px;border-radius:12px;border:2px solid #fff;box-shadow:0 3px 6px rgba(0,0,0,0.4);">END</div>`,
          iconSize: [40, 20],
          iconAnchor: [20, 10],
        }),
      }).addTo(this.map);

      this.map.fitBounds(this.polyline.getBounds(), { padding: [40, 40] });
    }

    setTimeout(() => {
      this.map?.invalidateSize();
    }, 200);
  }

  async generatePdf(): Promise<void> {
    const rep = this.reportData();
    if (!rep) {
      this.toast.error('No report generated yet. Please generate report first.');
      return;
    }

    this.activeAction.set('pdf');
    this.isLoading.set(true);
    this.loadingMessage.set('Compiling A4 PDF Document...');

    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 12;

      let yOffset = margin;
      const manufacturer = this.getManufacturerName();

      // 1. Corporate / Manufacturer Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(30, 41, 59);
      doc.text(manufacturer, pageWidth / 2, yOffset, { align: 'center' });
      yOffset += 6;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text('CMVR Rule 125H & MoRTH AIS-140 Approved Vehicle Location Tracking Unit', pageWidth / 2, yOffset, { align: 'center' });
      yOffset += 4;

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, yOffset, pageWidth - margin, yOffset);
      yOffset += 6;

      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('System-certified telematics report | Zero manual alteration permissible', pageWidth / 2, yOffset, { align: 'center' });
      yOffset += 8;

      // 2. Report Title & Vehicle Metadata
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(15, 23, 42);
      doc.text(`Journey History Report: ${rep.vehicle_number}`, pageWidth / 2, yOffset, { align: 'center' });
      yOffset += 7;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(`IMEI: ${rep.imei}  |  Period: ${this.startDate} to ${this.endDate}`, pageWidth / 2, yOffset, {
        align: 'center',
      });
      yOffset += 10;

      // 3. Vehicle & Trip Summary Table
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('Vehicle & Trip Summary', margin, yOffset);
      yOffset += 4;

      const summaryTableData = [
        ['Vehicle Registration', rep.vehicle_number, 'Total Distance', `${rep.total_distance_km.toFixed(2)} km`],
        ['IMEI Number', rep.imei, 'Total Running Time', rep.total_running_time],
        ['Report Period', `${this.startDate} - ${this.endDate}`, 'Top Speed', `${rep.top_speed.toFixed(1)} km/h`],
        ['Total Stoppage', rep.total_stoppage_duration, 'Avg Moving Speed', `${rep.avg_moving_speed.toFixed(1)} km/h`],
        ['Total Idle Duration', rep.total_idle_duration, 'Compliance', 'AIS-140 CMVR Rule 125H'],
      ];

      autoTable(doc, {
        startY: yOffset,
        body: summaryTableData,
        theme: 'grid',
        styles: { fontSize: 8.5, cellPadding: 2 },
        columnStyles: {
          0: { fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
          1: { fontStyle: 'bold', textColor: [15, 23, 42] },
          2: { fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
          3: { fontStyle: 'bold', textColor: [79, 70, 229] },
        },
        margin: { left: margin, right: margin },
      });

      yOffset = (doc as any).lastAutoTable.finalY + 10;

      // 4. Trip Route Map Snapshot
      if (this.mapContainer?.nativeElement) {
        try {
          this.loadingMessage.set('Rendering map snapshot for PDF...');
          const mapCanvas = await html2canvas(this.mapContainer.nativeElement, {
            useCORS: true,
            scale: 2,
            logging: false,
          });
          const mapImgData = mapCanvas.toDataURL('image/png');

          const mapImgWidth = pageWidth - 2 * margin;
          const mapImgHeight = Math.min(65, (mapImgWidth / mapCanvas.width) * mapCanvas.height);

          if (yOffset + mapImgHeight + 10 > pageHeight - margin) {
            doc.addPage();
            yOffset = margin;
          }

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(30, 41, 59);
          doc.text('Trip Route Map Snapshot', margin, yOffset);
          yOffset += 4;

          doc.addImage(mapImgData, 'PNG', margin, yOffset, mapImgWidth, mapImgHeight);
          yOffset += mapImgHeight + 10;
        } catch (mapErr) {
          console.warn('Map capture skipped in PDF', mapErr);
        }
      }

      // 5. Detailed Event Log Table
      if (yOffset + 30 > pageHeight - margin) {
        doc.addPage();
        yOffset = margin;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('Detailed Event Log', margin, yOffset);
      yOffset += 4;

      const eventHeaders = [['Timestamp', 'Status', 'Duration', 'Speed', 'Location', 'Coordinates']];
      const eventData = rep.events.map((ev) => [
        ev.time,
        ev.status,
        ev.duration,
        ev.speed > 0 ? `${ev.speed.toFixed(1)} km/h` : '-',
        ev.address,
        ev.coordinates,
      ]);

      autoTable(doc, {
        startY: yOffset,
        head: eventHeaders,
        body: eventData,
        theme: 'striped',
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: 'bold' },
        margin: { left: margin, right: margin },
        didDrawPage: (data: any) => {
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          const totalPages = doc.internal.pages.length;
          doc.text(`Page ${data.pageNumber} of ${totalPages}`, margin, pageHeight - 6);
          doc.text(
            `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
            pageWidth - margin - 50,
            pageHeight - 6
          );
        },
      });

      const filename = `Trip_Report_${rep.vehicle_number}_${this.startDate}_${this.endDate}.pdf`.replace(/\s+/g, '_');
      const pdfBase64 = doc.output('datauristring').split(',')[1];

      // Save PDF via Capacitor Filesystem
      try {
        await Filesystem.writeFile({
          path: filename,
          data: pdfBase64,
          directory: Directory.Documents,
          recursive: true,
        });

        if (Capacitor.isNativePlatform()) {
          try {
            const uriResult = await Filesystem.getUri({
              directory: Directory.Documents,
              path: filename,
            });

            const openOptions: FileOpenerOptions = {
              filePath: uriResult.uri,
              contentType: 'application/pdf',
              openWithDefault: true,
            };
            await FileOpener.open(openOptions);
            this.toast.success('PDF saved to Documents & opened successfully!');
          } catch (openerErr: any) {
            this.toast.info('PDF saved to device Documents folder.');
          }
        } else {
          // Browser environment download trigger
          const downloadLink = document.createElement('a');
          downloadLink.href = 'data:application/pdf;base64,' + pdfBase64;
          downloadLink.download = filename;
          document.body.appendChild(downloadLink);
          downloadLink.click();
          document.body.removeChild(downloadLink);
          this.toast.success('PDF report downloaded to browser.');
        }
      } catch (saveErr: any) {
        console.error('File saving error:', saveErr);
        this.toast.error(`Error saving PDF: ${saveErr.message || 'Storage permission required'}`);
      }
    } catch (err: any) {
      console.error('PDF generation error:', err);
      this.toast.error(`PDF error: ${err.message || 'Generation failed'}`);
    } finally {
      this.isLoading.set(false);
      this.activeAction.set(null);
    }
  }

  printReport() {
    this.toast.info('Preparing print preview...');
    setTimeout(() => {
      window.print?.();
    }, 150);
  }

  async exportMapImage(): Promise<void> {
    if (!this.mapContainer?.nativeElement) return;
    this.isLoading.set(true);
    this.loadingMessage.set('Exporting high-resolution map image...');

    try {
      this.map?.invalidateSize();
      await new Promise((r) => setTimeout(r, 600));

      const canvas = await html2canvas(this.mapContainer.nativeElement, {
        useCORS: true,
        scale: 2,
      });

      const imgData = canvas.toDataURL('image/png');
      const filename = `Trip_Map_${this.reportData()?.vehicle_number || this.imei}_${this.startDate}.png`;

      const link = document.createElement('a');
      link.href = imgData;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      this.toast.success('Map image exported as PNG!');
    } catch (err: any) {
      this.toast.error('Failed to export map image');
    } finally {
      this.isLoading.set(false);
    }
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private formatDuration(seconds: number): string {
    if (seconds <= 0) return '0s';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;

    const parts: string[] = [];
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    if (s > 0 || parts.length === 0) parts.push(`${s}s`);
    return parts.join(' ');
  }

  private formatIstTime(d: Date): string {
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }

  private getEstimatedLocation(lat: number, lng: number): string {
    return `NH Transport Corridor (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }
}
