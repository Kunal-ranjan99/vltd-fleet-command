import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { QrCodeUtil } from '../../core/utils/qr.util';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6 font-sans">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            Payments Ledger & Cashbook
            <span class="px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60">INR (₹)</span>
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Record payments, issue printable receipts, and manage decoupled recharge and service allocations</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button (click)="openUpiModal()" class="btn btn-primary text-xs font-semibold shadow-md shadow-primary/20">
            ⚡ Instant Bharat UPI QR
          </button>
          <button (click)="openCreateReceiptModal()" class="btn btn-outline text-xs font-semibold">
            + Record Manual Receipt
          </button>
        </div>
      </div>

      <!-- Receipts Table with Contained Horizontal Scroll & Seamless Sticky Actions -->
      <div class="table-container relative overflow-hidden">
        <div class="overflow-x-auto max-h-[650px] w-full">
          <table class="table min-w-[850px]">
            <thead>
              <tr>
                <th>Receipt #</th>
                <th>Customer</th>
                <th>Amount (INR)</th>
                <th>Payment Method</th>
                <th>Reference / UTR</th>
                <th>Status</th>
                <th>Payment Date</th>
                <th class="sticky-action text-right pr-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              @if (receipts().length === 0) {
                <tr>
                  <td colspan="8" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                    No payment receipts recorded yet.
                  </td>
                </tr>
              } @else {
                @for (r of receipts(); track r.id) {
                  <tr class="group font-mono text-[11px]">
                    <td class="font-bold text-indigo-600 dark:text-indigo-400 select-all">{{ r.receiptNumber }}</td>
                    <td class="font-sans font-medium text-slate-900 dark:text-slate-100 text-xs">
                      {{ r.customer?.companyName || r.customer?.primaryContactName }}
                    </td>
                    <td class="font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                      ₹{{ r.amountInr | number:'1.2-2' }}
                    </td>
                    <td>
                      <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-sans font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">{{ r.paymentMethod }}</span>
                    </td>
                    <td class="text-slate-700 dark:text-slate-300 font-mono">{{ r.referenceNumber || '-' }}</td>
                    <td>
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border"
                        [ngClass]="{
                          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/50': r.status === 'POSTED',
                          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/50': r.status === 'REVERSED',
                          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50': r.status === 'DRAFT'
                        }"
                      >
                        {{ r.status }}
                      </span>
                    </td>
                    <td class="font-sans text-xs text-slate-500 dark:text-slate-400">{{ r.paymentDate | date:'mediumDate' }}</td>
                    <td class="sticky-action text-right pr-4">
                      <div class="flex items-center justify-end gap-1.5 font-sans">
                        <button (click)="printReceipt(r)" class="btn btn-ghost btn-xs" title="Print Receipt">
                          🖨️
                        </button>
                        @if (r.status === 'POSTED') {
                          <button (click)="openReversalModal(r)" class="btn btn-ghost btn-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30" title="Reverse / Refund">
                            ↩ Reverse
                          </button>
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

      <!-- Record Payment Modal -->
      <dialog id="paymentModal" class="modal" [ngClass]="{ 'modal-open': isPaymentModalOpen() }">
        <div class="modal-box max-w-lg shadow-2xl p-6">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-emerald-600 dark:text-emerald-400">💳</span> Record Payment Receipt
            </h3>
            <button (click)="isPaymentModalOpen.set(false)" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm">✕</button>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Record customer funds directly into accounting ledger. Payment collection is decoupled from telecom validity extension.
          </p>

          <div class="space-y-3.5 mt-4 text-xs font-sans">
            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Customer Account *</label>
              <select
                [(ngModel)]="newReceipt.customerId"
                (change)="onCustomerChange()"
                class="select select-sm w-full"
              >
                <option value="">-- Choose Customer --</option>
                @for (c of customers(); track c.id) {
                  <option [value]="c.id">{{ c.companyName || c.primaryContactName }} ({{ c.phone }})</option>
                }
              </select>
            </div>

            <!-- Customer Device Allocation Dropdown -->
            @if (customerDevices().length > 0) {
              <div>
                <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Allocate to Device / Vehicle (Optional)</label>
                <select
                  [(ngModel)]="newReceipt.allocatedDeviceId"
                  class="select select-sm w-full font-mono"
                >
                  <option value="">General Account Credit (Unallocated)</option>
                  @for (dev of customerDevices(); track dev.id) {
                    <option [value]="dev.id">
                      {{ dev.vehiclePlate || 'No Plate' }} · IMEI: {{ dev.imei }} ({{ dev.oemName }})
                    </option>
                  }
                </select>
              </div>
            }

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Amount (₹ INR) *</label>
                <input
                  type="number"
                  min="1"
                  [(ngModel)]="newReceipt.amountInr"
                  class="input input-sm font-mono text-emerald-600 dark:text-emerald-400 font-bold"
                />
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Payment Date *</label>
                <input
                  type="date"
                  [(ngModel)]="newReceipt.paymentDate"
                  class="input input-sm font-mono"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Payment Method *</label>
                <select [(ngModel)]="newReceipt.paymentMethod" class="select select-sm w-full">
                  <option value="UPI">UPI / QR Code</option>
                  <option value="BANK_TRANSFER">NEFT / RTGS / IMPS</option>
                  <option value="CASH">Cash Collection</option>
                  <option value="CHEQUE">Bank Cheque</option>
                </select>
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Revenue Category *</label>
                <select [(ngModel)]="newReceipt.category" class="select select-sm w-full">
                  <option value="RECHARGE">eSIM Telecom Recharge</option>
                  <option value="SERVICE">Hardware Installation / AMC / Ticket</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Bank Reference / UTR Number</label>
              <input
                type="text"
                [(ngModel)]="newReceipt.referenceNumber"
                placeholder="Leave blank if not available yet (e.g. 402918239012)"
                class="input input-sm font-mono"
              />
            </div>

            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Receipt Notes / Remarks</label>
              <textarea
                [(ngModel)]="newReceipt.notes"
                rows="2"
                placeholder="e.g. Received via PhonePe QR at Kundli branch, annual AIS-140 renewal advance"
                class="textarea text-xs"
              ></textarea>
            </div>

            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
              ℹ️ <strong class="text-slate-800 dark:text-slate-200">Decoupled Architecture:</strong> Booking this payment credits the customer ledger. Telecom validity is extended independently through OTA provider activation in Recharge Orders.
            </div>
          </div>

          <div class="modal-action">
            <button (click)="isPaymentModalOpen.set(false)" class="btn btn-ghost btn-sm">Cancel</button>
            <button
              [disabled]="!newReceipt.customerId || !newReceipt.amountInr || newReceipt.amountInr <= 0"
              (click)="saveReceipt()"
              class="btn btn-primary btn-sm font-semibold"
            >
              Post Payment Receipt
            </button>
          </div>
        </div>
      </dialog>

      <!-- Reversal Modal -->
      <dialog id="reversalModal" class="modal" [ngClass]="{ 'modal-open': isReversalModalOpen() }">
        <div class="modal-box max-w-md shadow-2xl p-6">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2 font-mono">
              <span>↩</span> Reverse Payment Receipt
            </h3>
            <button (click)="isReversalModalOpen.set(false)" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm">✕</button>
          </div>
          <p class="text-slate-600 dark:text-slate-400 mt-2">
            Reversing receipt <strong class="text-indigo-600 dark:text-indigo-400 font-mono">{{ selectedReceipt()?.receiptNumber }}</strong> updates customer balance and logs an audit record.
          </p>

          <div class="mt-4 space-y-3">
            <div>
              <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1">Mandatory Reversal Reason *</label>
              <textarea
                [(ngModel)]="reversalReason"
                rows="3"
                class="textarea text-xs"
                placeholder="e.g. Customer bank chargeback, accidental double entry, wrong amount credited"
              ></textarea>
            </div>
          </div>

          <div class="modal-action">
            <button (click)="isReversalModalOpen.set(false)" class="btn btn-ghost btn-sm">Cancel</button>
            <button
              [disabled]="!reversalReason.trim()"
              (click)="confirmReversal()"
              class="btn btn-danger btn-sm font-semibold"
            >
              Confirm Reversal
            </button>
          </div>
        </div>
      </dialog>

      <!-- Dynamic Bharat UPI QR & Instant Payment Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isUpiModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-md text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-primary">⚡</span> Bharat UPI Dynamic QR Code
            </h3>
            <button (click)="isUpiModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <div class="space-y-4 mt-3">
            @if (!upiData()) {
              <!-- Step 1: Input details -->
              <div class="space-y-3 font-sans text-xs">
                <div>
                  <label class="block font-semibold mb-1">Customer / Fleet Owner *</label>
                  <select [(ngModel)]="upiForm.customerId" (change)="onUpiCustomerChange()" class="select select-bordered select-sm w-full bg-base-200/50 text-xs">
                    <option value="">Select Customer...</option>
                    @for (c of customers(); track c.id) {
                      <option [value]="c.id">{{ c.companyName || c.primaryContactName }} ({{ c.phone }})</option>
                    }
                  </select>
                </div>

                @if (customerDevices().length > 0) {
                  <div>
                    <label class="block font-semibold mb-1">Target Vehicle / Device (Optional)</label>
                    <select [(ngModel)]="upiForm.allocatedDeviceId" class="select select-bordered select-sm w-full bg-base-200/50 text-xs">
                      <option value="">All Account Balance / General Credit</option>
                      @for (d of customerDevices(); track d.id) {
                        <option [value]="d.id">{{ d.vehiclePlate || 'Vehicle' }} (IMEI: {{ d.imei }})</option>
                      }
                    </select>
                  </div>
                }

                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block font-semibold mb-1">Amount to Collect (INR) *</label>
                    <input type="number" [(ngModel)]="upiForm.amountInr" class="input input-bordered input-sm w-full font-mono font-bold text-primary" />
                  </div>
                  <div>
                    <label class="block font-semibold mb-1">Payment Reference Note</label>
                    <input type="text" [(ngModel)]="upiForm.note" placeholder="e.g. Annual Telemetry Renewal" class="input input-bordered input-sm w-full text-xs" />
                  </div>
                </div>

                <div class="pt-2">
                  <button
                    [disabled]="!upiForm.customerId || !upiForm.amountInr || isGeneratingUpi()"
                    (click)="generateUpiQr()"
                    class="btn btn-primary btn-sm w-full font-semibold shadow-md"
                  >
                    @if (isGeneratingUpi()) {
                      <span class="loading loading-spinner loading-xs"></span>
                    }
                    Generate Dynamic UPI QR Code →
                  </button>
                </div>
              </div>
            } @else {
              <!-- Step 2: Show QR Code & Live Payment Options -->
              <div class="space-y-4 text-center font-sans">
                <!-- QR Code Box -->
                <div class="p-4 bg-white rounded-2xl shadow-inner border border-base-300 inline-block mx-auto max-w-xs">
                  <div [innerHTML]="upiQrSvg()" class="flex justify-center items-center"></div>
                  <div class="mt-2 text-xs font-mono font-bold text-slate-800">
                    SCAN TO PAY ₹{{ upiData()?.amountInr | number:'1.2-2' }}
                  </div>
                  <div class="text-[10px] text-slate-500 font-mono">
                    {{ upiData()?.payeeVpa }}
                  </div>
                </div>

                <!-- Accepted UPI Apps Banner -->
                <div class="flex items-center justify-center gap-2 text-[10px] font-mono text-base-content/70">
                  <span class="badge badge-sm badge-outline">Google Pay</span>
                  <span class="badge badge-sm badge-outline">PhonePe</span>
                  <span class="badge badge-sm badge-outline">Paytm</span>
                  <span class="badge badge-sm badge-outline">BHIM UPI</span>
                </div>

                <!-- Simulation & Copy buttons -->
                <div class="space-y-2 pt-2 border-t border-base-300">
                  <button
                    [disabled]="isSimulatingPay()"
                    (click)="simulateUpiPayment()"
                    class="btn btn-success btn-sm w-full font-bold text-white shadow-md"
                  >
                    @if (isSimulatingPay()) {
                      <span class="loading loading-spinner loading-xs"></span>
                    }
                    ✓ Simulate Customer Scan & Pay (Auto-Capture)
                  </button>

                  <div class="flex gap-2">
                    <button (click)="copyUpiLink()" class="btn btn-outline btn-xs flex-1 font-mono">
                      📋 Copy UPI Link
                    </button>
                    <button (click)="upiData.set(null)" class="btn btn-ghost btn-xs text-base-content/60">
                      ← New QR
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      </dialog>
    </div>
  `,
})
export class PaymentsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  receipts = signal<any[]>([]);
  customers = signal<any[]>([]);
  customerDevices = signal<any[]>([]);

  isPaymentModalOpen = signal<boolean>(false);
  isReversalModalOpen = signal<boolean>(false);
  selectedReceipt = signal<any>(null);
  reversalReason = '';

  newReceipt = {
    customerId: '',
    allocatedDeviceId: '',
    amountInr: 1200,
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI',
    category: 'RECHARGE' as 'RECHARGE' | 'SERVICE',
    referenceNumber: '',
    notes: '',
  };

  ngOnInit() {
    this.loadReceipts();
    this.loadCustomers();
  }

  loadReceipts() {
    this.api.get<any>('payments/receipts').subscribe((res) => {
      this.receipts.set(res.items || []);
    });
  }

  loadCustomers() {
    this.api.get<any>('customers', { limit: 100 }).subscribe((res) => {
      this.customers.set(res.items || []);
    });
  }

  onCustomerChange() {
    this.customerDevices.set([]);
    this.newReceipt.allocatedDeviceId = '';

    if (this.newReceipt.customerId) {
      this.api.get<any>(`customers/${this.newReceipt.customerId}`).subscribe((profile) => {
        if (profile?.deviceAssignments) {
          const devs = profile.deviceAssignments.map((a: any) => ({
            id: a.device?.id,
            imei: a.device?.imei,
            oemName: a.device?.oem?.name || 'Device',
            vehiclePlate: a.vehicle?.registrationNumber || '',
          }));
          this.customerDevices.set(devs);
        }
      });
    }
  }

  openCreateReceiptModal() {
    this.newReceipt = {
      customerId: '',
      allocatedDeviceId: '',
      amountInr: 1200,
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'UPI',
      category: 'RECHARGE',
      referenceNumber: '',
      notes: '',
    };
    this.customerDevices.set([]);
    this.isPaymentModalOpen.set(true);
  }

  saveReceipt() {
    if (!this.newReceipt.customerId) {
      this.toast.error('Please select a customer account');
      return;
    }
    if (!this.newReceipt.amountInr || this.newReceipt.amountInr <= 0) {
      this.toast.error('Please enter a valid payment amount');
      return;
    }

    this.api.post('payments/receipts', this.newReceipt).subscribe({
      next: () => {
        this.toast.success('Payment receipt posted to ledger successfully');
        this.isPaymentModalOpen.set(false);
        this.loadReceipts();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to post payment receipt');
      },
    });
  }

  openReversalModal(receipt: any) {
    this.selectedReceipt.set(receipt);
    this.reversalReason = '';
    this.isReversalModalOpen.set(true);
  }

  confirmReversal() {
    if (!this.reversalReason.trim()) {
      this.toast.error('Reversal reason is mandatory');
      return;
    }

    const receipt = this.selectedReceipt();
    this.api
      .post(`payments/receipts/${receipt.id}/reverse`, { reason: this.reversalReason })
      .subscribe({
        next: () => {
          this.toast.success(`Receipt ${receipt.receiptNumber} successfully reversed`);
          this.isReversalModalOpen.set(false);
          this.loadReceipts();
        },
      });
  }

  printReceipt(receipt: any) {
    const printWindow = window.open('', '_blank', 'width=700,height=800');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>Receipt - ${receipt.receiptNumber}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 30px; color: #1e293b; }
            .header { border-bottom: 2px solid #0f172a; padding-bottom: 15px; margin-bottom: 20px; }
            .badge { background: #e2e8f0; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; }
            .total { font-size: 24px; font-weight: bold; color: #0f172a; margin-top: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { text-align: left; padding: 8px; border-bottom: 1px solid #cbd5e1; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>FLEETCOMMAND TELEMATICS</h2>
            <p style="margin: 0; font-size: 13px; color: #64748b;">Official AIS-140 Device Service & eSIM Cash Receipt</p>
          </div>
          <div>
            <p><strong>Receipt Number:</strong> ${receipt.receiptNumber}</p>
            <p><strong>Date:</strong> ${new Date(receipt.paymentDate).toLocaleDateString()}</p>
            <p><strong>Customer:</strong> ${receipt.customer?.companyName || receipt.customer?.primaryContactName}</p>
            <p><strong>Payment Mode:</strong> ${receipt.paymentMethod} ${receipt.referenceNumber ? '(' + receipt.referenceNumber + ')' : ''}</p>
          </div>
          <table>
            <thead>
              <tr><th>Description</th><th style="text-align: right;">Amount</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>Telematics & eSIM Service Receipt (${receipt.category || 'General'})</td>
                <td style="text-align: right;">₹${receipt.amountInr.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
          <div class="total" style="text-align: right;">Total Paid: ₹${receipt.amountInr.toFixed(2)}</div>
          <p style="margin-top: 40px; font-size: 11px; color: #94a3b8; text-align: center;">Computer generated receipt · Valid without physical signature</p>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  }

  // --- Dynamic Bharat UPI QR & Instant Payment Logic ---
  isUpiModalOpen = signal<boolean>(false);
  upiData = signal<any>(null);
  upiQrSvg = signal<string>('');
  isGeneratingUpi = signal<boolean>(false);
  isSimulatingPay = signal<boolean>(false);

  upiForm = {
    customerId: '',
    allocatedDeviceId: '',
    amountInr: 1499,
    note: '',
  };

  openUpiModal() {
    this.upiData.set(null);
    this.upiQrSvg.set('');
    this.upiForm = {
      customerId: this.customers()[0]?.id || '',
      allocatedDeviceId: '',
      amountInr: 1499,
      note: 'Annual VLTD Telemetry Renewal',
    };
    if (this.upiForm.customerId) {
      this.onUpiCustomerChange();
    }
    this.isUpiModalOpen.set(true);
  }

  onUpiCustomerChange() {
    this.customerDevices.set([]);
    this.upiForm.allocatedDeviceId = '';

    if (this.upiForm.customerId) {
      this.api.get<any>(`customers/${this.upiForm.customerId}`).subscribe((profile) => {
        if (profile?.deviceAssignments) {
          const devs = profile.deviceAssignments.map((a: any) => ({
            id: a.device?.id,
            imei: a.device?.imei,
            oemName: a.device?.oem?.name || 'Device',
            vehiclePlate: a.vehicle?.registrationNumber || '',
          }));
          this.customerDevices.set(devs);
          if (devs.length > 0) {
            this.upiForm.allocatedDeviceId = devs[0].id;
          }
        }
      });
    }
  }

  generateUpiQr() {
    if (!this.upiForm.customerId || !this.upiForm.amountInr) return;
    this.isGeneratingUpi.set(true);

    const payload = {
      customerId: this.upiForm.customerId,
      deviceId: this.upiForm.allocatedDeviceId || undefined,
      amountInr: Number(this.upiForm.amountInr),
      note: this.upiForm.note,
    };

    this.api.post<any>('payments/upi-qr', payload).subscribe({
      next: (res) => {
        this.isGeneratingUpi.set(false);
        this.upiData.set(res);
        const svg = QrCodeUtil.generateSvg(res.upiString, 210, '#0f172a', '#ffffff');
        this.upiQrSvg.set(svg);
        this.toast.success('Bharat UPI Dynamic QR Generated!');
      },
      error: (err) => {
        this.isGeneratingUpi.set(false);
        this.toast.error(err?.error?.message || 'Failed to generate UPI QR code');
      },
    });
  }

  simulateUpiPayment() {
    const data = this.upiData();
    if (!data) return;

    this.isSimulatingPay.set(true);
    const mockPaymentId = `pay_upi_${Date.now()}`;
    const mockOrderId = `order_${Date.now().toString(36)}`;

    const payload = {
      razorpayOrderId: mockOrderId,
      razorpayPaymentId: mockPaymentId,
      customerId: data.customer.id,
      amountInr: data.amountInr,
      deviceId: this.upiForm.allocatedDeviceId || undefined,
      category: 'RECHARGE',
    };

    this.api.post<any>('payments/razorpay/verify-payment', payload).subscribe({
      next: (res) => {
        this.isSimulatingPay.set(false);
        this.isUpiModalOpen.set(false);
        this.toast.success(`Payment ₹${data.amountInr} captured successfully via UPI! (Ref: ${mockPaymentId})`);
        this.loadReceipts();
      },
      error: (err) => {
        this.isSimulatingPay.set(false);
        this.toast.error(err?.error?.message || 'Payment simulation failed');
      },
    });
  }

  copyUpiLink() {
    const data = this.upiData();
    if (data?.upiString) {
      navigator.clipboard.writeText(data.upiString);
      this.toast.info('UPI Payment URI copied to clipboard!');
    }
  }
}

