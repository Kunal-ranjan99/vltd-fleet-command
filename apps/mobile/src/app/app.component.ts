import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/services/toast.service';
import { ThemeService } from './core/services/theme.service';
import { IconComponent } from './shared/ui/icon.component';
@Component({
  selector:'app-root', standalone:true, imports:[RouterOutlet,IconComponent],
  template: `
    <div class="fc-app">
      <div class="fc-toast-region" aria-live="polite" aria-atomic="false">
        @for(toast of toastService.toasts();track toast.id) {
          <div class="fc-toast" [attr.data-type]="toast.type" [attr.role]="toast.type === 'error' ? 'alert' : 'status'">
            <fc-icon [name]="toast.type === 'success' ? 'check' : 'info'" />
            <p>{{toast.message}}</p>
            <button class="fc-icon-btn" (click)="toastService.dismiss(toast.id)" aria-label="Dismiss notification"><fc-icon name="close" /></button>
          </div>
        }
      </div>
      <main class="fc-outlet"><router-outlet /></main>
    </div>
  `,
})
export class AppComponent {
  toastService=inject(ToastService);
  themeService=inject(ThemeService);
}
