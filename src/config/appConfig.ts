import type { PaletteId } from '../lib/palettes';

/**
 * Central application configuration.
 * Edit values here to rebrand or point desktop/mobile builds to a remote API server
 * without touching individual UI components.
 */
export const APP_CONFIG = {
  name: 'LogicLens',
  shortDescription: 'Visual problem solving, flowcharts, and C execution tracing',
  defaultPalette: 'quiet-light' as PaletteId,
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '',
  storageKeys: {
    authToken: 'logiclens_token',
    palette: 'logiclens_palette',
  },
  features: {
    aiTutor: true,
    adminPortal: true,
    flowchartBuilder: true,
    cCodeLab: true,
  },
} as const;

export type RuntimePlatform = 'web' | 'desktop' | 'mobile';

/**
 * Lightweight target detection helper for future Electron/Tauri or Capacitor packaging.
 */
export function getRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web';
  const w = window as unknown as Record<string, unknown>;
  if (w.Capacitor) return 'mobile';
  if (w.__TAURI__ || w.electronAPI) return 'desktop';
  return 'web';
}
