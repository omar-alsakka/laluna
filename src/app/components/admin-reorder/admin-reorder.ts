import { Component, computed, inject, signal } from '@angular/core';

import { categories } from '../../data/menu-data';
import { MenuOrderService } from '../../services/menu-order.service';

@Component({
  selector: 'app-admin-reorder',
  templateUrl: './admin-reorder.html',
  styleUrl: './admin-reorder.scss'
})
export class AdminReorder {
  protected readonly categories = categories;
  protected readonly menuOrder = inject(MenuOrderService);
  protected readonly selectedSlug = signal(categories[0]?.slug ?? '');
  protected readonly selectedCategory = computed(() => categories.find((category) => category.slug === this.selectedSlug()));
  protected readonly products = computed(() => this.menuOrder.productsFor(this.selectedSlug()));
  protected readonly categoryNames: Record<string, string> = {
    'hot-drinks': 'مشروبات ساخنة', 'cold-drinks': 'مشروبات باردة', 'iced-coffee': 'قهوة باردة',
    juices: 'عصائر', milkshake: 'ميلك شيك', cocktails: 'كوكتيل', crepes: 'كريبات',
    'fruit-salads': 'سلطات فواكه', desserts: 'حلويات'
  };

  protected selectCategory(event: Event): void {
    this.selectedSlug.set((event.target as HTMLSelectElement).value);
  }
}
