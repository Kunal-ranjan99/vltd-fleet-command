import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-base-300">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-base-content flex items-center gap-2">
            Field Service & Installation Tickets
            <span class="badge badge-sm badge-neutral font-mono">{{ tickets().length }} tickets</span>
          </h2>
          <p class="text-xs text-base-content/60">Track technician dispatches, panic button wiring repairs, and warranty inspections</p>
        </div>

        <div class="flex items-center gap-2">
          <button (click)="openCreateModal()" class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20">
            + New Service Ticket
          </button>
        </div>
      </div>

      <!-- Tickets Table with Contained Horizontal Scroll & Seamless Sticky Actions -->
      <div class="table-container relative overflow-hidden">
        <div class="overflow-x-auto max-h-[650px] w-full">
          <table class="table min-w-[850px]">
            <thead>
              <tr>
                <th>Ticket #</th>
                <th>Title</th>
                <th>Customer</th>
                <th>Device IMEI</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assigned Tech</th>
                <th>Created At</th>
                <th class="sticky-action text-right pr-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr>
                  <td colspan="9" class="text-center py-12">
                    <span class="loading loading-spinner text-indigo-600"></span>
                  </td>
                </tr>
              } @else if (tickets().length === 0) {
                <tr>
                  <td colspan="9" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                    No open service tickets found.
                  </td>
                </tr>
              } @else {
                @for (t of tickets(); track t.id) {
                  <tr class="group font-mono text-[11px]">
                    <td class="font-bold text-indigo-600 dark:text-indigo-400">{{ t.ticketNumber }}</td>
                    <td class="font-sans text-xs text-slate-900 dark:text-slate-100 font-medium">{{ t.title }}</td>
                    <td class="font-sans text-xs text-slate-600 dark:text-slate-400">
                      {{ t.customer?.companyName || t.customer?.primaryContactName }}
                    </td>
                    <td class="text-slate-800 dark:text-slate-200 font-mono font-semibold">{{ t.device?.imei || 'N/A' }}</td>
                    <td>
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border"
                        [ngClass]="{
                          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/50': t.priority === 'URGENT' || t.priority === 'HIGH',
                          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50': t.priority === 'MEDIUM',
                          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700': t.priority === 'LOW'
                        }"
                      >
                        {{ t.priority }}
                      </span>
                    </td>
                    <td>
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border"
                        [ngClass]="{
                          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50': t.status === 'OPEN',
                          'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-800/50': t.status === 'IN_PROGRESS',
                          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/50': t.status === 'RESOLVED' || t.status === 'CLOSED'
                        }"
                      >
                        {{ t.status }}
                      </span>
                    </td>
                    <td class="font-sans text-xs text-slate-600 dark:text-slate-400">{{ t.assignedUser?.fullName || 'Field Technician' }}</td>
                    <td class="font-sans text-xs text-slate-500 dark:text-slate-400">{{ t.createdAt | date:'short' }}</td>
                    <td class="sticky-action text-right pr-4">
                      @if (t.status !== 'RESOLVED' && t.status !== 'CLOSED') {
                        <button (click)="resolveTicket(t.id)" class="btn btn-xs btn-outline text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-sans font-semibold">
                          Resolve ✓
                        </button>
                      } @else {
                        <span class="text-xs text-emerald-600 dark:text-emerald-400 font-sans font-semibold">Resolved</span>
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- New Service Ticket Modal Dialog -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isCreateModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-lg text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-error">🛠️</span> Create Field Service Ticket
            </h3>
            <button (click)="closeCreateModal()" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>
          <p class="text-xs text-base-content/60 mt-2">
            Dispatch a field support request for vehicle wiring, panic buttons, or telemetry faults.
          </p>

          <div class="space-y-3.5 mt-4 text-xs font-sans">
            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Customer / Fleet Owner *</label>
              <select
                [(ngModel)]="newTicket.customerId"
                (change)="onCustomerSelected()"
                class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary"
              >
                <option value="">Select Customer Account</option>
                @for (c of customers(); track c.id) {
                  <option [value]="c.id">{{ c.companyName || c.primaryContactName }} ({{ c.phone }})</option>
                }
              </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Ticket Category / Issue *</label>
                <select
                  [(ngModel)]="newTicket.category"
                  (change)="onCategoryChange()"
                  class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary"
                >
                  <option value="SOS / Panic Button Malfunction">SOS / Panic Button Malfunction</option>
                  <option value="Ignition Wire Disconnected">Ignition Wire Disconnected</option>
                  <option value="GPS Fix Lost / Antenna Fault">GPS Fix Lost / Antenna Fault</option>
                  <option value="eSIM Offline / No Telemetry">eSIM Offline / No Telemetry</option>
                  <option value="AIS-140 Calibration & Test">AIS-140 Calibration & Test</option>
                  <option value="Hardware Replacement (RMA)">Hardware Replacement (RMA)</option>
                  <option value="Custom">Custom Issue...</option>
                </select>
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Priority Level</label>
                <select
                  [(ngModel)]="newTicket.priority"
                  class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary"
                >
                  <option value="URGENT">URGENT (SOS / Emergency)</option>
                  <option value="HIGH">HIGH (Vehicle Impounded / Test Fail)</option>
                  <option value="MEDIUM">MEDIUM (Regular Service)</option>
                  <option value="LOW">LOW (Inspection)</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Ticket Title *</label>
              <input
                type="text"
                [(ngModel)]="newTicket.title"
                placeholder="e.g. Panic button wiring detached during bus maintenance"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Problem Description</label>
              <textarea
                [(ngModel)]="newTicket.description"
                rows="3"
                placeholder="Specify vehicle number, location, technician dispatch instructions, symptoms..."
                class="textarea textarea-bordered textarea-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary"
              ></textarea>
            </div>
          </div>

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="closeCreateModal()" class="btn btn-ghost btn-sm text-xs text-base-content/70">Cancel</button>
            <button
              [disabled]="isSubmitting() || !isTicketValid()"
              (click)="submitCreateTicket()"
              class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
            >
              @if (isSubmitting()) {
                <span class="loading loading-spinner loading-xs"></span>
              }
              Create Ticket
            </button>
          </div>
        </div>
      </dialog>
    </div>
  `,
})
export class TicketsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  tickets = signal<any[]>([]);
  customers = signal<any[]>([]);
  loading = signal<boolean>(false);

  // Create Ticket Modal
  isCreateModalOpen = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);

  newTicket = {
    customerId: '',
    deviceId: '',
    category: 'SOS / Panic Button Malfunction',
    title: 'SOS / Panic Button Malfunction',
    priority: 'HIGH',
    description: '',
  };

  ngOnInit() {
    this.loadTickets();
    this.loadCustomers();
  }

  loadTickets() {
    this.loading.set(true);
    this.api.get<any>('customers/tickets').subscribe({
      next: (res) => {
        this.tickets.set(res.items || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadCustomers() {
    this.api.get<any>('customers', { limit: 100 }).subscribe((res) => {
      this.customers.set(res.items || []);
    });
  }

  onCustomerSelected() {
    // Optional helper
  }

  onCategoryChange() {
    if (this.newTicket.category !== 'Custom') {
      this.newTicket.title = this.newTicket.category;
    }
  }

  openCreateModal() {
    this.newTicket = {
      customerId: this.customers()[0]?.id || '',
      deviceId: '',
      category: 'SOS / Panic Button Malfunction',
      title: 'SOS / Panic Button Malfunction',
      priority: 'HIGH',
      description: '',
    };
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal() {
    this.isCreateModalOpen.set(false);
  }

  isTicketValid(): boolean {
    return !!this.newTicket.customerId && !!this.newTicket.title.trim();
  }

  submitCreateTicket() {
    if (!this.isTicketValid()) {
      this.toast.error('Please select a customer and provide a ticket title.');
      return;
    }

    this.isSubmitting.set(true);
    this.api.post('customers/tickets', this.newTicket).subscribe({
      next: () => {
        this.toast.success('Field service ticket created successfully');
        this.isSubmitting.set(false);
        this.closeCreateModal();
        this.loadTickets();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.toast.error(err?.error?.message || 'Failed to create ticket');
      },
    });
  }

  resolveTicket(id: string) {
    this.api
      .put(`customers/tickets/${id}`, {
        status: 'RESOLVED',
        resolutionNotes: 'Resolved by field technician on site',
      })
      .subscribe({
        next: () => {
          this.toast.success('Service ticket resolved successfully');
          this.loadTickets();
        },
      });
  }
}
