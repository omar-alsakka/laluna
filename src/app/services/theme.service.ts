import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';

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
  '--color-main-section': string;
  '--color-main-section-rgb': string;
  '--color-page-bg': string;
  '--color-page-bg-rgb': string;
  '--color-page-icon': string;
  '--color-page-icon-rgb': string;
  '--floating-icon-filter': string;
  '--main-section-bg': string;
  '--main-section-border': string;
  '--main-section-shadow': string;
  '--bg-body': string;
  '--shadow-soft': string;
  '--shadow-strong': string;
}

export interface ThemePreset {
  id: ThemeId;
  nameAr: string;
  nameEn: string;
  colors: ThemeColors;
}

type ThemeOverrides = Record<ThemeId, Partial<ThemeColors>>;

const DEFAULT_THEME_COLORS: ThemeColors = {
  '--color-primary': '#171514',
  '--color-primary-rgb': '23, 21, 20',
  '--color-secondary': '#211c18',
  '--color-secondary-rgb': '33, 28, 24',
  '--color-surface': '#1b1716',
  '--color-surface-rgb': '27, 23, 22',
  '--color-muted': '#a68063',
  '--color-muted-rgb': '166, 128, 99',
  '--color-accent': '#fed233',
  '--color-accent-rgb': '254, 210, 51',
  '--color-accent-alt': '#eb8a00',
  '--color-accent-alt-rgb': '235, 138, 0',
  '--color-text': '#ffffff',
  '--color-text-rgb': '255, 255, 255',
  '--color-text-muted': 'rgba(255, 255, 255, 0.72)',
  '--color-text-warm': '#fff7ea',
  '--color-text-warm-rgb': '255, 247, 234',
  '--color-main-section': '#171514',
  '--color-main-section-rgb': '23, 21, 20',
  '--color-page-bg': '#171514',
  '--color-page-bg-rgb': '23, 21, 20',
  '--color-page-icon': '#fed233',
  '--color-page-icon-rgb': '254, 210, 51',
  '--floating-icon-filter': 'brightness(0) saturate(100%) invert(86%) sepia(91%) saturate(1040%) hue-rotate(338deg) brightness(104%) contrast(99%)',
  '--main-section-bg': 'radial-gradient(circle at 16% 18%, rgba(254, 210, 51, 0.12), transparent 18rem), linear-gradient(135deg, rgba(23, 21, 20, 0.96), rgba(23, 21, 20, 0.82))',
  '--main-section-border': '1px solid rgba(254, 210, 51, 0.1)',
  '--main-section-shadow': '0 18px 44px rgba(0, 0, 0, 0.22)',
  '--bg-body': 'radial-gradient(circle at 14% 0%, rgba(166, 128, 99, 0.28), transparent 26rem), radial-gradient(circle at 86% 12%, rgba(254, 210, 51, 0.12), transparent 22rem), linear-gradient(135deg, #171514 0%, #1b1716 46%, #211c18 100%)',
  '--shadow-soft': '0 18px 44px rgba(0, 0, 0, 0.22)',
  '--shadow-strong': '0 28px 74px rgba(0, 0, 0, 0.34)'
};

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'default',
    nameAr: 'الافتراضي',
    nameEn: 'Default',
    colors: DEFAULT_THEME_COLORS
  },
  {
    id: 'warm-terra',
    nameAr: 'تيرا دافئ',
    nameEn: 'Warm Terra',
    colors: {
      ...DEFAULT_THEME_COLORS,
      '--color-primary': '#7d5a4a',
      '--color-primary-rgb': '125, 90, 74',
      '--color-secondary': '#6b4d3f',
      '--color-secondary-rgb': '107, 77, 63',
      '--color-surface': '#7d5a4a',
      '--color-surface-rgb': '125, 90, 74',
      '--color-muted': '#dac7a2',
      '--color-muted-rgb': '218, 199, 162',
      '--color-accent': '#f37652',
      '--color-accent-rgb': '243, 118, 82',
      '--color-accent-alt': '#fdd72c',
      '--color-accent-alt-rgb': '253, 215, 44',
      '--color-text': '#d8d8d8',
      '--color-text-rgb': '216, 216, 216',
      '--color-text-muted': 'rgba(216, 216, 216, 0.72)',
      '--color-text-warm': '#dac7a2',
      '--color-text-warm-rgb': '218, 199, 162',
      '--color-main-section': '#7d5a4a',
      '--color-main-section-rgb': '125, 90, 74',
      '--color-page-bg': '#171514',
      '--color-page-bg-rgb': '23, 21, 20',
      '--color-page-icon': '#fed233',
      '--color-page-icon-rgb': '254, 210, 51',
      '--floating-icon-filter': 'brightness(0) saturate(100%) invert(86%) sepia(91%) saturate(1040%) hue-rotate(338deg) brightness(104%) contrast(99%)',
      '--main-section-bg': 'radial-gradient(circle at 16% 18%, rgba(254, 210, 51, 0.12), transparent 18rem), linear-gradient(135deg, rgba(23, 21, 20, 0.96), rgba(23, 21, 20, 0.82))',
      '--main-section-border': '1px solid rgba(254, 210, 51, 0.1)',
      '--main-section-shadow': '0 18px 44px rgba(0, 0, 0, 0.22)'
    }
  },
  {
    id: 'gray-terra',
    nameAr: 'تيرا رمادي',
    nameEn: 'Gray Terra',
    colors: {
      ...DEFAULT_THEME_COLORS,
      '--color-primary': '#7d5a4a',
      '--color-primary-rgb': '125, 90, 74',
      '--color-secondary': '#6b4d3f',
      '--color-secondary-rgb': '107, 77, 63',
      '--color-surface': '#7d5a4a',
      '--color-surface-rgb': '125, 90, 74',
      '--color-muted': '#dac7a2',
      '--color-muted-rgb': '218, 199, 162',
      '--color-accent': '#d8d8d8',
      '--color-accent-rgb': '216, 216, 216',
      '--color-accent-alt': '#f37652',
      '--color-accent-alt-rgb': '243, 118, 82',
      '--color-text': '#fdd72c',
      '--color-text-rgb': '253, 215, 44',
      '--color-text-muted': 'rgba(253, 215, 44, 0.72)',
      '--color-text-warm': '#dac7a2',
      '--color-text-warm-rgb': '218, 199, 162',
      '--color-main-section': '#7d5a4a',
      '--color-main-section-rgb': '125, 90, 74',
      '--color-page-bg': '#171514',
      '--color-page-bg-rgb': '23, 21, 20',
      '--color-page-icon': '#fed233',
      '--color-page-icon-rgb': '254, 210, 51',
      '--floating-icon-filter': 'brightness(0) saturate(100%) invert(86%) sepia(91%) saturate(1040%) hue-rotate(338deg) brightness(104%) contrast(99%)',
      '--main-section-bg': 'radial-gradient(circle at 16% 18%, rgba(254, 210, 51, 0.12), transparent 18rem), linear-gradient(135deg, rgba(23, 21, 20, 0.96), rgba(23, 21, 20, 0.82))',
      '--main-section-border': '1px solid rgba(254, 210, 51, 0.1)',
      '--main-section-shadow': '0 18px 44px rgba(0, 0, 0, 0.22)'
    }
  }
];

const STORAGE_THEME_ID = 'laluna-theme-id';
const STORAGE_THEME_ENABLED = 'laluna-theme-enabled';
const STORAGE_THEME_OVERRIDES = 'laluna-theme-overrides';
const THEME_CLASSES = ['theme-enabled', 'theme-default', 'theme-warm-terra', 'theme-gray-terra'];
const THEME_COLOR_KEYS = Object.keys(DEFAULT_THEME_COLORS) as (keyof ThemeColors)[];
const EMPTY_THEME_OVERRIDES: ThemeOverrides = {
  default: {},
  'warm-terra': {},
  'gray-terra': {}
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly enabled = signal(false);
  readonly activeThemeId = signal<ThemeId>('default');
  readonly themeOverrides = signal<ThemeOverrides>({ ...EMPTY_THEME_OVERRIDES });
  readonly presets = THEME_PRESETS;
  readonly activeTheme = computed(() => this.presets.find((preset) => preset.id === this.activeThemeId()) ?? this.presets[0]);
  readonly customOverrides = computed(() => this.themeOverrides()[this.activeThemeId()] ?? {});
  readonly activeColors = computed<ThemeColors>(() => ({ ...this.activeTheme().colors, ...this.customOverrides() }));

  constructor() {
    this.loadStoredTheme();

    effect(() => {
      const enabled = this.enabled();
      const preset = this.activeTheme();
      const overrides = this.themeOverrides();

      this.applyTheme(enabled, preset, overrides);
      this.persistTheme(enabled, preset.id, overrides);
    });
  }

  setTheme(themeId: ThemeId): void {
    if (!this.presets.some((preset) => preset.id === themeId)) {
      return;
    }

    this.activeThemeId.set(themeId);

    if (themeId !== 'default') {
      this.enable();
    }
  }

  cycleTheme(): void {
    const currentIndex = this.presets.findIndex((preset) => preset.id === this.activeThemeId());
    const nextPreset = this.presets[(currentIndex + 1) % this.presets.length] ?? this.presets[0];
    this.setTheme(nextPreset.id);
  }

  setColor(variable: keyof ThemeColors, value: string): void {
    this.setColors({ [variable]: value });
  }

  setColors(colors: Partial<ThemeColors>): void {
    const themeId = this.activeThemeId();
    this.themeOverrides.update((overrides) => ({
      ...overrides,
      [themeId]: {
        ...(overrides[themeId] ?? {}),
        ...colors
      }
    }));
  }

  resetToDefaults(): void {
    this.activeThemeId.set('default');
    this.themeOverrides.set({ ...EMPTY_THEME_OVERRIDES });
  }

  resetActiveThemeColors(): void {
    const themeId = this.activeThemeId();
    this.themeOverrides.update((overrides) => ({ ...overrides, [themeId]: {} }));
  }

  enable(): void {
    this.enabled.set(true);
  }

  disable(): void {
    this.enabled.set(false);
  }

  toggle(): void {
    this.enabled.update((enabled) => !enabled);
  }

  private loadStoredTheme(): void {
    if (!this.isBrowser) {
      return;
    }

    const themeId = window.localStorage.getItem(STORAGE_THEME_ID);
    if (this.isThemeId(themeId)) {
      this.activeThemeId.set(themeId);
    }

    this.enabled.set(window.localStorage.getItem(STORAGE_THEME_ENABLED) === 'true');

    const storedOverrides = window.localStorage.getItem(STORAGE_THEME_OVERRIDES);
    if (!storedOverrides) {
      return;
    }

    try {
      this.themeOverrides.set(this.parseStoredOverrides(JSON.parse(storedOverrides)));
    } catch {
      this.themeOverrides.set({ ...EMPTY_THEME_OVERRIDES });
    }
  }

  private applyTheme(enabled: boolean, preset: ThemePreset, overrides: ThemeOverrides): void {
    if (!this.isBrowser) {
      return;
    }

    const root = this.document.documentElement;
    root.classList.remove(...THEME_CLASSES);

    if (!enabled) {
      THEME_COLOR_KEYS.forEach((key) => root.style.removeProperty(key));
      root.classList.add('theme-default');
      return;
    }

    const colors = { ...preset.colors, ...(overrides[preset.id] ?? {}) };
    THEME_COLOR_KEYS.forEach((key) => root.style.setProperty(key, colors[key]));

    root.classList.add('theme-enabled', `theme-${preset.id}`);
  }

  private persistTheme(enabled: boolean, themeId: ThemeId, overrides: ThemeOverrides): void {
    if (!this.isBrowser) {
      return;
    }

    window.localStorage.setItem(STORAGE_THEME_ID, themeId);
    window.localStorage.setItem(STORAGE_THEME_ENABLED, String(enabled));
    window.localStorage.setItem(STORAGE_THEME_OVERRIDES, JSON.stringify(overrides));
  }

  private isThemeId(themeId: string | null): themeId is ThemeId {
    return this.presets.some((preset) => preset.id === themeId);
  }

  private parseStoredOverrides(value: unknown): ThemeOverrides {
    if (!value || typeof value !== 'object') {
      return { ...EMPTY_THEME_OVERRIDES };
    }

    const stored = value as Partial<ThemeOverrides> | Partial<ThemeColors>;
    if (this.hasThemeOverrideShape(stored)) {
      return {
        default: this.filterThemeColors(stored.default ?? {}),
        'warm-terra': this.filterThemeColors(stored['warm-terra'] ?? {}),
        'gray-terra': this.filterThemeColors(stored['gray-terra'] ?? {})
      };
    }

    return {
      ...EMPTY_THEME_OVERRIDES,
      [this.activeThemeId()]: this.filterThemeColors(stored as Partial<ThemeColors>)
    };
  }

  private hasThemeOverrideShape(value: Partial<ThemeOverrides> | Partial<ThemeColors>): value is Partial<ThemeOverrides> {
    return this.presets.some((preset) => preset.id in value);
  }

  private filterThemeColors(colors: Partial<ThemeColors>): Partial<ThemeColors> {
    return THEME_COLOR_KEYS.reduce<Partial<ThemeColors>>((filtered, key) => {
      const value = colors[key];
      if (typeof value === 'string') {
        filtered[key] = value;
      }

      return filtered;
    }, {});
  }
}
