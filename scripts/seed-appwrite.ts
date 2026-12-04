import { Client, Databases, ID, Permission, Role, Storage } from 'node-appwrite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { InputFile } from 'node-appwrite/file';
import { categories } from '../src/app/data/menu-data.ts';

const endpoint = process.env['APPWRITE_ENDPOINT'];
const projectId = process.env['APPWRITE_PROJECT_ID'];
const apiKey = process.env['APPWRITE_API_KEY'];
if (!endpoint || !projectId || !apiKey) {
  throw new Error('Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY in the local shell.');
}

const DATABASE_ID = 'laluna-catalog';
const CATEGORIES_ID = 'categories';
const PRODUCTS_ID = 'products';
const AUDIT_LOGS_ID = 'audit-logs';
const DISCOUNTS_ID = 'discounts';
const BUCKET_ID = 'catalog-images';
const ADMIN_TEAM_ID = '6b112601002eef7eb34a';
const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
const databases = new Databases(client);
const storage = new Storage(client);

async function ensureResource<T>(load: () => Promise<T>, create: () => Promise<T>): Promise<T> {
  try { return await load(); }
  catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
    return await create();
  }
}

async function ensureAttribute(create: () => Promise<unknown>): Promise<void> {
  try { await create(); }
  catch (error) {
    if ((error as { code?: number }).code !== 409) throw error;
  }
}

async function createAttributes(): Promise<void> {
  for (const [key, size] of [['slug', 64], ['name', 128], ['subtitle', 128], ['description', 1024], ['image', 2048]] as const) {
    await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, CATEGORIES_ID, key, size, true));
  }
  await ensureAttribute(() => databases.createIntegerAttribute(DATABASE_ID, CATEGORIES_ID, 'sort_order', true));

  for (const [key, size] of [
    ['name', 128], ['image', 2048], ['description', 2048], ['category_id', 64], ['category_slug', 64],
    ['category_name', 128], ['category_subtitle', 128], ['category_description', 1024], ['category_image', 2048]
  ] as const) {
    await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, PRODUCTS_ID, key, size, true));
  }
  await ensureAttribute(() => databases.createIntegerAttribute(DATABASE_ID, PRODUCTS_ID, 'legacyId', false));
  await ensureAttribute(() => databases.createFloatAttribute(DATABASE_ID, PRODUCTS_ID, 'price', true));
  await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, PRODUCTS_ID, 'ingredients', 256, true, undefined, true));
  await ensureAttribute(() => databases.createBooleanAttribute(DATABASE_ID, PRODUCTS_ID, 'featured', true));

  await waitForAttributes(CATEGORIES_ID, ['slug', 'name', 'subtitle', 'description', 'image', 'sort_order']);
  await waitForAttributes(PRODUCTS_ID, ['legacyId', 'name', 'price', 'image', 'description', 'ingredients', 'featured', 'category_id', 'category_slug', 'category_name', 'category_subtitle', 'category_description', 'category_image']);
}

async function ensureAuditLogs(): Promise<void> {
  const permissions = [Permission.read(Role.team(ADMIN_TEAM_ID)), Permission.create(Role.team(ADMIN_TEAM_ID))];
  const collection = await ensureResource(
    () => databases.getCollection(DATABASE_ID, AUDIT_LOGS_ID),
    () => databases.createCollection(DATABASE_ID, AUDIT_LOGS_ID, 'Audit Logs', permissions, false)
  );
  await databases.updateCollection(DATABASE_ID, AUDIT_LOGS_ID, collection.name, permissions, false, true, true);

  for (const [key, size] of [['action', 32], ['productName', 256], ['categoryName', 128], ['details', 2048], ['adminName', 256], ['createdAt', 64]] as const) {
    await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, AUDIT_LOGS_ID, key, size, true));
  }
  await waitForAttributes(AUDIT_LOGS_ID, ['action', 'productName', 'categoryName', 'details', 'adminName', 'createdAt']);
  console.log(`Configured append-only ${AUDIT_LOGS_ID}: read/create(team:${ADMIN_TEAM_ID}) only.`);
}

async function ensureDiscounts(): Promise<void> {
  const permissions = [Permission.read(Role.any()), Permission.create(Role.team(ADMIN_TEAM_ID)), Permission.update(Role.team(ADMIN_TEAM_ID)), Permission.delete(Role.team(ADMIN_TEAM_ID))];
  const collection = await ensureResource(
    () => databases.getCollection(DATABASE_ID, DISCOUNTS_ID),
    () => databases.createCollection(DATABASE_ID, DISCOUNTS_ID, 'Discounts', permissions, false)
  );
  await databases.updateCollection(DATABASE_ID, DISCOUNTS_ID, collection.name, permissions, false, true, true);
  await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, DISCOUNTS_ID, 'targetType', 16, true));
  await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, DISCOUNTS_ID, 'targetIds', 64, true, undefined, true));
  await ensureAttribute(() => databases.createFloatAttribute(DATABASE_ID, DISCOUNTS_ID, 'percentage', true));
  await ensureAttribute(() => databases.createBooleanAttribute(DATABASE_ID, DISCOUNTS_ID, 'active', true));
  await ensureAttribute(() => databases.createStringAttribute(DATABASE_ID, DISCOUNTS_ID, 'createdAt', 64, true));
  await waitForAttributes(DISCOUNTS_ID, ['targetType', 'targetIds', 'percentage', 'active', 'createdAt']);
  console.log(`Configured ${DISCOUNTS_ID}: public read, team:${ADMIN_TEAM_ID} mutations.`);
}

async function waitForAttributes(collectionId: string, required: string[]): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt++) {
    const collection = await databases.getCollection(DATABASE_ID, collectionId);
    const ready = required.every((key) => collection.attributes.some((attribute) => attribute.key === key && attribute.status === 'available'));
    if (ready) return;
    await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  }
  throw new Error(`Timed out waiting for Appwrite attributes in ${collectionId}.`);
}

function localImagePath(image: string): string | null {
  if (/^(https?:|data:|blob:)/i.test(image)) return null;
  const assetPath = image.replace(/^\/?assets\//, '');
  const candidates = [
    resolve('src/assets', assetPath),
    resolve('public/assets', assetPath),
    resolve('laluna-coffe/src/assets', assetPath),
    resolve('laluna-coffe/public/assets', assetPath)
  ];
  return candidates.find(existsSync) ?? null;
}

async function uploadImage(image: string, cache: Map<string, string>): Promise<string> {
  if (/^https?:/i.test(image)) return image;
  const localPath = localImagePath(image);
  if (!localPath) return image.startsWith('/') ? image : `/assets/${image.replace(/^\/?assets\//, '')}`;
  const cached = cache.get(localPath);
  if (cached) return cached;
  const file = InputFile.fromPath(localPath, localPath.split(/[\\/]/).pop() ?? 'product-image');
  const uploaded = await storage.createFile(BUCKET_ID, ID.unique(), file, [
    Permission.read(Role.any()), Permission.update(Role.team(ADMIN_TEAM_ID)), Permission.delete(Role.team(ADMIN_TEAM_ID))
  ]);
  const url = `${endpoint.replace(/\/$/, '')}/storage/buckets/${BUCKET_ID}/files/${uploaded.$id}/view?project=${encodeURIComponent(projectId!)}`;
  cache.set(localPath, url);
  console.log(`Uploaded image ${file.filename}`);
  return url;
}

async function seed(): Promise<void> {
  await ensureResource(
    () => databases.get(DATABASE_ID),
    () => databases.create(DATABASE_ID, 'Laluna Catalog')
  );
  const collectionPermissions = [Permission.read(Role.any()), Permission.create(Role.team(ADMIN_TEAM_ID)), Permission.update(Role.team(ADMIN_TEAM_ID)), Permission.delete(Role.team(ADMIN_TEAM_ID))];
  const categoriesCollection = await ensureResource(
    () => databases.getCollection(DATABASE_ID, CATEGORIES_ID),
    () => databases.createCollection(DATABASE_ID, CATEGORIES_ID, 'Categories', collectionPermissions, false)
  );
  await databases.updateCollection(DATABASE_ID, CATEGORIES_ID, categoriesCollection.name, collectionPermissions, false, true, true);
  const productsCollection = await ensureResource(
    () => databases.getCollection(DATABASE_ID, PRODUCTS_ID),
    () => databases.createCollection(DATABASE_ID, PRODUCTS_ID, 'Products', collectionPermissions, false)
  );
  await databases.updateCollection(DATABASE_ID, PRODUCTS_ID, productsCollection.name, collectionPermissions, false, true, true);
  console.log(`Applied product collection permissions: read(any), create/update/delete(team:${ADMIN_TEAM_ID}); document security disabled.`);
  await createAttributes();
  await ensureAuditLogs();
  await ensureDiscounts();
  const bucketPermissions = [Permission.read(Role.any()), Permission.create(Role.team(ADMIN_TEAM_ID)), Permission.update(Role.team(ADMIN_TEAM_ID)), Permission.delete(Role.team(ADMIN_TEAM_ID))];
  let bucket;
  try { bucket = await storage.getBucket(BUCKET_ID); }
  catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
    bucket = null;
  }
  if (bucket) {
    await storage.updateBucket(BUCKET_ID, 'Catalog Images', bucketPermissions, false, true, MAX_IMAGE_SIZE, ['jpg', 'jpeg', 'png', 'webp', 'avif']);
  } else {
    await storage.createBucket(BUCKET_ID, 'Catalog Images', bucketPermissions, false, true, MAX_IMAGE_SIZE, ['jpg', 'jpeg', 'png', 'webp', 'avif']);
  }

  const images = new Map<string, string>();
  for (let index = 0; index < categories.length; index++) {
    const category = categories[index];
    const categoryImage = await uploadImage(category.image, images);
    const categoryData = { slug: category.slug, name: category.name, subtitle: category.subtitle, description: category.description, image: categoryImage, sort_order: index + 1 };
    let categoryDoc;
    try { categoryDoc = await databases.getDocument(DATABASE_ID, CATEGORIES_ID, category.slug); }
    catch (error) {
      if ((error as { code?: number }).code !== 404) throw error;
      categoryDoc = null;
    }
    categoryDoc = categoryDoc
      ? await databases.updateDocument(DATABASE_ID, CATEGORIES_ID, categoryDoc.$id, categoryData)
      : await databases.createDocument(DATABASE_ID, CATEGORIES_ID, category.slug, categoryData);

    for (const product of category.products) {
      const productImage = await uploadImage(product.image, images);
      const productDocumentId = `${category.slug}-${product.legacyId}`;
      const productData = {
        legacyId: product.legacyId, name: product.name, price: product.price, image: productImage,
        description: product.description, ingredients: product.ingredients, featured: Boolean(product.featured),
        category_id: categoryDoc.$id, category_slug: category.slug, category_name: category.name,
        category_subtitle: category.subtitle, category_description: category.description, category_image: categoryImage
      };
      try { await databases.getDocument(DATABASE_ID, PRODUCTS_ID, productDocumentId); }
      catch (error) {
        if ((error as { code?: number }).code !== 404) throw error;
        await databases.createDocument(DATABASE_ID, PRODUCTS_ID, productDocumentId, productData);
        continue;
      }
      await databases.updateDocument(DATABASE_ID, PRODUCTS_ID, productDocumentId, productData);
    }
    console.log(`Seeded ${category.products.length} products in ${category.slug}`);
  }
  console.log(`Seeded ${categories.reduce((count, category) => count + category.products.length, 0)} products and ${images.size} image files.`);
}

void seed().catch((error: unknown) => {
  const appwriteError = error as { code?: number; type?: string; message?: string };
  if (appwriteError.code === 401 && appwriteError.type === 'general_unauthorized_scope') {
    const missingScopes = appwriteError.message?.match(/missing scopes \((.*?)\)/)?.[1] ?? 'راجِع رسالة Appwrite';
    console.error(`مفتاح Appwrite لا يملك النطاق المطلوب: ${missingScopes}. أنشئ API key جديداً بالنطاقات الموضحة في appwrite/SETUP.md ثم أعد تشغيل npm run seed:appwrite.`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});
