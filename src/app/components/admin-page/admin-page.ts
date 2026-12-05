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
  protected readonly activeTab = signal<'catalog' | 'discounts'>('catalog');
  protected readonly discountTargetType = signal<'category' | 'product'>('category');
  protected readonly discountTargetIds = signal<string[]>([]);
  protected readonly discountPercentage = signal(0);
  protected readonly editingDiscount = signal<CatalogDiscount | null>(null);
  protected readonly discountSelectionIsEditing = signal(false);
  protected readonly discountSearch = signal('');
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

  constructor() {
    effect(() => {
      try { localStorage.setItem('laluna-admin-dark-mode', String(this.darkMode())); } catch { /* Optional preference persistence. */ }
    });
    effect(() => {
      const session = this.catalog.session();
      if (session && this.catalog.isAdmin()) { void this.refresh(); this.catalog.startRealtime(); }
      else { this.catalog.stopRealtime(); this.catalog.products.set([]); this.catalog.categoryRows.set([]); }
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

  protected async setTab(tab: 'catalog' | 'discounts'): Promise<void> {
    this.activeTab.set(tab);
    if (tab === 'discounts') await this.catalog.loadDiscounts();
    if (tab === 'catalog') { this.selectedCategoryId.set(''); this.search.set(''); this.clearDiscountEdit(); }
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
