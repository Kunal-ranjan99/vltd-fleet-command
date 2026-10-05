import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="space-y-6 max-w-full overflow-hidden">
      <!-- Page Header with Quick Actions -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-base-300">
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-xl sm:text-2xl font-extrabold tracking-tight text-base-content font-mono">
              Mission Control Dashboard
            </h2>
            <span class="badge badge-sm badge-primary badge-outline font-mono">Asia/Kolkata</span>
          </div>
          <p class="text-xs text-base-content/60 mt-1">Real-time overview of fleet inventory, compliance whitelisting, live telemetry stream, and financial ledgers</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <a
            routerLink="/whitelisting"
            class="btn btn-primary btn-sm text-xs font-bold shadow-md hover:scale-105 transition-all"
          >
            <span>+</span> Whitelist Device
          </a>
          <a
            routerLink="/payments"
            class="btn btn-outline btn-sm text-xs font-semibold hover:btn-primary"
          >
            <span>💳</span> Record Payment
          </a>
          <button
            (click)="loadMetrics()"
            class="btn btn-outline btn-sm text-xs hover:btn-primary"
            title="Refresh metrics"
          >
            🔄
          </button>
        </div>
      </div>

      <!-- KPI Metrics Grid -->
      @if (metrics(); as m) {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <!-- Card 1: Total & Whitelisted Fleet -->
          <div class="glass-panel glass-panel-hover rounded-2xl p-5 border-t-4 border-t-primary relative overflow-hidden">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-[11px] font-bold text-base-content/60 uppercase tracking-wider font-mono">Total Inventory</span>
                <div class="text-2xl sm:text-3xl font-black text-base-content font-mono mt-1 tracking-tight">{{ m.inventory.total }}</div>
              </div>
              <div class="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center text-lg shadow-sm">
                📦
              </div>
            </div>
            <div class="mt-4 pt-3 border-t border-base-300 flex items-center justify-between text-xs">
              <span class="text-primary font-mono font-semibold">{{ m.inventory.whitelisted }} whitelisted in Redis</span>
              <a routerLink="/inventory" class="text-base-content/60 hover:text-primary font-medium transition-colors">Manage →</a>
            </div>
          </div>

          <!-- Card 2: Live Telemetry Status -->
          <div class="glass-panel glass-panel-hover rounded-2xl p-5 border-t-4 border-t-success relative overflow-hidden">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-[11px] font-bold text-base-content/60 uppercase tracking-wider font-mono">Active Live Fleet</span>
                <div class="text-2xl sm:text-3xl font-black text-success font-mono mt-1 tracking-tight">{{ m.connectivity.online }}</div>
              </div>
              <div class="w-11 h-11 rounded-xl bg-success/10 border border-success/20 text-success flex items-center justify-center text-lg shadow-sm">
                🛰️
              </div>
            </div>
            <div class="mt-4 pt-3 border-t border-base-300 flex items-center justify-between text-xs">
              <span class="text-base-content/60 font-mono">{{ m.connectivity.stale }} stale · {{ m.connectivity.offline }} offline</span>
              <a routerLink="/tracker" class="text-success hover:underline font-medium transition-colors">Open Map →</a>
            </div>
          </div>

          <!-- Card 3: Renewals & Expiry Center -->
          <div class="glass-panel glass-panel-hover rounded-2xl p-5 border-t-4 border-t-warning relative overflow-hidden">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-[11px] font-bold text-base-content/60 uppercase tracking-wider font-mono">Renewals (≤15 Days)</span>
                <div class="text-2xl sm:text-3xl font-black text-warning font-mono mt-1 tracking-tight">{{ m.expiry.totalRenewalsDue }}</div>
              </div>
              <div class="w-11 h-11 rounded-xl bg-warning/10 border border-warning/20 text-warning flex items-center justify-center text-lg shadow-sm">
                ⏳
              </div>
            </div>
            <div class="mt-4 pt-3 border-t border-base-300 flex items-center justify-between text-xs">
              <span class="text-error font-mono font-semibold">{{ m.expiry.expired }} expired</span>
              <a routerLink="/expiry" class="text-warning hover:underline font-medium transition-colors">Reminders →</a>
            </div>
          </div>

          <!-- Card 4: Total Revenue & Collections -->
          <div class="glass-panel glass-panel-hover rounded-2xl p-5 border-t-4 border-t-secondary relative overflow-hidden">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-[11px] font-bold text-base-content/60 uppercase tracking-wider font-mono">Posted Collections</span>
                <div class="text-2xl sm:text-3xl font-black text-secondary font-mono mt-1 tracking-tight">₹{{ m.financials.totalCollectionsInr | number:'1.0-0' }}</div>
              </div>
              <div class="w-11 h-11 rounded-xl bg-secondary/10 border border-secondary/20 text-secondary flex items-center justify-center text-lg shadow-sm font-mono font-bold">
                ₹
              </div>
            </div>
            <div class="mt-4 pt-3 border-t border-base-300 flex items-center justify-between text-xs">
              <span class="text-base-content/60 font-mono">₹{{ m.financials.rechargeCollectionsInr | number:'1.0-0' }} recharges</span>
              <a routerLink="/payments" class="text-secondary hover:underline font-medium transition-colors">Ledger →</a>
            </div>
          </div>
        </div>

        <!-- Operational Secondary Row -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <!-- Whitelisting Compliance Status -->
          <div class="glass-panel rounded-2xl p-5 border border-base-300 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-extrabold text-base-content flex items-center gap-2 font-mono">
                <span>📋</span> Whitelist Admission & Review
              </h3>
              <a routerLink="/whitelisting" class="text-xs text-primary hover:underline font-medium">Manage</a>
            </div>

            <div class="space-y-3">
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Synchronized in Redis (SADD):</span>
                <span class="badge badge-sm badge-success font-mono font-bold">{{ m.inventory.whitelisted }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Pending Operations Review:</span>
                <span class="badge badge-sm badge-warning font-mono font-bold">{{ m.inventory.pendingReview }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Available in Warehouse:</span>
                <span class="badge badge-sm badge-neutral font-mono">{{ m.inventory.available }}</span>
              </div>
            </div>

            <div class="pt-3 border-t border-base-300 text-[11px] text-base-content/60 leading-relaxed font-mono">
              PostgreSQL authoritative projection reliably pushed to Redis set <code class="text-primary font-bold">vltd:active_imeis</code> via Transactional Outbox.
            </div>
          </div>

          <!-- eSIM Expiry Breakdown -->
          <div class="glass-panel rounded-2xl p-5 border border-base-300 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-extrabold text-base-content flex items-center gap-2 font-mono">
                <span>📶</span> eSIM Validity Breakdown
              </h3>
              <a routerLink="/expiry" class="text-xs text-primary hover:underline font-medium">View All</a>
            </div>

            <div class="space-y-3">
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Expired (AIS-140 Non-compliant):</span>
                <span class="badge badge-sm badge-error font-mono font-bold">{{ m.expiry.expired }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Expiring Today (IST Cutoff):</span>
                <span class="badge badge-sm badge-warning font-mono font-bold">{{ m.expiry.expiringToday }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Expiring within 7 Days:</span>
                <span class="badge badge-sm badge-warning badge-outline font-mono">{{ m.expiry.expiring7Days }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Expiring within 15 Days:</span>
                <span class="badge badge-sm badge-info font-mono">{{ m.expiry.expiring15Days }}</span>
              </div>
            </div>

            <div class="pt-3 border-t border-base-300 text-[11px] text-base-content/60 leading-relaxed font-mono">
              Expiry boundaries calculated in timezone <code class="text-warning font-bold">Asia/Kolkata</code>.
            </div>
          </div>

          <!-- Pending Actions & Tickets -->
          <div class="glass-panel rounded-2xl p-5 border border-base-300 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-extrabold text-base-content flex items-center gap-2 font-mono">
                <span>⚡</span> Operational Actions Required
              </h3>
              <a routerLink="/tickets" class="text-xs text-primary hover:underline font-medium">Tickets</a>
            </div>

            <div class="space-y-3">
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Failed Recharge Activations:</span>
                <span class="badge badge-sm badge-error font-mono font-bold">{{ m.operations.failedRechargeActivations }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Pending Provider Activations:</span>
                <span class="badge badge-sm badge-info font-mono font-bold">{{ m.operations.pendingRechargeActivations }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Due CRM Follow-ups:</span>
                <span class="badge badge-sm badge-neutral font-mono">{{ m.operations.dueFollowUps }}</span>
              </div>
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Open Service Tickets:</span>
                <span class="badge badge-sm badge-neutral font-mono">{{ m.operations.openTickets }}</span>
              </div>
            </div>

            <div class="pt-3 border-t border-base-300 text-[11px] text-base-content/60 leading-relaxed font-mono">
              Payments are recorded independently from provider OTA activation.
            </div>
          </div>
        </div>
      } @else {
        <!-- Skeleton Loading State -->
        <div class="space-y-6">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="skeleton h-32 w-full rounded-2xl"></div>
            <div class="skeleton h-32 w-full rounded-2xl"></div>
            <div class="skeleton h-32 w-full rounded-2xl"></div>
            <div class="skeleton h-32 w-full rounded-2xl"></div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div class="skeleton h-56 w-full rounded-2xl"></div>
            <div class="skeleton h-56 w-full rounded-2xl"></div>
            <div class="skeleton h-56 w-full rounded-2xl"></div>
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  metrics = signal<any>(null);

  ngOnInit() {
    this.loadMetrics();
  }

  loadMetrics() {
    this.api.get<any>('dashboard/metrics').subscribe({
      next: (data) => this.metrics.set(data),
      error: (err) => console.error('Failed to load metrics', err),
    });
  }
}
