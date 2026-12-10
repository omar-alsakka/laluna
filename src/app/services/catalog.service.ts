import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, User } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, Timestamp, where, writeBatch } from 'firebase/firestore';
import { categories as seedCategories } from '../data/menu-data';
import { CatalogProduct, Category, Product } from '../models/product.model';
import { FirebaseServices, getFirebaseServices } from './firebase-client';

export const ADMIN_EMAILS = ['abidal5366@gmail.com', 'lindasulimanstar@gmail.com'];
const DEFAULT_PRODUCT_IMAGE = '/assets/img/laluna-default.jpeg';

export interface CatalogCategory extends Category { id: string; $id: string; sortOrder: number; parentId?: string }
export interface ProductInput { id?: string; category_id: string; name: string; price: number; image: string; description: string; ingredients: string[]; featured: boolean }
export interface CatalogDiscount { id: string; $id?: string; targetType: 'category' | 'product'; targetIds: string[]; percentage: number; active: boolean; createdAt?: unknown }
export interface AuditLog { id: string; $id?: string; action: 'create' | 'update' | 'delete' | 'discount'; productName: string; categoryName: string; details: string; adminName: string; createdAt: Date }
export interface DraftProduct { id: string; categoryId: string; name: string; price: number; description: string; ingredients: string[]; featured: boolean; needsImage: boolean }
export interface CatalogDraft { version: number; schemaVersion: number; rows: DraftProduct[]; updatedAt?: Date; updatedBy?: string; basedOn?: string }

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly firebase: FirebaseServices | null = this.browser ? getFirebaseServices() : null;
  readonly session = signal<User | null>(null);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly products = signal<CatalogProduct[]>([]);
  readonly discounts = signal<CatalogDiscount[]>([]);
  readonly categoryRows = this.categories;
  readonly loading = signal(false);
  readonly error = signal('');
  readonly pendingOrderChoice = signal<string | null>(null);
  readonly isAdmin = computed(() => ADMIN_EMAILS.includes((this.session()?.email ?? '').toLowerCase()));
  private unsubscribeAuth?: () => void;
  private unsubscribeCatalog?: () => void;
  private resolveAuthReady!: () => void;
  private readonly authReady = new Promise<void>((resolve) => { this.resolveAuthReady = resolve; });

  constructor() {
    if (this.firebase) this.unsubscribeAuth = onAuthStateChanged(this.firebase.auth, (user) => { this.session.set(user); this.resolveAuthReady(); });
  }

  async isAdminUser(): Promise<boolean> { await this.authReady; return this.isAdmin(); }
  requestOrderChoice(slug: string): void { this.pendingOrderChoice.set(slug); }
  imageUrl(image: string): string {
    if (!image.startsWith('assets/')) return image;
    return `/${image.replace(/\.(?:png|jpe?g)$/i, '.webp')}`;
  }
  private productImageUrl(image: string): string { return image.trim() ? this.imageUrl(image) : DEFAULT_PRODUCT_IMAGE; }

  async signIn(email: string, password: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    if (!ADMIN_EMAILS.includes(normalized)) throw new Error('هذا البريد غير مصرح له بالدخول إلى لوحة الإدارة.');
    if (!this.firebase) throw new Error('المصادقة متاحة من المتصفح فقط.');
    const result = await signInWithEmailAndPassword(this.firebase.auth, normalized, password);
    this.session.set(result.user);
  }

  async signOut(): Promise<void> { if (this.firebase) await signOut(this.firebase.auth); this.session.set(null); }

  async loadCatalog(): Promise<void> {
    if (!this.firebase) { this.setStaticCatalog(); return; }
    this.loading.set(true);
    try { await this.reloadCatalog(); this.error.set(''); }
    catch (error) { this.setStaticCatalog(); this.error.set(error instanceof Error ? error.message : 'تعذر تحميل الكتالوج.'); }
    finally { this.loading.set(false); }
  }

  startRealtime(): void {
    if (!this.firebase || this.unsubscribeCatalog) return;
    const db = this.firebase.db;
    const categoriesUnsub = onSnapshot(query(collection(db, 'categories'), orderBy('sortOrder')), (snapshot) => {
      this.categories.set(snapshot.docs.map((item) => { const data = item.data(); return { ...data, id: item.id, $id: item.id, image: this.imageUrl(String(data['image'] ?? '')) } as CatalogCategory; }));
      void this.rebuildProducts();
    }, (error) => this.error.set(error.message));
    const productsUnsub = onSnapshot(collection(db, 'products'), (snapshot) => {
      this.products.set(snapshot.docs.map((item) => this.toProduct(item.id, item.data())));
    }, (error) => this.error.set(error.message));
    const discountQuery = this.isAdmin() ? collection(db, 'discounts') : query(collection(db, 'discounts'), where('active', '==', true));
    const discountsUnsub = onSnapshot(discountQuery, (snapshot) => {
      this.discounts.set(snapshot.docs.map((item) => ({ id: item.id, $id: item.id, ...item.data() }) as CatalogDiscount));
    }, (error) => this.error.set(error.message));
    this.unsubscribeCatalog = () => { categoriesUnsub(); productsUnsub(); discountsUnsub(); };
  }

  stopRealtime(): void { this.unsubscribeCatalog?.(); this.unsubscribeCatalog = undefined; }

  async loadAdminData(): Promise<void> { await this.loadCatalog(); await this.loadDiscounts(); }
  async loadDiscounts(): Promise<void> {
    if (!this.firebase) return;
    const discountQuery = this.isAdmin() ? collection(this.firebase.db, 'discounts') : query(collection(this.firebase.db, 'discounts'), where('active', '==', true));
    const snapshot = await getDocs(discountQuery);
    this.discounts.set(snapshot.docs.map((item) => ({ id: item.id, $id: item.id, ...item.data() }) as CatalogDiscount));
  }

  async loadAuditLogs(): Promise<AuditLog[]> {
    if (!this.firebase) return [];
    const snapshot = await getDocs(query(collection(this.firebase.db, 'auditLogs'), orderBy('createdAt', 'desc')));
    return snapshot.docs.map((item) => {
      const data = item.data();
      return { id: item.id, $id: item.id, ...data, createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'].toDate() : new Date() } as AuditLog;
    });
  }

  async saveProduct(input: ProductInput): Promise<void> {
    const db = this.requireAdminDb();
    const category = this.categories().find((item) => item.id === input.category_id);
    if (!category) throw new Error('التصنيف المختار غير موجود.');
    const payload = { name: input.name, price: input.price, image: this.productImageUrl(input.image), description: input.description,
      ingredients: input.ingredients, featured: input.featured, categoryId: category.id, categorySlug: category.slug,
      categoryName: category.name, categorySubtitle: category.subtitle, categoryDescription: category.description, categoryImage: category.image,
      sortOrder: input.id ? this.products().find((product) => product.id === input.id)?.sortOrder ?? this.productsForCategory(category.slug).length : this.productsForCategory(category.slug).length };
    const productId = input.id;
    if (productId) await setDoc(doc(db, 'products', productId), payload, { merge: true });
    else await addDoc(collection(db, 'products'), payload);
    await this.audit(productId ? 'update' : 'create', input.name, category.name, `السعر: ${input.price} ل.س`);
    await this.reloadCatalog();
  }

  async updatePrices(updates: Array<{ productId: string; price: number }>): Promise<void> {
    const db = this.requireAdminDb();
    if (!updates.length) return;
    if (updates.some(({ price }) => !Number.isFinite(price) || price < 0)) throw new Error('ملف الأسعار يحتوي على قيمة سعر غير صالحة.');

    for (let offset = 0; offset < updates.length; offset += 400) {
      const batch = writeBatch(db);
      for (const update of updates.slice(offset, offset + 400)) {
        batch.update(doc(db, 'products', update.productId), { price: update.price });
      }
      await batch.commit();
    }

    for (const update of updates) {
      const product = this.products().find(({ id }) => id === update.productId);
      if (product) await this.audit('update', product.name, product.categoryName, `تحديث جماعي للسعر: ${update.price} ل.س`);
    }
    await this.reloadCatalog();
  }

  async loadDraft(): Promise<CatalogDraft | null> {
    const db = this.requireAdminDb();
    const snapshot = await getDoc(doc(db, 'workbenchDrafts', 'catalog'));
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    return { version: Number(data['version'] ?? 0), schemaVersion: Number(data['schemaVersion'] ?? 1), rows: Array.isArray(data['rows']) ? data['rows'] as DraftProduct[] : [], updatedAt: data['updatedAt'] instanceof Timestamp ? data['updatedAt'].toDate() : undefined, updatedBy: String(data['updatedBy'] ?? ''), basedOn: String(data['basedOn'] ?? '') };
  }

  async saveDraft(rows: DraftProduct[], expectedVersion: number, basedOn?: string): Promise<number> {
    const db = this.requireAdminDb();
    const ref = doc(db, 'workbenchDrafts', 'catalog');
    return runTransaction(db, async (transaction) => {
      const current = await transaction.get(ref);
      const version = current.exists() ? Number(current.data()['version'] ?? 0) : 0;
      if (version !== expectedVersion) throw new Error('توجد تعديلات أحدث محفوظة من جهاز آخر. أعيدي تحميل المسودة أو صدّري نسختك قبل المتابعة.');
      const next = version + 1;
      transaction.set(ref, { schemaVersion: 1, version: next, rows, basedOn: basedOn ?? '', updatedBy: this.session()?.email ?? '', updatedAt: serverTimestamp() });
      return next;
    });
  }

  async applyProductImport(rows: Array<{ id?: string; categoryId: string; name: string; price: number; description: string; ingredients: string[]; featured: boolean }>, metadata: { fileName: string; schemaVersion: number }): Promise<void> {
    const db = this.requireAdminDb();
    const categories = new Map(this.categories().map((category) => [category.id, category]));
    if (rows.some((row) => !categories.has(row.categoryId) || !row.name.trim() || !Number.isFinite(row.price) || row.price < 0)) throw new Error('تعذر التحقق من المنتجات والتصنيفات قبل الحفظ.');
    let completed = 0;
    try {
      for (let offset = 0; offset < rows.length; offset += 400) {
        const batch = writeBatch(db);
        for (const row of rows.slice(offset, offset + 400)) {
          const category = categories.get(row.categoryId)!;
          const isNew = !row.id || row.id.startsWith('new:');
          const productId = isNew && row.id?.startsWith('new:') ? row.id.slice(4) : undefined;
          const productRef = isNew ? doc(db, 'products', productId || crypto.randomUUID()) : doc(db, 'products', row.id!);
          const existing = !isNew && row.id ? this.products().find((product) => product.id === row.id) : undefined;
          batch.set(productRef, { ...(row.id ? {} : { image: '' }), name: row.name.trim(), price: row.price, description: row.description, ingredients: row.ingredients, featured: row.featured, categoryId: category.id, categorySlug: category.slug, categoryName: category.name, categorySubtitle: category.subtitle, categoryDescription: category.description, categoryImage: category.image, sortOrder: existing?.sortOrder ?? this.productsForCategory(category.slug).length }, { merge: true });
        }
        await batch.commit();
        completed += rows.slice(offset, offset + 400).length;
      }
    } catch (error) {
      throw new Error(`تعذر إكمال الاستيراد بعد حفظ ${completed} صفاً. أعيدي الاستيراد بنفس الملف؛ المفاتيح الثابتة تجعل المحاولة آمنة. ${error instanceof Error ? error.message : ''}`);
    }
    const user = this.session();
    if (user) await addDoc(collection(db, 'auditLogs'), { action: 'update', productName: 'استيراد Excel', categoryName: 'الكتالوج', details: `الملف: ${metadata.fileName} · المخطط ${metadata.schemaVersion} · ${rows.length} منتجاً`, adminName: user.email ?? '', email: user.email ?? '', createdAt: serverTimestamp() });
    await this.reloadCatalog();
  }

  async updateProductImages(updates: Array<{ productId: string; image: string; fileName: string }>, onProgress?: (completed: number) => void): Promise<void> {
    const db = this.requireAdminDb();
    if (!updates.length) return;
    if (updates.some(({ image }) => !image.startsWith('data:image/webp;base64,'))) {
      throw new Error('يجب تحويل كل الصور إلى WebP قبل حفظها.');
    }
    const products = new Map(this.products().map((product) => [product.id, product]));
    if (updates.some(({ productId }) => !products.has(productId))) throw new Error('أحد المنتجات المختارة لم يعد موجوداً في الكتالوج. أعيدي تحميل الصفحة.');
    if (new Set(updates.map(({ productId }) => productId)).size !== updates.length) throw new Error('تم ربط أكثر من صورة بالمنتج نفسه. اختاري صورة واحدة لكل منتج.');

    for (let offset = 0; offset < updates.length; offset += 200) {
      const batch = writeBatch(db);
      const chunk = updates.slice(offset, offset + 200);
      for (const update of chunk) {
        const product = products.get(update.productId)!;
        batch.update(doc(db, 'products', update.productId), { image: update.image });
        const auditRef = doc(collection(db, 'auditLogs'));
        const user = this.session();
        batch.set(auditRef, {
          action: 'update',
          productName: product.name,
          categoryName: product.categoryName,
          details: `تحديث الصورة جماعياً: ${update.fileName} (WebP)`,
          adminName: user?.email ?? '',
          email: user?.email ?? '',
          createdAt: serverTimestamp()
        });
      }
      await batch.commit();
      onProgress?.(offset + chunk.length);
    }
    await this.reloadCatalog();
  }

  async saveCategory(input: { id?: string; name: string; subtitle: string; description: string; image: string; parentId?: string }): Promise<void> {
    const db = this.requireAdminDb();
    const categoryId = input.id ?? (input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || crypto.randomUUID());
    const parentId = input.parentId || undefined;
    if (parentId && (!this.categories().some((category) => category.id === parentId) || parentId === categoryId)) throw new Error('التصنيف الرئيسي المختار غير صالح.');
    const payload = { slug: categoryId, name: input.name, subtitle: input.subtitle, description: input.description, image: this.imageUrl(input.image), sortOrder: this.categories().find((category) => category.id === categoryId)?.sortOrder ?? this.categories().length, parentId: parentId ?? null };
    await setDoc(doc(db, 'categories', categoryId), payload, { merge: true });
    await this.audit(input.id ? 'update' : 'create', input.name, input.name, 'تعديل بيانات التصنيف');
    await this.reloadCatalog();
  }

  async reorderCategories(categoryIds: string[]): Promise<void> {
    const db = this.requireAdminDb();
    const batch = writeBatch(db);
    categoryIds.forEach((id, sortOrder) => batch.update(doc(db, 'categories', id), { sortOrder }));
    await batch.commit();
    await this.reloadCatalog();
  }

  async reorderProducts(productIds: string[]): Promise<void> {
    const db = this.requireAdminDb();
    for (let offset = 0; offset < productIds.length; offset += 400) {
      const batch = writeBatch(db);
      productIds.slice(offset, offset + 400).forEach((id, index) => {
        batch.update(doc(db, 'products', id), { sortOrder: offset + index });
      });
      await batch.commit();
    }
    await this.reloadCatalog();
  }

  productsForCategory(categorySlug: string): CatalogProduct[] {
    return this.products().filter((product) => product.categorySlug === categorySlug)
      .sort((a, b) => (a.sortOrder ?? a.legacyId ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? b.legacyId ?? Number.MAX_SAFE_INTEGER));
  }

  async deleteProduct(id: string): Promise<void> {
    const product = this.products().find((item) => item.id === id);
    if (!product) return;
    await deleteDoc(doc(this.requireAdminDb(), 'products', id));
    await this.audit('delete', product.name, product.categoryName, 'حذف المنتج');
    await this.reloadCatalog();
  }

  async deleteCategory(id: string): Promise<void> {
    const category = this.categories().find((item) => item.id === id);
    if (!category) return;
    const children = this.categories().filter((item) => item.parentId === id);
    const products = this.products().filter((item) => item.categoryId === id || item.categorySlug === category.slug);
    if (children.length || products.length) throw new Error('لا يمكن حذف تصنيف يحتوي على تصنيفات فرعية أو منتجات. انقلها أو احذفها أولاً.');
    await deleteDoc(doc(this.requireAdminDb(), 'categories', id));
    await this.audit('delete', category.name, category.name, 'حذف التصنيف');
    await this.reloadCatalog();
  }

  async saveDiscount(input: Omit<CatalogDiscount, 'id' | 'active' | 'createdAt'>): Promise<void> {
    await addDoc(collection(this.requireAdminDb(), 'discounts'), { ...input, active: true, createdAt: serverTimestamp() });
    await this.audit('discount', 'خصم جديد', input.targetType === 'category' ? 'تصنيفات' : 'منتجات', `${input.percentage}% على ${input.targetIds.join(', ')}`);
    await this.loadDiscounts();
  }

  async replaceDiscount(discount: CatalogDiscount, input: Omit<CatalogDiscount, 'id' | 'active' | 'createdAt'>): Promise<void> {
    await setDoc(doc(this.requireAdminDb(), 'discounts', discount.id), { ...input, active: true, updatedAt: serverTimestamp() }, { merge: true });
    await this.audit('discount', 'تعديل خصم', input.targetType, `${input.percentage}% على ${input.targetIds.join(', ')}`);
    await this.loadDiscounts();
  }

  async cancelDiscount(discount: CatalogDiscount): Promise<void> {
    await setDoc(doc(this.requireAdminDb(), 'discounts', discount.id), { active: false, updatedAt: serverTimestamp() }, { merge: true });
    await this.audit('discount', 'إلغاء خصم', discount.targetType, `${discount.percentage}% على ${discount.targetIds.join(', ')}`);
    await this.loadDiscounts();
  }

  categoryDiscount(slug: string): number {
    return Math.max(0, ...this.discounts().filter((d) => d.active && d.targetType === 'category' && d.targetIds.includes(slug)).map((d) => d.percentage));
  }
  productDiscount(product: CatalogProduct): number {
    return Math.max(this.categoryDiscount(product.categorySlug), ...this.discounts().filter((d) => d.active && d.targetType === 'product' && d.targetIds.includes(product.id)).map((d) => d.percentage));
  }

  async uploadImage(file: File): Promise<string> { return this.compressImage(file); }
  async uploadImageAsWebp(file: File): Promise<string> { return this.compressImage(file, true); }

  private async compressImage(file: File, webpOnly = false): Promise<string> {
    if (!this.browser) throw new Error('ضغط الصور متاح من المتصفح فقط.');
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 800 / image.width);
    canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('تعذر تجهيز الصورة.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
    for (const type of webpOnly ? ['image/webp'] : ['image/webp', 'image/jpeg']) {
      for (let quality = 0.86; quality >= 0.3; quality -= 0.08) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
        if (blob && blob.size < 150 * 1024) return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('تعذرت قراءة الصورة المضغوطة.')); reader.readAsDataURL(blob);
        });
      }
    }
    throw new Error('تعذر ضغط الصورة إلى أقل من 150KB.');
  }

  private async reloadCatalog(): Promise<void> {
    if (!this.firebase) return;
    const [categoryDocs, productDocs, discountDocs] = await Promise.all([
      getDocs(query(collection(this.firebase.db, 'categories'), orderBy('sortOrder'))),
      getDocs(collection(this.firebase.db, 'products')),
      getDocs(this.isAdmin() ? collection(this.firebase.db, 'discounts') : query(collection(this.firebase.db, 'discounts'), where('active', '==', true)))
    ]);
    this.categories.set(categoryDocs.docs.map((item) => { const data = item.data(); return { ...data, id: item.id, $id: item.id, image: this.imageUrl(String(data['image'] ?? '')) } as CatalogCategory; }));
    this.products.set(productDocs.docs.map((item) => this.toProduct(item.id, item.data())));
    this.discounts.set(discountDocs.docs.map((item) => ({ id: item.id, $id: item.id, ...item.data() }) as CatalogDiscount));
  }

  private async rebuildProducts(): Promise<void> { if (this.firebase) { const result = await getDocs(collection(this.firebase.db, 'products')); this.products.set(result.docs.map((item) => this.toProduct(item.id, item.data()))); } }
  private toProduct(id: string, data: Record<string, unknown>): CatalogProduct {
    const categoryId = String(data['categoryId'] ?? data['category_id'] ?? '');
    const categoryName = String(data['categoryName'] ?? data['category_name'] ?? '');
    const category = this.categories().find((item) => item.id === categoryId || item.slug === categoryId || item.name.trim().toLocaleLowerCase() === categoryName.trim().toLocaleLowerCase());
    const categorySlug = String(data['categorySlug'] ?? data['category_slug'] ?? category?.slug ?? categoryId);
    return { id, legacyId: typeof data['legacyId'] === 'number' ? data['legacyId'] : undefined, sortOrder: typeof data['sortOrder'] === 'number' ? data['sortOrder'] : undefined, name: String(data['name'] ?? ''), price: Number(data['price'] ?? 0), image: this.productImageUrl(String(data['image'] ?? '')), description: String(data['description'] ?? ''), ingredients: Array.isArray(data['ingredients']) ? data['ingredients'] as string[] : [], featured: Boolean(data['featured']), categoryId: categoryId || category?.id, categorySlug, categoryName: categoryName || category?.name || '', categorySubtitle: String(data['categorySubtitle'] ?? data['category_subtitle'] ?? category?.subtitle ?? ''), categoryDescription: String(data['categoryDescription'] ?? data['category_description'] ?? category?.description ?? ''), categoryImage: this.imageUrl(String(data['categoryImage'] ?? data['category_image'] ?? category?.image ?? '')) };
  }
  private setStaticCatalog(): void {
    const categories = seedCategories.map((category, index) => ({ ...category, id: category.slug, $id: category.slug, sortOrder: index }));
    this.categories.set(categories);
    this.products.set(categories.flatMap((category) => category.products.map((product) => ({ ...product, categorySlug: category.slug, categoryName: category.name, categorySubtitle: category.subtitle, categoryDescription: category.description, categoryImage: category.image }))));
  }
  private requireAdminDb() { if (!this.firebase || !this.isAdmin()) throw new Error('يجب تسجيل الدخول ببريد إداري مصرح له.'); return this.firebase.db; }
  private async audit(action: AuditLog['action'], productName: string, categoryName: string, details: string): Promise<void> {
    const user = this.session(); if (!user || !this.firebase) return;
    await addDoc(collection(this.firebase.db, 'auditLogs'), { action, productName, categoryName, details, adminName: user.email ?? '', email: user.email ?? '', createdAt: serverTimestamp() });
  }
}
