import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const mobileAuthGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.hasSeenOnboarding()) {
    return router.parseUrl('/onboarding');
  }

  if (auth.isAuthenticated()) {
    return true;
  }

  return router.parseUrl('/auth/login');
};
