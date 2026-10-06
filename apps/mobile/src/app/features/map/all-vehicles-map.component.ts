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
    <div class="h-full w-full flex flex-col relative select-none bg-slate-950">
      <!-- Fullscreen Map Container -->
      <div #mapContainer class="flex-1 w-full h-full z-0"></div>

      <!-- Floating Top HUD Controls -->
      <div class="absolute top-0 left-0 right-0 pt-safe px-4 z-10 pointer-events-none flex items-center justify-between">
        <div class="pointer-events-auto px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-white/10 shadow-lg flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span class="text-xs font-mono font-bold text-white">
            {{ fleet.devices().length }} Fleet Vehicles
          </span>
          <span class="text-[10px] text-slate-400 font-mono">100% Free OSM Map</span>
        </div>

        <div class="pointer-events-auto flex items-center gap-2">
          <!-- Fit All Bounds Button -->
          <button
            (click)="fitAllBounds()"
            class="w-9 h-9 rounded-xl bg-slate-900/90 backdrop-blur-md hover:bg-slate-800 text-white border border-white/10 shadow-lg flex items-center justify-center text-sm active:scale-95 transition-all"
            title="Fit All Vehicles"
          >
            🎯
          </button>

          <!-- Refresh Button -->
          <button
            (click)="reloadFleet()"
            class="w-9 h-9 rounded-xl bg-slate-900/90 backdrop-blur-md hover:bg-slate-800 text-white border border-white/10 shadow-lg flex items-center justify-center text-sm active:scale-95 transition-all"
            title="Refresh Map"
          >
            🔄
          </button>
        </div>
      </div>

      <!-- Bottom Selected Vehicle Quick Drawer -->
      @if (selectedVehicle(); as v) {
        <div class="absolute bottom-4 left-4 right-4 z-20 pointer-events-auto animate-fade-in-up">
          <div class="p-4 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-white/15 shadow-2xl space-y-3">
            <div class="flex items-start justify-between">
              <div>
                <div class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-400 text-slate-950 rounded font-mono font-black text-xs">
                  <span class="text-[9px] px-0.5 bg-blue-900 text-white rounded font-sans font-bold">IND</span>
                  <span>{{ v.vehicleRegistration }}</span>
                </div>
                <div class="text-[11px] font-mono text-slate-400 mt-1 select-all">
                  IMEI: {{ v.imei }} • {{ v.customerName }}
                </div>
              </div>

              <button
                (click)="selectedVehicle.set(null)"
                class="text-slate-400 hover:text-white p-1 text-xs"
              >
                ✕
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2 text-center p-2 bg-slate-950/80 rounded-xl border border-white/5 font-mono text-xs">
              <div>
                <span class="text-[10px] text-slate-500 block font-sans">Speed</span>
                <span class="font-bold text-white">{{ v.speedKph }} km/h</span>
              </div>
              <div>
                <span class="text-[10px] text-slate-500 block font-sans">Ignition</span>
                <span [ngClass]="v.ignition ? 'text-emerald-400' : 'text-slate-400'">
                  {{ v.ignition ? '⚡ ON' : '⭕ OFF' }}
                </span>
              </div>
              <div>
                <span class="text-[10px] text-slate-500 block font-sans">Battery</span>
                <span class="text-slate-200">{{ v.batteryVoltage }}V</span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="flex gap-2 pt-1">
              <button
                (click)="openPlayback(v)"
                class="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-mono text-xs font-semibold border border-white/10 transition-colors flex items-center justify-center gap-1.5"
              >
                <span>⏪</span> Route Playback
              </button>

              <button
                (click)="openLiveTrack(v)"
                class="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-mono text-xs font-bold shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5"
              >
                <span>🛰️</span> Live Follow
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
    // Centered on India geographic centroid (Nagpur: 21.1458, 79.0882)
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

    this.renderMarkers();
    setTimeout(() => this.fitAllBounds(), 500);
  }

  reloadFleet() {
    this.fleet.loadLatestPositions().subscribe({
      next: () => {
        this.renderMarkers();
        this.toast.info('Fleet positions refreshed');
      },
    });
  }

  private renderMarkers() {
    if (!this.map) return;

    const devices = this.fleet.devices();
    const currentDeviceIds = new Set(devices.map((d) => d.deviceId));

    // Remove obsolete markers
    for (const [id, marker] of this.markersMap.entries()) {
      if (!currentDeviceIds.has(id)) {
        this.map.removeLayer(marker);
        this.markersMap.delete(id);
      }
    }

    // Add or update markers
    devices.forEach((device) => {
      if (!device.latitude || !device.longitude) return;

      const latLng: [number, number] = [device.latitude, device.longitude];
      const icon = this.createVehicleIcon(device);

      let marker = this.markersMap.get(device.deviceId);
      if (marker) {
        marker.setLatLng(latLng);
        marker.setIcon(icon);
      } else {
        marker = L.marker(latLng, { icon }).addTo(this.map!);
        marker.on('click', () => {
          this.selectedVehicle.set(device);
        });
        this.markersMap.set(device.deviceId, marker);
      }
    });
  }

  private createVehicleIcon(device: MobileDevicePosition): L.DivIcon {
    let color = '#ef4444'; // Stopped
    if (device.category === 'MOVING') color = '#10b981'; // Moving
    else if (device.category === 'IDLE') color = '#f59e0b'; // Idle
    else if (device.category === 'OFFLINE') color = '#64748b'; // Offline

    const heading = device.headingDeg || 0;

    const html = `
      <div style="transform: rotate(${heading}deg); width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5));">
        <div style="background-color: ${color}; width: 26px; height: 26px; border-radius: 50%; border: 2.5px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 14px;">
          ▲
        </div>
      </div>
    `;

    return L.divIcon({
      className: 'vehicle-marker-icon',
      html,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }

  fitAllBounds() {
    if (!this.map) return;
    const devices = this.fleet.devices().filter((d) => d.latitude && d.longitude);
    if (devices.length === 0) return;

    const latLngs = devices.map((d) => [d.latitude, d.longitude] as [number, number]);
    const bounds = L.latLngBounds(latLngs);
    this.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
  }

  openLiveTrack(device: MobileDevicePosition) {
    this.fleet.selectedDevice.set(device);
    this.router.navigate(['/device', device.deviceId, 'track']);
  }

  openPlayback(device: MobileDevicePosition) {
    this.fleet.selectedDevice.set(device);
    this.router.navigate(['/device', device.deviceId, 'playback']);
  }
}
