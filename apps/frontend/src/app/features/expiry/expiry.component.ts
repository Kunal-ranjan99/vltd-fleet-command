import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-expiry',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="space-y-6 font-sans">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            eSIM Expiry & Renewal Center
            <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/60 font-mono">15-Day Window</span>
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Track telecom validity boundaries in Asia/Kolkata timezone, issue professional WhatsApp reminders, and initiate direct recharges</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button (click)="openAutomatedCampaignModal()" class="btn btn-primary text-xs font-semibold shadow-md shadow-primary/20">
            ⚡ Run Automated WhatsApp Campaign
          </button>
          <a routerLink="/recharge-orders" class="btn btn-outline text-xs">
            View Recharge Orders 🔄
          </a>
          <button (click)="loadExpiryData()" class="btn btn-outline text-xs">
            Refresh Statuses
          </button>
        </div>
      </div>

      <!-- Operational Category Quick Filter Tabs -->
      @if (summary(); as s) {
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            (click)="selectCategory('EXPIRED')"
            class="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'EXPIRED' ? 'bg-rose-50 border-rose-300 dark:bg-rose-950/40 dark:border-rose-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Expired</div>
            <div class="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">{{ s.expired }}</div>
            <div class="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 font-medium">Overdue</div>
          </button>

          <button
            (click)="selectCategory('TODAY')"
            class="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'TODAY' ? 'bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:border-amber-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Expiring Today</div>
            <div class="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{{ s.today }}</div>
            <div class="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium">IST Midnight</div>
          </button>

          <button
            (click)="selectCategory('WITHIN_7_DAYS')"
            class="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'WITHIN_7_DAYS' ? 'bg-amber-50 border-amber-400 dark:bg-amber-950/40 dark:border-amber-600 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">1–7 Days</div>
            <div class="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{{ s.within7Days }}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Immediate Follow-up</div>
          </button>

          <button
            (click)="selectCategory('WITHIN_15_DAYS')"
            class="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'WITHIN_15_DAYS' ? 'bg-sky-50 border-sky-300 dark:bg-sky-950/40 dark:border-sky-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">8–15 Days</div>
            <div class="text-xl font-bold font-mono text-sky-600 dark:text-sky-400 mt-1">{{ s.within15Days }}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Advance Reminder</div>
          </button>

          <button
            (click)="selectCategory('ACTIVE_BEYOND')"
            class="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'ACTIVE_BEYOND' ? 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Active Beyond</div>
            <div class="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{{ s.activeBeyond }}</div>
            <div class="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">Valid Subscriptions</div>
          </button>

          <button
            (click)="selectCategory('UNKNOWN')"
            class="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'UNKNOWN' ? 'bg-slate-100 border-slate-300 dark:bg-slate-800 dark:border-slate-600 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Unknown</div>
            <div class="text-xl font-bold font-mono text-slate-700 dark:text-slate-300 mt-1">{{ s.unknown }}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Awaiting Sync</div>
          </button>
        </div>
      }

      <!-- Search & Filters -->
      <div class="bg-white dark:bg-[#111827] p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between gap-3">
        <div class="flex-1 max-w-md">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (keyup.enter)="loadExpiryData()"
            placeholder="Search by customer, vehicle, IMEI, or SIM number..."
            class="input input-sm"
          />
        </div>
        <button (click)="loadExpiryData()" class="btn btn-primary btn-sm">Search</button>
      </div>

      <!-- Expiry Table with Contained Horizontal Scroll & Seamless Sticky Actions -->
      <div class="table-container relative overflow-hidden">
        <div class="overflow-x-auto max-h-[650px] w-full">
          <table class="table min-w-[950px]">
            <thead>
              <tr>
                <th>Customer Name</th>
                <th>Vehicle Reg</th>
                <th>Masked IMEI</th>
                <th>Provider & MSISDN</th>
                <th>Expiry Date & Countdown</th>
                <th>Category</th>
                <th>Plan & Price</th>
                <th>Follow-up Owner</th>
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
              } @else if (items().length === 0) {
                <tr>
                  <td colspan="9" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                    No subscriptions found in this operational category.
                  </td>
                </tr>
              } @else {
                @for (item of items(); track item.subscriptionId) {
                  <tr class="group font-mono text-[11px]">
                    <td class="font-sans font-medium text-slate-900 dark:text-slate-100 text-xs">
                      {{ item.customer?.name || 'Unassigned Customer' }}
                    </td>
                    <td class="font-semibold text-slate-800 dark:text-slate-200">
                      {{ item.vehicle?.registrationNumber || '-' }}
                    </td>
                    <td class="text-indigo-600 dark:text-indigo-400 font-semibold">{{ item.maskedImei }}</td>
                    <td class="font-sans text-xs">
                      <div class="text-slate-800 dark:text-slate-200 font-medium">{{ item.providerName }}</div>
                      <div class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{{ item.msisdn || '-' }}</div>
                    </td>
                    <td class="text-slate-700 dark:text-slate-300">
                      <div>{{ item.expiryFormatted }}</div>
                      <!-- Countdown indicator badge -->
                      @if (getDaysRemainingBadge(item); as b) {
                        <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-mono font-medium border mt-0.5" [ngClass]="b.badgeClass">
                          {{ b.label }}
                        </span>
                      }
                    </td>
                    <td>
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border"
                        [ngClass]="{
                          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/50': item.category === 'EXPIRED',
                          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50': item.category === 'TODAY' || item.category === 'WITHIN_7_DAYS',
                          'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-800/50': item.category === 'WITHIN_15_DAYS',
                          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/50': item.category === 'ACTIVE_BEYOND',
                          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700': item.category === 'UNKNOWN'
                        }"
                      >
                        {{ formatCategoryLabel(item.category) }}
                      </span>
                    </td>
                    <td class="font-sans text-xs">
                      <div class="text-slate-700 dark:text-slate-300">{{ item.planName }}</div>
                      <div class="text-emerald-600 dark:text-emerald-400 font-mono font-semibold">₹{{ item.pricePaise / 100 }}</div>
                    </td>
                    <td class="font-sans text-xs text-slate-500 dark:text-slate-400">
                      {{ item.customer?.accountOwner || 'Admin Desk' }}
                    </td>
                    <td class="sticky-action text-right pr-4">
                      <div class="flex items-center justify-end gap-1.5 font-sans">
                        <button
                          (click)="createDirectRecharge(item)"
                          class="btn btn-xs btn-primary font-medium"
                          title="Create direct OTA recharge order"
                        >
                          ⚡ Recharge
                        </button>
                        <button
                          (click)="openWhatsAppModal(item)"
                          class="btn btn-xs btn-outline font-medium"
                          title="Share polite renewal notice on WhatsApp"
                        >
                          💬 Reminder
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Professional WhatsApp Click-to-Chat Modal -->
      <dialog id="whatsappModal" class="modal" [ngClass]="{ 'modal-open': isWhatsAppModalOpen() }">
        <div class="modal-box max-w-lg text-xs shadow-2xl p-6">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-emerald-500">💬</span> Send WhatsApp Renewal Notice
            </h3>
            <button (click)="isWhatsAppModalOpen.set(false)" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm">✕</button>
          </div>
          <p class="text-slate-500 dark:text-slate-400 mt-2">
            Opens official WhatsApp Click-to-Chat with pre-composed professional customer notice.
          </p>

          @if (whatsappPayload(); as p) {
            <div class="space-y-3 mt-4">
              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Customer WhatsApp Number (E.164)</label>
                <input type="text" [value]="p.phoneNumber" disabled class="input input-sm font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-slate-100 dark:bg-slate-800" />
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Editable Message Preview</label>
                <textarea
                  [(ngModel)]="p.messageText"
                  rows="6"
                  class="textarea text-xs"
                ></textarea>
              </div>

              <div class="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 font-mono">
                Official URI scheme: <code class="text-indigo-600 dark:text-indigo-400">https://wa.me/{{ p.phoneNumber }}?text=...</code>
              </div>
            </div>

            <div class="modal-action">
              <button (click)="isWhatsAppModalOpen.set(false)" class="btn btn-ghost btn-sm">Cancel</button>
              <button (click)="launchWhatsApp(p)" class="btn btn-success btn-sm font-medium">
                Open in WhatsApp
              </button>
            </div>
          }
        </div>
      </dialog>

      <!-- Automated WhatsApp Campaign Modal Dialog -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isCampaignModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-xl text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-success">⚡</span> Automated WhatsApp Renewal Campaign
            </h3>
            <button (click)="isCampaignModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <p class="text-xs text-base-content/60 mt-2">
            Dispatches automated hands-free WhatsApp renewal alerts to fleet owners whose subscriptions expire within 15 days or are already overdue.
          </p>

          <!-- Campaign Audience Overview -->
          @if (summary(); as s) {
            <div class="grid grid-cols-4 gap-2 my-4 text-center font-mono text-xs">
              <div class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                <span class="text-[10px] text-rose-500 font-sans block">Overdue</span>
                <span class="text-lg font-bold text-rose-500">{{ s.expired }}</span>
              </div>
              <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <span class="text-[10px] text-amber-500 font-sans block">Today</span>
                <span class="text-lg font-bold text-amber-500">{{ s.today }}</span>
              </div>
              <div class="p-2.5 rounded-xl bg-warning/10 border border-warning/20">
                <span class="text-[10px] text-warning font-sans block">1–7 Days</span>
                <span class="text-lg font-bold text-warning">{{ s.within7Days }}</span>
              </div>
              <div class="p-2.5 rounded-xl bg-info/10 border border-info/20">
                <span class="text-[10px] text-info font-sans block">8–15 Days</span>
                <span class="text-lg font-bold text-info">{{ s.within15Days }}</span>
              </div>
            </div>
          }

          <!-- Gateway Driver Settings -->
          <div class="space-y-3 font-sans text-xs bg-base-200/50 p-3 rounded-xl border border-base-300">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-semibold mb-1 text-base-content/80">WhatsApp Provider Gateway</label>
                <select [(ngModel)]="campaignConfig.provider" class="select select-bordered select-sm w-full bg-base-100 text-xs">
                  <option value="SIMULATION">Carrier Simulation (Sandbox Live)</option>
                  <option value="TWILIO">Twilio WhatsApp Business API</option>
                  <option value="AISENSY">Aisensy Official Gateway</option>
                  <option value="GUPSHUP">Gupshup Enterprise Messaging</option>
                </select>
              </div>

              <div>
                <label class="block font-semibold mb-1 text-base-content/80">Cooldown Avoidance Window</label>
                <select [(ngModel)]="campaignConfig.cooldownHours" class="select select-bordered select-sm w-full bg-base-100 text-xs">
                  <option [value]="24">24 Hours (Skip if alerted today)</option>
                  <option [value]="48">48 Hours</option>
                  <option [value]="72">72 Hours</option>
                </select>
              </div>
            </div>

            @if (campaignConfig.provider !== 'SIMULATION') {
              <div>
                <label class="block font-semibold mb-1 text-base-content/80">Provider API Auth Key / Token</label>
                <input
                  type="password"
                  [(ngModel)]="campaignConfig.apiKey"
                  placeholder="Enter API Secret Token..."
                  class="input input-bordered input-sm w-full bg-base-100 font-mono text-xs"
                />
              </div>
            }
          </div>

          <!-- Campaign Live Results Log -->
          @if (campaignResult(); as res) {
            <div class="mt-4 p-3 rounded-xl border border-success/30 bg-success/10 space-y-2">
              <div class="flex items-center justify-between text-xs font-mono">
                <span class="font-bold text-success flex items-center gap-1.5">
                  <span>✓</span> Campaign Completed
                </span>
                <span class="text-base-content/70">
                  {{ res.deliveredCount }} Delivered · {{ res.skippedCooldown }} Skipped (Cooldown)
                </span>
              </div>

              <div class="max-h-36 overflow-y-auto divide-y divide-base-300 text-[11px] font-mono">
                @for (item of res.items; track item.logId) {
                  <div class="py-1 flex items-center justify-between">
                    <span class="font-semibold text-primary">{{ item.vehicleRegistration }} ({{ item.customerName }})</span>
                    <span class="badge badge-xs badge-success">{{ item.status }}</span>
                  </div>
                }
              </div>
            </div>
          }

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="isCampaignModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs text-base-content/70">Close</button>
            <button
              [disabled]="isExecutingCampaign()"
              (click)="executeAutomatedCampaign()"
              class="btn btn-success btn-sm text-xs font-semibold shadow-md shadow-success/20 text-white"
            >
              @if (isExecutingCampaign()) {
                <span class="loading loading-spinner loading-xs"></span>
              }
              Dispatch Campaign Now ⚡
            </button>
          </div>
        </div>
      </dialog>
    </div>
  `,
})
export class ExpiryComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  loading = signal<boolean>(true);
  summary = signal<any>(null);
  items = signal<any[]>([]);

  activeCategory = 'WITHIN_7_DAYS';
  searchQuery = '';

  isWhatsAppModalOpen = signal<boolean>(false);
  whatsappPayload = signal<any>(null);

  ngOnInit() {
    this.loadExpiryData();
  }

  loadExpiryData() {
    this.loading.set(true);
    this.api
      .get<any>('expiry/center', {
        category: this.activeCategory,
        search: this.searchQuery,
      })
      .subscribe({
        next: (data) => {
          this.summary.set(data.summary);
          this.items.set(data.items || []);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  selectCategory(category: string) {
    this.activeCategory = category;
    this.loadExpiryData();
  }

  formatCategoryLabel(cat: string): string {
    switch (cat) {
      case 'WITHIN_7_DAYS': return '1–7 Days';
      case 'WITHIN_15_DAYS': return '8–15 Days';
      case 'TODAY': return 'Today';
      case 'EXPIRED': return 'Expired';
      case 'ACTIVE_BEYOND': return 'Active Beyond';
      default: return cat;
    }
  }

  getDaysRemainingBadge(item: any): { label: string; badgeClass: string } | null {
    if (!item.validityExpiry) return null;
    const expiry = new Date(item.validityExpiry).getTime();
    const now = Date.now();
    const diffDays = Math.round((expiry - now) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { label: `${Math.abs(diffDays)}d overdue`, badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800' };
    } else if (diffDays === 0) {
      return { label: 'Expires today', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800' };
    } else if (diffDays <= 7) {
      return { label: `${diffDays}d left`, badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800' };
    } else {
      return { label: `${diffDays}d left`, badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-800' };
    }
  }

  createDirectRecharge(item: any) {
    if (!item.deviceId) {
      this.toast.error('Device ID not found for this subscription');
      return;
    }

    this.api.post<any>('payments/recharge-orders', { deviceId: item.deviceId }).subscribe({
      next: (order) => {
        this.toast.success(`Created recharge order ${order.orderNumber}. Awaiting OTA provider activation.`);
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to create recharge order');
      },
    });
  }

  openWhatsAppModal(item: any) {
    const rawPhone = item.customer?.whatsappNumber || item.customer?.phone || '9876543210';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const intlPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const vehiclePlate = item.vehicle?.registrationNumber || 'vehicle fleet';
    const cleanMsg = `Dear Customer,\n\nThis is a renewal reminder regarding your AIS-140 GPS telematics subscription for vehicle ${vehiclePlate}.\n\nCurrent plan validity expires on ${item.expiryFormatted}.\nTo ensure continuous vehicle tracking and uninterrupted server compliance, please confirm your recharge renewal.\n\nThank you,\nFleetCommand Operations Team`;

    this.whatsappPayload.set({
      phoneNumber: intlPhone,
      messageText: cleanMsg,
      subscriptionId: item.subscriptionId,
      customerId: item.customer?.id,
    });
    this.isWhatsAppModalOpen.set(true);
  }

  launchWhatsApp(payload: any) {
    const encoded = encodeURIComponent(payload.messageText);
    const url = `https://wa.me/${payload.phoneNumber}?text=${encoded}`;
    window.open(url, '_blank');

    if (payload.customerId) {
      this.api
        .post(`customers/${payload.customerId}/timeline`, {
          title: 'WhatsApp Renewal Reminder Sent',
          description: `Dispatched professional renewal reminder for SIM ${payload.phoneNumber}`,
        })
        .subscribe();
    }

    this.toast.success('Dispatched WhatsApp reminder');
    this.isWhatsAppModalOpen.set(false);
  }

  // --- Automated Hands-Free Campaign State & Execution ---
  isCampaignModalOpen = signal<boolean>(false);
  isExecutingCampaign = signal<boolean>(false);
  campaignResult = signal<any>(null);

  campaignConfig = {
    provider: 'SIMULATION',
    cooldownHours: 24,
    apiKey: '',
  };

  openAutomatedCampaignModal() {
    this.campaignResult.set(null);
    this.isCampaignModalOpen.set(true);
  }

  executeAutomatedCampaign() {
    this.isExecutingCampaign.set(true);
    this.api
      .post<any>('expiry/whatsapp-automated-campaign', this.campaignConfig)
      .subscribe({
        next: (res) => {
          this.isExecutingCampaign.set(false);
          this.campaignResult.set(res);
          this.toast.success(
            `Automated campaign completed! ${res.deliveredCount} reminders delivered (${res.skippedCooldown} skipped due to 24h cooldown).`
          );
          this.loadExpiryData();
        },
        error: (err) => {
          this.isExecutingCampaign.set(false);
          this.toast.error(err?.error?.message || 'Campaign execution failed');
        },
      });
  }
}

