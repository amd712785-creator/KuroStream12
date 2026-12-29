import { useEffect, useState } from 'react';
import {
  ADVANCED_SETTINGS_EVENT,
  getAdvancedSettings,
  type AppLanguageOption,
  type DateFormatOption,
  type TimeFormatOption,
} from '@/src/services/advancedSettingsService';

export const APP_LANGUAGE_META: Array<{
  code: AppLanguageOption;
  label: string;
  nativeLabel: string;
  bcp47: string;
}> = [
  { code: 'en', label: 'English', nativeLabel: 'English', bcp47: 'en-US' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', bcp47: 'bn-BD' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', bcp47: 'es-ES' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語', bcp47: 'ja-JP' },
];

export type TranslationKey =
  | 'nav.home'
  | 'nav.anime'
  | 'nav.movies'
  | 'nav.films'
  | 'nav.series'
  | 'nav.collection'
  | 'nav.schedule'
  | 'nav.characters'
  | 'nav.community'
  | 'nav.search'
  | 'nav.profile'
  | 'nav.searchPlaceholder'
  | 'settings.title'
  | 'settings.myLibrary'
  | 'settings.advanced'
  | 'settings.continueWatching'
  | 'settings.watchlist'
  | 'settings.favorites'
  | 'settings.watchHistory'
  | 'settings.downloads'
  | 'settings.accountProfile'
  | 'settings.about'
  | 'settings.admin'
  | 'cat.languageRegion'
  | 'cat.notificationDelivery'
  | 'cat.labs'
  | 'cat.helpSupport'
  | 'common.save'
  | 'common.cancel'
  | 'common.refresh'
  | 'common.loading'
  | 'common.signIn';

const TRANSLATIONS: Record<AppLanguageOption, Record<TranslationKey, string>> = {
  en: {
    'nav.home': 'Home',
    'nav.anime': 'Anime',
    'nav.movies': 'Movies',
    'nav.films': 'Films',
    'nav.series': 'Series',
    'nav.collection': 'Collection',
    'nav.schedule': 'Schedule',
    'nav.characters': 'Characters',
    'nav.community': 'Community',
    'nav.search': 'Search',
    'nav.profile': 'Profile',
    'nav.searchPlaceholder': 'Search anime...',
    'settings.title': 'Settings',
    'settings.myLibrary': 'My Library',
    'settings.advanced': 'Advanced Settings',
    'settings.continueWatching': 'Continue Watching',
    'settings.watchlist': 'Watchlist',
    'settings.favorites': 'Favorites',
    'settings.watchHistory': 'Watch History',
    'settings.downloads': 'Downloads',
    'settings.accountProfile': 'Account & Profile',
    'settings.about': 'About CINEFLIX',
    'settings.admin': 'Admin Dashboard',
    'cat.languageRegion': 'Language & Region',
    'cat.notificationDelivery': 'Notification Delivery',
    'cat.labs': 'CINEFLIX Labs',
    'cat.helpSupport': 'Help & Support Center',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.refresh': 'Refresh',
    'common.loading': 'Loading...',
    'common.signIn': 'Sign In',
  },
  hi: {
    'nav.home': 'होम',
    'nav.anime': 'एनीमे',
    'nav.movies': 'मूवीज़',
    'nav.films': 'फ़िल्में',
    'nav.series': 'सीरीज़',
    'nav.collection': 'कलेक्शन',
    'nav.schedule': 'शेड्यूल',
    'nav.characters': 'किरदार',
    'nav.community': 'कम्युनिटी',
    'nav.search': 'खोजें',
    'nav.profile': 'प्रोफ़ाइल',
    'nav.searchPlaceholder': 'एनीमे खोजें...',
    'settings.title': 'सेटिंग्स',
    'settings.myLibrary': 'मेरी लाइब्रेरी',
    'settings.advanced': 'उन्नत सेटिंग्स',
    'settings.continueWatching': 'देखना जारी रखें',
    'settings.watchlist': 'वॉचलिस्ट',
    'settings.favorites': 'पसंदीदा',
    'settings.watchHistory': 'वॉच हिस्ट्री',
    'settings.downloads': 'डाउनलोड्स',
    'settings.accountProfile': 'खाता और प्रोफ़ाइल',
    'settings.about': 'CINEFLIX के बारे में',
    'settings.admin': 'एडमिन डैशबोर्ड',
    'cat.languageRegion': 'भाषा और क्षेत्र',
    'cat.notificationDelivery': 'नोटिफ़िकेशन डिलीवरी',
    'cat.labs': 'CINEFLIX लैब्स',
    'cat.helpSupport': 'सहायता केंद्र',
    'common.save': 'सहेजें',
    'common.cancel': 'रद्द करें',
    'common.refresh': 'रिफ़्रेश',
    'common.loading': 'लोड हो रहा है...',
    'common.signIn': 'साइन इन',
  },
  bn: {
    'nav.home': 'হোম',
    'nav.anime': 'অ্যানিমে',
    'nav.movies': 'মুভি',
    'nav.films': 'চলচ্চিত্র',
    'nav.series': 'সিরিজ',
    'nav.collection': 'সংগ্রহ',
    'nav.schedule': 'সময়সূচি',
    'nav.characters': 'চরিত্র',
    'nav.community': 'কমিউনিটি',
    'nav.search': 'খুঁজুন',
    'nav.profile': 'প্রোফাইল',
    'nav.searchPlaceholder': 'অ্যানিমে খুঁজুন...',
    'settings.title': 'সেটিংস',
    'settings.myLibrary': 'আমার লাইব্রেরি',
    'settings.advanced': 'অ্যাডভান্সড সেটিংস',
    'settings.continueWatching': 'দেখা চালিয়ে যান',
    'settings.watchlist': 'ওয়াচলিস্ট',
    'settings.favorites': 'প্রিয় তালিকা',
    'settings.watchHistory': 'দেখার ইতিহাস',
    'settings.downloads': 'ডাউনলোড',
    'settings.accountProfile': 'অ্যাকাউন্ট ও প্রোফাইল',
    'settings.about': 'CINEFLIX সম্পর্কে',
    'settings.admin': 'অ্যাডমিন ড্যাশবোর্ড',
    'cat.languageRegion': 'ভাষা ও অঞ্চল',
    'cat.notificationDelivery': 'নোটিফিকেশন ডেলিভারি',
    'cat.labs': 'CINEFLIX ল্যাবস',
    'cat.helpSupport': 'সহায়তা কেন্দ্র',
    'common.save': 'সংরক্ষণ',
    'common.cancel': 'বাতিল',
    'common.refresh': 'রিফ্রেশ',
    'common.loading': 'লোড হচ্ছে...',
    'common.signIn': 'সাইন ইন',
  },
  es: {
    'nav.home': 'Inicio',
    'nav.anime': 'Anime',
    'nav.movies': 'Películas',
    'nav.films': 'Cine',
    'nav.series': 'Series',
    'nav.collection': 'Colección',
    'nav.schedule': 'Calendario',
    'nav.characters': 'Personajes',
    'nav.community': 'Comunidad',
    'nav.search': 'Buscar',
    'nav.profile': 'Perfil',
    'nav.searchPlaceholder': 'Buscar anime...',
    'settings.title': 'Ajustes',
    'settings.myLibrary': 'Mi biblioteca',
    'settings.advanced': 'Ajustes avanzados',
    'settings.continueWatching': 'Seguir viendo',
    'settings.watchlist': 'Mi lista',
    'settings.favorites': 'Favoritos',
    'settings.watchHistory': 'Historial',
    'settings.downloads': 'Descargas',
    'settings.accountProfile': 'Cuenta y perfil',
    'settings.about': 'Acerca de CINEFLIX',
    'settings.admin': 'Panel de administración',
    'cat.languageRegion': 'Idioma y región',
    'cat.notificationDelivery': 'Entrega de notificaciones',
    'cat.labs': 'CINEFLIX Labs',
    'cat.helpSupport': 'Centro de ayuda',
    'common.save': 'Guardar',
    'common.cancel': 'Cancelar',
    'common.refresh': 'Actualizar',
    'common.loading': 'Cargando...',
    'common.signIn': 'Iniciar sesión',
  },
  ja: {
    'nav.home': 'ホーム',
    'nav.anime': 'アニメ',
    'nav.movies': '映画',
    'nav.films': '作品',
    'nav.series': 'シリーズ',
    'nav.collection': 'コレクション',
    'nav.schedule': '配信予定',
    'nav.characters': 'キャラクター',
    'nav.community': 'コミュニティ',
    'nav.search': '検索',
    'nav.profile': 'プロフィール',
    'nav.searchPlaceholder': 'アニメを検索...',
    'settings.title': '設定',
    'settings.myLibrary': 'マイライブラリ',
    'settings.advanced': '詳細設定',
    'settings.continueWatching': '視聴を続ける',
    'settings.watchlist': 'ウォッチリスト',
    'settings.favorites': 'お気に入り',
    'settings.watchHistory': '視聴履歴',
    'settings.downloads': 'ダウンロード',
    'settings.accountProfile': 'アカウントとプロフィール',
    'settings.about': 'CINEFLIX について',
    'settings.admin': '管理ダッシュボード',
    'cat.languageRegion': '言語と地域',
    'cat.notificationDelivery': '通知配信',
    'cat.labs': 'CINEFLIX ラボ',
    'cat.helpSupport': 'ヘルプ・サポート',
    'common.save': '保存',
    'common.cancel': 'キャンセル',
    'common.refresh': '更新',
    'common.loading': '読み込み中...',
    'common.signIn': 'サインイン',
  },
};

export function getBcp47ForAppLanguage(lang?: AppLanguageOption): string {
  const code = lang || getAdvancedSettings().locale.appLanguage;
  return APP_LANGUAGE_META.find((m) => m.code === code)?.bcp47 || 'en-US';
}

export function t(key: TranslationKey, lang?: AppLanguageOption): string {
  const code = lang || getAdvancedSettings().locale.appLanguage;
  return TRANSLATIONS[code]?.[key] || TRANSLATIONS.en[key] || key;
}

function toValidDate(input: Date | number | string): Date | null {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatAppDate(
  input: Date | number | string,
  overrideFormat?: DateFormatOption,
  overrideLang?: AppLanguageOption
): string {
  const date = toValidDate(input);
  if (!date) return '—';
  const loc = getAdvancedSettings().locale;
  const fmt = overrideFormat || loc.dateFormat;
  const bcp = getBcp47ForAppLanguage(overrideLang || loc.appLanguage);

  const dd = pad2(date.getDate());
  const mm = pad2(date.getMonth() + 1);
  const yyyy = date.getFullYear();

  switch (fmt) {
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${yyyy}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'DD MMM YYYY': {
      const month = date.toLocaleDateString(bcp, { month: 'short' });
      return `${dd} ${month} ${yyyy}`;
    }
    case 'auto':
    default:
      return date.toLocaleDateString(bcp, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
  }
}

export function formatAppTime(
  input: Date | number | string,
  overrideFormat?: TimeFormatOption,
  overrideLang?: AppLanguageOption
): string {
  const date = toValidDate(input);
  if (!date) return '—';
  const loc = getAdvancedSettings().locale;
  const fmt = overrideFormat || loc.timeFormat;
  const bcp = getBcp47ForAppLanguage(overrideLang || loc.appLanguage);

  if (fmt === '12h') {
    return date.toLocaleTimeString(bcp, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  if (fmt === '24h') {
    return date.toLocaleTimeString(bcp, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  return date.toLocaleTimeString(bcp, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatAppDateTime(
  input: Date | number | string,
  overrideDateFmt?: DateFormatOption,
  overrideTimeFmt?: TimeFormatOption,
  overrideLang?: AppLanguageOption
): string {
  const date = toValidDate(input);
  if (!date) return '—';
  return `${formatAppDate(date, overrideDateFmt, overrideLang)} · ${formatAppTime(date, overrideTimeFmt, overrideLang)}`;
}

export function useAppLocale() {
  const [locale, setLocale] = useState(() => getAdvancedSettings().locale);

  useEffect(() => {
    const sync = () => setLocale(getAdvancedSettings().locale);
    window.addEventListener(ADVANCED_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, sync);
  }, []);

  return {
    locale,
    t: (key: TranslationKey) => t(key, locale.appLanguage),
    formatDate: (input: Date | number | string) =>
      formatAppDate(input, locale.dateFormat, locale.appLanguage),
    formatTime: (input: Date | number | string) =>
      formatAppTime(input, locale.timeFormat, locale.appLanguage),
    formatDateTime: (input: Date | number | string) =>
      formatAppDateTime(input, locale.dateFormat, locale.timeFormat, locale.appLanguage),
  };
}
