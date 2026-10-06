import { IconComponent } from '../../shared/ui/icon.component';
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { FleetService, ServiceTicketItem } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-service-support',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule],
  templateUrl: './service-support.component.html',
})
export class MobileServiceSupportComponent implements OnInit {
  fleet = inject(FleetService);
  get whatsappNumber() { return this.fleet.helplineMobile.replace(/[^0-9]/g, ''); }
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);

  activeTab = signal<'CREATE' | 'HISTORY'>('CREATE');
  isSubmitting = signal<boolean>(false);
  isLoadingHistory = signal<boolean>(false);
  tickets = signal<ServiceTicketItem[]>([]);

  newTicket = {
    deviceId: '',
    category: 'Device Offline / No GPS Packets',
    priority: 'MEDIUM',
    title: '',
    description: '',
  };

  ngOnInit() {
    this.loadTicketHistory();
    this.fleet.ensureDevicesLoaded().subscribe({
      next: (devices) => {
        const queryDeviceId = this.route.snapshot.queryParamMap.get('deviceId');
        const queryImei = this.route.snapshot.queryParamMap.get('imei');
        if (queryDeviceId || queryImei) {
          const match = (devices || []).find(
            (d) => d.deviceId === queryDeviceId || d.imei === queryImei || d.deviceId === queryImei || d.imei === queryDeviceId
          );
          if (match) {
            this.newTicket.deviceId = match.deviceId;
          } else if (queryDeviceId) {
            this.newTicket.deviceId = queryDeviceId;
          }
          this.activeTab.set('CREATE');
        }
      },
    });

    this.route.queryParamMap.subscribe((params) => {
      const qDev = params.get('deviceId');
      const qImei = params.get('imei');
      if (qDev || qImei) {
        const match = this.fleet.devices().find(
          (d) => d.deviceId === qDev || d.imei === qImei || d.deviceId === qImei || d.imei === qDev
        );
        if (match) {
          this.newTicket.deviceId = match.deviceId;
        } else if (qDev) {
          this.newTicket.deviceId = qDev;
        }
        this.activeTab.set('CREATE');
      }
    });
  }

  loadTicketHistory() {
    this.isLoadingHistory.set(true);
    this.fleet.getTickets().subscribe({
      next: (res) => {
        this.tickets.set(res?.items || []);
        this.isLoadingHistory.set(false);
      },
      error: () => {
        this.isLoadingHistory.set(false);
      },
    });
  }

  submitServiceTicket() {
    if (!this.newTicket.title.trim()) {
      this.toast.error('Please enter a brief subject for your request.');
      return;
    }
    if (!this.newTicket.description.trim()) {
      this.toast.error('Please provide a detailed description.');
      return;
    }

    this.isSubmitting.set(true);
    const payload = {
      deviceId: this.newTicket.deviceId || undefined,
      title: `[${this.newTicket.category}] ${this.newTicket.title.trim()}`,
      description: this.newTicket.description.trim(),
      priority: this.newTicket.priority,
    };

    this.fleet.createTicket(payload).subscribe({
      next: (ticket) => {
        this.isSubmitting.set(false);
        this.toast.success(`Service ticket ${ticket?.ticketNumber || ''} created successfully! Our engineer will follow up shortly.`);
        this.newTicket.title = '';
        this.newTicket.description = '';
        this.activeTab.set('HISTORY');
        this.loadTicketHistory();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.toast.error(err.message || 'Failed to register service request.');
      },
    });
  }

  formatTicketDate(d: string): string {
    if (!d) return '';
    try {
      const dt = new Date(d);
      return dt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return d;
    }
  }
}
