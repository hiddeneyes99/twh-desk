import type { WidgetStyleConfig } from '../../../shared/widgets';

export const DEFAULT_STYLE_CONFIG: WidgetStyleConfig = {
  surfaceColor: '#111A2E',
  accentColor: '#7545F5',
  textColor: '#F1F3FA',
  borderRadius: 16,
  blurEnabled: true,
  borderOpacity: 0.45,
};

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.trim().replace(/^#/, '');
  const safeAlpha = Math.min(1, Math.max(0, alpha));

  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
    }
  } else if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
    }
  }
  return `rgba(17, 26, 46, ${safeAlpha})`;
}

export function parseWidgetSettings(
  settingsJson: string
): Record<string, unknown> {
  try {
    const parsed = JSON.parse(settingsJson);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // ignore malformed json
  }
  return {};
}
