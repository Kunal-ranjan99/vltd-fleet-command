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
      <!-- Main Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              eSIM Expiry & Telecalling CRM
              <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-400 dark:border-indigo-800/60 font-mono">
                Call Center Hub
              </span>
            </h2>
            @if (summary()?.callbacksDue > 0) {
              <span class="animate-pulse px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-white shadow-xs">
                🔔 {{ summary()?.callbacksDue }} Callbacks Due
              </span>
            }
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage pending recharge calls, record customer responses, schedule callbacks (e.g. call on 31st), and view previous conversation histories.
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <!-- View Mode Toggle -->
          <div class="join border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-900">
            <button
              (click)="viewMode.set('telecalling')"
              class="join-item px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
              [ngClass]="viewMode() === 'telecalling' ? 'bg-primary text-primary-content shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'"
            >
              🎧 Call Center Mode
            </button>
            <button
              (click)="viewMode.set('grid')"
              class="join-item px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
              [ngClass]="viewMode() === 'grid' ? 'bg-primary text-primary-content shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'"
            >
              📊 Expiry Grid Mode
            </button>
          </div>

          <button (click)="openAutomatedCampaignModal()" class="btn btn-primary text-xs font-semibold shadow-md shadow-primary/20">
            ⚡ Automated WhatsApp
          </button>
          <a routerLink="/recharge-orders" class="btn btn-outline text-xs">
            Recharge Orders 🔄
          </a>
          <button (click)="loadExpiryData()" class="btn btn-outline text-xs">
            Refresh
          </button>
        </div>
      </div>

      <!-- Operational Category & Telecalling Quick Filter Tabs -->
      @if (summary(); as s) {
        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          <!-- Priority Tab 1: Scheduled Callbacks Due Today / Overdue -->
          <button
            (click)="selectCategory('CALLBACKS_DUE')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer relative overflow-hidden"
            [ngClass]="activeCategory === 'CALLBACKS_DUE' ? 'bg-amber-50 border-amber-400 dark:bg-amber-950/50 dark:border-amber-600 ring-2 ring-amber-400/30 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="flex items-center justify-between">
              <span class="text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase font-mono">🔔 Callbacks</span>
              @if (s.callbacksDue > 0) {
                <span class="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
              }
            </div>
            <div class="text-xl font-bold font-mono text-amber-700 dark:text-amber-300 mt-1">{{ s.callbacksDue }}</div>
            <div class="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium truncate">
              {{ s.callbacksToday }} Today · {{ s.callbacksOverdue }} Overdue
            </div>
          </button>

          <!-- Priority Tab 2: Full Telecalling Queue (Pending Recharges) -->
          <button
            (click)="selectCategory('TELECALLING_QUEUE')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'TELECALLING_QUEUE' ? 'bg-indigo-50 border-indigo-300 dark:bg-indigo-950/50 dark:border-indigo-700 ring-2 ring-indigo-400/30 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-indigo-700 dark:text-indigo-400 font-bold uppercase font-mono">🎧 Call Queue</div>
            <div class="text-xl font-bold font-mono text-indigo-700 dark:text-indigo-300 mt-1">
              {{ s.expired + s.today + s.within7Days + s.within15Days }}
            </div>
            <div class="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5 font-medium">Pending Recharge</div>
          </button>

          <!-- Expired / Overdue -->
          <button
            (click)="selectCategory('EXPIRED')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'EXPIRED' ? 'bg-rose-50 border-rose-300 dark:bg-rose-950/40 dark:border-rose-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Expired</div>
            <div class="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">{{ s.expired }}</div>
            <div class="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 font-medium">Overdue</div>
          </button>

          <!-- Expiring Today -->
          <button
            (click)="selectCategory('TODAY')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'TODAY' ? 'bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:border-amber-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Expiring Today</div>
            <div class="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{{ s.today }}</div>
            <div class="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium">IST Midnight</div>
          </button>

          <!-- 1-7 Days -->
          <button
            (click)="selectCategory('WITHIN_7_DAYS')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'WITHIN_7_DAYS' ? 'bg-amber-50 border-amber-400 dark:bg-amber-950/40 dark:border-amber-600 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">1–7 Days</div>
            <div class="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{{ s.within7Days }}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">High Priority</div>
          </button>

          <!-- 8-15 Days -->
          <button
            (click)="selectCategory('WITHIN_15_DAYS')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'WITHIN_15_DAYS' ? 'bg-sky-50 border-sky-300 dark:bg-sky-950/40 dark:border-sky-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">8–15 Days</div>
            <div class="text-xl font-bold font-mono text-sky-600 dark:text-sky-400 mt-1">{{ s.within15Days }}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Advance Notice</div>
          </button>

          <!-- Active Beyond -->
          <button
            (click)="selectCategory('ACTIVE_BEYOND')"
            class="p-3 rounded-xl border text-left transition-all cursor-pointer"
            [ngClass]="activeCategory === 'ACTIVE_BEYOND' ? 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-700 shadow-xs' : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'"
          >
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Active Beyond</div>
            <div class="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{{ s.activeBeyond }}</div>
            <div class="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">Valid</div>
          </button>

          <!-- Calls Made Today -->
          <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-left">
            <div class="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase font-mono">Calls Today</div>
            <div class="text-xl font-bold font-mono text-slate-800 dark:text-slate-200 mt-1">{{ s.callsMadeToday }}</div>
            <div class="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">Logged by Agents</div>
          </div>
        </div>
      }

      <!-- Search & Status Banner -->
      <div class="bg-white dark:bg-[#111827] p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div class="flex items-center gap-2 w-full sm:w-auto flex-1 max-w-xl">
          <input
            type="text"
            [(ngModel)]="searchQuery"
            (keyup.enter)="loadExpiryData()"
            placeholder="Search customer, phone, vehicle plate, notes, agent name..."
            class="input input-sm flex-1"
          />
          <button (click)="loadExpiryData()" class="btn btn-primary btn-sm">Search</button>
        </div>

        <div class="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            Auto-Queue: Today's callbacks sorted to top
          </span>
          <span class="font-bold text-slate-700 dark:text-slate-300 font-mono">
            Showing {{ items().length }} records
          </span>
        </div>
      </div>

      <!-- ============================================================== -->
      <!-- VIEW 1: TELECALLING CRM CARDS VIEW (Focused Operator Mode)    -->
      <!-- ============================================================== -->
      @if (viewMode() === 'telecalling') {
        @if (loading()) {
          <div class="p-12 text-center bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <span class="loading loading-spinner text-primary loading-lg"></span>
            <p class="text-xs text-slate-500 mt-2 font-mono">Loading prioritized telecalling queue...</p>
          </div>
        } @else if (items().length === 0) {
          <div class="p-12 text-center bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 text-xs">
            <p class="text-2xl mb-2">🎉</p>
            <p class="font-bold text-slate-700 dark:text-slate-300">No pending calls found in this category!</p>
            <p class="mt-1">All customers contacted or no callbacks scheduled for the selected filter.</p>
          </div>
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            @for (item of items(); track item.subscriptionId) {
              <div
                class="rounded-xl border transition-all p-4 flex flex-col justify-between relative shadow-2xs hover:shadow-md"
                [ngClass]="{
                  'bg-amber-50/70 border-amber-400 dark:bg-amber-950/30 dark:border-amber-600 ring-2 ring-amber-400/20': item.isCallbackDueToday,
                  'bg-rose-50/60 border-rose-400 dark:bg-rose-950/30 dark:border-rose-600 ring-2 ring-rose-400/20': item.isCallbackOverdue,
                  'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800': !item.isCallbackDueToday && !item.isCallbackOverdue
                }"
              >
                <!-- Priority Callback Badge Ribbon -->
                @if (item.isCallbackDueToday) {
                  <div class="mb-2 flex items-center justify-between bg-amber-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xs">
                    <span class="flex items-center gap-1.5">
                      <span>🔔</span> CALLBACK DUE TODAY!
                    </span>
                    <span class="font-mono text-[10px] uppercase bg-black/20 px-1.5 py-0.5 rounded">
                      {{ item.latestCallLog?.callbackSlot || 'Anytime' }}
                    </span>
                  </div>
                } @else if (item.isCallbackOverdue) {
                  <div class="mb-2 flex items-center justify-between bg-rose-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xs">
                    <span class="flex items-center gap-1.5">
                      <span>⚠️</span> MISSED / OVERDUE CALLBACK
                    </span>
                    <span class="font-mono text-[10px] uppercase bg-black/20 px-1.5 py-0.5 rounded">
                      Due: {{ item.latestCallLog?.callbackFormatted || 'Past' }}
                    </span>
                  </div>
                }

                <div>
                  <!-- Customer Header & Phone -->
                  <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h4 class="font-bold text-slate-900 dark:text-white text-sm line-clamp-1">
                        {{ item.customer?.name || 'Unassigned Customer' }}
                      </h4>
                      <div class="flex items-center gap-2 mt-1">
                        @if (item.customer?.phone) {
                          <a
                            [href]="'tel:' + item.customer.phone"
                            class="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline font-mono bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800"
                            title="Click to dial phone directly"
                          >
                            📞 {{ item.customer.phone }}
                          </a>
                        } @else {
                          <span class="text-xs text-slate-400 italic">No phone recorded</span>
                        }
                      </div>
                    </div>

                    <!-- Expiry countdown badge -->
                    @if (getDaysRemainingBadge(item); as b) {
                      <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0" [ngClass]="b.badgeClass">
                        {{ b.label }}
                      </span>
                    }
                  </div>

                  <!-- Vehicle & Validity Info -->
                  <div class="grid grid-cols-2 gap-2 my-2.5 text-xs">
                    <div class="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <span class="text-[10px] text-slate-400 block font-mono">Vehicle Plate</span>
                      <span class="font-bold font-mono text-slate-800 dark:text-slate-200 text-xs">
                        {{ item.vehicle?.registrationNumber || 'No Plate' }}
                      </span>
                    </div>

                    <div class="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <span class="text-[10px] text-slate-400 block font-mono">Plan / Validity</span>
                      <span class="font-semibold text-emerald-600 dark:text-emerald-400 text-xs">
                        ₹{{ item.pricePaise / 100 }} · {{ item.expiryFormatted }}
                      </span>
                    </div>
                  </div>

                  <!-- Previous Response History Preview -->
                  <div class="my-2 p-2.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-xs">
                    <div class="flex items-center justify-between text-[11px] mb-1">
                      <span class="text-slate-400 font-mono font-medium">Last Call Outcome</span>
                      @if (item.totalCallsCount > 1) {
                        <span class="text-[10px] text-slate-500 font-mono bg-slate-200 dark:bg-slate-700 px-1.5 rounded">
                          {{ item.totalCallsCount }} total calls
                        </span>
                      }
                    </div>

                    @if (item.latestCallLog; as call) {
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border" [ngClass]="getDispositionBadgeClass(call.disposition)">
                          {{ getDispositionIcon(call.disposition) }} {{ call.dispositionLabel || call.disposition }}
                        </span>
                        <span class="text-[10px] text-slate-400 font-mono">
                          by {{ call.operatorName }} · {{ call.createdAtFormatted }}
                        </span>
                      </div>

                      @if (call.callbackFormatted) {
                        <div class="text-[11px] font-medium text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1">
                          <span>⏰ Callback requested:</span>
                          <span class="font-mono font-bold">{{ call.callbackFormatted }}</span>
                          @if (call.callbackSlot) {
                            <span class="text-[10px] text-slate-500">({{ call.callbackSlot }})</span>
                          }
                        </div>
                      }

                      @if (call.notes) {
                        <p class="text-[11px] text-slate-600 dark:text-slate-300 italic mt-1 bg-white dark:bg-slate-900 p-1.5 rounded border border-slate-200 dark:border-slate-700 line-clamp-2">
                          "{{ call.notes }}"
                        </p>
                      }
                    } @else {
                      <div class="text-[11px] text-slate-400 italic">
                        No previous response recorded. Ready for initial call.
                      </div>
                    }
                  </div>
                </div>

                <!-- Call Center Quick Actions -->
                <div class="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5">
                  <button
                    (click)="openCallModal(item)"
                    class="btn btn-sm btn-primary flex-1 font-semibold text-xs shadow-xs"
                  >
                    📞 Call & Record Response
                  </button>

                  <button
                    (click)="openWhatsAppModal(item)"
                    class="btn btn-sm btn-outline text-xs px-2.5"
                    title="Send WhatsApp notice"
                  >
                    💬 WA
                  </button>

                  <button
                    (click)="createDirectRecharge(item)"
                    class="btn btn-sm btn-outline text-xs px-2.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                    title="Direct Recharge"
                  >
                    ⚡ OTA
                  </button>
                </div>
              </div>
            }
          </div>
        }
      }

      <!-- ============================================================== -->
      <!-- VIEW 2: STANDARD EXPIRY GRID (Detailed Tabular View)          -->
      <!-- ============================================================== -->
      @if (viewMode() === 'grid') {
        <div class="table-container relative overflow-hidden">
          <div class="overflow-x-auto max-h-[650px] w-full">
            <table class="table min-w-[1050px]">
              <thead>
                <tr>
                  <th>Customer & Phone</th>
                  <th>Vehicle Reg</th>
                  <th>Masked IMEI</th>
                  <th>Expiry Date & Status</th>
                  <th>Plan & Price</th>
                  <th>Latest Call Response</th>
                  <th>Scheduled Callback</th>
                  <th class="sticky-action text-right pr-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                @if (loading()) {
                  <tr>
                    <td colspan="8" class="text-center py-12">
                      <span class="loading loading-spinner text-indigo-600"></span>
                    </td>
                  </tr>
                } @else if (items().length === 0) {
                  <tr>
                    <td colspan="8" class="text-center py-10 text-slate-400 dark:text-slate-500 text-xs">
                      No subscriptions found in this operational category.
                    </td>
                  </tr>
                } @else {
                  @for (item of items(); track item.subscriptionId) {
                    <tr
                      class="group font-mono text-[11px]"
                      [ngClass]="{
                        'bg-amber-50/60 dark:bg-amber-950/30 border-l-4 border-l-amber-500': item.isCallbackDueToday,
                        'bg-rose-50/50 dark:bg-rose-950/20 border-l-4 border-l-rose-500': item.isCallbackOverdue
                      }"
                    >
                      <td class="font-sans font-medium text-slate-900 dark:text-slate-100 text-xs">
                        <div class="font-bold">{{ item.customer?.name || 'Unassigned Customer' }}</div>
                        @if (item.customer?.phone) {
                          <a [href]="'tel:' + item.customer.phone" class="text-indigo-600 dark:text-indigo-400 hover:underline font-mono text-[11px]">
                            📞 {{ item.customer.phone }}
                          </a>
                        }
                      </td>

                      <td class="font-semibold text-slate-800 dark:text-slate-200">
                        {{ item.vehicle?.registrationNumber || '-' }}
                      </td>

                      <td class="text-indigo-600 dark:text-indigo-400 font-semibold">
                        <div>{{ item.maskedImei }}</div>
                        <div class="text-[10px] text-slate-400 font-sans">{{ item.providerName }}</div>
                      </td>

                      <td class="text-slate-700 dark:text-slate-300">
                        <div>{{ item.expiryFormatted }}</div>
                        @if (getDaysRemainingBadge(item); as b) {
                          <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-mono font-medium border mt-0.5" [ngClass]="b.badgeClass">
                            {{ b.label }}
                          </span>
                        }
                      </td>

                      <td class="font-sans text-xs">
                        <div class="text-emerald-600 dark:text-emerald-400 font-mono font-semibold">₹{{ item.pricePaise / 100 }}</div>
                        <div class="text-[10px] text-slate-500 dark:text-slate-400">{{ item.planName }}</div>
                      </td>

                      <!-- Latest Call Response -->
                      <td class="font-sans text-xs">
                        @if (item.latestCallLog; as call) {
                          <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border" [ngClass]="getDispositionBadgeClass(call.disposition)">
                            {{ getDispositionIcon(call.disposition) }} {{ call.dispositionLabel || call.disposition }}
                          </span>
                          <div class="text-[10px] text-slate-400 font-mono mt-0.5">by {{ call.operatorName }}</div>
                          @if (call.notes) {
                            <div class="text-[10px] text-slate-600 dark:text-slate-400 italic line-clamp-1 mt-0.5">"{{ call.notes }}"</div>
                          }
                        } @else {
                          <span class="text-[10px] text-slate-400 italic">No calls yet</span>
                        }
                      </td>

                      <!-- Scheduled Callback -->
                      <td class="font-sans text-xs">
                        @if (item.isCallbackDueToday) {
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white shadow-2xs">
                            🔔 TODAY
                          </span>
                          <div class="text-[10px] text-amber-700 dark:text-amber-400 font-mono mt-0.5">{{ item.latestCallLog?.callbackSlot || 'Anytime' }}</div>
                        } @else if (item.isCallbackOverdue) {
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                            ⚠️ OVERDUE
                          </span>
                          <div class="text-[10px] text-rose-600 font-mono mt-0.5">{{ item.latestCallLog?.callbackFormatted }}</div>
                        } @else if (item.latestCallLog?.callbackFormatted) {
                          <div class="text-indigo-600 dark:text-indigo-400 font-mono text-[11px] font-semibold">
                            ⏰ {{ item.latestCallLog.callbackFormatted }}
                          </div>
                          <div class="text-[10px] text-slate-400">{{ item.latestCallLog.callbackSlot || 'Scheduled' }}</div>
                        } @else {
                          <span class="text-[10px] text-slate-400">-</span>
                        }
                      </td>

                      <td class="sticky-action text-right pr-4">
                        <div class="flex items-center justify-end gap-1.5 font-sans">
                          <button
                            (click)="openCallModal(item)"
                            class="btn btn-xs btn-primary font-medium"
                            title="Log telecalling response"
                          >
                            📞 Call
                          </button>
                          <button
                            (click)="openWhatsAppModal(item)"
                            class="btn btn-xs btn-outline font-medium"
                            title="Send WhatsApp notice"
                          >
                            💬 WA
                          </button>
                          <button
                            (click)="createDirectRecharge(item)"
                            class="btn btn-xs btn-outline font-medium text-emerald-600"
                            title="Direct recharge"
                          >
                            ⚡ OTA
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

      <!-- ============================================================== -->
      <!-- MODAL 1: TELECALLING WORKSPACE & PREVIOUS HISTORY MODAL         -->
      <!-- ============================================================== -->
      <dialog id="callModal" class="modal" [ngClass]="{ 'modal-open': isCallModalOpen() }">
        <div class="modal-box max-w-4xl text-xs shadow-2xl p-6 bg-base-100 border border-slate-200 dark:border-slate-800">
          @if (selectedItem(); as itm) {
            <!-- Modal Header -->
            <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div class="flex items-center gap-3">
                <span class="text-2xl p-2 rounded-xl bg-primary/10 text-primary">🎧</span>
                <div>
                  <h3 class="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    Telecalling Workspace · {{ itm.customer?.name || 'Customer' }}
                  </h3>
                  <div class="flex items-center gap-3 text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                    <span>Vehicle: <strong class="text-slate-800 dark:text-slate-200">{{ itm.vehicle?.registrationNumber || itm.imei }}</strong></span>
                    <span>·</span>
                    <span>Expires: <strong class="text-amber-600 dark:text-amber-400">{{ itm.expiryFormatted }}</strong></span>
                    <span>·</span>
                    <span>Plan: <strong>₹{{ itm.pricePaise / 100 }}</strong></span>
                  </div>
                </div>
              </div>

              <button (click)="isCallModalOpen.set(false)" class="btn btn-ghost btn-sm text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <!-- Quick Dial Strip -->
            <div class="my-3.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
              <div class="flex items-center gap-3">
                <span class="text-slate-500 font-medium">Customer Phone:</span>
                <span class="text-base font-bold font-mono text-indigo-600 dark:text-indigo-400">
                  {{ itm.customer?.phone || 'No phone provided' }}
                </span>
              </div>

              <div class="flex items-center gap-2">
                @if (itm.customer?.phone) {
                  <a
                    [href]="'tel:' + itm.customer.phone"
                    class="btn btn-xs btn-primary font-semibold text-xs"
                    title="Dial phone directly"
                  >
                    📞 Click to Dial Now
                  </a>
                  <a
                    [href]="'https://wa.me/' + (itm.customer.whatsappNumber || itm.customer.phone).replace('+', '')"
                    target="_blank"
                    class="btn btn-xs btn-success text-white font-semibold text-xs"
                  >
                    💬 Open WhatsApp
                  </a>
                }
              </div>
            </div>

            <!-- Two-Column Workspace: Left = Previous Conversation History, Right = Log New Response -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4">
              <!-- COLUMN 1: Previous Conversation History (5 cols) -->
              <div class="lg:col-span-5 space-y-3 border-r border-slate-200 dark:border-slate-800 pr-0 lg:pr-4">
                <div class="flex items-center justify-between">
                  <h4 class="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                    <span>📜</span> Previous Responses & History
                  </h4>
                  <span class="text-[10px] text-slate-400 font-mono">
                    {{ callHistory().length }} records
                  </span>
                </div>

                @if (loadingHistory()) {
                  <div class="p-8 text-center text-slate-400">
                    <span class="loading loading-spinner loading-sm text-primary"></span>
                    <p class="text-[10px] mt-1 font-mono">Loading history logs...</p>
                  </div>
                } @else if (callHistory().length === 0) {
                  <div class="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                    <p class="text-xl mb-1">📝</p>
                    <p class="font-semibold text-slate-600 dark:text-slate-400">No prior call records found.</p>
                    <p class="text-[11px] mt-0.5">This will be the first logged outreach attempt for this customer.</p>
                  </div>
                } @else {
                  <div class="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    @for (log of callHistory(); track log.id) {
                      <div class="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 text-xs space-y-1">
                        <div class="flex items-center justify-between text-[10px]">
                          <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-bold border" [ngClass]="getDispositionBadgeClass(log.disposition)">
                            {{ getDispositionIcon(log.disposition) }} {{ log.dispositionLabel || log.disposition }}
                          </span>
                          <span class="text-slate-400 font-mono">{{ log.createdAtFormatted }}</span>
                        </div>

                        <div class="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                          Agent: <span class="font-bold text-indigo-600 dark:text-indigo-400">{{ log.operatorName }}</span>
                        </div>

                        @if (log.callbackFormatted) {
                          <div class="text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800/50">
                            ⏰ Next Callback: {{ log.callbackFormatted }} ({{ log.callbackSlot || 'Anytime' }})
                          </div>
                        }

                        @if (log.promiseAmount) {
                          <div class="text-[11px] font-semibold text-purple-700 dark:text-purple-400">
                            🤝 Promised ₹{{ log.promiseAmount }} on {{ log.promiseDateFormatted || 'agreed date' }}
                          </div>
                        }

                        @if (log.notes) {
                          <p class="text-[11px] text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded border border-slate-100 dark:border-slate-800">
                            "{{ log.notes }}"
                          </p>
                        }
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- COLUMN 2: Record Current Call Outcome Form (7 cols) -->
              <div class="lg:col-span-7 space-y-3.5">
                <h4 class="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                  <span>✍️</span> Record Call Outcome & Action
                </h4>

                <!-- Quick Disposition Selector Buttons -->
                <div>
                  <label class="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5 text-xs">
                    Select Customer Response / Disposition:
                  </label>
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      (click)="setDisposition('CALL_AGAIN')"
                      class="btn btn-sm text-xs justify-start transition-all cursor-pointer"
                      [ngClass]="callForm.disposition === 'CALL_AGAIN' ? 'btn-warning font-bold shadow-xs' : 'btn-outline border-slate-200 dark:border-slate-700'"
                    >
                      ⏰ Call Again / Postpone
                    </button>

                    <button
                      type="button"
                      (click)="setDisposition('NO_ANSWER')"
                      class="btn btn-sm text-xs justify-start transition-all cursor-pointer"
                      [ngClass]="callForm.disposition === 'NO_ANSWER' ? 'btn-neutral font-bold shadow-xs' : 'btn-outline border-slate-200 dark:border-slate-700'"
                    >
                      📵 No Answer / Ringing
                    </button>

                    <button
                      type="button"
                      (click)="setDisposition('PROMISED_TO_PAY')"
                      class="btn btn-sm text-xs justify-start transition-all cursor-pointer"
                      [ngClass]="callForm.disposition === 'PROMISED_TO_PAY' ? 'btn-info font-bold text-white shadow-xs' : 'btn-outline border-slate-200 dark:border-slate-700'"
                    >
                      🤝 Promised to Pay
                    </button>

                    <button
                      type="button"
                      (click)="setDisposition('RECHARGED')"
                      class="btn btn-sm text-xs justify-start transition-all cursor-pointer"
                      [ngClass]="callForm.disposition === 'RECHARGED' ? 'btn-success font-bold text-white shadow-xs' : 'btn-outline border-slate-200 dark:border-slate-700'"
                    >
                      ✅ Already Recharged
                    </button>

                    <button
                      type="button"
                      (click)="setDisposition('BUSY')"
                      class="btn btn-sm text-xs justify-start transition-all cursor-pointer"
                      [ngClass]="callForm.disposition === 'BUSY' ? 'btn-warning font-bold shadow-xs' : 'btn-outline border-slate-200 dark:border-slate-700'"
                    >
                      ⏳ Busy / Call Later
                    </button>

                    <button
                      type="button"
                      (click)="setDisposition('NOT_INTERESTED')"
                      class="btn btn-sm text-xs justify-start transition-all cursor-pointer"
                      [ngClass]="callForm.disposition === 'NOT_INTERESTED' ? 'btn-error font-bold text-white shadow-xs' : 'btn-outline border-slate-200 dark:border-slate-700'"
                    >
                      🚫 Not Interested / Sold
                    </button>
                  </div>
                </div>

                <!-- Conditional Scheduled Callback Date & Slot (For CALL_AGAIN, PROMISED_TO_PAY, BUSY) -->
                @if (callForm.disposition === 'CALL_AGAIN' || callForm.disposition === 'PROMISED_TO_PAY' || callForm.disposition === 'BUSY') {
                  <div class="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2.5">
                    <div class="flex items-center justify-between">
                      <label class="font-bold text-amber-900 dark:text-amber-200 text-xs flex items-center gap-1.5">
                        <span>⏰</span> Scheduled Next Callback Date & Time
                      </label>
                      <span class="text-[10px] text-amber-700 dark:text-amber-300 font-mono">Will trigger at top of queue</span>
                    </div>

                    <!-- Quick Preset Chips (e.g. Tomorrow, 3 Days, End of Month) -->
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-[10px] text-slate-500 font-medium">Quick Presets:</span>
                      <button
                        type="button"
                        (click)="setCallbackPreset('tomorrow')"
                        class="btn btn-xs btn-outline bg-white dark:bg-slate-800 text-[10px]"
                      >
                        Tomorrow
                      </button>
                      <button
                        type="button"
                        (click)="setCallbackPreset('in3days')"
                        class="btn btn-xs btn-outline bg-white dark:bg-slate-800 text-[10px]"
                      >
                        In 3 Days
                      </button>
                      <button
                        type="button"
                        (click)="setCallbackPreset('in7days')"
                        class="btn btn-xs btn-outline bg-white dark:bg-slate-800 text-[10px]"
                      >
                        In 7 Days
                      </button>
                      <button
                        type="button"
                        (click)="setCallbackPreset('endOfMonth')"
                        class="btn btn-xs btn-outline bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-200 font-bold text-[10px]"
                      >
                        End of Month (31st)
                      </button>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label class="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Callback Date:
                        </label>
                        <input
                          type="date"
                          [(ngModel)]="callForm.callbackDate"
                          class="input input-sm w-full font-mono text-xs bg-white dark:bg-slate-900"
                        />
                      </div>

                      <div>
                        <label class="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Preferred Slot / Time:
                        </label>
                        <select [(ngModel)]="callForm.callbackSlot" class="select select-sm w-full text-xs bg-white dark:bg-slate-900">
                          <option value="Morning (10:00 AM)">Morning (10:00 AM)</option>
                          <option value="Afternoon (02:00 PM)">Afternoon (02:00 PM)</option>
                          <option value="Evening (05:00 PM)">Evening (05:00 PM)</option>
                          <option value="Anytime">Anytime during business hours</option>
                        </select>
                      </div>
                    </div>
                  </div>
                }

                <!-- Conditional Promised Payment Fields -->
                @if (callForm.disposition === 'PROMISED_TO_PAY') {
                  <div class="p-3 rounded-xl bg-purple-50/80 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-800 grid grid-cols-2 gap-2.5">
                    <div>
                      <label class="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Promised Amount (₹):
                      </label>
                      <input
                        type="number"
                        [(ngModel)]="callForm.promiseAmount"
                        placeholder="1200"
                        class="input input-sm w-full font-mono text-xs bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label class="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Commitment Date:
                      </label>
                      <input
                        type="date"
                        [(ngModel)]="callForm.promiseDate"
                        class="input input-sm w-full font-mono text-xs bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                }

                <!-- Operator Notes / Remarks (CRITICAL) -->
                <div>
                  <label class="block font-semibold text-slate-700 dark:text-slate-300 mb-1 text-xs">
                    Operator Notes & Customer Remarks (Exact feedback):
                  </label>
                  <textarea
                    [(ngModel)]="callForm.notes"
                    rows="3"
                    placeholder="e.g. Customer told that please call on 31st after 4pm when salary is credited... Spoke to fleet manager who approved renewal next Monday..."
                    class="textarea textarea-bordered w-full text-xs"
                  ></textarea>
                </div>

                <!-- Modal Actions -->
                <div class="modal-action pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <button (click)="isCallModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs">
                    Cancel
                  </button>

                  <button
                    [disabled]="isSavingCall()"
                    (click)="saveCallResponse()"
                    class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
                  >
                    @if (isSavingCall()) {
                      <span class="loading loading-spinner loading-xs"></span>
                    }
                    Save Call Response & Update Queue 💾
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      </dialog>

      <!-- ============================================================== -->
      <!-- MODAL 2: WHATSAPP CLICK-TO-CHAT NOTICE MODAL                   -->
      <!-- ============================================================== -->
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
              <button (click)="launchWhatsApp(p)" class="btn btn-success btn-sm font-medium text-white">
                Open in WhatsApp
              </button>
            </div>
          }
        </div>
      </dialog>

      <!-- ============================================================== -->
      <!-- MODAL 3: AUTOMATED WHATSAPP BUSINESS CAMPAIGN MODAL           -->
      <!-- ============================================================== -->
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

  // Default to TELECALLING_QUEUE for instant operator visibility
  activeCategory = 'TELECALLING_QUEUE';
  viewMode = signal<'telecalling' | 'grid'>('telecalling');
  searchQuery = '';

  // Telecalling Workspace Modal State
  isCallModalOpen = signal<boolean>(false);
  selectedItem = signal<any>(null);
  callHistory = signal<any[]>([]);
  loadingHistory = signal<boolean>(false);
  isSavingCall = signal<boolean>(false);

  callForm = {
    disposition: 'CALL_AGAIN',
    dispositionLabel: 'Call Again / Postponed',
    notes: '',
    callbackDate: '',
    callbackSlot: 'Morning (10:00 AM)',
    promiseAmount: null as number | null,
    promiseDate: '',
  };

  // WhatsApp Click-to-Chat State
  isWhatsAppModalOpen = signal<boolean>(false);
  whatsappPayload = signal<any>(null);

  // Automated Hands-Free Campaign State
  isCampaignModalOpen = signal<boolean>(false);
  isExecutingCampaign = signal<boolean>(false);
  campaignResult = signal<any>(null);
  campaignConfig = {
    provider: 'SIMULATION',
    cooldownHours: 24,
    apiKey: '',
  };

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

  // --- Telecalling Workspace Methods ---

  openCallModal(item: any) {
    this.selectedItem.set(item);

    // Initialize call form with intelligent defaults
    const tomorrowStr = this.calculateDateOffset(1);
    this.callForm = {
      disposition: 'CALL_AGAIN',
      dispositionLabel: 'Call Again / Postponed',
      notes: '',
      callbackDate: tomorrowStr,
      callbackSlot: 'Morning (10:00 AM)',
      promiseAmount: item.pricePaise ? item.pricePaise / 100 : 1200,
      promiseDate: this.calculateDateOffset(3),
    };

    // Load full previous interaction history
    if (item.customer?.id) {
      this.loadingHistory.set(true);
      this.api.get<any[]>(`expiry/call-logs/${item.customer.id}`).subscribe({
        next: (logs) => {
          this.callHistory.set(logs || []);
          this.loadingHistory.set(false);
        },
        error: () => {
          this.callHistory.set([]);
          this.loadingHistory.set(false);
        },
      });
    } else {
      this.callHistory.set([]);
    }

    this.isCallModalOpen.set(true);
  }

  setDisposition(disp: string) {
    this.callForm.disposition = disp;
    switch (disp) {
      case 'CALL_AGAIN':
        this.callForm.dispositionLabel = 'Call Again / Postponed';
        if (!this.callForm.callbackDate) this.callForm.callbackDate = this.calculateDateOffset(1);
        break;
      case 'NO_ANSWER':
        this.callForm.dispositionLabel = 'No Answer / Ringing';
        break;
      case 'PROMISED_TO_PAY':
        this.callForm.dispositionLabel = 'Payment Promised';
        if (!this.callForm.callbackDate) this.callForm.callbackDate = this.calculateDateOffset(2);
        break;
      case 'RECHARGED':
        this.callForm.dispositionLabel = 'Already Recharged';
        break;
      case 'BUSY':
        this.callForm.dispositionLabel = 'Customer Busy / Call Later';
        if (!this.callForm.callbackDate) this.callForm.callbackDate = this.calculateDateOffset(1);
        break;
      case 'NOT_INTERESTED':
        this.callForm.dispositionLabel = 'Not Interested / Vehicle Sold';
        break;
      default:
        this.callForm.dispositionLabel = disp;
        break;
    }
  }

  setCallbackPreset(preset: 'tomorrow' | 'in3days' | 'in7days' | 'endOfMonth') {
    if (preset === 'tomorrow') {
      this.callForm.callbackDate = this.calculateDateOffset(1);
    } else if (preset === 'in3days') {
      this.callForm.callbackDate = this.calculateDateOffset(3);
    } else if (preset === 'in7days') {
      this.callForm.callbackDate = this.calculateDateOffset(7);
    } else if (preset === 'endOfMonth') {
      const now = new Date();
      // Last day of current month (e.g. 30th or 31st)
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const y = lastDay.getFullYear();
      const m = String(lastDay.getMonth() + 1).padStart(2, '0');
      const d = String(lastDay.getDate()).padStart(2, '0');
      this.callForm.callbackDate = `${y}-${m}-${d}`;
    }
  }

  calculateDateOffset(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  saveCallResponse() {
    const item = this.selectedItem();
    if (!item?.customer?.id) {
      this.toast.error('Customer details missing for this record');
      return;
    }

    this.isSavingCall.set(true);

    const requiresCallback =
      this.callForm.disposition === 'CALL_AGAIN' ||
      this.callForm.disposition === 'PROMISED_TO_PAY' ||
      this.callForm.disposition === 'BUSY';

    const payload = {
      customerId: item.customer.id,
      subscriptionId: item.subscriptionId,
      deviceId: item.deviceId,
      vehicleRegNo: item.vehicle?.registrationNumber,
      disposition: this.callForm.disposition,
      dispositionLabel: this.callForm.dispositionLabel,
      notes: this.callForm.notes,
      callbackDate: requiresCallback && this.callForm.callbackDate ? this.callForm.callbackDate : null,
      callbackSlot: requiresCallback ? this.callForm.callbackSlot : null,
      promiseAmount: this.callForm.disposition === 'PROMISED_TO_PAY' ? this.callForm.promiseAmount : null,
      promiseDate: this.callForm.disposition === 'PROMISED_TO_PAY' && this.callForm.promiseDate ? this.callForm.promiseDate : null,
    };

    this.api.post<any>('expiry/call-logs', payload).subscribe({
      next: (res) => {
        this.isSavingCall.set(false);
        this.isCallModalOpen.set(false);
        this.toast.success(
          `Recorded call outcome: ${this.callForm.dispositionLabel}! ${payload.callbackDate ? `Callback scheduled on ${payload.callbackDate}.` : ''}`
        );
        this.loadExpiryData();
      },
      error: (err) => {
        this.isSavingCall.set(false);
        this.toast.error(err?.error?.message || 'Failed to save call log');
      },
    });
  }

  getDispositionBadgeClass(disp: string): string {
    switch (disp) {
      case 'CALL_AGAIN':
        return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-700';
      case 'NO_ANSWER':
        return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
      case 'PROMISED_TO_PAY':
        return 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/80 dark:text-purple-300 dark:border-purple-700';
      case 'RECHARGED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-700';
      case 'BUSY':
        return 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/80 dark:text-orange-300 dark:border-orange-700';
      case 'NOT_INTERESTED':
        return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-700';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300';
    }
  }

  getDispositionIcon(disp: string): string {
    switch (disp) {
      case 'CALL_AGAIN': return '⏰';
      case 'NO_ANSWER': return '📵';
      case 'PROMISED_TO_PAY': return '🤝';
      case 'RECHARGED': return '✅';
      case 'BUSY': return '⏳';
      case 'NOT_INTERESTED': return '🚫';
      default: return '📞';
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

  // --- WhatsApp Dialog Methods ---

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
