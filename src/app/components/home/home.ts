import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CatalogService } from '../../services/catalog.service';
import { productName } from '../../data/translations';
import { LanguageService } from '../../services/language.service';
import { CartService, OrderType } from '../../services/cart.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class Home implements OnInit, OnDestroy {
  protected readonly catalog = inject(CatalogService);
  protected readonly languageService = inject(LanguageService);
  protected readonly cart = inject(CartService);
  private readonly router = inject(Router);
  protected readonly categories = this.catalog.categories;
  protected readonly featuredProducts = () => this.catalog.products().filter((product) => product.featured).slice(0, 5);
  protected readonly productName = productName;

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

  protected openCategory(event: Event, slug: string): void {
    if (this.catalog.categoryDiscount(slug) > 0) {
      if (!this.cart.orderType()) { event.preventDefault(); this.catalog.requestOrderChoice(slug); }
    }
  }

  protected chooseOrderType(type: OrderType): void {
    this.cart.setOrderType(type);
    const slug = this.catalog.pendingOrderChoice();
    this.catalog.pendingOrderChoice.set(null);
    if (slug) void this.router.navigate(['/category', slug]);
  }

  protected changeOrderType(type: OrderType): void { this.cart.setOrderType(type); }

  protected featuredDiscount(product: import('../../models/product.model').CatalogProduct): number { return this.catalog.productDiscount(product); }
  protected featuredPrice(product: import('../../models/product.model').CatalogProduct): number { return Math.round(product.price * (100 - this.featuredDiscount(product)) / 100); }

  ngOnInit(): void { void this.catalog.loadCatalog(); this.catalog.startRealtime(); }
  ngOnDestroy(): void { this.catalog.stopRealtime(); }
}
