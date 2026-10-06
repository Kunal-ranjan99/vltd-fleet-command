import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FleetService } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-full flex flex-col bg-slate-950 text-white font-sans pb-10">
      <!-- Fixed Sticky Header -->
      <div class="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-xl border-b border-white/10 pt-safe px-4 pb-3 shadow-md space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-xs font-mono font-bold">
              📊
            </span>
            <div>
              <h2 class="text-sm font-bold font-mono tracking-tight text-white">
                Fleet Reports
              </h2>
              <span class="text-[10px] font-mono text-amber-400">
                Max 3-4 Days Window
              </span>
            </div>
          </div>

          <button
            (click)="exportReport()"
            class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-mono font-semibold border border-white/10 flex items-center gap-1 transition-colors"
          >
            <span>📥</span> Export
          </button>
        </div>

        <!-- 3-4 Days Preset Buttons -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            (click)="selectPreset(2)"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 2 ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'"
          >
            2 Days
          </button>

          <button
            (click)="selectPreset(3)"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 3 ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'"
          >
            3 Days
          </button>

          <button
            (click)="selectPreset(4)"
            class="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all shrink-0"
            [ngClass]="activePresetDays() === 4 ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'"
          >
            4 Days (Max)
          </button>
        </div>

        <!-- Date Range Filter Inputs -->
        <div class="grid grid-cols-2 gap-2 text-xs font-mono">
          <div>
            <label class="block text-[10px] text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              [(ngModel)]="startDate"
              (change)="onDateChange()"
              class="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label class="block text-[10px] text-slate-400 mb-1">To Date (≤ 4d)</label>
            <input
              type="date"
              [(ngModel)]="endDate"
              (change)="onDateChange()"
              class="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <!-- Report Tab Selectors: Summary / Stoppages / Overspeed -->
        <div class="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-white/5 text-[11px] font-mono">
          <button
            (click)="activeReportTab.set('SUMMARY')"
            class="flex-1 py-1 rounded-lg text-center font-bold transition-all"
            [ngClass]="activeReportTab() === 'SUMMARY' ? 'bg-indigo-600 text-white' : 'text-slate-400'"
          >
            Distance
          </button>

          <button
            (click)="activeReportTab.set('STOPPAGES')"
            class="flex-1 py-1 rounded-lg text-center font-bold transition-all"
            [ngClass]="activeReportTab() === 'STOPPAGES' ? 'bg-indigo-600 text-white' : 'text-slate-400'"
          >
            Stoppages
          </button>

          <button
            (click)="activeReportTab.set('OVERSPEED')"
            class="flex-1 py-1 rounded-lg text-center font-bold transition-all"
            [ngClass]="activeReportTab() === 'OVERSPEED' ? 'bg-indigo-600 text-white' : 'text-slate-400'"
          >
            Over-Speed
          </button>
        </div>
      </div>

      <!-- Report Content Section -->
      <div class="px-4 pt-4 space-y-4 flex-1">
        @if (isLoading()) {
          <div class="text-center py-12 space-y-3">
            <span class="loading loading-spinner loading-md text-indigo-500"></span>
            <p class="text-xs font-mono text-slate-400">Compiling multi-day analytics...</p>
          </div>
        } @else if (reportData()?.reports?.length === 0) {
          <div class="text-center py-16 space-y-2">
            <div class="text-3xl">📊</div>
            <h4 class="text-sm font-bold font-mono text-slate-300">No Telemetry Recorded</h4>
            <p class="text-xs text-slate-500">No trip logs found in this 3-4 day date range.</p>
          </div>
        } @else {
          <!-- Loop through vehicles -->
          @for (rep of reportData()?.reports; track rep.deviceId) {
            <div class="p-4 rounded-2xl bg-slate-900/90 border border-white/10 space-y-3 shadow-md">
              <!-- Vehicle Header -->
              <div class="flex items-start justify-between">
                <div>
                  <div class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-400 text-slate-950 rounded font-mono font-black text-xs">
                    <span class="text-[9px] px-0.5 bg-blue-900 text-white rounded font-sans font-bold">IND</span>
                    <span>{{ rep.vehicleRegistration }}</span>
                  </div>
                  <div class="text-[11px] font-mono text-slate-400 mt-0.5">
                    {{ rep.customerName }}
                  </div>
                </div>

                <span class="text-xs font-mono font-bold text-indigo-400">
                  {{ rep.summary.totalDistanceKm }} km total
                </span>
              </div>

              <!-- View 1: Distance & Fuel Summary -->
              @if (activeReportTab() === 'SUMMARY') {
                <div class="grid grid-cols-3 gap-2 text-center p-2.5 bg-slate-950/80 rounded-xl border border-white/5 font-mono text-xs">
                  <div>
                    <span class="text-[10px] text-slate-500 block font-sans">Running</span>
                    <span class="font-bold text-emerald-400">{{ rep.summary.totalMovingHours }} hrs</span>
                  </div>
                  <div>
                    <span class="text-[10px] text-slate-500 block font-sans">Idle</span>
                    <span class="font-bold text-amber-400">{{ rep.summary.totalIdleHours }} hrs</span>
                  </div>
                  <div>
                    <span class="text-[10px] text-slate-500 block font-sans">Est. Fuel</span>
                    <span class="font-bold text-slate-200">{{ rep.summary.estimatedFuelLiters }} L</span>
                  </div>
                </div>

                <!-- Daily Breakdown Table -->
                <div class="space-y-1.5 pt-1">
                  <span class="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">Daily Breakdown</span>
                  @for (day of rep.dailyBreakdown; track day.date) {
                    <div class="flex items-center justify-between p-2 rounded-lg bg-slate-950/50 border border-white/5 text-xs font-mono">
                      <span class="text-slate-300">{{ day.date }}</span>
                      <span class="font-bold text-indigo-300">{{ day.distanceKm }} km</span>
                      <span class="text-slate-400 text-[11px]">Max: {{ day.maxSpeedKph }} km/h</span>
                    </div>
                  }
                </div>
              }

              <!-- View 2: Stoppages List -->
              @if (activeReportTab() === 'STOPPAGES') {
                <div class="space-y-2">
                  <span class="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
                    {{ rep.stoppages.length }} Recorded Halts
                  </span>
                  @for (stp of rep.stoppages; track stp.id) {
                    <div class="p-2.5 rounded-xl bg-slate-950 border border-white/5 space-y-1 text-xs font-mono">
                      <div class="flex justify-between items-center text-rose-400 font-bold">
                        <span>🛑 Duration: {{ stp.durationMinutes }} mins</span>
                        <span class="text-[10px] text-slate-500 font-normal">Start: {{ formatTime(stp.startTime) }}</span>
                      </div>
                      <div class="text-[11px] text-slate-300 truncate">
                        {{ stp.location }}
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- View 3: Over-Speed Violations -->
              @if (activeReportTab() === 'OVERSPEED') {
                <div class="space-y-2">
                  <span class="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
                    {{ rep.overspeedEvents.length }} Speed Violations
                  </span>
                  @for (osp of rep.overspeedEvents; track osp.id) {
                    <div class="p-2.5 rounded-xl bg-slate-950 border border-rose-500/20 space-y-1 text-xs font-mono">
                      <div class="flex justify-between items-center text-amber-400 font-bold">
                        <span>⚡ Top Speed: {{ osp.topSpeedKph }} km/h</span>
                        <span class="text-[10px] text-slate-500 font-normal">Limit: {{ osp.speedLimitKph }} km/h</span>
                      </div>
                      <div class="text-[11px] text-slate-300 truncate">
                        {{ osp.location }}
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class MobileReportsComponent implements OnInit {
  fleet = inject(FleetService);
  private toast = inject(ToastService);

  activePresetDays = signal<number>(3);
  activeReportTab = signal<'SUMMARY' | 'STOPPAGES' | 'OVERSPEED'>('SUMMARY');
  isLoading = signal<boolean>(false);
  reportData = signal<any>(null);

  startDate = '';
  endDate = '';

  ngOnInit() {
    this.selectPreset(3);
  }

  selectPreset(days: number) {
    this.activePresetDays.set(days);
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);

    this.endDate = end.toISOString().split('T')[0];
    this.startDate = start.toISOString().split('T')[0];
    this.loadReport();
  }

  onDateChange() {
    if (!this.startDate || !this.endDate) return;

    const start = new Date(this.startDate);
    const end = new Date(this.endDate);
    const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      this.toast.error('End date must be after Start date');
      return;
    }

    if (diffDays > 4) {
      this.toast.warning('Max 4 days allowed at once. Adjusted to 4 days.');
      const adjustedEnd = new Date(start.getTime() + 4 * 24 * 60 * 60 * 1000);
      this.endDate = adjustedEnd.toISOString().split('T')[0];
    }

    this.loadReport();
  }

  loadReport() {
    this.isLoading.set(true);
    this.fleet.getReports({
      startDate: this.startDate,
      endDate: this.endDate,
    }).subscribe({
      next: (data) => {
        this.reportData.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.toast.error(err.message || 'Failed to load report');
        this.isLoading.set(false);
      },
    });
  }

  exportReport() {
    this.toast.success('Report summary ready for sharing/printing');
    window.print?.();
  }

  formatTime(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }
}
