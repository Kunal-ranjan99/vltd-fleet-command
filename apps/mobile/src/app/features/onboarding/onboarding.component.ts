import { IconComponent } from '../../shared/ui/icon.component';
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
  imports: [IconComponent, CommonModule],
  templateUrl: './onboarding.component.html',
})
export class OnboardingComponent {
  private router = inject(Router);
  private auth = inject(AuthService);

  activeIndex = signal<number>(0);

  slides: OnboardingSlide[] = [
    { title: 'Your fleet. In focus.', subtitle: 'A clearer view', description: 'See your vehicles, their latest locations and operating status in one thoughtfully simple workspace.', icon: 'fleet', accent: '', tag: 'Fleet overview' },
    { title: 'Every journey tells a story.', subtitle: 'Follow the details', description: 'Follow a vehicle on the map or replay its recorded route. Stay close to the details that matter.', icon: 'route', accent: '', tag: 'Tracking & playback' },
    { title: 'Move forward with clarity.', subtitle: 'From journeys to insight', description: 'Review journey reports, export the details and reach your support team when you need a hand.', icon: 'reports', accent: '', tag: 'Reports & support' },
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
