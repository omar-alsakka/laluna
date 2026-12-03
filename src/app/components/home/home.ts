import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CatalogService } from '../../services/catalog.service';
import { productName } from '../../data/translations';
import { LanguageService } from '../../services/language.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class Home implements OnInit, OnDestroy {
  protected readonly catalog = inject(CatalogService);
  protected readonly categories = this.catalog.categories;
  protected readonly featuredProducts = () => this.catalog.products().filter((product) => product.featured).slice(0, 5);
  protected readonly productName = productName;
  protected readonly languageService = inject(LanguageService);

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

  ngOnInit(): void { void this.catalog.loadCatalog(); this.catalog.startRealtime(); }
  ngOnDestroy(): void { this.catalog.stopRealtime(); }
}
