import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-recharge-orders',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6 font-sans">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            eSIM Recharge Orders & OTA Activation
            <span class="px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-800/60">{{ orders().length }} orders</span>
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Decoupled telecom fulfillment tracking: Payment collection alone does not extend validity until confirmed provider OTA activation</p>
        </div>

        <div class="flex items-center gap-2">
          <button (click)="loadOrders()" class="btn btn-outline text-xs">
            🔄 Refresh Orders
          </button>
        </div>
      </div>

      <!-- Search & Filters -->
      <div class="bg-white dark:bg-[#111827] p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-3">
        <div class="flex-1 min-w-[240px]">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (keyup.enter)="loadOrders()"
            placeholder="Search Order #, Device IMEI, or SIM..."
            class="input input-sm"
          />
        </div>

        <select [(ngModel)]="selectedStatus" (change)="loadOrders()" class="select select-sm w-auto">
          <option value="">All Activation Statuses</option>
          <option value="PENDING_PROVIDER">Pending Provider (Awaiting OTA)</option>
          <option value="SUCCESSFUL">Successful (Activated)</option>
          <option value="FAILED">Failed (Requires Retry)</option>
          <option value="REQUESTED">Requested</option>
        </select>

        <button (click)="loadOrders()" class="btn btn-primary btn-sm">Filter</button>
        <button (click)="resetFilters()" class="btn btn-ghost btn-sm text-slate-500">Reset</button>
      </div>

      <!-- Orders Table with Contained Horizontal Scroll & Seamless Sticky Actions -->
      <div class="table-container relative overflow-hidden">
        <div class="overflow-x-auto max-h-[650px] w-full">
          <table class="table min-w-[950px]">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Device IMEI</th>
                <th>Plan Name</th>
                <th>Provider</th>
                <th>Amount (INR)</th>
                <th>Payment Status</th>
                <th>Activation Status</th>
                <th>Provider Transaction / Error</th>
                <th>Current Expiry</th>
                <th class="sticky-action text-right pr-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr>
                  <td colspan="10" class="text-center py-12">
                    <span class="loading loading-spinner text-indigo-600"></span>
                  </td>
                </tr>
              } @else if (orders().length === 0) {
                <tr>
                  <td colspan="10" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                    No recharge orders found matching criteria.
                  </td>
                </tr>
              } @else {
                @for (o of orders(); track o.id) {
                  <tr class="group font-mono text-[11px]">
                    <td class="font-bold text-indigo-600 dark:text-indigo-400 select-all">{{ o.orderNumber }}</td>
                    <td class="text-slate-700 dark:text-slate-300">{{ o.device?.imei }}</td>
                    <td class="font-sans text-xs text-slate-900 dark:text-slate-100 font-medium">{{ o.plan?.planName }}</td>
                    <td class="font-sans text-xs text-slate-500 dark:text-slate-400">{{ o.plan?.provider?.name }}</td>
                    <td class="text-emerald-600 dark:text-emerald-400 font-bold">₹{{ o.amountInr | number:'1.2-2' }}</td>
                    <td>
                      @if (o.paymentReceiptId) {
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/50">Paid</span>
                      } @else {
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-medium bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">Advance / Bill</span>
                      }
                    </td>
                    <td>
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border"
                        [ngClass]="{
                          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/50': o.orderStatus === 'SUCCESSFUL',
                          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50': o.orderStatus === 'PENDING_PROVIDER',
                          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/50': o.orderStatus === 'FAILED',
                          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700': o.orderStatus === 'REQUESTED'
                        }"
                      >
                        {{ o.orderStatus }}
                      </span>
                    </td>
                    <td class="text-slate-700 dark:text-slate-300">
                      @if (o.orderStatus === 'FAILED') {
                        <span class="text-rose-600 dark:text-rose-400 font-sans text-[11px]">Failed: {{ o.failureReason || 'Provider Timeout' }}</span>
                      } @else {
                        <span>{{ o.providerTransactionRef || 'Awaiting Provider OTA' }}</span>
                      }
                    </td>
                    <td class="text-slate-500 dark:text-slate-400 font-sans">
                      {{ o.subscription?.validityExpiry | date:'mediumDate' }}
                    </td>
                    <td class="sticky-action text-right pr-4">
                      <div class="flex items-center justify-end gap-1 font-sans">
                        @if (o.orderStatus === 'FAILED') {
                          <button
                            (click)="activateOrder(o.id, false)"
                            class="btn btn-xs btn-warning font-semibold"
                            title="Retry OTA Activation"
                          >
                            🔄 Retry OTA
                          </button>
                        } @else if (o.orderStatus !== 'SUCCESSFUL') {
                          <button
                            (click)="activateOrder(o.id, false)"
                            class="btn btn-xs btn-primary font-semibold"
                            title="Trigger Telecom OTA Activation"
                          >
                            Activate OTA
                          </button>
                          <button
                            (click)="activateOrder(o.id, true)"
                            class="btn btn-xs btn-ghost text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Simulate Provider Timeout/Failure"
                          >
                            Fail Test
                          </button>
                        } @else {
                          <span class="text-xs text-emerald-600 dark:text-emerald-400 font-bold">✓ Active</span>
                        }
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class RechargeOrdersComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  orders = signal<any[]>([]);
  searchQuery = '';
  selectedStatus = '';
  loading = signal<boolean>(false);

  ngOnInit() {
    this.loadOrders();
  }

  loadOrders() {
    this.loading.set(true);
    this.api
      .get<any>('payments/recharge-orders', {
        search: this.searchQuery,
        status: this.selectedStatus,
      })
      .subscribe({
        next: (res) => {
          this.orders.set(res.items || []);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  resetFilters() {
    this.searchQuery = '';
    this.selectedStatus = '';
    this.loadOrders();
  }

  activateOrder(orderId: string, simulateFailure = false) {
    this.api
      .post<any>(`payments/recharge-orders/${orderId}/activate`, { simulateFailure })
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.toast.success(res.message);
          } else {
            this.toast.error(res.message);
          }
          this.loadOrders();
        },
      });
  }
}
