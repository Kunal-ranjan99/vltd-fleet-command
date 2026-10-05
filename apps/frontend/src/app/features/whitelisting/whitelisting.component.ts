import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { isValidImei } from '@vltd/shared';
import { Ais140CertificateModalComponent } from '../../shared/components/ais140-certificate-modal.component';

@Component({
  selector: 'app-whitelisting',
  standalone: true,
  imports: [CommonModule, FormsModule, Ais140CertificateModalComponent],
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-base-300">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-base-content flex items-center gap-2">
            Device Whitelisting
            <span class="badge badge-sm badge-primary font-mono">5-Step Wizard</span>
          </h2>
          <p class="text-xs text-base-content/60">Complete regulatory mapping for AIS-140 compliance and Redis operational projection</p>
        </div>

        <div class="flex items-center gap-2">
          <button (click)="activeTab.set('stepper')" [ngClass]="{ 'btn-primary shadow-md shadow-primary/20': activeTab() === 'stepper', 'btn-outline border-base-300': activeTab() !== 'stepper' }" class="btn btn-sm text-xs">
            New / Resume Stepper
          </button>
          <button (click)="activeTab.set('queue'); loadQueue()" [ngClass]="{ 'btn-primary shadow-md shadow-primary/20': activeTab() === 'queue', 'btn-outline border-base-300': activeTab() !== 'queue' }" class="btn btn-sm text-xs">
            Review Queue
            <span class="badge badge-xs badge-warning">{{ pendingQueueCount() }}</span>
          </button>
        </div>
      </div>

      @if (activeTab() === 'stepper') {
        <!-- Stepper Visual Progress Bar (daisyUI Steps) -->
        <div class="glass-panel p-4 rounded-2xl border border-base-300 shadow-sm overflow-x-auto">
          <ul class="steps steps-vertical sm:steps-horizontal w-full text-xs min-w-[500px]">
            <li class="step cursor-pointer" (click)="goToStep(1)" [ngClass]="{ 'step-primary': currentStep() >= 1 }">Device Identity</li>
            <li class="step cursor-pointer" (click)="goToStep(2)" [ngClass]="{ 'step-primary': currentStep() >= 2 }">eSIM Telecom</li>
            <li class="step cursor-pointer" (click)="goToStep(3)" [ngClass]="{ 'step-primary': currentStep() >= 3 }">Customer & Vehicle</li>
            <li class="step cursor-pointer" (click)="goToStep(4)" [ngClass]="{ 'step-primary': currentStep() >= 4 }">Jurisdiction (RTO)</li>
            <li class="step cursor-pointer" (click)="goToStep(5)" [ngClass]="{ 'step-primary': currentStep() >= 5 }">Review & Submit</li>
          </ul>
        </div>

        <!-- Step Content Card -->
        <div class="glass-panel border border-base-300 rounded-2xl p-6 shadow-sm text-base-content">
          <!-- STEP 1: DEVICE IDENTITY -->
          @if (currentStep() === 1) {
            <div class="space-y-4 max-w-2xl">
              <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
                <span class="text-primary font-mono font-bold">1.</span> Hardware & Device Identity
              </h3>
              <p class="text-xs text-base-content/60">Enter hardware identifiers. 15-digit Luhn checksum is automatically verified.</p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label class="text-base-content/80 font-semibold">15-Digit IMEI <span class="text-error">*</span></label>
                    <button (click)="generateValidImei()" type="button" class="text-[10px] text-primary hover:underline font-mono">
                      Generate Valid IMEI
                    </button>
                  </div>
                  <input
                    type="text"
                    maxlength="15"
                    [(ngModel)]="step1.imei"
                    (input)="validateImeiInput()"
                    placeholder="e.g. 860240000001017"
                    class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono text-primary focus:bg-base-100 focus:border-primary"
                  />
                  @if (step1.imei && !isImeiValid()) {
                    <p class="text-[10px] text-error mt-1">Invalid 15-digit Luhn checksum.</p>
                  } @else if (isImeiValid()) {
                    <p class="text-[10px] text-success mt-1">✓ Valid Luhn IMEI.</p>
                  }
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">Hardware Serial Number <span class="text-error">*</span></label>
                  <input
                    type="text"
                    [(ngModel)]="step1.serialNumber"
                    placeholder="e.g. SN-2026-9901"
                    class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono focus:bg-base-100 focus:border-primary"
                  />
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">OEM Manufacturer <span class="text-error">*</span></label>
                  <select [(ngModel)]="step1.oemId" (change)="onOemChange()" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="">Select OEM...</option>
                    @for (oem of oems(); track oem.id) {
                      <option [value]="oem.id">{{ oem.name }} ({{ oem.code }})</option>
                    }
                  </select>
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">Device Model <span class="text-error">*</span></label>
                  <select [(ngModel)]="step1.modelId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="">Select Model...</option>
                    @for (model of filteredModels(); track model.id) {
                      <option [value]="model.id">{{ model.modelName }} ({{ model.protocolType }})</option>
                    }
                  </select>
                </div>

                <div class="sm:col-span-2">
                  <label class="block text-base-content/80 mb-1 font-semibold">Vendor Registration (State Cert ID) <span class="text-error">*</span></label>
                  <select [(ngModel)]="step1.vendorRegistrationId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs font-mono text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="">Select Vendor Registration...</option>
                    @for (vr of filteredVendorRegs(); track vr.id) {
                      <option [value]="vr.id">{{ vr.vendorCode }} (State: {{ vr.stateCode }}) - {{ vr.certificateRef || 'Approved' }}</option>
                    }
                  </select>
                </div>
              </div>
            </div>
          }

          <!-- STEP 2: eSIM MAPPING -->
          @if (currentStep() === 2) {
            <div class="space-y-4 max-w-2xl">
              <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
                <span class="text-primary font-mono font-bold">2.</span> eSIM Telecom Subscription
              </h3>
              <p class="text-xs text-base-content/60">Map telecom profile, MSISDN, and commercial recharge plan.</p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">eSIM Provider <span class="text-error">*</span></label>
                  <select [(ngModel)]="step2.providerId" (change)="onProviderChange()" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="">Select Provider...</option>
                    @for (p of providers(); track p.id) {
                      <option [value]="p.id">{{ p.name }} ({{ p.code }})</option>
                    }
                  </select>
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">Recharge Plan</label>
                  <select [(ngModel)]="step2.planId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="">Select Plan...</option>
                    @for (plan of filteredPlans(); track plan.id) {
                      <option [value]="plan.id">{{ plan.planName }} (₹{{ plan.pricePaise / 100 }})</option>
                    }
                  </select>
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">ICCID (20-digit string)</label>
                  <input type="text" [(ngModel)]="step2.iccid" placeholder="8991..." class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono focus:bg-base-100 focus:border-primary" />
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">SIM Phone Number (MSISDN)</label>
                  <input type="text" [(ngModel)]="step2.msisdn" placeholder="98..." class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono focus:bg-base-100 focus:border-primary" />
                </div>
              </div>
            </div>
          }

          <!-- STEP 3: CUSTOMER & VEHICLE -->
          @if (currentStep() === 3) {
            <div class="space-y-4 max-w-2xl">
              <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
                <span class="text-primary font-mono font-bold">3.</span> Customer & Vehicle Assignment
              </h3>
              <p class="text-xs text-base-content/60">Link device to vehicle registration plate and customer CRM profile.</p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
                <div class="sm:col-span-2">
                  <label class="block text-base-content/80 mb-1 font-semibold">Customer Fleet Owner <span class="text-error">*</span></label>
                  <select [(ngModel)]="step3.customerId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="">Select Existing Customer...</option>
                    @for (c of customers(); track c.id) {
                      <option [value]="c.id">{{ c.companyName || c.primaryContactName }} ({{ c.phone }})</option>
                    }
                  </select>
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">Vehicle Registration Plate</label>
                  <input type="text" [(ngModel)]="step3.registrationNumber" placeholder="e.g. MH12RN4582" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono uppercase text-warning font-bold focus:bg-base-100 focus:border-primary" />
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">Vehicle Body Type</label>
                  <select [(ngModel)]="step3.vehicleType" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                    <option value="TRUCK">Heavy Commercial Truck</option>
                    <option value="TANKER">Hazardous Goods Tanker</option>
                    <option value="BUS">Passenger School/Staff Bus</option>
                    <option value="TAXI">Commercial Taxi / Cab</option>
                  </select>
                </div>

                <div>
                  <label class="block text-base-content/80 mb-1 font-semibold">Installer Technician Name</label>
                  <input type="text" [(ngModel)]="step3.installerName" placeholder="e.g. Ramesh Kumar" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 focus:bg-base-100 focus:border-primary" />
                </div>
              </div>
            </div>
          }

          <!-- STEP 4: JURISDICTION -->
          @if (currentStep() === 4) {
            <div class="space-y-4 max-w-2xl">
              <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
                <span class="text-primary font-mono font-bold">4.</span> Jurisdictional Association
              </h3>
              <p class="text-xs text-base-content/60">Select state and departmental association (RTO / Police / Mining portal).</p>

              <div class="text-xs space-y-3 font-sans">
                <label class="block text-base-content/80 mb-1 font-semibold">State & Department Association <span class="text-error">*</span></label>
                <select
                  [(ngModel)]="step4.stateDepartmentAssociationId"
                  (change)="checkJurisdictionConflict()"
                  class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary"
                >
                  <option value="">Select Jurisdictional Association...</option>
                  @for (assoc of associations(); track assoc.id) {
                    <option [value]="assoc.id">{{ assoc.state.name }} ({{ assoc.state.stateCode }}) - {{ assoc.department.name }}</option>
                  }
                </select>

                <!-- Conflict Warning Banner -->
                @if (jurisdictionConflictMessage) {
                  <div class="p-3 bg-warning/10 border border-warning/30 rounded-xl text-base-content text-xs space-y-1">
                    <div class="font-bold flex items-center gap-1.5 text-warning">
                      <span>⚠️</span> Jurisdiction Discrepancy Detected
                    </div>
                    <p>{{ jurisdictionConflictMessage }}</p>
                    <p class="text-[11px] text-base-content/70">State transport authorities enforce matching vendor certifications before issuing AIS-140 compliance fitment certificates.</p>
                  </div>
                }
              </div>
            </div>
          }

          <!-- STEP 5: REVIEW & SUBMIT -->
          @if (currentStep() === 5) {
            <div class="space-y-5 max-w-3xl">
              <div class="flex items-center justify-between pb-2 border-b border-base-300">
                <div>
                  <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
                    <span class="text-primary font-mono font-bold">5.</span> Final Whitelisting Mapping Review
                  </h3>
                  <p class="text-xs text-base-content/60">Inspect each operational mapping. Use the Edit buttons to jump back and correct any detail.</p>
                </div>
              </div>

              <!-- Section 1: Device Hardware -->
              <div class="bg-base-200/60 p-4 rounded-xl border border-base-300/80 space-y-2">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold text-base-content uppercase tracking-wider flex items-center gap-1.5 font-mono">
                    <span class="text-primary">●</span> 1. Hardware & Device Identity
                  </h4>
                  <button (click)="goToStep(1)" class="btn btn-ghost btn-xs text-primary hover:bg-primary/10">
                    Edit Step 1 ✏️
                  </button>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span class="text-base-content/60 text-[11px] block">IMEI (15-digit):</span>
                    <span class="font-mono font-bold text-primary select-all">{{ step1.imei }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Serial Number:</span>
                    <span class="font-mono text-base-content">{{ step1.serialNumber }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">OEM / Model:</span>
                    <span class="text-base-content font-medium">{{ getOemName(step1.oemId) }} / {{ getModelName(step1.modelId) }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Vendor Reg:</span>
                    <span class="font-mono text-base-content/80">{{ getVendorCode(step1.vendorRegistrationId) }}</span>
                  </div>
                </div>
              </div>

              <!-- Section 2: Telecom & eSIM -->
              <div class="bg-base-200/60 p-4 rounded-xl border border-base-300/80 space-y-2">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold text-base-content uppercase tracking-wider flex items-center gap-1.5 font-mono">
                    <span class="text-primary">●</span> 2. eSIM Telecom & Subscription
                  </h4>
                  <button (click)="goToStep(2)" class="btn btn-ghost btn-xs text-primary hover:bg-primary/10">
                    Edit Step 2 ✏️
                  </button>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span class="text-base-content/60 text-[11px] block">eSIM Provider:</span>
                    <span class="text-base-content font-medium">{{ getProviderName(step2.providerId) }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Recharge Plan:</span>
                    <span class="text-base-content">{{ getPlanName(step2.planId) }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">MSISDN (Mobile #):</span>
                    <span class="font-mono text-base-content/80">{{ step2.msisdn || 'Pending Assignment' }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">ICCID:</span>
                    <span class="font-mono text-base-content/80 text-[11px]">{{ step2.iccid || 'Not entered' }}</span>
                  </div>
                </div>
              </div>

              <!-- Section 3: Customer & Vehicle -->
              <div class="bg-base-200/60 p-4 rounded-xl border border-base-300/80 space-y-2">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold text-base-content uppercase tracking-wider flex items-center gap-1.5 font-mono">
                    <span class="text-primary">●</span> 3. Customer & Vehicle Assignment
                  </h4>
                  <button (click)="goToStep(3)" class="btn btn-ghost btn-xs text-primary hover:bg-primary/10">
                    Edit Step 3 ✏️
                  </button>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Customer Profile:</span>
                    <span class="text-base-content font-medium">{{ getCustomerName(step3.customerId) }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Vehicle Plate:</span>
                    <span class="font-mono font-bold text-warning">{{ step3.registrationNumber || 'Unassigned' }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Vehicle Type:</span>
                    <span class="text-base-content">{{ step3.vehicleType }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Installer Technician:</span>
                    <span class="text-base-content/80">{{ step3.installerName || 'Field Tech' }}</span>
                  </div>
                </div>
              </div>

              <!-- Section 4: Regulatory Jurisdiction -->
              <div class="bg-base-200/60 p-4 rounded-xl border border-base-300/80 space-y-2">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold text-base-content uppercase tracking-wider flex items-center gap-1.5 font-mono">
                    <span class="text-primary">●</span> 4. Jurisdictional Association
                  </h4>
                  <button (click)="goToStep(4)" class="btn btn-ghost btn-xs text-primary hover:bg-primary/10">
                    Edit Step 4 ✏️
                  </button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Target Authority:</span>
                    <span class="text-base-content font-medium">{{ getAssociationName(step4.stateDepartmentAssociationId) }}</span>
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">State Compliance Check:</span>
                    @if (jurisdictionConflictMessage) {
                      <span class="badge badge-warning badge-xs font-mono">Cross-State Discrepancy</span>
                    } @else {
                      <span class="badge badge-success badge-xs font-mono font-semibold">✓ Verified Match</span>
                    }
                  </div>
                  <div>
                    <span class="text-base-content/60 text-[11px] block">Portal Ingestion:</span>
                    <span class="text-primary font-mono text-[11px] font-semibold">Direct AIS-140 API</span>
                  </div>
                </div>
              </div>

              <!-- Section 5: Admission & Outbox Pre-Flight Check -->
              <div class="p-3 bg-primary/10 border border-primary/20 rounded-xl text-xs text-base-content space-y-1">
                <div class="font-bold flex items-center gap-1.5 text-primary">
                  <span>⚡</span> Transactional Admission Pre-Flight:
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                  <div class="text-[11px] text-base-content/80">
                    ✓ Atomic PostgreSQL Commit: Hardware, eSIM, CustomerVehicle, WhitelistRequest
                  </div>
                  <div class="text-[11px] text-base-content/80">
                    ✓ Redis Projection: <code class="font-mono text-success font-semibold">SADD vltd:active_imeis {{ step1.imei }}</code>
                  </div>
                </div>
              </div>
            </div>
          }

          <!-- Stepper Navigation Buttons -->
          <div class="mt-8 pt-4 border-t border-base-300 flex justify-between items-center">
            <div>
              @if (currentStep() > 1) {
                <button (click)="currentStep.set(currentStep() - 1)" class="btn btn-outline btn-sm text-xs border-base-300">
                  ← Back
                </button>
              }
            </div>

            <div class="space-x-2">
              <button (click)="saveDraft()" class="btn btn-ghost btn-sm text-xs text-base-content/70">
                💾 Save Draft
              </button>

              @if (currentStep() < 5) {
                <button (click)="goToNextStep()" class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20">
                  Next Step →
                </button>
              } @else {
                <button (click)="submitCompletedStepper()" class="btn btn-success btn-sm text-xs text-success-content font-semibold shadow-md shadow-success/20">
                  ✓ Approve & Admit to Redis Whitelist
                </button>
              }
            </div>
          </div>
        </div>
      } @else {
        <!-- Review Queue Table -->
        <div class="glass-panel border border-base-300 rounded-2xl overflow-hidden shadow-sm relative">
          <div class="p-4 border-b border-base-300 flex justify-between items-center bg-base-100">
            <h3 class="font-bold text-sm text-base-content">Pending Operations Whitelist Review Queue</h3>
            <button (click)="loadQueue()" class="btn btn-ghost btn-xs text-base-content/70">🔄 Refresh</button>
          </div>

          <div class="overflow-x-auto max-h-[650px] w-full">
            <table class="table min-w-[850px]">
              <thead>
                <tr>
                  <th>IMEI</th>
                  <th>Customer</th>
                  <th>Vehicle</th>
                  <th>Status</th>
                  <th>Redis Sync</th>
                  <th>Submitted At</th>
                  <th class="sticky-action text-right pr-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                @if (queueRequests().length === 0) {
                  <tr>
                    <td colspan="7" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                      No pending whitelist requests in queue.
                    </td>
                  </tr>
                } @else {
                  @for (req of queueRequests(); track req.id) {
                    <tr class="group font-mono text-[11px]">
                      <td class="font-bold text-indigo-600 dark:text-indigo-400 select-all">{{ req.device?.imei }}</td>
                      <td class="font-sans text-xs text-slate-900 dark:text-slate-100 font-medium">{{ req.device?.customerAssignments?.[0]?.customer?.companyName || 'Unassigned' }}</td>
                      <td class="text-slate-800 dark:text-slate-200 font-bold font-mono">{{ req.device?.customerAssignments?.[0]?.vehicle?.registrationNumber || '-' }}</td>
                      <td>
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/50">{{ req.status }}</span>
                      </td>
                      <td>
                        <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-sans font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">{{ req.redisSyncStatus }}</span>
                      </td>
                      <td class="font-sans text-xs text-slate-500 dark:text-slate-400">{{ req.createdAt | date:'short' }}</td>
                      <td class="sticky-action text-right pr-4">
                        <div class="flex items-center justify-end gap-1.5 font-sans">
                          <button (click)="openCertificate(req.deviceId || req.device?.id)" class="btn btn-xs btn-outline text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30" title="Generate MoRTH AIS-140 Certificate">
                            📜 Cert
                          </button>
                          <button (click)="openViewDetails(req)" class="btn btn-xs btn-outline">
                            Details
                          </button>
                          <button (click)="approveQueueItem(req)" class="btn btn-xs btn-success font-semibold">
                            Approve
                          </button>
                          <button (click)="openRejectModal(req)" class="btn btn-xs btn-outline text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30">
                            Reject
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
      }

      <!-- Queue Item View Details Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isDetailsModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-xl text-xs text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-primary">📋</span> Whitelist Admission Request Details
            </h3>
            <button (click)="isDetailsModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          @if (selectedQueueItem(); as item) {
            <div class="space-y-4 mt-4">
              <div class="grid grid-cols-2 gap-3 p-3 bg-base-200/50 rounded-xl border border-base-300 font-mono">
                <div>
                  <span class="text-base-content/60 text-[10px] block font-sans">IMEI:</span>
                  <span class="text-primary font-bold">{{ item.device?.imei }}</span>
                </div>
                <div>
                  <span class="text-base-content/60 text-[10px] block font-sans">Serial:</span>
                  <span class="text-base-content">{{ item.device?.serialNumber }}</span>
                </div>
                <div>
                  <span class="text-base-content/60 text-[10px] block font-sans">OEM / Model:</span>
                  <span class="text-base-content/80">{{ item.device?.oem?.name }} ({{ item.device?.model?.modelName }})</span>
                </div>
                <div>
                  <span class="text-base-content/60 text-[10px] block font-sans">Vehicle Plate:</span>
                  <span class="text-warning font-bold">{{ item.device?.customerAssignments?.[0]?.vehicle?.registrationNumber || 'Unassigned' }}</span>
                </div>
              </div>

              <div>
                <span class="text-base-content/60 block mb-1">State Department Association:</span>
                <p class="text-base-content font-medium">
                  {{ item.association?.state?.name || 'Standard Central' }} - {{ item.association?.department?.name || 'Transport RTO' }}
                </p>
              </div>

              <div>
                <span class="text-base-content/60 block mb-1">Assigned Customer Profile:</span>
                <p class="text-base-content font-medium">
                  {{ item.device?.customerAssignments?.[0]?.customer?.companyName || item.device?.customerAssignments?.[0]?.customer?.primaryContactName || 'None' }}
                </p>
              </div>
            </div>
          }

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="isDetailsModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs text-base-content/70">Close</button>
          </div>
        </div>
      </dialog>

      <!-- Queue Reject with Reason Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isRejectModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-md text-xs text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-error">✕</span> Reject Whitelist Request
            </h3>
            <button (click)="isRejectModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <p class="text-base-content/80 mt-3">
            Rejecting this request will mark it as REJECTED and release device <strong class="text-primary font-mono">{{ selectedQueueItem()?.device?.imei }}</strong> back to available inventory.
          </p>

          <div class="mt-4">
            <label class="block text-base-content/80 font-semibold mb-1">Rejection Reason *</label>
            <textarea
              [(ngModel)]="rejectionReason"
              rows="3"
              placeholder="e.g. Mismatched chassis number, incorrect state jurisdiction, or failed physical inspection"
              class="textarea textarea-bordered textarea-sm w-full bg-base-200/50 border-base-300 text-xs focus:bg-base-100 focus:border-primary"
            ></textarea>
          </div>

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="isRejectModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs text-base-content/70">Cancel</button>
            <button (click)="confirmRejectQueueItem()" class="btn btn-error btn-sm text-xs text-error-content font-semibold">
              Confirm Rejection
            </button>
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
export class WhitelistingComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  activeTab = signal<'stepper' | 'queue'>('stepper');
  currentStep = signal<number>(1);
  pendingQueueCount = signal<number>(0);
  queueRequests = signal<any[]>([]);

  // Certificate Modal State
  isCertModalOpen = signal<boolean>(false);
  certDeviceId = signal<string>('');

  openCertificate(deviceId: string) {
    if (!deviceId) {
      this.toast.error('Device ID required to generate certificate');
      return;
    }
    this.certDeviceId.set(deviceId);
    this.isCertModalOpen.set(true);
  }

  // Modals for Queue
  isDetailsModalOpen = signal<boolean>(false);
  isRejectModalOpen = signal<boolean>(false);
  selectedQueueItem = signal<any>(null);
  rejectionReason = '';

  // Masters
  oems = signal<any[]>([]);
  models = signal<any[]>([]);
  vendorRegs = signal<any[]>([]);
  providers = signal<any[]>([]);
  plans = signal<any[]>([]);
  customers = signal<any[]>([]);
  associations = signal<any[]>([]);

  // Filtered dropdowns
  filteredModels = signal<any[]>([]);
  filteredVendorRegs = signal<any[]>([]);
  filteredPlans = signal<any[]>([]);

  // Jurisdiction conflict message
  jurisdictionConflictMessage: string | null = null;

  // Stepper State Models
  step1 = { imei: '', serialNumber: '', oemId: '', modelId: '', vendorRegistrationId: '' };
  step2 = { providerId: '', planId: '', iccid: '', msisdn: '', providerRef: '' };
  step3 = { customerId: '', registrationNumber: '', vehicleType: 'TRUCK', installerName: '' };
  step4 = { stateDepartmentAssociationId: '' };
  currentRequestId = signal<string | null>(null);

  isImeiValid = signal<boolean>(false);

  ngOnInit() {
    this.loadMasters();
    this.loadQueue();
  }

  loadMasters() {
    this.api.get<any[]>('masters/oems').subscribe((data) => this.oems.set(data || []));
    this.api.get<any[]>('masters/models').subscribe((data) => this.models.set(data || []));
    this.api.get<any[]>('masters/vendor-registrations').subscribe((data) => this.vendorRegs.set(data || []));
    this.api.get<any[]>('masters/esim-providers').subscribe((data) => this.providers.set(data || []));
    this.api.get<any[]>('masters/recharge-plans').subscribe((data) => this.plans.set(data || []));
    this.api.get<any>('customers', { limit: 100 }).subscribe((data) => this.customers.set(data.items || []));
    this.api.get<any[]>('masters/state-department-associations').subscribe((data) => this.associations.set(data || []));
  }

  loadQueue() {
    this.api.get<any>('whitelist/requests', { status: 'PENDING_REVIEW' }).subscribe((res) => {
      this.queueRequests.set(res.items || []);
      this.pendingQueueCount.set(res.meta?.total || 0);
    });
  }

  validateImeiInput() {
    this.isImeiValid.set(isValidImei(this.step1.imei));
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
    this.step1.imei = base + checkDigit.toString();
    this.validateImeiInput();
  }

  onOemChange() {
    const oemId = this.step1.oemId;
    this.filteredModels.set(this.models().filter((m) => m.oemId === oemId));
    this.filteredVendorRegs.set(this.vendorRegs().filter((vr) => vr.oemId === oemId));
  }

  onProviderChange() {
    const providerId = this.step2.providerId;
    this.filteredPlans.set(this.plans().filter((p) => p.providerId === providerId));
  }

  checkJurisdictionConflict() {
    this.jurisdictionConflictMessage = null;
    const selectedVr = this.vendorRegs().find((v) => v.id === this.step1.vendorRegistrationId);
    const selectedAssoc = this.associations().find((a) => a.id === this.step4.stateDepartmentAssociationId);

    if (selectedVr && selectedAssoc && selectedVr.stateCode && selectedAssoc.state?.stateCode) {
      if (selectedVr.stateCode.toUpperCase() !== selectedAssoc.state.stateCode.toUpperCase()) {
        this.jurisdictionConflictMessage = `Vendor Registration code "${selectedVr.vendorCode}" is approved for ${selectedVr.stateCode}, but the selected RTO authority is ${selectedAssoc.state.name} (${selectedAssoc.state.stateCode}).`;
      }
    }
  }

  goToStep(step: number) {
    if (step === 4 || step === 5) {
      this.checkJurisdictionConflict();
    }
    this.currentStep.set(step);
  }

  goToNextStep() {
    if (this.currentStep() === 1) {
      if (!this.isImeiValid()) {
        this.toast.error('Please enter a valid 15-digit Luhn IMEI');
        return;
      }
      if (!this.step1.serialNumber || !this.step1.oemId || !this.step1.modelId || !this.step1.vendorRegistrationId) {
        this.toast.error('Please fill in all required Step 1 fields');
        return;
      }
    }
    if (this.currentStep() === 4) {
      this.checkJurisdictionConflict();
    }
    this.currentStep.set(this.currentStep() + 1);
  }

  // Lookup helpers for Step 5 Review
  getOemName(id: string): string {
    return this.oems().find((o) => o.id === id)?.name || id || 'Not selected';
  }

  getModelName(id: string): string {
    return this.models().find((m) => m.id === id)?.modelName || id || 'Not selected';
  }

  getVendorCode(id: string): string {
    const v = this.vendorRegs().find((vr) => vr.id === id);
    return v ? `${v.vendorCode} (${v.stateCode})` : id || 'Not selected';
  }

  getProviderName(id: string): string {
    return this.providers().find((p) => p.id === id)?.name || id || 'Not selected';
  }

  getPlanName(id: string): string {
    const p = this.plans().find((pl) => pl.id === id);
    return p ? `${p.planName} (₹${p.pricePaise / 100})` : 'Default Standard';
  }

  getCustomerName(id: string): string {
    const c = this.customers().find((cu) => cu.id === id);
    return c ? (c.companyName || c.primaryContactName) : 'Unassigned';
  }

  getAssociationName(id: string): string {
    const a = this.associations().find((as) => as.id === id);
    return a ? `${a.state.name} (${a.department.name})` : 'Central AIS-140 Portal';
  }

  saveDraft() {
    const draftPayload = {
      step1: this.step1,
      step2: this.step2,
      step3: this.step3,
      step4: this.step4,
    };

    const idempotencyKey = `draft_${this.step1.imei || Date.now()}`;

    this.api
      .post<any>('whitelist/draft', {
        step: this.currentStep(),
        draftData: draftPayload,
        idempotencyKey,
      })
      .subscribe({
        next: (res) => {
          this.currentRequestId.set(res.id);
          this.toast.success('Stepper draft saved successfully. You can resume anytime.');
        },
      });
  }

  submitCompletedStepper() {
    const draftPayload = {
      step1: this.step1,
      step2: this.step2,
      step3: this.step3,
      step4: this.step4,
    };
    const idempotencyKey = `submit_${this.step1.imei}_${Date.now()}`;

    this.api
      .post<any>('whitelist/draft', {
        step: 5,
        draftData: draftPayload,
        idempotencyKey,
      })
      .subscribe({
        next: (draftRes) => {
          this.api
            .post<any>('whitelist/submit', {
              requestId: draftRes.id,
              idempotencyKey,
              autoApprove: true,
              approvalReason: 'Whitelisted via 5-step stepper console',
            })
            .subscribe({
              next: () => {
                this.toast.success(`Device ${this.step1.imei} approved & projected into Redis Set vltd:active_imeis!`);
                // Reset
                this.step1 = { imei: '', serialNumber: '', oemId: '', modelId: '', vendorRegistrationId: '' };
                this.step2 = { providerId: '', planId: '', iccid: '', msisdn: '', providerRef: '' };
                this.step3 = { customerId: '', registrationNumber: '', vehicleType: 'TRUCK', installerName: '' };
                this.step4 = { stateDepartmentAssociationId: '' };
                this.currentStep.set(1);
              },
            });
        },
      });
  }

  openViewDetails(item: any) {
    this.selectedQueueItem.set(item);
    this.isDetailsModalOpen.set(true);
  }

  openRejectModal(item: any) {
    this.selectedQueueItem.set(item);
    this.rejectionReason = '';
    this.isRejectModalOpen.set(true);
  }

  confirmRejectQueueItem() {
    if (!this.rejectionReason.trim()) {
      this.toast.error('Rejection reason is required.');
      return;
    }

    const item = this.selectedQueueItem();
    this.api
      .put(`whitelist/requests/${item.id}/reject`, { reason: this.rejectionReason })
      .subscribe({
        next: () => {
          this.toast.success(`Rejected whitelist request for device ${item.device?.imei}`);
          this.isRejectModalOpen.set(false);
          this.loadQueue();
        },
        error: (err) => {
          this.toast.error(err?.error?.message || 'Failed to reject request');
        },
      });
  }

  approveQueueItem(item: any) {
    this.api
      .post<any>('whitelist/submit', {
        requestId: item.id,
        idempotencyKey: `approve_${item.id}_${Date.now()}`,
        autoApprove: true,
        approvalReason: 'Approved from operations review queue',
      })
      .subscribe({
        next: () => {
          this.toast.success(`Approved & synchronized device ${item.device?.imei} to Redis!`);
          this.loadQueue();
        },
      });
  }
}
