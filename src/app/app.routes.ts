import { Routes } from '@angular/router';

import { Home } from './components/home/home';

export const routes: Routes = [
  { path: '', component: Home, title: 'Laluna coffe' },
  {
    path: 'cart',
    loadComponent: () => import('./components/cart-page/cart-page').then((module) => module.CartPage),
    title: 'Laluna coffe Cart'
  },
  {
    path: 'category/:slug',
    loadComponent: () => import('./components/category-page/category-page').then((module) => module.CategoryPage),
    title: 'Laluna coffe Menu'
  },
  {
    path: 'category/:categorySlug/product/:productId',
    loadComponent: () => import('./components/product-page/product-page').then((module) => module.ProductPage),
    title: 'Laluna coffe Product'
  },
  {
    path: 'admin/reorder',
    loadComponent: () => import('./components/admin-reorder/admin-reorder').then((module) => module.AdminReorder),
    title: 'Laluna coffe Admin - Reorder'
  },
  { path: '**', redirectTo: '' }
];
