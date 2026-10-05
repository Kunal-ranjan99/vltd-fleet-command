import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class LoadingService {
  private activeRequests = signal<number>(0);
  isLoading = signal<boolean>(false);

  show() {
    this.activeRequests.update((c) => c + 1);
    this.isLoading.set(true);
  }

  hide() {
    this.activeRequests.update((c) => Math.max(0, c - 1));
    if (this.activeRequests() === 0) {
      this.isLoading.set(false);
    }
  }
}
