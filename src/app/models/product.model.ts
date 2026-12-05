export interface Product {
  id: string;
  legacyId?: number;
  sortOrder?: number;
  name: string;
  image: string;
  price: number;
  description: string;
  ingredients: string[];
  featured?: boolean;
}

export interface Category {
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  image: string;
  products: Product[];
  parentId?: string;
}

export interface CatalogProduct extends Product {
  categoryId?: string;
  categorySlug: string;
  categoryName: string;
  categorySubtitle: string;
  categoryDescription: string;
  categoryImage: string;
}
