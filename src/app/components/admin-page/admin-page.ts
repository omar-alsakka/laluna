import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CatalogProduct } from '../../models/product.model';
import { CatalogService, ProductInput } from '../../services/catalog.service';

@Component({
  selector: 'app-admin-page',
  imports: [FormsModule],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss'
})
export class AdminPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly form = signal<ProductInput>(this.emptyForm());
  protected readonly imagePreview = signal('');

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    try { await this.catalog.saveProduct({ ...form, name: form.name.trim(), image: this.catalog.imageUrl(form.image) }); await this.refresh(); this.form.set(this.emptyForm()); this.imagePreview.set(''); this.message.set('Product saved.'); }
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
    if (!window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
    this.busy.set(true); this.message.set('');
    try { await this.catalog.deleteProduct(product.id); await this.refresh(); this.message.set('Product deleted.'); }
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

  private async refresh(): Promise<void> {
    try { await this.catalog.loadAdminData(); }
    catch (error) { this.message.set(this.errorText(error)); }
  }

  private emptyForm(): ProductInput { return { category_id: '', name: '', price: 0, image: '', description: '', ingredients: [], featured: false }; }
  private errorText(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }
}
