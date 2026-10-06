import { Component, inject, signal, input, output, effect, HostListener, OnDestroy, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeHtml, SafeUrl } from '@angular/platform-browser';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { QrCodeUtil } from '../../core/utils/qr.util';

@Component({
  selector: 'app-ais140-certificate-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (isOpen()) {
      <div
        class="certificate-modal-overlay fixed inset-0 z-[99999] flex flex-col items-center justify-start sm:justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-hidden"
        (click)="close()"
      >
        <div
          class="relative w-full max-w-4xl h-[calc(100vh-1rem)] sm:h-[calc(100vh-2rem)] my-auto bg-base-100 border border-base-300 text-base-content rounded-xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col z-[100000]"
          (click)="$event.stopPropagation()"
        >
          <!-- Modal Sticky Action Header (Always Visible on Top of Screen) -->
          <div class="sticky top-0 z-50 p-3 sm:p-4 bg-base-200/98 backdrop-blur-md border-b border-base-300 flex items-center justify-between shrink-0 shadow-xs print:hidden">
            <div class="flex items-center gap-2">
              <span class="text-xl">📜</span>
              <div>
                <h3 class="font-bold text-sm text-base-content font-mono">
                  MoRTH AIS-140 Fitment & Calibration Certificate
                </h3>
                <p class="text-[11px] text-base-content/60">CMVR Rule 125H Statutory Compliance Document</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="printCertificate()"
                [disabled]="loading() || !cert()"
                class="btn btn-primary btn-sm text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <span>🖨️</span> Print / Save PDF
              </button>
              <button type="button" (click)="close()" class="btn btn-ghost btn-sm text-xs cursor-pointer">✕ Close</button>
            </div>
          </div>

          <!-- Printable Certificate Sheet Area (Expands till bottom footer) -->
          <div class="p-3 sm:p-6 bg-slate-100/60 dark:bg-slate-900/40 print:p-0 print:bg-white overflow-y-auto flex-1">
          @if (loading()) {
            <div class="py-20 text-center space-y-3 bg-white rounded-xl border border-slate-200">
              <span class="loading loading-spinner loading-lg text-primary"></span>
              <p class="text-xs text-slate-500 font-mono">Generating official AIS-140 compliance certificate & security QR...</p>
            </div>
          } @else {
            @if (cert(); as c) {
              <!-- Standard MoRTH Official Sheet -->
              <div
                id="certificate-print-area"
                class="bg-white text-slate-900 font-sans p-6 rounded-xl border-2 border-slate-900 shadow-sm relative"
                style="outline: 1px solid #cbd5e1; outline-offset: -5px;"
              >
                <!-- Official MoRTH / CMVR Header -->
                <div class="border-b-2 border-slate-900 pb-3 text-center relative">
                  <!-- Ashok Chakra Emblem -->
                  <div class="flex justify-center mb-1">
                    <svg class="w-9 h-9 inline-block" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                      <circle cx="50" cy="50" r="46" stroke="#1e3a8a" stroke-width="3.5" fill="none"/>
                      <circle cx="50" cy="50" r="41" stroke="#1e3a8a" stroke-width="0.8" stroke-dasharray="2,2" fill="none"/>
                      <circle cx="50" cy="50" r="8" fill="#1e3a8a"/>
                      <circle cx="50" cy="50" r="3.5" fill="#ffffff"/>
                      <g stroke="#1e3a8a" stroke-width="1.8">
                        <line x1="50" y1="9" x2="50" y2="91"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(15 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(30 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(45 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(60 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(75 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(90 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(105 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(120 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(135 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(150 50 50)"/>
                        <line x1="50" y1="9" x2="50" y2="91" transform="rotate(165 50 50)"/>
                      </g>
                    </svg>
                  </div>

                  <div class="inline-block px-3 py-0.5 bg-slate-900 text-white text-[9px] font-mono font-bold uppercase tracking-widest rounded mb-1">
                    GOVERNMENT OF INDIA · MINISTRY OF ROAD TRANSPORT & HIGHWAYS
                  </div>
                  <h1 class="text-base font-extrabold tracking-tight text-slate-900 uppercase">
                    AIS-140 Fitment, Testing & Calibration Certificate
                  </h1>
                  <p class="text-[11px] font-semibold text-slate-600">
                    Issued under Central Motor Vehicles Rules (CMVR) 1989 — Rule 125H
                  </p>

                  <!-- Security Verification QR Code in Top Right -->
                  <div class="absolute right-0 top-0 flex flex-col items-center">
                    <div class="w-20 h-20 bg-white p-1 border border-slate-300 rounded flex items-center justify-center shadow-2xs">
                      @if (qrDataUrl()) {
                        <img [src]="qrDataUrl()" alt="MoRTH Security QR Code" class="w-18 h-18 object-contain" />
                      } @else {
                        <div [innerHTML]="qrSvg()" class="w-full h-full flex items-center justify-center"></div>
                      }
                    </div>
                    <span class="text-[7.5px] font-mono font-bold text-slate-500 mt-0.5">SCAN TO VERIFY</span>
                  </div>
                </div>

                <!-- Certificate Metadata Strip -->
                <div class="grid grid-cols-3 gap-2 py-2 border-b border-slate-300 font-mono text-[10.5px] bg-slate-50 px-3 rounded-lg my-2.5">
                  <div>
                    <span class="text-slate-500 text-[9.5px] block">Certificate Number:</span>
                    <span class="font-bold text-indigo-700 select-all">{{ c.certificateNumber }}</span>
                  </div>
                  <div class="text-center">
                    <span class="text-slate-500 text-[9.5px] block">Issue Date:</span>
                    <span class="font-bold text-slate-800">{{ c.issueDateFormatted }}</span>
                  </div>
                  <div class="text-right">
                    <span class="text-slate-500 text-[9.5px] block">Testing Accreditation:</span>
                    <span class="font-bold text-emerald-700">{{ c.testingAgency }}</span>
                  </div>
                </div>

                <!-- Two Column Specifications: Always 2 columns on screen and print -->
                <div class="grid grid-cols-2 gap-3 text-xs font-sans mt-2">
                  <!-- Column 1: Vehicle & Transport Operator -->
                  <div class="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
                    <h4 class="font-bold text-slate-900 border-b border-slate-200 pb-1 flex items-center gap-1.5 text-[11px] font-mono">
                      <span>🚗</span> VEHICLE & OPERATOR PARTICULARS
                    </h4>
                    <div class="space-y-1 font-mono text-[10.5px]">
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Vehicle Registration:</span>
                        <span class="font-bold text-slate-900">{{ c.vehicle.registrationNumber }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Chassis Number:</span>
                        <span class="text-slate-800">{{ c.vehicle.chassisNumber }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Engine Number:</span>
                        <span class="text-slate-800">{{ c.vehicle.engineNumber }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Vehicle Make / Model:</span>
                        <span class="text-slate-800">{{ c.vehicle.makeModel }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Jurisdiction / RTO:</span>
                        <span class="text-slate-800 font-bold">{{ c.vehicle.rtoJurisdiction }}</span>
                      </div>
                      <div class="flex justify-between pt-1 border-t border-slate-200">
                        <span class="text-slate-500 font-sans">Registered Owner:</span>
                        <span class="text-slate-900 font-semibold truncate max-w-[170px] font-sans">{{ c.customer.name }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">GSTIN / Tax Ref:</span>
                        <span class="text-slate-800">{{ c.customer.gstin }}</span>
                      </div>
                    </div>
                  </div>

                  <!-- Column 2: VLTD Hardware & Telecom -->
                  <div class="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
                    <h4 class="font-bold text-slate-900 border-b border-slate-200 pb-1 flex items-center gap-1.5 text-[11px] font-mono">
                      <span>🛰️</span> VLTD HARDWARE & TELECOM SPECS
                    </h4>
                    <div class="space-y-1 font-mono text-[10.5px]">
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">OEM Manufacturer:</span>
                        <span class="font-bold text-slate-900 font-sans">{{ c.hardware.oemName }} ({{ c.hardware.oemCode }})</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Device Model / Protocol:</span>
                        <span class="text-slate-800">{{ c.hardware.modelName }} ({{ c.hardware.protocol }})</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Type Approval Cert (TAC):</span>
                        <span class="text-indigo-600 font-bold">{{ c.tacNumber }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">15-Digit IMEI:</span>
                        <span class="font-bold text-indigo-700 select-all">{{ c.hardware.imei }}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">Serial / Tamper Lead Seal:</span>
                        <span class="text-slate-800">{{ c.hardware.serialNumber }} / {{ c.hardware.leadSealNumber }}</span>
                      </div>
                      <div class="flex justify-between pt-1 border-t border-slate-200">
                        <span class="text-slate-500 font-sans">eSIM Provider / ICCID:</span>
                        <span class="text-slate-800">{{ c.telecom.providerName }} ({{ c.telecom.iccid }})</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-500 font-sans">eSIM Validity End Date:</span>
                        <span class="text-emerald-700 font-bold">{{ c.telecom.validityExpiryFormatted }}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Statutory Calibration Checklist -->
                <div class="mt-3 border border-slate-300 rounded-lg overflow-hidden text-xs">
                  <div class="bg-slate-100 px-3 py-1 border-b border-slate-300 font-bold text-slate-800 font-mono text-[10px]">
                    CMVR RULE 125H STATUTORY CALIBRATION & FUNCTIONAL INSPECTION CHECKLIST
                  </div>
                  <table class="w-full text-left font-mono text-[10px] border-collapse">
                    <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 text-[9px]">
                      <tr>
                        <th class="py-1 px-2.5">Inspection Item</th>
                        <th class="py-1 px-2.5">Statutory Standard</th>
                        <th class="py-1 px-2.5">Verification</th>
                        <th class="py-1 px-2.5">Technical Remarks</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-200">
                      @for (chk of c.inspectionChecklist; track chk.item) {
                        <tr>
                          <td class="py-1 px-2.5 font-sans font-medium text-slate-900">{{ chk.item }}</td>
                          <td class="py-1 px-2.5 text-slate-600">{{ chk.standard }}</td>
                          <td class="py-1 px-2.5">
                            <span class="inline-block px-1.5 py-0.2 rounded font-bold text-[9px] bg-emerald-100 text-emerald-800 border border-emerald-300">
                              ✓ {{ chk.result }}
                            </span>
                          </td>
                          <td class="py-1 px-2.5 text-slate-500 text-[9.5px] font-sans">{{ chk.notes }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>

                <!-- Signatory & Official Seal Box -->
                <div class="grid grid-cols-3 gap-4 mt-4 pt-3 border-t-2 border-slate-900 text-xs font-sans items-end">
                  <!-- Left: Technician Signature -->
                  <div>
                    <p class="text-[9px] text-slate-500 mb-4 font-mono">AUTHORIZED TECHNICIAN:</p>
                    <div class="border-b border-slate-400 w-36 mb-1"></div>
                    <div class="font-bold text-slate-900 text-[11px]">{{ c.authorizedSignatory.installerName }}</div>
                    <div class="text-[9.5px] text-slate-500 font-mono">Code: {{ c.authorizedSignatory.workshopCode }}</div>
                  </div>

                  <!-- Center: Official Government Compliance Stamp Badge -->
                  <div class="flex justify-center">
                    <div class="w-16 h-16 rounded-full border-2 border-dashed border-emerald-600 flex flex-col items-center justify-center p-1 text-center bg-emerald-50/70 rotate-[-4deg] shadow-2xs">
                      <span class="text-[7.5px] font-bold text-emerald-900 tracking-wider">MoRTH CMVR</span>
                      <span class="text-[9px] font-black text-emerald-700 leading-tight">★ VERIFIED ★</span>
                      <span class="text-[7px] font-mono text-emerald-800">RULE 125H</span>
                    </div>
                  </div>

                  <!-- Right: Certification Engineer Signature -->
                  <div class="text-right flex flex-col items-end">
                    <p class="text-[9px] text-slate-500 mb-4 font-mono">LEAD CERTIFICATION ENGINEER:</p>
                    <div class="border-b border-slate-400 w-36 mb-1"></div>
                    <div class="font-bold text-slate-900 text-[11px]">{{ c.authorizedSignatory.certificationEngineer }}</div>
                    <div class="text-[9.5px] text-slate-500 font-mono">{{ c.authorizedSignatory.issuingAuthority }}</div>
                  </div>
                </div>

                <!-- Legal Disclaimer Footer -->
                <div class="mt-3 pt-1.5 border-t border-slate-200 text-center text-[8.5px] text-slate-500 font-sans">
                  This certificate confirms compliance under CMVR 125H. Tampering with lead seal or emergency buttons voids certification. Verification URL: <code class="font-mono text-indigo-600 select-all">{{ c.verificationUrl }}</code>
                </div>
              </div>
            }
          }
        </div>

        <!-- Sticky Bottom Action Footer (Fail-Safe Print Button) -->
        <div class="sticky bottom-0 z-50 p-3 bg-base-200/98 backdrop-blur-md border-t border-base-300 flex items-center justify-between shrink-0 shadow-xs print:hidden">
          <div class="text-[11px] text-base-content/70 font-mono hidden sm:block">
            Official MoRTH CMVR Rule 125H Fitment & Calibration Sheet
          </div>
          <div class="flex items-center gap-2 ml-auto">
            <button
              type="button"
              (click)="printCertificate()"
              [disabled]="loading() || !cert()"
              class="btn btn-primary btn-sm text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <span>🖨️</span> Print / Save PDF
            </button>
            <button type="button" (click)="close()" class="btn btn-outline btn-sm text-xs cursor-pointer">Close</button>
          </div>
        </div>
      </div>
    </div>
  }
  `,
})
export class Ais140CertificateModalComponent implements OnDestroy {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private sanitizer = inject(DomSanitizer);
  private el = inject(ElementRef);

  isOpen = input<boolean>(false);
  deviceId = input<string>('');
  closed = output<void>();

  loading = signal<boolean>(false);
  cert = signal<any>(null);
  qrSvg = signal<SafeHtml>('');
  qrDataUrl = signal<SafeUrl | string>('');

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const devId = this.deviceId();
      if (open) {
        document.body.classList.add('certificate-modal-active');
        if (this.el.nativeElement.parentNode !== document.body) {
          document.body.appendChild(this.el.nativeElement);
        }
        if (devId) {
          this.fetchCertificate(devId);
        }
      } else {
        document.body.classList.remove('certificate-modal-active');
      }
    });
  }

  ngOnDestroy() {
    document.body.classList.remove('certificate-modal-active');
    if (this.el.nativeElement.parentNode === document.body) {
      this.el.nativeElement.remove();
    }
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent) {
    if (this.isOpen() && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
      event.preventDefault();
      event.stopPropagation();
      this.printCertificate();
    }
  }

  fetchCertificate(deviceId: string) {
    this.loading.set(true);
    this.api.get<any>(`whitelist/certificate/${deviceId}`).subscribe({
      next: (data) => {
        this.cert.set(data);
        const url = data.verificationUrl || `https://verify.fleetcommand.in/cert/${data.certificateNumber}`;
        const svg = QrCodeUtil.generateSvg(url, 76, '#0f172a', '#ffffff');
        this.qrSvg.set(this.sanitizer.bypassSecurityTrustHtml(svg));
        const dataUrl = QrCodeUtil.generateDataUrl(url, 76, '#0f172a', '#ffffff');
        this.qrDataUrl.set(this.sanitizer.bypassSecurityTrustUrl(dataUrl));
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.toast.error(err?.error?.message || 'Failed to load certificate data');
      },
    });
  }

  printCertificate() {
    const certEl = document.getElementById('certificate-print-area');
    if (!certEl) {
      this.toast.error('Certificate content is not ready');
      return;
    }

    const certData = this.cert();
    const certNumber = certData?.certificateNumber || 'MoRTH-AIS140';
    const vehicleReg = certData?.vehicle?.registrationNumber || 'VEHICLE';

    // Remove any previous temporary print iframe
    const oldFrame = document.getElementById('morth-certificate-print-frame');
    if (oldFrame) {
      oldFrame.remove();
    }

    // Create an isolated printing iframe sized to standard A4 (794px x 1123px)
    const iframe = document.createElement('iframe');
    iframe.id = 'morth-certificate-print-frame';
    iframe.name = 'morth-certificate-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '-9999px';
    iframe.style.width = '794px';
    iframe.style.height = '1123px';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    // Extract all live CSS rules from document style sheets so they are instantly in memory
    let stylesText = '';
    try {
      for (let i = 0; i < document.styleSheets.length; i++) {
        try {
          const sheet = document.styleSheets[i];
          const rules = sheet.cssRules || sheet.rules;
          if (rules) {
            for (let j = 0; j < rules.length; j++) {
              stylesText += rules[j].cssText + '\n';
            }
          }
        } catch (_) {
          if (document.styleSheets[i].href) {
            stylesText += `@import url("${document.styleSheets[i].href}");\n`;
          }
        }
      }
    } catch (e) {
      console.warn('Could not read style rules from memory', e);
    }

    const printDocHtml = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <base href="${window.location.origin}/">
        <title>AIS140_Cert_${vehicleReg}_${certNumber}</title>
        <link rel="stylesheet" href="${window.location.origin}/styles.css">
        <style>
          ${stylesText}
        </style>
        <style>
          @page {
            size: A4 portrait;
            margin: 8mm 10mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            width: 100% !important;
            height: auto !important;
          }
          #print-wrapper {
            width: 100% !important;
            max-width: 794px !important;
            margin: 0 auto !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          #certificate-print-area {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          table {
            border-collapse: collapse !important;
          }
        </style>
      </head>
      <body>
        <div id="print-wrapper">
          ${certEl.outerHTML}
        </div>
      </body>
      </html>
    `;

    doc.open();
    doc.write(printDocHtml);
    doc.close();

    // Trigger print after iframe finishes initial layout render
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error('Iframe print error', err);
        window.print();
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            iframe.remove();
          }
        }, 3000);
      }
    }, 250);
  }

  close() {
    this.closed.emit();
  }
}
