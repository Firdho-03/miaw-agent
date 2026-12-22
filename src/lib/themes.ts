import type { ColorTheme } from '../types';

export interface ThemeOption {
  id: ColorTheme;
  name: string;
  hint: string;
  swatches: [string, string, string];
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    hint: 'Dark navy with blue and violet light',
    swatches: ['#0d1730', '#4c8dff', '#a78bfa'],
  },
  {
    id: 'daylight',
    name: 'Daylight',
    hint: 'Warm paper with terracotta ink',
    swatches: ['#fffdf8', '#c9542d', '#23796e'],
  },
  {
    id: 'sage',
    name: 'Sage',
    hint: 'Soft green study desk',
    swatches: ['#f2f8ee', '#3c7a54', '#1f7a70'],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    hint: 'Cool blue with sea-glass accents',
    swatches: ['#eff6fb', '#1f6fa8', '#157f8f'],
  },
  {
    id: 'lilac',
    name: 'Lilac',
    hint: 'Lavender calm with plum accents',
    swatches: ['#f6f2fc', '#6b4bc0', '#b84d85'],
  },
  {
    id: 'ember',
    name: 'Ember',
    hint: 'Dark charcoal with warm amber light',
    swatches: ['#211a16', '#f08a3c', '#5ecbb0'],
  },
];

export function themeOption(id: ColorTheme): ThemeOption {
  return THEME_OPTIONS.find((option) => option.id === id) ?? THEME_OPTIONS[0];
}

/** Put the selected theme on the html element so the CSS palette applies everywhere. */
export function applyTheme(id: ColorTheme): void {
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', id === 'midnight' || id === 'ember' ? '#0d1730' : '#f6f1e7');
}
