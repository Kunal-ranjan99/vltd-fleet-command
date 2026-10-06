import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  ViewChild,
  ElementRef,
  AfterViewInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';

export interface PlaybackWaypoint {
  latitude: number;
  longitude: number;
  speedKph: number;
  headingDeg: number;
  ignition: boolean;
  eventTime: Date | string;
}

@Component({
  selector: 'app-mobile-route-playback',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="h-screen w-screen flex flex-col relative select-none bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-hidden transition-colors duration-200">
      <!-- Fullscreen Map Canvas -->
      <div #mapContainer class="flex-1 w-full h-full z-0"></div>

      <!-- Top Header Nav -->
      <div class="absolute top-0 left-0 right-0 pt-safe px-4 z-20 pointer-events-none flex items-center justify-between">
        <button
          (click)="goBack()"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md text-slate-800 dark:text-white border border-slate-200 dark:border-white/10 shadow-xl flex items-center justify-center text-sm font-bold active:scale-95 transition-all"
        >
          ←
        </button>

        <div class="pointer-events-auto px-4 py-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-xl text-center">
          <div class="font-mono font-black text-xs text-amber-500 dark:text-amber-400">
            {{ vehicle()?.vehicleRegistration || imei() || 'ROUTE PLAYBACK' }}
          </div>
          <div class="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
            <span>●</span>
            <span>{{ totalKm() }} km traveled</span>
            <span class="text-slate-400">•</span>
            <span class="text-slate-500 dark:text-slate-400">{{ points().length }} points</span>
          </div>
        </div>

        <!-- Date Range Filter Trigger Button -->
        <button
          (click)="showDateModal.set(!showDateModal())"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md text-amber-500 dark:text-amber-400 border border-slate-200 dark:border-white/10 shadow-xl flex items-center justify-center text-sm active:scale-95 transition-all"
          title="Change Date Range"
        >
          📅
        </button>
      </div>

      <!-- Date Range Picker Modal / Sheet -->
      @if (showDateModal()) {
        <div class="absolute inset-0 z-30 bg-black/60 dark:bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div class="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-5 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-lg">📅</span>
                <h3 class="text-xs font-bold font-mono text-slate-900 dark:text-white uppercase tracking-wider">
                  Select Journey Window
                </h3>
              </div>
              <button
                (click)="showDateModal.set(false)"
                class="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            <p class="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Maximum allowable replay window is 4 consecutive days.
            </p>

            <div class="space-y-3 font-mono text-xs">
              <!-- Target Vehicle Selector -->
              <div class="space-y-1">
                <label class="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">Target Vehicle</label>
                <select
                  [ngModel]="imei()"
                  (ngModelChange)="onVehicleSelected($event)"
                  class="w-full px-3 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  @for (v of fleet.devices(); track v.deviceId) {
                    <option [value]="v.imei">
                      🚗 {{ v.vehicleRegistration || 'Unit' }} • IMEI: {{ v.imei }}
                    </option>
                  }
                </select>
              </div>

              <div>
                <label class="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">From Date & Time</label>
                <input
                  type="datetime-local"
                  [(ngModel)]="fromDatetime"
                  class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label class="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">To Date & Time (≤ 4 Days)</label>
                <input
                  type="datetime-local"
                  [(ngModel)]="toDatetime"
                  class="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Quick Presets -->
            <div class="grid grid-cols-3 gap-1.5 pt-1">
              <button
                (click)="applyPreset(1)"
                class="py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-mono text-center"
              >
                Today
              </button>
              <button
                (click)="applyPreset(2)"
                class="py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-mono text-center"
              >
                2 Days
              </button>
              <button
                (click)="applyPreset(4)"
                class="py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-mono text-center"
              >
                4 Days (Max)
              </button>
            </div>

            <button
              (click)="onDatetimeFilterApply()"
              class="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-mono font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/30 transition-all"
            >
              Apply & Replay Journey
            </button>
          </div>
        </div>
      }

      <!-- Bottom Floating Playback Controller HUD -->
      <div class="absolute bottom-6 left-3 right-3 z-20 pointer-events-auto space-y-2 max-w-lg mx-auto">
        <div class="p-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-slate-200 dark:border-white/15 shadow-2xl space-y-3 transition-colors">
          
          <!-- Top Row: Distance & Date Interval -->
          <div class="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/5 pb-2">
            <div class="flex items-center gap-1.5">
              <span class="text-xs">🛣️</span>
              <span class="font-bold text-slate-900 dark:text-slate-200">{{ totalKm() }} km</span>
              <span class="text-slate-400">total</span>
            </div>
            <div
              (click)="showDateModal.set(true)"
              class="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>{{ displayDateWindow() }}</span>
              <span>✏️</span>
            </div>
          </div>

          <!-- Timeline Scrubber & Progress Bar -->
          <div class="space-y-1">
            <div class="flex justify-between items-center text-[10px] font-mono text-slate-500 dark:text-slate-400">
              <span class="text-emerald-600 dark:text-emerald-400 font-bold">Start (0%)</span>
              <span class="text-indigo-600 dark:text-indigo-400 font-bold">
                {{ progressPercentage() }}% • {{ currentIndex() + 1 }} / {{ points().length || 1 }}
              </span>
              <span class="text-rose-600 dark:text-rose-400 font-bold">Finish (100%)</span>
            </div>

            <input
              type="range"
              min="0"
              [max]="points().length > 0 ? points().length - 1 : 0"
              [value]="currentIndex()"
              [disabled]="points().length === 0 || isLoading()"
              (input)="onScrubberChange($event)"
              class="range range-xs range-primary w-full cursor-pointer accent-indigo-500"
            />
          </div>

          <!-- Live Waypoint Telemetry Indicator Card -->
          @if (currentPoint(); as pt) {
            <div class="grid grid-cols-4 gap-1.5 text-center p-2 bg-slate-100 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-white/5 font-mono text-xs">
              <div class="p-1">
                <span class="text-[9px] text-slate-500 block font-sans">Speed</span>
                <span class="font-bold text-emerald-600 dark:text-emerald-400">{{ pt.speedKph }} km/h</span>
              </div>
              <div class="p-1">
                <span class="text-[9px] text-slate-500 block font-sans">Ignition</span>
                <span [ngClass]="pt.ignition ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'">
                  {{ pt.ignition ? '⚡ ON' : '⭕ OFF' }}
                </span>
              </div>
              <div class="p-1 col-span-2 text-right pr-2">
                <span class="text-[9px] text-slate-500 block font-sans">Timestamp</span>
                <span class="text-slate-700 dark:text-slate-300 text-[10px] block truncate">
                  {{ formatWaypointTime(pt.eventTime) }}
                </span>
              </div>
            </div>
          } @else if (isLoading()) {
            <div class="text-center py-2 text-xs font-mono text-indigo-500 animate-pulse">
              Loading trip telemetry points...
            </div>
          } @else {
            <div class="text-center py-2 text-xs font-mono text-slate-500 dark:text-slate-400">
              No journey available for this time range. Select another date.
            </div>
          }

          <!-- Playback Actions: Multiplier & Play/Pause -->
          <div class="flex items-center justify-between gap-2 pt-1 font-mono text-xs">
            <!-- Speed Multiplier Buttons -->
            <div class="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-white/5">
              @for (spd of [1, 2, 5, 10]; track spd) {
                <button
                  (click)="setSpeed(spd)"
                  class="px-2 py-1 rounded-lg text-[10px] font-bold transition-all"
                  [ngClass]="playbackSpeed() === spd ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
                >
                  {{ spd }}x
                </button>
              }
            </div>

            <!-- Rewind / Reset Button -->
            <button
              (click)="resetPlayback()"
              [disabled]="points().length === 0"
              class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-xs border border-slate-200 dark:border-white/10 active:scale-95 transition-all"
              title="Reset to Start"
            >
              ⏮
            </button>

            <!-- Play / Pause CTA Button -->
            <button
              (click)="togglePlay()"
              [disabled]="points().length === 0 || isLoading()"
              class="flex-1 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2 active:scale-98 disabled:opacity-50"
            >
              <span>{{ isPlaying() ? '⏸ Pause Journey' : '▶ Play Journey' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class MobileRoutePlaybackComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: false }) mapElement!: ElementRef;

  fleet = inject(FleetService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);

  private map: L.Map | null = null;
  private polyline: L.Polyline | null = null;
  private carMarker: L.Marker | null = null;
  private startMarker: L.Marker | null = null;
  private endMarker: L.Marker | null = null;
  private playbackTimer: any = null;
  private fetchSub: Subscription | null = null;

  imei = signal<string>('');
  vehicle = signal<MobileDevicePosition | null>(null);
  points = signal<PlaybackWaypoint[]>([]);
  currentIndex = signal<number>(0);
  isPlaying = signal<boolean>(false);
  isLoading = signal<boolean>(false);
  playbackSpeed = signal<number>(1);
  totalKm = signal<string>('0.00');
  currentPoint = signal<PlaybackWaypoint | null>(null);

  showDateModal = signal<boolean>(false);

  fromDatetime: string = '';
  toDatetime: string = '';

  constructor() {
    this.initializeDatetimes();
  }

  ngOnInit() {
    this.fleet.ensureDevicesLoaded().subscribe({
      next: (devices) => {
        let id = this.route.snapshot.paramMap.get('id') || '';
        if (!id && devices.length > 0) {
          id = devices[0].imei;
          this.imei.set(id);
        }
        const existing = devices.find((d) => d.deviceId === id || d.imei === id);
        if (existing) {
          this.vehicle.set(existing);
        }
      },
    });

    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.imei.set(id);
      const existing = this.fleet.devices().find((d) => d.deviceId === id || d.imei === id);
      if (existing) {
        this.vehicle.set(existing);
      }
    }
  }

  onVehicleSelected(newImei: string) {
    if (!newImei || newImei === this.imei()) return;
    this.clearMapLayers();
    this.points.set([]);
    this.totalKm.set('0.00');
    this.currentPoint.set(null);
    this.currentIndex.set(0);

    this.imei.set(newImei);
    const existing = this.fleet.devices().find((d) => d.deviceId === newImei || d.imei === newImei);
    if (existing) {
      this.vehicle.set(existing);
    }
    this.fetchLocationData();
  }

  ngAfterViewInit() {
    this.initMap();
    this.fetchLocationData();
  }

  ngOnDestroy() {
    this.stopPlayback();
    if (this.fetchSub) {
      this.fetchSub.unsubscribe();
      this.fetchSub = null;
    }
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private initializeDatetimes(): void {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);

    this.fromDatetime = this.formatToLocalInput(midnight);
    this.toDatetime = this.formatToLocalInput(now);
  }

  private formatToLocalInput(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  applyPreset(days: number) {
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
    this.toDatetime = this.formatToLocalInput(end);
    this.fromDatetime = this.formatToLocalInput(start);
  }

  displayDateWindow(): string {
    if (!this.fromDatetime || !this.toDatetime) return 'Today';
    try {
      const from = new Date(this.fromDatetime);
      const to = new Date(this.toDatetime);
      return `${from.toLocaleDateString([], { month: 'short', day: 'numeric' })} - ${to.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
    } catch {
      return 'Selected Range';
    }
  }

  progressPercentage(): number {
    const total = this.points().length;
    if (total <= 1) return 0;
    return Math.round((this.currentIndex() / (total - 1)) * 100);
  }

  onDatetimeFilterApply() {
    const fromDate = new Date(this.fromDatetime);
    const toDate = new Date(this.toDatetime);
    const diffDays = (toDate.getTime() - fromDate.getTime()) / (1000 * 3600 * 24);

    if (diffDays <= 0) {
      this.toast.error('End date must be greater than Start date.');
      return;
    }

    if (diffDays > 4) {
      this.toast.warning('The date range cannot exceed 4 days. Please select a valid range.');
      return;
    }

    this.clearMapLayers();
    this.points.set([]);
    this.totalKm.set('0.00');
    this.currentPoint.set(null);
    this.currentIndex.set(0);

    this.showDateModal.set(false);
    this.fetchLocationData();
  }

  private initMap() {
    if (!this.mapElement) return;

    this.map = L.map(this.mapElement.nativeElement, {
      center: [21.1458, 79.0882],
      zoom: 14,
      zoomControl: false,
    });

    // Google Maps Standard Raster Tiles with Real-Time Traffic Overlay
    L.tileLayer('https://{s}.google.com/vt/lyrs=m@221097413,traffic&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.google.com/maps">Google Maps</a> contributors',
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(this.map);
  }

  fetchLocationData() {
    const id = this.imei();
    if (!id) return;

    this.stopPlayback();
    if (this.fetchSub) {
      this.fetchSub.unsubscribe();
      this.fetchSub = null;
    }
    this.isLoading.set(true);

    const startTime = new Date(this.fromDatetime).toISOString();
    const endTime = new Date(this.toDatetime).toISOString();

    this.fetchSub = this.fleet.getDeviceTrackHistory(id, startTime, endTime).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        const rawPoints = res?.points || [];

        if (rawPoints.length === 0) {
          this.points.set([]);
          this.totalKm.set('0.00');
          this.currentPoint.set(null);
          this.currentIndex.set(0);
          this.clearMapLayers();
          this.toast.info('No recorded journey for selected time range.');
          return;
        }

        const pts: PlaybackWaypoint[] = rawPoints.map((p: any) => ({
          latitude: p.latitude,
          longitude: p.longitude,
          speedKph: p.speedKph || 0,
          headingDeg: p.headingDeg || 0,
          ignition: !!p.ignition,
          eventTime: p.eventTime || new Date(),
        }));

        this.points.set(pts);
        this.currentIndex.set(0);
        this.currentPoint.set(pts[0]);

        // Compute total distance
        let dist = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          dist += this.calculateDistance(
            pts[i].latitude,
            pts[i].longitude,
            pts[i + 1].latitude,
            pts[i + 1].longitude
          );
        }
        this.totalKm.set(dist.toFixed(2));

        this.renderMapRoute();
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.error('Failed to load playback data');
      },
    });
  }

  private clearMapLayers() {
    if (!this.map) return;
    if (this.polyline) {
      this.map.removeLayer(this.polyline);
      this.polyline = null;
    }
    if (this.carMarker) {
      this.map.removeLayer(this.carMarker);
      this.carMarker = null;
    }
    if (this.startMarker) {
      this.map.removeLayer(this.startMarker);
      this.startMarker = null;
    }
    if (this.endMarker) {
      this.map.removeLayer(this.endMarker);
      this.endMarker = null;
    }
  }

  private renderMapRoute() {
    if (!this.map) return;
    this.clearMapLayers();

    const pts = this.points();
    if (pts.length === 0) return;

    const latLngs = pts.map((p) => [p.latitude, p.longitude] as [number, number]);

    // Luminous polyline route
    this.polyline = L.polyline(latLngs, {
      color: '#6366f1',
      weight: 5,
      opacity: 0.9,
      lineJoin: 'round',
    }).addTo(this.map);

    // Start Badge Marker (Green)
    const startPoint = latLngs[0];
    this.startMarker = L.marker(startPoint, {
      icon: L.divIcon({
        className: 'playback-start-pin',
        html: `
          <div style="background-color: #10b981; color: #ffffff; font-family: monospace; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 9999px; border: 2px solid #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.4); text-align: center; white-space: nowrap;">
            START
          </div>
        `,
        iconSize: [44, 22],
        iconAnchor: [22, 11],
      }),
    }).addTo(this.map);

    // End Badge Marker (Red)
    const endPoint = latLngs[latLngs.length - 1];
    this.endMarker = L.marker(endPoint, {
      icon: L.divIcon({
        className: 'playback-end-pin',
        html: `
          <div style="background-color: #ef4444; color: #ffffff; font-family: monospace; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 9999px; border: 2px solid #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.4); text-align: center; white-space: nowrap;">
            FINISH
          </div>
        `,
        iconSize: [46, 22],
        iconAnchor: [23, 11],
      }),
    }).addTo(this.map);

    this.map.fitBounds(this.polyline.getBounds(), { padding: [50, 50] });

    this.updateCarMarker(0);
  }

  private updateCarMarker(idx: number) {
    if (!this.map || this.points().length === 0) return;
    const pt = this.points()[idx];
    if (!pt) return;

    this.currentPoint.set(pt);
    const latLng: [number, number] = [pt.latitude, pt.longitude];
    const icon = this.createCarMarkerIcon(pt.headingDeg || 0);

    if (this.carMarker) {
      this.carMarker.setLatLng(latLng);
      this.carMarker.setIcon(icon);
    } else {
      this.carMarker = L.marker(latLng, { icon }).addTo(this.map);
    }

    if (this.isPlaying()) {
      this.map.panTo(latLng, { animate: true });
    }
  }

  private createCarMarkerIcon(heading: number): L.DivIcon {
    const html = `
      <div style="transform: rotate(${heading}deg); width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.6));">
        <div style="background: linear-gradient(135deg, #6366f1, #4f46e5); width: 28px; height: 28px; border-radius: 50%; border: 3px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 13px; font-weight: bold;">
          ▲
        </div>
      </div>
    `;

    return L.divIcon({
      className: 'vehicle-marker-icon',
      html,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  }

  togglePlay() {
    if (this.isPlaying()) {
      this.stopPlayback();
    } else {
      this.startPlayback();
    }
  }

  private startPlayback() {
    if (this.points().length === 0) return;

    if (this.currentIndex() >= this.points().length - 1) {
      this.currentIndex.set(0);
    }

    this.isPlaying.set(true);
    const intervalMs = Math.max(80, Math.floor(1000 / this.playbackSpeed()));

    this.playbackTimer = setInterval(() => {
      const nextIdx = this.currentIndex() + 1;
      if (nextIdx >= this.points().length) {
        this.stopPlayback();
        this.toast.info('Journey route replay reached finish.');
      } else {
        this.currentIndex.set(nextIdx);
        this.updateCarMarker(nextIdx);
      }
    }, intervalMs);
  }

  private stopPlayback() {
    this.isPlaying.set(false);
    if (this.playbackTimer) {
      clearInterval(this.playbackTimer);
      this.playbackTimer = null;
    }
  }

  resetPlayback() {
    this.stopPlayback();
    this.currentIndex.set(0);
    this.updateCarMarker(0);
    if (this.map && this.polyline) {
      this.map.fitBounds(this.polyline.getBounds(), { padding: [50, 50] });
    }
  }

  setSpeed(spd: number) {
    this.playbackSpeed.set(spd);
    if (this.isPlaying()) {
      this.stopPlayback();
      this.startPlayback();
    }
  }

  onScrubberChange(e: any) {
    const idx = parseInt(e.target.value, 10);
    this.currentIndex.set(idx);
    this.updateCarMarker(idx);
  }

  calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

  formatWaypointTime(dateVal: any): string {
    if (!dateVal) return '';
    try {
      const d = new Date(dateVal);
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return '';
    }
  }

  goBack() {
    this.router.navigate(['/tabs/fleet']);
  }
}
