import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-mobile-route-playback',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="h-screen w-screen flex flex-col relative select-none bg-slate-950 text-white font-sans">
      <!-- Fullscreen Map Container -->
      <div #mapContainer class="flex-1 w-full h-full z-0"></div>

      <!-- Top Header Nav -->
      <div class="absolute top-0 left-0 right-0 pt-safe px-4 z-10 pointer-events-none flex items-center justify-between">
        <button
          (click)="goBack()"
          class="pointer-events-auto w-10 h-10 rounded-2xl bg-slate-900/90 backdrop-blur-md text-white border border-white/10 shadow-lg flex items-center justify-center text-sm font-bold active:scale-95 transition-all"
        >
          ←
        </button>

        <div class="pointer-events-auto px-4 py-1.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-white/10 shadow-lg text-center">
          <div class="font-mono font-black text-xs text-amber-400">
            {{ vehicle()?.vehicleRegistration || 'TRIP PLAYBACK' }}
          </div>
          <div class="text-[9px] font-mono text-slate-400">
            {{ points().length }} Historical Waypoints
          </div>
        </div>

        <div class="w-10"></div>
      </div>

      <!-- Bottom Floating Playback Controller HUD -->
      <div class="absolute bottom-6 left-4 right-4 z-10 pointer-events-auto space-y-2">
        <div class="p-4 rounded-3xl bg-slate-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl space-y-3">
          <!-- Timeline Scrubber & Progress -->
          <div class="space-y-1">
            <div class="flex justify-between items-center text-[10px] font-mono text-slate-400">
              <span>Start</span>
              <span class="text-indigo-400 font-bold">
                {{ currentIndex() + 1 }} / {{ points().length }}
              </span>
              <span>Finish</span>
            </div>

            <input
              type="range"
              min="0"
              [max]="points().length > 0 ? points().length - 1 : 0"
              [value]="currentIndex()"
              (input)="onScrubberChange($event)"
              class="range range-xs range-primary w-full cursor-pointer"
            />
          </div>

          <!-- Live Waypoint Telemetry Indicator -->
          @if (currentPoint(); as pt) {
            <div class="grid grid-cols-3 gap-2 text-center p-2 bg-slate-950/80 rounded-xl border border-white/5 font-mono text-xs">
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Speed</span>
                <span class="font-bold text-emerald-400">{{ pt.speedKph }} km/h</span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Ignition</span>
                <span [ngClass]="pt.ignition ? 'text-emerald-400' : 'text-slate-400'">
                  {{ pt.ignition ? '⚡ ON' : '⭕ OFF' }}
                </span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 block font-sans">Time</span>
                <span class="text-slate-300 text-[10px]">
                  {{ formatTime(pt.eventTime) }}
                </span>
              </div>
            </div>
          }

          <!-- Playback Actions: Speed multiplier & Play/Pause -->
          <div class="flex items-center justify-between gap-3 pt-1">
            <!-- Speed Multiplier Toggle -->
            <div class="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-white/5">
              @for (spd of [1, 2, 5]; track spd) {
                <button
                  (click)="setSpeed(spd)"
                  class="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all"
                  [ngClass]="playbackSpeed() === spd ? 'bg-indigo-600 text-white' : 'text-slate-400'"
                >
                  {{ spd }}x
                </button>
              }
            </div>

            <!-- Play / Pause Main CTA Button -->
            <button
              (click)="togglePlay()"
              class="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-xl font-mono text-xs font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2"
            >
              <span>{{ isPlaying() ? '⏸ Pause' : '▶ Play' }}</span>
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
  private marker: L.Marker | null = null;
  private playbackTimer: any = null;

  vehicle = signal<MobileDevicePosition | null>(null);
  points = signal<any[]>([]);
  currentIndex = signal<number>(0);
  isPlaying = signal<boolean>(false);
  playbackSpeed = signal<number>(1);

  currentPoint = signal<any>(null);

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    const existing = this.fleet.devices().find((d) => d.deviceId === id || d.imei === id);
    if (existing) this.vehicle.set(existing);

    this.loadTrip(id);
  }

  ngAfterViewInit() {
    this.initMap();
  }

  ngOnDestroy() {
    this.stopPlayback();
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private loadTrip(id: string | null) {
    if (!id) return;
    this.fleet.getDeviceTrackHistory(id).subscribe({
      next: (res) => {
        const pts = res?.points || [];
        this.points.set(pts);
        if (pts.length > 0) {
          this.currentIndex.set(0);
          this.currentPoint.set(pts[0]);
          this.renderPolyline();
        }
      },
      error: () => {
        this.toast.error('Failed to load track history');
      },
    });
  }

  private initMap() {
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

    this.renderPolyline();
  }

  private renderPolyline() {
    if (!this.map || this.points().length === 0) return;

    const latLngs = this.points().map((p) => [p.latitude, p.longitude] as [number, number]);

    if (this.polyline) this.map.removeLayer(this.polyline);

    // Glowing road track line
    this.polyline = L.polyline(latLngs, {
      color: '#6366f1',
      weight: 5,
      opacity: 0.85,
      lineJoin: 'round',
    }).addTo(this.map);

    this.map.fitBounds(this.polyline.getBounds(), { padding: [60, 60] });

    this.updateMarkerPosition(this.currentIndex());
  }

  private updateMarkerPosition(idx: number) {
    if (!this.map || this.points().length === 0) return;
    const pt = this.points()[idx];
    if (!pt) return;

    this.currentPoint.set(pt);
    const latLng: [number, number] = [pt.latitude, pt.longitude];
    const icon = this.createVehicleIcon(pt.headingDeg || 0);

    if (this.marker) {
      this.marker.setLatLng(latLng);
      this.marker.setIcon(icon);
    } else {
      this.marker = L.marker(latLng, { icon }).addTo(this.map);
    }

    if (this.isPlaying()) {
      this.map.panTo(latLng, { animate: true });
    }
  }

  private createVehicleIcon(heading: number): L.DivIcon {
    const html = `
      <div style="transform: rotate(${heading}deg); width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.5));">
        <div style="background-color: #6366f1; width: 28px; height: 28px; border-radius: 50%; border: 3px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 14px;">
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
    this.isPlaying.set(true);
    const intervalMs = Math.max(100, Math.floor(1000 / this.playbackSpeed()));

    this.playbackTimer = setInterval(() => {
      const nextIdx = this.currentIndex() + 1;
      if (nextIdx >= this.points().length) {
        this.stopPlayback();
        this.currentIndex.set(0);
        this.toast.info('Trip route replay completed');
      } else {
        this.currentIndex.set(nextIdx);
        this.updateMarkerPosition(nextIdx);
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
    this.updateMarkerPosition(idx);
  }

  formatTime(dateStr: any): string {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return '';
    }
  }

  goBack() {
    this.router.navigate(['/tabs/fleet']);
  }
}
