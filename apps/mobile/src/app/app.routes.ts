import { Routes } from '@angular/router';
import { mobileAuthGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'tabs',
    pathMatch: 'full',
  },
  {
    path: 'onboarding',
    loadComponent: () =>
      import('./features/onboarding/onboarding.component').then((m) => m.OnboardingComponent),
  },
  {
    path: 'auth/login',
    loadComponent: () =>
      import('./features/auth/login.component').then((m) => m.MobileLoginComponent),
  },
  {
    path: 'auth/forgot-password',
    loadComponent: () =>
      import('./features/auth/forgot-password.component').then((m) => m.MobileForgotPasswordComponent),
  },
  {
    path: 'tabs',
    loadComponent: () =>
      import('./layout/tabs/tabs.component').then((m) => m.MobileTabsComponent),
    canActivate: [mobileAuthGuard],
    children: [
      {
        path: '',
        redirectTo: 'fleet',
        pathMatch: 'full',
      },
      {
        path: 'fleet',
        loadComponent: () =>
          import('./features/fleet/fleet-list.component').then((m) => m.MobileFleetListComponent),
      },
      {
        path: 'map',
        loadComponent: () =>
          import('./features/map/all-vehicles-map.component').then((m) => m.MobileAllVehiclesMapComponent),
      },
      {
        path: 'reports',
        loadComponent: () =>
          import('./features/reports/reports.component').then((m) => m.MobileReportsComponent),
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./features/support/service-support.component').then((m) => m.MobileServiceSupportComponent),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings.component').then((m) => m.MobileSettingsComponent),
      },
    ],
  },
  {
    path: 'device/:id/track',
    loadComponent: () =>
      import('./features/tracking/single-track.component').then((m) => m.MobileSingleTrackComponent),
    canActivate: [mobileAuthGuard],
  },
  {
    path: 'device/:id/playback',
    loadComponent: () =>
      import('./features/playback/route-playback.component').then((m) => m.MobileRoutePlaybackComponent),
    canActivate: [mobileAuthGuard],
  },
  {
    path: '**',
    redirectTo: 'tabs',
  },
];
