import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  toasts = signal<ToastMessage[]>([]);

  show(type: 'info' | 'success' | 'warning' | 'error', message: string, duration = 4000) {
    const id = Math.random().toString(36).substring(2, 9);
    this.toasts.update((current) => [...current, { id, type, message }]);

    setTimeout(() => {
      this.dismiss(id);
    }, duration);
  }

  success(msg: string) {
    this.show('success', msg);
  }

  error(msg: string) {
    this.show('error', msg);
  }

  warning(msg: string) {
    this.show('warning', msg);
  }

  info(msg: string) {
    this.show('info', msg);
  }

  dismiss(id: string) {
    this.toasts.update((current) => current.filter((t) => t.id !== id));
  }
}
