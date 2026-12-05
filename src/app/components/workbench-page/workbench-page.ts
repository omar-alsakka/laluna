import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CatalogService, DraftProduct } from '../../services/catalog.service';

@Component({ selector: 'app-workbench-page', imports: [FormsModule], templateUrl: './workbench-page.html', styleUrl: './workbench-page.scss' })
export class WorkbenchPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly rows = signal<DraftProduct[]>([]);
  protected readonly search = signal('');
  protected readonly categoryFilter = signal('');
  protected readonly activeCategoryId = signal('');
  protected readonly selectedId = signal('');
  protected readonly version = signal(0);
  protected readonly basedOn = signal('');
  protected readonly status = signal('جارٍ تحميل المسودة...');
  protected readonly loaded = signal(false);
  protected readonly catalogChanged = signal(false);
  protected readonly darkMode = signal(this.readDarkMode());
  protected readonly importPreview = signal<Array<{ row: number; product: DraftProduct; action: 'إضافة' | 'تحديث' | 'مطابق' | 'خطأ'; issue?: string }>>([]);
  protected readonly importPending = signal<DraftProduct[]>([]);
  protected readonly activeCategoryRows = computed(() => this.rows().filter((row) => row.categoryId === this.activeCategoryId() && (!this.search() || `${row.name} ${row.description}`.toLocaleLowerCase().includes(this.search().toLocaleLowerCase()))));
  private saveTimer?: ReturnType<typeof setTimeout>;
  private saving = false;
  private initialized = false;
  private lastObservedRows = '';

  constructor() { void this.initialize(); effect(() => { const changedRows = this.rows(); const serialized = JSON.stringify(changedRows); if (this.loaded() && serialized !== this.lastObservedRows && !this.saving) { this.lastObservedRows = serialized; this.queueSave(changedRows); } }); }

  protected selected(): DraftProduct | undefined { return this.rows().find((row) => row.id === this.selectedId()); }
  protected toggleDarkMode(): void {
    this.darkMode.update((enabled) => !enabled);
    try { localStorage.setItem('laluna-workbench-dark-mode', String(this.darkMode())); } catch { /* Optional preference persistence. */ }
  }
  protected chooseCategory(id: string): void { this.activeCategoryId.set(id); this.selectedId.set(''); this.search.set(''); }
  protected categoryName(id: string): string { return this.catalog.categories().find((category) => category.id === id)?.name ?? 'اختر تصنيفاً'; }
  protected categoryCount(id: string): number { return this.rows().filter((row) => row.categoryId === id).length; }
  protected parseIngredients(value: string): string[] { return value.split(',').map((item) => item.trim()).filter(Boolean); }
  protected patch<K extends keyof DraftProduct>(key: K, value: DraftProduct[K]): void {
    const current = this.selected();
    if ((key === 'name' || key === 'categoryId') && current) {
      const name = key === 'name' ? String(value) : current.name;
      const categoryId = key === 'categoryId' ? String(value) : current.categoryId;
      const duplicate = this.rows().find((row) => row.id !== current.id && row.categoryId === categoryId && this.normalize(row.name) === this.normalize(name));
      if (duplicate) { this.status.set(`هذا الاسم موجود ضمن «${this.categoryName(categoryId)}». تم اختيار المنتج الموجود بدلاً من تكراره.`); this.selectedId.set(duplicate.id); return; }
      const category = this.catalog.categories().find((item) => item.id === categoryId);
      const liveDuplicate = category && name.trim() ? this.catalog.products().find((product) => product.id !== current.id && (product.categoryId === categoryId || product.categorySlug === category.slug) && this.normalize(product.name) === this.normalize(name)) : undefined;
      if (liveDuplicate) {
        let draftRow = this.rows().find((row) => row.id === liveDuplicate.id);
        if (!draftRow) { draftRow = this.fromProduct(liveDuplicate); this.rows.update((rows) => [...rows, draftRow!]); }
        this.status.set('المنتج موجود مسبقاً في المتجر. تم اختيار صفه الحالي في المسودة بدلاً من إنشاء نسخة.'); this.selectedId.set(liveDuplicate.id); return;
      }
    }
    this.rows.update((rows) => rows.map((row) => row.id === this.selectedId() ? { ...row, [key]: value } : row));
  }
  protected add(): void {
    const categoryId = this.activeCategoryId() || this.catalog.categories()[0]?.id || '';
    const draftDuplicate = this.rows().find((row) => row.categoryId === categoryId && row.id.startsWith('new:') && !row.name.trim());
    if (draftDuplicate) { this.selectedId.set(draftDuplicate.id); this.status.set('يوجد منتج جديد غير مكتمل في هذا التصنيف. أكمليه أولاً لتجنب التكرار.'); return; }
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
  protected async previewWorkbook(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.status.set('جارٍ قراءة ملف Excel...'); this.importPreview.set([]); this.importPending.set([]);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('حجم الملف يجب ألا يتجاوز 5 ميغابايت.');
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
      if (!data.length || data.length > 10002) throw new Error('الملف فارغ أو يحتوي على أكثر من 10,000 صف.');
      const headerIndex = data.findIndex((row) => row.some((cell) => this.headerKey(cell) === 'name') && row.some((cell) => this.headerKey(cell) === 'price'));
      if (headerIndex < 0) throw new Error('لم أجد صف العناوين. يجب أن يحتوي على عمود اسم وعمود سعر على الأقل.');
      const headers = data[headerIndex].map((cell) => this.headerKey(cell));
      const at = (row: unknown[], key: string): unknown => row[headers.indexOf(key)];
      const draftById = new Map(this.rows().map((row) => [row.id, row]));
      const preview: Array<{ row: number; product: DraftProduct; action: 'إضافة' | 'تحديث' | 'مطابق' | 'خطأ'; issue?: string }> = [];
      const pending: DraftProduct[] = [];
      const seen = new Set<string>();
      data.slice(headerIndex + 1).forEach((row, offset) => {
        if (row.every((cell) => cell === '' || cell == null)) return;
        const name = String(at(row, 'name') ?? '').trim();
        const priceValue = at(row, 'price');
        const price = typeof priceValue === 'number' ? priceValue : Number(String(priceValue ?? '').replace(/[\s,،]/g, ''));
        const categoryRaw = String(at(row, 'categoryId') ?? at(row, 'category') ?? '').trim();
        const category = this.catalog.categories().find((item) => item.id === categoryRaw || this.normalize(item.name) === this.normalize(categoryRaw) || this.normalize(item.slug) === this.normalize(categoryRaw));
        const suppliedId = String(at(row, 'id') ?? '').trim();
        const existingById = suppliedId ? draftById.get(suppliedId) : undefined;
        const liveMatches = !suppliedId && category ? this.catalog.products().filter((item) => (item.categoryId === category.id || item.categorySlug === category.slug) && this.normalize(item.name) === this.normalize(name)) : [];
        const draftMatches = !suppliedId && category ? this.rows().filter((item) => item.categoryId === category.id && this.normalize(item.name) === this.normalize(name)) : [];
        const sameName = liveMatches.length ? liveMatches : draftMatches;
        let issue = '';
        if (!name) issue = 'اسم المنتج مطلوب';
        else if (!Number.isFinite(price) || price < 0) issue = 'السعر غير صالح';
        else if (!category) issue = `التصنيف غير معروف: ${categoryRaw || 'فارغ'}`;
        else if (suppliedId && !existingById && !suppliedId.startsWith('new:')) issue = 'معرّف المنتج غير موجود';
        else if (sameName.length > 1) issue = 'وجدت أكثر من منتج بهذا الاسم والتصنيف؛ أضيفي product_id للصف لتحديده بأمان';
        else if (seen.has(suppliedId || `${category?.id}:${this.normalize(name)}`)) issue = 'المنتج مكرر داخل الملف';
        const liveMatch = sameName.length === 1 && 'categorySlug' in sameName[0] ? sameName[0] as import('../../models/product.model').CatalogProduct : undefined;
        const current: DraftProduct | undefined = existingById ?? (liveMatch ? this.rows().find((item) => item.id === liveMatch.id) ?? this.fromProduct(liveMatch) : sameName[0] as DraftProduct | undefined);
        const product: DraftProduct = {
          id: current?.id ?? (suppliedId.startsWith('new:') ? suppliedId : `new:${crypto.randomUUID()}`), categoryId: category?.id ?? '', name, price,
          description: String(at(row, 'description') ?? current?.description ?? ''),
          ingredients: String(at(row, 'ingredients') ?? '').trim() ? String(at(row, 'ingredients')).split(/[،,]/).map((part) => part.trim()).filter(Boolean) : current?.ingredients ?? [],
          featured: this.asBoolean(at(row, 'featured'), current?.featured ?? false), needsImage: current?.needsImage ?? true
        };
        const unchanged = current && current.categoryId === product.categoryId && current.name === product.name && current.price === product.price && current.description === product.description && JSON.stringify(current.ingredients) === JSON.stringify(product.ingredients) && current.featured === product.featured;
        const action = issue ? 'خطأ' : !current ? 'إضافة' : unchanged ? 'مطابق' : 'تحديث';
        preview.push({ row: headerIndex + offset + 2, product, action, issue });
        if (!issue && !unchanged) pending.push(product);
        seen.add(suppliedId || `${category?.id}:${this.normalize(name)}`);
      });
      if (!preview.length) throw new Error('لم أجد صفوف منتجات تحت العناوين.');
      if (preview.some((item) => item.issue)) { for (const item of preview) if (!item.issue) { item.issue = 'أوقِف الدمج بسبب أخطاء في الملف'; item.action = 'خطأ'; } pending.length = 0; }
      this.importPreview.set(preview); this.importPending.set(pending);
      this.status.set(`معاينة ${preview.length} صفاً من ${file.name}. لا يتم النشر للمتجر من هذه الخطوة.`);
    } catch (error) { this.status.set(error instanceof Error ? error.message : 'تعذرت قراءة الملف.'); }
    finally { input.value = ''; }
  }
  protected cancelImport(): void { this.importPreview.set([]); this.importPending.set([]); }
  protected applyImport(): void {
    if (!this.importPending().length || this.importPreview().some((item) => item.issue)) return;
    const changes = new Map(this.importPending().map((row) => [row.id, row]));
    this.rows.update((rows) => { const updated = rows.map((row) => changes.get(row.id) ?? row); const ids = new Set(updated.map((row) => row.id)); return [...updated, ...this.importPending().filter((row) => !ids.has(row.id))]; });
    this.activeCategoryId.set(''); this.selectedId.set(''); this.cancelImport(); this.status.set('تم دمج الصفوف في المسودة فقط. صدّري الملف ثم اعتمديه من لوحة الإدارة لنشر التغييرات.');
  }
  protected importCounts(): { additions: number; updates: number; errors: number } { const rows = this.importPreview(); return { additions: rows.filter((item) => item.action === 'إضافة').length, updates: rows.filter((item) => item.action === 'تحديث').length, errors: rows.filter((item) => item.action === 'خطأ').length }; }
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
  private readDarkMode(): boolean { try { return localStorage.getItem('laluna-workbench-dark-mode') === 'true'; } catch { return false; } }
  private normalize(value: string): string { return value.normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim(); }
  private headerKey(value: unknown): string { const key = this.normalize(String(value ?? '')).replace(/[_-]+/g, ' ').replace(/[()]/g, '').trim(); if (['id', 'product id', 'product_id', 'معرف المنتج', 'معرّف المنتج', 'كود المنتج'].includes(key)) return 'id'; if (['category id', 'category_id', 'categoryid', 'معرف التصنيف', 'كود التصنيف'].includes(key)) return 'categoryId'; if (['category', 'category name', 'التصنيف', 'التصنيف', 'القسم', 'الفئة'].includes(key)) return 'category'; if (['name', 'product', 'product name', 'item', 'اسم المنتج', 'المنتج', 'الصنف', 'اسم الصنف'].includes(key)) return 'name'; if (['price', 'price syp', 'new price', 'السعر', 'السعر الجديد', 'السعر ل س'].includes(key)) return 'price'; if (['description', 'الوصف'].includes(key)) return 'description'; if (['ingredients', 'المكونات'].includes(key)) return 'ingredients'; if (['featured', 'مميز', 'منتج مميز'].includes(key)) return 'featured'; return key; }
  private asBoolean(value: unknown, fallback: boolean): boolean { if (typeof value === 'boolean') return value; if (value === 1 || String(value).toLocaleLowerCase() === 'true' || String(value) === 'نعم') return true; if (value === 0 || String(value).toLocaleLowerCase() === 'false' || String(value) === 'لا') return false; return fallback; }
  private queueSave(rows: DraftProduct[]): void { clearTimeout(this.saveTimer); this.status.set('تغييرات غير محفوظة'); this.saveTimer = setTimeout(() => { void this.persist(rows); }, 800); }
  private async saveNow(): Promise<void> { await this.persist(this.rows()); }
  private async persist(rows: DraftProduct[]): Promise<void> {
    if (this.saving) return; this.saving = true; this.status.set('جارٍ الحفظ...');
    try { this.version.set(await this.catalog.saveDraft(rows, this.version(), this.basedOn())); this.status.set(`تم الحفظ · الإصدار ${this.version()}`); }
    catch (error) { this.status.set(error instanceof Error ? error.message : 'تعذر حفظ المسودة.'); }
    finally { this.saving = false; if (JSON.stringify(this.rows()) !== JSON.stringify(rows)) this.queueSave(this.rows()); }
  }
}
