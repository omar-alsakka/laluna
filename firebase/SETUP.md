# Firebase Setup

## Firebase Console

1. Select project `laluna-admin`. Enable **Authentication > Sign-in method > Email/Password**.
2. Under **Authentication > Users**, create accounts only for `abidal5366@gmail.com` and `lindasulimanstar@gmail.com`. Do not add a public sign-up flow. The UI also rejects every other email before Firebase sign-in.
3. Create a Firestore database. Deploy the rules in `firebase/firestore.rules`; public users can read the catalog and active discounts, while only the two approved emails can write catalog, discounts, or audit logs. Workbench drafts are private to the allowlist. Audit logs have no update/delete permission.
4. Add `localhost` and the production Vercel domain to **Authentication > Settings > Authorized domains**.

The Firebase web config in `src/app/services/firebase-client.ts` is public client configuration, not a server credential. Never put a Firebase service-account private key in browser code or Vercel client variables.

## Seed Existing Catalog

Run once from a trusted local shell. The browser `firebaseConfig` is public and deliberately cannot seed Firestore. Use a service-account JSON created in Firebase Console > Project settings > Service accounts, storing it outside the repository. The account needs Firestore write access. The script writes the existing 9 categories and 125 products; image paths stay as `/assets/img/...` and are served from the Angular `src/assets` bundle on Vercel.

PowerShell example with a service-account JSON held only in the current shell:

```powershell
$env:FIREBASE_PROJECT_ID='laluna-admin'
$env:FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account", ... }'
npm run seed:firebase
Remove-Item Env:FIREBASE_SERVICE_ACCOUNT_JSON
```

Recommended PowerShell method, which avoids JSON quoting:

```powershell
$env:FIREBASE_PROJECT_ID='laluna-admin'
$env:FIREBASE_SERVICE_ACCOUNT_PATH='C:\secure\laluna-admin-service-account.json'
npm run seed:firebase
Remove-Item Env:FIREBASE_SERVICE_ACCOUNT_PATH
```

Alternatively set `GOOGLE_APPLICATION_CREDENTIALS` to a credential file stored outside the repository, then run `npm run seed:firebase`. Never commit service-account credentials.

## Vercel

Use the repository root as the project root and `npm run build` as the build command. No service-account secret is needed in Vercel. Add the production domain to Firebase Authentication's authorized domains and deploy Firestore rules. Public catalog documents are fetched in the browser, so Firebase SDK services are not initialized during SSR.

## Firestore Collections

- `categories`: document ID is the category slug; fields include `slug`, `name`, `subtitle`, `description`, `image`, `sortOrder`.
- `products`: product details plus category metadata; `image` is a local `/assets/...` path or a compressed image Data URL created by the admin UI.
- `discounts`: `targetType`, `targetIds`, `percentage`, `active`, and timestamps.
- `auditLogs`: append-only activity with actor email, server timestamp, action, and details.
- `workbenchDrafts/catalog`: private, versioned employee draft. It is never published automatically; only a validated Excel import in `/admin` writes live products.

## Product Workbook V1

The `/workbench` route exports `laluna-products-v1.xlsx`. The first cell is `LALUNA_PRODUCT_WORKBOOK_V1`; the next row contains the exact columns `product_id`, `category_id`, `name`, `price_syp`, `description`, `ingredients`, `featured`, `needs_image`. Existing products retain their Firestore ID in the hidden identity column; new rows leave it blank. Categories use Firestore IDs. In `/admin`, the complete file is validated before any write, and any row error blocks the entire import. Products omitted from the workbook are unchanged, never deleted. Images are not stored in Excel; existing images are retained, and new/replacement images can be uploaded through the product editor after import.

Firestore free quotas are limited and subject to change; auth, database reads/writes, storage, and hosting usage can exceed free allowances. Verify current Firebase pricing/quota terms in the Firebase console before rollout; no unlimited-free usage is promised.

New admin images are resized to at most 800 pixels wide and encoded as WebP/JPEG under 150KB before being stored in Firestore. This keeps individual documents below Firestore's 1 MiB limit without Firebase Storage.
