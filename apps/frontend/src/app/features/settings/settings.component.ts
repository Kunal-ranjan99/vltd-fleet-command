import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-base-300">
        <div>
          <h2 class="text-xl font-bold tracking-tight text-base-content flex items-center gap-2">
            System Administration & Platform Settings
          </h2>
          <p class="text-xs text-base-content/60">Configure business rules, manage team operators and role permissions, inspect audit logs, and monitor Redis infrastructure</p>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <div class="flex flex-wrap gap-2 border-b border-base-300 pb-2">
        <button
          (click)="activeTab = 'org'"
          [ngClass]="activeTab === 'org' ? 'btn-primary shadow-md shadow-primary/20' : 'btn-ghost text-base-content/70'"
          class="btn btn-sm text-xs font-semibold"
        >
          🏢 Organization Settings
        </button>
        <button
          (click)="activeTab = 'users'; loadUsers()"
          [ngClass]="activeTab === 'users' ? 'btn-primary shadow-md shadow-primary/20' : 'btn-ghost text-base-content/70'"
          class="btn btn-sm text-xs font-semibold"
        >
          👥 Users & Operators ({{ users().length }})
        </button>
        <button
          (click)="activeTab = 'roles'; loadRoles()"
          [ngClass]="activeTab === 'roles' ? 'btn-primary shadow-md shadow-primary/20' : 'btn-ghost text-base-content/70'"
          class="btn btn-sm text-xs font-semibold"
        >
          🛡️ Permissions Matrix
        </button>
        <button
          (click)="activeTab = 'audit'; loadAuditLogs()"
          [ngClass]="activeTab === 'audit' ? 'btn-primary shadow-md shadow-primary/20' : 'btn-ghost text-base-content/70'"
          class="btn btn-sm text-xs font-semibold"
        >
          📜 Audit Trail ({{ auditLogs().length }})
        </button>
        <button
          (click)="activeTab = 'redis'; checkRedis()"
          [ngClass]="activeTab === 'redis' ? 'btn-primary shadow-md shadow-primary/20' : 'btn-ghost text-base-content/70'"
          class="btn btn-sm text-xs font-semibold"
        >
          ⚡ Redis & Ingestion
        </button>
      </div>

      <!-- TAB 1: Organization & Business Settings -->
      @if (activeTab === 'org') {
        <div class="glass-panel border border-base-300 rounded-2xl p-6 shadow-sm space-y-6 max-w-3xl text-base-content">
          <div class="border-b border-base-300 pb-3">
            <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
              <span class="text-primary">🏢</span> Business Defaults & Compliance Windows
            </h3>
            <p class="text-xs text-base-content/60">Configure global timezone, currency, and renewal reminder boundaries.</p>
          </div>

          <div class="space-y-4 text-xs font-sans">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Company Operating Name *</label>
                <input
                  type="text"
                  [(ngModel)]="orgSettings.name"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content font-medium focus:bg-base-100 focus:border-primary"
                />
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Authoritative Timezone *</label>
                <select [(ngModel)]="orgSettings.timezone" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs font-mono text-base-content focus:bg-base-100 focus:border-primary">
                  <option value="Asia/Kolkata">Asia/Kolkata (IST = UTC+05:30)</option>
                  <option value="UTC">UTC (Coordinated Universal Time)</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Operating Currency *</label>
                <select [(ngModel)]="orgSettings.currency" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                  <option value="INR">INR (₹) - Indian Rupee</option>
                  <option value="USD">USD ($) - US Dollar</option>
                </select>
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">eSIM Expiry Reminder Window (Days) *</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  [(ngModel)]="orgSettings.expiryReminderWindowDays"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono text-primary focus:bg-base-100 focus:border-primary"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Live Online Heartbeat Cutoff (Seconds)</label>
                <input
                  type="number"
                  min="30"
                  max="600"
                  [(ngModel)]="orgSettings.onlineThresholdSeconds"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono focus:bg-base-100 focus:border-primary"
                />
                <span class="text-[10px] text-base-content/60 mt-0.5 block">Devices reporting within this threshold are marked Online</span>
              </div>

              <div>
                <label class="block text-base-content/80 font-semibold mb-1">Stale Threshold (Seconds)</label>
                <input
                  type="number"
                  min="120"
                  max="3600"
                  [(ngModel)]="orgSettings.staleThresholdSeconds"
                  class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono focus:bg-base-100 focus:border-primary"
                />
                <span class="text-[10px] text-base-content/60 mt-0.5 block">Devices exceeding this threshold are marked Offline</span>
              </div>
            </div>
          </div>

          <div class="pt-4 border-t border-base-300 flex justify-end">
            <button
              [disabled]="isSavingOrg()"
              (click)="saveOrgSettings()"
              class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
            >
              @if (isSavingOrg()) {
                <span class="loading loading-spinner loading-xs"></span>
              }
              Save Business Settings
            </button>
          </div>
        </div>
      }

      <!-- TAB 2: Users & Operators Management -->
      @if (activeTab === 'users') {
        <div class="space-y-4">
          <div class="flex justify-between items-center">
            <div>
              <h3 class="text-sm font-bold text-base-content">System Operators & Staff Accounts</h3>
              <p class="text-xs text-base-content/60">Manage credentials, active status, and RBAC roles for platform access</p>
            </div>
            <button (click)="openCreateUserModal()" class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20">
              + New Operator
            </button>
          </div>

          <div class="glass-panel border border-base-300 rounded-2xl overflow-hidden shadow-sm">
            <div class="overflow-x-auto max-h-[600px] w-full">
              <table class="table table-xs table-pin-rows table-zebra min-w-[750px]">
                <thead class="bg-base-200 text-base-content/70 font-mono text-[11px] border-b border-base-300">
                  <tr>
                    <th>Full Name</th>
                    <th>Email Address</th>
                    <th>Role</th>
                    <th>Branch</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th class="text-right pr-4">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-base-200">
                  @if (users().length === 0) {
                    <tr>
                      <td colspan="7" class="text-center py-8 text-base-content/40 text-xs">No operators found.</td>
                    </tr>
                  } @else {
                    @for (u of users(); track u.id) {
                      <tr class="hover:bg-base-200/50 text-[11px] transition-colors">
                        <td class="font-bold text-base-content">{{ u.fullName }}</td>
                        <td class="font-mono text-base-content/80">{{ u.email }}</td>
                        <td>
                          <span class="badge badge-sm badge-info font-mono text-[10px]">
                            {{ u.userRoles?.[0]?.role?.name || 'OPERATOR' }}
                          </span>
                        </td>
                        <td class="text-base-content/60 font-mono">{{ u.branch?.code || 'Central' }}</td>
                        <td>
                          <span
                            class="badge badge-xs font-mono font-semibold cursor-pointer"
                            (click)="toggleUserStatus(u)"
                            [ngClass]="u.isActive ? 'badge-success text-success-content' : 'badge-error text-error-content'"
                            title="Click to toggle active status"
                          >
                            {{ u.isActive ? '● Active' : '○ Inactive' }}
                          </span>
                        </td>
                        <td class="text-base-content/60">{{ u.createdAt | date:'mediumDate' }}</td>
                        <td class="text-right pr-4">
                          <button
                            (click)="toggleUserStatus(u)"
                            class="btn btn-ghost btn-xs text-xs"
                            [ngClass]="u.isActive ? 'text-warning hover:bg-warning/10' : 'text-success hover:bg-success/10'"
                          >
                            {{ u.isActive ? 'Deactivate' : 'Activate' }}
                          </button>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- TAB 3: Roles & Permissions Matrix -->
      @if (activeTab === 'roles') {
        <div class="space-y-4">
          <div>
            <h3 class="text-sm font-bold text-base-content">Role-Based Access Control (RBAC) Matrix</h3>
            <p class="text-xs text-base-content/60">Permissions configured per operational persona across inventory, compliance, payments, and diagnostics</p>
          </div>

          <div class="glass-panel border border-base-300 rounded-2xl overflow-hidden shadow-sm">
            <div class="overflow-x-auto w-full">
              <table class="table table-xs table-zebra min-w-[700px]">
                <thead class="bg-base-200 text-base-content/70 font-mono text-[11px] border-b border-base-300">
                  <tr>
                    <th>Resource / Action Area</th>
                    <th class="text-center">SUPER_ADMIN</th>
                    <th class="text-center">OPERATIONS_MANAGER</th>
                    <th class="text-center">FINANCE_OFFICER</th>
                    <th class="text-center">FIELD_TECHNICIAN</th>
                    <th class="text-center">COMPLIANCE_AUDITOR</th>
                  </tr>
                </thead>
                <tbody class="text-xs divide-y divide-base-200">
                  <tr class="hover:bg-base-200/50">
                    <td class="font-semibold text-base-content">Device Inventory & Inwarding</td>
                    <td class="text-center text-success font-semibold">Full (CRUD)</td>
                    <td class="text-center text-success font-semibold">Full (CRUD)</td>
                    <td class="text-center text-base-content/40">View Only</td>
                    <td class="text-center text-primary font-semibold">Scan & Correct</td>
                    <td class="text-center text-base-content/40">View Only</td>
                  </tr>
                  <tr class="hover:bg-base-200/50">
                    <td class="font-semibold text-base-content">Device Whitelisting & Stepper</td>
                    <td class="text-center text-success font-semibold">Full & Approve</td>
                    <td class="text-center text-success font-semibold">Full & Approve</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-primary font-semibold">Draft Stepper</td>
                    <td class="text-center text-base-content/40">Audit Only</td>
                  </tr>
                  <tr class="hover:bg-base-200/50">
                    <td class="font-semibold text-base-content">Payments Ledger & Receipts</td>
                    <td class="text-center text-success font-semibold">Full & Reversal</td>
                    <td class="text-center text-base-content/40">View Only</td>
                    <td class="text-center text-success font-semibold">Full & Reversal</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-base-content/40">View Only</td>
                  </tr>
                  <tr class="hover:bg-base-200/50">
                    <td class="font-semibold text-base-content">eSIM OTA Recharge Activation</td>
                    <td class="text-center text-success font-semibold">Trigger OTA</td>
                    <td class="text-center text-success font-semibold">Trigger OTA</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-base-content/40">View Only</td>
                  </tr>
                  <tr class="hover:bg-base-200/50">
                    <td class="font-semibold text-base-content">Field Service Tickets</td>
                    <td class="text-center text-success font-semibold">Full (CRUD)</td>
                    <td class="text-center text-success font-semibold">Assign & Close</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-success font-semibold">Resolve On-site</td>
                    <td class="text-center text-base-content/40">View Only</td>
                  </tr>
                  <tr class="hover:bg-base-200/50">
                    <td class="font-semibold text-base-content">System Settings & Redis Admin</td>
                    <td class="text-center text-success font-semibold">Full (Admin)</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-base-content/40">None</td>
                    <td class="text-center text-base-content/40">Audit Logs</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- TAB 4: Audit History Trail -->
      @if (activeTab === 'audit') {
        <div class="space-y-4">
          <div class="flex justify-between items-center">
            <div>
              <h3 class="text-sm font-bold text-base-content">System Security & Mutation Audit Trail</h3>
              <p class="text-xs text-base-content/60">Append-only audit log recording administrative, whitelisting, and financial operations</p>
            </div>
            <button (click)="loadAuditLogs()" class="btn btn-ghost btn-xs text-base-content/70">🔄 Refresh Log</button>
          </div>

          <div class="glass-panel border border-base-300 rounded-2xl overflow-hidden shadow-sm">
            <div class="overflow-x-auto max-h-[600px] w-full">
              <table class="table table-xs table-pin-rows table-zebra min-w-[850px]">
                <thead class="bg-base-200 text-base-content/70 font-mono text-[11px] border-b border-base-300">
                  <tr>
                    <th>Timestamp (IST)</th>
                    <th>Action</th>
                    <th>Resource</th>
                    <th>Operator</th>
                    <th>Details / Payload</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-base-200">
                  @if (auditLogs().length === 0) {
                    <tr>
                      <td colspan="5" class="text-center py-8 text-base-content/40 text-xs">No audit logs recorded yet.</td>
                    </tr>
                  } @else {
                    @for (log of auditLogs(); track log.id) {
                      <tr class="font-mono text-[11px] hover:bg-base-200/50 transition-colors">
                        <td class="text-base-content/60 font-sans text-xs whitespace-nowrap">{{ log.timestamp | date:'medium' }}</td>
                        <td>
                          <span
                            class="badge badge-xs font-mono font-semibold"
                            [ngClass]="{
                              'badge-success': log.action.includes('APPROVE') || log.action.includes('POSTED'),
                              'badge-error': log.action.includes('REJECT') || log.action.includes('REVERSAL') || log.action.includes('REVOKE'),
                              'badge-info': log.action.includes('CREATE') || log.action.includes('UPDATE'),
                              'badge-neutral': true
                            }"
                          >
                            {{ log.action }}
                          </span>
                        </td>
                        <td class="text-primary font-bold">{{ log.resource }}</td>
                        <td class="text-base-content/80 font-sans text-xs">{{ log.user?.fullName || 'System Automated' }}</td>
                        <td class="text-base-content/70 max-w-md truncate font-sans text-xs" [title]="log.details">
                          {{ log.details || '-' }}
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- TAB 5: Redis & Ingestion Infrastructure -->
      @if (activeTab === 'redis') {
        <div class="space-y-6 max-w-4xl">
          <div class="glass-panel border border-base-300 rounded-2xl p-6 shadow-sm space-y-4 text-base-content">
            <div class="flex items-center justify-between border-b border-base-300 pb-3">
              <div>
                <h3 class="text-sm font-bold text-base-content flex items-center gap-2">
                  <span class="text-warning">⚡</span> Redis Exact Whitelist Set (Rust TCP Projection)
                </h3>
                <p class="text-xs text-base-content/60">Operational projection key <code class="text-primary font-mono font-bold">vltd:active_imeis</code> accessed by Rust server</p>
              </div>
              <button (click)="reconcileRedis()" class="btn btn-sm btn-primary text-xs font-semibold shadow-md shadow-primary/20">
                Safe Reconcile & Rebuild Set
              </button>
            </div>

            @if (redisHealth(); as r) {
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
                <div class="bg-base-200/50 p-3 rounded-xl border border-base-300 text-center">
                  <span class="text-[10px] text-base-content/60 block font-sans">PostgreSQL Approved Count</span>
                  <span class="text-base font-bold text-primary">{{ r.postgresApprovedCount }}</span>
                </div>
                <div class="bg-base-200/50 p-3 rounded-xl border border-base-300 text-center">
                  <span class="text-[10px] text-base-content/60 block font-sans">Redis Set Count (SCARD)</span>
                  <span class="text-base font-bold text-success">{{ r.redisActiveCount }}</span>
                </div>
                <div class="bg-base-200/50 p-3 rounded-xl border border-base-300 text-center">
                  <span class="text-[10px] text-base-content/60 block font-sans">Synchronization Health</span>
                  <span class="text-base font-bold" [ngClass]="r.synchronized ? 'text-success' : 'text-error'">
                    {{ r.synchronized ? '✓ In Sync (100%)' : '⚠ Reconcile Needed' }}
                  </span>
                </div>
              </div>
            }

            <div class="p-3 bg-base-200/40 rounded-xl border border-base-300 text-xs text-base-content/70 space-y-1">
              <div class="font-semibold text-base-content">Fail-closed Architecture Rules:</div>
              <div>• PostgreSQL is authoritative. Redis is the operational projection for Rust.</div>
              <div>• Rust TCP server admits devices using exact check: <code class="text-success font-mono font-bold">SISMEMBER vltd:active_imeis &lt;IMEI&gt;</code>.</div>
              <div>• If Redis is unreachable, new admissions are dropped (fail-closed policy).</div>
              <div>• Connected sockets are verified every 30 seconds against the set for revocation.</div>
            </div>
          </div>
        </div>
      }

      <!-- Modal: Create New Operator -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isUserModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-md text-xs text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-primary">👤</span> Add System Operator
            </h3>
            <button (click)="isUserModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <div class="space-y-3.5 mt-4 font-sans">
            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Full Name *</label>
              <input
                type="text"
                [(ngModel)]="newUser.fullName"
                placeholder="e.g. Arjun Sharma"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Email Address *</label>
              <input
                type="email"
                [(ngModel)]="newUser.email"
                placeholder="e.g. arjun.s@fleetcommand.in"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Phone Number</label>
              <input
                type="text"
                [(ngModel)]="newUser.phone"
                placeholder="e.g. 9811002233"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Assign Role *</label>
              <select [(ngModel)]="newUser.roleName" class="select select-bordered select-sm w-full bg-base-200/50 border-base-300 text-xs text-base-content focus:bg-base-100 focus:border-primary">
                <option value="OPERATIONS_MANAGER">OPERATIONS_MANAGER (Whitelisting & Inventory)</option>
                <option value="FINANCE_OFFICER">FINANCE_OFFICER (Receipts & Invoicing)</option>
                <option value="FIELD_TECHNICIAN">FIELD_TECHNICIAN (Tickets & Fitment)</option>
                <option value="COMPLIANCE_AUDITOR">COMPLIANCE_AUDITOR (Read-only Audit)</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN (Full Platform Authority)</option>
              </select>
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Temporary Initial Password</label>
              <input
                type="password"
                [(ngModel)]="newUser.password"
                placeholder="Defaults to Fleet@1234"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 font-mono text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>
          </div>

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="isUserModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs text-base-content/70">Cancel</button>
            <button
              [disabled]="!newUser.fullName || !newUser.email"
              (click)="submitCreateUser()"
              class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
            >
              Create Account
            </button>
          </div>
        </div>
      </dialog>
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  activeTab: 'org' | 'users' | 'roles' | 'audit' | 'redis' = 'org';

  // Org Settings
  orgSettings = {
    name: 'FleetCommand India Pvt Ltd',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    expiryReminderWindowDays: 15,
    onlineThresholdSeconds: 120,
    staleThresholdSeconds: 600,
  };
  isSavingOrg = signal<boolean>(false);

  // Users
  users = signal<any[]>([]);
  isUserModalOpen = signal<boolean>(false);
  newUser = {
    fullName: '',
    email: '',
    phone: '',
    roleName: 'OPERATIONS_MANAGER',
    password: '',
  };

  // Roles & Audit
  roles = signal<any[]>([]);
  auditLogs = signal<any[]>([]);

  // Redis
  redisHealth = signal<any>(null);

  ngOnInit() {
    this.loadOrgSettings();
    this.checkRedis();
  }

  loadOrgSettings() {
    this.api.get<any>('admin/settings').subscribe({
      next: (data) => {
        if (data) this.orgSettings = { ...this.orgSettings, ...data };
      },
    });
  }

  saveOrgSettings() {
    this.isSavingOrg.set(true);
    this.api.put('admin/settings', this.orgSettings).subscribe({
      next: () => {
        this.isSavingOrg.set(false);
        this.toast.success('Organization business settings updated successfully');
      },
      error: () => this.isSavingOrg.set(false),
    });
  }

  loadUsers() {
    this.api.get<any[]>('admin/users').subscribe((data) => this.users.set(data || []));
  }

  openCreateUserModal() {
    this.newUser = {
      fullName: '',
      email: '',
      phone: '',
      roleName: 'OPERATIONS_MANAGER',
      password: '',
    };
    this.isUserModalOpen.set(true);
  }

  submitCreateUser() {
    this.api.post('admin/users', this.newUser).subscribe({
      next: () => {
        this.toast.success(`Operator ${this.newUser.fullName} added successfully`);
        this.isUserModalOpen.set(false);
        this.loadUsers();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'Failed to create user');
      },
    });
  }

  toggleUserStatus(user: any) {
    this.api.put<any>(`admin/users/${user.id}/toggle-status`, {}).subscribe({
      next: (updated) => {
        this.toast.success(`User status changed to ${updated.isActive ? 'Active' : 'Inactive'}`);
        this.loadUsers();
      },
    });
  }

  loadRoles() {
    this.api.get<any[]>('admin/roles').subscribe((data) => this.roles.set(data || []));
  }

  loadAuditLogs() {
    this.api.get<any[]>('admin/audit-logs').subscribe((data) => this.auditLogs.set(data || []));
  }

  checkRedis() {
    this.api.post<any>('whitelist/reconcile', {}).subscribe({
      next: (data) => this.redisHealth.set(data),
    });
  }

  reconcileRedis() {
    this.api.post<any>('whitelist/reconcile', {}).subscribe({
      next: (data) => {
        this.redisHealth.set(data);
        this.toast.success(`Redis Set reconciled! ${data.redisActiveCount} active IMEIs verified in 'vltd:active_imeis'.`);
      },
    });
  }
}
