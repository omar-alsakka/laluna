# Supabase Product Administration Plan

## Context and decisions
- Target app: `laluna-coffe`, Angular 21 with SSR; routes are in `src/app/app.routes.ts`.
- Current catalog is static in `src/app/data/menu-data.ts`: 9 categories, category-local numeric product IDs, prices formatted as strings, ingredients, and featured flags. Category/detail pages and cart depend on these structures.
- Use Supabase for Postgres, Storage, and Auth. Create administrator accounts manually in Supabase; disable public sign-up. Maintain an explicit administrator allowlist keyed by Auth user ID, and enforce it in RLS (not only in the Angular route guard). Public catalog reads remain available.
- Preserve categories, ingredients, featured flags, and existing product data. Add a separately editable description, initially populated from existing ingredients. Product creation/editing includes category selection.
- Public routes must read the live catalog, including home, category, detail, and cart flows. Admin route is `/admin` and should not render the public navbar/footer.

## Files and steps
1. **Supabase schema and initial data**
   - Add a SQL migration/seed under a project-local `supabase/` directory defining categories and products, including UUID product IDs, numeric price, image URL, description, ingredients, and featured status.
   - Seed all current categories/products by translating `menu-data.ts`, preserving each existing display value and using joined ingredients as the initial description.
   - Add an administrator allowlist table and a narrowly scoped security-definer predicate (or equivalent non-recursive policy design). Enable RLS: anonymous/authenticated users may read public catalog data; only allowlisted authenticated users may insert/update/delete products and upload/manage files in the catalog Storage bucket. Never expose a service-role key.
   - Include manual setup steps for creating the private Auth user, inserting its user ID into the allowlist, disabling sign-up, and creating the public-read image bucket/policies.
2. **Supabase client and catalog services**
   - Add `@supabase/supabase-js`; add a typed client/service under `src/app/services/` for catalog CRUD, category reads, image upload, and sign-in/sign-out/session checks.
   - Add documented Angular environment configuration for project URL and anon/publishable key; these are public client values, not secrets. Keep admin authorization in Supabase RLS.
   - Align model types with persisted schema and adapt database numeric prices to the existing localized display format at the UI boundary.
3. **Admin page and route protection**
   - Add a standalone `/admin` component and dedicated HTML/SCSS, with responsive Arabic login, authorized session check, create/edit form, image upload or URL, category selection, product list, inline editing, deletion confirmation, loading, success, and understandable error states.
   - Add an Angular route guard for user experience and route metadata/layout handling so navbar/footer are absent on admin. The guard supplements, and does not replace, RLS.
4. **Replace static catalog consumers**
   - Refactor home, category, product detail, and any other catalog consumers to obtain data through the catalog service and expose loading/error/empty states without breaking existing layouts or translations.
   - Update product routes and cart identity handling from category-local numeric IDs to stable IDs so products from different categories cannot collide. Preserve order details and current price formatting.
   - Disable home prerender for the live-data route (currently `RenderMode.Prerender`) and use SSR/dynamic rendering appropriate to the app's Supabase client setup, avoiding build-time network access and browser-only APIs on the server.
5. **Validation and handoff**
   - Run Angular build and tests; add focused tests for catalog mapping, route guard, and loading/error behavior where existing test setup permits.
   - Verify manual scenarios: anonymous public reads succeed; non-allowlisted authenticated user cannot access admin operations; allowlisted user can CRUD and upload; changed data appears on public pages; invalid login, failed upload/network, and delete confirmation are handled.
   - Document required environment values and the Supabase dashboard/migration/seed setup in the final handoff; do not commit real credentials.

## Risks and boundaries
- A database/Auth/Storage-backed setup requires the user to create a Supabase project and configure credentials and an initial administrator; no existing backend or credentials were found.
- Public product images must be readable by visitors. Restrict writes to the allowlisted administrator and validate accepted image MIME types and size in the client and Storage policy.
- Existing routes use numeric product IDs and cart prices are parsed from formatted strings; migrate these deliberately to avoid route and cart regressions.
- SSR must not prerender live catalog data at build time or access browser storage during server rendering. Keep secrets server-side; the browser anon key is expected to be public and safe only with correct RLS.
