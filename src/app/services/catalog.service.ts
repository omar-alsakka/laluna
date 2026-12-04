import { Injectable, computed, inject, signal } from '@angular/core';
import { Models } from 'appwrite';
import { Channel } from 'appwrite';
import type { OrderType } from './cart.service';
import { Category, CatalogProduct, Product } from '../models/product.model';
import {
  APPWRITE_ADMIN_TEAM_ID, APPWRITE_BUCKET_ID, APPWRITE_CATEGORIES_ID, APPWRITE_DATABASE_ID,
  APPWRITE_PRODUCTS_ID, getAppwriteServices, ID, Query
} from './appwrite-client';

interface CategoryDocument extends Models.Document, Omit<Category, 'products'> { slug: string; }
interface ProductDocument extends Models.Document, Omit<Product, 'id'> {
  category_id: string;
  category_slug: string;
  category_name: string;
  category_subtitle: string;
  category_description: string;
  category_image: string;
}
export type ProductInput = Omit<Product, 'id'> & { id?: string; category_id: string };
export interface AuditLog extends Models.Document {
  action: 'create' | 'update' | 'delete';
  productName: string;
  categoryName: string;
  details: string;
  adminName: string;
  createdAt: string;
  localOnly?: boolean;
}
type AuditLogInput = Omit<AuditLog, keyof Models.Document | 'localOnly'>;
export interface CatalogDiscount extends Models.Document {
  targetType: 'category' | 'product';
  targetIds: string[];
  percentage: number;
  active: boolean;
  createdAt: string;
}
export type DiscountInput = Pick<CatalogDiscount, 'targetType' | 'targetIds' | 'percentage'>;

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly appwrite = getAppwriteServices();
  readonly categories = signal<Category[]>([]);
  readonly products = signal<CatalogProduct[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly session = signal<Models.User<Models.Preferences> | null>(null);
  readonly categoryRows = signal<CategoryDocument[]>([]);
  readonly discounts = signal<CatalogDiscount[]>([]);
  readonly pendingOrderChoice = signal<string | null>(null);
  readonly ready = computed(() => !this.loading());
  private catalogRequest: Promise<void> | null = null;
  private realtimeUnsubscribe: (() => void) | null = null;
  private realtimeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (this.appwrite) void this.appwrite.account.get().then((user) => this.session.set(user)).catch(() => this.session.set(null));
  }

  loadCatalog(): Promise<void> {
    if (this.catalogRequest) return this.catalogRequest;
    this.catalogRequest = this.fetchCatalog();
    return this.catalogRequest;
  }

  startRealtime(): () => void {
    if (!this.appwrite) return () => undefined;
    if (!this.realtimeUnsubscribe) {
      const channels = [
        Channel.database(APPWRITE_DATABASE_ID).collection(APPWRITE_PRODUCTS_ID).document().toString(),
        Channel.database(APPWRITE_DATABASE_ID).collection(APPWRITE_CATEGORIES_ID).document().toString(),
        Channel.database(APPWRITE_DATABASE_ID).collection('discounts').document().toString()
      ];
      this.realtimeUnsubscribe = this.appwrite.client.subscribe(channels, () => {
        if (this.realtimeTimer) clearTimeout(this.realtimeTimer);
        this.realtimeTimer = setTimeout(() => { void this.refreshCatalog(); }, 120);
      });
    }
    return () => this.stopRealtime();
  }

  stopRealtime(): void {
    this.realtimeUnsubscribe?.();
    this.realtimeUnsubscribe = null;
    if (this.realtimeTimer) clearTimeout(this.realtimeTimer);
    this.realtimeTimer = null;
  }

  async refreshCatalog(): Promise<void> {
    if (this.catalogRequest) await this.catalogRequest;
    await this.fetchCatalog();
  }

  private async fetchCatalog(): Promise<void> {
    if (!this.appwrite) { this.error.set('Appwrite is available only in the browser.'); return; }
    this.loading.set(true); this.error.set('');
    try {
      const [categoryList, productList, discountList] = await Promise.all([
        this.appwrite.databases.listDocuments<CategoryDocument>(APPWRITE_DATABASE_ID, APPWRITE_CATEGORIES_ID, [Query.limit(100)]),
        this.appwrite.databases.listDocuments<ProductDocument>(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, [Query.limit(500)]),
        this.appwrite.databases.listDocuments<CatalogDiscount>(APPWRITE_DATABASE_ID, 'discounts', [Query.limit(200)]).catch(() => ({ documents: this.localDiscounts() }))
      ]);
      this.categoryRows.set(categoryList.documents);
      const products = productList.documents.map((row) => this.mapProduct(row));
      this.products.set(products);
      const localDiscounts = this.localDiscounts();
      const discountMap = new Map(discountList.documents.map((discount) => [discount.$id, discount]));
      for (const local of localDiscounts) {
        const remote = discountMap.get(local.$id);
        if (!remote || local.$updatedAt > remote.$updatedAt) discountMap.set(local.$id, local);
      }
      this.discounts.set([...discountMap.values()]);
      const bySlug = new Map<string, Category>(categoryList.documents.map((row) => [row.slug, {
        slug: row.slug, name: row.name, subtitle: row.subtitle, description: row.description, image: this.imageUrl(row.image), products: []
      }]));
      for (const product of products) bySlug.get(product.categorySlug)?.products.push(product);
      this.categories.set([...bySlug.values()]);
    } catch (error) { this.error.set(this.errorMessage(error)); }
    finally { this.loading.set(false); this.catalogRequest = null; }
  }

  async loadAdminData(): Promise<void> {
    this.requireAppwrite();
    const [categoryList, productList] = await Promise.all([
      this.appwrite!.databases.listDocuments<CategoryDocument>(APPWRITE_DATABASE_ID, APPWRITE_CATEGORIES_ID, [Query.limit(100)]),
      this.appwrite!.databases.listDocuments<ProductDocument>(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, [Query.limit(500)])
    ]);
    this.categoryRows.set(categoryList.documents);
    this.products.set(productList.documents.map((row) => this.mapProduct(row)));
    await this.loadDiscounts();
  }

  async loadDiscounts(): Promise<void> {
    try {
      const { documents } = await this.requireAppwrite().databases.listDocuments<CatalogDiscount>(APPWRITE_DATABASE_ID, 'discounts', [Query.limit(200)]);
      const local = this.localDiscounts();
      const merged = new Map(documents.map((entry) => [entry.$id, entry]));
      for (const entry of local) {
        const remote = merged.get(entry.$id);
        if (!remote || entry.$updatedAt > remote.$updatedAt) merged.set(entry.$id, entry);
      }
      this.discounts.set([...merged.values()]);
    } catch {
      try { this.discounts.set(JSON.parse(localStorage.getItem('laluna-discounts-backup') ?? '[]') as CatalogDiscount[]); }
      catch { this.discounts.set([]); }
    }
  }

  productDiscount(product: CatalogProduct): number {
    return this.discounts().filter((discount) => discount.active && (
      discount.targetType === 'product' && discount.targetIds.includes(product.id) ||
      discount.targetType === 'category' && discount.targetIds.includes(product.categorySlug)
    )).reduce((max, discount) => Math.max(max, discount.percentage), 0);
  }

  categoryDiscount(categorySlug: string): number {
    const categoryDiscount = this.discounts().filter((discount) => discount.active && discount.targetType === 'category' && discount.targetIds.includes(categorySlug)).reduce((max, discount) => Math.max(max, discount.percentage), 0);
    const productDiscount = this.products().filter((product) => product.categorySlug === categorySlug).reduce((max, product) => Math.max(max, this.productDiscount(product)), 0);
    return Math.max(categoryDiscount, productDiscount);
  }

  requestOrderChoice(categorySlug: string): void {
    this.pendingOrderChoice.set(categorySlug);
  }

  async saveDiscount(input: DiscountInput): Promise<void> {
    if (!input.targetIds.length || !Number.isFinite(input.percentage) || input.percentage <= 0 || input.percentage >= 100) throw new Error('نسبة الخصم يجب أن تكون بين 1 و99%.');
    const id = ID.unique();
    const now = new Date().toISOString();
    const data = { ...input, active: true, createdAt: now };
    try {
      await this.requireAppwrite().databases.createDocument(APPWRITE_DATABASE_ID, 'discounts', id, data);
      const names = this.discountTargetNames(input);
      await this.recordAudit({ action: 'create', productName: 'خصم Take Away', categoryName: names, details: `خصم ${input.percentage}% على ${input.targetType === 'category' ? 'التصنيفات' : 'المنتجات'}: ${names}`, adminName: this.adminName(), createdAt: now });
      const current = this.localDiscounts();
      const saved = { ...data, $id: id, $collectionId: 'discounts', $databaseId: APPWRITE_DATABASE_ID, $createdAt: now, $updatedAt: now, $permissions: [], $sequence: '0' } as CatalogDiscount;
      try { localStorage.setItem('laluna-discounts-backup', JSON.stringify([...current.filter((item) => item.$id !== id), saved])); } catch { /* Local fallback is best effort. */ }
    } catch {
      const backups = this.localDiscounts();
      const local = { ...data, $id: id, $collectionId: 'discounts', $databaseId: APPWRITE_DATABASE_ID, $createdAt: now, $updatedAt: now, $permissions: [], $sequence: '0' } as CatalogDiscount;
      backups.push(local);
      try { localStorage.setItem('laluna-discounts-backup', JSON.stringify(backups)); } catch { /* Local fallback is best effort. */ }
      this.discounts.set(backups);
      await this.recordAudit({ action: 'create', productName: 'خصم Take Away', categoryName: this.discountTargetNames(input), details: `خصم ${input.percentage}% على: ${this.discountTargetNames(input)}.`, adminName: this.adminName(), createdAt: now });
    }
    await this.loadDiscounts();
  }

  async updateDiscount(discount: CatalogDiscount, input: DiscountInput): Promise<void> {
    const now = new Date().toISOString();
    try {
      await this.requireAppwrite().databases.updateDocument(APPWRITE_DATABASE_ID, 'discounts', discount.$id, { ...input, active: true });
      const targetNames = this.discountTargetNames(input);
      await this.recordAudit({ action: 'update', productName: 'خصم Take Away', categoryName: targetNames, details: `تغيير الخصم من ${discount.percentage}% إلى ${input.percentage}% على: ${targetNames}.`, adminName: this.adminName(), createdAt: now });
    } catch {
      const backup = this.localDiscounts().map((item) => item.$id === discount.$id ? { ...item, ...input } : item);
      try { localStorage.setItem('laluna-discounts-backup', JSON.stringify(backup)); } catch { /* Local fallback is best effort. */ }
      this.discounts.set(backup);
      await this.recordAudit({ action: 'update', productName: 'خصم Take Away', categoryName: this.discountTargetNames(input), details: `تغيير الخصم إلى ${input.percentage}% على: ${this.discountTargetNames(input)}.`, adminName: this.adminName(), createdAt: now });
    }
    await this.loadDiscounts();
  }

  async replaceDiscount(discount: CatalogDiscount, input: DiscountInput): Promise<void> {
    const now = new Date().toISOString();
    try {
      await this.requireAppwrite().databases.updateDocument(APPWRITE_DATABASE_ID, 'discounts', discount.$id, { ...input, active: true });
      const names = this.discountTargetNames(input);
      await this.recordAudit({ action: 'update', productName: 'خصم Take Away', categoryName: names, details: `تم تعديل الخصم من ${discount.percentage}% إلى ${input.percentage}% على: ${names}.`, adminName: this.adminName(), createdAt: now });
    } catch {
      const backup = this.localDiscounts();
      const local = { ...discount, ...input, active: true, $updatedAt: now };
      const index = backup.findIndex((item) => item.$id === discount.$id);
      if (index >= 0) backup[index] = local;
      else backup.push(local);
      try { localStorage.setItem('laluna-discounts-backup', JSON.stringify(backup)); } catch { /* Local fallback is best effort. */ }
      this.discounts.set(backup);
      const names = this.discountTargetNames(input);
      await this.recordAudit({ action: 'update', productName: 'خصم Take Away', categoryName: names, details: `تعديل محلي للخصم إلى ${input.percentage}% على: ${names}.`, adminName: this.adminName(), createdAt: now });
    }
    await this.loadDiscounts();
  }

  async cancelDiscount(discount: CatalogDiscount): Promise<void> {
    try {
      await this.requireAppwrite().databases.updateDocument(APPWRITE_DATABASE_ID, 'discounts', discount.$id, { active: false });
    } catch { /* An inactive Appwrite record is already durable and must not be deleted. */ }
    const updated = { ...discount, active: false, $updatedAt: new Date().toISOString() };
    const backups = this.localDiscounts();
    const index = backups.findIndex((item) => item.$id === discount.$id);
    if (index >= 0) backups[index] = updated; else backups.push(updated);
    try { localStorage.setItem('laluna-discounts-backup', JSON.stringify(backups)); } catch { /* Local fallback is best effort. */ }
    this.discounts.update((items) => items.map((item) => item.$id === discount.$id ? updated : item));
    await this.recordAudit({ action: 'update', productName: 'خصم Take Away', categoryName: this.discountTargetNames(discount), details: `تم إلغاء الخصم ${discount.percentage}%.`, adminName: this.adminName(), createdAt: new Date().toISOString() });
  }

  async removeDiscount(discount: CatalogDiscount): Promise<void> { await this.cancelDiscount(discount); }

  private discountTargetNames(input: Pick<CatalogDiscount, 'targetType' | 'targetIds'>): string {
    if (input.targetType === 'category') return input.targetIds.map((id) => this.categoryRows().find((category) => category.slug === id)?.name ?? id).join('، ');
    return input.targetIds.map((id) => this.products().find((product) => product.id === id)?.name ?? id).join('، ');
  }

  private localDiscounts(): CatalogDiscount[] {
    try { return JSON.parse(localStorage.getItem('laluna-discounts-backup') ?? '[]') as CatalogDiscount[]; }
    catch { return []; }
  }

  async saveProduct(input: ProductInput): Promise<void> {
    const { id, category_id, ...product } = input;
    const category = this.categoryRows().find((item) => item.$id === category_id);
    if (!category) throw new Error('اختر تصنيفاً صالحاً.');
    const data = {
      ...product, legacyId: product.legacyId ?? 1_000_000_000 + Math.floor(Math.random() * 1_000_000_000), category_id, category_slug: category.slug, category_name: category.name,
      category_subtitle: category.subtitle, category_description: category.description, category_image: category.image
    };
    let oldProduct: ProductDocument | undefined;
    if (id) oldProduct = await this.requireAppwrite().databases.getDocument<ProductDocument>(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, id);
    try {
      if (id) await this.requireAppwrite().databases.updateDocument(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, id, data);
      else await this.requireAppwrite().databases.createDocument(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, ID.unique(), data);
    } catch (error) {
      const appwriteError = error as { code?: number; type?: string; message?: string };
      if (appwriteError.code === 401 || appwriteError.code === 403) {
        throw new Error(`Appwrite رفض ${id ? 'تعديل' : 'إنشاء'} المنتج. تحقق من صلاحية Create على Database > ${APPWRITE_DATABASE_ID} > Collection > ${APPWRITE_PRODUCTS_ID} للفريق ${APPWRITE_ADMIN_TEAM_ID}. شغّل npm run seed:appwrite بمفتاح API يملك collections.read وcollections.write لتحديث الصلاحيات الموجودة. تفاصيل Appwrite: ${appwriteError.message ?? appwriteError.type ?? 'غير متاحة'}`);
      }
      throw error;
    }
    const action = id ? 'update' : 'create';
    const oldPrice = oldProduct ? Number(oldProduct.price) : undefined;
    const newPrice = Number(product.price);
    const priceDetails = oldPrice !== undefined && oldPrice !== newPrice
      ? `السعر: ${oldPrice.toLocaleString('en-US')} ل.س ← ${newPrice.toLocaleString('en-US')} ل.س`
      : id ? 'تم تحديث بيانات المنتج.' : `تمت إضافة المنتج بسعر ${newPrice.toLocaleString('en-US')} ل.س.`;
    await this.recordAudit({ action, productName: String(product.name), categoryName: category.name, details: priceDetails, adminName: this.adminName(), createdAt: new Date().toISOString() });
    await this.refreshCatalog();
    await this.loadAdminData();
  }

  async deleteProduct(id: string): Promise<void> {
    const product = await this.requireAppwrite().databases.getDocument<ProductDocument>(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, id);
    await this.requireAppwrite().databases.deleteDocument(APPWRITE_DATABASE_ID, APPWRITE_PRODUCTS_ID, id);
    await this.recordAudit({ action: 'delete', productName: product.name, categoryName: product.category_name, details: 'تم حذف المنتج.', adminName: this.adminName(), createdAt: new Date().toISOString() });
    await this.refreshCatalog();
    await this.loadAdminData();
  }

  async loadAuditLogs(): Promise<AuditLog[]> {
    const localLogs = this.localAuditLogs();
    try {
      const { documents } = await this.requireAppwrite().databases.listDocuments<AuditLog>(APPWRITE_DATABASE_ID, 'audit-logs', [Query.limit(500)]);
      return [...documents, ...localLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch {
      return localLogs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  }

  private async recordAudit(log: AuditLogInput): Promise<void> {
    try {
      await this.requireAppwrite().databases.createDocument(APPWRITE_DATABASE_ID, 'audit-logs', ID.unique(), log);
    } catch {
      const backup = this.localAuditLogs();
      backup.push({ ...log, $id: `local-${crypto.randomUUID()}`, $collectionId: 'audit-logs', $databaseId: APPWRITE_DATABASE_ID, $createdAt: log.createdAt, $updatedAt: log.createdAt, $permissions: [], $sequence: '0', localOnly: true });
      try { localStorage.setItem('laluna-admin-audit-backup', JSON.stringify(backup)); } catch { /* Browser storage can be disabled or full. */ }
    }
  }

  private localAuditLogs(): AuditLog[] {
    try { return JSON.parse(localStorage.getItem('laluna-admin-audit-backup') ?? '[]') as AuditLog[]; }
    catch { return []; }
  }

  private adminName(): string { return this.session()?.name || this.session()?.email || 'Admin'; }

  async uploadImage(file: File): Promise<string> {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) throw new Error('اختر صورة JPG أو PNG أو WebP أو AVIF.');
    if (file.size > 20 * 1024 * 1024) throw new Error('حجم الصورة يجب ألا يتجاوز 20 ميغابايت.');
    let uploaded: Models.File;
    try {
      uploaded = await this.requireAppwrite().storage.createFile(APPWRITE_BUCKET_ID, ID.unique(), file);
    } catch (error) {
      const appwriteError = error as { code?: number; type?: string; message?: string };
      if (appwriteError.code === 401 || appwriteError.code === 403) {
        throw new Error(`Appwrite رفض رفع الصورة (${appwriteError.code}). تأكد أن الحساب عضو نشط في فريق ${APPWRITE_ADMIN_TEAM_ID}، ثم شغّل npm run seed:appwrite بمفتاح API يملك صلاحية buckets.write لتحديث صلاحيات catalog-images. تفاصيل Appwrite: ${appwriteError.message ?? appwriteError.type ?? 'غير متاحة'}`);
      }
      throw error;
    }
    const url = this.requireAppwrite().storage.getFileView(APPWRITE_BUCKET_ID, uploaded.$id);
    await this.verifyImageUrl(url);
    return url;
  }

  imageUrl(value: string | null | undefined): string {
    const image = value?.trim() ?? '';
    if (!image) return '/assets/img/logo2.jpeg';
    if (/^(https?:|data:|blob:)/i.test(image) || image.startsWith('/')) return image;
    if (image.startsWith('catalog-images/')) {
      return this.requireAppwrite().storage.getFileView(APPWRITE_BUCKET_ID, image.slice('catalog-images/'.length));
    }
    if (/^https?:\/\/[^/]+\/v1\/storage\/buckets\/[^/]+\/files\/[^/]+\/view(?:\?|$)/i.test(image)) return image;
    return `/assets/${image.replace(/^\/+/, '').replace(/^assets\//, '')}`;
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.requireAppwrite().account.createEmailPasswordSession(email, password);
    const user = await this.requireAppwrite().account.get();
    this.session.set(user);
    if (!(await this.isAdminUser())) {
      await this.signOut();
      throw new Error('هذا الحساب غير مصرح له بإدارة الكتالوج.');
    }
  }

  async isAdminUser(): Promise<boolean> {
    if (!this.appwrite) return false;
    try {
      const user = await this.appwrite.account.get();
      this.session.set(user);
      const memberships = await this.appwrite.teams.listMemberships(APPWRITE_ADMIN_TEAM_ID, [Query.equal('userId', user.$id), Query.limit(1)]);
      return memberships.memberships.some((membership) =>
        membership.userId === user.$id && (membership.confirm || Boolean(membership.joined))
      );
    } catch { return false; }
  }

  async signOut(): Promise<void> {
    await this.requireAppwrite().account.deleteSession('current');
    this.session.set(null);
  }

  private mapProduct(row: ProductDocument): CatalogProduct {
    return {
      id: row.$id, legacyId: row.legacyId, name: row.name, price: Number(row.price), image: this.imageUrl(row.image),
      description: row.description, ingredients: row.ingredients ?? [], featured: row.featured,
      categorySlug: row.category_slug, categoryName: row.category_name, categorySubtitle: row.category_subtitle,
      categoryDescription: row.category_description, categoryImage: this.imageUrl(row.category_image)
    };
  }

  private requireAppwrite() {
    if (!this.appwrite) throw new Error('Appwrite client is unavailable outside the browser.');
    return this.appwrite;
  }

  private async verifyImageUrl(url: string): Promise<void> {
    const response = await fetch(url, { method: 'HEAD', credentials: 'omit' });
    if (!response.ok) throw new Error(`تعذر فتح رابط الصورة العام (HTTP ${response.status}). تحقق من صلاحيات القراءة في Appwrite Storage.`);
  }

  private errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'تعذر تحميل الكتالوج من Appwrite.'; }
}
