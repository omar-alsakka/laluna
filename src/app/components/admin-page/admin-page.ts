import { Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogProduct } from '../../models/product.model';
import { AuditLog, CatalogDiscount, CatalogService, ProductInput } from '../../services/catalog.service';

@Component({
  selector: 'app-admin-page',
  imports: [FormsModule, DatePipe],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss'
})
export class AdminPage {
  private readonly priceHeaderNames = new Set(['اسم المنتج', 'المنتج', 'الصنف', 'صنف', 'اسم الصنف', 'product', 'product name', 'item', 'item name', 'name']);
  private readonly priceValueHeaders = new Set(['السعر', 'السعر الجديد', 'السعر ل.س', 'السعر (ل.س)', 'price', 'new price']);
  protected readonly catalog = inject(CatalogService);
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly form = signal<ProductInput>(this.emptyForm());
  protected readonly imagePreview = signal('');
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
  protected readonly priceImportRows = signal<Array<{ row: number; name: string; price: number; product?: CatalogProduct; issue?: string }>>([]);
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
      const { readSheet } = await import('read-excel-file/browser');
      const rows = await readSheet(file);
      const headerRowIndex = rows.findIndex((row) => row.some((cell) => this.priceHeaderNames.has(this.normalizePriceText(cell))) && row.some((cell) => this.priceValueHeaders.has(this.normalizePriceText(cell))));
      if (headerRowIndex < 0) throw new Error('لم أجد عموداً واضحاً لاسم المنتج. يجب أن يحتوي الملف على عمودي اسم المنتج والسعر.');

      const headerIndexes = rows[headerRowIndex].map((cell) => this.normalizePriceText(cell));
      let nameIndex = -1;
      for (let index = headerIndexes.length - 1; index >= 0; index--) {
        if (this.priceHeaderNames.has(headerIndexes[index])) { nameIndex = index; break; }
      }
      const priceIndex = headerIndexes.findIndex((header) => this.priceValueHeaders.has(header));
      if (nameIndex < 0 || priceIndex < 0) throw new Error('لم أجد عمودي اسم المنتج والسعر الجديد في نفس الصف.');

      const productByName = new Map<string, CatalogProduct[]>();
      for (const product of this.catalog.products()) {
        const key = this.normalizePriceText(product.name);
        productByName.set(key, [...(productByName.get(key) ?? []), product]);
      }

      const preview: Array<{ row: number; name: string; price: number; product?: CatalogProduct; issue?: string }> = [];
      rows.slice(headerRowIndex + 1).forEach((row, index) => {
        const name = String(row[nameIndex] ?? '').trim();
        const priceValue = row[priceIndex];
        if (!name && (priceValue === '' || priceValue == null)) return;
        const price = typeof priceValue === 'number' ? priceValue : Number(String(priceValue).replace(/[\s,،]/g, ''));
        const matches = productByName.get(this.normalizePriceText(name)) ?? [];
        const item = { row: headerRowIndex + index + 2, name, price };
        if (!name) { preview.push({ ...item, issue: 'اسم المنتج فارغ' }); return; }
        if (!Number.isFinite(price) || price < 0) { preview.push({ ...item, issue: 'السعر غير صالح' }); return; }
        if (matches.length > 1) { preview.push({ ...item, issue: 'الاسم يطابق أكثر من منتج' }); return; }
        if (!matches.length) { preview.push({ ...item, issue: 'المنتج غير موجود، سيتم تجاهله' }); return; }
        if (matches[0].price === price) { preview.push({ ...item, product: matches[0], issue: 'السعر مطابق حالياً' }); return; }
        preview.push({ ...item, product: matches[0] });
      });
      if (!preview.length) throw new Error('لم أجد صفوف منتجات تحت عناوين الأعمدة.');
      const seenProducts = new Set<string>();
      for (const row of preview) {
        if (!row.product) continue;
        if (seenProducts.has(row.product.id)) {
          row.issue = 'المنتج مكرر في الملف، سيتم تجاهل الصف';
          continue;
        }
        seenProducts.add(row.product.id);
      }
      this.priceImportRows.set(preview);
      this.message.set(`تمت معاينة ${preview.length} صفاً. راجعي المطابقة قبل حفظ الأسعار.`);
    } catch (error) {
      this.message.set(this.errorText(error));
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }

  protected async applyPriceImport(): Promise<void> {
    const updates = this.priceImportRows()
      .filter((row) => row.product && !row.issue)
      .map((row) => ({ productId: row.product!.id, price: row.price }));
    if (!updates.length) { this.message.set('لا توجد أسعار جديدة صالحة لتحديثها.'); return; }
    if (!window.confirm(`سيتم تحديث السعر فقط لـ ${updates.length} منتجاً في قاعدة البيانات. متابعة؟`)) return;
    this.busy.set(true);
    this.message.set('');
    try {
      await this.catalog.updatePrices(updates);
      this.priceImportRows.set([]);
      this.selectedCategoryId.set('');
      this.message.set(`تم تحديث أسعار ${updates.length} منتجاً فقط.`);
    } catch (error) {
      this.message.set(this.errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected priceImportUpdates(): number {
    return this.priceImportRows().filter((row) => row.product && !row.issue).length;
  }

  private normalizePriceText(value: unknown): string {
    return String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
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
    if (!form.name.trim() || !form.category_id || !form.image.trim() || !Number.isFinite(form.price) || form.price < 0) {
      this.message.set('Complete the name, category, image, and a valid price.'); return;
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
