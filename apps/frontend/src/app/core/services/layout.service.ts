import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class LayoutService {
  /** Mobile drawer open/close state */
  mobileSidebarOpen = signal(false);

  /** Desktop sidebar collapsed state */
  desktopSidebarCollapsed = signal(false);

  toggleMobileSidebar() {
    this.mobileSidebarOpen.update((open) => !open);
  }

  closeMobileSidebar() {
    this.mobileSidebarOpen.set(false);
  }

  toggleDesktopSidebar() {
    this.desktopSidebarCollapsed.update((c) => !c);
  }
}
