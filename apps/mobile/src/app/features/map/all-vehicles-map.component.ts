import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-mobile-all-vehicles-map',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="h-full w-full flex flex-col relative select-none bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <!-- Fullscreen Map Container -->
      <div #mapContainer class="flex-1 w-full h-full z-0"></div>

      <!-- Floating Top HUD Controls -->
      <div class="absolute top-0 left-0 right-0 pt-safe px-4 z-10 pointer-events-none flex items-center justify-between">
        <div class="pointer-events-auto px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200 dark:border-white/10 shadow-lg flex items-center gap-2 transition-colors">
          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span class="text-xs font-mono font-bold text-slate-900 dark:text-white">
            {{ fleet.devices().length }} Fleet Vehicles
          </span>
          <span class="text-[9px] text-slate-500 dark:text-slate-400 font-mono">Google Traffic</span>
        </div>

        <div class="pointer-events-auto flex items-center gap-1.5">
          <!-- Fit All Bounds Button -->
          <button
            (click)="fitAllBounds()"
            class="w-9 h-9 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-white border border-slate-200 dark:border-white/10 shadow-lg flex items-center justify-center text-sm active:scale-95 transition-all"
            title="Fit All Vehicles"
          >
            🎯
          </button>

          <!-- Refresh Button -->
          <button
            (click)="reloadFleet()"
            class="w-9 h-9 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-white border border-slate-200 dark:border-white/10 shadow-lg flex items-center justify-center text-sm active:scale-95 transition-all"
            title="Refresh Map"
          >
            🔄
          </button>
        </div>
      </div>

      <!-- Bottom Selected Vehicle Quick Drawer -->
      @if (selectedVehicle(); as v) {
        <div class="absolute bottom-4 left-3 right-3 z-20 pointer-events-auto animate-fade-in-up max-w-md mx-auto">
          <div class="p-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-slate-200 dark:border-white/15 shadow-2xl space-y-3 transition-colors">
            <div class="flex items-start justify-between">
              <div>
                <div class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-400 text-slate-950 rounded-lg font-mono font-black text-xs shadow-inner">
                  <span class="text-[9px] px-0.5 bg-blue-900 text-white rounded font-sans font-bold">IND</span>
                  <span>{{ v.vehicleRegistration }}</span>
                </div>
                <div class="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 select-all">
                  IMEI: {{ v.imei }} • {{ v.customerName }}
                </div>
              </div>

              <button
                (click)="selectedVehicle.set(null)"
                class="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 text-xs"
              >
                ✕
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2 text-center p-2 bg-slate-50 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-white/5 font-mono text-xs">
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Speed</span>
                <span class="font-bold text-slate-900 dark:text-white">{{ v.speedKph }} km/h</span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Ignition</span>
                <span [ngClass]="v.ignition === null ? 'text-slate-400' : (v.ignition ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400')">
                  {{ v.ignition === null ? 'Unavailable' : (v.ignition ? '⚡ ON' : '⭕ OFF') }}
                </span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Battery</span>
                <span class="text-slate-700 dark:text-slate-200 font-semibold">
                  {{ v.batteryVoltage !== undefined ? (v.batteryVoltage + 'V') : 'Unavailable' }}
                </span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="flex gap-2 pt-1 font-mono text-xs">
              <button
                (click)="openPlayback(v)"
                class="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl font-semibold border border-slate-200 dark:border-white/10 transition-all flex items-center justify-center gap-1.5 active:scale-95"
              >
                <span>⏪</span> Replay
              </button>

              <button
                (click)="openLiveTrack(v)"
                class="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5 active:scale-95"
              >
                <span>🛰️</span> Track Live
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class MobileAllVehiclesMapComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: false }) mapElement!: ElementRef;

  fleet = inject(FleetService);
  private router = inject(Router);
  private toast = inject(ToastService);

  private map: L.Map | null = null;
  private markersMap = new Map<string, L.Marker>();

  selectedVehicle = signal<MobileDevicePosition | null>(null);

  ngOnInit() {
    this.fleet.loadLatestPositions().subscribe();
  }

  ngAfterViewInit() {
    this.initMap();
  }

  ngOnDestroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private initMap() {
    if (!this.mapElement) return;

    this.map = L.map(this.mapElement.nativeElement, {
      center: [21.1458, 79.0882],
      zoom: 5,
      zoomControl: false,
    });

    // Google Maps Standard Raster Tiles with Real-Time Traffic Overlay
    L.tileLayer('https://{s}.google.com/vt/lyrs=m@221097413,traffic&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; <a href="https://www.google.com/maps">Google Maps</a> contributors',
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(this.map);

    this.renderFleetMarkers();
  }

  private renderFleetMarkers() {
    if (!this.map) return;

    const devices = this.fleet.devices();
    if (devices.length === 0) return;

    const bounds = L.latLngBounds([]);

    devices.forEach((d) => {
      const latLng: [number, number] = [d.latitude, d.longitude];
      bounds.extend(latLng);

      const icon = this.createVehicleMarker(d);

      let marker = this.markersMap.get(d.deviceId);
      if (marker) {
        marker.setLatLng(latLng);
        marker.setIcon(icon);
      } else {
        marker = L.marker(latLng, { icon }).addTo(this.map!);
        marker.on('click', () => {
          this.selectedVehicle.set(d);
          this.map?.panTo(latLng, { animate: true });
        });
        this.markersMap.set(d.deviceId, marker);
      }
    });

    if (devices.length > 0 && !this.selectedVehicle()) {
      this.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }

  private createVehicleMarker(d: MobileDevicePosition): L.DivIcon {
    let color = '#94a3b8'; // offline
    if (d.category === 'MOVING') color = '#10b981';
    else if (d.category === 'IDLE') color = '#f59e0b';
    else if (d.category === 'STOPPED') color = '#f43f5e';

    const heading = d.headingDeg || 0;
    const reg = d.vehicleRegistration ? d.vehicleRegistration.slice(-4) : d.imei.slice(-4);

    const html = `
      <div style="display: flex; flex-direction: column; align-items: center; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.5)); cursor: pointer;">
        <div style="background-color: #0f172a; border: 1.5px solid #ffffff; color: #ffffff; font-family: monospace; font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 6px; white-space: nowrap; margin-bottom: 2px;">
          ${reg}
        </div>
        <div style="transform: rotate(${heading}deg); width: 28px; height: 28px; border-radius: 50%; background-color: ${color}; border: 2.5px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 11px;">
          ▲
        </div>
      </div>
    `;

    return L.divIcon({
      className: 'fleet-marker',
      html,
      iconSize: [36, 44],
      iconAnchor: [18, 40],
    });
  }

  fitAllBounds() {
    if (!this.map || this.fleet.devices().length === 0) return;
    const bounds = L.latLngBounds([]);
    this.fleet.devices().forEach((d) => bounds.extend([d.latitude, d.longitude]));
    this.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
  }

  reloadFleet() {
    this.fleet.loadLatestPositions().subscribe({
      next: () => {
        this.renderFleetMarkers();
        this.toast.success('Fleet map refreshed');
      },
    });
  }

  openLiveTrack(v: MobileDevicePosition) {
    this.router.navigate(['/device', v.deviceId || v.imei, 'track']);
  }

  openPlayback(v: MobileDevicePosition) {
    this.router.navigate(['/device', v.deviceId || v.imei, 'playback']);
  }
}
