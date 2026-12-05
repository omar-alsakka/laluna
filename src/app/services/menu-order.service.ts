import { Injectable, computed, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';

import { categories } from '../data/menu-data';

interface MenuOrder {
  categories: string[];
  products: Record<string, string[]>;
}

const storageKey = 'laluna-menu-order';

@Injectable({ providedIn: 'root' })
export class MenuOrderService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly order = signal<MenuOrder>(this.loadOrder());
  readonly orderedCategories = computed(() => {
    const categoryOrder = this.order().categories;
    return [...categories].sort((a, b) => categoryOrder.indexOf(a.slug) - categoryOrder.indexOf(b.slug));
  });

  productsFor(categorySlug: string) {
    const category = categories.find((item) => item.slug === categorySlug);
    if (!category) return [];

    const productOrder = this.order().products[categorySlug] ?? [];
    return [...category.products].sort((a, b) => {
      const aIndex = productOrder.indexOf(a.id);
      const bIndex = productOrder.indexOf(b.id);
      return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
    });
  }

  moveCategory(index: number, direction: -1 | 1): void {
    this.order.update((order) => ({
      ...order,
      categories: this.move(order.categories, index, direction)
    }));
    this.persist();
  }

  moveProduct(categorySlug: string, index: number, direction: -1 | 1): void {
    const currentOrder = this.order().products[categorySlug] ?? this.productsFor(categorySlug).map((product) => product.id);
    this.order.update((order) => ({
      ...order,
      products: { ...order.products, [categorySlug]: this.move(currentOrder, index, direction) }
    }));
    this.persist();
  }

  reset(): void {
    this.order.set({ categories: categories.map((category) => category.slug), products: {} });
    this.persist();
  }

  private move<T>(items: T[], index: number, direction: -1 | 1): T[] {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return next;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  }

  private loadOrder(): MenuOrder {
    if (!isPlatformBrowser(this.platformId)) return { categories: categories.map((category) => category.slug), products: {} };

    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) return { categories: categories.map((category) => category.slug), products: {} };
      const parsed = JSON.parse(stored) as Partial<MenuOrder>;
      const validCategories = Array.isArray(parsed.categories)
        ? parsed.categories.filter((slug): slug is string => categories.some((category) => category.slug === slug))
        : [];
      return {
        categories: [...new Set([...validCategories, ...categories.map((category) => category.slug)])],
        products: parsed.products ?? {}
      };
    } catch {
      return { categories: categories.map((category) => category.slug), products: {} };
    }
  }

  private persist(): void {
    if (isPlatformBrowser(this.platformId)) localStorage.setItem(storageKey, JSON.stringify(this.order()));
  }
}
