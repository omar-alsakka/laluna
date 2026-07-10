import { Component, inject, signal } from '@angular/core';

import { LanguageService } from '../../services/language.service';
import { ThemeColors, ThemeService } from '../../services/theme.service';

interface PaletteColor {
  value: string;
  rgb: string;
  iconValue: string;
  iconRgb: string;
  iconFilter: string;
  sectionBackground: string;
  sectionBorder: string;
  sectionShadow: string;
}

interface PaletteGroup {
  id: 'background' | 'content' | 'accent';
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
  activeVariable: keyof ThemeColors;
}

const PALETTE_COLORS: readonly PaletteColor[] = [
  {
    value: '#d8d8d8',
    rgb: '216, 216, 216',
    iconValue: '#7d5a4a',
    iconRgb: '125, 90, 74',
    iconFilter: 'brightness(0) saturate(100%) invert(38%) sepia(13%) saturate(1229%) hue-rotate(335deg) brightness(94%) contrast(85%)',
    sectionBackground: 'radial-gradient(circle at 12% 18%, rgba(125, 90, 74, 0.18), transparent 18rem), linear-gradient(135deg, rgba(216, 216, 216, 0.92), rgba(218, 199, 162, 0.68))',
    sectionBorder: '1px solid rgba(125, 90, 74, 0.24)',
    sectionShadow: '0 24px 70px rgba(125, 90, 74, 0.2)'
  },
  {
    value: '#f37652',
    rgb: '243, 118, 82',
    iconValue: '#fdd72c',
    iconRgb: '253, 215, 44',
    iconFilter: 'brightness(0) saturate(100%) invert(88%) sepia(91%) saturate(999%) hue-rotate(337deg) brightness(105%) contrast(98%)',
    sectionBackground: 'radial-gradient(circle at 18% 14%, rgba(253, 215, 44, 0.2), transparent 18rem), linear-gradient(135deg, rgba(125, 90, 74, 0.94), rgba(243, 118, 82, 0.72))',
    sectionBorder: '1px solid rgba(253, 215, 44, 0.28)',
    sectionShadow: '0 26px 74px rgba(243, 118, 82, 0.24)'
  },
  {
    value: '#fdd72c',
    rgb: '253, 215, 44',
    iconValue: '#7d5a4a',
    iconRgb: '125, 90, 74',
    iconFilter: 'brightness(0) saturate(100%) invert(38%) sepia(13%) saturate(1229%) hue-rotate(335deg) brightness(94%) contrast(85%)',
    sectionBackground: 'radial-gradient(circle at 16% 18%, rgba(243, 118, 82, 0.16), transparent 18rem), linear-gradient(135deg, rgba(125, 90, 74, 0.88), rgba(218, 199, 162, 0.72))',
    sectionBorder: '1px solid rgba(125, 90, 74, 0.28)',
    sectionShadow: '0 24px 70px rgba(125, 90, 74, 0.22)'
  },
  {
    value: '#dac7a2',
    rgb: '218, 199, 162',
    iconValue: '#7d5a4a',
    iconRgb: '125, 90, 74',
    iconFilter: 'brightness(0) saturate(100%) invert(38%) sepia(13%) saturate(1229%) hue-rotate(335deg) brightness(94%) contrast(85%)',
    sectionBackground: 'radial-gradient(circle at 14% 16%, rgba(253, 215, 44, 0.14), transparent 18rem), linear-gradient(135deg, rgba(218, 199, 162, 0.88), rgba(125, 90, 74, 0.6))',
    sectionBorder: '1px solid rgba(125, 90, 74, 0.22)',
    sectionShadow: '0 24px 70px rgba(125, 90, 74, 0.2)'
  },
  {
    value: '#7d5a4a',
    rgb: '125, 90, 74',
    iconValue: '#fdd72c',
    iconRgb: '253, 215, 44',
    iconFilter: 'brightness(0) saturate(100%) invert(88%) sepia(91%) saturate(999%) hue-rotate(337deg) brightness(105%) contrast(98%)',
    sectionBackground: 'radial-gradient(circle at 16% 18%, rgba(253, 215, 44, 0.16), transparent 18rem), linear-gradient(135deg, rgba(23, 21, 20, 0.94), rgba(125, 90, 74, 0.78))',
    sectionBorder: '1px solid rgba(253, 215, 44, 0.18)',
    sectionShadow: '0 26px 76px rgba(0, 0, 0, 0.28)'
  }
];

const PALETTE_GROUPS: readonly PaletteGroup[] = [
  {
    id: 'background',
    labelAr: 'الثيم الأول',
    labelEn: 'Theme one',
    descriptionAr: 'خلفية الصفحة',
    descriptionEn: 'Background color',
    activeVariable: '--color-page-bg'
  },
  {
    id: 'content',
    labelAr: 'الثيم الثاني',
    labelEn: 'Theme two',
    descriptionAr: 'الأسماء والنصوص',
    descriptionEn: 'Names and text',
    activeVariable: '--color-text'
  },
  {
    id: 'accent',
    labelAr: 'الثيم الثالث',
    labelEn: 'Theme three',
    descriptionAr: 'الأزرار واللمسات',
    descriptionEn: 'Buttons and highlights',
    activeVariable: '--color-accent'
  }
];

@Component({
  selector: 'app-appearance-sidebar',
  templateUrl: './appearance-sidebar.html',
  styleUrl: './appearance-sidebar.scss'
})
export class AppearanceSidebar {
  protected readonly themeService = inject(ThemeService);
  protected readonly languageService = inject(LanguageService);
  protected readonly open = signal(false);
  protected readonly paletteColors = PALETTE_COLORS;
  protected readonly paletteGroups = PALETTE_GROUPS;

  protected toggleOpen(): void {
    this.open.update((open) => !open);
  }

  protected groupLabel(group: PaletteGroup): string {
    return this.languageService.isArabic() ? group.labelAr : group.labelEn;
  }

  protected groupDescription(group: PaletteGroup): string {
    return this.languageService.isArabic() ? group.descriptionAr : group.descriptionEn;
  }

  protected isActive(group: PaletteGroup, color: PaletteColor): boolean {
    return this.themeService.activeColors()[group.activeVariable].toLowerCase() === color.value;
  }

  protected customColorValue(group: PaletteGroup): string {
    return this.themeService.activeColors()[group.activeVariable];
  }

  protected applyCustomColor(group: PaletteGroup, value: string): void {
    const hex = this.normalizeHex(value);
    if (!hex) {
      return;
    }

    this.applyPaletteColor(group, this.createCustomPaletteColor(hex));
  }

  protected applyPaletteColor(group: PaletteGroup, color: PaletteColor): void {
    this.themeService.enable();

    if (group.id === 'background') {
      this.themeService.setColors({
        '--color-page-bg': color.value,
        '--color-page-bg-rgb': color.rgb,
        '--bg-body': `linear-gradient(270deg, rgba(${color.rgb}, 1) 0%, rgba(${color.rgb}, 0.88) 52%, rgba(${color.rgb}, 0.75) 100%)`,
        '--color-page-icon': color.iconValue,
        '--color-page-icon-rgb': color.iconRgb,
        '--floating-icon-filter': color.iconFilter,
        '--main-section-bg': color.sectionBackground,
        '--main-section-border': color.sectionBorder,
        '--main-section-shadow': color.sectionShadow
      });
      return;
    }

    if (group.id === 'content') {
      this.themeService.setColors({
        '--color-text': color.value,
        '--color-text-rgb': color.rgb,
        '--color-text-muted': `rgba(${color.rgb}, 0.72)`,
        '--color-text-warm': color.value,
        '--color-text-warm-rgb': color.rgb
      });
      return;
    }

    this.themeService.setColors({
      '--color-accent': color.value,
      '--color-accent-rgb': color.rgb,
      '--color-accent-alt': color.value,
      '--color-accent-alt-rgb': color.rgb,
      '--color-muted': color.value,
      '--color-muted-rgb': color.rgb
    });
  }

  protected resetCurrentTheme(): void {
    this.themeService.resetActiveThemeColors();
    this.themeService.enable();
  }

  private createCustomPaletteColor(value: string): PaletteColor {
    const rgb = this.hexToRgb(value);
    const light = this.isLightColor(value);
    const iconValue = light ? '#7d5a4a' : '#fdd72c';
    const iconRgb = light ? '125, 90, 74' : '253, 215, 44';
    const iconFilter = light
      ? 'brightness(0) saturate(100%) invert(38%) sepia(13%) saturate(1229%) hue-rotate(335deg) brightness(94%) contrast(85%)'
      : 'brightness(0) saturate(100%) invert(88%) sepia(91%) saturate(999%) hue-rotate(337deg) brightness(105%) contrast(98%)';

    return {
      value,
      rgb,
      iconValue,
      iconRgb,
      iconFilter,
      sectionBackground: `radial-gradient(circle at 16% 18%, rgba(${iconRgb}, 0.16), transparent 18rem), linear-gradient(135deg, rgba(${rgb}, ${light ? '0.84' : '0.94'}), rgba(${iconRgb}, ${light ? '0.36' : '0.28'}))`,
      sectionBorder: `1px solid rgba(${iconRgb}, ${light ? '0.26' : '0.2'})`,
      sectionShadow: `0 26px 76px rgba(${rgb}, ${light ? '0.18' : '0.28'})`
    };
  }

  private normalizeHex(value: string): string | null {
    const trimmed = value.trim();
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;

    if (/^#[0-9a-f]{3}$/i.test(withHash)) {
      return `#${withHash.slice(1).split('').map((char) => char + char).join('')}`.toLowerCase();
    }

    if (/^#[0-9a-f]{6}$/i.test(withHash)) {
      return withHash.toLowerCase();
    }

    return null;
  }

  private hexToRgb(hex: string): string {
    const number = Number.parseInt(hex.slice(1), 16);
    const red = (number >> 16) & 255;
    const green = (number >> 8) & 255;
    const blue = number & 255;

    return `${red}, ${green}, ${blue}`;
  }

  private isLightColor(hex: string): boolean {
    const [red, green, blue] = this.hexToRgb(hex).split(', ').map(Number);
    return (red * 299 + green * 587 + blue * 114) / 1000 > 160;
  }
}
