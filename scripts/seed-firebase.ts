import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { categories } from '../src/app/data/menu-data.ts';

const projectId = process.env['FIREBASE_PROJECT_ID'] ?? 'laluna-admin';
const serviceAccountJson = process.env['FIREBASE_SERVICE_ACCOUNT_JSON'];
const serviceAccountPath = process.env['FIREBASE_SERVICE_ACCOUNT_PATH'];

function getCredential() {
  if (serviceAccountJson) {
    try { return cert(JSON.parse(serviceAccountJson) as Parameters<typeof cert>[0]); }
    catch { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid service-account JSON. Use FIREBASE_SERVICE_ACCOUNT_PATH instead if quoting the JSON in PowerShell is difficult.'); }
  }
  if (serviceAccountPath) {
    const path = resolve(serviceAccountPath);
    try { return cert(JSON.parse(readFileSync(path, 'utf8')) as Parameters<typeof cert>[0]); }
    catch { throw new Error(`Could not read a valid Firebase service-account JSON file at ${path}. Keep the file outside the repository.`); }
  }
  if (process.env['GOOGLE_APPLICATION_CREDENTIALS']) return applicationDefault();
  throw new Error([
    'Firebase Seed needs trusted server credentials; the browser firebaseConfig cannot authorize database writes.',
    'In Firebase Console create/download a service-account JSON, store it outside this repository, then set:',
    "$env:FIREBASE_SERVICE_ACCOUNT_PATH='C:\\secure\\laluna-admin-service-account.json'",
    "(or set GOOGLE_APPLICATION_CREDENTIALS to that file) and run npm run seed:firebase.",
    'Never paste the private key into source code, commit it, or add it to Vercel.'
  ].join('\n'));
}

const app = initializeApp({ credential: getCredential(), projectId });
const db = getFirestore(app);

async function seed(): Promise<void> {
  const batchSize = 400;
  let batch = db.batch();
  let writes = 0;
  const commitIfFull = async () => {
    if (writes >= batchSize) { await batch.commit(); batch = db.batch(); writes = 0; }
  };

  for (const [index, category] of categories.entries()) {
    const categoryRef = db.collection('categories').doc(category.slug);
    batch.set(categoryRef, {
      slug: category.slug, name: category.name, subtitle: category.subtitle, description: category.description,
      image: category.image, sortOrder: index
    }, { merge: true });
    writes++;
    await commitIfFull();

    for (const product of category.products) {
      const productRef = db.collection('products').doc(`${category.slug}-${product.legacyId}`);
      batch.set(productRef, {
        legacyId: product.legacyId, name: product.name, price: product.price, image: product.image,
        description: product.description, ingredients: product.ingredients, featured: Boolean(product.featured),
        categoryId: category.slug, categorySlug: category.slug, categoryName: category.name,
        categorySubtitle: category.subtitle, categoryDescription: category.description, categoryImage: category.image,
        seededAt: FieldValue.serverTimestamp()
      }, { merge: true });
      writes++;
      await commitIfFull();
    }
  }
  if (writes) await batch.commit();
  console.log(`Seeded ${categories.length} categories and ${categories.reduce((total, category) => total + category.products.length, 0)} products into ${projectId}.`);
}

void seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
