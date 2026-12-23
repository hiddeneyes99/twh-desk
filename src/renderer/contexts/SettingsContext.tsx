import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../../shared/settings';
import { getLanguageLocale } from '../utils/i18n';

const ACCENT_HEX_MAP: Record<string, string> = {
  purple: '#7545F5',
  blue: '#3B82F6',
  cyan: '#36C5F0',
  green: '#34D399',
};

interface SettingsContextValue {
  settings: AppSettings;
  loading: boolean;
  saving: boolean;
  isLight: boolean;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  replaceSettings: (next: AppSettings) => void;
  resetSettings: () => Promise<AppSettings | null>;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_APP_SETTINGS,
  loading: true,
  saving: false,
  isLight: false,
  updateSettings: () => undefined,
  replaceSettings: () => undefined,
  resetSettings: async () => null,
});

export function resolveEffectiveLight(theme: AppSettings['appearance']['theme']): boolean {
  if (theme === 'light') return true;
  if (theme === 'dark') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return !window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const api = window.twhDesk;
    if (!api) {
      setLoading(false);
      return;
    }
    api
      .getSettings()
      .then((loaded) => {
        if (active && loaded) {
          setSettings(loaded);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    const unsubscribeUpdated = api.onSettingsUpdated?.((updated) => {
      if (active && updated) {
        setSettings(updated);
      }
    });
    return () => {
      active = false;
      unsubscribeUpdated?.();
    };
  }, []);

  const isLight = resolveEffectiveLight(settings.appearance.theme);

  // Listen to OS theme changes when theme === 'system'
  const [, setSystemThemeTick] = useState(0);
  useEffect(() => {
    if (settings.appearance.theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemThemeTick((n) => n + 1);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [settings.appearance.theme]);

  // Apply global CSS classes and variables whenever settings change
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;

    root.lang = getLanguageLocale(settings.general.language);

    body.classList.toggle('theme-light', isLight);
    body.classList.toggle(
      'reduce-animations',
      settings.general.reduceAnimations ||
        settings.appearance.animationIntensity === 'Off'
    );
    body.classList.toggle(
      'enhanced-contrast',
      settings.general.enhancedContrast
    );
    body.classList.toggle(
      'density-compact',
      settings.appearance.density === 'Compact'
    );
    body.classList.toggle(
      'bg-subtle-grid',
      settings.appearance.backgroundStyle === 'Subtle Grid'
    );
    body.classList.toggle(
      'bg-night-peaks',
      settings.appearance.backgroundStyle === 'Night Peaks Glow'
    );
    body.classList.toggle(
      'sidebar-elevated-glass',
      settings.appearance.sidebarStyle === 'Elevated Glass'
    );
    body.classList.toggle(
      'sidebar-minimal',
      settings.appearance.sidebarStyle === 'Minimal'
    );
    body.classList.toggle(
      'card-elevated',
      settings.appearance.cardStyle === 'Elevated'
    );
    body.classList.toggle(
      'card-glassmorphic',
      settings.appearance.cardStyle === 'Glassmorphic'
    );

    const accentHex =
      settings.appearance.accentKey === 'custom'
        ? settings.appearance.customColor
        : ACCENT_HEX_MAP[settings.appearance.accentKey] ?? '#7545F5';

    root.style.setProperty('--twh-accent', accentHex);
    root.style.setProperty(
      '--twh-radius',
      `${settings.appearance.borderRadius}px`
    );

    const scalePct = settings.general.interfaceScale || 100;
    const fontAdjust =
      settings.general.fontSize === 'Compact'
        ? 0.94
        : settings.general.fontSize === 'Large'
        ? 1.06
        : 1;
    root.style.fontSize = `${Math.round(16 * (scalePct / 100) * fontAdjust)}px`;
  }, [settings, isLight]);

  const updateSettings = useCallback(
    (updater: (prev: AppSettings) => AppSettings) => {
      setSettings((prev) => {
        const next = updater(prev);
        setSaving(true);
        void window.twhDesk
          ?.saveSettings(next)
          .catch(() => undefined)
          .finally(() => setSaving(false));
        return next;
      });
    },
    []
  );

  const replaceSettings = useCallback((next: AppSettings) => {
    setSettings(next);
  }, []);

  const resetSettings = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return null;
    setSaving(true);
    try {
      const reset = await api.resetSettings();
      setSettings(reset);
      return reset;
    } finally {
      setSaving(false);
    }
  }, []);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        loading,
        saving,
        isLight,
        updateSettings,
        replaceSettings,
        resetSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
