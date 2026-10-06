import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-mobile-single-track',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="h-screen w-screen flex flex-col relative select-none bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <!-- Fullscreen Map -->
      <div #mapContainer class="flex-1 w-full h-full z-0"></div>

      <!-- Top Header Nav Bar -->
      <div class="absolute top-0 left-0 right-0 pt-safe px-4 z-10 pointer-events-none flex items-center justify-between">
        <button
          (click)="goBack()"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md text-slate-800 dark:text-white border border-slate-200 dark:border-white/10 shadow-lg flex items-center justify-center text-sm font-bold active:scale-95 transition-all"
        >
          ←
        </button>

        <div class="pointer-events-auto px-4 py-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-lg text-center transition-colors">
          <div class="inline-flex items-center gap-1 font-mono font-black text-xs text-amber-500 dark:text-amber-400">
            <span>{{ vehicle()?.vehicleRegistration || 'LIVE RADAR' }}</span>
          </div>
          <div class="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            ACTIVE TELEMETRY STREAM
          </div>
        </div>

        <button
          (click)="toggleFollow()"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-lg flex items-center justify-center text-sm active:scale-95 transition-all"
          [ngClass]="isFollowing() ? 'text-indigo-600 dark:text-indigo-400 border-indigo-500/40' : 'text-slate-400'"
          title="Toggle Auto Follow"
        >
          🎯
        </button>
      </div>

      <!-- Bottom Floating Telemetry HUD -->
      @if (vehicle(); as v) {
        <div class="absolute bottom-6 left-3 right-3 z-10 pointer-events-auto max-w-md mx-auto">
          <div class="p-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-slate-200 dark:border-white/15 shadow-2xl space-y-3 transition-colors">
            <!-- Speed Gauge & Ignition Row -->
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <!-- Large Digital Speed Display -->
                <div class="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 flex flex-col items-center justify-center shadow-inner">
                  <span class="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 leading-none">
                    {{ v.speedKph }}
                  </span>
                  <span class="text-[8px] font-mono text-slate-400 dark:text-slate-500 uppercase">km/h</span>
                </div>

                <div>
                  <h3 class="text-sm font-bold font-mono text-slate-900 dark:text-white select-all">
                    {{ v.vehicleRegistration }}
                  </h3>
                  <p class="text-[10px] font-mono text-slate-500 dark:text-slate-400 select-all">
                    IMEI: {{ v.imei }}
                  </p>
                  @if (v.oemName) {
                    <span class="text-[9px] font-mono text-indigo-600 dark:text-indigo-400">
                      OEM: {{ v.oemName }}
                    </span>
                  }
                </div>
              </div>

              <!-- Ignition Pill -->
              <div class="text-right space-y-1">
                <span
                  class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border"
                  [ngClass]="v.ignition === null
                    ? 'bg-slate-500/10 text-slate-400 border-slate-500/30'
                    : (v.ignition
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-500/30')"
                >
                  {{ v.ignition === null ? 'Unavailable' : (v.ignition ? '⚡ IGNITION ON' : '⭕ ENGINE OFF') }}
                </span>
                <div class="text-[9px] font-mono text-slate-400">
                  {{ v.statusSummary || formatTime(v.eventTime) }}
                </div>
              </div>
            </div>

            <!-- Telemetry Stats Row -->
            <div class="grid grid-cols-3 gap-2 text-center p-2 bg-slate-100 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-white/5 font-mono text-xs">
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Battery</span>
                <span class="font-bold text-slate-800 dark:text-slate-200">
                  {{ v.batteryVoltage !== undefined ? (v.batteryVoltage + 'V') : 'Unavailable' }}
                </span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Satellites</span>
                <span class="font-bold text-slate-800 dark:text-slate-200">
                  {{ v.satelliteCount !== undefined ? (v.satelliteCount + ' Sats') : 'Unavailable' }}
                </span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Heading</span>
                <span class="font-bold text-slate-800 dark:text-slate-200">
                  {{ v.headingDeg !== undefined ? (v.headingDeg + '°') : 'Unavailable' }}
                </span>
              </div>
            </div>

            <!-- Action Buttons Row -->
            <div class="flex gap-2 pt-1 font-mono text-xs">
              <!-- Service Support Shortcut Button -->
              <button
                (click)="openServiceSupport(v)"
                class="px-3 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl font-semibold border border-slate-200 dark:border-white/10 transition-all flex items-center justify-center gap-1.5 active:scale-95"
                title="Raise Service Request"
              >
                <span>🛠️</span> Support
              </button>

              <!-- Route Playback Replay Button -->
              <button
                (click)="openPlayback(v)"
                class="flex-1 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-2xl font-bold shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5 active:scale-95"
              >
                <span>⏪</span> Route Playback
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class MobileSingleTrackComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: false }) mapElement!: ElementRef;

  fleet = inject(FleetService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);

  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private pollTimer: any = null;

  vehicleId = signal<string>('');
  vehicle = signal<MobileDevicePosition | null>(null);
  isFollowing = signal<boolean>(true);

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id') || '';
    this.vehicleId.set(id);

    const existing = this.fleet.devices().find((d) => d.deviceId === id || d.imei === id);
    if (existing) {
      this.vehicle.set(existing);
    }

    this.startPolling();
  }

  ngAfterViewInit() {
    this.initMap();
  }

  ngOnDestroy() {
    this.stopPolling();
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private initMap() {
    if (!this.mapElement) return;

    const v = this.vehicle();
    const initialCenter: [number, number] = v ? [v.latitude, v.longitude] : [21.1458, 79.0882];

    this.map = L.map(this.mapElement.nativeElement, {
      center: initialCenter,
      zoom: 16,
      zoomControl: false,
    });

    // Google Maps Standard Raster Tiles with Real-Time Traffic Overlay
    L.tileLayer('https://{s}.google.com/vt/lyrs=m@221097413,traffic&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.google.com/maps">Google Maps</a> contributors',
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(this.map);

    if (v) this.updateMarker(v);
  }

  private updateMarker(v: MobileDevicePosition) {
    if (!this.map) return;

    const latLng: [number, number] = [v.latitude, v.longitude];
    const icon = this.createVehicleIcon(v.headingDeg, v.category);

    if (this.marker) {
      this.marker.setLatLng(latLng);
      this.marker.setIcon(icon);
    } else {
      this.marker = L.marker(latLng, { icon }).addTo(this.map);
    }

    if (this.isFollowing()) {
      this.map.panTo(latLng, { animate: true });
    }
  }

  private createVehicleIcon(heading: number, category?: string): L.DivIcon {
    let color = '#94a3b8';
    if (category === 'MOVING') color = '#10b981';
    else if (category === 'IDLE') color = '#f59e0b';
    else if (category === 'STOPPED') color = '#f43f5e';

    const html = `
      <div style="transform: rotate(${heading}deg); width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.6));">
        <div style="background-color: ${color}; width: 32px; height: 32px; border-radius: 50%; border: 3px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 14px; font-weight: bold;">
          ▲
        </div>
      </div>
    `;

    return L.divIcon({
      className: 'vehicle-track-marker',
      html,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
  }

  private startPolling() {
    this.pollTimer = setInterval(() => {
      this.fleet.loadLatestPositions().subscribe({
        next: (items) => {
          const id = this.vehicleId();
          const updated = items.find((d) => d.deviceId === id || d.imei === id);
          if (updated) {
            this.vehicle.set(updated);
            this.updateMarker(updated);
          }
        },
      });
    }, 4000);
  }

  private stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  toggleFollow() {
    this.isFollowing.set(!this.isFollowing());
    if (this.isFollowing() && this.vehicle()) {
      const v = this.vehicle()!;
      this.map?.setView([v.latitude, v.longitude], 16, { animate: true });
    }
  }

  openPlayback(v: MobileDevicePosition) {
    this.router.navigate(['/device', v.deviceId || v.imei, 'playback']);
  }

  openServiceSupport(v: MobileDevicePosition) {
    this.router.navigate(['/tabs/support'], { queryParams: { deviceId: v.deviceId, imei: v.imei } });
  }

  formatTime(d: any): string {
    if (!d) return '';
    try {
      const dt = new Date(d);
      return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return '';
    }
  }

  goBack() {
    this.router.navigate(['/tabs/fleet']);
  }
}
