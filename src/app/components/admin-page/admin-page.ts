import { Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogProduct } from '../../models/product.model';
import { AuditLog, CatalogDiscount, CatalogService, ProductInput } from '../../services/catalog.service';

interface BulkImageRow {
  id: string;
  fileName: string;
  previewUrl: string;
  webpDataUrl: string;
  productId: string;
  matchType: 'automatic' | 'manual' | 'unmatched';
  suggestions: Array<{ productId: string; score: number }>;
}

@Component({
  selector: 'app-admin-page',
  imports: [FormsModule, DatePipe],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss'
})
export class AdminPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly form = signal<ProductInput>(this.emptyForm());
  protected readonly imagePreview = signal('');
  protected readonly bulkImageRows = signal<BulkImageRow[]>([]);
  protected readonly bulkImagePanelOpen = signal(false);
  protected readonly bulkImagePreviewing = signal(false);
  protected readonly bulkImageSaving = signal(false);
  protected readonly bulkImageSavingCount = signal(0);
  protected readonly bulkImageChanges = computed(() => this.bulkImageRows().filter((row) => row.productId));
  protected readonly bulkImageUnmatched = computed(() => this.bulkImageRows().filter((row) => !row.productId).length);
  protected readonly darkMode = signal(this.readDarkMode());
  protected readonly selectedCategoryId = signal('');
  protected readonly categoryModalOpen = signal(false);
  protected readonly categoryForm = signal({ name: '', subtitle: '', description: '', image: '', parentId: '' });
  protected readonly categoryEditingId = signal<string | undefined>(undefined);
  protected readonly search = signal('');
  protected readonly productModalOpen = signal(false);
  protected readonly auditModalOpen = signal(false);
  protected readonly auditLogs = signal<AuditLog[]>([]);
  protected readonly activeTab = signal<'catalog' | 'discounts' | 'reorder'>('catalog');
  protected readonly discountTargetType = signal<'category' | 'product'>('category');
  protected readonly discountTargetIds = signal<string[]>([]);
  protected readonly discountPercentage = signal(0);
  protected readonly editingDiscount = signal<CatalogDiscount | null>(null);
  protected readonly discountSelectionIsEditing = signal(false);
  protected readonly discountSearch = signal('');
  protected readonly priceImportRows = signal<Array<{ row: number; id?: string; categoryId: string; name: string; price: number; description: string; ingredients: string[]; featured: boolean; action: 'create' | 'update' | 'unchanged' | 'error'; issue?: string; categoryCandidates?: string[]; productCandidates?: string[]; productMatchChosen?: boolean; hasDescription?: boolean; hasIngredients?: boolean; hasFeatured?: boolean }>>([]);
  protected readonly importSummary = computed(() => ({ creates: this.priceImportRows().filter((row) => row.action === 'create').length, updates: this.priceImportRows().filter((row) => row.action === 'update').length, unchanged: this.priceImportRows().filter((row) => row.action === 'unchanged').length, errors: this.priceImportRows().filter((row) => row.action === 'error').length }));
  protected readonly activeDiscounts = computed(() => this.catalog.discounts().filter((discount) => discount.active));
  protected readonly visibleProducts = computed(() => {
    const term = this.discountSearch().trim().toLocaleLowerCase();
    return this.catalog.products().filter((product) => !term || `${product.name} ${product.categoryName}`.toLocaleLowerCase().includes(term));
  });
  protected readonly filteredProducts = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.catalog.products().filter((product) => {
      const matchesCategory = Boolean(term) || !this.selectedCategoryId() || this.catalog.categoryRows().find((category) => category.id === this.selectedCategoryId())?.slug === product.categorySlug;
      const matchesSearch = !term || [product.name, product.categoryName, product.description, ...product.ingredients].some((value) => value.toLocaleLowerCase().includes(term));
      return matchesCategory && matchesSearch;
    });
  });
  protected readonly selectedCategory = computed(() => this.catalog.categoryRows().find((category) => category.id === this.selectedCategoryId()));
  protected readonly reorderCategoryId = signal('');
  protected readonly reorderCategories = computed(() => this.catalog.categoryRows());
  protected readonly reorderProducts = computed(() => this.catalog.productsForCategory(this.reorderCategoryId()));

  constructor() {
    effect(() => {
      try { localStorage.setItem('laluna-admin-dark-mode', String(this.darkMode())); } catch { /* Optional preference persistence. */ }
    });
    effect(() => {
      const session = this.catalog.session();
      if (session && this.catalog.isAdmin()) { void this.refresh(); this.catalog.startRealtime(); }
      else { this.catalog.stopRealtime(); this.catalog.products.set([]); this.catalog.categoryRows.set([]); }
    });
    effect(() => {
      const categories = this.catalog.categoryRows();
      if (!this.reorderCategoryId() && categories.length) this.reorderCategoryId.set(categories[0].slug);
    });
  }

  protected toggleDarkMode(): void { this.darkMode.update((enabled) => !enabled); }

  private readDarkMode(): boolean {
    try { return localStorage.getItem('laluna-admin-dark-mode') === 'true'; }
    catch { return false; }
  }

  ngOnDestroy(): void { this.catalog.stopRealtime(); }

  protected async login(email: string, password: string): Promise<void> {
    this.busy.set(true); this.message.set('');
    try { await this.catalog.signIn(email, password); if (!this.catalog.isAdmin()) { await this.catalog.signOut(); throw new Error('هذا البريد غير مصرح له بالدخول إلى لوحة الإدارة.'); } await this.refresh(); this.message.set('تم تسجيل الدخول.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected edit(product: CatalogProduct): void {
    const category = this.catalog.categoryRows().find((item) => item.slug === product.categorySlug);
    this.form.set({ id: product.id, category_id: category?.id ?? '', name: product.name, price: product.price, image: product.image,
      description: product.description, ingredients: [...product.ingredients], featured: Boolean(product.featured) });
    this.imagePreview.set(product.image);
    this.productModalOpen.set(true);
  }

  protected addProduct(): void { this.resetForm(); this.productModalOpen.set(true); }
  protected addCategory(): void { this.categoryEditingId.set(undefined); this.categoryForm.set({ name: '', subtitle: '', description: '', image: '', parentId: '' }); this.categoryModalOpen.set(true); }
  protected editCategory(category: import('../../services/catalog.service').CatalogCategory): void { this.categoryEditingId.set(category.id); this.categoryForm.set({ name: category.name, subtitle: category.subtitle, description: category.description, image: category.image, parentId: category.parentId ?? '' }); this.categoryModalOpen.set(true); }
  protected async uploadCategoryImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { this.message.set('اختر ملف صورة صالحاً.'); input.value = ''; return; }
    this.busy.set(true);
    try {
      const image = await this.catalog.uploadImage(file);
      this.updateCategory('image', image);
      this.message.set('تم ضغط صورة التصنيف وتجهيزها.');
    } catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); input.value = ''; }
  }
  protected updateCategory<K extends keyof ReturnType<typeof this.categoryForm>>(key: K, value: ReturnType<typeof this.categoryForm>[K]): void { this.categoryForm.update((form) => ({ ...form, [key]: value })); }
  protected async submitCategory(): Promise<void> {
    const saved = await this.saveCategory(this.categoryForm().name, this.categoryForm().subtitle, this.categoryForm().description, this.categoryForm().image, this.categoryEditingId(), this.categoryForm().parentId);
    if (saved) this.categoryModalOpen.set(false);
  }
  protected closeProductModal(): void { this.productModalOpen.set(false); this.resetForm(); }
  protected categoryCount(categoryId: string): number { return this.catalog.products().filter((product) => product.categorySlug === this.catalog.categoryRows().find((row) => row.id === categoryId)?.slug).length; }
  protected showCategory(categoryId: string): void { this.selectedCategoryId.set(categoryId); this.search.set(''); }
  protected showAllProducts(): void { this.selectedCategoryId.set(''); }

  protected async openAudit(): Promise<void> {
    try { this.auditLogs.set(await this.catalog.loadAuditLogs()); this.auditModalOpen.set(true); }
    catch (error) { this.message.set(this.errorText(error)); }
  }

  protected async setTab(tab: 'catalog' | 'discounts' | 'reorder'): Promise<void> {
    this.activeTab.set(tab);
    if (tab === 'discounts') await this.catalog.loadDiscounts();
    if (tab === 'catalog') { this.selectedCategoryId.set(''); this.search.set(''); this.clearDiscountEdit(); }
  }

  protected async moveCategory(index: number, direction: -1 | 1): Promise<void> {
    const categories = [...this.reorderCategories()];
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    [categories[index], categories[target]] = [categories[target], categories[index]];
    this.busy.set(true); this.message.set('');
    try { await this.catalog.reorderCategories(categories.map((category) => category.id)); this.message.set('تم حفظ ترتيب التصنيفات.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async moveProduct(index: number, direction: -1 | 1): Promise<void> {
    const products = [...this.reorderProducts()];
    const target = index + direction;
    if (target < 0 || target >= products.length) return;
    [products[index], products[target]] = [products[target], products[index]];
    this.busy.set(true); this.message.set('');
    try { await this.catalog.reorderProducts(products.map((product) => product.id)); this.message.set('تم حفظ ترتيب المنتجات.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async previewPriceImport(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.busy.set(true);
    this.message.set('');
    this.priceImportRows.set([]);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('حجم ملف Excel يجب ألا يتجاوز 5 ميغابايت.');
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
      if (!rows.length || rows.length > 10002) throw new Error('الملف فارغ أو يحتوي على أكثر من 10,000 صف.');
      const standardTemplate = rows[0]?.[0] === 'LALUNA_PRODUCT_WORKBOOK_V1';
      const headerIndex = standardTemplate ? 1 : rows.findIndex((row) => row.some((cell) => this.importHeaderKey(cell) === 'name') && row.some((cell) => this.importHeaderKey(cell) === 'price'));
      if (headerIndex < 0) throw new Error('لم أجد صف العناوين. يجب أن يحتوي الملف على عمود لاسم المنتج وعمود للسعر.');
      const headers = rows[headerIndex].map((cell) => this.importHeaderKey(cell));
      const at = (cells: unknown[], key: string): unknown => cells[headers.indexOf(key)];
      const products = new Map(this.catalog.products().map((product) => [product.id, product]));
      const categories = this.catalog.categoryRows();
      const keys = new Set<string>();
      const preview = rows.slice(headerIndex + 1).flatMap((cells, index) => {
        if (cells.every((cell) => cell === '' || cell == null)) return [];
        const suppliedId = String(at(cells, 'id') ?? '').trim();
        const name = String(at(cells, 'name') ?? '').trim();
        const priceValue = at(cells, 'price');
        const price = typeof priceValue === 'number' ? priceValue : Number(String(priceValue ?? '').replace(/[\s,،]/g, ''));
        const categoryValue = String(at(cells, 'categoryId') ?? at(cells, 'category') ?? '').trim();
        const description = headers.includes('description') ? String(at(cells, 'description') ?? '') : '';
        const ingredientsValue = at(cells, 'ingredients');
        const ingredients = headers.includes('ingredients') ? (Array.isArray(ingredientsValue) ? ingredientsValue.map(String) : String(ingredientsValue ?? '').split(/[،,]/).map((part) => part.trim()).filter(Boolean)) : [];
        const featuredValue = at(cells, 'featured');
        const featured = headers.includes('featured') ? featuredValue === true || featuredValue === 1 || ['true', 'yes', 'نعم'].includes(String(featuredValue).toLowerCase()) : false;
        let issue = '';
        const currentById = suppliedId ? products.get(suppliedId) : undefined;
        let category = categories.find((item) => item.id === categoryValue || this.normalizeImportText(item.name) === this.normalizeImportText(categoryValue) || this.normalizeImportText(item.slug) === this.normalizeImportText(categoryValue));
        const categoryCandidates = !category && categoryValue
          ? categories.filter((item) => this.similarityRatio(this.normalizeImportText(categoryValue), this.normalizeImportText(item.name)) >= 0.45 || this.similarityRatio(this.normalizeImportText(categoryValue), this.normalizeImportText(item.slug)) >= 0.45).map((item) => item.id)
          : [];
        if (!category && !categoryValue && currentById) category = categories.find((item) => item.id === currentById.categoryId || item.slug === currentById.categorySlug);
        if (!category && !categoryValue && name) {
          const matchingCategories = categories.filter((item) => this.catalog.products().some((product) => product.categorySlug === item.slug && this.normalizeImportText(product.name) === this.normalizeImportText(name)));
          if (matchingCategories.length === 1) category = matchingCategories[0];
          else if (!matchingCategories.length && categories.length === 1) category = categories[0];
        }
        const categoryId = category?.id ?? '';
        const id = suppliedId || undefined;
        const key = id ?? `${categoryId}:${this.normalizeImportText(name)}`;
        if (keys.has(key)) issue = 'المنتج مكرر داخل الملف';
        keys.add(key);
        const matchesByName = name && category ? this.catalog.products().filter((product) => product.categorySlug === category!.slug && this.normalizeImportText(product.name) === this.normalizeImportText(name)) : [];
        const productCandidates = name && category && matchesByName.length === 0
          ? this.catalog.products().filter((product) => product.categorySlug === category!.slug && this.similarityRatio(this.normalizeImportText(product.name), this.normalizeImportText(name)) >= 0.65).map((product) => product.id)
          : [];
        const current = currentById ?? (matchesByName.length === 1 ? matchesByName[0] : undefined);
        const resolvedDescription = headers.includes('description') ? description : current?.description ?? '';
        const resolvedIngredients = headers.includes('ingredients') ? ingredients : current?.ingredients ?? [];
        const resolvedFeatured = headers.includes('featured') ? featured : Boolean(current?.featured);
        if (!issue && id?.startsWith('new:') && !/^new:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) issue = 'مفتاح المنتج الجديد غير صالح';
        if (!issue && id && !id.startsWith('new:') && !currentById) issue = 'معرّف المنتج غير موجود في الكتالوج';
        if (!issue && matchesByName.length > 1) issue = 'يوجد أكثر من منتج بهذا الاسم والتصنيف؛ أضيفي معرّف المنتج للصف.';
        if (!issue && !category) issue = categoryValue ? `التصنيف غير معروف: ${categoryValue}` : 'التصنيف مطلوب؛ أضيفي عمود التصنيف أو معرّف التصنيف.';
        if (!issue && (!name || name.length > 200)) issue = 'الاسم مطلوب ويجب ألا يتجاوز 200 حرف';
        if (!issue && (!Number.isFinite(price) || price < 0)) issue = 'السعر يجب أن يكون رقماً غير سالب';
        if (!issue && (description.length > 4000 || ingredients.some((item) => item.length > 200))) issue = 'الوصف أو أحد المكونات أطول من الحد المسموح';
        const isNew = !current;
        const productId = current?.id ?? id;
        const resolvedCategoryId = categoryId || current?.categoryId || '';
        const same = current && current.name === name && current.price === price && current.categoryId === resolvedCategoryId && current.description === resolvedDescription && current.featured === resolvedFeatured && JSON.stringify(current.ingredients) === JSON.stringify(resolvedIngredients);
        const productIssue = !issue && productCandidates.length ? 'هل تقصدين أحد المنتجات الموجودة؟ اختاريه للتحديث أو اختاري منتج جديد.' : issue;
        return [{ row: index + headerIndex + 2, id: productId, categoryId: resolvedCategoryId, name, price, description: resolvedDescription, ingredients: resolvedIngredients, featured: resolvedFeatured, action: productIssue ? 'error' as const : same ? 'unchanged' as const : isNew ? 'create' as const : 'update' as const, issue: productIssue || undefined, categoryCandidates, productCandidates, productMatchChosen: Boolean(currentById || matchesByName.length), hasDescription: headers.includes('description'), hasIngredients: headers.includes('ingredients'), hasFeatured: headers.includes('featured') }];
      });
      if (!preview.length) throw new Error('لم أجد صفوف منتجات في ورقة العمل.');
      this.priceImportRows.set(preview);
      const errors = preview.filter((row) => row.action === 'error').length;
      this.message.set(errors
        ? `تمت معاينة ${preview.length} صفاً؛ ${errors} صفوف فيها أخطاء. يمكن تطبيق الصفوف الصالحة فقط، ولن تُحفظ الصفوف الخاطئة.`
        : `تمت معاينة ${preview.length} صفاً. الصور الحالية محفوظة، ويمكن رفع الصور لاحقاً من محرر المنتج.`);
    } catch (error) {
      this.message.set(this.errorText(error));
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }

  protected async applyPriceImport(): Promise<void> {
    const rows = this.priceImportRows().filter((row) => row.action === 'create' || row.action === 'update');
    if (!rows.length) { this.message.set('لا توجد إضافات أو تعديلات صالحة للتطبيق.'); return; }
    const errors = this.priceImportRows().filter((row) => row.action === 'error').length;
    if (!window.confirm(`سيتم إنشاء ${rows.filter((row) => row.action === 'create').length} وتحديث ${rows.filter((row) => row.action === 'update').length} منتجات. ${errors ? `سيتم تخطي ${errors} صفوف فيها أخطاء.` : ''} المنتجات الغائبة لن تُحذف. متابعة؟`)) return;
    this.busy.set(true);
    this.message.set('');
    try {
      await this.catalog.applyProductImport(rows.map(({ id, categoryId, name, price, description, ingredients, featured }) => ({ id, categoryId, name, price, description, ingredients, featured })), { fileName: 'laluna-products-v1.xlsx', schemaVersion: 1 });
      this.priceImportRows.set([]);
      this.selectedCategoryId.set('');
      this.message.set(`تم تطبيق ${rows.length} إضافة وتعديل بنجاح.${errors ? ` تم تخطي ${errors} صفوف فيها أخطاء؛ راجعي حالة كل صف في المعاينة.` : ''}`);
    } catch (error) {
      this.message.set(this.errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected setImportCategory(rowNumber: number, categoryId: string): void {
    const category = this.catalog.categoryRows().find((item) => item.id === categoryId);
    if (!category) return;
    this.priceImportRows.update((rows) => rows.map((row) => {
      if (row.row !== rowNumber || row.action !== 'error' || !row.issue?.includes('التصنيف')) return row;
      const matches = this.catalog.products().filter((product) => product.categorySlug === category.slug && this.normalizeImportText(product.name) === this.normalizeImportText(row.name));
      if (matches.length > 1) return { ...row, categoryId, issue: 'يوجد أكثر من منتج بهذا الاسم والتصنيف؛ أضيفي معرّف المنتج للصف.' };
      const current = matches[0];
      const candidates = current ? [] : this.catalog.products().filter((product) => product.categorySlug === category.slug && this.similarityRatio(this.normalizeImportText(product.name), this.normalizeImportText(row.name)) >= 0.65).map((product) => product.id);
      const same = current && current.name === row.name && current.price === row.price && current.categoryId === category.id && current.description === row.description && current.featured === row.featured && JSON.stringify(current.ingredients) === JSON.stringify(row.ingredients);
      return { ...row, id: current?.id, categoryId, categoryCandidates: [], productCandidates: candidates, productMatchChosen: Boolean(current), action: candidates.length ? 'error' as const : same ? 'unchanged' as const : current ? 'update' as const : 'create' as const, issue: candidates.length ? 'هل تقصدين أحد المنتجات الموجودة؟ اختاريه للتحديث أو اختاري منتج جديد.' : undefined };
    }));
    this.message.set(`تم اختيار تصنيف «${category.name}». راجعي حالة الصف ثم طبّقي المنتجات الصالحة.`);
  }

  protected setImportProductMatch(rowNumber: number, productId: string): void {
    this.priceImportRows.update((rows) => rows.map((row) => {
      if (row.row !== rowNumber) return row;
      if (!productId || productId === 'new') {
        const category = this.catalog.categoryRows().find((item) => item.id === row.categoryId);
        if (!category) return row;
        return { ...row, id: undefined, productMatchChosen: true, action: 'create' as const, issue: undefined };
      }
      const product = this.catalog.products().find((item) => item.id === productId);
      if (!product) return row;
      const description = row.hasDescription ? row.description : product.description;
      const ingredients = row.hasIngredients ? row.ingredients : product.ingredients;
      const featured = row.hasFeatured ? row.featured : Boolean(product.featured);
      const same = product.name === row.name && product.price === row.price && product.categoryId === row.categoryId && product.description === description && Boolean(product.featured) === featured && JSON.stringify(product.ingredients) === JSON.stringify(ingredients);
      return { ...row, id: product.id, description, ingredients, featured, productMatchChosen: true, action: same ? 'unchanged' as const : 'update' as const, issue: undefined };
    }));
    this.message.set('تم تحديث اختيار مطابقة المنتج. راجعي الصفوف ثم طبّقي المنتجات الصالحة.');
  }

  protected priceImportUpdates(): number {
    return this.priceImportRows().filter((row) => row.action === 'create' || row.action === 'update').length;
  }
  protected importCategoryName(id: string): string { return this.catalog.categoryRows().find((category) => category.id === id)?.name ?? id; }

  private normalizeImportText(value: string): string { return value.normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  private importHeaderKey(value: unknown): string {
    const key = this.normalizeImportText(String(value ?? '')).replace(/[_-]+/g, ' ').replace(/[()]/g, '').replace(/\s+/g, ' ');
    if (['id', 'product id', 'product_id', 'معرف المنتج', 'معرّف المنتج', 'كود المنتج'].includes(key)) return 'id';
    if (['category id', 'category_id', 'categoryid', 'معرف التصنيف', 'كود التصنيف'].includes(key)) return 'categoryId';
    if (['category', 'category name', 'التصنيف', 'تصنيف', 'نوع', 'القسم', 'الفئة'].includes(key)) return 'category';
    if (['name', 'product', 'product name', 'item', 'اسم المنتج', 'المنتج', 'الصنف', 'اسم الصنف'].includes(key)) return 'name';
    if (['price', 'price syp', 'new price', 'السعر', 'السعر الجديد', 'السعر ل س'].includes(key)) return 'price';
    if (['description', 'الوصف'].includes(key)) return 'description';
    if (['ingredients', 'المكونات'].includes(key)) return 'ingredients';
    if (['featured', 'مميز', 'منتج مميز'].includes(key)) return 'featured';
    return key;
  }

  protected async previewBulkImages(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (!files.length) return;
    this.bulkImagePanelOpen.set(true);
    this.clearBulkImageRowsOnly();
    if (files.length > 50) { this.message.set('يمكن معاينة 50 صورة كحد أقصى في الدفعة الواحدة.'); input.value = ''; return; }
    const invalid = files.find((file) => !file.type.startsWith('image/') || file.size > 20 * 1024 * 1024);
    if (invalid) { this.message.set(`الملف «${invalid.name}» ليس صورة صالحة أو يتجاوز 20 ميغابايت.`); input.value = ''; return; }

    this.bulkImagePreviewing.set(true);
    this.busy.set(true);
    this.message.set('جارٍ ضغط الصور ومطابقة أسمائها مع المنتجات...');
    const rows: BulkImageRow[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const webpDataUrl = await this.catalog.uploadImageAsWebp(file);
        const stem = file.name.replace(/\.[^.]+$/, '');
        const normalizedStem = this.normalizeImageMatch(stem);
        const matches = this.catalog.products().filter((product) =>
          this.normalizeImageMatch(product.id) === normalizedStem
          || this.normalizeImageMatch(product.name) === normalizedStem
        );
        const match = matches.length === 1 ? matches[0] : undefined;
        const suggestions = match ? [] : this.catalog.products()
          .map((product) => ({ productId: product.id, score: this.imageMatchScore(normalizedStem, this.normalizeImageMatch(product.name), this.normalizeImageMatch(product.id)) }))
          .filter((candidate) => candidate.score >= 0.3)
          .sort((a, b) => b.score - a.score)
          .slice(0, 5);
        rows.push({
          id: `${Date.now()}-${index}-${file.name}`,
          fileName: file.name,
          previewUrl: webpDataUrl,
          webpDataUrl,
          productId: match?.id ?? '',
          matchType: match ? 'automatic' : 'unmatched',
          suggestions
        });
      }
      this.bulkImageRows.set(rows);
      const matched = rows.filter((row) => row.productId).length;
      this.message.set(`اكتملت المعاينة: ${matched} صورة مطابقة تلقائياً، و${rows.length - matched} تحتاج اختيار المنتج يدوياً.`);
    } catch (error) {
      this.message.set(this.errorText(error));
      for (const row of rows) this.releaseBulkImageRow(row);
    } finally {
      this.bulkImagePreviewing.set(false);
      this.busy.set(false);
      input.value = '';
    }
  }

  protected setBulkImageMatch(rowId: string, productId: string): void {
    this.bulkImageRows.update((rows) => {
      if (productId && rows.some((row) => row.id !== rowId && row.productId === productId)) {
        this.message.set('هذا المنتج مرتبط بصورة أخرى في المعاينة. أزيلي التطابق السابق أولاً.');
        return rows;
      }
      this.message.set('');
      return rows.map((row) => row.id === rowId
        ? { ...row, productId, matchType: productId ? 'manual' : 'unmatched' }
        : row);
    });
  }

  protected removeBulkImage(rowId: string): void {
    const row = this.bulkImageRows().find((item) => item.id === rowId);
    if (!row) return;
    this.releaseBulkImageRow(row);
    this.bulkImageRows.update((rows) => rows.filter((item) => item.id !== rowId));
  }

  protected bulkImageMatchStatus(row: BulkImageRow): string {
    if (!row.productId) return row.suggestions.length
      ? `اقتراحات قريبة (${row.suggestions.length}) · اختاري لتأكيد الربط`
      : 'غير مطابق · اختاري المنتج يدوياً';
    const product = this.catalog.products().find((item) => item.id === row.productId);
    return `${row.matchType === 'automatic' ? 'مطابقة تلقائية' : 'اختيار يدوي'}: ${product?.name ?? 'منتج غير موجود'}`;
  }

  protected clearBulkImagePreview(): void {
    for (const row of this.bulkImageRows()) this.releaseBulkImageRow(row);
    this.bulkImageRows.set([]);
    this.bulkImagePanelOpen.set(false);
    this.message.set('');
  }

  protected async applyBulkImages(): Promise<void> {
    const rows = this.bulkImageRows();
    if (!rows.length) return;
    const selected = rows.filter((row) => row.productId);
    if (!selected.length) { this.message.set('اختاري منتجاً واحداً على الأقل قبل الحفظ.'); return; }
    if (new Set(selected.map((row) => row.productId)).size !== selected.length) {
      this.message.set('لا يمكن ربط أكثر من صورة بالمنتج نفسه. غيّري الاختيارات المكررة أولاً.');
      return;
    }
    const missingProducts = selected.filter((row) => !this.catalog.products().some((product) => product.id === row.productId));
    if (missingProducts.length) { this.message.set('تغير الكتالوج أثناء المعاينة. حدّثي الصفحة وأعيدي اختيار المنتجات.'); return; }
    if (!window.confirm(`سيتم تحديث صور ${selected.length} منتجاً، وتسجيل كل تحديث في سجل التدقيق. متابعة؟`)) return;

    this.bulkImageSaving.set(true);
    this.busy.set(true);
    this.bulkImageSavingCount.set(0);
    this.message.set('جارٍ حفظ الصور وتسجيل التعديلات...');
    try {
      await this.catalog.updateProductImages(selected.map((row) => ({
        productId: row.productId,
        image: row.webpDataUrl,
        fileName: row.fileName
      })), (completed) => this.bulkImageSavingCount.set(completed));
      this.bulkImageSavingCount.set(selected.length);
      this.message.set(`تم تحديث صور ${selected.length} منتجاً بنجاح: ${selected.map((row) => row.fileName).join('، ')}`);
      this.clearBulkImageRowsOnly();
    } catch (error) {
      const completed = this.bulkImageSavingCount();
      this.message.set(completed
        ? `تم حفظ ${completed} صورة قبل تعذر إكمال بقية الدفعة. ${this.errorText(error)}`
        : this.errorText(error));
    } finally {
      this.bulkImageSaving.set(false);
      this.busy.set(false);
    }
  }

  private normalizeImageMatch(value: string): string {
    return value.toLocaleLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  private imageMatchScore(fileName: string, productName: string, productId: string): number {
    if (!fileName) return 0;
    if (fileName === productName || fileName === productId) return 1;
    if (productName.includes(fileName) || fileName.includes(productName)) return 0.9;
    if (productId && (fileName.includes(productId) || productId.includes(fileName))) return 0.86;
    const fileTokens = this.matchTokens(fileName);
    const nameTokens = this.matchTokens(productName);
    const sharedTokens = fileTokens.filter((token) => nameTokens.includes(token)).length;
    const tokenScore = sharedTokens / Math.max(fileTokens.length, nameTokens.length, 1);
    const editScore = this.similarityRatio(fileName, productName);
    return Math.max(tokenScore, editScore * 0.82);
  }

  private matchTokens(value: string): string[] {
    return value.split(/\s+/).filter((token) => token.length > 1);
  }

  private similarityRatio(left: string, right: string): number {
    const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 1; i <= left.length; i++) {
      let diagonal = previous[0];
      previous[0] = i;
      for (let j = 1; j <= right.length; j++) {
        const above = previous[j];
        previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + Number(left[i - 1] !== right[j - 1]));
        diagonal = above;
      }
    }
    return 1 - previous[right.length] / Math.max(left.length, right.length, 1);
  }

  private clearBulkImageRowsOnly(): void {
    for (const row of this.bulkImageRows()) this.releaseBulkImageRow(row);
    this.bulkImageRows.set([]);
  }

  private releaseBulkImageRow(row: BulkImageRow): void {
    if (row.previewUrl.startsWith('blob:')) URL.revokeObjectURL(row.previewUrl);
  }

  protected async setDiscountTargetType(type: 'category' | 'product'): Promise<void> {
    this.discountTargetType.set(type);
    this.discountTargetIds.set([]);
    this.discountSelectionIsEditing.set(false);
    this.editingDiscount.set(null);
  }

  protected async saveCategory(name: string, subtitle: string, description: string, image: string, id?: string, parentId?: string): Promise<boolean> {
    if (!name.trim() || !subtitle.trim() || !image.trim()) { this.message.set('أدخل اسم التصنيف والعنوان واختر صورة.'); return false; }
    if (parentId === id) { this.message.set('لا يمكن جعل التصنيف تصنيفاً فرعياً لنفسه.'); return false; }
    this.busy.set(true);
    try { await this.catalog.saveCategory({ id, name: name.trim(), subtitle: subtitle.trim(), description, image, parentId }); await this.refresh(); this.message.set('تم حفظ التصنيف وتسجيل الحركة.'); return true; }
    catch (error) { this.message.set(this.errorText(error)); return false; }
    finally { this.busy.set(false); }
  }

  protected showDiscountForm(): void { this.clearDiscountEdit(); }

  protected async reloadAudit(): Promise<void> { try { this.auditLogs.set(await this.catalog.loadAuditLogs()); } catch (error) { this.message.set(this.errorText(error)); } }

  protected toggleDiscountTarget(id: string, checked: boolean): void {
    this.discountTargetIds.update((ids) => checked ? [...new Set([...ids, id])] : ids.filter((item) => item !== id));
  }

  protected isDiscountTargetSelected(id: string): boolean { return this.discountTargetIds().includes(id); }

  protected async saveDiscount(): Promise<void> {
    if (!this.discountTargetIds().length || this.discountPercentage() <= 0 || this.discountPercentage() >= 100) {
      this.message.set('اختر هدفاً واحداً على الأقل وأدخل نسبة بين 1 و99%.');
      return;
    }
    this.busy.set(true); this.message.set('');
    try {
      const input = { targetType: this.discountTargetType(), targetIds: this.discountTargetIds(), percentage: this.discountPercentage() };
      const selectedExisting = this.discountSelectionIsEditing()
        ? this.editingDiscount()
        : this.catalog.discounts().find((item) => item.active && item.targetType === input.targetType && item.targetIds.slice().sort().join('|') === input.targetIds.slice().sort().join('|'));
      if (selectedExisting) await this.catalog.replaceDiscount(selectedExisting, input);
      else await this.catalog.saveDiscount(input);
      this.discountTargetIds.set([]); this.discountPercentage.set(0); this.editingDiscount.set(null); this.discountSelectionIsEditing.set(false); this.message.set('تم حفظ الخصم وتسجيل الحركة.');
    } catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async cancelDiscount(discount: CatalogDiscount): Promise<void> {
    this.busy.set(true);
    try { await this.catalog.cancelDiscount(discount); this.message.set('تم إلغاء الخصم وتسجيل الحركة.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected discountTargetLabel(discount: CatalogDiscount): string {
    return discount.targetIds.map((id) => discount.targetType === 'category'
      ? this.catalog.categoryRows().find((item) => item.slug === id)?.name ?? id
      : this.catalog.products().find((item) => item.id === id)?.name ?? id).join('، ');
  }

  protected startEditDiscount(discount: CatalogDiscount): void {
    this.discountTargetType.set(discount.targetType);
    this.discountTargetIds.set([...discount.targetIds]);
    this.discountPercentage.set(discount.percentage);
    this.editingDiscount.set(discount);
    this.discountSelectionIsEditing.set(true);
    this.activeTab.set('discounts');
  }

  protected backToCatalog(): void {
    this.selectedCategoryId.set('');
    this.search.set('');
  }

  protected discountActionLabel(action: string): string {
    if (action === 'create') return 'إضافة';
    if (action === 'delete') return 'حذف';
    return 'تعديل';
  }

  protected clearDiscountEdit(): void { this.discountTargetIds.set([]); this.discountPercentage.set(0); this.editingDiscount.set(null); this.discountSelectionIsEditing.set(false); }

  protected update<K extends keyof ProductInput>(key: K, value: ProductInput[K]): void {
    this.form.update((form) => ({ ...form, [key]: value }));
    if (key === 'image') this.imagePreview.set(this.catalog.imageUrl(String(value)));
  }

  protected updateIngredients(value: string): void {
    this.update('ingredients', value.split(',').map((item) => item.trim()).filter(Boolean));
  }

  protected async save(): Promise<void> {
    const form = this.form();
    if (!form.name.trim() || !form.category_id || !Number.isFinite(form.price) || form.price < 0) {
      this.message.set('أدخلي الاسم والتصنيف وسعراً صالحاً. الصورة اختيارية ويمكن إضافتها لاحقاً.'); return;
    }
    this.busy.set(true); this.message.set('');
    try { await this.catalog.saveProduct({ ...form, name: form.name.trim(), image: this.catalog.imageUrl(form.image) }); await this.refresh(); this.closeProductModal(); this.message.set('تم حفظ المنتج وتسجيل الحركة.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { this.message.set('اختر ملف صورة صالحاً.'); input.value = ''; return; }
    if (file.size > 20 * 1024 * 1024) { this.message.set('حجم الصورة يجب ألا يتجاوز 20 ميغابايت.'); input.value = ''; return; }
    const previewUrl = URL.createObjectURL(file);
    const previousPreview = this.imagePreview();
    if (previousPreview.startsWith('blob:')) URL.revokeObjectURL(previousPreview);
    this.imagePreview.set(previewUrl);
    this.busy.set(true); this.message.set('');
    try {
      const dataUrl = await this.catalog.uploadImage(file);
      this.update('image', dataUrl);
      URL.revokeObjectURL(previewUrl);
      this.imagePreview.set(dataUrl);
      this.message.set('تم ضغط الصورة وتجهيزها للحفظ مع المنتج.');
    }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); input.value = ''; }
  }

  protected async remove(product: CatalogProduct): Promise<void> {
    if (!window.confirm(`حذف المنتج «${product.name}»؟ لا يمكن التراجع عن ذلك.`)) return;
    this.busy.set(true); this.message.set('');
    try { await this.catalog.deleteProduct(product.id); await this.refresh(); this.message.set('تم حذف المنتج وتسجيل الحركة.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async removeCategory(category: import('../../services/catalog.service').CatalogCategory): Promise<void> {
    if (!window.confirm(`حذف التصنيف «${category.name}»؟ لا يمكن التراجع عن ذلك.`)) return;
    this.busy.set(true); this.message.set('');
    try { await this.catalog.deleteCategory(category.id); this.categoryModalOpen.set(false); this.selectedCategoryId.set(''); await this.refresh(); this.message.set('تم حذف التصنيف وتسجيل الحركة.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async removeEditedProduct(): Promise<void> {
    const product = this.catalog.products().find((item) => item.id === this.form().id);
    if (!product) return;
    if (!window.confirm(`حذف المنتج «${product.name}»؟ لا يمكن التراجع عن ذلك.`)) return;
    this.busy.set(true); this.message.set('');
    try { await this.catalog.deleteProduct(product.id); await this.refresh(); this.closeProductModal(); this.message.set('تم حذف المنتج وتسجيل الحركة.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected async removeEditedCategory(): Promise<void> {
    const category = this.catalog.categoryRows().find((item) => item.id === this.categoryEditingId());
    if (category) await this.removeCategory(category);
  }

  protected async logout(): Promise<void> {
    try { await this.catalog.signOut(); this.catalog.products.set([]); this.catalog.categoryRows.set([]); this.message.set('Signed out.'); }
    catch (error) { this.message.set(this.errorText(error)); }
  }

  protected resetForm(): void {
    const preview = this.imagePreview();
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview);
    this.form.set(this.emptyForm());
    this.imagePreview.set('');
  }

  protected useImageUrl(value: string): void { this.update('image', value); }
  protected auditAction(action: AuditLog['action']): string { return action === 'create' ? 'إضافة' : action === 'update' ? 'تعديل' : action === 'discount' ? 'خصم' : 'حذف'; }

  private async refresh(): Promise<void> {
    try { await this.catalog.loadAdminData(); await this.catalog.loadAuditLogs(); }
    catch (error) { this.message.set(this.errorText(error)); }
  }

  private emptyForm(): ProductInput { return { category_id: '', name: '', price: 0, image: '', description: '', ingredients: [], featured: false }; }
  private errorText(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }
}
