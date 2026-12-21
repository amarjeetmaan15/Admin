import type { UiLanguage } from '../types';

export function uiText(en: string, hi: string, pa: string, lang: UiLanguage): string {
  switch (lang) {
    case 'HI':
      return hi;
    case 'PA':
      return pa;
    default:
      return en;
  }
}

export const LANGUAGE_OPTIONS: Array<{ value: UiLanguage; label: string }> = [
  { value: 'EN', label: 'English' },
  { value: 'HI', label: 'हिन्दी' },
  { value: 'PA', label: 'ਪੰਜਾਬੀ' },
];
