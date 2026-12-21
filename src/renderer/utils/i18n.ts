import type { AppSettings } from '../../shared/settings';

export type AppLanguage = AppSettings['general']['language'];

const LOCALE_MAP: Record<AppLanguage, string> = {
  'English (US)': 'en-US',
  'English (UK)': 'en-GB',
  Hindi: 'hi-IN',
  German: 'de-DE',
  Japanese: 'ja-JP',
};

const DICTIONARY: Record<AppLanguage, Record<string, string>> = {
  'English (US)': {
    Dashboard: 'Dashboard',
    'My Tasks': 'My Tasks',
    Projects: 'Projects',
    Notes: 'Notes',
    'File Explorer': 'File Explorer',
    Calendar: 'Calendar',
    'Desktop Widgets': 'Desktop Widgets',
    Settings: 'Settings',
    'Good Morning': 'Good Morning',
    'Good Afternoon': 'Good Afternoon',
    'Good Evening': 'Good Evening',
    'Good Night': 'Good Night',
    'Welcome back': 'Welcome back',
  },
  'English (UK)': {
    Dashboard: 'Dashboard',
    'My Tasks': 'My Tasks',
    Projects: 'Projects',
    Notes: 'Notes',
    'File Explorer': 'File Explorer',
    Calendar: 'Calendar',
    'Desktop Widgets': 'Desktop Widgets',
    Settings: 'Settings',
    'Good Morning': 'Good Morning',
    'Good Afternoon': 'Good Afternoon',
    'Good Evening': 'Good Evening',
    'Good Night': 'Good Night',
    'Welcome back': 'Welcome back',
  },
  Hindi: {
    Dashboard: 'डैशबोर्ड',
    'My Tasks': 'मेरे कार्य',
    Projects: 'प्रोजेक्ट्स',
    Notes: 'नोट्स',
    'File Explorer': 'फ़ाइल एक्सप्लोरर',
    Calendar: 'कैलेंडर',
    'Desktop Widgets': 'डेस्कटॉप विजेट्स',
    Settings: 'सेटिंग्स',
    'Good Morning': 'सुप्रभात',
    'Good Afternoon': 'शुभ दोपहर',
    'Good Evening': 'शुभ संध्या',
    'Good Night': 'शुभ रात्रि',
    'Welcome back': 'वापसी पर स्वागत है',
  },
  German: {
    Dashboard: 'Dashboard',
    'My Tasks': 'Meine Aufgaben',
    Projects: 'Projekte',
    Notes: 'Notizen',
    'File Explorer': 'Datei-Explorer',
    Calendar: 'Kalender',
    'Desktop Widgets': 'Desktop-Widgets',
    Settings: 'Einstellungen',
    'Good Morning': 'Guten Morgen',
    'Good Afternoon': 'Guten Tag',
    'Good Evening': 'Guten Abend',
    'Good Night': 'Gute Nacht',
    'Welcome back': 'Willkommen zurück',
  },
  Japanese: {
    Dashboard: 'ダッシュボード',
    'My Tasks': 'マイタスク',
    Projects: 'プロジェクト',
    Notes: 'ノート',
    'File Explorer': 'ファイルエクスプローラー',
    Calendar: 'カレンダー',
    'Desktop Widgets': 'デスクトップウィジェット',
    Settings: '設定',
    'Good Morning': 'おはようございます',
    'Good Afternoon': 'こんにちは',
    'Good Evening': 'こんばんは',
    'Good Night': 'おやすみなさい',
    'Welcome back': 'おかえりなさい',
  },
};

export function getLanguageLocale(language?: AppLanguage): string {
  if (!language) return 'en-US';
  return LOCALE_MAP[language] ?? 'en-US';
}

export function translateLabel(key: string, language?: AppLanguage): string {
  if (!language) return key;
  return DICTIONARY[language]?.[key] ?? key;
}
