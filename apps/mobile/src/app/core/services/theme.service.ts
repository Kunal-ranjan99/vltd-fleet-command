import { Injectable, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Capacitor } from '@capacitor/core';

export type AppThemeMode = 'dark' | 'light' | 'system';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly THEME_KEY = 'fleetcommand_theme_mode';

  currentTheme = signal<AppThemeMode>('light');
  isDarkMode = signal<boolean>(false);

  constructor() {
    this.initTheme();
  }

  async initTheme() {
    let saved: AppThemeMode = 'light';
    try {
      const pref = await Preferences.get({ key: this.THEME_KEY });
      if (pref.value && (pref.value === 'dark' || pref.value === 'light' || pref.value === 'system')) {
        saved = pref.value as AppThemeMode;
      } else {
        const local = localStorage.getItem(this.THEME_KEY);
        if (local && (local === 'dark' || local === 'light' || local === 'system')) {
          saved = local as AppThemeMode;
        }
      }
    } catch (_) {}

    this.setTheme(saved);

    // Listen to system changes if in system mode
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (this.currentTheme() === 'system') {
          this.applyTheme(this.resolveEffectiveTheme('system'));
        }
      });
    }
  }

  async setTheme(mode: AppThemeMode) {
    this.currentTheme.set(mode);
    try {
      await Preferences.set({ key: this.THEME_KEY, value: mode });
      localStorage.setItem(this.THEME_KEY, mode);
    } catch (_) {}

    const effective = this.resolveEffectiveTheme(mode);
    this.applyTheme(effective);
  }

  private resolveEffectiveTheme(mode: AppThemeMode): 'dark' | 'light' {
    if (mode === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return mode;
  }

  private async applyTheme(effective: 'dark' | 'light') {
    const isDark = effective === 'dark';
    this.isDarkMode.set(isDark);

    const docEl = document.documentElement;
    const body = document.body;

    if (isDark) {
      docEl.classList.add('dark');
      docEl.classList.remove('light');
      docEl.setAttribute('data-theme', 'dark');
      body.classList.add('dark');
      body.classList.remove('light');
    } else {
      docEl.classList.add('light');
      docEl.classList.remove('dark');
      docEl.setAttribute('data-theme', 'light');
      body.classList.add('light');
      body.classList.remove('dark');
    }

    // Update meta theme color
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#0d1916' : '#f4f6f5');
    }

    // Programmatically configure Capacitor StatusBar
    if (Capacitor.isPluginAvailable('StatusBar')) {
      try {
        await StatusBar.setOverlaysWebView({ overlay: false });
        if (isDark) {
          // Dark status bar background with light text/icons
          await StatusBar.setStyle({ style: Style.Dark });
          await StatusBar.setBackgroundColor({ color: '#0d1916' });
        } else {
          // Light status bar background with dark text/icons
          await StatusBar.setStyle({ style: Style.Light });
          await StatusBar.setBackgroundColor({ color: '#f4f6f5' });
        }
      } catch (err) {
        console.warn('Capacitor StatusBar styling error:', err);
      }
    }
  }
}
