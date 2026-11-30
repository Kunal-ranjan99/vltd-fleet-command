import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-customers',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-base-300">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-base-content flex items-center gap-2">
            Customer Fleet Directory & CRM
            <span class="badge badge-sm badge-info font-mono">{{ customers().length }} accounts</span>
          </h2>
          <p class="text-xs text-base-content/60">Manage fleet transport owners, vehicles, service agreements, and unified timelines</p>
        </div>

        <div class="flex items-center gap-2">
          <button (click)="openCreateCustomerModal()" class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20">
            + New Customer Profile
          </button>
        </div>
      </div>

      <!-- Search & Filters -->
      <div class="glass-panel p-3 rounded-2xl border border-base-300 flex items-center justify-between gap-3">
        <div class="flex-1 max-w-md">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (keyup.enter)="loadCustomers()"
            placeholder="Search company name, contact, phone, GSTIN..."
            class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary text-xs"
          />
        </div>
        <button (click)="loadCustomers()" class="btn btn-primary btn-sm text-xs">Search</button>
      </div>

      <!-- Main Layout: Grid of Customer Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (c of customers(); track c.id) {
          <div class="glass-panel border border-base-300 rounded-2xl p-5 shadow-sm hover:border-primary/40 hover:shadow-md transition-all flex flex-col justify-between space-y-4" [ngClass]="{ 'bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-500': justUpdatedId() === c.id }">
            <div>
              <div class="flex items-center justify-between">
                <span class="badge badge-xs font-mono font-bold" [ngClass]="c.type === 'BUSINESS' ? 'badge-primary' : 'badge-neutral'">
                  {{ c.type }}
                </span>
                <span class="text-[10px] text-base-content/50 font-mono">{{ c.gstin || 'No GSTIN' }}</span>
              </div>

              <h3 class="font-bold text-sm text-base-content mt-2">{{ c.companyName || c.primaryContactName }}</h3>
              <p class="text-xs text-base-content/70 mt-0.5">Contact: <span class="font-medium text-base-content">{{ c.primaryContactName }}</span> ({{ c.phone }})</p>
              <p class="text-[11px] text-base-content/50 mt-1 line-clamp-1">📍 {{ c.billingAddress || 'India' }}</p>
            </div>

            <!-- Stats Bar -->
            <div class="grid grid-cols-3 gap-2 text-center text-xs font-mono bg-base-200/60 p-2.5 rounded-xl border border-base-300/80">
              <div>
                <span class="text-[10px] text-base-content/60 block font-sans">Vehicles</span>
                <span class="font-bold text-base-content">{{ c._count?.vehicles || 0 }}</span>
              </div>
              <div>
                <span class="text-[10px] text-base-content/60 block font-sans">Devices</span>
                <span class="font-bold text-primary">{{ c._count?.deviceAssignments || 0 }}</span>
              </div>
              <div>
                <span class="text-[10px] text-base-content/60 block font-sans">Tickets</span>
                <span class="font-bold text-warning">{{ c._count?.serviceTickets || 0 }}</span>
              </div>
            </div>

            <!-- Actions -->
            <div class="pt-2 border-t border-base-300 flex justify-between items-center text-xs">
              <span class="text-[11px] text-base-content/50">Owner: {{ c.accountOwner?.fullName || 'Admin' }}</span>
              <div class="flex items-center gap-1.5">
                <button (click)="openCredentialsModal(c)" class="btn btn-xs btn-outline border-emerald-500/50 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400 font-medium" title="Mobile App Credentials & WhatsApp Invite">
                  🔑 App Access
                </button>
                <button (click)="openEditCustomerModal(c)" class="btn btn-xs btn-outline border-base-300 text-base-content hover:bg-base-200" title="Edit Customer Details">
                  ✏️ Edit
                </button>
                <button (click)="open360Drawer(c.id)" class="btn btn-xs btn-outline border-base-300 text-primary hover:bg-primary/10">
                  View 360 →
                </button>
              </div>
            </div>
          </div>
        }
      </div>

      <!-- Create New Customer Dialog Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isCreateModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-xl text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-primary">{{ isEditMode() ? '✏️' : '👤' }}</span>
              {{ isEditMode() ? 'Edit Customer Profile' : 'Create New Customer Profile' }}
            </h3>
            <button (click)="closeCreateModal()" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <div class="space-y-3.5 mt-4 text-xs font-sans">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Customer Type *</label>
                <select
                  [(ngModel)]="newCustomer.type"
                  class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary"
                >
                  <option value="BUSINESS">BUSINESS (Fleet / Logistics Co.)</option>
                  <option value="INDIVIDUAL">INDIVIDUAL (Vehicle Owner)</option>
                </select>
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Company / Fleet Trade Name *</label>
                <input
                  type="text"
                  [(ngModel)]="newCustomer.companyName"
                  placeholder="e.g. Mahavir Roadlines Pvt Ltd"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Primary Contact Person *</label>
                <input
                  type="text"
                  [(ngModel)]="newCustomer.primaryContactName"
                  placeholder="e.g. Rajesh Kumar"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
                />
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Primary Phone (10 digits) *</label>
                <input
                  type="text"
                  [(ngModel)]="newCustomer.phone"
                  placeholder="e.g. 9876543210"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-mono focus:bg-base-100 focus:border-primary"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">WhatsApp Number</label>
                <input
                  type="text"
                  [(ngModel)]="newCustomer.whatsappNumber"
                  placeholder="Leave empty to use phone"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-mono focus:bg-base-100 focus:border-primary"
                />
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Email Address</label>
                <input
                  type="email"
                  [(ngModel)]="newCustomer.email"
                  placeholder="e.g. billing@mahavirlogistics.in"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">GSTIN Number</label>
                <input
                  type="text"
                  maxlength="15"
                  [(ngModel)]="newCustomer.gstin"
                  placeholder="e.g. 07AAAAA0000A1Z5"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-mono uppercase focus:bg-base-100 focus:border-primary"
                />
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Billing City & State</label>
                <input
                  type="text"
                  [(ngModel)]="newCustomer.billingAddress"
                  placeholder="e.g. Transport Nagar, Delhi"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
                />
              </div>
            </div>
          </div>

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="closeCreateModal()" class="btn btn-ghost btn-sm text-xs text-base-content/70">Cancel</button>
            <button
              [disabled]="isSubmitting() || !isCustomerFormValid()"
              (click)="submitCreateCustomer()"
              class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
            >
              @if (isSubmitting()) {
                <span class="loading loading-spinner loading-xs"></span>
              }
              {{ isEditMode() ? 'Save Changes →' : 'Save Customer' }}
            </button>
          </div>
        </div>
      </dialog>

      <!-- Mobile App Login Credentials & WhatsApp Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isCredentialsModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-lg text-base-content shadow-2xl p-6">
          @if (activeCredentials(); as creds) {
            <!-- Modal Header -->
            <div class="flex items-center justify-between pb-3 border-b border-base-300">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xl font-bold">
                  📱
                </div>
                <div>
                  <h3 class="font-bold text-sm text-base-content font-mono flex items-center gap-2">
                    Mobile App Credentials & WhatsApp
                    @if (creds.isNew) {
                      <span class="badge badge-xs badge-success">Generated</span>
                    }
                  </h3>
                  <p class="text-[11px] text-base-content/60">
                    {{ creds.companyName || creds.customerName }}
                  </p>
                </div>
              </div>
              <button (click)="closeCredentialsModal()" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
            </div>

            <!-- Content Area -->
            <div class="space-y-3.5 my-4">
              <!-- Notice Banner -->
              <div class="p-3 rounded-xl bg-base-200/60 border border-base-300/80 text-xs flex items-start gap-2.5">
                <span class="text-base text-primary">ℹ️</span>
                <div class="text-[11px] text-base-content/80 leading-relaxed">
                  The customer logs into the mobile app using their <strong>10-digit mobile number</strong> as the username.
                  Share their login credentials directly on WhatsApp or copy them below.
                </div>
              </div>

              <!-- Username Card -->
              <div class="bg-base-200/40 p-3 rounded-xl border border-base-300 space-y-1.5">
                <div class="flex items-center justify-between text-xs font-medium text-base-content/70">
                  <span>Username (Mobile Number)</span>
                  <span class="badge badge-xs badge-success text-[10px]">Mandatory Mobile ID</span>
                </div>
                <div class="flex items-center gap-2">
                  <input
                    type="text"
                    [value]="creds.username"
                    readonly
                    class="input input-bordered input-sm w-full font-mono font-bold text-sm bg-base-100 text-base-content"
                  />
                  <button
                    (click)="copyToClipboard(creds.username, 'Mobile username')"
                    class="btn btn-sm btn-outline border-base-300 text-xs"
                    title="Copy Username"
                  >
                    📋 Copy
                  </button>
                </div>
              </div>

              <!-- Password Card -->
              <div class="bg-base-200/40 p-3 rounded-xl border border-base-300 space-y-1.5">
                <div class="flex items-center justify-between text-xs font-medium text-base-content/70">
                  <span>Password</span>
                  <div class="flex items-center gap-2">
                    @if (creds.password) {
                      <button
                        (click)="togglePasswordVisibility()"
                        class="text-[11px] text-primary hover:underline cursor-pointer"
                      >
                        {{ passwordVisible() ? '🙈 Hide' : '👁️ Show' }}
                      </button>
                      <span class="badge badge-xs badge-warning text-[10px]">Auto-Generated</span>
                    }
                  </div>
                </div>

                @if (creds.password) {
                  <div class="flex items-center gap-2">
                    <input
                      [type]="passwordVisible() ? 'text' : 'password'"
                      [value]="creds.password"
                      readonly
                      class="input input-bordered input-sm w-full font-mono font-bold text-sm bg-base-100 text-emerald-600 dark:text-emerald-400"
                    />
                    <button
                      (click)="copyToClipboard(creds.password, 'Password')"
                      class="btn btn-sm btn-outline border-base-300 text-xs"
                      title="Copy Password"
                    >
                      📋 Copy
                    </button>
                  </div>
                } @else {
                  <div class="p-3 bg-base-100 rounded-lg border border-dashed border-base-300 flex items-center justify-between">
                    <span class="text-xs text-base-content/60 font-mono">Password stored securely (hashed)</span>
                    <button
                      [disabled]="isRegenerating()"
                      (click)="regeneratePassword(creds.customerId)"
                      class="btn btn-xs btn-primary text-xs"
                    >
                      @if (isRegenerating()) {
                        <span class="loading loading-spinner loading-xs"></span>
                      }
                      ⚡ Generate / Reset
                    </button>
                  </div>
                }
              </div>

              <!-- Login URL / Server -->
              <div class="text-[11px] text-base-content/60 flex items-center justify-between px-1">
                <span>Portal: <code class="font-mono text-primary font-bold">{{ portalUrl }}/</code></span>
                <span>WhatsApp: <code class="font-mono">+91 {{ creds.whatsappNumber || creds.phone }}</code></span>
              </div>

              <!-- Formatted WhatsApp Message Preview -->
              <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                <div class="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <span class="flex items-center gap-1.5">💬 WhatsApp Message Preview</span>
                  <button
                    (click)="copyToClipboard(getFormattedMessage(creds), 'Complete WhatsApp message')"
                    class="text-[11px] text-emerald-600 dark:text-emerald-300 hover:underline font-normal cursor-pointer"
                  >
                    📋 Copy Text
                  </button>
                </div>
                <div class="p-2.5 bg-base-100 rounded-lg border border-base-300 text-xs font-mono text-base-content/80 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                  {{ getFormattedMessage(creds) }}
                </div>
              </div>
            </div>

            <!-- Modal Actions -->
            <div class="modal-action border-t border-base-300 pt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                [disabled]="isRegenerating()"
                (click)="regeneratePassword(creds.customerId)"
                class="btn btn-outline btn-warning btn-sm text-xs"
                title="Generate a brand new password and update login"
              >
                @if (isRegenerating()) {
                  <span class="loading loading-spinner loading-xs"></span>
                }
                🔄 Regenerate Password
              </button>

              <div class="flex items-center gap-2">
                <button (click)="closeCredentialsModal()" class="btn btn-ghost btn-sm text-xs">
                  Close
                </button>

                <button
                  (click)="shareOnWhatsApp(creds)"
                  class="btn btn-sm bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-1.5"
                >
                  <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                  </svg>
                  Share on WhatsApp
                </button>
              </div>
            </div>
          }
        </div>
      </dialog>

      <!-- Customer 360 Full Profile Drawer (Z-Index 50 with Backdrop) -->
      @if (isDrawerOpen()) {
        <div class="fixed inset-0 z-50 overflow-hidden">
          <!-- Backdrop Overlay -->
          <div (click)="closeDrawer()" class="absolute inset-0 bg-base-content/30 backdrop-blur-sm transition-opacity"></div>

          <div class="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div class="w-screen max-w-3xl bg-base-100 border-l border-base-300 shadow-2xl flex flex-col h-full text-base-content">
              @if (selectedProfile(); as p) {
                <!-- Header -->
                <div class="p-5 border-b border-base-300 bg-base-200/50 flex items-center justify-between">
                  <div>
                    <div class="flex items-center gap-2">
                      <h3 class="font-bold text-lg text-base-content">
                        {{ p.companyName || p.primaryContactName }}
                      </h3>
                      <span class="badge badge-sm badge-info font-mono">{{ p.type }}</span>
                    </div>
                    <p class="text-xs text-base-content/60 mt-1">
                      Contact: {{ p.primaryContactName }} · Phone: {{ p.phone }} · GSTIN: {{ p.gstin || 'None' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    <button (click)="openCredentialsModal(p)" class="btn btn-outline btn-xs font-mono border-emerald-500/50 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400">
                      🔑 App Access & WhatsApp
                    </button>
                    <button (click)="openEditCustomerModal(p)" class="btn btn-outline btn-xs font-mono">
                      ✏️ Edit Profile
                    </button>
                    <button (click)="closeDrawer()" class="btn btn-ghost btn-sm text-base-content/60 hover:text-base-content">✕</button>
                  </div>
                </div>

                <!-- KPI Metric Highlights -->
                <div class="grid grid-cols-4 gap-2.5 p-4 border-b border-base-300 bg-base-200/30 text-xs font-mono">
                  <div class="bg-base-100 p-2.5 rounded-xl border border-base-300 text-center shadow-xs">
                    <span class="text-[10px] text-base-content/60 block font-sans">Active Devices</span>
                    <span class="text-base font-bold text-primary">{{ p.stats.activeDevicesCount }}</span>
                  </div>
                  <div class="bg-base-100 p-2.5 rounded-xl border border-base-300 text-center shadow-xs">
                    <span class="text-[10px] text-base-content/60 block font-sans">Vehicles Fleet</span>
                    <span class="text-base font-bold text-base-content">{{ p.stats.totalVehicles }}</span>
                  </div>
                  <div class="bg-base-100 p-2.5 rounded-xl border border-base-300 text-center shadow-xs">
                    <span class="text-[10px] text-base-content/60 block font-sans">Renewals Due</span>
                    <span class="text-base font-bold text-warning">{{ p.stats.renewalsDueCount }}</span>
                  </div>
                  <div class="bg-base-100 p-2.5 rounded-xl border border-base-300 text-center shadow-xs">
                    <span class="text-[10px] text-base-content/60 block font-sans">Total Paid</span>
                    <span class="text-base font-bold text-success">₹{{ p.stats.totalPaidInr | number:'1.0-0' }}</span>
                  </div>
                </div>

                <!-- Navigation Tabs inside 360 View -->
                <div class="flex border-b border-base-300 px-4 bg-base-200/40 text-xs font-medium">
                  <button
                    (click)="activeTab = 'devices'"
                    [class.border-primary]="activeTab === 'devices'"
                    [class.text-primary]="activeTab === 'devices'"
                    class="py-3 px-3 border-b-2 border-transparent text-base-content/60 hover:text-base-content transition-colors font-semibold"
                  >
                    Devices & Vehicles ({{ p.deviceAssignments?.length || 0 }})
                  </button>
                  <button
                    (click)="activeTab = 'payments'"
                    [class.border-primary]="activeTab === 'payments'"
                    [class.text-primary]="activeTab === 'payments'"
                    class="py-3 px-3 border-b-2 border-transparent text-base-content/60 hover:text-base-content transition-colors font-semibold"
                  >
                    Payments & Receipts ({{ p.paymentReceipts?.length || 0 }})
                  </button>
                  <button
                    (click)="activeTab = 'tickets'"
                    [class.border-primary]="activeTab === 'tickets'"
                    [class.text-primary]="activeTab === 'tickets'"
                    class="py-3 px-3 border-b-2 border-transparent text-base-content/60 hover:text-base-content transition-colors font-semibold"
                  >
                    Service Tickets ({{ p.serviceTickets?.length || 0 }})
                  </button>
                  <button
                    (click)="activeTab = 'timeline'"
                    [class.border-primary]="activeTab === 'timeline'"
                    [class.text-primary]="activeTab === 'timeline'"
                    class="py-3 px-3 border-b-2 border-transparent text-base-content/60 hover:text-base-content transition-colors font-semibold"
                  >
                    Activity Timeline
                  </button>
                </div>

                <!-- Drawer Body Scroll Area -->
                <div class="flex-1 overflow-y-auto p-5 space-y-4">
                  <!-- TAB 1: Devices & Vehicles -->
                  @if (activeTab === 'devices') {
                    <div class="border border-base-300 rounded-xl overflow-x-auto">
                      <table class="table table-xs min-w-[650px]">
                        <thead class="bg-base-200 text-base-content/70 font-mono">
                          <tr>
                            <th>Vehicle Reg</th>
                            <th>Device IMEI</th>
                            <th>OEM / Model</th>
                            <th>Device Status</th>
                            <th>Whitelist Status</th>
                            <th>Subscription</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-base-200">
                          @if (!p.deviceAssignments || p.deviceAssignments.length === 0) {
                            <tr>
                              <td colspan="6" class="text-center py-6 text-base-content/40 text-xs">
                                No assigned devices found for this customer.
                              </td>
                            </tr>
                          } @else {
                            @for (a of p.deviceAssignments; track a.id) {
                              <tr class="font-mono text-[11px] hover:bg-base-200/50">
                                <td class="font-bold text-warning">{{ a.vehicle?.registrationNumber || '-' }}</td>
                                <td class="text-primary font-bold">{{ a.device?.imei }}</td>
                                <td class="font-sans text-xs">
                                  <span class="text-base-content font-medium">{{ a.device?.oem?.name }}</span>
                                  <span class="text-base-content/60 text-[10px] block">{{ a.device?.model?.modelName }}</span>
                                </td>
                                <td>
                                  <!-- Separate Device Hardware Status -->
                                  <span class="badge badge-xs font-sans font-semibold" [ngClass]="a.device?.status === 'INSTALLED' ? 'badge-success' : 'badge-neutral'">
                                    {{ a.device?.status || 'INSTALLED' }}
                                  </span>
                                </td>
                                <td>
                                  <!-- Separate Whitelist Compliance Status -->
                                  <span class="badge badge-xs badge-info font-sans">
                                    Approved
                                  </span>
                                </td>
                                <td>
                                  <!-- Separate Subscription Validity Status -->
                                  @if (a.device?.esimProfiles?.[0]?.subscriptions?.[0]; as sub) {
                                    <div class="font-sans text-[11px]">
                                      <span class="badge badge-xs badge-success">Active</span>
                                      <div class="text-[10px] text-base-content/60 mt-0.5">Exp: {{ sub.validityExpiry | date:'dd MMM yyyy' }}</div>
                                    </div>
                                  } @else {
                                    <span class="badge badge-xs badge-warning">No Plan</span>
                                  }
                                </td>
                              </tr>
                            }
                          }
                        </tbody>
                      </table>
                    </div>
                  }

                  <!-- TAB 2: Payments & Receipts -->
                  @if (activeTab === 'payments') {
                    <div class="border border-base-300 rounded-xl overflow-x-auto">
                      <table class="table table-xs min-w-[600px]">
                        <thead class="bg-base-200 text-base-content/70 font-mono">
                          <tr>
                            <th>Receipt #</th>
                            <th>Date</th>
                            <th>Amount (INR)</th>
                            <th>Mode</th>
                            <th>Reference / UTR</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-base-200">
                          @if (!p.paymentReceipts || p.paymentReceipts.length === 0) {
                            <tr>
                              <td colspan="6" class="text-center py-6 text-base-content/40 text-xs">
                                No payment receipts recorded yet.
                              </td>
                            </tr>
                          } @else {
                            @for (r of p.paymentReceipts; track r.id) {
                              <tr class="font-mono text-[11px] hover:bg-base-200/50">
                                <td class="font-bold text-primary">{{ r.receiptNumber }}</td>
                                <td class="text-base-content/80 font-sans">{{ r.paymentDate | date:'mediumDate' }}</td>
                                <td class="font-bold text-success">₹{{ (r.amountPaise / 100) | number:'1.2-2' }}</td>
                                <td class="font-sans text-xs text-base-content/80">{{ r.paymentMode }}</td>
                                <td class="text-base-content/60">{{ r.transactionReference || '-' }}</td>
                                <td>
                                  <span class="badge badge-xs font-sans font-semibold" [ngClass]="r.status === 'POSTED' ? 'badge-success' : 'badge-warning'">
                                    {{ r.status }}
                                  </span>
                                </td>
                              </tr>
                            }
                          }
                        </tbody>
                      </table>
                    </div>
                  }

                  <!-- TAB 3: Service Tickets -->
                  @if (activeTab === 'tickets') {
                    <div class="border border-base-300 rounded-xl overflow-x-auto">
                      <table class="table table-xs min-w-[550px]">
                        <thead class="bg-base-200 text-base-content/70 font-mono">
                          <tr>
                            <th>Ticket #</th>
                            <th>Title</th>
                            <th>Priority</th>
                            <th>Status</th>
                            <th>Created</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-base-200">
                          @if (!p.serviceTickets || p.serviceTickets.length === 0) {
                            <tr>
                              <td colspan="5" class="text-center py-6 text-base-content/40 text-xs">
                                No service tickets recorded for this customer.
                              </td>
                            </tr>
                          } @else {
                            @for (t of p.serviceTickets; track t.id) {
                              <tr class="font-mono text-[11px] hover:bg-base-200/50">
                                <td class="font-bold text-primary">{{ t.ticketNumber }}</td>
                                <td class="font-sans text-xs text-base-content font-medium">{{ t.title }}</td>
                                <td>
                                  <span class="badge badge-xs font-sans font-semibold" [ngClass]="t.priority === 'URGENT' || t.priority === 'HIGH' ? 'badge-error' : 'badge-neutral'">
                                    {{ t.priority }}
                                  </span>
                                </td>
                                <td>
                                  <span class="badge badge-xs font-sans font-semibold" [ngClass]="t.status === 'RESOLVED' ? 'badge-success' : 'badge-warning'">
                                    {{ t.status }}
                                  </span>
                                </td>
                                <td class="text-base-content/60 font-sans text-xs">{{ t.createdAt | date:'shortDate' }}</td>
                              </tr>
                            }
                          }
                        </tbody>
                      </table>
                    </div>
                  }

                  <!-- TAB 4: Unified Activity Timeline -->
                  @if (activeTab === 'timeline') {
                    <div class="space-y-2">
                      @if (!p.timelineEvents || p.timelineEvents.length === 0) {
                        <p class="text-center py-6 text-base-content/40 text-xs">No activity logged yet.</p>
                      } @else {
                        @for (event of p.timelineEvents; track event.id) {
                          <div class="p-3 bg-base-200/50 border border-base-300 rounded-xl text-xs flex justify-between items-start">
                            <div>
                              <span class="font-semibold text-base-content">{{ event.title }}</span>
                              <p class="text-[11px] text-base-content/70 mt-0.5">{{ event.description }}</p>
                            </div>
                            <span class="text-[10px] text-base-content/50 font-mono ml-4 shrink-0">{{ event.createdAt | date:'short' }}</span>
                          </div>
                        }
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CustomersComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  customers = signal<any[]>([]);
  searchQuery = '';

  isDrawerOpen = signal<boolean>(false);
  selectedProfile = signal<any>(null);
  activeTab: 'devices' | 'payments' | 'tickets' | 'timeline' = 'devices';

  // Create & Edit Modal
  isCreateModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  editingCustomerId = signal<string | null>(null);
  justUpdatedId = signal<string | null>(null);
  isSubmitting = signal<boolean>(false);
  portalUrl = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://fleet.novaiq.in';

  flashUpdated(id: string) {
    this.justUpdatedId.set(id);
    setTimeout(() => {
      if (this.justUpdatedId() === id) {
        this.justUpdatedId.set(null);
      }
    }, 2000);
  }

  newCustomer = {
    type: 'BUSINESS',
    companyName: '',
    primaryContactName: '',
    phone: '',
    whatsappNumber: '',
    email: '',
    gstin: '',
    billingAddress: '',
  };

  ngOnInit() {
    this.loadCustomers();
  }

  loadCustomers() {
    this.api
      .get<any>('customers', {
        search: this.searchQuery,
        limit: 50,
      })
      .subscribe({
        next: (res) => this.customers.set(res.items || []),
      });
  }

  open360Drawer(customerId: string) {
    this.api.get<any>(`customers/${customerId}`).subscribe({
      next: (profile) => {
        this.selectedProfile.set(profile);
        this.activeTab = 'devices';
        this.isDrawerOpen.set(true);
      },
    });
  }

  closeDrawer() {
    this.isDrawerOpen.set(false);
  }

  openCreateCustomerModal() {
    this.isEditMode.set(false);
    this.editingCustomerId.set(null);
    this.newCustomer = {
      type: 'BUSINESS',
      companyName: '',
      primaryContactName: '',
      phone: '',
      whatsappNumber: '',
      email: '',
      gstin: '',
      billingAddress: '',
    };
    this.isCreateModalOpen.set(true);
  }

  openEditCustomerModal(c: any) {
    this.isEditMode.set(true);
    this.editingCustomerId.set(c.id);
    this.newCustomer = {
      type: c.type || 'BUSINESS',
      companyName: c.companyName || '',
      primaryContactName: c.primaryContactName || '',
      phone: c.phone || '',
      whatsappNumber: c.whatsappNumber || '',
      email: c.email || '',
      gstin: c.gstin || '',
      billingAddress: c.billingAddress || '',
    };
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal() {
    this.isCreateModalOpen.set(false);
  }

  isCustomerFormValid(): boolean {
    const hasName = this.newCustomer.type === 'BUSINESS' ? !!this.newCustomer.companyName.trim() : true;
    const hasContact = !!this.newCustomer.primaryContactName.trim();
    const hasPhone = /^\d{10}$/.test(this.newCustomer.phone.trim());
    return hasName && hasContact && hasPhone;
  }

  submitCreateCustomer() {
    if (!this.isCustomerFormValid()) {
      this.toast.error('Please enter valid contact name, 10-digit phone number, and company name.');
      return;
    }

    this.isSubmitting.set(true);

    if (this.isEditMode()) {
      const id = this.editingCustomerId();
      if (!id) return;

      this.api.put(`customers/${id}`, this.newCustomer).subscribe({
        next: (updated: any) => {
          this.toast.success('Customer profile updated successfully');
          this.isSubmitting.set(false);
          this.closeCreateModal();
          this.customers.update((list) =>
            list.map((c) => (c.id === id ? { ...c, ...this.newCustomer, ...updated } : c))
          );
          this.flashUpdated(id);
          this.loadCustomers();
          if (this.isDrawerOpen() && this.selectedProfile()?.id === id) {
            this.open360Drawer(id);
          }
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.toast.error(err?.error?.message || 'Failed to update customer');
        },
      });
    } else {
      this.api.post('customers', this.newCustomer).subscribe({
        next: (created: any) => {
          this.toast.success('Customer profile created successfully');
          this.isSubmitting.set(false);
          this.closeCreateModal();
          if (created && created.id) {
            this.customers.update((list) => [created, ...list]);
            this.flashUpdated(created.id);
          }
          this.loadCustomers();

          // Auto-display credentials modal with 1-click WhatsApp share
          if (created?.credentials) {
            this.activeCredentials.set({
              customerId: created.id,
              customerName: created.credentials.customerName || created.credentials.name || created.primaryContactName,
              companyName: created.companyName,
              username: created.credentials.username,
              password: created.credentials.password,
              phone: created.credentials.phone,
              whatsappNumber: created.credentials.whatsappNumber,
              waLink: created.credentials.waLink,
              message: created.credentials.message,
              isNew: true,
            });
            this.passwordVisible.set(true);
            this.isCredentialsModalOpen.set(true);
          }
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.toast.error(err?.error?.message || 'Failed to create customer');
        },
      });
    }
  }

  // Credentials Modal State & Actions
  isCredentialsModalOpen = signal<boolean>(false);
  activeCredentials = signal<any | null>(null);
  isRegenerating = signal<boolean>(false);
  passwordVisible = signal<boolean>(true);

  openCredentialsModal(c: any) {
    const rawPhone = c.phone || '';
    const digits = rawPhone.replace(/\D/g, '');
    const cleanPhone = digits.length >= 10 ? digits.slice(-10) : digits;
    const wa = (c.whatsappNumber || rawPhone).replace(/\D/g, '');
    const cleanWa = wa.length === 10 ? `91${wa}` : wa;
    const customerName = c.primaryContactName || c.companyName || 'Customer';

    this.activeCredentials.set({
      customerId: c.id,
      customerName,
      companyName: c.companyName,
      username: cleanPhone,
      password: '',
      phone: cleanPhone,
      whatsappNumber: wa,
      cleanWa,
      waLink: `https://wa.me/${cleanWa}`,
      isNew: false,
    });
    this.passwordVisible.set(true);
    this.isCredentialsModalOpen.set(true);

    this.api.get<any>(`customers/${c.id}/credentials-info`).subscribe({
      next: (info) => {
        if (this.activeCredentials()?.customerId === c.id) {
          this.activeCredentials.update((prev) => ({
            ...prev,
            ...info,
            username: info.username || cleanPhone,
          }));
        }
      },
      error: () => {},
    });
  }

  closeCredentialsModal() {
    this.isCredentialsModalOpen.set(false);
  }

  togglePasswordVisibility() {
    this.passwordVisible.update((v) => !v);
  }

  regeneratePassword(customerId: string) {
    this.isRegenerating.set(true);
    this.api.post<any>(`customers/${customerId}/regenerate-credentials`, {}).subscribe({
      next: (res) => {
        this.isRegenerating.set(false);
        this.activeCredentials.set({
          ...res,
          isNew: true,
        });
        this.passwordVisible.set(true);
        this.toast.success('New password generated & updated successfully!');
      },
      error: (err) => {
        this.isRegenerating.set(false);
        this.toast.error(err?.error?.message || 'Failed to regenerate credentials');
      },
    });
  }

  getFormattedMessage(creds: any): string {
    if (creds.message) return creds.message;
    const passText = creds.password
      ? `🔑 *Password:* ${creds.password}`
      : `🔑 *Password:* (Please click 'Regenerate Password' to set a new password)`;
    return [
      `🚛 *Welcome to FleetCommand Mobile App!*`,
      ``,
      `Hello *${creds.customerName || creds.companyName}*, your mobile tracking credentials are ready:`,
      ``,
      `📱 *Username / Mobile:* ${creds.username}`,
      passText,
      `🌐 *Login Portal:* ${this.portalUrl}/`,
      `📲 *Mobile App:* Login with your 10-digit mobile number`,
      ``,
      `You can track your vehicles in real-time, view route playback, speed logs, and manage service requests directly on your mobile device.`,
    ].join('\n');
  }

  shareOnWhatsApp(creds: any) {
    const wa = (creds.whatsappNumber || creds.phone || '').replace(/\D/g, '');
    const cleanWa = wa.length === 10 ? `91${wa}` : wa;
    const message = this.getFormattedMessage(creds);
    const url = `https://wa.me/${cleanWa}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  }

  copyToClipboard(text: string, label: string) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      () => this.toast.success(`${label} copied to clipboard!`),
      () => this.toast.error('Could not copy to clipboard')
    );
  }
}
