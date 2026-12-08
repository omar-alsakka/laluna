import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { ingredients, productName } from '../../data/translations';
import { Product } from '../../models/product.model';
import { CartService } from '../../services/cart.service';
import { LanguageService } from '../../services/language.service';
import { CatalogService } from '../../services/catalog.service';

@Component({
  selector: 'app-category-page',
  imports: [RouterLink],
  templateUrl: './category-page.html',
  styleUrl: './category-page.scss'
})
export class CategoryPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  protected readonly cart = inject(CartService);
  protected readonly languageService = inject(LanguageService);
  protected readonly catalog = inject(CatalogService);
  protected readonly productName = productName;
  protected readonly ingredients = ingredients;
  protected readonly categoryNames: Record<string, string> = {
    'hot-drinks': 'Hot Drinks',
    'cold-drinks': 'Cold Drinks',
    'iced-coffee': 'Iced Coffee',
    juices: 'Fresh Juices',
    milkshake: 'Milkshake',
    cocktails: 'Cocktails',
    crepes: 'Crepes & Waffles',
    'fruit-salads': 'Fruit Salads',
    desserts: 'Desserts'
  };
  private readonly slug = toSignal(this.route.paramMap.pipe(map((params) => params.get('slug') ?? '')), {
    initialValue: ''
  });

  protected readonly category = computed(() => this.catalog.categories().find((category) => category.slug === this.slug()));
  protected readonly childCategories = computed(() => {
    const category = this.category();
    return category ? this.catalog.categories().filter((item) => item.parentId === category.id) : [];
  });
  protected readonly categoryProducts = computed(() => {
    const category = this.category();
    if (!category) return [];
    const normalize = (value: string | undefined) => value?.trim().toLocaleLowerCase() ?? '';
    return this.catalog.productsForCategory(category.slug).filter((product) =>
      normalize(product.categorySlug) === normalize(category.slug)
      || normalize(product.categoryId) === normalize(category.id)
      || normalize(product.categoryId) === normalize(category.slug)
      || normalize(product.categoryName) === normalize(category.name)
    );
  });
  protected readonly quantities = signal<Record<string, number>>({});
  protected readonly orderChoiceOpen = signal(false);

  ngOnInit(): void {
    void this.catalog.loadCatalog().then(() => {
      if (this.catalog.categoryDiscount(this.slug()) > 0 && !this.cart.orderType()) this.orderChoiceOpen.set(true);
    });
    this.catalog.startRealtime();
  }
  ngOnDestroy(): void { this.catalog.stopRealtime(); }

  protected chooseOrderType(type: 'dine-in' | 'take-away'): void { this.cart.setOrderType(type); this.orderChoiceOpen.set(false); }
  protected changeOrderType(type: 'dine-in' | 'take-away'): void { this.cart.setOrderType(type); }
  protected effectiveDiscount(product: Product): number { return this.catalog.productDiscount(product as import('../../models/product.model').CatalogProduct); }
  protected priceAfterDiscount(product: Product): number { return Math.round(product.price * (100 - this.effectiveDiscount(product)) / 100); }
  protected highestDiscount(): number { return this.catalog.categoryDiscount(this.slug()); }

  protected addToCart(event: Event, product: Product): void {
    event.preventDefault();
    event.stopPropagation();

    const selectedCategory = this.category();

    if (!selectedCategory) {
      return;
    }

    this.cart.addItem(selectedCategory.slug, selectedCategory.name, product, this.quantityFor(product.id));
  }

  protected quantityFor(productId: string): number {
    return this.quantities()[productId] ?? 1;
  }

  protected incrementQuantity(event: Event, productId: string): void {
    event.preventDefault();
    event.stopPropagation();
    this.quantities.update((quantities) => ({ ...quantities, [productId]: this.quantityFor(productId) + 1 }));
  }

  protected decrementQuantity(event: Event, productId: string): void {
    event.preventDefault();
    event.stopPropagation();
    this.quantities.update((quantities) => ({ ...quantities, [productId]: Math.max(1, this.quantityFor(productId) - 1) }));
  }

  protected updateQuantity(event: Event, productId: string): void {
    event.preventDefault();
    event.stopPropagation();

    const input = event.target as HTMLInputElement;
    const quantity = Math.max(1, Math.floor(Number(input.value) || 1));
    this.quantities.update((quantities) => ({ ...quantities, [productId]: quantity }));
  }
}
