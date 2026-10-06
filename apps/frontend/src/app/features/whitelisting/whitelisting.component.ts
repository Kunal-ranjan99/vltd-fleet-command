import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { isValidImei } from '@vltd/shared';
import { Ais140CertificateModalComponent } from '../../shared/components/ais140-certificate-modal.component';

@Component({
  selector: 'app-whitelisting',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, Ais140CertificateModalComponent],
  template: `
    <div class="space-y-6 font-sans">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-indigo-600 dark:text-indigo-400">📋</span> AIS-140 Device Whitelisting
            </h2>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60">
              5-Step Regulatory Stepper
            </span>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Complete statutory mapping for MoRTH AIS-140 compliance, eSIM association, and immediate Redis hardware projection.
          </p>
        </div>

        <!-- Mode Tabs -->
        <div class="flex items-center gap-2">
          <a
            routerLink="/unlisted"
            class="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all flex items-center gap-1.5"
            title="Inspect transmitting hardware not yet admitted into database"
          >
            <span>📡</span> Staging Queue
          </a>

          <button
            (click)="activeTab.set('stepper')"
            [ngClass]="{
              'bg-indigo-600 text-white shadow-md shadow-indigo-600/20': activeTab() === 'stepper',
              'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700': activeTab() !== 'stepper'
            }"
            class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
          >
            <span>✨</span> New / Resume Stepper
          </button>

          <button
            (click)="activeTab.set('queue'); loadQueue()"
            [ngClass]="{
              'bg-indigo-600 text-white shadow-md shadow-indigo-600/20': activeTab() === 'queue',
              'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700': activeTab() !== 'queue'
            }"
            class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
          >
            <span>📥</span> Review Queue
            @if (pendingQueueCount() > 0) {
              <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-400 text-slate-950">
                {{ pendingQueueCount() }}
              </span>
            }
          </button>
        </div>
      </div>

      @if (activeTab() === 'stepper') {
        <!-- Modern Premium Stepper Progress Tracker -->
        <div class="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200/90 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs overflow-x-auto">
          <div class="flex items-center justify-between min-w-[620px] max-w-4xl mx-auto relative">
            <!-- Connecting Progress Line -->
            <div class="absolute left-6 right-6 top-5 h-0.5 bg-slate-200 dark:bg-slate-800 -z-0">
              <div
                class="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
                [style.width]="((currentStep() - 1) / 4) * 100 + '%'"
              ></div>
            </div>

            <!-- Step 1 Indicator -->
            <div
              (click)="goToStep(1)"
              class="flex flex-col items-center cursor-pointer group z-10 select-none"
            >
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold text-xs transition-all duration-200 shadow-sm"
                [ngClass]="{
                  'bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-950/60': currentStep() > 1,
                  'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60': currentStep() === 1,
                  'bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-slate-500': currentStep() < 1
                }"
              >
                @if (currentStep() > 1) { <span>✓</span> } @else { <span>1</span> }
              </div>
              <span
                class="mt-2 text-xs font-semibold transition-colors"
                [class.text-indigo-600]="currentStep() === 1"
                [class.dark:text-indigo-400]="currentStep() === 1"
                [class.text-slate-900]="currentStep() > 1"
                [class.dark:text-white]="currentStep() > 1"
                [class.text-slate-400]="currentStep() < 1"
              >
                Hardware Identity
              </span>
              <span class="text-[10px] text-slate-400 font-mono">IMEI & OEM</span>
            </div>

            <!-- Step 2 Indicator -->
            <div
              (click)="goToStep(2)"
              class="flex flex-col items-center cursor-pointer group z-10 select-none"
            >
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold text-xs transition-all duration-200 shadow-sm"
                [ngClass]="{
                  'bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-950/60': currentStep() > 2,
                  'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60': currentStep() === 2,
                  'bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-slate-500': currentStep() < 2
                }"
              >
                @if (currentStep() > 2) { <span>✓</span> } @else { <span>2</span> }
              </div>
              <span
                class="mt-2 text-xs font-semibold transition-colors"
                [class.text-indigo-600]="currentStep() === 2"
                [class.dark:text-indigo-400]="currentStep() === 2"
                [class.text-slate-900]="currentStep() > 2"
                [class.dark:text-white]="currentStep() > 2"
                [class.text-slate-400]="currentStep() < 2"
              >
                eSIM Telecom
              </span>
              <span class="text-[10px] text-slate-400 font-mono">Carrier & Plan</span>
            </div>

            <!-- Step 3 Indicator -->
            <div
              (click)="goToStep(3)"
              class="flex flex-col items-center cursor-pointer group z-10 select-none"
            >
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold text-xs transition-all duration-200 shadow-sm"
                [ngClass]="{
                  'bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-950/60': currentStep() > 3,
                  'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60': currentStep() === 3,
                  'bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-slate-500': currentStep() < 3
                }"
              >
                @if (currentStep() > 3) { <span>✓</span> } @else { <span>3</span> }
              </div>
              <span
                class="mt-2 text-xs font-semibold transition-colors"
                [class.text-indigo-600]="currentStep() === 3"
                [class.dark:text-indigo-400]="currentStep() === 3"
                [class.text-slate-900]="currentStep() > 3"
                [class.dark:text-white]="currentStep() > 3"
                [class.text-slate-400]="currentStep() < 3"
              >
                Customer & Fleet
              </span>
              <span class="text-[10px] text-slate-400 font-mono">Vehicle Plate</span>
            </div>

            <!-- Step 4 Indicator -->
            <div
              (click)="goToStep(4)"
              class="flex flex-col items-center cursor-pointer group z-10 select-none"
            >
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold text-xs transition-all duration-200 shadow-sm"
                [ngClass]="{
                  'bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-950/60': currentStep() > 4,
                  'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60': currentStep() === 4,
                  'bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-slate-500': currentStep() < 4
                }"
              >
                @if (currentStep() > 4) { <span>✓</span> } @else { <span>4</span> }
              </div>
              <span
                class="mt-2 text-xs font-semibold transition-colors"
                [class.text-indigo-600]="currentStep() === 4"
                [class.dark:text-indigo-400]="currentStep() === 4"
                [class.text-slate-900]="currentStep() > 4"
                [class.dark:text-white]="currentStep() > 4"
                [class.text-slate-400]="currentStep() < 4"
              >
                RTO Authority
              </span>
              <span class="text-[10px] text-slate-400 font-mono">State Portal</span>
            </div>

            <!-- Step 5 Indicator -->
            <div
              (click)="goToStep(5)"
              class="flex flex-col items-center cursor-pointer group z-10 select-none"
            >
              <div
                class="w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold text-xs transition-all duration-200 shadow-sm"
                [ngClass]="{
                  'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60': currentStep() === 5,
                  'bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-slate-500': currentStep() < 5
                }"
              >
                <span>5</span>
              </div>
              <span
                class="mt-2 text-xs font-semibold transition-colors"
                [class.text-indigo-600]="currentStep() === 5"
                [class.dark:text-indigo-400]="currentStep() === 5"
                [class.text-slate-400]="currentStep() < 5"
              >
                Review & Project
              </span>
              <span class="text-[10px] text-slate-400 font-mono">Redis Whitelist</span>
            </div>
          </div>
        </div>

        <!-- 2-Column Responsive Layout: Stepper Form + Live Interactive Preview Card -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          <!-- Left Main Form Container (7 Cols on desktop) -->
          <div class="lg:col-span-8 bg-white dark:bg-[#111827] rounded-2xl border border-slate-200/90 dark:border-slate-800/80 p-6 shadow-xs space-y-6">
            
            <!-- STEP 1: HARDWARE & DEVICE IDENTITY -->
            @if (currentStep() === 1) {
              <div class="space-y-5">
                <div class="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider font-mono">Step 1 of 5</span>
                  <h3 class="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    Hardware & Device Identity
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enter the physical tracking device identifiers. Valid 15-digit Luhn checksum is automatically computed.
                  </p>
                </div>

                <div class="space-y-4">
                  <!-- IMEI Input with Checksum Validation & Auto-Generator -->
                  <div>
                    <div class="flex items-center justify-between mb-1.5">
                      <label class="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                        15-Digit Device IMEI <span class="text-rose-500">*</span>
                      </label>
                      <button
                        (click)="generateValidImei()"
                        type="button"
                        class="text-[11px] font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:underline flex items-center gap-1 transition-colors"
                      >
                        ⚡ Generate Valid Luhn IMEI
                      </button>
                    </div>

                    <div class="relative">
                      <input
                        type="text"
                        maxlength="15"
                        [(ngModel)]="step1.imei"
                        (input)="validateImeiInput()"
                        placeholder="e.g. 860240001000999"
                        class="w-full px-3.5 py-2.5 rounded-xl border font-mono text-sm tracking-wider transition-all bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                        [ngClass]="{
                          'border-emerald-500 text-emerald-700 dark:text-emerald-400 focus:ring-2 focus:ring-emerald-500/20': step1.imei && isImeiValid(),
                          'border-rose-400 text-rose-700 dark:text-rose-400 focus:ring-2 focus:ring-rose-500/20': step1.imei && !isImeiValid(),
                          'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500': !step1.imei
                        }"
                      />

                      <div class="absolute right-3 top-2.5">
                        @if (step1.imei && isImeiValid()) {
                          <span class="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                            ✓ Valid Luhn
                          </span>
                        } @else if (step1.imei && !isImeiValid()) {
                          <span class="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-800">
                            ✕ Invalid Checksum
                          </span>
                        }
                      </div>
                    </div>
                    <p class="text-[11px] text-slate-400 mt-1">Must strictly follow the MoRTH 15-digit Luhn mod-10 specification.</p>
                  </div>

                  <!-- Hardware Serial & Manufacturer Grid -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Hardware Serial Number <span class="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        [(ngModel)]="step1.serialNumber"
                        placeholder="e.g. SN-2026-0914"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        OEM Manufacturer <span class="text-rose-500">*</span>
                      </label>
                      <select
                        [(ngModel)]="step1.oemId"
                        (change)="onOemChange()"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="">Select OEM Manufacturer...</option>
                        @for (oem of oems(); track oem.id) {
                          <option [value]="oem.id">{{ oem.name }} ({{ oem.code }})</option>
                        }
                      </select>
                    </div>
                  </div>

                  <!-- Model & Vendor Registration Grid -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Device Model <span class="text-rose-500">*</span>
                      </label>
                      <select
                        [(ngModel)]="step1.modelId"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="">Select Device Model...</option>
                        @for (model of filteredModels(); track model.id) {
                          <option [value]="model.id">{{ model.modelName }} ({{ model.protocolType }})</option>
                        }
                      </select>
                    </div>

                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        State Vendor Registration <span class="text-rose-500">*</span>
                      </label>
                      <select
                        [(ngModel)]="step1.vendorRegistrationId"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="">Select Vendor Certificate...</option>
                        @for (vr of filteredVendorRegs(); track vr.id) {
                          <option [value]="vr.id">{{ vr.vendorCode }} (State: {{ vr.stateCode }}) - {{ vr.certificateRef || 'Approved' }}</option>
                        }
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- STEP 2: eSIM TELECOM SUBSCRIPTION -->
            @if (currentStep() === 2) {
              <div class="space-y-5">
                <div class="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider font-mono">Step 2 of 5</span>
                  <h3 class="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    eSIM Telecom & Connectivity Profile
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Associate the M2M embedded SIM profile, active telecom provider, and commercial data bundle.
                  </p>
                </div>

                <div class="space-y-4">
                  <!-- Provider & Plan Grid -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        eSIM M2M Provider <span class="text-rose-500">*</span>
                      </label>
                      <select
                        [(ngModel)]="step2.providerId"
                        (change)="onProviderChange()"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="">Select eSIM Carrier...</option>
                        @for (p of providers(); track p.id) {
                          <option [value]="p.id">{{ p.name }} ({{ p.code }})</option>
                        }
                      </select>
                    </div>

                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Recharge / Subscription Plan
                      </label>
                      <select
                        [(ngModel)]="step2.planId"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="">Select Active Plan...</option>
                        @for (plan of filteredPlans(); track plan.id) {
                          <option [value]="plan.id">{{ plan.planName }} (₹{{ plan.pricePaise / 100 }})</option>
                        }
                      </select>
                    </div>
                  </div>

                  <!-- ICCID & Phone Number Grid -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        ICCID (20-Digit SIM Chip Identifier)
                      </label>
                      <input
                        type="text"
                        maxlength="20"
                        [(ngModel)]="step2.iccid"
                        placeholder="e.g. 89910009283718293819"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        SIM Mobile Number (MSISDN)
                      </label>
                      <input
                        type="text"
                        maxlength="15"
                        [(ngModel)]="step2.msisdn"
                        placeholder="e.g. +91 98123 45678"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- STEP 3: CUSTOMER & VEHICLE ASSIGNMENT -->
            @if (currentStep() === 3) {
              <div class="space-y-5">
                <div class="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider font-mono">Step 3 of 5</span>
                  <h3 class="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    Customer & Fleet Vehicle Mapping
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bind this hardware device to the owner's legal entity and commercial vehicle registration plate.
                  </p>
                </div>

                <div class="space-y-4">
                  <!-- Customer Selector -->
                  <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Customer Fleet Owner <span class="text-rose-500">*</span>
                    </label>
                    <select
                      [(ngModel)]="step3.customerId"
                      class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      <option value="">Select Existing Customer / Organization...</option>
                      @for (c of customers(); track c.id) {
                        <option [value]="c.id">{{ c.companyName || c.primaryContactName }} ({{ c.phone }})</option>
                      }
                    </select>
                  </div>

                  <!-- Vehicle Registration & Body Type -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Vehicle Registration Plate
                      </label>
                      <div class="relative">
                        <input
                          type="text"
                          [(ngModel)]="step3.registrationNumber"
                          placeholder="e.g. MH 12 RN 4582"
                          class="w-full px-3.5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/30 dark:bg-amber-950/20 text-slate-900 dark:text-white text-sm font-mono font-bold uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                        />
                      </div>
                      <p class="text-[11px] text-slate-400 mt-1">Official RTO RC Plate format.</p>
                    </div>

                    <div>
                      <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Vehicle Body Category
                      </label>
                      <select
                        [(ngModel)]="step3.vehicleType"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="TRUCK">Heavy Commercial Truck (Multi-Axle)</option>
                        <option value="TANKER">Hazardous Goods Tanker (Petroleum/Chemical)</option>
                        <option value="BUS">Passenger School / Staff Bus</option>
                        <option value="TAXI">Commercial Taxi / Cab Fleet</option>
                      </select>
                    </div>
                  </div>

                  <!-- Technician Name -->
                  <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Certified Fitment Technician Name
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="step3.installerName"
                      placeholder="e.g. Ramesh Kumar (Fitment Center #12)"
                      class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            }

            <!-- STEP 4: REGULATORY JURISDICTION & RTO -->
            @if (currentStep() === 4) {
              <div class="space-y-5">
                <div class="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider font-mono">Step 4 of 5</span>
                  <h3 class="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    Statutory Jurisdiction & Department Association
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Designate the state transport department (RTO) or enforcement authority governing this vehicle.
                  </p>
                </div>

                <div class="space-y-4">
                  <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      State Transport Authority (RTO / Police Portal) <span class="text-rose-500">*</span>
                    </label>
                    <select
                      [(ngModel)]="step4.stateDepartmentAssociationId"
                      (change)="checkJurisdictionConflict()"
                      class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      <option value="">Select State Jurisdictional Association...</option>
                      @for (assoc of associations(); track assoc.id) {
                        <option [value]="assoc.id">
                          {{ assoc.state.name }} ({{ assoc.state.stateCode }}) - {{ assoc.department.name }}
                        </option>
                      }
                    </select>
                  </div>

                  <!-- Cross-State Discrepancy Alert -->
                  @if (jurisdictionConflictMessage) {
                    <div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-slate-800 dark:text-slate-200 space-y-1.5">
                      <div class="font-bold flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs">
                        <span class="text-base">⚠️</span> State Vendor Certificate Discrepancy
                      </div>
                      <p class="text-xs text-amber-800 dark:text-amber-300">{{ jurisdictionConflictMessage }}</p>
                      <p class="text-[11px] text-slate-500 dark:text-slate-400">
                        Notice: MoRTH regulations require approved state vendor certification to validate official CMVR 125H fitment certificates.
                      </p>
                    </div>
                  } @else if (step4.stateDepartmentAssociationId) {
                    <div class="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                      <span class="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>
                      <span>Jurisdiction matched with OEM state certification records. Ready for direct compliance feed.</span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- STEP 5: FINAL REVIEW & ATOMIC REDIS PROJECTION -->
            @if (currentStep() === 5) {
              <div class="space-y-5">
                <div class="border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span class="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider font-mono">Step 5 of 5</span>
                  <h3 class="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    Pre-Flight Inspection & Final Authorization
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Verify all mapping records before executing the atomic transactional admission and Redis projection.
                  </p>
                </div>

                <div class="space-y-4">
                  <!-- Section 1 Review Card -->
                  <div class="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                    <div class="flex items-center justify-between">
                      <h4 class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono">
                        <span class="text-indigo-600">●</span> 1. Hardware & Device Identity
                      </h4>
                      <button (click)="goToStep(1)" class="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
                        Edit ✏️
                      </button>
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">IMEI</span>
                        <span class="font-mono font-bold text-indigo-600 dark:text-indigo-400 select-all">{{ step1.imei || '--' }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Serial Number</span>
                        <span class="font-mono text-slate-800 dark:text-slate-200">{{ step1.serialNumber || '--' }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">OEM / Model</span>
                        <span class="font-medium text-slate-800 dark:text-slate-200">{{ getOemName(step1.oemId) }} ({{ getModelName(step1.modelId) }})</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Vendor Reg</span>
                        <span class="font-mono text-slate-700 dark:text-slate-300">{{ getVendorCode(step1.vendorRegistrationId) }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Section 2 Review Card -->
                  <div class="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                    <div class="flex items-center justify-between">
                      <h4 class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono">
                        <span class="text-indigo-600">●</span> 2. eSIM Telecom & Subscription
                      </h4>
                      <button (click)="goToStep(2)" class="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
                        Edit ✏️
                      </button>
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Carrier</span>
                        <span class="font-medium text-slate-800 dark:text-slate-200">{{ getProviderName(step2.providerId) }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Plan</span>
                        <span class="text-slate-800 dark:text-slate-200">{{ getPlanName(step2.planId) }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">MSISDN</span>
                        <span class="font-mono text-slate-700 dark:text-slate-300">{{ step2.msisdn || 'Pending Assignment' }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">ICCID</span>
                        <span class="font-mono text-slate-700 dark:text-slate-300 text-[11px]">{{ step2.iccid || '--' }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Section 3 Review Card -->
                  <div class="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                    <div class="flex items-center justify-between">
                      <h4 class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono">
                        <span class="text-indigo-600">●</span> 3. Fleet Vehicle & Owner
                      </h4>
                      <button (click)="goToStep(3)" class="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
                        Edit ✏️
                      </button>
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Customer Owner</span>
                        <span class="font-medium text-slate-800 dark:text-slate-200">{{ getCustomerName(step3.customerId) }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Registration Plate</span>
                        <span class="font-mono font-bold text-amber-600 dark:text-amber-400">{{ step3.registrationNumber || 'Unassigned' }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Body Type</span>
                        <span class="text-slate-800 dark:text-slate-200">{{ step3.vehicleType }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Technician</span>
                        <span class="text-slate-700 dark:text-slate-300">{{ step3.installerName || 'Field Tech' }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Section 4 Review Card -->
                  <div class="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                    <div class="flex items-center justify-between">
                      <h4 class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono">
                        <span class="text-indigo-600">●</span> 4. Statutory Jurisdiction
                      </h4>
                      <button (click)="goToStep(4)" class="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
                        Edit ✏️
                      </button>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">State Authority</span>
                        <span class="font-medium text-slate-800 dark:text-slate-200">{{ getAssociationName(step4.stateDepartmentAssociationId) }}</span>
                      </div>
                      <div>
                        <span class="text-[10px] text-slate-400 uppercase font-mono block">Compliance Check</span>
                        @if (jurisdictionConflictMessage) {
                          <span class="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                            ⚠️ Cross-State Discrepancy
                          </span>
                        } @else {
                          <span class="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            ✓ Verified Match
                          </span>
                        }
                      </div>
                    </div>
                  </div>

                  <!-- Admission Pre-Flight Banner -->
                  <div class="p-4 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                    <div class="font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-mono">
                      <span>⚡</span> TRANSACTIONAL ADMISSION PRE-FLIGHT
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                      <div class="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                        <span class="text-emerald-500 font-bold">✓</span> Atomic PostgreSQL Commit
                      </div>
                      <div class="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                        <span class="text-emerald-500 font-bold">✓</span> Redis: <code class="text-indigo-600 dark:text-indigo-400">SADD vltd:active_imeis</code>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            }

            <!-- Stepper Action Bottom Bar -->
            <div class="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                @if (currentStep() > 1) {
                  <button
                    (click)="currentStep.set(currentStep() - 1)"
                    type="button"
                    class="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    ← Previous Step
                  </button>
                }
              </div>

              <div class="flex items-center gap-2">
                <button
                  (click)="saveDraft()"
                  type="button"
                  class="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  💾 Save Draft
                </button>

                @if (currentStep() < 5) {
                  <button
                    (click)="goToNextStep()"
                    type="button"
                    class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5"
                  >
                    <span>Next Step</span>
                    <span>→</span>
                  </button>
                } @else {
                  <button
                    (click)="submitCompletedStepper()"
                    type="button"
                    class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5"
                  >
                    <span>✓</span>
                    <span>Approve & Project to Redis Whitelist</span>
                  </button>
                }
              </div>
            </div>

          </div>

          <!-- Right Sidebar: Live Real-Time Fitment Preview Card (5 Cols on desktop) -->
          <div class="lg:col-span-4 space-y-4">
            <div class="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 rounded-2xl p-5 text-white shadow-lg border border-slate-700/60 space-y-4">
              <!-- Card Header -->
              <div class="flex items-center justify-between border-b border-slate-700/60 pb-3">
                <div class="flex items-center gap-2">
                  <div class="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-sm font-bold text-indigo-400 font-mono">
                    ₹
                  </div>
                  <div>
                    <h4 class="text-xs font-bold uppercase tracking-wider font-mono">Live Fitment Pass</h4>
                    <p class="text-[10px] text-slate-400 font-mono">AIS-140 CMVR 125H</p>
                  </div>
                </div>

                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  STEP {{ currentStep() }}/5
                </span>
              </div>

              <!-- Indian Vehicle License Plate Mockup -->
              <div class="p-3 bg-slate-950/80 rounded-xl border border-slate-700/80 space-y-1.5 text-center">
                <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest block">Commercial Vehicle Plate</span>
                <div class="inline-flex items-center justify-center gap-2 px-4 py-1.5 bg-amber-400 text-slate-950 rounded-md border-2 border-slate-950 shadow-inner font-mono font-black text-sm tracking-widest">
                  <span class="text-[9px] px-1 bg-blue-900 text-white rounded font-sans font-bold">IND</span>
                  <span>{{ step3.registrationNumber || 'MH 12 RN 4582' }}</span>
                </div>
              </div>

              <!-- Hardware Attributes List -->
              <div class="space-y-2 text-xs font-mono">
                <div class="flex justify-between items-center py-1 border-b border-slate-800">
                  <span class="text-slate-400">IMEI:</span>
                  <span class="font-bold text-indigo-300 select-all">{{ step1.imei || 'Not entered yet' }}</span>
                </div>

                <div class="flex justify-between items-center py-1 border-b border-slate-800">
                  <span class="text-slate-400">Hardware Serial:</span>
                  <span class="text-slate-200">{{ step1.serialNumber || 'Pending' }}</span>
                </div>

                <div class="flex justify-between items-center py-1 border-b border-slate-800">
                  <span class="text-slate-400">OEM / Model:</span>
                  <span class="text-slate-200">{{ getOemName(step1.oemId) }} / {{ getModelName(step1.modelId) }}</span>
                </div>

                <div class="flex justify-between items-center py-1 border-b border-slate-800">
                  <span class="text-slate-400">eSIM Carrier:</span>
                  <span class="text-slate-200">{{ getProviderName(step2.providerId) }}</span>
                </div>

                <div class="flex justify-between items-center py-1 border-b border-slate-800">
                  <span class="text-slate-400">Body Type:</span>
                  <span class="text-slate-200">{{ step3.vehicleType }}</span>
                </div>

                <div class="flex justify-between items-center py-1">
                  <span class="text-slate-400">Authority:</span>
                  <span class="text-slate-200 text-right truncate max-w-[150px]">{{ getAssociationName(step4.stateDepartmentAssociationId) }}</span>
                </div>
              </div>

              <!-- Live Status Pill -->
              <div class="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono">
                <span class="text-slate-400">Redis Admission:</span>
                @if (step1.imei && isImeiValid()) {
                  <span class="text-emerald-400 font-bold">Ready to Project</span>
                } @else {
                  <span class="text-amber-400 font-bold">Awaiting Valid IMEI</span>
                }
              </div>
            </div>

            <!-- Quick Compliance Help Card -->
            <div class="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800/80 shadow-xs text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <h5 class="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs font-mono">
                <span>🛡️</span> MoRTH Regulatory Standard
              </h5>
              <p class="text-[11px] leading-relaxed">
                Whitelisting projects approved IMEIs directly into the Redis cluster. The high-speed Rust TCP Gateway on port <strong>5001</strong> validates incoming connections against this whitelist.
              </p>
            </div>
          </div>

        </div>
      } @else {
        <!-- Review Queue Table -->
        <div class="glass-panel border border-slate-200/90 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs relative bg-white dark:bg-[#111827]">
          <div class="p-4 border-b border-slate-200/90 dark:border-slate-800/80 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/20">
            <div>
              <h3 class="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-200 font-mono">
                Pending Operations Whitelist Review Queue
              </h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Review submitted fitment certificates awaiting administrative authorization.
              </p>
            </div>
            <button
              (click)="loadQueue()"
              class="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
            >
              🔄 Refresh Queue
            </button>
          </div>

          <div class="overflow-x-auto max-h-[650px] w-full">
            <table class="table min-w-[850px]">
              <thead>
                <tr>
                  <th>IMEI</th>
                  <th>Customer</th>
                  <th>Vehicle Plate</th>
                  <th>Status</th>
                  <th>Redis Sync</th>
                  <th>Submitted At</th>
                  <th class="sticky-action text-right pr-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                @if (queueRequests().length === 0) {
                  <tr>
                    <td colspan="7" class="text-center py-12 text-slate-400 dark:text-slate-500 text-xs">
                      No pending whitelist requests in review queue.
                    </td>
                  </tr>
                } @else {
                  @for (req of queueRequests(); track req.id) {
                    <tr class="group font-mono text-[11px]">
                      <td class="font-bold text-indigo-600 dark:text-indigo-400 select-all">{{ req.device?.imei }}</td>
                      <td class="font-sans text-slate-700 dark:text-slate-300 font-medium">
                        {{ req.device?.customerAssignments?.[0]?.customer?.companyName || req.device?.customerAssignments?.[0]?.customer?.primaryContactName || 'Pending Mapping' }}
                      </td>
                      <td>
                        <span class="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800 font-bold">
                          {{ req.device?.customerAssignments?.[0]?.vehicle?.registrationNumber || 'Unassigned' }}
                        </span>
                      </td>
                      <td>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                          {{ req.status }}
                        </span>
                      </td>
                      <td>
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold" [ngClass]="{
                          'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800': req.redisSyncStatus === 'SYNCHRONIZED',
                          'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-800': req.redisSyncStatus !== 'SYNCHRONIZED'
                        }">
                          {{ req.redisSyncStatus }}
                        </span>
                      </td>
                      <td class="text-slate-500 text-[10px]">{{ req.createdAt | date:'short' }}</td>
                      <td class="sticky-action text-right pr-4">
                        <div class="inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                          <button
                            (click)="openCertificate(req.device?.id)"
                            class="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-md text-[10px] font-semibold transition-colors"
                            title="Print MoRTH AIS-140 Certificate"
                          >
                            🖨️ Cert
                          </button>
                          <button
                            (click)="openViewDetails(req)"
                            class="px-2 py-1 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-md text-[10px] font-semibold transition-colors"
                          >
                            Details
                          </button>
                          <button
                            (click)="approveQueueItem(req)"
                            class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10px] font-semibold transition-colors shadow-xs"
                          >
                            ✓ Approve
                          </button>
                          <button
                            (click)="openRejectModal(req)"
                            class="px-2 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-md text-[10px] font-semibold transition-colors"
                          >
                            ✕ Reject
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

      <!-- Details Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isDetailsModalOpen() }">
        <div class="modal-box bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 max-w-lg text-xs text-slate-800 dark:text-slate-200 shadow-2xl p-6 rounded-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span>📋</span> Whitelist Request Details
            </h3>
            <button (click)="isDetailsModalOpen.set(false)" class="text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold">✕</button>
          </div>

          @if (selectedQueueItem(); as item) {
            <div class="space-y-4 mt-4">
              <div class="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-xs font-mono">
                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">IMEI:</span>
                  <span class="text-indigo-600 dark:text-indigo-400 font-bold">{{ item.device?.imei }}</span>
                </div>
                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">Serial:</span>
                  <span class="text-slate-800 dark:text-slate-200">{{ item.device?.serialNumber }}</span>
                </div>
                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">OEM / Model:</span>
                  <span class="text-slate-700 dark:text-slate-300">{{ item.device?.oem?.name }} ({{ item.device?.model?.modelName }})</span>
                </div>
                <div>
                  <span class="text-slate-400 text-[10px] block font-sans">Vehicle Plate:</span>
                  <span class="text-amber-600 dark:text-amber-400 font-bold">{{ item.device?.customerAssignments?.[0]?.vehicle?.registrationNumber || 'Unassigned' }}</span>
                </div>
              </div>

              <div>
                <span class="text-slate-400 block mb-1">State Department Authority:</span>
                <p class="text-slate-900 dark:text-white font-medium">
                  {{ item.association?.state?.name || 'Standard Central' }} - {{ item.association?.department?.name || 'Transport RTO' }}
                </p>
              </div>

              <div>
                <span class="text-slate-400 block mb-1">Assigned Customer Profile:</span>
                <p class="text-slate-900 dark:text-white font-medium">
                  {{ item.device?.customerAssignments?.[0]?.customer?.companyName || item.device?.customerAssignments?.[0]?.customer?.primaryContactName || 'None' }}
                </p>
              </div>
            </div>
          }

          <div class="modal-action border-t border-slate-100 dark:border-slate-800 pt-3 mt-4">
            <button (click)="isDetailsModalOpen.set(false)" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors">Close</button>
          </div>
        </div>
      </dialog>

      <!-- Queue Reject Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isRejectModalOpen() }">
        <div class="modal-box bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 max-w-md text-xs text-slate-800 dark:text-slate-200 shadow-2xl p-6 rounded-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 font-mono">
              <span class="text-rose-500">✕</span> Reject Whitelist Request
            </h3>
            <button (click)="isRejectModalOpen.set(false)" class="text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold">✕</button>
          </div>

          <p class="text-slate-600 dark:text-slate-400 mt-3">
            Rejecting this request will mark it as REJECTED and release device <strong class="text-indigo-600 dark:text-indigo-400 font-mono">{{ selectedQueueItem()?.device?.imei }}</strong> back to available inventory.
          </p>

          <div class="mt-4">
            <label class="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Rejection Reason *</label>
            <textarea
              [(ngModel)]="rejectionReason"
              rows="3"
              placeholder="e.g. Mismatched chassis number, incorrect state jurisdiction, or failed physical inspection"
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            ></textarea>
          </div>

          <div class="modal-action border-t border-slate-100 dark:border-slate-800 pt-3 mt-4 flex justify-end gap-2">
            <button (click)="isRejectModalOpen.set(false)" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors">Cancel</button>
            <button (click)="confirmRejectQueueItem()" class="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-rose-600/20 transition-all">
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
  private route = inject(ActivatedRoute);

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

    // Check for pre-filled IMEI from Hardware Staging Queue
    this.route.queryParams.subscribe((params) => {
      if (params['imei']) {
        this.step1.imei = params['imei'];
        this.step1.serialNumber = `SN-${params['imei'].slice(-6)}`;
        this.validateImeiInput();
        this.activeTab.set('stepper');
        this.currentStep.set(1);
        this.toast.info(`Pre-filled IMEI ${params['imei']} from Hardware Staging Queue`);
      }
    });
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

  // Lookup helpers for Step 5 Review and Live Preview Card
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
                // Reset form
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
