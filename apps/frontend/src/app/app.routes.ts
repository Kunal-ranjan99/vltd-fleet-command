import { Routes } from '@angular/router';
import { LayoutComponent } from './layout/layout.component';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'tracker',
        loadComponent: () =>
          import('./features/tracker/tracker.component').then((m) => m.TrackerComponent),
      },
      {
        path: 'tcp-stream',
        loadComponent: () =>
          import('./features/tcp-stream/tcp-stream.component').then((m) => m.TcpStreamComponent),
      },
      {
        path: 'unlisted',
        loadComponent: () =>
          import('./features/unlisted/unlisted-devices.component').then((m) => m.UnlistedDevicesComponent),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'whitelisting',
        loadComponent: () =>
          import('./features/whitelisting/whitelisting.component').then((m) => m.WhitelistingComponent),
      },
      {
        path: 'customers',
        loadComponent: () =>
          import('./features/customers/customers.component').then((m) => m.CustomersComponent),
      },
      {
        path: 'expiry',
        loadComponent: () =>
          import('./features/expiry/expiry.component').then((m) => m.ExpiryComponent),
      },
      {
        path: 'recharge-orders',
        loadComponent: () =>
          import('./features/recharge-orders/recharge-orders.component').then((m) => m.RechargeOrdersComponent),
      },
      {
        path: 'payments',
        loadComponent: () =>
          import('./features/payments/payments.component').then((m) => m.PaymentsComponent),
      },
      {
        path: 'tickets',
        loadComponent: () =>
          import('./features/tickets/tickets.component').then((m) => m.TicketsComponent),
      },
      {
        path: 'masters',
        loadComponent: () =>
          import('./features/masters/masters.component').then((m) => m.MastersComponent),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings.component').then((m) => m.SettingsComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
