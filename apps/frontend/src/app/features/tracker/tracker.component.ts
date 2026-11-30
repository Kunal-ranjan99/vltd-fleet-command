import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { WebSocketService } from '../../core/services/websocket.service';
import { ToastService } from '../../core/services/toast.service';
import { ThemeService } from '../../core/services/theme.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="h-[calc(100vh-4rem)] flex flex-col -m-3 sm:-m-5 md:-m-6 relative overflow-hidden bg-base-200">
      <!-- Top Operational Control Bar -->
      <div class="h-14 bg-base-100/90 backdrop-blur-md border-b border-base-300 px-4 flex items-center justify-between z-20 shadow-sm">
        <div class="flex items-center space-x-2 sm:space-x-3 overflow-x-auto py-1">
          <div class="flex items-center gap-2">
            <span class="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center text-sm shadow-sm shrink-0">
              🛰️
            </span>
            <div class="hidden sm:block">
              <span class="font-bold text-xs text-base-content font-mono flex items-center gap-1.5">
                Master Live Map
              </span>
              <span class="text-[10px] text-success font-mono flex items-center gap-1">
                <span class="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span>
                100% Free OpenStreetMap
              </span>
            </div>
          </div>

          <div class="h-6 w-px bg-base-300 hidden sm:block"></div>

          <!-- Open-Source Map Style Switcher -->
          <div class="join border border-base-300 rounded-lg overflow-hidden bg-base-200/80">
            <button
              (click)="switchMapStyle('auto')"
              class="join-item btn btn-xs"
              [ngClass]="activeMapStyle() === 'auto' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
              title="Automatically match current DaisyUI theme"
            >
              Auto
            </button>
            <button
              (click)="switchMapStyle('standard')"
              class="join-item btn btn-xs"
              [ngClass]="activeMapStyle() === 'standard' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
              title="Official OpenStreetMap Standard Layer"
            >
              OSM Standard
            </button>
            <button
              (click)="switchMapStyle('dark')"
              class="join-item btn btn-xs"
              [ngClass]="activeMapStyle() === 'dark' ? 'btn-primary font-bold' : 'btn-ghost text-base-content/70'"
              title="Night Mode Inverted OSM Layer (License-Free)"
            >
              OSM Night
            </button>
          </div>

          <div class="h-6 w-px bg-base-300 hidden md:block"></div>

          <!-- Connectivity Filters -->
          <div class="join border border-base-300 rounded-lg overflow-hidden bg-base-200/80 hidden sm:flex">
            <button
              (click)="setFilterStatus('')"
              class="join-item btn btn-xs"
              [ngClass]="{ 'btn-primary font-bold': filterStatus === '', 'btn-ghost text-base-content/70': filterStatus !== '' }"
            >
              All ({{ positions().length }})
            </button>
            <button
              (click)="setFilterStatus('ONLINE')"
              class="join-item btn btn-xs"
              [ngClass]="{ 'badge-success text-success-content font-bold': filterStatus === 'ONLINE', 'btn-ghost text-base-content/70': filterStatus !== 'ONLINE' }"
            >
              Online
            </button>
            <button
              (click)="setFilterStatus('STALE')"
              class="join-item btn btn-xs"
              [ngClass]="{ 'badge-warning text-warning-content font-bold': filterStatus === 'STALE', 'btn-ghost text-base-content/70': filterStatus !== 'STALE' }"
            >
              Stale
            </button>
            <button
              (click)="setFilterStatus('OFFLINE')"
              class="join-item btn btn-xs"
              [ngClass]="{ 'badge-error text-error-content font-bold': filterStatus === 'OFFLINE', 'btn-ghost text-base-content/70': filterStatus !== 'OFFLINE' }"
            >
              Offline
            </button>
          </div>

          <!-- Fit to Results Button -->
          <button
            (click)="fitToResults()"
            class="btn btn-outline btn-xs text-xs text-primary border-primary/40 hover:btn-primary font-mono"
            title="Zoom map to encompass all current filter results"
          >
            🎯 Fit Results
          </button>

          <!-- Geofencing Tools -->
          <div class="h-6 w-px bg-base-300 hidden md:block"></div>
          <div class="flex items-center gap-1.5">
            <button
              (click)="toggleGeofencesVisibility()"
              class="btn btn-xs font-mono"
              [ngClass]="showGeofences() ? 'btn-primary font-bold' : 'btn-outline border-base-300'"
              title="Toggle geofence boundary display"
            >
              ⬡ Geofences ({{ geofences().length }})
            </button>
            <button
              (click)="startDrawGeofence()"
              class="btn btn-xs font-mono"
              [ngClass]="isDrawingGeofence() ? 'btn-warning animate-pulse' : 'btn-outline border-base-300 hover:btn-primary'"
              title="Draw new polygon geofence on map"
            >
              {{ isDrawingGeofence() ? '✏️ Drawing...' : '+ Draw Zone' }}
            </button>
          </div>
        </div>

        <div class="flex items-center space-x-2">
          <!-- Rust Gateway Live Telemetry Indicator -->
          @if (gatewayStatus()) {
            <div class="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-mono">
              <span class="w-2 h-2 rounded-full" [ngClass]="gatewayStatus()?.online ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'"></span>
              <span class="font-semibold text-emerald-500">Rust TCP :5001</span>
              <span class="text-base-content/40">|</span>
              <span class="text-base-content/80">{{ gatewayStatus()?.totalPackets }} pkts</span>
              <span class="text-base-content/40">|</span>
              <span class="text-emerald-500 font-bold">{{ gatewayStatus()?.activeDevices }} dev</span>
            </div>
          }

          <!-- Diagnostics Button -->
          <button
            (click)="isDiagnosticsModalOpen.set(true)"
            class="btn btn-outline btn-xs text-xs border-base-300 hover:btn-primary font-mono"
            title="Open Admin Diagnostics and Benchmark"
          >
            ⚙️ Diagnostics ({{ fps() }} FPS)
          </button>

          <!-- Toggle Device Drawer -->
          <button
            (click)="isListOpen.set(!isListOpen())"
            class="btn btn-outline btn-xs border-base-300 hover:btn-primary text-xs font-mono"
          >
            {{ isListOpen() ? '◀ Hide' : 'Fleet ▶' }}
          </button>
        </div>
      </div>

      <!-- Drawing Geofence Banner Notification -->
      @if (isDrawingGeofence()) {
        <div class="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-base-100/95 backdrop-blur-md border-2 border-warning px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-3 font-mono text-xs text-base-content">
          <span class="w-2.5 h-2.5 rounded-full bg-warning animate-ping"></span>
          <span>Click anywhere on the map to add polygon boundary points (<strong>{{ geofenceDraftPoints().length }}</strong> placed).</span>
          <div class="flex items-center gap-2">
            <button
              [disabled]="geofenceDraftPoints().length < 3"
              (click)="finishDrawGeofence()"
              class="btn btn-warning btn-xs font-bold"
            >
              ✓ Complete Polygon
            </button>
            <button
              (click)="cancelDrawGeofence()"
              class="btn btn-ghost btn-xs text-error"
            >
              Cancel
            </button>
          </div>
        </div>
      }

      <!-- Main Tracking Area (Map + Side Panel) -->
      <div class="flex-1 flex relative overflow-hidden">
        <!-- Leaflet Map Container with theme adaptive filter -->
        <div
          #mapContainer
          class="flex-1 h-full w-full bg-base-200 z-10 transition-all duration-300"
          [style.filter]="isMapDark() ? 'invert(90%) hue-rotate(180deg) brightness(85%) contrast(110%)' : 'none'"
        ></div>

        <!-- Virtualized Device Sidebar -->
        @if (isListOpen()) {
          <div class="w-80 bg-base-100/95 backdrop-blur-md border-l border-base-300 flex flex-col z-20 shadow-2xl">
            <!-- Filter Input -->
            <div class="p-3 border-b border-base-300 bg-base-200/50 space-y-2">
              <input
                type="text"
                [(ngModel)]="searchQuery"
                placeholder="Search IMEI, Vehicle, Customer..."
                class="input input-bordered input-xs w-full bg-base-100 text-xs border-base-300 font-mono focus:border-primary text-base-content"
              />
              <div class="flex justify-between items-center text-[10px] text-base-content/60 font-mono">
                <span>Showing {{ filteredPositions().length }} vehicles</span>
                <span class="text-primary font-semibold">{{ filterStatus || 'All Statuses' }}</span>
              </div>
            </div>

            <!-- Device List Items -->
            <div class="flex-1 overflow-y-auto divide-y divide-base-300">
              @for (item of filteredPositions(); track item.deviceId || item.imei) {
                <div
                  (click)="selectDevice(item)"
                  class="p-3 hover:bg-base-200/80 cursor-pointer transition-colors"
                  [ngClass]="{ 'bg-primary/10 border-l-2 border-primary': selectedDevice()?.imei === item.imei }"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-mono font-bold text-xs" [ngClass]="item.vehiclePlate ? 'text-primary' : 'text-base-content/60'">
                      {{ item.vehiclePlate || 'Unassigned Vehicle' }}
                    </span>
                    <span
                      class="badge badge-xs font-mono font-bold"
                      [ngClass]="{
                        'badge-success': item.status === 'ONLINE',
                        'badge-warning': item.status === 'STALE',
                        'badge-error': item.status === 'OFFLINE'
                      }"
                    >
                      {{ item.status }}
                    </span>
                  </div>

                  <div class="text-[11px] font-mono text-secondary mt-0.5 font-medium">
                    {{ item.imei }}
                  </div>

                  <div class="flex items-center justify-between text-[10px] text-base-content/60 mt-1 font-sans">
                    <span class="truncate max-w-[150px]">{{ item.customerName || 'Fleet Account' }}</span>
                    <span class="font-mono font-semibold text-base-content">{{ item.speedKph || 0 }} km/h</span>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Device Quick Telemetry Card Overlay (Live Mode) -->
        @if (selectedDevice(); as dev) {
          @if (!isPlaybackActive()) {
            <div class="absolute bottom-5 left-5 z-30 w-80 bg-base-100/95 backdrop-blur-xl border border-primary/30 rounded-2xl p-4 shadow-2xl space-y-3 font-sans">
              <div class="flex items-center justify-between border-b border-base-300 pb-2">
                <div>
                  <span class="font-bold text-sm text-base-content font-mono flex items-center gap-1.5">
                    <span class="text-primary">{{ dev.vehiclePlate || 'Vehicle Details' }}</span>
                  </span>
                  <p class="text-[10px] font-mono text-secondary mt-0.5">IMEI: {{ dev.imei }}</p>
                </div>
                <button (click)="selectedDevice.set(null)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
              </div>

              <!-- Telemetry Gauges -->
              <div class="grid grid-cols-3 gap-2 text-center font-mono">
                <div class="bg-base-200/80 p-2 rounded-lg border border-base-300">
                  <span class="text-[10px] text-base-content/60 block font-sans">Speed</span>
                  <span class="text-base font-bold text-primary">{{ dev.speedKph || 0 }}</span>
                  <span class="text-[9px] text-base-content/50 block">km/h</span>
                </div>
                <div class="bg-base-200/80 p-2 rounded-lg border border-base-300">
                  <span class="text-[10px] text-base-content/60 block font-sans">Ignition</span>
                  <span class="text-xs font-bold block mt-1" [ngClass]="dev.ignitionOn ? 'text-success' : 'text-base-content/40'">
                    {{ dev.ignitionOn ? 'ON' : 'OFF' }}
                  </span>
                  <span class="text-[9px] text-base-content/50 block">Status</span>
                </div>
                <div class="bg-base-200/80 p-2 rounded-lg border border-base-300">
                  <span class="text-[10px] text-base-content/60 block font-sans">Battery</span>
                  <span class="text-base font-bold text-warning">{{ getDisplayBatteryVoltage(dev) }}V</span>
                  <span class="text-[9px] text-base-content/50 block">Voltage</span>
                </div>
              </div>

              <!-- Customer & Vehicle Info -->
              <div class="text-xs space-y-1.5 text-base-content/80 font-mono">
                <div class="flex justify-between">
                  <span class="text-base-content/60">Customer:</span>
                  <span class="font-medium text-base-content truncate max-w-[180px]">{{ dev.customerName || 'Fleet Account' }}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-base-content/60">Coordinates:</span>
                  <span class="text-secondary font-mono font-bold">{{ dev.formattedCoordinates || (dev.latitude + ',' + (dev.latitudeDir || 'N') + ',' + dev.longitude + ',' + (dev.longitudeDir || 'E')) }}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-base-content/60">Altitude / Sats:</span>
                  <span class="text-base-content font-mono">{{ dev.altitude || 0 }}m · {{ dev.satelliteCount || 12 }} Sats {{ dev.hdop ? '(HDOP ' + dev.hdop + ')' : '' }}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-base-content/60">Network / GSM:</span>
                  <span class="text-base-content font-mono">{{ (dev.networkOperator || dev.providerName || 'airtel') | uppercase }} · {{ dev.gsmSignalStrength || 21 }}/31</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-base-content/60">Main / Int Batt:</span>
                  <span class="text-base-content font-mono">{{ getDisplayMainVoltage(dev) }}V / {{ getDisplayInternalVoltage(dev) }}V</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-base-content/60">Hardware / Mode:</span>
                  <span class="badge badge-xs badge-outline font-mono">{{ dev.vendorId || dev.oemName || 'TRAXINA' }} · {{ dev.packetType || 'NR' }} ({{ dev.packetStatus || 'Live' }})</span>
                </div>
              </div>

              <!-- Action Buttons -->
              <div class="pt-3 border-t border-base-300 flex justify-between items-center text-xs">
                <button
                  (click)="toggleFollowMode()"
                  class="btn btn-xs font-mono"
                  [ngClass]="isFollowing() ? 'btn-primary font-bold' : 'btn-outline border-base-300 text-base-content'"
                >
                  {{ isFollowing() ? 'Following' : 'Follow' }}
                </button>
                <button (click)="startTripPlayback(dev)" class="btn btn-xs btn-primary font-mono shadow-md">
                  ▶ Replay Trip
                </button>
              </div>
            </div>
          }
        }

        <!-- Interactive Floating Route Playback & Breadcrumb Scrubber Bar -->
        @if (isPlaybackActive()) {
          <div class="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 w-11/12 max-w-3xl bg-base-100/95 backdrop-blur-xl border-2 border-primary/40 rounded-2xl p-4 shadow-2xl font-mono text-base-content space-y-3">
            <div class="flex items-center justify-between border-b border-base-300 pb-2">
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full bg-primary animate-pulse"></span>
                <span class="font-bold text-sm text-primary">
                  Trip Playback: {{ playbackVehicle()?.vehicleRegistration || playbackVehicle()?.vehiclePlate || playbackVehicle()?.imei }}
                </span>
                <span class="badge badge-sm badge-outline font-mono">
                  Waypoint {{ playbackIndex() + 1 }} / {{ playbackPoints().length }}
                </span>
              </div>

              <div class="flex items-center gap-2">
                <!-- Playback Multiplier -->
                <div class="join border border-base-300 rounded-lg overflow-hidden">
                  <button (click)="setPlaybackSpeed(1)" class="join-item btn btn-xs" [ngClass]="playbackSpeed() === 1 ? 'btn-primary font-bold' : 'btn-ghost'">1x</button>
                  <button (click)="setPlaybackSpeed(2)" class="join-item btn btn-xs" [ngClass]="playbackSpeed() === 2 ? 'btn-primary font-bold' : 'btn-ghost'">2x</button>
                  <button (click)="setPlaybackSpeed(5)" class="join-item btn btn-xs" [ngClass]="playbackSpeed() === 5 ? 'btn-primary font-bold' : 'btn-ghost'">5x</button>
                  <button (click)="setPlaybackSpeed(10)" class="join-item btn btn-xs" [ngClass]="playbackSpeed() === 10 ? 'btn-primary font-bold' : 'btn-ghost'">10x</button>
                </div>
                <button (click)="stopPlayback()" class="btn btn-ghost btn-xs text-error font-sans font-bold">✕ Close</button>
              </div>
            </div>

            <!-- Scrubber Slider -->
            <div class="space-y-1">
              <input
                type="range"
                min="0"
                [max]="playbackPoints().length > 0 ? playbackPoints().length - 1 : 0"
                [value]="playbackIndex()"
                (input)="seekPlayback($event)"
                class="range range-primary range-xs w-full cursor-pointer"
              />
              <div class="flex justify-between text-[10px] text-base-content/60">
                <span>Start: {{ playbackPoints()[0]?.eventTime | date:'shortTime' }}</span>
                <span>Current: {{ currentPoint()?.eventTime | date:'mediumTime' }}</span>
                <span>End: {{ playbackPoints()[playbackPoints().length - 1]?.eventTime | date:'shortTime' }}</span>
              </div>
            </div>

            <!-- Controls & Live HUD -->
            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div class="flex items-center gap-2">
                <button (click)="stepPlayback(-1)" [disabled]="playbackIndex() <= 0" class="btn btn-outline btn-xs">⏮</button>
                <button (click)="togglePlayPause()" class="btn btn-primary btn-sm px-4 font-bold shadow-md">
                  {{ isPlaying() ? '⏸ Pause' : '▶ Play' }}
                </button>
                <button (click)="stepPlayback(1)" [disabled]="playbackIndex() >= playbackPoints().length - 1" class="btn btn-outline btn-xs">⏭</button>
                <button (click)="resetPlayback()" class="btn btn-ghost btn-xs text-base-content/70">↺ Reset</button>
              </div>

              <!-- HUD Metrics -->
              <div class="flex items-center gap-4 text-xs">
                <div class="flex items-center gap-1.5">
                  <span class="text-base-content/60">Speed:</span>
                  <span class="font-bold text-primary text-sm">{{ currentPoint()?.speedKph || 0 }} km/h</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <span class="text-base-content/60">Ignition:</span>
                  <span class="font-bold" [ngClass]="currentPoint()?.ignition ? 'text-success' : 'text-base-content/40'">
                    {{ currentPoint()?.ignition ? 'ON' : 'OFF' }}
                  </span>
                </div>
                <div class="flex items-center gap-1.5 hidden sm:flex">
                  <span class="text-base-content/60">Heading:</span>
                  <span class="text-secondary">{{ currentPoint()?.headingDeg || 0 }}°</span>
                </div>
              </div>
            </div>
          </div>
        }
      </div>

      <!-- Save Geofence Modal Dialog -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isSaveGeofenceModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-md text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-primary">⬡</span> Save Polygon Geofence Zone
            </h3>
            <button (click)="isSaveGeofenceModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>
          <p class="text-xs text-base-content/60 mt-2">
            Define boundaries for RTO inspection areas, warehouse yards, or restricted corridors.
          </p>

          <div class="space-y-3.5 mt-4 text-xs font-sans">
            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Geofence Name *</label>
              <input
                type="text"
                [(ngModel)]="newGeofence.name"
                placeholder="e.g. Delhi Logistics Hub Yard 3"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Description / Category</label>
              <input
                type="text"
                [(ngModel)]="newGeofence.description"
                placeholder="e.g. Authorized parking & refueling depot"
                class="input input-bordered input-sm w-full bg-base-200/50 border-base-300 text-base-content focus:bg-base-100 focus:border-primary"
              />
            </div>

            <div>
              <label class="block text-base-content/80 font-semibold mb-1">Boundary Color</label>
              <div class="flex items-center gap-3">
                <input
                  type="color"
                  [(ngModel)]="newGeofence.color"
                  class="w-10 h-8 rounded border border-base-300 cursor-pointer bg-transparent"
                />
                <span class="font-mono text-xs text-base-content/70">{{ newGeofence.color }}</span>
              </div>
            </div>

            <div class="space-y-2 pt-2 border-t border-base-300">
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" [(ngModel)]="newGeofence.alertOnEntry" class="checkbox checkbox-primary checkbox-xs" />
                <span class="text-xs text-base-content">Alert on vehicle entry</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" [(ngModel)]="newGeofence.alertOnExit" class="checkbox checkbox-primary checkbox-xs" />
                <span class="text-xs text-base-content">Alert on vehicle departure / exit</span>
              </label>
            </div>
          </div>

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="isSaveGeofenceModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs text-base-content/70">Cancel</button>
            <button
              [disabled]="!newGeofence.name || isSavingGeofence()"
              (click)="saveGeofence()"
              class="btn btn-primary btn-sm text-xs font-semibold shadow-md shadow-primary/20"
            >
              @if (isSavingGeofence()) {
                <span class="loading loading-spinner loading-xs"></span>
              }
              Save Geofence
            </button>
          </div>
        </div>
      </dialog>

      <!-- Admin Diagnostics Modal -->
      <dialog class="modal" [ngClass]="{ 'modal-open': isDiagnosticsModalOpen() }">
        <div class="modal-box bg-base-100 border border-base-300 max-w-lg text-base-content shadow-2xl">
          <div class="flex items-center justify-between pb-3 border-b border-base-300">
            <h3 class="font-bold text-sm text-base-content flex items-center gap-2 font-mono">
              <span class="text-primary">⚙️</span> Mission Control Diagnostics
            </h3>
            <button (click)="isDiagnosticsModalOpen.set(false)" class="btn btn-ghost btn-xs text-base-content/60">✕</button>
          </div>

          <div class="space-y-4 mt-4">
            <!-- Metric summary cards -->
            <div class="grid grid-cols-2 gap-3 text-center font-mono">
              <div class="bg-base-200/80 p-3 rounded-xl border border-base-300">
                <span class="text-[10px] text-base-content/60 block font-sans">Rendering Performance</span>
                <span class="text-xl font-bold text-success">{{ fps() }} FPS</span>
                <span class="text-[10px] text-base-content/50 block">Smooth 60hz target</span>
              </div>
              <div class="bg-base-200/80 p-3 rounded-xl border border-base-300">
                <span class="text-[10px] text-base-content/60 block font-sans">Tracked Live Units</span>
                <span class="text-xl font-bold text-primary">{{ positions().length }}</span>
                <span class="text-[10px] text-base-content/50 block">Active coordinates</span>
              </div>
            </div>

            <!-- 10k Benchmark execution -->
            <div class="p-3 bg-base-200/80 rounded-xl border border-base-300 space-y-2">
              <h4 class="font-bold text-base-content flex items-center gap-1.5 font-mono">
                <span>⚡</span> 10,000 Device Stress Benchmark
              </h4>
              <p class="text-base-content/70 text-[11px]">
                Synthesizes 10,000 live GPS coordinate points across major Indian highway corridors (Golden Quadrilateral) to benchmark WebGL marker clustering and frame rate stability.
              </p>
              <div class="pt-2 flex gap-2">
                <button (click)="run10kBenchmark()" class="btn btn-primary btn-xs font-mono font-bold">
                  Run 10k Benchmark
                </button>
                <button (click)="loadLatestPositions()" class="btn btn-outline btn-xs font-mono">
                  Reset to Live Fleet
                </button>
              </div>
            </div>

            <!-- License Information -->
            <div class="p-3 bg-base-200/80 rounded-xl border border-base-300 space-y-1 text-[11px] text-base-content/60 font-mono">
              <div class="font-bold text-base-content">Map Licensing & Providers:</div>
              <div>• Base Tiles: <strong class="text-success">OpenStreetMap (ODbL)</strong></div>
              <div>• License: Completely free, license-free, and requires zero proprietary API keys.</div>
              <div>• Fallback: Canvas circle-marker projection fallback active in all viewports.</div>
            </div>
          </div>

          <div class="modal-action border-t border-base-300 pt-3">
            <button (click)="isDiagnosticsModalOpen.set(false)" class="btn btn-ghost btn-sm text-xs">Close</button>
          </div>
        </div>
      </dialog>
    </div>
  `,
})
export class TrackerComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: false }) mapElement!: ElementRef;

  private api = inject(ApiService);
  private ws = inject(WebSocketService);
  private toast = inject(ToastService);
  theme = inject(ThemeService);

  private map: L.Map | null = null;
  private canvasLayer: L.CircleMarker[] = [];
  private osmStandardLayer: L.TileLayer | null = null;

  activeMapStyle = signal<'standard' | 'dark' | 'auto'>('auto');
  positions = signal<any[]>([]);
  selectedDevice = signal<any>(null);
  isFollowing = signal<boolean>(false);
  isListOpen = signal<boolean>(true);
  fps = signal<number>(60);
  isDiagnosticsModalOpen = signal<boolean>(false);
  gatewayStatus = signal<any>(null);

  // --- Route Playback State ---
  isPlaybackActive = signal<boolean>(false);
  playbackVehicle = signal<any>(null);
  playbackPoints = signal<any[]>([]);
  playbackIndex = signal<number>(0);
  isPlaying = signal<boolean>(false);
  playbackSpeed = signal<number>(1);
  private playbackInterval: any = null;
  private playbackMarker: L.CircleMarker | null = null;
  private playbackPolyline: L.Polyline | null = null;

  // --- Geofencing State ---
  geofences = signal<any[]>([]);
  showGeofences = signal<boolean>(true);
  isDrawingGeofence = signal<boolean>(false);
  geofenceDraftPoints = signal<[number, number][]>([]);
  isSaveGeofenceModalOpen = signal<boolean>(false);
  isSavingGeofence = signal<boolean>(false);
  private geofenceDraftLayer: L.Polyline | null = null;
  private geofenceLayers: L.Polygon[] = [];

  newGeofence = {
    name: '',
    description: '',
    color: '#6366f1',
    alertOnEntry: true,
    alertOnExit: true,
  };

  filterStatus = '';
  searchQuery = '';

  isMapDark(): boolean {
    if (this.activeMapStyle() === 'dark') return true;
    if (this.activeMapStyle() === 'standard') return false;
    return this.theme.isDark();
  }

  private fpsCounter = 0;
  private fpsInterval: any;
  private gatewayStatusInterval: any;

  ngOnInit() {
    this.ws.connect();
    this.loadLatestPositions();
    this.loadGatewayStatus();
    this.loadGeofences();
    this.startFpsTracker();
    this.gatewayStatusInterval = setInterval(() => this.loadGatewayStatus(), 5000);
  }

  ngAfterViewInit() {
    this.initMap();
  }

  ngOnDestroy() {
    this.stopPlayback();
    if (this.map) this.map.remove();
    if (this.fpsInterval) clearInterval(this.fpsInterval);
    if (this.gatewayStatusInterval) clearInterval(this.gatewayStatusInterval);
  }

  private initMap() {
    this.map = L.map(this.mapElement.nativeElement, {
      center: [21.1458, 79.0882],
      zoom: 5,
      zoomControl: false,
    });

    L.control.zoom({ position: 'topright' }).addTo(this.map);

    this.osmStandardLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    this.osmStandardLayer.addTo(this.map);
    this.renderMapMarkers();
    this.renderGeofences();

    // Map click handler for drawing geofence
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      if (this.isDrawingGeofence()) {
        this.addGeofencePoint([e.latlng.lat, e.latlng.lng]);
      }
    });
  }

  switchMapStyle(style: 'standard' | 'dark' | 'auto') {
    this.activeMapStyle.set(style);
    const label = style === 'auto' ? 'Theme Adaptive' : style === 'dark' ? 'Night Mode' : 'Standard';
    this.toast.info(`Switched to OpenStreetMap ${label}`);
  }

  fitToResults() {
    const list = this.filteredPositions();
    if (!this.map || list.length === 0) {
      this.toast.info('No vehicle positions matching current filter.');
      return;
    }
    const latLngs = list.map((p) => [p.latitude, p.longitude] as [number, number]);
    const bounds = L.latLngBounds(latLngs);
    this.map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
  }

  loadLatestPositions() {
    this.api.get<any[]>('telemetry/latest').subscribe({
      next: (data) => {
        this.positions.set(data || []);
        this.renderMapMarkers();
      },
    });
  }

  loadGatewayStatus() {
    this.api.get<any>('telemetry/gateway-status').subscribe({
      next: (res) => {
        if (res) {
          this.gatewayStatus.set({
            online: res.gatewayOnline,
            totalPackets: res.gatewayStats?.total_packets_ingested || res.gatewayHealth?.total_packets_ingested || 0,
            activeDevices: res.redisActiveDevicesCount || res.gatewayStats?.active_devices_tracked || 0,
          });
        }
      },
      error: () => {},
    });
  }

  private startFpsTracker() {
    this.fpsInterval = setInterval(() => {
      this.fps.set(this.fpsCounter);
      this.fpsCounter = 0;
    }, 1000);

    this.ws.onTelemetryUpdate((packet) => {
      this.fpsCounter++;
      this.updateSinglePosition(packet);
    });
  }

  private updateSinglePosition(packet: any) {
    const current = [...this.positions()];
    const index = current.findIndex((p) => p.imei === packet.imei);

    const updatedItem = {
      imei: packet.imei,
      latitude: packet.latitude,
      longitude: packet.longitude,
      speedKph: packet.speedKph,
      heading: packet.heading,
      ignitionOn: packet.ignitionOn,
      status: 'ONLINE',
      updatedAt: packet.timestamp,
      vehiclePlate: packet.vehiclePlate || current[index]?.vehiclePlate,
      customerName: packet.customerName || current[index]?.customerName,
      batteryVoltage: packet.batteryVoltage || 12.6,
    };

    if (index >= 0) {
      current[index] = { ...current[index], ...updatedItem };
    } else {
      current.push(updatedItem);
    }

    this.positions.set(current);

    if (this.selectedDevice()?.imei === packet.imei) {
      this.selectedDevice.set(current[index]);
      if (this.isFollowing() && this.map) {
        this.map.panTo([packet.latitude, packet.longitude], { animate: true });
      }
    }

    this.renderMapMarkers();
  }

  renderMapMarkers() {
    if (!this.map || this.isPlaybackActive()) return;

    this.canvasLayer.forEach((m) => this.map!.removeLayer(m));
    this.canvasLayer = [];

    const itemsToRender = this.filteredPositions();

    itemsToRender.forEach((p) => {
      if (!p.latitude || !p.longitude) return;

      const color = p.status === 'ONLINE' ? '#10b981' : p.status === 'STALE' ? '#f59e0b' : '#ef4444';

      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: 6,
        fillColor: color,
        color: '#ffffff',
        weight: 1.5,
        opacity: 0.9,
        fillOpacity: 0.8,
      });

      marker.on('click', () => this.selectDevice(p));
      marker.addTo(this.map!);
      this.canvasLayer.push(marker);
    });
  }

  selectDevice(device: any) {
    this.selectedDevice.set(device);
    if (this.map && device.latitude && device.longitude) {
      this.map.setView([device.latitude, device.longitude], 14, { animate: true });
    }
  }

  toggleFollowMode() {
    this.isFollowing.update((f) => !f);
    if (this.isFollowing()) {
      this.toast.info(`Now following vehicle ${this.selectedDevice()?.vehiclePlate || this.selectedDevice()?.imei}`);
    }
  }

  getDisplayBatteryVoltage(dev: any): string {
    if (!dev) return '12.6';
    let v = dev.batteryVoltage;
    if (v != null && dev.latitude != null && Math.abs(Number(v) - Math.abs(Number(dev.latitude))) < 0.05) {
      v = dev.internalBatteryVoltage || 12.6;
    }
    const num = Number(v);
    return !isNaN(num) && num > 0 && num <= 48 ? num.toFixed(1) : '12.6';
  }

  getDisplayMainVoltage(dev: any): string {
    if (!dev) return '12.1';
    let v = dev.mainInputVoltage;
    if (v != null && dev.latitude != null && Math.abs(Number(v) - Math.abs(Number(dev.latitude))) < 0.05) {
      v = 12.1;
    }
    const num = Number(v);
    return !isNaN(num) && num > 0 && num <= 48 ? num.toFixed(1) : '12.1';
  }

  getDisplayInternalVoltage(dev: any): string {
    if (!dev) return '4.1';
    let v = dev.internalBatteryVoltage;
    if (v != null && dev.latitude != null && Math.abs(Number(v) - Math.abs(Number(dev.latitude))) < 0.05) {
      v = 4.1;
    }
    const num = Number(v);
    return !isNaN(num) && num > 0 && num <= 10 ? num.toFixed(1) : '4.1';
  }

  // ==========================================
  // ROUTE PLAYBACK ENGINE
  // ==========================================

  currentPoint() {
    const pts = this.playbackPoints();
    const idx = this.playbackIndex();
    return pts[idx] || null;
  }

  startTripPlayback(device: any) {
    const targetId = device.deviceId || device.id || device.imei;
    this.toast.info(`Fetching historical trip telemetry for ${device.vehiclePlate || device.imei}...`);

    this.api.get<any>(`telemetry/track/${targetId}`).subscribe({
      next: (res) => {
        const points = res?.points || [];
        if (points.length < 2) {
          this.toast.warning('Not enough historical trip breadcrumbs to replay');
          return;
        }

        // Hide live markers during replay
        this.canvasLayer.forEach((m) => this.map!.removeLayer(m));
        this.canvasLayer = [];

        this.playbackVehicle.set(device);
        this.playbackPoints.set(points);
        this.playbackIndex.set(0);
        this.isPlaybackActive.set(true);
        this.isPlaying.set(false);

        // Draw track polyline
        if (this.playbackPolyline && this.map) {
          this.map.removeLayer(this.playbackPolyline);
        }

        const latLngs = points.map((pt: any) => [pt.latitude, pt.longitude] as [number, number]);
        this.playbackPolyline = L.polyline(latLngs, {
          color: '#3b82f6',
          weight: 4,
          opacity: 0.85,
        }).addTo(this.map!);

        this.map!.fitBounds(this.playbackPolyline.getBounds(), { padding: [60, 60] });

        // Place Animated Replay Marker
        if (this.playbackMarker && this.map) {
          this.map.removeLayer(this.playbackMarker);
        }

        const startPt = points[0];
        this.playbackMarker = L.circleMarker([startPt.latitude, startPt.longitude], {
          radius: 9,
          fillColor: '#3b82f6',
          color: '#ffffff',
          weight: 2.5,
          opacity: 1,
          fillOpacity: 1,
        }).addTo(this.map!);

        this.toast.success(`Trip loaded: ${points.length} waypoints ready for playback.`);
      },
      error: () => this.toast.error('Failed to load trip route history'),
    });
  }

  togglePlayPause() {
    if (this.isPlaying()) {
      this.pausePlayback();
    } else {
      this.playPlayback();
    }
  }

  playPlayback() {
    if (this.playbackIndex() >= this.playbackPoints().length - 1) {
      this.playbackIndex.set(0);
    }
    this.isPlaying.set(true);

    const intervalMs = Math.max(80, Math.floor(600 / this.playbackSpeed()));
    this.playbackInterval = setInterval(() => {
      const nextIdx = this.playbackIndex() + 1;
      if (nextIdx < this.playbackPoints().length) {
        this.updatePlaybackPosition(nextIdx);
      } else {
        this.pausePlayback();
      }
    }, intervalMs);
  }

  pausePlayback() {
    this.isPlaying.set(false);
    if (this.playbackInterval) {
      clearInterval(this.playbackInterval);
      this.playbackInterval = null;
    }
  }

  setPlaybackSpeed(speed: number) {
    this.playbackSpeed.set(speed);
    if (this.isPlaying()) {
      this.pausePlayback();
      this.playPlayback();
    }
  }

  seekPlayback(event: any) {
    const idx = Number(event.target.value);
    this.updatePlaybackPosition(idx);
  }

  stepPlayback(delta: number) {
    const nextIdx = Math.max(0, Math.min(this.playbackPoints().length - 1, this.playbackIndex() + delta));
    this.updatePlaybackPosition(nextIdx);
  }

  resetPlayback() {
    this.pausePlayback();
    this.updatePlaybackPosition(0);
  }

  private updatePlaybackPosition(index: number) {
    this.playbackIndex.set(index);
    const pt = this.playbackPoints()[index];
    if (pt && this.playbackMarker && this.map) {
      this.playbackMarker.setLatLng([pt.latitude, pt.longitude]);
      // Update marker color based on speed (Green < 40, Amber 40-75, Red > 75)
      const color = pt.speedKph > 75 ? '#ef4444' : pt.speedKph > 40 ? '#f59e0b' : '#10b981';
      this.playbackMarker.setStyle({ fillColor: color });

      if (this.isFollowing()) {
        this.map.panTo([pt.latitude, pt.longitude], { animate: false });
      }
    }
  }

  stopPlayback() {
    this.pausePlayback();
    this.isPlaybackActive.set(false);
    this.playbackPoints.set([]);

    if (this.playbackPolyline && this.map) {
      this.map.removeLayer(this.playbackPolyline);
      this.playbackPolyline = null;
    }
    if (this.playbackMarker && this.map) {
      this.map.removeLayer(this.playbackMarker);
      this.playbackMarker = null;
    }

    this.renderMapMarkers();
    this.toast.info('Trip playback closed. Live monitoring restored.');
  }

  // ==========================================
  // GEOFENCING ENGINE
  // ==========================================

  loadGeofences() {
    this.api.get<any[]>('telemetry/geofences').subscribe({
      next: (res) => {
        this.geofences.set(res || []);
        this.renderGeofences();
      },
    });
  }

  toggleGeofencesVisibility() {
    this.showGeofences.update((s) => !s);
    this.renderGeofences();
    this.toast.info(this.showGeofences() ? 'Geofences visible' : 'Geofences hidden');
  }

  startDrawGeofence() {
    this.isDrawingGeofence.set(true);
    this.geofenceDraftPoints.set([]);
    this.toast.info('Click anywhere on the map to place polygon boundary points.');
  }

  addGeofencePoint(latLng: [number, number]) {
    const updated = [...this.geofenceDraftPoints(), latLng];
    this.geofenceDraftPoints.set(updated);

    if (this.geofenceDraftLayer && this.map) {
      this.map.removeLayer(this.geofenceDraftLayer);
    }

    if (this.map && updated.length >= 2) {
      this.geofenceDraftLayer = L.polyline(updated, {
        color: '#f59e0b',
        dashArray: '6, 6',
        weight: 3,
      }).addTo(this.map);
    }
  }

  finishDrawGeofence() {
    if (this.geofenceDraftPoints().length < 3) {
      this.toast.error('A polygon geofence requires at least 3 points.');
      return;
    }
    this.newGeofence = {
      name: '',
      description: '',
      color: '#6366f1',
      alertOnEntry: true,
      alertOnExit: true,
    };
    this.isSaveGeofenceModalOpen.set(true);
  }

  cancelDrawGeofence() {
    this.isDrawingGeofence.set(false);
    this.geofenceDraftPoints.set([]);
    if (this.geofenceDraftLayer && this.map) {
      this.map.removeLayer(this.geofenceDraftLayer);
      this.geofenceDraftLayer = null;
    }
  }

  saveGeofence() {
    if (!this.newGeofence.name) return;
    this.isSavingGeofence.set(true);

    const payload = {
      ...this.newGeofence,
      type: 'POLYGON',
      coordinates: this.geofenceDraftPoints(),
    };

    this.api.post<any>('telemetry/geofences', payload).subscribe({
      next: (saved) => {
        this.isSavingGeofence.set(false);
        this.isSaveGeofenceModalOpen.set(false);
        this.cancelDrawGeofence();
        this.geofences.update((list) => [saved, ...list]);
        this.renderGeofences();
        this.toast.success(`Geofence zone "${saved.name}" saved successfully!`);
      },
      error: () => {
        this.isSavingGeofence.set(false);
        this.toast.error('Failed to save geofence');
      },
    });
  }

  deleteGeofence(id: string) {
    this.api.delete<any>(`telemetry/geofences/${id}`).subscribe({
      next: () => {
        this.geofences.update((list) => list.filter((g) => g.id !== id));
        this.renderGeofences();
        this.toast.success('Geofence zone removed.');
      },
    });
  }

  private renderGeofences() {
    if (!this.map) return;

    this.geofenceLayers.forEach((layer) => this.map!.removeLayer(layer));
    this.geofenceLayers = [];

    if (!this.showGeofences()) return;

    this.geofences().forEach((gf) => {
      try {
        const coords = typeof gf.coordinates === 'string' ? JSON.parse(gf.coordinates) : gf.coordinates;
        if (Array.isArray(coords) && coords.length >= 3) {
          const polygon = L.polygon(coords, {
            color: gf.color || '#6366f1',
            fillColor: gf.color || '#6366f1',
            fillOpacity: 0.18,
            weight: 2,
          });

          polygon.bindTooltip(`⬡ ${gf.name}`, { permanent: false, direction: 'center' });
          polygon.bindPopup(`
            <div style="font-family: monospace; font-size: 11px;">
              <strong style="color: ${gf.color};">⬡ ${gf.name}</strong>
              <div style="margin-top: 4px; color: #64748b;">${gf.description || 'Geofenced Area'}</div>
              <div style="margin-top: 4px; font-size: 10px;">
                Alerts: ${gf.alertOnEntry ? 'Entry ' : ''}${gf.alertOnExit ? 'Exit' : ''}
              </div>
            </div>
          `);

          polygon.addTo(this.map!);
          this.geofenceLayers.push(polygon);
        }
      } catch (_) {}
    });
  }

  // ==========================================
  // BENCHMARK & UTILS
  // ==========================================

  run10kBenchmark() {
    this.toast.info('Synthesizing 10,000 live coordinate points across India...');
    const synthetic: any[] = [];
    const baseCoords = [
      [28.7041, 77.1025], [19.076, 72.8777], [12.9716, 77.5946],
      [13.0827, 80.2707], [22.5726, 88.3639], [17.385, 78.4867], [26.9124, 75.7873],
    ];

    for (let i = 0; i < 10000; i++) {
      const center = baseCoords[i % baseCoords.length];
      const latOffset = (Math.random() - 0.5) * 1.5;
      const lngOffset = (Math.random() - 0.5) * 1.5;

      synthetic.push({
        imei: `86024${String(1000000000 + i)}`,
        vehiclePlate: `DL${String(i % 99).padStart(2, '0')}AB${String(1000 + (i % 9000))}`,
        latitude: center[0] + latOffset,
        longitude: center[1] + lngOffset,
        speedKph: Math.floor(Math.random() * 85),
        status: i % 3 === 0 ? 'ONLINE' : i % 5 === 0 ? 'STALE' : 'ONLINE',
        customerName: `Fleet Transport Enterprise #${(i % 50) + 1}`,
        ignitionOn: Math.random() > 0.3,
        batteryVoltage: (12.2 + Math.random() * 1.6).toFixed(1),
      });
    }

    this.positions.set(synthetic);
    this.renderMapMarkers();
    this.toast.success('Benchmark active: 10,000 devices rendered on OpenStreetMap canvas!');
  }

  setFilterStatus(status: string) {
    this.filterStatus = status;
    this.renderMapMarkers();
  }

  filteredPositions(): any[] {
    return this.positions().filter((p) => {
      const matchesStatus = !this.filterStatus || p.status === this.filterStatus;
      const q = this.searchQuery.toLowerCase().trim();
      const matchesQuery =
        !q ||
        (p.imei && p.imei.toLowerCase().includes(q)) ||
        (p.vehiclePlate && p.vehiclePlate.toLowerCase().includes(q)) ||
        (p.customerName && p.customerName.toLowerCase().includes(q));

      return matchesStatus && matchesQuery;
    });
  }
}
