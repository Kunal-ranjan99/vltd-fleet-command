import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { FleetService, ServiceTicketItem } from '../../core/services/fleet.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-mobile-service-support',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans pb-32 select-none transition-colors duration-200">
      <!-- Top Sticky Header -->
      <div class="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200 dark:border-white/10 pt-safe px-4 pb-3 shadow-sm dark:shadow-xl space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-9 h-9 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 dark:border-indigo-500/30 flex items-center justify-center text-lg font-bold">
              🛠️
            </span>
            <div>
              <h2 class="text-sm font-bold font-mono tracking-tight text-slate-900 dark:text-white">
                Service & Support Desk
              </h2>
              <span class="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                24/7 Emergency Support Active
              </span>
            </div>
          </div>

          <!-- Direct Call Icon -->
          <a
            [href]="'tel:' + fleet.helplinePhone"
            class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
          >
            <span>📞</span>
            <span>Call</span>
          </a>
        </div>

        <!-- Tab Toggle: New Request vs History -->
        <div class="flex items-center gap-1 bg-slate-200 dark:bg-slate-950 p-1 rounded-2xl border border-slate-300 dark:border-white/5 font-mono text-xs">
          <button
            (click)="activeTab.set('CREATE')"
            class="flex-1 py-1.5 rounded-xl font-bold transition-all text-center"
            [ngClass]="activeTab() === 'CREATE' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            New Service Request
          </button>
          <button
            (click)="activeTab.set('HISTORY'); loadTicketHistory()"
            class="flex-1 py-1.5 rounded-xl font-bold transition-all text-center flex items-center justify-center gap-1"
            [ngClass]="activeTab() === 'HISTORY' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
          >
            <span>Request History</span>
            @if (tickets().length > 0) {
              <span class="px-1.5 py-0.2 rounded-full text-[9px] bg-slate-900/50 text-white">
                {{ tickets().length }}
              </span>
            }
          </button>
        </div>
      </div>

      <!-- Main Content -->
      <div class="px-4 pt-4 space-y-4 flex-1">
        <!-- 1. Emergency Helpline Quick Contact Banner -->
        <div class="p-4 rounded-3xl bg-gradient-to-br from-indigo-900/20 via-slate-100 to-slate-200 dark:from-indigo-950/60 dark:via-slate-900/90 dark:to-slate-900 border border-indigo-500/20 dark:border-indigo-500/30 shadow-sm dark:shadow-md space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold font-mono text-indigo-700 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
              <span>🚨</span> Direct Technical Helpline
            </span>
            <span class="text-[9px] font-mono text-slate-500 dark:text-slate-400">
              Avg Pickup: &lt; 2 min
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-1 font-mono text-xs">
            <!-- Toll Free Voice Call Button -->
            <a
              [href]="'tel:' + fleet.helplinePhone"
              class="p-2.5 rounded-2xl bg-white dark:bg-slate-950 border border-emerald-500/30 flex items-center gap-2 text-slate-800 dark:text-slate-100 hover:border-emerald-500 active:scale-98 transition-all"
            >
              <div class="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-sm font-bold">
                📞
              </div>
              <div class="min-w-0">
                <span class="text-[9px] text-slate-500 dark:text-slate-400 block font-sans">Toll-Free Helpline</span>
                <span class="font-bold text-xs truncate block text-emerald-600 dark:text-emerald-400">
                  {{ fleet.helplinePhone }}
                </span>
              </div>
            </a>

            <!-- WhatsApp Chat Desk Button -->
            <a
              href="https://wa.me/919123456789?text=Hello%20FleetCommand%20Support,%20I%20need%20assistance%20with%20my%20VLTD%20device"
              target="_blank"
              class="p-2.5 rounded-2xl bg-white dark:bg-slate-950 border border-green-500/30 flex items-center gap-2 text-slate-800 dark:text-slate-100 hover:border-green-500 active:scale-98 transition-all"
            >
              <div class="w-8 h-8 rounded-xl bg-green-500/20 text-green-600 dark:text-green-400 flex items-center justify-center text-sm font-bold">
                💬
              </div>
              <div class="min-w-0">
                <span class="text-[9px] text-slate-500 dark:text-slate-400 block font-sans">WhatsApp Desk</span>
                <span class="font-bold text-xs truncate block text-green-600 dark:text-green-400">
                  Chat Support
                </span>
              </div>
            </a>
          </div>
        </div>

        <!-- 2. View A: New Service Request Form -->
        @if (activeTab() === 'CREATE') {
          <div class="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-md space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-3">
              <h3 class="text-xs font-bold font-mono text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <span>📝</span> Service Ticket Form
              </h3>
              <span class="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                Official Ticket Generation
              </span>
            </div>

            <!-- Vehicle Selection -->
            <div class="space-y-1.5 font-mono text-xs">
              <div class="flex items-center justify-between">
                <label class="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Vehicle / Device Subject
                </label>
                <span class="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  {{ fleet.devices().length }} Units Registered
                </span>
              </div>
              <select
                [(ngModel)]="newTicket.deviceId"
                class="w-full px-3.5 py-3 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-xs text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 shadow-sm transition-all cursor-pointer"
              >
                @if (fleet.isLoading() && fleet.devices().length === 0) {
                  <option value="" disabled selected>
                    ⏳ Loading fleet vehicles...
                  </option>
                } @else if (fleet.devices().length === 0) {
                  <option value="">
                    -- General Fleet Support (No Vehicle) --
                  </option>
                } @else {
                  <option value="">
                    -- Select Vehicle (Optional) --
                  </option>
                  @for (v of fleet.devices(); track v.deviceId) {
                    <option [value]="v.deviceId">
                      🚗 {{ v.vehicleRegistration || 'Unit' }} • IMEI: {{ v.imei }}
                    </option>
                  }
                }
              </select>
            </div>

            <!-- Issue Category -->
            <div class="space-y-1.5 font-mono text-xs">
              <label class="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Issue Category <span class="text-indigo-500">*</span>
              </label>
              <select
                [(ngModel)]="newTicket.category"
                class="w-full px-3.5 py-3 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-xs text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 shadow-sm transition-all cursor-pointer"
              >
                <option value="Device Offline / No GPS Packets">
                  📡 Device Offline / No GPS Packets
                </option>
                <option value="Emergency SOS / Panic Button Issue">
                  🚨 Emergency SOS / Panic Button Issue
                </option>
                <option value="Battery Power Cut / Wire Disconnection">
                  ⚡ Battery Power Cut / Wire Disconnection
                </option>
                <option value="Ignition Signal Not Detected">
                  🔑 Ignition Signal Not Detected
                </option>
                <option value="Relay / Engine Immobilizer Fault">
                  🛑 Relay / Engine Immobilizer Fault
                </option>
                <option value="eSIM Data / Subscription Renewal">
                  📶 eSIM Data / Subscription Renewal
                </option>
                <option value="Fitment Inspection / Calibration">
                  🔧 Fitment Inspection / Calibration
                </option>
                <option value="General Query / Other Support">
                  ❓ General Query / Other Support
                </option>
              </select>
            </div>

            <!-- Priority -->
            <div class="space-y-1 font-mono text-xs">
              <label class="block text-[10px] text-slate-500 dark:text-slate-400">Urgency Level</label>
              <div class="grid grid-cols-4 gap-1.5">
                @for (p of ['LOW', 'MEDIUM', 'HIGH', 'URGENT']; track p) {
                  <button
                    (click)="newTicket.priority = p"
                    class="py-1.5 rounded-xl text-[10px] font-bold border transition-all text-center"
                    [ngClass]="
                      newTicket.priority === p
                        ? (p === 'URGENT' ? 'bg-rose-600 text-white border-rose-600' : 'bg-indigo-600 text-white border-indigo-600')
                        : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5'
                    "
                  >
                    {{ p }}
                  </button>
                }
              </div>
            </div>

            <!-- Title / Headline -->
            <div class="space-y-1 font-mono text-xs">
              <label class="block text-[10px] text-slate-500 dark:text-slate-400">Subject / Headline</label>
              <input
                type="text"
                [(ngModel)]="newTicket.title"
                placeholder="e.g. Unit stopped updating since this morning"
                class="w-full px-3 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <!-- Description / Notes -->
            <div class="space-y-1 font-mono text-xs">
              <label class="block text-[10px] text-slate-500 dark:text-slate-400">Detailed Description & Location</label>
              <textarea
                rows="3"
                [(ngModel)]="newTicket.description"
                placeholder="Describe what happened, driver mobile number, current vehicle location, etc."
                class="w-full px-3 py-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 resize-none"
              ></textarea>
            </div>

            <!-- Submit CTA -->
            <button
              (click)="submitServiceTicket()"
              [disabled]="isSubmitting()"
              class="w-full py-3 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 active:scale-98 text-white rounded-2xl text-xs font-mono font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2"
            >
              <span>{{ isSubmitting() ? '⏳ Registering Ticket...' : '🚀 Submit Service Request' }}</span>
            </button>
          </div>
        }

        <!-- 3. View B: Ticket History -->
        @if (activeTab() === 'HISTORY') {
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold font-mono text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Submitted Requests ({{ tickets().length }})
              </span>
              <button
                (click)="loadTicketHistory()"
                class="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
              >
                <span>🔄</span> Refresh
              </button>
            </div>

            @if (isLoadingHistory()) {
              <div class="text-center py-12 space-y-2">
                <span class="loading loading-spinner loading-md text-indigo-500"></span>
                <p class="text-xs font-mono text-slate-400">Loading service ticket log...</p>
              </div>
            } @else if (tickets().length === 0) {
              <div class="text-center py-16 px-4 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 space-y-3">
                <div class="text-3xl">🎫</div>
                <h4 class="text-xs font-bold font-mono text-slate-800 dark:text-slate-200">No Service Tickets Yet</h4>
                <p class="text-[11px] text-slate-500 leading-relaxed max-w-xs mx-auto">
                  You have not raised any service requests. Use the New Service Request tab if you encounter any hardware or software issue.
                </p>
                <button
                  (click)="activeTab.set('CREATE')"
                  class="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-mono font-bold active:scale-95 transition-all"
                >
                  Create First Ticket
                </button>
              </div>
            } @else {
              <!-- Ticket Cards -->
              @for (t of tickets(); track t.id) {
                <div class="p-4 rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-md space-y-2.5 transition-all">
                  <!-- Header: Ticket Number & Status -->
                  <div class="flex items-start justify-between">
                    <div>
                      <span class="inline-block px-2.5 py-0.5 rounded-lg text-xs font-mono font-black bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {{ t.ticketNumber }}
                      </span>
                      <div class="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                        {{ formatTicketDate(t.createdAt) }}
                      </div>
                    </div>

                    <!-- Status Pill -->
                    <span
                      class="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border"
                      [ngClass]="{
                        'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30': t.status === 'RESOLVED' || t.status === 'CLOSED',
                        'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30': t.status === 'IN_PROGRESS',
                        'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30': t.status === 'OPEN'
                      }"
                    >
                      ● {{ t.status }}
                    </span>
                  </div>

                  <!-- Title & Vehicle -->
                  <div>
                    <h4 class="text-xs font-bold text-slate-900 dark:text-white">
                      {{ t.title }}
                    </h4>
                    @if (t.device) {
                      <div class="text-[10px] font-mono text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span>🚗</span>
                        <span class="font-bold text-slate-800 dark:text-slate-200">
                          {{ t.device.customerAssignments?.[0]?.vehicle?.registrationNumber || t.device.imei }}
                        </span>
                        @if (t.device.oem?.name) {
                          <span class="text-slate-400">• OEM: {{ t.device.oem?.name }}</span>
                        }
                      </div>
                    }
                  </div>

                  <!-- Description -->
                  <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200 dark:border-white/5 font-sans">
                    {{ t.description }}
                  </p>

                  <!-- Resolution Notes (if technician updated) -->
                  @if (t.resolutionNotes) {
                    <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                      <span class="font-bold block text-[10px]">🛠️ Technician Resolution:</span>
                      {{ t.resolutionNotes }}
                    </div>
                  }
                </div>
              }
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class MobileServiceSupportComponent implements OnInit {
  fleet = inject(FleetService);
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
