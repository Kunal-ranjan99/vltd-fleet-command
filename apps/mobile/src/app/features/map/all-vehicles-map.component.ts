import { IconComponent } from '../../shared/ui/icon.component';
import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FleetService, MobileDevicePosition } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-mobile-all-vehicles-map',
  standalone: true,
  imports: [IconComponent, CommonModule],
  templateUrl: './all-vehicles-map.component.html',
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
    this.fleet.loadLatestPositions().subscribe({
      next: () => this.renderFleetMarkers(),
      error: () => this.toast.error('Couldn’t load vehicle locations. Tap refresh to retry.'),
    });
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
    const currentIds = new Set(devices.map(d => d.deviceId));
    this.markersMap.forEach((marker, id) => {
      if (!currentIds.has(id)) { marker.remove(); this.markersMap.delete(id); }
    });
    if (this.selectedVehicle()) {
      this.selectedVehicle.set(devices.find(d => d.deviceId === this.selectedVehicle()?.deviceId) || null);
    }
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
          const current = this.fleet.devices().find(item => item.deviceId === d.deviceId);
          if (current) {
            this.selectedVehicle.set(current);
            this.map?.panTo([current.latitude, current.longitude], { animate: true });
          }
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
    if (d.category === 'MOVING') color = '#087f66';
    else if (d.category === 'IDLE') color = '#b58122';
    else if (d.category === 'STOPPED') color = '#6687a5';

    const heading = d.headingDeg || 0;
    const reg = d.vehicleRegistration ? d.vehicleRegistration.slice(-4) : d.imei.slice(-4);

    const label = reg.replace(/[&<>"']/g, '');
    const html = `<div class="fc-marker"><div class="fc-marker-label">${label}</div><div class="fc-marker-arrow" style="background:${color};transform:rotate(${heading}deg)">▲</div></div>`;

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
