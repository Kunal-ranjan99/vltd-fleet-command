import { IconComponent } from '../../shared/ui/icon.component';
import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-mobile-single-track',
  standalone: true,
  imports: [IconComponent, CommonModule],
  templateUrl: './single-track.component.html',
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
    if (category === 'MOVING') color = '#087f66';
    else if (category === 'IDLE') color = '#b58122';
    else if (category === 'STOPPED') color = '#6687a5';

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
          const updated = this.fleet.devices().find((d) => d.deviceId === id || d.imei === id);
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
