import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Ais140CertificateModalComponent } from '../../shared/components/ais140-certificate-modal.component';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule, Ais140CertificateModalComponent],
  template: `
    <div class="space-y-4 font-sans">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            Device Inventory
            <span class="px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">{{ totalDevices() }} devices</span>
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Manage hardware lifecycle, stock movements, and customer mappings</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button (click)="openBulkModal()" class="btn btn-outline text-xs">
            📤 Bulk CSV Import
          </button>
          <button (click)="exportCsv()" class="btn btn-outline text-xs">
            📥 Export CSV
          </button>
          <button (click)="openCreateModal()" class="btn btn-primary text-xs font-semibold">
            + Inward Device
          </button>
        </div>
      </div>

      <!-- Filters & Search Bar -->
      <div class="bg-white dark:bg-[#111827] p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-3">
        <div class="flex-1 min-w-[220px]">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (keyup.enter)="loadDevices()"
            placeholder="Search IMEI, Serial, Customer, Vehicle..."
            class="input input-sm"
          />
        </div>

        <select [(ngModel)]="selectedStatus" (change)="loadDevices()" class="select select-sm w-auto">
          <option value="">All Statuses</option>
          <option value="AVAILABLE">Available (Stock)</option>
          <option value="RECEIVED">Received (Inward)</option>
          <option value="INSTALLED">Installed</option>
          <option value="FAULTY">Faulty</option>
          <option value="RETURNED">Returned</option>
        </select>

        <button (click)="loadDevices()" class="btn btn-primary btn-sm">
          Filter
        </button>
        <button (click)="resetFilters()" class="btn btn-ghost btn-sm text-slate-500">
          Reset
        </button>
      </div>

      <!-- Inventory Table with Contained Horizontal Scroll & Seamless Sticky Actions -->
      <div class="table-container relative overflow-hidden">
        <div class="overflow-x-auto max-h-[650px] w-full">
          <table class="table min-w-[900px]">
            <thead>
              <tr>
                <th>IMEI (15-digit)</th>
                <th>Serial Number</th>
                <th>OEM / Model</th>
                <th>Status</th>
                <th>Assigned Customer</th>
                <th>Vehicle Reg</th>
                <th>eSIM Provider & SIM</th>
                <th>Redis Whitelist</th>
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
              } @else if (devices().length === 0) {
                <tr>
                  <td colspan="9" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                    No devices found matching your criteria.
                  </td>
                </tr>
              } @else {
                @for (d of devices(); track d.id) {
                  <tr class="group font-mono text-[11px] transition-all" [ngClass]="{ 'bg-emerald-500/15 border-l-4 border-l-emerald-500': justUpdatedId() === d.id }">
                    <td class="font-bold text-indigo-600 dark:text-indigo-400 select-all">{{ d.imei }}</td>
                    <td class="text-slate-700 dark:text-slate-300">{{ d.serialNumber }}</td>
                    <td class="font-sans text-xs">
                      <div class="font-semibold text-slate-900 dark:text-slate-100">{{ d.oem?.name }}</div>
                      <div class="text-[10px] text-slate-500 dark:text-slate-400">{{ d.model?.modelName }}</div>
                    </td>
                    <td>
                      <select
                        [ngModel]="d.status"
                        (ngModelChange)="updateDeviceStatus(d, $event)"
                        class="select select-bordered select-xs text-[10px] font-sans font-semibold rounded-full border py-0 h-6 min-h-0 bg-base-100 cursor-pointer"
                        [ngClass]="{
                          'text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-400': d.status === 'INSTALLED',
                          'text-sky-700 border-sky-300 dark:bg-sky-950/60 dark:text-sky-400': d.status === 'AVAILABLE',
                          'text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-400': d.status === 'RECEIVED',
                          'text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-400': d.status === 'FAULTY' || d.status === 'RETIRED',
                          'text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-400': d.status === 'RETURNED'
                        }"
                        title="Click to change status"
                      >
                        <option value="AVAILABLE">AVAILABLE</option>
                        <option value="RECEIVED">RECEIVED</option>
                        <option value="INSTALLED">INSTALLED</option>
                        <option value="RETURNED">RETURNED</option>
                        <option value="FAULTY">FAULTY</option>
                        <option value="RETIRED">RETIRED</option>
                      </select>
                    </td>
                    <td class="font-sans text-xs">
                      @if (d.customerAssignments?.[0]?.customer; as c) {
                        <span class="text-slate-900 dark:text-slate-100 font-medium">{{ c.companyName || c.primaryContactName }}</span>
                      } @else {
                        <span class="text-slate-400 dark:text-slate-500 italic">Unassigned</span>
                      }
                    </td>
                    <td class="text-slate-800 dark:text-slate-200 font-bold font-mono">
                      {{ d.customerAssignments?.[0]?.vehicle?.registrationNumber || '-' }}
                    </td>
                    <td class="font-sans text-xs">
                      <div class="text-slate-800 dark:text-slate-200">{{ d.esimProfiles?.[0]?.provider?.name || 'Airtel IoT' }}</div>
                      <div class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{{ d.esimProfiles?.[0]?.msisdn || '-' }}</div>
                    </td>
                    <td>
                      @if (d.whitelistRequests?.[0]?.status === 'APPROVED') {
                        <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-sans font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/50">Synchronized</span>
                      } @else if (d.whitelistRequests?.[0]?.status === 'PENDING_REVIEW') {
                        <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-sans font-medium bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50">Pending</span>
                      } @else {
                        <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-sans font-medium bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700">Not Admitted</span>
                      }
                    </td>
                    <td class="sticky-action text-right pr-4">
                      <div class="flex items-center justify-end gap-1.5">
                        <button (click)="openCertificate(d.id)" class="btn btn-xs btn-outline border-amber-300 dark:border-amber-700 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30" title="Generate MoRTH AIS-140 Certificate">
                          📜 Cert
                        </button>
                        <button (click)="openEditDeviceModal(d)" class="btn btn-xs btn-outline border-slate-300 dark:border-slate-700 text-primary hover:bg-primary/10" title="Edit Device Details">
                          ✏️ Edit
                        </button>
                        <button (click)="openCorrectionModal(d)" class="btn btn-xs btn-ghost text-[10px] text-slate-500 hover:text-slate-700" title="Correct IMEI / Serial">
                          ⚙️
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>

        <!-- Pagination Footer -->
        <div class="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60">
          <div>
            Showing Page <span class="font-bold text-slate-900 dark:text-slate-100">{{ currentPage() }}</span> of <span class="font-bold text-slate-900 dark:text-slate-100">{{ totalPages() }}</span> ({{ totalDevices() }} total records)
          </div>
          <div class="flex items-center gap-1.5">
            <button
              [disabled]="currentPage() <= 1"
              (click)="changePage(currentPage() - 1)"
              class="btn btn-xs btn-outline"
            >
              « Prev
            </button>
            <button
              [disabled]="currentPage() >= totalPages()"
              (click)="changePage(currentPage() + 1)"
              class="btn btn-xs btn-outline"
            >
              Next »
            </button>
          </div>
        </div>
      </div>

      <!-- Inward Device Modal Dialog -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isCreateModalOpen() }">
        <div class="modal-box max-w-xl shadow-2xl p-6">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-indigo-600 dark:text-indigo-400">📦</span> Inward Device into Inventory
            </h3>
            <button (click)="closeCreateModal()" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm">✕</button>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Receive hardware directly into unassigned inventory before whitelisting or customer dispatch.
          </p>

          <div class="space-y-3.5 mt-4 text-xs font-mono">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-slate-700 dark:text-slate-300 font-semibold font-sans">15-Digit IMEI *</label>
                  <button (click)="generateValidImei()" type="button" class="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-mono">
                    Generate Valid IMEI
                  </button>
                </div>
                <input
                  type="text"
                  maxlength="15"
                  [(ngModel)]="newDevice.imei"
                  placeholder="e.g. 860240051234567"
                  class="input input-sm font-mono text-indigo-600 dark:text-indigo-400 font-bold"
                />
                @if (newDevice.imei && !isImeiValid(newDevice.imei)) {
                  <p class="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 font-sans">Must be 15 digits passing Luhn checksum.</p>
                }
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">Serial Number *</label>
                <input
                  type="text"
                  [(ngModel)]="newDevice.serialNumber"
                  placeholder="e.g. SN-TEL-982314"
                  class="input input-sm font-mono"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">OEM Manufacturer *</label>
                <select
                  [(ngModel)]="newDevice.oemId"
                  (change)="onOemChange()"
                  class="select select-sm font-sans"
                >
                  <option value="">Select OEM</option>
                  @for (oem of oems(); track oem.id) {
                    <option [value]="oem.id">{{ oem.name }}</option>
                  }
                </select>
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">Device Model *</label>
                <select
                  [(ngModel)]="newDevice.modelId"
                  class="select select-sm font-sans"
                >
                  <option value="">Select Model</option>
                  @for (m of filteredModels(); track m.id) {
                    <option [value]="m.id">{{ m.modelName }} ({{ m.tacNumber }})</option>
                  }
                </select>
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">Vendor Reg *</label>
                <select
                  [(ngModel)]="newDevice.vendorRegistrationId"
                  class="select select-sm font-sans"
                >
                  <option value="">Select Vendor</option>
                  @for (v of filteredVendors(); track v.id) {
                    <option [value]="v.id">{{ v.vendorId || v.vendorCode }} ({{ v.state?.code || v.stateCode || 'National' }})</option>
                  }
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">Initial Stock Status</label>
                <select
                  [(ngModel)]="newDevice.status"
                  class="select select-sm font-sans"
                >
                  <option value="AVAILABLE">AVAILABLE (Ready for assignment)</option>
                  <option value="RECEIVED">RECEIVED (In QC / Storage)</option>
                </select>
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">Batch Number</label>
                <input
                  type="text"
                  [(ngModel)]="newDevice.batchNumber"
                  placeholder="e.g. BATCH-2026-Q1"
                  class="input input-sm font-mono"
                />
              </div>

              <div>
                <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1 font-sans">Supplier / Courier</label>
                <input
                  type="text"
                  [(ngModel)]="newDevice.supplierName"
                  placeholder="e.g. Bluedart / Factory Direct"
                  class="input input-sm font-sans"
                />
              </div>
            </div>

            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-sans font-semibold">Inwarding Notes</label>
              <textarea
                [(ngModel)]="newDevice.notes"
                rows="2"
                placeholder="Packaging condition, QC checks, physical inspection notes..."
                class="textarea text-xs font-sans"
              ></textarea>
            </div>
          </div>

          <div class="modal-action">
            <button (click)="closeCreateModal()" class="btn btn-ghost btn-sm">Cancel</button>
            <button
              [disabled]="isSubmitting() || !isFormValid()"
              (click)="submitInwardDevice()"
              class="btn btn-primary btn-sm font-semibold"
            >
              @if (isSubmitting()) {
                <span class="loading loading-spinner"></span>
              }
              Inward Device
            </button>
          </div>
        </div>
      </dialog>

      <!-- Correction Dialog -->
      <dialog id="correctionModal" class="modal" [ngClass]="{ 'modal-open': isCorrectionModalOpen() }">
        <div class="modal-box max-w-lg shadow-2xl p-6">
          <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <span class="text-indigo-600 dark:text-indigo-400">✏️</span> Identifier Correction Workflow (Elevated Audit)
          </h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Modifying a registered IMEI or hardware serial number requires a justified audit reason.
          </p>

          <div class="space-y-3 mt-4 text-xs">
            <div>
              <label class="block text-slate-600 dark:text-slate-400 mb-1 font-medium">Current IMEI</label>
              <input type="text" [value]="selectedDevice()?.imei" disabled class="input input-sm font-mono text-slate-400 bg-slate-100 dark:bg-slate-800" />
            </div>
            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">New 15-Digit IMEI (Luhn checksum enforced)</label>
              <input type="text" [(ngModel)]="correctionNewImei" class="input input-sm font-mono text-indigo-600 dark:text-indigo-400 font-bold" />
            </div>
            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">New Serial Number</label>
              <input type="text" [(ngModel)]="correctionNewSerial" class="input input-sm font-mono" />
            </div>
            <div>
              <label class="block text-slate-700 dark:text-slate-300 mb-1 font-semibold">Correction Reason (Mandatory Audit Log)</label>
              <textarea [(ngModel)]="correctionReason" rows="2" class="textarea text-xs" placeholder="e.g. RMA Hardware replacement, barcode scanning error during inwarding"></textarea>
            </div>
          </div>

          <div class="modal-action">
            <button (click)="closeCorrectionModal()" class="btn btn-ghost btn-sm">Cancel</button>
            <button (click)="submitCorrection()" class="btn btn-primary btn-sm font-semibold">Submit Correction</button>
          </div>
        </div>
      </dialog>

      <!-- Edit Device Dialog -->
      <dialog id="editDeviceModal" class="modal" [ngClass]="{ 'modal-open': isEditDeviceModalOpen() }">
        <div class="modal-box max-w-lg shadow-2xl p-6 bg-base-100 border border-base-300">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2">
              <span class="text-primary">✏️</span> Edit Device Details
            </h3>
            <button (click)="closeEditDeviceModal()" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <div class="space-y-3.5 mt-4 text-xs font-sans">
            <div class="grid grid-cols-2 gap-3 font-mono">
              <div>
                <label class="block text-base-content/70 font-semibold mb-1">IMEI</label>
                <input type="text" [value]="editingDevice.imei" disabled class="input input-bordered input-sm w-full bg-base-200 text-base-content/60 cursor-not-allowed" />
              </div>
              <div>
                <label class="block text-base-content/70 font-semibold mb-1">Serial Number</label>
                <input type="text" [value]="editingDevice.serialNumber" disabled class="input input-bordered input-sm w-full bg-base-200 text-base-content/60 cursor-not-allowed" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Device Lifecycle Status</label>
                <select [(ngModel)]="editingDevice.status" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content">
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="RECEIVED">RECEIVED</option>
                  <option value="INSTALLED">INSTALLED</option>
                  <option value="RETURNED">RETURNED</option>
                  <option value="FAULTY">FAULTY</option>
                  <option value="RETIRED">RETIRED</option>
                </select>
              </div>
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Batch Number</label>
                <input type="text" [(ngModel)]="editingDevice.batchNumber" placeholder="e.g. BATCH-2026-Q1" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-mono" />
              </div>
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Supplier / Distributor</label>
              <input type="text" [(ngModel)]="editingDevice.supplierName" placeholder="e.g. Global Tech Distributors" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content" />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Operational Notes / Warranty Remarks</label>
              <textarea [(ngModel)]="editingDevice.notes" rows="3" placeholder="Enter notes or warranty info..." class="textarea textarea-bordered w-full text-xs bg-base-200/50 border-base-300 text-base-content"></textarea>
            </div>
          </div>

          <div class="modal-action flex justify-between items-center mt-6 pt-4 border-t border-base-300">
            <button (click)="closeEditDeviceModal()" class="btn btn-ghost btn-sm text-xs">Cancel</button>
            <button (click)="submitEditDevice()" class="btn btn-primary btn-sm text-xs font-bold">Save Changes →</button>
          </div>
        </div>
      </dialog>

      <!-- Bulk CSV Import Dialog -->
      <dialog id="bulkModal" class="modal" [ngClass]="{ 'modal-open': isBulkModalOpen() }">
        <div class="modal-box max-w-2xl shadow-2xl p-6">
          <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <span class="text-indigo-600 dark:text-indigo-400">📤</span> Bulk Device Inwarding via CSV
          </h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Import multiple devices at once with automated Luhn IMEI validation and duplicate detection.
          </p>

          <div class="mt-4 p-4 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-center">
            <p class="text-xs text-slate-700 dark:text-slate-300 font-medium">Paste CSV rows or load template sample:</p>
            <textarea
              [(ngModel)]="bulkCsvInput"
              rows="6"
              class="textarea font-mono text-[11px] mt-2"
              placeholder="imei,serialNumber,oemCode,modelName,vendorId
860240000001017,SN-2026-0001,TELTONIKA,FMC130,VR-MH-2024-TEL
860240000002015,SN-2026-0002,CONCOX,VL02,VR-KA-2024-JIMI"
            ></textarea>
          </div>

          <div class="modal-action justify-between">
            <button (click)="loadSampleCsv()" class="btn btn-ghost btn-xs text-indigo-600 dark:text-indigo-400 font-mono">Insert Sample Rows</button>
            <div class="flex items-center gap-2">
              <button (click)="isBulkModalOpen.set(false)" class="btn btn-ghost btn-sm">Cancel</button>
              <button (click)="processBulkImport()" class="btn btn-primary btn-sm font-semibold">Process Import</button>
            </div>
          </div>
        </div>
      </dialog>

      <!-- MoRTH AIS-140 Official Fitment Certificate Modal -->
      <app-ais140-certificate-modal
        [isOpen]="isCertModalOpen()"
        [deviceId]="certDeviceId()"
        (closed)="isCertModalOpen.set(false)"
      ></app-ais140-certificate-modal>
    </div>
  `,
})
export class InventoryComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  devices = signal<any[]>([]);
  totalDevices = signal<number>(0);
  currentPage = signal<number>(1);
  totalPages = signal<number>(1);
  loading = signal<boolean>(false);

  // Certificate Modal State
  isCertModalOpen = signal<boolean>(false);
  certDeviceId = signal<string>('');

  openCertificate(deviceId: string) {
    if (!deviceId) return;
    this.certDeviceId.set(deviceId);
    this.isCertModalOpen.set(true);
  }

  searchQuery = '';
  selectedStatus = '';

  // Inward Device Modal
  isCreateModalOpen = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);
  oems = signal<any[]>([]);
  allModels = signal<any[]>([]);
  allVendors = signal<any[]>([]);
  filteredModels = signal<any[]>([]);
  filteredVendors = signal<any[]>([]);

  newDevice = {
    imei: '',
    serialNumber: '',
    oemId: '',
    modelId: '',
    vendorRegistrationId: '',
    status: 'AVAILABLE',
    batchNumber: '',
    supplierName: '',
    notes: '',
  };

  // Correction Modal
  isCorrectionModalOpen = signal<boolean>(false);
  selectedDevice = signal<any>(null);
  correctionNewImei = '';
  correctionNewSerial = '';
  correctionReason = '';

  // Edit Device Modal & Quick Actions
  justUpdatedId = signal<string | null>(null);
  isEditDeviceModalOpen = signal<boolean>(false);
  editingDevice = {
    id: '',
    imei: '',
    serialNumber: '',
    status: 'AVAILABLE',
    batchNumber: '',
    supplierName: '',
    notes: '',
  };

  flashUpdated(id: string) {
    this.justUpdatedId.set(id);
    setTimeout(() => {
      if (this.justUpdatedId() === id) {
        this.justUpdatedId.set(null);
      }
    }, 2000);
  }

  updateDeviceStatus(device: any, newStatus: string) {
    if (device.status === newStatus) return;
    const oldStatus = device.status;
    this.devices.update((list) =>
      list.map((d) => (d.id === device.id ? { ...d, status: newStatus } : d))
    );
    this.flashUpdated(device.id);

    this.api.put(`inventory/devices/${device.id}`, { status: newStatus }).subscribe({
      next: (updated: any) => {
        this.toast.success(`Device ${device.imei} status updated to ${newStatus}`);
        this.devices.update((list) =>
          list.map((d) => (d.id === device.id ? { ...d, ...updated, status: newStatus } : d))
        );
        this.loadDevices();
      },
      error: (err) => {
        this.devices.update((list) =>
          list.map((d) => (d.id === device.id ? { ...d, status: oldStatus } : d))
        );
        this.toast.error(err?.error?.message || 'Failed to update device status');
      },
    });
  }

  openEditDeviceModal(device: any) {
    this.editingDevice = {
      id: device.id,
      imei: device.imei,
      serialNumber: device.serialNumber,
      status: device.status,
      batchNumber: device.batchNumber || '',
      supplierName: device.supplierName || '',
      notes: device.notes || '',
    };
    this.isEditDeviceModalOpen.set(true);
  }

  closeEditDeviceModal() {
    this.isEditDeviceModalOpen.set(false);
  }

  submitEditDevice() {
    const id = this.editingDevice.id;
    if (!id) return;

    this.api
      .put(`inventory/devices/${id}`, {
        status: this.editingDevice.status,
        batchNumber: this.editingDevice.batchNumber,
        supplierName: this.editingDevice.supplierName,
        notes: this.editingDevice.notes,
      })
      .subscribe({
        next: (updated: any) => {
          this.toast.success(`Device ${this.editingDevice.imei} updated successfully`);
          this.closeEditDeviceModal();
          this.devices.update((list) =>
            list.map((d) => (d.id === id ? { ...d, ...updated } : d))
          );
          this.flashUpdated(id);
          this.loadDevices();
        },
        error: (err) => this.toast.error(err?.error?.message || 'Failed to update device'),
      });
  }

  // Bulk Modal
  isBulkModalOpen = signal<boolean>(false);
  bulkCsvInput = '';

  ngOnInit() {
    this.loadDevices();
    this.loadMasters();
  }

  loadMasters() {
    this.api.get<any[]>('masters/oems').subscribe((res) => this.oems.set(res || []));
    this.api.get<any[]>('masters/models').subscribe((res) => this.allModels.set(res || []));
    this.api.get<any[]>('masters/vendor-registrations').subscribe((res) => this.allVendors.set(res || []));
  }

  onOemChange() {
    if (this.newDevice.oemId) {
      this.filteredModels.set(this.allModels().filter((m) => m.oemId === this.newDevice.oemId));
      this.filteredVendors.set(this.allVendors().filter((v) => v.oemId === this.newDevice.oemId));
      this.newDevice.modelId = this.filteredModels()[0]?.id || '';
      this.newDevice.vendorRegistrationId = this.filteredVendors()[0]?.id || '';
    } else {
      this.filteredModels.set([]);
      this.filteredVendors.set([]);
      this.newDevice.modelId = '';
      this.newDevice.vendorRegistrationId = '';
    }
  }

  loadDevices() {
    this.loading.set(true);
    this.api
      .get<any>('inventory/devices', {
        search: this.searchQuery,
        status: this.selectedStatus,
        page: this.currentPage(),
        limit: 20,
      })
      .subscribe({
        next: (res) => {
          this.devices.set(res.items || []);
          this.totalDevices.set(res.meta?.total || 0);
          this.totalPages.set(res.meta?.totalPages || 1);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  changePage(page: number) {
    this.currentPage.set(page);
    this.loadDevices();
  }

  resetFilters() {
    this.searchQuery = '';
    this.selectedStatus = '';
    this.currentPage.set(1);
    this.loadDevices();
  }

  exportCsv() {
    const exportUrl = typeof window !== 'undefined' && window.location.port === '4200'
      ? 'http://localhost:3000/api/inventory/devices/export/csv'
      : '/api/inventory/devices/export/csv';
    window.open(exportUrl, '_blank');
    this.toast.success('Initiated secure CSV export');
  }

  openCreateModal() {
    this.newDevice = {
      imei: '',
      serialNumber: 'SN-' + Date.now().toString().slice(-6),
      oemId: this.oems()[0]?.id || '',
      modelId: '',
      vendorRegistrationId: '',
      status: 'AVAILABLE',
      batchNumber: 'BATCH-' + new Date().getFullYear(),
      supplierName: '',
      notes: '',
    };
    if (this.newDevice.oemId) {
      this.onOemChange();
    }
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal() {
    this.isCreateModalOpen.set(false);
  }

  isImeiValid(imei: string): boolean {
    if (!/^\d{15}$/.test(imei)) return false;
    let sum = 0;
    for (let i = 0; i < 15; i++) {
      let digit = parseInt(imei.charAt(i), 10);
      if (i % 2 !== 0) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    return sum % 10 === 0;
  }

  generateValidImei() {
    let base = '86024' + Math.floor(100000000 + Math.random() * 900000000).toString().slice(0, 9);
    let sum = 0;
    for (let i = 0; i < 14; i++) {
      let digit = parseInt(base.charAt(i), 10);
      if (i % 2 !== 0) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    let checkDigit = (10 - (sum % 10)) % 10;
    this.newDevice.imei = base + checkDigit.toString();
  }

  isFormValid(): boolean {
    return (
      this.isImeiValid(this.newDevice.imei) &&
      !!this.newDevice.serialNumber.trim() &&
      !!this.newDevice.oemId &&
      !!this.newDevice.modelId &&
      !!this.newDevice.vendorRegistrationId
    );
  }

  submitInwardDevice() {
    if (!this.isFormValid()) {
      this.toast.error('Please complete all required fields with a valid 15-digit Luhn IMEI.');
      return;
    }

    this.isSubmitting.set(true);
    this.api.post('inventory/devices', this.newDevice).subscribe({
      next: () => {
        this.toast.success(`Device ${this.newDevice.imei} successfully inwarded into inventory`);
        this.isSubmitting.set(false);
        this.closeCreateModal();
        this.loadDevices();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.toast.error(err?.error?.message || 'Failed to inward device');
      },
    });
  }

  openCorrectionModal(device: any) {
    this.selectedDevice.set(device);
    this.correctionNewImei = device.imei;
    this.correctionNewSerial = device.serialNumber;
    this.correctionReason = '';
    this.isCorrectionModalOpen.set(true);
  }

  closeCorrectionModal() {
    this.isCorrectionModalOpen.set(false);
  }

  submitCorrection() {
    if (!this.correctionReason.trim()) {
      this.toast.error('Audit reason is required for identifier correction');
      return;
    }

    this.api
      .put(`inventory/devices/${this.selectedDevice().id}/correct`, {
        newImei: this.correctionNewImei,
        newSerialNumber: this.correctionNewSerial,
        reason: this.correctionReason,
      })
      .subscribe({
        next: () => {
          this.toast.success('Device identifiers corrected successfully');
          const devId = this.selectedDevice().id;
          this.closeCorrectionModal();
          this.devices.update((list) =>
            list.map((d) => (d.id === devId ? { ...d, imei: this.correctionNewImei, serialNumber: this.correctionNewSerial } : d))
          );
          this.flashUpdated(devId);
          this.loadDevices();
        },
      });
  }

  openBulkModal() {
    this.bulkCsvInput = '';
    this.isBulkModalOpen.set(true);
  }

  loadSampleCsv() {
    this.bulkCsvInput = `imei,serialNumber,oemCode,modelName,vendorId
860240001001015,SN-BULK-01,TELTONIKA,FMC130,VR-MH-2024-TEL
860240001002013,SN-BULK-02,CONCOX,VL02,VR-KA-2024-JIMI
860240001003011,SN-BULK-03,QUECLINK,GV300,VR-DL-2024-QUEC`;
  }

  processBulkImport() {
    if (!this.bulkCsvInput.trim()) {
      this.toast.error('Please provide CSV rows');
      return;
    }

    const lines = this.bulkCsvInput.trim().split('\n');
    const rows: any[] = [];

    // Parse header and rows
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim());
      if (parts.length >= 5) {
        rows.push({
          imei: parts[0],
          serialNumber: parts[1],
          oemCode: parts[2],
          modelName: parts[3],
          vendorId: parts[4],
        });
      }
    }

    this.api.post<any>('inventory/devices/bulk-import', { rows }).subscribe({
      next: (res) => {
        this.toast.success(`Bulk import completed: ${res.successCount} succeeded, ${res.errorCount} errors`);
        if (res.errorCount > 0) {
          console.warn('Import errors:', res.errors);
        }
        this.isBulkModalOpen.set(false);
        this.loadDevices();
      },
    });
  }
}
