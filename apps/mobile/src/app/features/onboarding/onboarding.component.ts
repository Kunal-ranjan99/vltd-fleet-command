import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

interface OnboardingSlide {
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  accent: string;
  tag: string;
}

@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="h-screen w-screen flex flex-col justify-between bg-slate-950 text-white relative overflow-hidden select-none">
      <!-- Ambient Glow Effects -->
      <div class="absolute -top-32 -left-32 w-80 h-80 rounded-full bg-indigo-600/20 blur-[100px] pointer-events-none"></div>
      <div class="absolute -bottom-32 -right-32 w-80 h-80 rounded-full bg-emerald-600/20 blur-[100px] pointer-events-none"></div>

      <!-- Top Skip Bar -->
      <div class="pt-safe px-6 flex justify-between items-center z-10">
        <div class="flex items-center gap-2">
          <span class="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center text-xs font-mono font-bold">
            ⚡
          </span>
          <span class="text-xs font-bold tracking-wider font-mono text-slate-300 uppercase">
            FLEET<span class="text-indigo-400">COMMAND</span>
          </span>
        </div>

        <button
          (click)="finishOnboarding()"
          class="text-xs font-semibold text-slate-400 hover:text-white px-3 py-1.5 rounded-full transition-colors font-mono"
        >
          Skip
        </button>
      </div>

      <!-- Main Slide Carousel Content -->
      <div class="flex-1 flex flex-col justify-center items-center px-6 text-center z-10 max-w-sm mx-auto">
        <!-- Visual Icon Graphic -->
        <div class="relative mb-8">
          <div
            class="w-32 h-32 rounded-3xl flex items-center justify-center text-5xl shadow-2xl transition-all duration-500 border border-white/10"
            [ngClass]="currentSlide().accent"
          >
            {{ currentSlide().icon }}
          </div>

          <!-- Pulsing Status Ring -->
          <span class="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-900 border border-white/20 text-slate-200 shadow-md">
            {{ currentSlide().tag }}
          </span>
        </div>

        <!-- Typography -->
        <div class="space-y-3">
          <span class="text-[11px] font-mono uppercase tracking-widest text-indigo-400 font-bold block">
            {{ currentSlide().subtitle }}
          </span>
          <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-mono">
            {{ currentSlide().title }}
          </h2>
          <p class="text-xs sm:text-sm text-slate-400 leading-relaxed font-sans max-w-xs mx-auto">
            {{ currentSlide().description }}
          </p>
        </div>
      </div>

      <!-- Bottom Controls: Pagination Dots & Action Buttons -->
      <div class="pb-safe px-6 pb-6 z-10 space-y-6 max-w-sm mx-auto w-full">
        <!-- Indicator Dots -->
        <div class="flex justify-center items-center gap-2">
          @for (slide of slides; track $index) {
            <button
              (click)="goToSlide($index)"
              class="h-2 rounded-full transition-all duration-300"
              [ngClass]="activeIndex() === $index ? 'w-8 bg-indigo-500' : 'w-2 bg-slate-700'"
              aria-label="Go to slide"
            ></button>
          }
        </div>

        <!-- CTA Buttons -->
        <div class="flex gap-3">
          @if (activeIndex() > 0) {
            <button
              (click)="prevSlide()"
              class="flex-1 py-3.5 bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold rounded-2xl border border-white/10 text-xs transition-all font-mono"
            >
              Back
            </button>
          }

          @if (activeIndex() < slides.length - 1) {
            <button
              (click)="nextSlide()"
              class="flex-1 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-2xl shadow-lg shadow-indigo-600/30 text-xs transition-all font-mono flex items-center justify-center gap-2"
            >
              <span>Next</span>
              <span>→</span>
            </button>
          } @else {
            <button
              (click)="finishOnboarding()"
              class="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold rounded-2xl shadow-xl shadow-indigo-600/40 text-xs transition-all font-mono flex items-center justify-center gap-2"
            >
              <span>Get Started</span>
              <span>🚀</span>
            </button>
          }
        </div>
      </div>
    </div>
  `,
})
export class OnboardingComponent {
  private router = inject(Router);
  private auth = inject(AuthService);

  activeIndex = signal<number>(0);

  slides: OnboardingSlide[] = [
    {
      title: 'Real-Time Fleet Tracking',
      subtitle: 'AIS-140 GPS SATELLITE ENGINE',
      description: 'Zero-latency live tracking with high-precision coordinates, ignition state, speed, and battery health at your fingertips.',
      icon: '🛰️',
      accent: 'bg-indigo-600/30 shadow-indigo-600/30',
      tag: '3s HEARTBEAT',
    },
    {
      title: 'Anti-Theft & Geofencing',
      subtitle: 'INSTANT ALERTS & SOS',
      description: 'Draw custom zone perimeters on the map. Get instant SMS & WhatsApp alarms when a vehicle exits without authorization.',
      icon: '🛡️',
      accent: 'bg-emerald-600/30 shadow-emerald-600/30',
      tag: '24/7 DEFENSE',
    },
    {
      title: 'Playback & Multi-Day Reports',
      subtitle: 'COMMERCIAL FLEET INTELLIGENCE',
      description: 'Scrub through historical trips with animated playback, analyze distance travelled, and review detailed stoppage reports.',
      icon: '📊',
      accent: 'bg-amber-600/30 shadow-amber-600/30',
      tag: 'MoRTH COMPLIANT',
    },
  ];

  currentSlide = signal<OnboardingSlide>(this.slides[0]);

  nextSlide() {
    if (this.activeIndex() < this.slides.length - 1) {
      this.goToSlide(this.activeIndex() + 1);
    }
  }

  prevSlide() {
    if (this.activeIndex() > 0) {
      this.goToSlide(this.activeIndex() - 1);
    }
  }

  goToSlide(idx: number) {
    this.activeIndex.set(idx);
    this.currentSlide.set(this.slides[idx]);
  }

  finishOnboarding() {
    this.auth.markOnboardingSeen();
    this.router.navigate(['/auth/login']);
  }
}
