import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { applyPalette, getPaletteById, PALETTES, type PaletteId } from '../lib/palettes';

interface ThemePickerProps {
  palette: PaletteId;
  onChangePalette: (palette: PaletteId) => void;
  placement?: 'down-right' | 'up-left';
  fullWidth?: boolean;
}

export function ThemePicker({
  palette,
  onChangePalette,
  placement = 'down-right',
  fullWidth = false,
}: ThemePickerProps) {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  const activeOption = getPaletteById(palette);
  const lightThemes = PALETTES.filter((p) => p.mode === 'light');
  const darkThemes = PALETTES.filter((p) => p.mode === 'dark');

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        applyPalette(palette, false);
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        applyPalette(palette, false);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open, palette]);

  const renderThemeRow = (opt: (typeof PALETTES)[number]) => {
    const selected = opt.id === palette;
    return (
      <button
        key={opt.id}
        type="button"
        onMouseEnter={() => applyPalette(opt.id, false)}
        onClick={() => {
          onChangePalette(opt.id);
          setOpen(false);
        }}
        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
          selected ? 'bg-slate-100 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-8 h-6 rounded border border-black/15 shrink-0 overflow-hidden flex flex-col"
            style={{ backgroundColor: opt.previewBg }}
            aria-hidden="true"
          >
            <span className="h-1.5 w-full" style={{ backgroundColor: opt.previewAccent }} />
            <span className="flex-1 flex items-center gap-0.5 px-1">
              <span
                className="w-2.5 h-1 rounded-full opacity-90"
                style={{ backgroundColor: opt.previewText }}
              />
              <span
                className="w-1.5 h-1 rounded-full opacity-70"
                style={{ backgroundColor: opt.previewAccent }}
              />
            </span>
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-tight">{opt.name}</p>
            <p className="text-[10px] text-slate-500 truncate">{opt.description}</p>
          </div>
        </div>
        {selected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
      </button>
    );
  };

  const menuPosition =
    placement === 'up-left'
      ? 'left-0 bottom-full mb-2'
      : 'right-0 top-full mt-2';

  return (
    <div className={`relative ${fullWidth ? 'w-full' : ''}`} ref={popRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`Color Theme: ${activeOption.name}`}
        aria-label="Choose color theme"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 h-9 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer ${
          fullWidth ? 'w-full justify-between' : ''
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0 border border-black/15"
            style={{ backgroundColor: activeOption.previewAccent }}
          />
          <span className="truncate">{activeOption.name}</span>
        </span>
        <Palette className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div
          onMouseLeave={() => applyPalette(palette, false)}
          className={`absolute ${menuPosition} w-72 bg-white rounded-xl border border-slate-200 shadow-xl p-2 z-50 max-h-[70svh] overflow-y-auto`}
        >
          <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-100 mb-1">
            <span className="text-[11px] font-semibold text-slate-700">Color Theme</span>
            <span className="text-[10px] text-slate-400">Hover to preview</span>
          </div>

          <div className="px-2.5 pt-1 pb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Sun className="w-3 h-3" />
            Light · Day Study
          </div>
          <div className="space-y-0.5 mb-2">{lightThemes.map(renderThemeRow)}</div>

          <div className="px-2.5 pt-2 pb-1 border-t border-slate-100 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Moon className="w-3 h-3" />
            Dark · Night Study
          </div>
          <div className="space-y-0.5">{darkThemes.map(renderThemeRow)}</div>
        </div>
      )}
    </div>
  );
}
