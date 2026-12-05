import { Routes } from '@angular/router';

import { CategoryPage } from './components/category-page/category-page';
import { CartPage } from './components/cart-page/cart-page';
import { Home } from './components/home/home';
import { ProductPage } from './components/product-page/product-page';
import { AdminPage } from './components/admin-page/admin-page';
import { adminGuard } from './services/admin.guard';
import { WorkbenchPage } from './components/workbench-page/workbench-page';

export const routes: Routes = [
  { path: '', component: Home, title: 'Laluna coffe' },
  { path: 'admin', component: AdminPage, canActivate: [adminGuard], title: 'Catalog Administration' },
  { path: 'workbench', component: WorkbenchPage, canActivate: [adminGuard], title: 'Product Workbench' },
  { path: 'cart', component: CartPage, title: 'Laluna coffe Cart' },
  { path: 'category/:slug', component: CategoryPage, title: 'Laluna coffe Menu' },
  { path: 'category/:categorySlug/product/:productId', component: ProductPage, title: 'Laluna coffe Product' },
  { path: '**', redirectTo: '' }
];
