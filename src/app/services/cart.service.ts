import { computed, inject, Injectable, signal } from '@angular/core';

import { Product } from '../models/product.model';
import { productName } from '../data/translations';
import { Language } from './language.service';
import { CatalogService } from './catalog.service';
import { CatalogProduct } from '../models/product.model';

export type OrderType = 'dine-in' | 'take-away';

export interface CartItem {
  key: string;
  categorySlug: string;
  categoryName: string;
  product: Product;
  quantity: number;
}

export interface CartNotification {
  id: number;
  product: Product;
  categorySlug: string;
  quantity: number;
}

const whatsappNumber = '963993448864';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly catalog = inject(CatalogService);
  readonly items = signal<CartItem[]>([]);
  readonly orderType = signal<OrderType | null>(this.readOrderType());
  readonly lastAddedItem = signal<CartNotification | null>(null);
  readonly totalItems = computed(() => this.items().reduce((total, item) => total + item.quantity, 0));
  readonly totalPrice = computed(() =>
    this.items().reduce((total, item) => total + this.unitPrice(item) * item.quantity, 0)
  );
  private notificationTimeout: ReturnType<typeof setTimeout> | undefined;

  addItem(categorySlug: string, categoryName: string, product: Product, quantity = 1): void {
    const safeQuantity = Math.max(1, Math.floor(quantity));
    const key = this.itemKey(product.id);

    this.items.update((items) => {
      const existingItem = items.find((item) => item.key === key);

      if (existingItem) {
        return items.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + safeQuantity } : item
        );
      }

      return [...items, { key, categorySlug, categoryName, product, quantity: safeQuantity }];
    });
    this.showAddedNotification(categorySlug, product, safeQuantity);
  }

  increment(key: string): void {
    this.items.update((items) =>
      items.map((item) => (item.key === key ? { ...item, quantity: item.quantity + 1 } : item))
    );
  }

  decrement(key: string): void {
    this.items.update((items) =>
      items
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity - 1 } : item))
        .filter((item) => item.quantity > 0)
    );
  }

  setQuantity(key: string, quantity: number): void {
    const safeQuantity = Math.floor(quantity);

    this.items.update((items) =>
      safeQuantity <= 0
        ? items.filter((item) => item.key !== key)
        : items.map((item) => (item.key === key ? { ...item, quantity: safeQuantity } : item))
    );
  }

  removeItem(key: string): void {
    this.items.update((items) => items.filter((item) => item.key !== key));
  }

  clear(): void {
    this.items.set([]);
  }

  checkoutUrl(language: Language): string {
    const message = this.checkoutMessage(language);
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  }

  lineTotal(item: CartItem): number {
    return this.unitPrice(item) * item.quantity;
  }

  discountFor(item: CartItem): number {
    return this.orderType() === 'take-away' ? this.catalog.productDiscount(item.product as CatalogProduct) : 0;
  }

  unitPrice(item: CartItem): number {
    return Math.round(item.product.price * (100 - this.discountFor(item)) / 100);
  }

  setOrderType(orderType: OrderType): void {
    this.orderType.set(orderType);
    try { localStorage.setItem('laluna-order-type', orderType); } catch { /* Optional session persistence. */ }
  }

  formatPrice(value: number): string {
    return `${value.toLocaleString('en-US')} ل.س`;
  }

  private checkoutMessage(language: Language): string {
    if (!this.items().length) {
      return language === 'ar' ? 'مرحبا، أريد الطلب من لالونا.' : 'Hello, I would like to order from La Luna.';
    }

    const orderLines = this.items().map((item, index) => {
      const name = productName(item.product, item.categorySlug, language);
      const lineTotal = this.formatPrice(this.lineTotal(item));
      const discount = this.discountFor(item);
      const discountText = discount ? ` (${language === 'ar' ? `خصم طلب خارجي ${discount}%` : `${discount}% Take Away discount`})` : '';
      return `${index + 1}. ${name} - ${language === 'ar' ? 'الكمية' : 'Qty'}: ${item.quantity} - ${lineTotal}${discountText}`;
    });

    const orderTypeText = this.orderType() === 'take-away'
      ? language === 'ar' ? 'طلب خارجي (Take Away)' : 'Take Away'
      : language === 'ar' ? 'داخل الكافيه (Dine-in)' : 'Dine-in';
    const discountRates = [...new Set(this.items().map((item) => this.discountFor(item)).filter(Boolean))].sort((a, b) => b - a);
    const discountSummary = discountRates.length
      ? language === 'ar' ? `الخصومات المطبقة: ${discountRates.map((rate) => `${rate}%`).join('، ')}` : `Applied discounts: ${discountRates.map((rate) => `${rate}%`).join(', ')}`
      : '';

    if (language === 'ar') {
      return ['مرحبا، أريد الطلب من لالونا:', `نوع الطلب: ${orderTypeText}`, discountSummary, ...orderLines, `المجموع: ${this.formatPrice(this.totalPrice())}`].filter(Boolean).join('\n');
    }

    return ['Hello, I would like to order from La Luna:', `Order type: ${orderTypeText}`, discountSummary, ...orderLines, `Total: ${this.formatPrice(this.totalPrice())}`].filter(Boolean).join('\n');
  }

  private readOrderType(): OrderType | null {
    try {
      const value = localStorage.getItem('laluna-order-type');
      return value === 'dine-in' || value === 'take-away' ? value : null;
    } catch { return null; }
  }

  private itemKey(productId: string): string {
    return productId;
  }

  private showAddedNotification(categorySlug: string, product: Product, quantity: number): void {
    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
    }

    this.lastAddedItem.set({ id: Date.now(), categorySlug, product, quantity });
    this.notificationTimeout = setTimeout(() => this.lastAddedItem.set(null), 1800);
  }

}
