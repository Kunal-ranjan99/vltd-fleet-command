import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-masters',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Header with Action -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-base-300">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-2xl font-extrabold tracking-tight text-base-content font-mono flex items-center gap-2">
              System Masters & Registry
            </h2>
            <span class="badge badge-sm badge-primary badge-outline font-mono">AIS-140 Config</span>
          </div>
          <p class="text-xs text-base-content/60 mt-1">Configure OEMs, device models, AIS-140 vendor registrations, telecom providers, and jurisdictional state mappings</p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            (click)="openAddModal()"
            class="btn btn-primary btn-sm text-xs font-bold shadow-md hover:scale-105 transition-all"
          >
            <span>+</span> Add {{ getTabLabelSingular() }}
          </button>
          <button
            (click)="loadAllMasters()"
            class="btn btn-outline btn-sm text-xs hover:btn-primary"
            title="Refresh registry"
          >
            🔄
          </button>
        </div>
      </div>

      <!-- Master Tabs Navigation -->
      <div class="flex flex-wrap items-center justify-between gap-3 bg-base-100 p-2 rounded-2xl border border-base-300 shadow-sm">
        <div class="join border border-base-300 rounded-xl overflow-hidden bg-base-200/50">
          <button
            (click)="activeTab.set('oems')"
            class="join-item btn btn-sm text-xs font-mono"
            [ngClass]="activeTab() === 'oems' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
          >
            🏭 OEMs ({{ oems().length }})
          </button>
          <button
            (click)="activeTab.set('models')"
            class="join-item btn btn-sm text-xs font-mono"
            [ngClass]="activeTab() === 'models' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
          >
            📱 Models ({{ models().length }})
          </button>
          <button
            (click)="activeTab.set('vendors')"
            class="join-item btn btn-sm text-xs font-mono"
            [ngClass]="activeTab() === 'vendors' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
          >
            📜 Vendor Regs ({{ vendorRegs().length }})
          </button>
          <button
            (click)="activeTab.set('providers')"
            class="join-item btn btn-sm text-xs font-mono"
            [ngClass]="activeTab() === 'providers' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
          >
            📶 eSIM & Plans ({{ providers().length }})
          </button>
          <button
            (click)="activeTab.set('jurisdiction')"
            class="join-item btn btn-sm text-xs font-mono"
            [ngClass]="activeTab() === 'jurisdiction' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
          >
            🏛️ States & RTOs ({{ associations().length }})
          </button>
        </div>

        <!-- Filter Controls -->
        <div class="flex items-center gap-2">
          <select
            [ngModel]="statusFilter()"
            (ngModelChange)="statusFilter.set($event)"
            class="select select-bordered select-xs bg-base-100 border-base-300 text-xs font-mono text-base-content"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
          <input
            type="text"
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
            placeholder="Search records..."
            class="input input-bordered input-xs bg-base-100 border-base-300 text-xs font-mono text-base-content placeholder-base-content/40 w-44"
          />
        </div>
      </div>

      <!-- Tab 1: OEMs -->
      @if (activeTab() === 'oems') {
        <div class="glass-panel rounded-2xl overflow-hidden border border-base-300 shadow-sm overflow-x-auto">
          <table class="table table-sm w-full">
            <thead class="bg-base-200 text-base-content/70 font-mono text-[10px] uppercase tracking-wider border-b border-base-300">
              <tr>
                <th>OEM Manufacturer</th>
                <th>Code</th>
                <th>Support Contact</th>
                <th>Linked Models</th>
                <th>Current Status</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-base-300 font-sans">
              @for (oem of filteredOems(); track oem.id) {
                <tr class="hover:bg-base-200/50 transition-all text-xs" [ngClass]="{ 'bg-primary/10 border-l-4 border-l-primary': justUpdatedId() === oem.id }">
                  <td class="font-bold text-base-content flex items-center gap-2 py-3">
                    <span class="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center text-xs">
                      🏭
                    </span>
                    {{ oem.name }}
                  </td>
                  <td class="font-mono text-primary font-bold">{{ oem.code }}</td>
                  <td class="text-base-content/80 font-mono">{{ oem.supportContact || '-' }}</td>
                  <td class="font-mono text-base-content/70">
                    <span class="badge badge-sm badge-neutral">{{ oem.models?.length || 0 }} models</span>
                  </td>
                  <td>
                    <span
                      class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold"
                      [ngClass]="oem.isActive ? 'badge badge-sm badge-success font-bold' : 'badge badge-sm badge-ghost'"
                    >
                      <span class="w-1.5 h-1.5 rounded-full" [ngClass]="oem.isActive ? 'bg-success' : 'bg-base-content/40'"></span>
                      {{ oem.isActive ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                  <td class="text-right whitespace-nowrap">
                    <div class="flex items-center justify-end gap-2">
                      <button
                        (click)="openEditModal(oem)"
                        class="btn btn-ghost btn-xs text-xs font-mono text-primary hover:bg-primary/10 border border-base-300"
                        title="Edit OEM"
                      >
                        ✏️ Edit
                      </button>
                      <input
                        type="checkbox"
                        [checked]="oem.isActive"
                        (change)="toggleOemStatus(oem)"
                        class="toggle toggle-primary toggle-sm cursor-pointer"
                        title="Toggle Active / Inactive"
                      />
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="text-center py-8 text-base-content/50 font-mono text-xs">No OEM records match filter</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Tab 2: Models -->
      @if (activeTab() === 'models') {
        <div class="glass-panel rounded-2xl overflow-hidden border border-base-300 shadow-sm overflow-x-auto">
          <table class="table table-sm w-full">
            <thead class="bg-base-200 text-base-content/70 font-mono text-[10px] uppercase tracking-wider border-b border-base-300">
              <tr>
                <th>Model Name</th>
                <th>OEM Manufacturer</th>
                <th>Protocol</th>
                <th>AIS-140 Cert Ref</th>
                <th>Status</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-base-300 font-sans">
              @for (mod of filteredModels(); track mod.id) {
                <tr class="hover:bg-base-200/50 transition-all text-xs" [ngClass]="{ 'bg-primary/10 border-l-4 border-l-primary': justUpdatedId() === mod.id }">
                  <td class="font-bold text-base-content py-3 flex items-center gap-2">
                    <span class="w-7 h-7 rounded-lg bg-secondary/10 border border-secondary/20 text-secondary flex items-center justify-center text-xs">
                      📱
                    </span>
                    {{ mod.modelName }}
                  </td>
                  <td class="font-bold text-base-content/80">{{ mod.oem?.name || '-' }}</td>
                  <td>
                    <span class="badge badge-sm badge-info font-mono">{{ mod.protocolType }}</span>
                  </td>
                  <td class="font-mono text-base-content/60">{{ mod.certificationNumber || '-' }}</td>
                  <td>
                    <span
                      class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold"
                      [ngClass]="mod.isActive ? 'badge badge-sm badge-success font-bold' : 'badge badge-sm badge-ghost'"
                    >
                      <span class="w-1.5 h-1.5 rounded-full" [ngClass]="mod.isActive ? 'bg-success' : 'bg-base-content/40'"></span>
                      {{ mod.isActive ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                  <td class="text-right whitespace-nowrap">
                    <div class="flex items-center justify-end gap-2">
                      <button
                        (click)="openEditModal(mod)"
                        class="btn btn-ghost btn-xs text-xs font-mono text-primary hover:bg-primary/10 border border-base-300"
                        title="Edit Model"
                      >
                        ✏️ Edit
                      </button>
                      <input
                        type="checkbox"
                        [checked]="mod.isActive"
                        (change)="toggleModelStatus(mod)"
                        class="toggle toggle-primary toggle-sm cursor-pointer"
                        title="Toggle Active / Inactive"
                      />
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="text-center py-8 text-base-content/50 font-mono text-xs">No Device Model records match filter</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Tab 3: Vendor Registrations -->
      @if (activeTab() === 'vendors') {
        <div class="glass-panel rounded-2xl overflow-hidden border border-base-300 shadow-sm overflow-x-auto">
          <table class="table table-sm w-full">
            <thead class="bg-base-200 text-base-content/70 font-mono text-[10px] uppercase tracking-wider border-b border-base-300">
              <tr>
                <th>Vendor ID Code</th>
                <th>OEM</th>
                <th>Jurisdiction State</th>
                <th>Certificate Ref</th>
                <th>Validity</th>
                <th>Status</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-base-300 font-sans">
              @for (vr of filteredVendorRegs(); track vr.id) {
                <tr class="hover:bg-base-200/50 transition-all text-xs" [ngClass]="{ 'bg-primary/10 border-l-4 border-l-primary': justUpdatedId() === vr.id }">
                  <td class="font-bold font-mono text-primary py-3">{{ vr.vendorId }}</td>
                  <td class="font-bold text-base-content">{{ vr.oem?.name || '-' }}</td>
                  <td>
                    <span class="badge badge-sm badge-neutral font-mono">
                      {{ vr.state?.name || vr.state?.code || 'All-India Central' }}
                    </span>
                  </td>
                  <td class="font-mono text-base-content/80">{{ vr.certificateRef || '-' }}</td>
                  <td class="font-mono text-base-content/60">
                    {{ vr.validUntil ? (vr.validUntil | date:'mediumDate') : 'Permanent' }}
                  </td>
                  <td>
                    <span
                      class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold"
                      [ngClass]="vr.isActive ? 'badge badge-sm badge-success font-bold' : 'badge badge-sm badge-ghost'"
                    >
                      <span class="w-1.5 h-1.5 rounded-full" [ngClass]="vr.isActive ? 'bg-success' : 'bg-base-content/40'"></span>
                      {{ vr.isActive ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                  <td class="text-right whitespace-nowrap">
                    <div class="flex items-center justify-end gap-2">
                      <button
                        (click)="openEditModal(vr)"
                        class="btn btn-ghost btn-xs text-xs font-mono text-primary hover:bg-primary/10 border border-base-300"
                        title="Edit Vendor Registration"
                      >
                        ✏️ Edit
                      </button>
                      <input
                        type="checkbox"
                        [checked]="vr.isActive"
                        (change)="toggleVendorStatus(vr)"
                        class="toggle toggle-primary toggle-sm cursor-pointer"
                        title="Toggle Active / Inactive"
                      />
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="text-center py-8 text-base-content/50 font-mono text-xs">No Vendor Registration records match filter</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Tab 4: eSIM Providers & Plans -->
      @if (activeTab() === 'providers') {
        <div class="glass-panel rounded-2xl overflow-hidden border border-base-300 shadow-sm space-y-6 p-5">
          <!-- Providers Table -->
          <div class="overflow-x-auto">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-base-content font-mono flex items-center gap-2">
                <span>📶</span> Telecom eSIM Providers
              </h3>
            </div>
            <table class="table table-sm w-full">
              <thead class="bg-base-200 text-base-content/70 font-mono text-[10px] uppercase tracking-wider border-b border-base-300">
                <tr>
                  <th>Provider Name</th>
                  <th>Telecom Code</th>
                  <th>Support Contact</th>
                  <th>API Mode</th>
                  <th>Status</th>
                  <th class="text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-base-300 font-sans">
                @for (p of filteredProviders(); track p.id) {
                  <tr class="hover:bg-base-200/50 transition-all text-xs" [ngClass]="{ 'bg-primary/10 border-l-4 border-l-primary': justUpdatedId() === p.id }">
                    <td class="font-bold text-base-content py-3">{{ p.name }}</td>
                    <td class="font-mono text-primary font-bold">{{ p.code }}</td>
                    <td class="text-base-content/80 font-mono">{{ p.supportEmail || '-' }}</td>
                    <td>
                      <span class="badge badge-sm badge-info font-mono">{{ p.apiMode }}</span>
                    </td>
                    <td>
                      <span
                        class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold"
                        [ngClass]="p.isActive ? 'badge badge-sm badge-success font-bold' : 'badge badge-sm badge-ghost'"
                      >
                        <span class="w-1.5 h-1.5 rounded-full" [ngClass]="p.isActive ? 'bg-success' : 'bg-base-content/40'"></span>
                        {{ p.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="text-right whitespace-nowrap">
                      <div class="flex items-center justify-end gap-2">
                        <button
                          (click)="openEditModal(p)"
                          class="btn btn-ghost btn-xs text-xs font-mono text-primary hover:bg-primary/10 border border-base-300"
                          title="Edit eSIM Provider"
                        >
                          ✏️ Edit
                        </button>
                        <input
                          type="checkbox"
                          [checked]="p.isActive"
                          (change)="toggleProviderStatus(p)"
                          class="toggle toggle-primary toggle-sm cursor-pointer"
                          title="Toggle Active / Inactive"
                        />
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Plans Table -->
          <div class="pt-4 border-t border-base-300 overflow-x-auto">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-base-content font-mono flex items-center gap-2">
                <span class="text-primary">⚡</span> AIS-140 Annual Recharge Plans
              </h3>
              <button (click)="openAddPlanModal()" class="btn btn-outline btn-primary btn-xs font-mono">
                + Add Plan
              </button>
            </div>
            <table class="table table-sm w-full">
              <thead class="bg-base-200 text-base-content/70 font-mono text-[10px] uppercase tracking-wider border-b border-base-300">
                <tr>
                  <th>Plan Name</th>
                  <th>Plan Code</th>
                  <th>Validity</th>
                  <th>Quota</th>
                  <th>Price (INR)</th>
                  <th>Status</th>
                  <th class="text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-base-300 font-sans">
                @for (plan of filteredPlans(); track plan.id) {
                  <tr class="hover:bg-base-200/50 transition-all text-xs" [ngClass]="{ 'bg-primary/10 border-l-4 border-l-primary': justUpdatedId() === plan.id }">
                    <td class="font-bold text-base-content py-3">{{ plan.planName }}</td>
                    <td class="font-mono text-primary font-semibold">{{ plan.planCode }}</td>
                    <td class="font-mono text-base-content/80">{{ plan.validityDays }} Days</td>
                    <td class="font-mono text-base-content/60">{{ plan.dataLimitMb }} MB · {{ plan.smsCount }} SMS</td>
                    <td class="font-mono text-success font-bold">₹{{ plan.priceInr }}</td>
                    <td>
                      <span
                        class="badge badge-sm font-mono font-semibold"
                        [ngClass]="plan.isActive ? 'badge badge-sm badge-success font-bold' : 'badge badge-sm badge-ghost text-base-content/50'"
                      >
                        {{ plan.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="text-right whitespace-nowrap">
                      <div class="flex items-center justify-end gap-2">
                        <button
                          (click)="openEditModal(plan, 'plan')"
                          class="btn btn-ghost btn-xs text-xs font-mono text-primary hover:bg-primary/10 border border-base-300"
                          title="Edit Recharge Plan"
                        >
                          ✏️ Edit
                        </button>
                        <input
                          type="checkbox"
                          [checked]="plan.isActive"
                          (change)="togglePlanStatus(plan)"
                          class="toggle toggle-primary toggle-sm cursor-pointer"
                          title="Toggle Active / Inactive"
                        />
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- Tab 5: States & RTO Associations -->
      @if (activeTab() === 'jurisdiction') {
        <div class="glass-panel rounded-2xl overflow-hidden border border-base-300 shadow-sm overflow-x-auto">
          <table class="table table-sm w-full">
            <thead class="bg-base-200 text-base-content/70 font-mono text-[10px] uppercase tracking-wider border-b border-base-300">
              <tr>
                <th>Jurisdiction State</th>
                <th>State Code</th>
                <th>Government Department</th>
                <th>Compliance Portal URL</th>
                <th>Status</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-base-300 font-sans">
              @for (assoc of filteredAssociations(); track assoc.id) {
                <tr class="hover:bg-base-200/50 transition-all text-xs" [ngClass]="{ 'bg-primary/10 border-l-4 border-l-primary': justUpdatedId() === assoc.id }">
                  <td class="font-bold text-base-content py-3">{{ assoc.state?.name }}</td>
                  <td class="font-mono text-primary font-bold">{{ assoc.state?.code }}</td>
                  <td class="font-semibold text-base-content/80">{{ assoc.department?.name }} ({{ assoc.department?.code }})</td>
                  <td class="font-mono text-base-content/60 truncate max-w-[240px]">
                    <a [href]="assoc.compliancePortalUrl" target="_blank" class="hover:text-primary underline">
                      {{ assoc.compliancePortalUrl || '-' }}
                    </a>
                  </td>
                  <td>
                    <span
                      class="badge badge-sm font-mono font-semibold"
                      [ngClass]="assoc.isActive ? 'badge-success text-success-content' : 'badge-ghost text-base-content/50'"
                    >
                      {{ assoc.isActive ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                  <td class="text-right whitespace-nowrap">
                    <div class="flex items-center justify-end gap-2">
                      <button
                        (click)="openEditModal(assoc)"
                        class="btn btn-ghost btn-xs text-xs font-mono text-primary hover:bg-primary/10 border border-base-300"
                        title="Edit State Association"
                      >
                        ✏️ Edit
                      </button>
                      <input
                        type="checkbox"
                        [checked]="assoc.isActive"
                        (change)="toggleAssociationStatus(assoc)"
                        class="toggle toggle-primary toggle-sm cursor-pointer"
                        title="Toggle Active / Inactive"
                      />
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="text-center py-8 text-base-content/40 font-mono text-xs">No State RTO Association records match filter</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Dynamic Add / Edit Modal -->
      <dialog id="addModal" class="modal" [ngClass]="{ 'modal-open': isAddModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 shadow-2xl max-w-lg text-base-content">
          <h3 class="font-extrabold text-base text-base-content font-mono flex items-center gap-2">
            <span class="text-primary">{{ isEditMode() ? '✏️' : '+' }}</span>
            {{ isEditMode() ? 'Edit ' + getTabLabelSingular() : 'Add New ' + getTabLabelSingular() }}
          </h3>
          <p class="text-xs text-base-content/60 mt-1">
            {{ isEditMode() ? 'Modify master attributes and persist changes to the registry.' : 'Configure and register a new master entity in the authoritative PostgreSQL registry.' }}
          </p>

          <!-- OEM Form -->
          <div *ngIf="activeTab() === 'oems'" class="space-y-3 mt-4 text-xs font-mono">
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Manufacturer / OEM Name</label>
              <input type="text" [(ngModel)]="newOem.name" placeholder="e.g. Navika Telematics Ltd" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Manufacturer Code (Unique)</label>
              <input type="text" [(ngModel)]="newOem.code" placeholder="e.g. NAVIKA" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-primary font-mono focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Support Contact / Email</label>
              <input type="text" [(ngModel)]="newOem.supportContact" placeholder="support@navika.in" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div class="flex items-center gap-2 pt-2">
              <input type="checkbox" [(ngModel)]="newOem.isActive" class="toggle toggle-primary toggle-sm" id="oemActive" />
              <label for="oemActive" class="text-base-content/80 cursor-pointer font-sans text-xs">Active State</label>
            </div>
          </div>

          <!-- Model Form -->
          <div *ngIf="activeTab() === 'models'" class="space-y-3 mt-4 text-xs font-mono">
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Select OEM Manufacturer</label>
              <select [(ngModel)]="newModel.oemId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="">-- Choose OEM --</option>
                @for (o of oems(); track o.id) {
                  <option [value]="o.id">{{ o.name }} ({{ o.code }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Device Model Name</label>
              <input type="text" [(ngModel)]="newModel.modelName" placeholder="e.g. NV-140-PRO" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-primary font-mono focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Protocol Type</label>
              <select [(ngModel)]="newModel.protocolType" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="AIS140">AIS140</option>
                <option value="TELTONIKA">TELTONIKA</option>
                <option value="CONCOX">CONCOX</option>
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">ARAI / ICAT Certificate No</label>
              <input type="text" [(ngModel)]="newModel.certificationNumber" placeholder="e.g. ARAI/CERT/2026/0912" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div class="flex items-center gap-2 pt-2">
              <input type="checkbox" [(ngModel)]="newModel.isActive" class="toggle toggle-primary toggle-sm" id="modActive" />
              <label for="modActive" class="text-base-content/80 cursor-pointer font-sans text-xs">Active State</label>
            </div>
          </div>

          <!-- Vendor Reg Form -->
          <div *ngIf="activeTab() === 'vendors'" class="space-y-3 mt-4 text-xs font-mono">
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Select OEM</label>
              <select [(ngModel)]="newVendor.oemId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="">-- Choose OEM --</option>
                @for (o of oems(); track o.id) {
                  <option [value]="o.id">{{ o.name }}</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">State / Jurisdiction</label>
              <select [(ngModel)]="newVendor.stateId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="">All-India Central</option>
                @for (s of states(); track s.id) {
                  <option [value]="s.id">{{ s.name }} ({{ s.code }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Vendor ID Code</label>
              <input type="text" [(ngModel)]="newVendor.vendorId" placeholder="e.g. VR-DL-2026-NAV" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-primary font-mono focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Certificate Reference</label>
              <input type="text" [(ngModel)]="newVendor.certificateRef" placeholder="e.g. GOV-REG-98765" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Validity Expiry Date (Optional)</label>
              <input type="date" [(ngModel)]="newVendor.validUntil" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary" />
            </div>
            <div class="flex items-center gap-2 pt-2">
              <input type="checkbox" [(ngModel)]="newVendor.isActive" class="toggle toggle-primary toggle-sm" id="vrActive" />
              <label for="vrActive" class="text-base-content/80 cursor-pointer font-sans text-xs">Active State</label>
            </div>
          </div>

          <!-- Provider Form -->
          <div *ngIf="activeTab() === 'providers' && !isPlanModal" class="space-y-3 mt-4 text-xs font-mono">
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">eSIM Provider Name</label>
              <input type="text" [(ngModel)]="newProvider.name" placeholder="e.g. Jio M2M Solutions" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Provider Code</label>
              <input type="text" [(ngModel)]="newProvider.code" placeholder="e.g. JIO_M2M" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-primary font-mono focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Support Email</label>
              <input type="text" [(ngModel)]="newProvider.supportEmail" placeholder="m2msupport@jio.com" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">API Integration Mode</label>
              <select [(ngModel)]="newProvider.apiMode" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="MOCK">MOCK (Simulator)</option>
                <option value="REST_V1">REST_V1</option>
                <option value="SOAP">SOAP Gateway</option>
              </select>
            </div>
            <div class="flex items-center gap-2 pt-2">
              <input type="checkbox" [(ngModel)]="newProvider.isActive" class="toggle toggle-primary toggle-sm" id="provActive" />
              <label for="provActive" class="text-base-content/80 cursor-pointer font-sans text-xs">Active State</label>
            </div>
          </div>

          <!-- Add / Edit Plan Form -->
          <div *ngIf="activeTab() === 'providers' && isPlanModal" class="space-y-3 mt-4 text-xs font-mono">
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Select Telecom Provider</label>
              <select [(ngModel)]="newPlan.providerId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="">-- Choose Provider --</option>
                @for (p of providers(); track p.id) {
                  <option [value]="p.id">{{ p.name }} ({{ p.code }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Plan Name</label>
              <input type="text" [(ngModel)]="newPlan.planName" placeholder="e.g. Jio AIS-140 Premium Annual" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-sans focus:bg-base-100 focus:border-primary" />
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Plan Code</label>
              <input type="text" [(ngModel)]="newPlan.planCode" placeholder="e.g. JIO-AIS140-1YR" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-primary font-mono focus:bg-base-100 focus:border-primary" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-base-content/70 font-semibold mb-1">Validity (Days)</label>
                <input type="number" [(ngModel)]="newPlan.validityDays" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary" />
              </div>
              <div>
                <label class="block text-base-content/70 font-semibold mb-1">Price (INR ₹)</label>
                <input type="number" [(ngModel)]="newPlan.priceInr" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-success font-bold focus:bg-base-100 focus:border-primary" />
              </div>
            </div>
            <div class="flex items-center gap-2 pt-2">
              <input type="checkbox" [(ngModel)]="newPlan.isActive" class="toggle toggle-primary toggle-sm" id="planActive" />
              <label for="planActive" class="text-base-content/80 cursor-pointer font-sans text-xs">Active State</label>
            </div>
          </div>

          <!-- State RTO Association Form -->
          <div *ngIf="activeTab() === 'jurisdiction'" class="space-y-3 mt-4 text-xs font-mono">
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Select State</label>
              <select [(ngModel)]="newAssoc.stateId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="">-- Choose State --</option>
                @for (s of states(); track s.id) {
                  <option [value]="s.id">{{ s.name }} ({{ s.code }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">Select Department</label>
              <select [(ngModel)]="newAssoc.departmentId" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary">
                <option value="">-- Choose Department --</option>
                @for (d of departments(); track d.id) {
                  <option [value]="d.id">{{ d.name }} ({{ d.code }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-base-content/70 font-semibold mb-1">RTO Compliance Portal Endpoint</label>
              <input type="text" [(ngModel)]="newAssoc.compliancePortalUrl" placeholder="https://transport.delhi.gov.in/vltd-api" class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-primary font-mono focus:bg-base-100 focus:border-primary" />
            </div>
            <div class="flex items-center gap-2 pt-2">
              <input type="checkbox" [(ngModel)]="newAssoc.isActive" class="toggle toggle-primary toggle-sm" id="assocActive" />
              <label for="assocActive" class="text-base-content/80 cursor-pointer font-sans text-xs">Active State</label>
            </div>
          </div>

          <!-- Modal Action Buttons -->
          <div class="modal-action flex justify-between items-center mt-6 pt-4 border-t border-base-300">
            <button (click)="isAddModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs text-base-content/70">Cancel</button>
            <button (click)="submitModal()" class="btn btn-primary btn-sm text-xs font-bold shadow-md shadow-primary/20">
              {{ isEditMode() ? 'Save Changes →' : 'Save & Register Master →' }}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  `,
})
export class MastersComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  activeTab = signal<'oems' | 'models' | 'vendors' | 'providers' | 'jurisdiction'>('oems');
  statusFilter = signal<string>('ALL');
  searchQuery = signal<string>('');
  justUpdatedId = signal<string | null>(null);

  flashUpdated(id: string) {
    this.justUpdatedId.set(id);
    setTimeout(() => {
      if (this.justUpdatedId() === id) {
        this.justUpdatedId.set(null);
      }
    }, 2000);
  }

  oems = signal<any[]>([]);
  models = signal<any[]>([]);
  vendorRegs = signal<any[]>([]);
  providers = signal<any[]>([]);
  plans = signal<any[]>([]);
  associations = signal<any[]>([]);
  states = signal<any[]>([]);
  departments = signal<any[]>([]);

  isAddModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  editingId = signal<string | null>(null);
  isPlanModal = false;

  // Master Entity Drafts
  newOem = { name: '', code: '', supportContact: '', isActive: true };
  newModel = { oemId: '', modelName: '', protocolType: 'AIS140', certificationNumber: '', isActive: true };
  newVendor = { oemId: '', vendorId: '', stateId: '', certificateRef: '', validUntil: '', isActive: true };
  newProvider = { name: '', code: '', supportEmail: '', apiMode: 'MOCK', isActive: true };
  newPlan = { providerId: '', planName: '', planCode: '', validityDays: 365, priceInr: 1200, isActive: true };
  newAssoc = { stateId: '', departmentId: '', compliancePortalUrl: '', isActive: true };

  ngOnInit() {
    this.loadAllMasters();
  }

  loadAllMasters() {
    this.api.get<any[]>('masters/oems').subscribe((data) => this.oems.set(data || []));
    this.api.get<any[]>('masters/models').subscribe((data) => this.models.set(data || []));
    this.api.get<any[]>('masters/vendor-registrations').subscribe((data) => this.vendorRegs.set(data || []));
    this.api.get<any[]>('masters/esim-providers').subscribe((data) => this.providers.set(data || []));
    this.api.get<any[]>('masters/recharge-plans').subscribe((data) => this.plans.set(data || []));
    this.api.get<any[]>('masters/state-department-associations').subscribe((data) => this.associations.set(data || []));
    this.api.get<any[]>('masters/states').subscribe((data) => this.states.set(data || []));
    this.api.get<any[]>('masters/departments').subscribe((data) => this.departments.set(data || []));
  }

  getTabLabelSingular(): string {
    switch (this.activeTab()) {
      case 'oems': return 'OEM Manufacturer';
      case 'models': return 'Device Model';
      case 'vendors': return 'Vendor Registration';
      case 'providers': return this.isPlanModal ? 'Recharge Plan' : 'eSIM Provider';
      case 'jurisdiction': return 'State Association';
    }
  }

  resetDrafts() {
    this.newOem = { name: '', code: '', supportContact: '', isActive: true };
    this.newModel = { oemId: this.oems()[0]?.id || '', modelName: '', protocolType: 'AIS140', certificationNumber: '', isActive: true };
    this.newVendor = { oemId: this.oems()[0]?.id || '', vendorId: '', stateId: '', certificateRef: '', validUntil: '', isActive: true };
    this.newProvider = { name: '', code: '', supportEmail: '', apiMode: 'MOCK', isActive: true };
    this.newPlan = { providerId: this.providers()[0]?.id || '', planName: '', planCode: '', validityDays: 365, priceInr: 1200, isActive: true };
    this.newAssoc = { stateId: this.states()[0]?.id || '', departmentId: this.departments()[0]?.id || '', compliancePortalUrl: '', isActive: true };
  }

  openAddModal() {
    this.isPlanModal = false;
    this.isEditMode.set(false);
    this.editingId.set(null);
    this.resetDrafts();
    this.isAddModalOpen.set(true);
  }

  openAddPlanModal() {
    this.isPlanModal = true;
    this.isEditMode.set(false);
    this.editingId.set(null);
    this.resetDrafts();
    this.isAddModalOpen.set(true);
  }

  openEditModal(item: any, type?: 'plan') {
    this.isEditMode.set(true);
    this.editingId.set(item.id);

    if (type === 'plan') {
      this.isPlanModal = true;
      this.newPlan = {
        providerId: item.providerId || item.provider?.id || '',
        planName: item.planName || '',
        planCode: item.planCode || '',
        validityDays: item.validityDays || 365,
        priceInr: item.priceInr || (item.pricePaise ? Math.round(Number(item.pricePaise) / 100) : 1200),
        isActive: item.isActive !== false,
      };
    } else {
      this.isPlanModal = false;
      switch (this.activeTab()) {
        case 'oems':
          this.newOem = {
            name: item.name || '',
            code: item.code || '',
            supportContact: item.supportContact || '',
            isActive: item.isActive !== false,
          };
          break;
        case 'models':
          this.newModel = {
            oemId: item.oemId || item.oem?.id || '',
            modelName: item.modelName || '',
            protocolType: item.protocolType || 'AIS140',
            certificationNumber: item.certificationNumber || '',
            isActive: item.isActive !== false,
          };
          break;
        case 'vendors':
          this.newVendor = {
            oemId: item.oemId || item.oem?.id || '',
            vendorId: item.vendorId || '',
            stateId: item.stateId || item.state?.id || '',
            certificateRef: item.certificateRef || '',
            validUntil: item.validUntil ? new Date(item.validUntil).toISOString().split('T')[0] : '',
            isActive: item.isActive !== false,
          };
          break;
        case 'providers':
          this.newProvider = {
            name: item.name || '',
            code: item.code || '',
            supportEmail: item.supportEmail || '',
            apiMode: item.apiMode || 'MOCK',
            isActive: item.isActive !== false,
          };
          break;
        case 'jurisdiction':
          this.newAssoc = {
            stateId: item.stateId || item.state?.id || '',
            departmentId: item.departmentId || item.department?.id || '',
            compliancePortalUrl: item.compliancePortalUrl || '',
            isActive: item.isActive !== false,
          };
          break;
      }
    }
    this.isAddModalOpen.set(true);
  }

  // Active / Inactive Toggles with immediate signal update & DB re-fetch
  toggleOemStatus(oem: any) {
    const nextState = !oem.isActive;
    this.oems.update((list) =>
      list.map((item) => (item.id === oem.id ? { ...item, isActive: nextState } : item))
    );
    this.flashUpdated(oem.id);
    this.api.put(`masters/oems/${oem.id}`, { isActive: nextState }).subscribe({
      next: (res: any) => {
        this.toast.success(`${oem.name} is now ${res.isActive ? 'Active' : 'Inactive'}`);
        this.loadAllMasters();
      },
      error: (err) => {
        this.oems.update((list) =>
          list.map((item) => (item.id === oem.id ? { ...item, isActive: oem.isActive } : item))
        );
        this.toast.error(err?.error?.message || 'Failed to update OEM status');
      },
    });
  }

  toggleModelStatus(model: any) {
    const nextState = !model.isActive;
    this.models.update((list) =>
      list.map((item) => (item.id === model.id ? { ...item, isActive: nextState } : item))
    );
    this.flashUpdated(model.id);
    this.api.put(`masters/models/${model.id}`, { isActive: nextState }).subscribe({
      next: (res: any) => {
        this.toast.success(`${model.modelName} is now ${res.isActive ? 'Active' : 'Inactive'}`);
        this.loadAllMasters();
      },
      error: (err) => {
        this.models.update((list) =>
          list.map((item) => (item.id === model.id ? { ...item, isActive: model.isActive } : item))
        );
        this.toast.error(err?.error?.message || 'Failed to update Model status');
      },
    });
  }

  toggleVendorStatus(vr: any) {
    const nextState = !vr.isActive;
    this.vendorRegs.update((list) =>
      list.map((item) => (item.id === vr.id ? { ...item, isActive: nextState } : item))
    );
    this.flashUpdated(vr.id);
    this.api.put(`masters/vendor-registrations/${vr.id}`, { isActive: nextState }).subscribe({
      next: (res: any) => {
        this.toast.success(`Vendor ${vr.vendorId} is now ${res.isActive ? 'Active' : 'Inactive'}`);
        this.loadAllMasters();
      },
      error: (err) => {
        this.vendorRegs.update((list) =>
          list.map((item) => (item.id === vr.id ? { ...item, isActive: vr.isActive } : item))
        );
        this.toast.error(err?.error?.message || 'Failed to update Vendor status');
      },
    });
  }

  toggleProviderStatus(provider: any) {
    const nextState = !provider.isActive;
    this.providers.update((list) =>
      list.map((item) => (item.id === provider.id ? { ...item, isActive: nextState } : item))
    );
    this.flashUpdated(provider.id);
    this.api.put(`masters/esim-providers/${provider.id}`, { isActive: nextState }).subscribe({
      next: (res: any) => {
        this.toast.success(`${provider.name} is now ${res.isActive ? 'Active' : 'Inactive'}`);
        this.loadAllMasters();
      },
      error: (err) => {
        this.providers.update((list) =>
          list.map((item) => (item.id === provider.id ? { ...item, isActive: provider.isActive } : item))
        );
        this.toast.error(err?.error?.message || 'Failed to update eSIM Provider status');
      },
    });
  }

  togglePlanStatus(plan: any) {
    const nextState = !plan.isActive;
    this.plans.update((list) =>
      list.map((item) => (item.id === plan.id ? { ...item, isActive: nextState } : item))
    );
    this.flashUpdated(plan.id);
    this.api.put(`masters/recharge-plans/${plan.id}`, { isActive: nextState }).subscribe({
      next: (res: any) => {
        this.toast.success(`${plan.planName} is now ${res.isActive ? 'Active' : 'Inactive'}`);
        this.loadAllMasters();
      },
      error: (err) => {
        this.plans.update((list) =>
          list.map((item) => (item.id === plan.id ? { ...item, isActive: plan.isActive } : item))
        );
        this.toast.error(err?.error?.message || 'Failed to update Plan status');
      },
    });
  }

  toggleAssociationStatus(assoc: any) {
    const nextState = !assoc.isActive;
    this.associations.update((list) =>
      list.map((item) => (item.id === assoc.id ? { ...item, isActive: nextState } : item))
    );
    this.flashUpdated(assoc.id);
    this.api.put(`masters/state-department-associations/${assoc.id}`, { isActive: nextState }).subscribe({
      next: (res: any) => {
        this.toast.success(`Jurisdiction is now ${res.isActive ? 'Active' : 'Inactive'}`);
        this.loadAllMasters();
      },
      error: (err) => {
        this.associations.update((list) =>
          list.map((item) => (item.id === assoc.id ? { ...item, isActive: assoc.isActive } : item))
        );
        this.toast.error(err?.error?.message || 'Failed to update Jurisdiction status');
      },
    });
  }

  // Modal Submission Handler (Dispatch to Create or Update)
  submitModal() {
    if (this.isEditMode()) {
      this.executeEdit();
    } else {
      this.executeCreate();
    }
  }

  executeCreate() {
    switch (this.activeTab()) {
      case 'oems':
        if (!this.newOem.name || !this.newOem.code) {
          this.toast.error('Please enter OEM Name and Manufacturer Code');
          return;
        }
        this.api.post('masters/oems', this.newOem).subscribe({
          next: () => {
            this.toast.success(`Registered OEM ${this.newOem.name}`);
            this.isAddModalOpen.set(false);
            this.resetDrafts();
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to create OEM'),
        });
        break;

      case 'models':
        if (!this.newModel.oemId || !this.newModel.modelName) {
          this.toast.error('Please select an OEM and enter Model Name');
          return;
        }
        this.api.post('masters/models', this.newModel).subscribe({
          next: () => {
            this.toast.success(`Registered Model ${this.newModel.modelName}`);
            this.isAddModalOpen.set(false);
            this.resetDrafts();
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to create Model'),
        });
        break;

      case 'vendors':
        if (!this.newVendor.oemId || !this.newVendor.vendorId) {
          this.toast.error('Please select an OEM and enter Vendor ID Code');
          return;
        }
        this.api.post('masters/vendor-registrations', this.newVendor).subscribe({
          next: () => {
            this.toast.success(`Registered Vendor ${this.newVendor.vendorId}`);
            this.isAddModalOpen.set(false);
            this.resetDrafts();
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to create Vendor Registration'),
        });
        break;

      case 'providers':
        if (this.isPlanModal) {
          if (!this.newPlan.providerId || !this.newPlan.planName || !this.newPlan.planCode) {
            this.toast.error('Please fill required plan details');
            return;
          }
          this.api.post('masters/recharge-plans', this.newPlan).subscribe({
            next: () => {
              this.toast.success(`Created Plan ${this.newPlan.planName}`);
              this.isAddModalOpen.set(false);
              this.resetDrafts();
              this.loadAllMasters();
            },
            error: (err) => this.toast.error(err?.error?.message || 'Failed to create Plan'),
          });
        } else {
          if (!this.newProvider.name || !this.newProvider.code) {
            this.toast.error('Please enter Provider Name and Telecom Code');
            return;
          }
          this.api.post('masters/esim-providers', this.newProvider).subscribe({
            next: () => {
              this.toast.success(`Registered Provider ${this.newProvider.name}`);
              this.isAddModalOpen.set(false);
              this.resetDrafts();
              this.loadAllMasters();
            },
            error: (err) => this.toast.error(err?.error?.message || 'Failed to create eSIM Provider'),
          });
        }
        break;

      case 'jurisdiction':
        if (!this.newAssoc.stateId || !this.newAssoc.departmentId) {
          this.toast.error('Please select State and Department');
          return;
        }
        this.api.post('masters/state-department-associations', this.newAssoc).subscribe({
          next: () => {
            this.toast.success('Registered State RTO Association');
            this.isAddModalOpen.set(false);
            this.resetDrafts();
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to create Association'),
        });
        break;
    }
  }

  executeEdit() {
    const id = this.editingId();
    if (!id) return;

    switch (this.activeTab()) {
      case 'oems':
        if (!this.newOem.name || !this.newOem.code) {
          this.toast.error('Please enter OEM Name and Manufacturer Code');
          return;
        }
        this.api.put(`masters/oems/${id}`, this.newOem).subscribe({
          next: (res: any) => {
            this.toast.success(`Updated OEM ${this.newOem.name}`);
            this.isAddModalOpen.set(false);
            this.oems.update((list) =>
              list.map((item) => (item.id === id ? { ...item, ...res, ...this.newOem } : item))
            );
            this.flashUpdated(id);
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to update OEM'),
        });
        break;

      case 'models':
        if (!this.newModel.oemId || !this.newModel.modelName) {
          this.toast.error('Please select an OEM and enter Model Name');
          return;
        }
        this.api.put(`masters/models/${id}`, this.newModel).subscribe({
          next: (res: any) => {
            this.toast.success(`Updated Model ${this.newModel.modelName}`);
            this.isAddModalOpen.set(false);
            this.models.update((list) =>
              list.map((item) => (item.id === id ? { ...item, ...res, ...this.newModel } : item))
            );
            this.flashUpdated(id);
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to update Model'),
        });
        break;

      case 'vendors':
        if (!this.newVendor.oemId || !this.newVendor.vendorId) {
          this.toast.error('Please select an OEM and enter Vendor ID Code');
          return;
        }
        this.api.put(`masters/vendor-registrations/${id}`, this.newVendor).subscribe({
          next: (res: any) => {
            this.toast.success(`Updated Vendor ${this.newVendor.vendorId}`);
            this.isAddModalOpen.set(false);
            this.vendorRegs.update((list) =>
              list.map((item) => (item.id === id ? { ...item, ...res, ...this.newVendor } : item))
            );
            this.flashUpdated(id);
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to update Vendor Registration'),
        });
        break;

      case 'providers':
        if (this.isPlanModal) {
          if (!this.newPlan.providerId || !this.newPlan.planName || !this.newPlan.planCode) {
            this.toast.error('Please fill required plan details');
            return;
          }
          this.api.put(`masters/recharge-plans/${id}`, this.newPlan).subscribe({
            next: (res: any) => {
              this.toast.success(`Updated Plan ${this.newPlan.planName}`);
              this.isAddModalOpen.set(false);
              this.plans.update((list) =>
                list.map((item) => (item.id === id ? { ...item, ...res, ...this.newPlan } : item))
              );
              this.flashUpdated(id);
              this.loadAllMasters();
            },
            error: (err) => this.toast.error(err?.error?.message || 'Failed to update Plan'),
          });
        } else {
          if (!this.newProvider.name || !this.newProvider.code) {
            this.toast.error('Please enter Provider Name and Telecom Code');
            return;
          }
          this.api.put(`masters/esim-providers/${id}`, this.newProvider).subscribe({
            next: (res: any) => {
              this.toast.success(`Updated Provider ${this.newProvider.name}`);
              this.isAddModalOpen.set(false);
              this.providers.update((list) =>
                list.map((item) => (item.id === id ? { ...item, ...res, ...this.newProvider } : item))
              );
              this.flashUpdated(id);
              this.loadAllMasters();
            },
            error: (err) => this.toast.error(err?.error?.message || 'Failed to update eSIM Provider'),
          });
        }
        break;

      case 'jurisdiction':
        if (!this.newAssoc.stateId || !this.newAssoc.departmentId) {
          this.toast.error('Please select State and Department');
          return;
        }
        this.api.put(`masters/state-department-associations/${id}`, this.newAssoc).subscribe({
          next: (res: any) => {
            this.toast.success('Updated State RTO Association');
            this.isAddModalOpen.set(false);
            this.associations.update((list) =>
              list.map((item) => (item.id === id ? { ...item, ...res, ...this.newAssoc } : item))
            );
            this.flashUpdated(id);
            this.loadAllMasters();
          },
          error: (err) => this.toast.error(err?.error?.message || 'Failed to update Association'),
        });
        break;
    }
  }

  // Reactive Computed Filters
  filteredOems = computed(() => {
    return this.applyFilters(this.oems(), (o) => `${o.name} ${o.code} ${o.supportContact || ''}`);
  });

  filteredModels = computed(() => {
    return this.applyFilters(this.models(), (m) => `${m.modelName} ${m.oem?.name || ''} ${m.certificationNumber || ''}`);
  });

  filteredVendorRegs = computed(() => {
    return this.applyFilters(this.vendorRegs(), (v) => `${v.vendorId} ${v.oem?.name || ''} ${v.state?.name || ''}`);
  });

  filteredProviders = computed(() => {
    return this.applyFilters(this.providers(), (p) => `${p.name} ${p.code} ${p.supportEmail || ''}`);
  });

  filteredPlans = computed(() => {
    return this.applyFilters(this.plans(), (p) => `${p.planName} ${p.planCode} ${p.provider?.name || ''}`);
  });

  filteredAssociations = computed(() => {
    return this.applyFilters(this.associations(), (a) => `${a.state?.name || ''} ${a.state?.code || ''} ${a.department?.name || ''}`);
  });

  private applyFilters(list: any[], searchExtractor: (item: any) => string): any[] {
    let result = list;
    const sf = this.statusFilter();
    if (sf === 'ACTIVE') {
      result = result.filter((i) => i.isActive === true);
    } else if (sf === 'INACTIVE') {
      result = result.filter((i) => i.isActive === false);
    }

    const sq = this.searchQuery().trim().toLowerCase();
    if (sq) {
      result = result.filter((i) => searchExtractor(i).toLowerCase().includes(sq));
    }
    return result;
  }
}
