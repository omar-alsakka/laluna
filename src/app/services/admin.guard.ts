import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CanActivateFn, Router } from '@angular/router';
import { CatalogService } from './catalog.service';

export const adminGuard: CanActivateFn = async (route) => {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return true;
  const catalog = inject(CatalogService);
  if ((route.routeConfig?.path === 'admin' || route.routeConfig?.path === 'workbench') && !catalog.session()) return true;
  return await catalog.isAdminUser() ? true : inject(Router).parseUrl('/');
};
