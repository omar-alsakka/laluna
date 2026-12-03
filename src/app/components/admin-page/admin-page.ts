import { Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogProduct } from '../../models/product.model';
import { AuditLog, CatalogService, ProductInput } from '../../services/catalog.service';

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
  protected readonly selectedCategoryId = signal('');
  protected readonly search = signal('');
  protected readonly productModalOpen = signal(false);
  protected readonly auditModalOpen = signal(false);
  protected readonly auditLogs = signal<AuditLog[]>([]);
  protected readonly filteredProducts = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.catalog.products().filter((product) => {
      const matchesCategory = Boolean(term) || !this.selectedCategoryId() || this.catalog.categoryRows().find((category) => category.$id === this.selectedCategoryId())?.slug === product.categorySlug;
      const matchesSearch = !term || [product.name, product.categoryName, product.description, ...product.ingredients].some((value) => value.toLocaleLowerCase().includes(term));
      return matchesCategory && matchesSearch;
    });
  });
  protected readonly selectedCategory = computed(() => this.catalog.categoryRows().find((category) => category.$id === this.selectedCategoryId()));

  constructor() {
    effect(() => {
      const session = this.catalog.session();
      if (session) { void this.refresh(); this.catalog.startRealtime(); }
      else { this.catalog.stopRealtime(); this.catalog.products.set([]); this.catalog.categoryRows.set([]); }
    });
  }

  ngOnDestroy(): void { this.catalog.stopRealtime(); }

  protected async login(email: string, password: string): Promise<void> {
    this.busy.set(true); this.message.set('');
    try { await this.catalog.signIn(email, password); await this.refresh(); this.message.set('تم تسجيل الدخول.'); }
    catch (error) { this.message.set(this.errorText(error)); }
    finally { this.busy.set(false); }
  }

  protected edit(product: CatalogProduct): void {
    const category = this.catalog.categoryRows().find((item) => item.slug === product.categorySlug);
    this.form.set({ id: product.id, category_id: category?.$id ?? '', name: product.name, price: product.price, image: product.image,
      description: product.description, ingredients: [...product.ingredients], featured: Boolean(product.featured) });
    this.imagePreview.set(product.image);
    this.productModalOpen.set(true);
  }

  protected addProduct(): void { this.resetForm(); this.productModalOpen.set(true); }
  protected closeProductModal(): void { this.productModalOpen.set(false); this.resetForm(); }
  protected categoryCount(categoryId: string): number { return this.catalog.products().filter((product) => product.categorySlug === this.catalog.categoryRows().find((row) => row.$id === categoryId)?.slug).length; }
  protected showCategory(categoryId: string): void { this.selectedCategoryId.set(categoryId); this.search.set(''); }
  protected showAllProducts(): void { this.selectedCategoryId.set(''); }

  protected async openAudit(): Promise<void> {
    this.auditLogs.set(await this.catalog.loadAuditLogs());
    this.auditModalOpen.set(true);
  }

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
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) { this.message.set('اختر صورة JPG أو PNG أو WebP أو AVIF.'); input.value = ''; return; }
    if (file.size > 20 * 1024 * 1024) { this.message.set('حجم الصورة يجب ألا يتجاوز 20 ميغابايت.'); input.value = ''; return; }
    const previewUrl = URL.createObjectURL(file);
    const previousPreview = this.imagePreview();
    if (previousPreview.startsWith('blob:')) URL.revokeObjectURL(previousPreview);
    this.imagePreview.set(previewUrl);
    this.busy.set(true); this.message.set('');
    try {
      const publicUrl = await this.catalog.uploadImage(file);
      this.update('image', publicUrl);
      URL.revokeObjectURL(previewUrl);
      this.imagePreview.set(publicUrl);
      this.message.set('تم رفع الصورة وأصبحت متاحة بالرابط العام.');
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
  protected auditAction(action: AuditLog['action']): string { return action === 'create' ? 'إضافة' : action === 'update' ? 'تعديل' : 'حذف'; }

  private async refresh(): Promise<void> {
    try { await this.catalog.loadAdminData(); }
    catch (error) { this.message.set(this.errorText(error)); }
  }

  private emptyForm(): ProductInput { return { category_id: '', name: '', price: 0, image: '', description: '', ingredients: [], featured: false }; }
  private errorText(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }
}
