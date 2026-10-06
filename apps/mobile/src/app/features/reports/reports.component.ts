import { IconComponent } from '../../shared/ui/icon.component';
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
  imports: [IconComponent, CommonModule, FormsModule],
  templateUrl: './reports.component.html',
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
