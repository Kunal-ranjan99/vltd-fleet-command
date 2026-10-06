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
    <div class="h-screen w-screen flex flex-col relative select-none bg-slate-950 text-white font-sans">
      <!-- Fullscreen Map -->
      <div #mapContainer class="flex-1 w-full h-full z-0"></div>

      <!-- Top Header Nav Bar -->
      <div class="absolute top-0 left-0 right-0 pt-safe px-4 z-10 pointer-events-none flex items-center justify-between">
        <button
          (click)="goBack()"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-slate-900/90 backdrop-blur-md text-white border border-white/10 shadow-lg flex items-center justify-center text-sm font-bold active:scale-95 transition-all"
        >
          ←
        </button>

        <div class="pointer-events-auto px-3.5 py-1.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-white/10 shadow-lg text-center">
          <div class="inline-flex items-center gap-1 font-mono font-black text-xs text-amber-400">
            <span>{{ vehicle()?.vehicleRegistration || 'VEHICLE' }}</span>
          </div>
          <div class="text-[9px] font-mono text-emerald-400 flex items-center justify-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            LIVE RADAR
          </div>
        </div>

        <button
          (click)="toggleFollow()"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-white/10 shadow-lg flex items-center justify-center text-sm active:scale-95 transition-all"
          [ngClass]="isFollowing() ? 'text-indigo-400 border-indigo-500/40' : 'text-slate-400'"
          title="Toggle Auto Follow"
        >
          🎯
        </button>
      </div>

      <!-- Bottom Floating Telemetry HUD -->
      @if (vehicle(); as v) {
        <div class="absolute bottom-6 left-4 right-4 z-10 pointer-events-auto">
          <div class="p-4 rounded-3xl bg-slate-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl space-y-3">
            <!-- Speed Gauge & Ignition Row -->
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <!-- Large Digital Speed Display -->
                <div class="w-14 h-14 rounded-2xl bg-slate-950 border border-white/10 flex flex-col items-center justify-center shadow-inner">
                  <span class="text-xl font-black font-mono text-emerald-400 leading-none">
                    {{ v.speedKph }}
                  </span>
                  <span class="text-[8px] font-mono text-slate-500 uppercase">km/h</span>
                </div>

                <div>
                  <h3 class="text-sm font-bold font-mono text-white select-all">
                    {{ v.vehicleRegistration }}
                  </h3>
                  <p class="text-[10px] font-mono text-slate-400 select-all">
                    IMEI: {{ v.imei }}
                  </p>
                </div>
              </div>

              <!-- Ignition Pill -->
              <div class="text-right space-y-1">
                <span
                  class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border"
                  [ngClass]="v.ignition
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border-rose-500/30'"
                >
                  {{ v.ignition ? '⚡ IGNITION ON' : '⭕ ENGINE OFF' }}
                </span>
                <div class="text-[10px] font-mono text-slate-500">
                  {{ v.batteryVoltage || 12.6 }}V • {{ v.satelliteCount || 14 }} Sats
                </div>
              </div>
            </div>

            <!-- Current Address / GPS Coordinates -->
            <div class="p-2.5 bg-slate-950/80 rounded-2xl border border-white/5 flex items-center justify-between text-xs font-mono">
              <span class="text-slate-400 text-[11px] truncate max-w-[200px] select-all">
                📍 {{ v.latitude | number:'1.5-5' }}, {{ v.longitude | number:'1.5-5' }}
              </span>

              <span class="text-[10px] font-mono text-indigo-400">
                Heading {{ v.headingDeg }}°
              </span>
            </div>

            <!-- Action Buttons -->
            <div class="flex gap-2 pt-1">
              <button
                (click)="shareLocation(v)"
                class="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-mono text-xs font-semibold border border-white/10 transition-colors flex items-center justify-center gap-1.5"
              >
                <span>🔗</span> Share Link
              </button>

              <button
                (click)="openPlayback(v)"
                class="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-mono text-xs font-bold shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5"
              >
                <span>⏪</span> Trip Playback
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

  vehicle = signal<MobileDevicePosition | null>(null);
  isFollowing = signal<boolean>(true);

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    const existing = this.fleet.devices().find((d) => d.deviceId === id || d.imei === id);
    if (existing) {
      this.vehicle.set(existing);
    } else {
      this.fetchVehicle(id);
    }

    // Poll vehicle position every 3 seconds
    this.pollTimer = setInterval(() => {
      this.fetchVehicle(id);
    }, 3000);
  }

  ngAfterViewInit() {
    this.initMap();
  }

  ngOnDestroy() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private fetchVehicle(id: string | null) {
    if (!id) return;
    this.fleet.loadLatestPositions().subscribe(() => {
      const updated = this.fleet.devices().find((d) => d.deviceId === id || d.imei === id);
      if (updated) {
        this.vehicle.set(updated);
        this.updateMarker(updated);
      }
    });
  }

  private initMap() {
    const v = this.vehicle();
    const center: [number, number] = v?.latitude && v?.longitude
      ? [v.latitude, v.longitude]
      : [21.1458, 79.0882];

    this.map = L.map(this.mapElement.nativeElement, {
      center,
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
    if (!this.map || !v.latitude || !v.longitude) return;

    const latLng: [number, number] = [v.latitude, v.longitude];
    const icon = this.createVehicleIcon(v);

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

  private createVehicleIcon(device: MobileDevicePosition): L.DivIcon {
    let color = '#10b981';
    if (device.category === 'STOPPED') color = '#ef4444';
    if (device.category === 'IDLE') color = '#f59e0b';
    const heading = device.headingDeg || 0;

    const html = `
      <div style="transform: rotate(${heading}deg); width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.6));">
        <div style="background-color: ${color}; width: 32px; height: 32px; border-radius: 50%; border: 3px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 16px;">
          ▲
        </div>
      </div>
    `;

    return L.divIcon({
      className: 'vehicle-marker-icon',
      html,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
  }

  toggleFollow() {
    this.isFollowing.set(!this.isFollowing());
    if (this.isFollowing() && this.vehicle()) {
      const v = this.vehicle()!;
      this.map?.panTo([v.latitude, v.longitude], { animate: true });
      this.toast.info('Auto Follow active');
    }
  }

  goBack() {
    this.router.navigate(['/tabs/fleet']);
  }

  shareLocation(v: MobileDevicePosition) {
    const url = `https://www.google.com/maps?q=${v.latitude},${v.longitude}`;
    navigator.clipboard?.writeText(url);
    this.toast.success('Live location copied to clipboard!');
  }

  openPlayback(v: MobileDevicePosition) {
    this.router.navigate(['/device', v.deviceId, 'playback']);
  }
}
