# Color Theme Feature Plan

## Goal

Add a controllable color theme feature to `laluna-coffe`, an Angular 21 standalone + SSR app. The app should support 3 preset palettes, allow later color adjustment, persist the selected theme, and allow the whole runtime theme feature to be disabled so the CSS defaults take over.

## Confirmed Decisions

| Topic | Decision |
|---|---|
| Theme count | 3 built-in themes |
| Theme 1 | Existing/default app colors |
| Theme 2 | Use provided colors with Mapping A |
| Theme 3 | Same Mapping A role order, using the third-theme color order |
| Background behavior | Theme 2 and Theme 3 should change component backgrounds |
| Current `app.scss` transparent overrides | Keep as part of the default theme only; do not force transparent backgrounds for Theme 2/3 |
| Runtime implementation | Angular signal-based `ThemeService` |
| Persistence | `localStorage` |
| SSR | Must guard all `document` and `localStorage` access |
| UI | Add a minimal navbar control to cycle themes and enable/disable theming |
| Color editor | Out of scope for first implementation, but service API should support later adjustment |

## Theme Palettes

### Theme 1: Default

This is the current palette from `src/styles.scss`.

| CSS Variable | Value |
|---|---|
| `--color-primary` | `#171514` |
| `--color-secondary` | `#211c18` |
| `--color-surface` | `#1b1716` |
| `--color-muted` | `#a68063` |
| `--color-accent` | `#fed233` |
| `--color-accent-alt` | `#eb8a00` |
| `--color-text` | `#ffffff` |
| `--color-text-muted` | `rgba(255, 255, 255, 0.72)` |
| `--color-text-warm` | `#fff7ea` |
| `--shadow-soft` | `0 18px 44px rgba(0, 0, 0, 0.22)` |
| `--shadow-strong` | `0 28px 74px rgba(0, 0, 0, 0.34)` |

Default theme should keep the transparent component background behavior currently enforced in `src/app/app.scss`.

### Theme 2: Warm Terra

Use Mapping A chosen by the user.

| Role | CSS Variable | Value |
|---|---|---|
| Background/main | `--color-primary` | `#7d5a4a` |
| Background/card | `--color-secondary` | derived darker brown, recommended `#6b4d3f` |
| Background/surface | `--color-surface` | `#7d5a4a` |
| Main accent/buttons/badges | `--color-accent` | `#f37652` |
| Secondary accent/highlights | `--color-accent-alt` | `#fdd72c` |
| Main text | `--color-text` | `#d8d8d8` |
| Muted/sand | `--color-muted` | `#dac7a2` |
| Muted text | `--color-text-muted` | `rgba(216, 216, 216, 0.72)` |
| Warm footer text | `--color-text-warm` | `#dac7a2` |

### Theme 3: Gray Terra

Use the same role order as Theme 2, but with the third list order: `#d8d8d8`, `#f37652`, `#fdd72c`, `#dac7a2`, `#7d5a4a`.

| Role | CSS Variable | Value |
|---|---|---|
| Background/main | `--color-primary` | `#7d5a4a` |
| Background/card | `--color-secondary` | derived darker brown, recommended `#6b4d3f` |
| Background/surface | `--color-surface` | `#7d5a4a` |
| Main accent/buttons/badges | `--color-accent` | `#d8d8d8` |
| Secondary accent/highlights | `--color-accent-alt` | `#f37652` |
| Main text | `--color-text` | `#fdd72c` |
| Muted/sand | `--color-muted` | `#dac7a2` |
| Muted text | `--color-text-muted` | `rgba(253, 215, 44, 0.72)` |
| Warm footer text | `--color-text-warm` | `#dac7a2` |

## Required CSS Variable Model

Update `src/styles.scss` so all themeable colors are represented by variables.

Keep or add these variables:

```scss
:root {
  --color-primary: #171514;
  --color-primary-rgb: 23, 21, 20;
  --color-secondary: #211c18;
  --color-secondary-rgb: 33, 28, 24;
  --color-surface: #1b1716;
  --color-surface-rgb: 27, 23, 22;
  --color-muted: #a68063;
  --color-muted-rgb: 166, 128, 99;
  --color-accent: #fed233;
  --color-accent-rgb: 254, 210, 51;
  --color-accent-alt: #eb8a00;
  --color-accent-alt-rgb: 235, 138, 0;
  --color-text: #ffffff;
  --color-text-rgb: 255, 255, 255;
  --color-text-muted: rgba(255, 255, 255, 0.72);
  --color-text-warm: #fff7ea;
  --color-text-warm-rgb: 255, 247, 234;
  --shadow-soft: 0 18px 44px rgba(0, 0, 0, 0.22);
  --shadow-strong: 0 28px 74px rgba(0, 0, 0, 0.34);
  --bg-body: radial-gradient(circle at 14% 0%, rgba(var(--color-muted-rgb), 0.28), transparent 26rem), radial-gradient(circle at 86% 12%, rgba(var(--color-accent-rgb), 0.12), transparent 22rem), linear-gradient(135deg, var(--color-primary) 0%, var(--color-surface) 46%, var(--color-secondary) 100%);
}
```

Replace `--color-orange` with `--color-accent-alt`, or keep `--color-orange` as an alias only if avoiding broad changes is simpler:

```scss
--color-orange: var(--color-accent-alt);
```

Replace duplicate variables:

| Current Variable | Replacement |
|---|---|
| `--color-bg` | `--color-primary` |
| `--color-card` | `--color-secondary` |

## CSS Normalization Tasks

Replace hardcoded theme colors in all SCSS files with variables.

Files to update:

| File | Main Work |
|---|---|
| `laluna-coffe/src/styles.scss` | Add/clean variables, define `--bg-body`, replace body gradients with variables |
| `laluna-coffe/src/app/app.scss` | Scope transparent overrides to default theme only |
| `laluna-coffe/src/app/components/navbar/navbar.scss` | Replace hardcoded colors, add theme button styling |
| `laluna-coffe/src/app/components/footer/footer.scss` | Replace warm white, accent border, footer bg colors |
| `laluna-coffe/src/app/components/home/home.scss` | Replace hero overlays, card overlays, borders, text colors |
| `laluna-coffe/src/app/components/category-page/category-page.scss` | Replace hero/card/quantity/product hardcoded colors |
| `laluna-coffe/src/app/components/product-page/product-page.scss` | Replace detail panel, price, quantity, ingredients hardcoded colors |
| `laluna-coffe/src/app/components/cart-page/cart-page.scss` | Replace cart panel, item, quantity, button hardcoded colors |

Use these mappings:

| Hardcoded Pattern | Replacement |
|---|---|
| `#ffffff` | `var(--color-text)` |
| `#fff7ea` | `var(--color-text-warm)` |
| `rgba(255, 255, 255, X)` | `rgba(var(--color-text-rgb), X)` |
| `rgba(255, 248, 234, X)` | `rgba(var(--color-text-warm-rgb), X)` |
| `#171514` | `var(--color-primary)` |
| `#211c18` | `var(--color-secondary)` |
| `#1b1716` | `var(--color-surface)` |
| `rgba(23, 21, 20, X)` | `rgba(var(--color-primary-rgb), X)` |
| `rgba(33, 28, 24, X)` | `rgba(var(--color-secondary-rgb), X)` |
| `rgba(27, 23, 22, X)` | `rgba(var(--color-surface-rgb), X)` |
| `rgba(166, 128, 99, X)` | `rgba(var(--color-muted-rgb), X)` |
| `rgba(254, 210, 51, X)` | `rgba(var(--color-accent-rgb), X)` unless visually intended as secondary accent |
| `rgba(111, 67, 38, X)` | replace with `rgba(var(--color-primary-rgb), X)` or `rgba(var(--color-muted-rgb), X)` after visual check |
| `rgba(20, 10, 6, X)` | replace with shadow variable or `rgba(0, 0, 0, X)` if it is only a shadow |

Leave non-theme black shadows like `rgba(0, 0, 0, X)` as-is unless they are part of an accent glow.

## Default-Only Transparent Backgrounds

The current `src/app/app.scss` applies `background: transparent` and `box-shadow: none` to major components using `::ng-deep`. This must be conditional.

Recommended implementation:

1. Move these overrides from `app.scss` to `styles.scss` as global selectors scoped by `html.theme-default`.
2. Keep the same selector list so the default look remains unchanged.
3. When Theme 2 or Theme 3 is active, remove `theme-default` from `<html>` so component backgrounds become visible.

Target behavior:

| Theme State | `<html>` class | Background behavior |
|---|---|---|
| Feature disabled | `theme-default` | CSS defaults and transparent overrides apply |
| Theme 1 enabled | `theme-default theme-enabled` | Same as current/default look |
| Theme 2 enabled | `theme-enabled theme-warm-terra` | Component backgrounds show |
| Theme 3 enabled | `theme-enabled theme-gray-terra` | Component backgrounds show |

## ThemeService Design

Create `laluna-coffe/src/app/services/theme.service.ts`.

Public types:

```ts
export type ThemeId = 'default' | 'warm-terra' | 'gray-terra';

export interface ThemeColors {
  '--color-primary': string;
  '--color-primary-rgb': string;
  '--color-secondary': string;
  '--color-secondary-rgb': string;
  '--color-surface': string;
  '--color-surface-rgb': string;
  '--color-muted': string;
  '--color-muted-rgb': string;
  '--color-accent': string;
  '--color-accent-rgb': string;
  '--color-accent-alt': string;
  '--color-accent-alt-rgb': string;
  '--color-text': string;
  '--color-text-rgb': string;
  '--color-text-muted': string;
  '--color-text-warm': string;
  '--color-text-warm-rgb': string;
  '--shadow-soft': string;
  '--shadow-strong': string;
}

export interface ThemePreset {
  id: ThemeId;
  nameAr: string;
  nameEn: string;
  colors: ThemeColors;
}
```

Service API:

```ts
readonly enabled = signal(false);
readonly activeThemeId = signal<ThemeId>('default');
readonly customOverrides = signal<Partial<ThemeColors>>({});
readonly presets: readonly ThemePreset[] = THEME_PRESETS;
readonly activeTheme = computed(() => ...);

setTheme(themeId: ThemeId): void;
cycleTheme(): void;
setColor(variable: keyof ThemeColors, value: string): void;
setColors(colors: Partial<ThemeColors>): void;
resetToDefaults(): void;
enable(): void;
disable(): void;
toggle(): void;
```

Persistence keys:

| Key | Value |
|---|---|
| `laluna-theme-id` | selected `ThemeId` |
| `laluna-theme-enabled` | `'true'` or `'false'` |
| `laluna-theme-overrides` | JSON object of custom variable overrides |

Runtime rules:

1. Default initial state: `enabled=false`, `activeThemeId='default'`.
2. If disabled, remove runtime CSS variable overrides from `<html>` and apply `theme-default` class.
3. If enabled, apply active preset variables plus custom overrides using `document.documentElement.style.setProperty()`.
4. Selecting Theme 2 or Theme 3 from the navbar should call `enable()` automatically.
5. `resetToDefaults()` should set `activeThemeId='default'`, clear custom overrides, and keep the feature enabled only if it was already enabled.
6. `disable()` should preserve the last selected theme in localStorage so re-enabling restores it.
7. All DOM/storage access must be browser-only via `isPlatformBrowser(inject(PLATFORM_ID))` or `afterNextRender`.
8. Add/remove classes on `<html>`: `theme-enabled`, `theme-default`, `theme-warm-terra`, `theme-gray-terra`.

Initialization:

1. Inject `ThemeService` in `laluna-coffe/src/app/app.ts` so it initializes at startup.
2. The app component currently imports `Component` and `signal`; it will also need `inject` and the new service import.

## Navbar UI

Update these files:

| File | Change |
|---|---|
| `src/app/components/navbar/navbar.ts` | Inject `ThemeService`, expose `cycleTheme()`, `toggleThemeEnabled()`, and display label helpers |
| `src/app/components/navbar/navbar.html` | Add theme button(s) inside `.nav-actions` next to language toggle |
| `src/app/components/navbar/navbar.scss` | Reuse `.language-toggle` styling for theme buttons |

Recommended minimal UI:

1. Add one cycle button: Arabic label `الثيم` and English label `Theme`, plus current theme name.
2. Add one enable/disable button or make the same button enable automatically and cycle through themes.
3. For simplicity, implement two buttons: `.theme-toggle` for enable/disable and `.theme-cycle` for cycling presets.
4. On mobile, buttons should follow the existing `.language-toggle` full-width behavior.

Suggested methods in `Navbar`:

```ts
protected readonly themeService = inject(ThemeService);

protected cycleTheme(): void {
  this.themeService.enable();
  this.themeService.cycleTheme();
  this.closeMenu();
}

protected toggleThemeEnabled(): void {
  this.themeService.toggle();
  this.closeMenu();
}
```

## Implementation Order

1. Normalize `styles.scss` variables and body background.
2. Replace `--color-card` usages with `--color-secondary`; replace `--color-bg` if any usage exists.
3. Replace hardcoded theme colors in all component SCSS files using the mapping table above.
4. Move or scope `app.scss` transparent overrides under `html.theme-default`.
5. Create `ThemeService` with presets, signals, localStorage, and SSR guards.
6. Inject `ThemeService` in `App` to initialize it.
7. Add navbar buttons and styles.
8. Run validation commands and visually inspect all routes.

## Validation

Run these checks after implementation:

```powershell
npm run build
```

Search for remaining hardcoded theme colors:

```powershell
rg "#ffffff|#fff7ea|#171514|#211c18|#1b1716|rgba\(23, 21, 20|rgba\(33, 28, 24|rgba\(27, 23, 22|rgba\(166, 128, 99|rgba\(254, 210, 51|rgba\(255, 255, 255|rgba\(255, 248, 234" "laluna-coffe/src" -g "*.scss"
```

Expected result:

1. Remaining matches should only be in `src/styles.scss` variable defaults or in explicitly non-theme shadow values.
2. App should build without SSR errors.
3. On first load, the app should look like the current default theme.
4. Theme 2 should change backgrounds to brown, accents to coral, text to light gray, and secondary highlight to yellow.
5. Theme 3 should change backgrounds to brown, accents to light gray, text to yellow, and secondary highlight to coral.
6. Disabling the theme feature should restore CSS defaults and the default transparent background behavior.
7. Reloading the page should preserve enabled/disabled state and selected theme.
8. Language toggle and mobile menu should continue to work.
9. Verify routes `/`, `/cart`, `/category/:slug`, and `/category/:categorySlug/product/:productId`.

## Risks

| Risk | Handling |
|---|---|
| Theme 2/3 component backgrounds do not show | Ensure `app.scss` transparent overrides only apply under `html.theme-default` |
| SSR crash from `document` or `localStorage` | Guard all DOM/storage calls with browser checks |
| Short flash of default theme before localStorage applies | Acceptable for first version; can later add inline preboot script if needed |
| Some hardcoded color remains | Run the `rg` validation query and replace remaining theme colors |
| Theme 3 readability varies by component | Use visual QA; if needed, keep `#fdd72c` for headings/labels and use `#d8d8d8` for body copy while preserving the chosen palette |

## Out Of Scope

1. Full color picker/editor UI.
2. Per-component custom themes.
3. Backend persistence.
4. Animation between themes.
5. Reworking duplicated floating-icon SCSS.
