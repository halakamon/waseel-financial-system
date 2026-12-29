import { I18nManager } from 'react-native';
import ar from './locales/ar.json';
import en from './locales/en.json';

const locales = { ar, en };
const language: keyof typeof locales = 'ar';

// اتجاه من اليمين لليسار. بيتطبق بعد إعادة تشغيل التطبيق كاملاً
I18nManager.allowRTL(language === 'ar');
I18nManager.forceRTL(language === 'ar');

// t('tabs.home') بترجع النص من ملف اللغة
export function t(key: string): string {
  const value = key.split('.').reduce<any>((obj, part) => obj?.[part], locales[language]);
  return typeof value === 'string' ? value : key;
}
