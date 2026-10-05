import { Injectable, signal, computed } from '@angular/core';

export interface ThemeOption {
  id: string;
  name: string;
  type: 'light' | 'dark';
  primaryColor?: string;
  bgColor?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly STORAGE_KEY = 'fleet_theme';

  readonly themes: ThemeOption[] = [
    {
      id: 'light',
      name: 'Enterprise Light',
      type: 'light',
      primaryColor: '#4f46e5',
      bgColor: '#ffffff',
    },
    {
      id: 'dark',
      name: 'Executive Dark',
      type: 'dark',
      primaryColor: '#6366f1',
      bgColor: '#0b0f19',
    },
  ];

  currentTheme = signal<'light' | 'dark'>(this.getInitialTheme());

  isDark = computed(() => this.currentTheme() === 'dark');

  currentThemeObj = computed(() => {
    return this.themes.find((t) => t.id === this.currentTheme()) || this.themes[0];
  });

  constructor() {
    this.applyTheme(this.currentTheme());
  }

  private getInitialTheme(): 'light' | 'dark' {
    if (typeof window === 'undefined') return 'light';
    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    // Fallback: check legacy key
    const legacy = localStorage.getItem('vltd_daisy_theme');
    if (legacy && ['dark', 'night', 'dim', 'sunset', 'dracula', 'synthwave', 'business', 'luxury', 'forest', 'fleet-dark'].includes(legacy)) {
      return 'dark';
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  setTheme(themeName: string) {
    const mode: 'light' | 'dark' = themeName === 'dark' ? 'dark' : 'light';
    this.currentTheme.set(mode);
    this.applyTheme(mode);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.STORAGE_KEY, mode);
    }
  }

  toggleLightDark() {
    this.setTheme(this.isDark() ? 'light' : 'dark');
  }

  private applyTheme(mode: 'light' | 'dark') {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (mode === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
        root.setAttribute('data-theme', 'dark');
      } else {
        root.classList.add('light');
        root.classList.remove('dark');
        root.setAttribute('data-theme', 'light');
      }
    }
  }
}
