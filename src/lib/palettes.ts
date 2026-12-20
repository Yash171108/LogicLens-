import { storage } from '../config/storage';

export type PaletteId =
  | 'quiet-light'
  | 'solarized-light'
  | 'light-plus'
  | 'rose-dawn'
  | 'dark-plus'
  | 'nord-calm'
  | 'solarized-dark'
  | 'monokai-dimmed';

export type ThemeMode = 'light' | 'dark';

export interface PaletteOption {
  id: PaletteId;
  name: string;
  mode: ThemeMode;
  description: string;
  /** Mini VS Code-style preview window colors */
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
  previewText: string;
}

export const PALETTES: PaletteOption[] = [
  // ── Light Themes (Eye-Safe, Zero Harsh Glare) ──
  {
    id: 'quiet-light',
    name: 'Quiet Light',
    mode: 'light',
    description: 'Soft sage & calm off-white',
    previewBg: '#F4F6F4',
    previewSurface: '#FCFDFA',
    previewAccent: '#2F6F5E',
    previewText: '#1F2933',
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    mode: 'light',
    description: 'Warm low-blue cream paper',
    previewBg: '#F7F0DC',
    previewSurface: '#FDF6E3',
    previewAccent: '#2A7B88',
    previewText: '#3A4D52',
  },
  {
    id: 'light-plus',
    name: 'Light+ Soft',
    mode: 'light',
    description: 'Gentle steel blue & cool tint',
    previewBg: '#F1F4F8',
    previewSurface: '#FAFBFD',
    previewAccent: '#2563A6',
    previewText: '#1E293B',
  },
  {
    id: 'rose-dawn',
    name: 'Rosé Dawn',
    mode: 'light',
    description: 'Muted rose & warm alabaster',
    previewBg: '#F8F1EE',
    previewSurface: '#FFFBF9',
    previewAccent: '#9E4764',
    previewText: '#382C32',
  },

  // ── Dark Themes (Low-Glare Night Study, Never Harsh #000) ──
  {
    id: 'dark-plus',
    name: 'Dark+ Soft',
    mode: 'dark',
    description: 'Balanced graphite & soft sky',
    previewBg: '#1E1F22',
    previewSurface: '#27292E',
    previewAccent: '#4C8BD4',
    previewText: '#D8DEE9',
  },
  {
    id: 'nord-calm',
    name: 'Nord Calm',
    mode: 'dark',
    description: 'Arctic low-contrast slate',
    previewBg: '#2E3440',
    previewSurface: '#3B4252',
    previewAccent: '#5E8FA8',
    previewText: '#E5E9F0',
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    mode: 'dark',
    description: 'Iconic eye-care deep teal',
    previewBg: '#002B36',
    previewSurface: '#073642',
    previewAccent: '#2AA198',
    previewText: '#CFD8D6',
  },
  {
    id: 'monokai-dimmed',
    name: 'Monokai Dimmed',
    mode: 'dark',
    description: 'Soft charcoal & muted moss',
    previewBg: '#252620',
    previewSurface: '#30322B',
    previewAccent: '#6F9956',
    previewText: '#E4E4DA',
  },
];

const STORAGE_KEY = 'logiclens_palette';

const LEGACY_MAP: Record<string, PaletteId> = {
  emerald: 'quiet-light',
  ocean: 'light-plus',
  indigo: 'nord-calm',
  amber: 'solarized-light',
  rose: 'rose-dawn',
};

export function getPaletteById(id: PaletteId): PaletteOption {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

export function getStoredPalette(): PaletteId {
  const val = storage.get(STORAGE_KEY);
  if (!val) return 'quiet-light';
  if (val in LEGACY_MAP) return LEGACY_MAP[val];
  if (PALETTES.some((p) => p.id === val)) return val as PaletteId;
  return 'quiet-light';
}

export function applyPalette(id: PaletteId, persist = true): void {
  const option = getPaletteById(id);
  document.documentElement.setAttribute('data-palette', option.id);
  document.documentElement.setAttribute('data-theme-mode', option.mode);
  if (persist) {
    storage.set(STORAGE_KEY, option.id);
  }
}
