import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

const paths: Record<string, string[]> = {
  mark: ['M5 18V6h14M5 12h10M15 12l-4 6'],
  fleet: ['M3 6h12v11H3zM15 10h3l3 4v3h-6M5 17a2 2 0 1 0 4 0M16 17a2 2 0 1 0 4 0M3 10h6'],
  map: ['m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6zM9 3v15M15 6v15'],
  reports: ['M5 3h10l4 4v14H5zM14 3v5h5M8 16v-3M12 16v-5M16 16v-2'],
  support: ['M4 14v-3a8 8 0 0 1 16 0v3M4 11H2v7h4v-7H4M20 11h2v7h-4v-7h2M18 18v2h-6'],
  settings: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M10 2h4l1 3 3 1 3 1-1 4v2l1 4-3 1-3 1-1 3h-4l-1-3-3-1-3-1 1-4v-2L3 7l3-1 3-1 1-3z'],
  arrow: ['M4 12h16m-6-6 6 6-6 6'],
  back: ['M20 12H4m6-6-6 6 6 6'],
  chevron: ['m9 5 7 7-7 7'],
  down: ['m6 9 6 6 6-6'],
  refresh: ['M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 2M19 16a8 8 0 0 1-13 3l-2-2'],
  search: ['M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15M16 16l5 5'],
  close: ['m6 6 12 12M18 6 6 18'],
  battery: ['M3 7h16v10H3zM22 10v4M7 10v4M11 10v4'],
  satellite: ['m10 5 9 9-5 5-9-9 5-5zM7 3 3 7l3 3 4-4M17 14l4 3-4 4-3-3M2 15a7 7 0 0 1 7 7M2 19a3 3 0 0 1 3 3'],
  power: ['M12 2v9M6 5a9 9 0 1 0 12 0'],
  play: ['m8 4 12 8-12 8V4z'],
  pause: ['M8 5v14M16 5v14'],
  reset: ['M4 5v6h6M4 11a8 8 0 1 1 1 7'],
  calendar: ['M4 5h16v16H4zM8 2v6M16 2v6M4 10h16M8 14h2M14 14h2'],
  check: ['m5 12 4 4L19 6'],
  shield: ['M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6l-9-4zM8 12l3 3 5-6'],
  phone: ['m5 3 4 4-2 4c2 3 3 4 6 6l4-2 4 4-3 3C8 21 3 16 2 6l3-3z'],
  chat: ['M21 11a9 9 0 0 1-9 9H4l-3 2 2-7A9 9 0 1 1 21 11zM7 10h10M7 14h6'],
  eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'],
  lock: ['M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4M12 14v3'],
  moon: ['M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11z'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1'],
  monitor: ['M3 4h18v13H3zM8 21h8M12 17v4'],
  download: ['M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'],
  print: ['M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1'],
  image: ['M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M15 6h2v2h-2z'],
  logout: ['M9 3H4v18h5M9 12h12m-5-5 5 5-5 5'],
  location: ['M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2'],
  signal: ['M4 17v4M9 12v9M14 7v14M19 2v19'],
  route: ['M5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4M19 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7 5h8a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h8'],
  target: ['M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3'],
  speed: ['M4 19a10 10 0 1 1 16 0M12 13l5-5M12 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5 11h1M7 6l1 1M12 4v1M18 11h1'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v6M12 7v1'],
  user: ['M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21v-2a8 8 0 0 1 16 0v2'],
  plus: ['M12 5v14M5 12h14'],
};

@Component({
  selector: 'fc-icon', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false">@for (path of iconPaths; track $index) { <path [attr.d]="path" /> }</svg>`,
  styles: [':host{display:inline-flex;width:1.25rem;height:1.25rem;flex-shrink:0;vertical-align:middle}svg{width:100%;height:100%}'],
})
export class IconComponent {
  @Input() name = 'mark';
  get iconPaths(): string[] { return paths[this.name] || paths['info']; }
}
