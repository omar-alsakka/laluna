import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CatalogDraft, CatalogService, DraftProduct } from '../../services/catalog.service';

@Component({ selector: 'app-workbench-page', imports: [FormsModule], templateUrl: './workbench-page.html', styleUrl: './workbench-page.scss' })
export class WorkbenchPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly rows = signal<DraftProduct[]>([]);
  protected readonly search = signal('');
  protected readonly categoryFilter = signal('');
  protected readonly selectedId = signal('');
  protected readonly version = signal(0);
  protected readonly basedOn = signal('');
  protected readonly status = signal('جارٍ تحميل المسودة...');
  protected readonly loaded = signal(false);
  protected readonly catalogChanged = signal(false);
  protected readonly visibleRows = computed(() => this.rows().filter((row) => (!this.categoryFilter() || row.categoryId === this.categoryFilter()) && (!this.search() || `${row.name} ${row.description}`.toLocaleLowerCase().includes(this.search().toLocaleLowerCase()))));
  private saveTimer?: ReturnType<typeof setTimeout>;
  private saving = false;
  private initialized = false;
  private lastObservedRows = '';

  constructor() { void this.initialize(); effect(() => { const changedRows = this.rows(); const serialized = JSON.stringify(changedRows); if (this.loaded() && serialized !== this.lastObservedRows && !this.saving) { this.lastObservedRows = serialized; this.queueSave(changedRows); } }); }

  protected selected(): DraftProduct | undefined { return this.rows().find((row) => row.id === this.selectedId()); }
  protected categoryName(id: string): string { return this.catalog.categories().find((category) => category.id === id)?.name ?? 'اختر تصنيفاً'; }
  protected parseIngredients(value: string): string[] { return value.split(',').map((item) => item.trim()).filter(Boolean); }
  protected patch<K extends keyof DraftProduct>(key: K, value: DraftProduct[K]): void {
    this.rows.update((rows) => rows.map((row) => row.id === this.selectedId() ? { ...row, [key]: value } : row));
  }
  protected add(): void {
    const categoryId = this.categoryFilter() || this.catalog.categories()[0]?.id || '';
    const row: DraftProduct = { id: `new:${crypto.randomUUID()}`, categoryId, name: '', price: 0, description: '', ingredients: [], featured: false, needsImage: true };
    this.rows.update((rows) => [...rows, row]); this.selectedId.set(row.id);
  }
  protected remove(): void {
    const row = this.selected(); if (!row || !window.confirm(`إزالة «${row.name || 'منتج جديد'}» من المسودة والتصدير؟ المنتج المباشر لن يتأثر.`)) return;
    this.rows.update((rows) => rows.filter((item) => item.id !== row.id)); this.selectedId.set('');
  }
  protected async exportWorkbook(): Promise<void> {
    try {
      const XLSX = await import('xlsx');
      const rows = [['LALUNA_PRODUCT_WORKBOOK_V1'], ['product_id', 'category_id', 'name', 'price_syp', 'description', 'ingredients', 'featured', 'needs_image'], ...this.rows().map((row) => [row.id, row.categoryId, row.name, row.price, row.description, row.ingredients.join('، '), row.featured, row.needsImage])];
      const sheet = XLSX.utils.aoa_to_sheet(rows); sheet['!cols'] = [{ hidden: true }, { wch: 22 }, { wch: 32 }, { wch: 14 }, { wch: 40 }, { wch: 40 }, { wch: 12 }, { wch: 14 }];
      const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, 'Products'); XLSX.writeFile(book, 'laluna-products-v1.xlsx');
    } catch (error) { this.status.set(error instanceof Error ? error.message : 'تعذر تصدير الملف.'); }
  }
  protected async refreshFromCatalog(): Promise<void> {
    await this.catalog.loadCatalog();
    const knownIds = new Set(this.rows().filter((row) => !row.id.startsWith('new:')).map((row) => row.id));
    const additions = this.catalog.products().filter((product) => !knownIds.has(product.id)).map((product) => this.fromProduct(product));
    if (!additions.length && !this.catalogChanged()) { this.status.set('الكتالوج محدّث؛ لا توجد منتجات جديدة للضم.'); return; }
    if (!window.confirm(`سيتم ضم ${additions.length} منتجاً جديداً من الكتالوج دون استبدال تعديلات المسودة الحالية. متابعة؟`)) return;
    this.rows.update((rows) => [...rows, ...additions]); this.basedOn.set(this.fingerprint()); this.catalogChanged.set(false);
    await this.saveNow();
  }
  protected async login(email: string, password: string): Promise<void> { try { await this.catalog.signIn(email, password); await this.initialize(); } catch (error) { this.status.set(error instanceof Error ? error.message : 'تعذر تسجيل الدخول.'); } }
  protected logout(): void { void this.catalog.signOut(); }
  private async initialize(): Promise<void> {
    if (this.initialized) return;
    try {
      await this.catalog.loadCatalog();
      const draft = await this.catalog.loadDraft();
      if (draft) { this.rows.set(draft.rows); this.version.set(draft.version); this.basedOn.set(draft.basedOn ?? ''); }
      else { this.rows.set(this.catalog.products().map((product) => this.fromProduct(product))); this.basedOn.set(this.fingerprint()); await this.saveNow(); }
      this.lastObservedRows = JSON.stringify(this.rows());
      this.initialized = true; this.loaded.set(true); this.catalogChanged.set(Boolean(draft?.basedOn && draft.basedOn !== this.fingerprint())); this.status.set(draft ? `محفوظة · الإصدار ${draft.version}${this.catalogChanged() ? ' · تغيّر الكتالوج منذ آخر تأسيس' : ''}` : 'تم إنشاء المسودة');
    } catch (error) { this.status.set(error instanceof Error ? error.message : 'تعذر تحميل المسودة.'); }
  }
  private fromProduct(product: import('../../models/product.model').CatalogProduct): DraftProduct { return { id: product.id, categoryId: product.categoryId ?? this.catalog.categories().find((item) => item.slug === product.categorySlug)?.id ?? '', name: product.name, price: product.price, description: product.description, ingredients: [...product.ingredients], featured: Boolean(product.featured), needsImage: !product.image }; }
  private fingerprint(): string { return this.catalog.products().map((product) => `${product.id}:${product.name}:${product.price}`).sort().join('|'); }
  private queueSave(rows: DraftProduct[]): void { clearTimeout(this.saveTimer); this.status.set('تغييرات غير محفوظة'); this.saveTimer = setTimeout(() => { void this.persist(rows); }, 800); }
  private async saveNow(): Promise<void> { await this.persist(this.rows()); }
  private async persist(rows: DraftProduct[]): Promise<void> {
    if (this.saving) return; this.saving = true; this.status.set('جارٍ الحفظ...');
    try { this.version.set(await this.catalog.saveDraft(rows, this.version(), this.basedOn())); this.status.set(`تم الحفظ · الإصدار ${this.version()}`); }
    catch (error) { this.status.set(error instanceof Error ? error.message : 'تعذر حفظ المسودة.'); }
    finally { this.saving = false; if (JSON.stringify(this.rows()) !== JSON.stringify(rows)) this.queueSave(this.rows()); }
  }
}
