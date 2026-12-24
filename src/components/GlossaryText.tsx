import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CATEGORY_META,
  CONCEPT_MAP,
  PROSE_TERM_REGEX,
  type ConceptEntry,
} from '../lib/conceptGlossary';

interface TooltipState {
  entry: ConceptEntry;
  x: number;
  y: number;
  placeBelow: boolean;
}

interface ConceptTooltipPortalProps {
  tooltip: TooltipState | null;
}

/** Crisp floating hover card rendered fixed in viewport coordinates so it never clips inside scroll containers. */
export function ConceptTooltipCard({ tooltip }: ConceptTooltipPortalProps) {
  if (!tooltip) return null;
  const { entry, x, y, placeBelow } = tooltip;
  const meta = CATEGORY_META[entry.category];

  const clampedX =
    typeof window !== 'undefined'
      ? Math.max(12, Math.min(window.innerWidth - 292, x - 140))
      : x;

  const card = (
    <div
      role="tooltip"
      className="fixed z-[100] pointer-events-none w-[280px] rounded-xl border border-slate-200 bg-white shadow-xl p-3 text-left transition-opacity duration-100"
      style={{
        left: `${clampedX}px`,
        top: placeBelow ? `${y + 12}px` : undefined,
        bottom: placeBelow
          ? undefined
          : typeof window !== 'undefined'
          ? `${window.innerHeight - y + 10}px`
          : undefined,
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="font-mono text-xs font-bold text-slate-900 truncate">
          {entry.title}
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap shrink-0 ${meta.badgeClass}`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: meta.dotColor }}
          />
          {meta.label}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-slate-700">{entry.short}</p>
      {entry.example && (
        <code
          className="mt-2 block rounded-md px-2 py-1 text-[11px] font-mono overflow-hidden text-ellipsis whitespace-nowrap"
          style={{
            backgroundColor: 'var(--ll-code-chip-bg)',
            color: 'var(--ll-code-chip-text)',
          }}
        >
          {entry.example}
        </code>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(card, document.body) : null;
}

interface GlossaryTextProps {
  text: string;
  className?: string;
}

/**
 * Renders prose text with uniquely visible, color-coded highlights on important
 * programming & algorithm terms. Hovering (or tapping/focusing) shows a crisp tooltip.
 */
export function GlossaryText({ text, className }: GlossaryTextProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const timerRef = useRef<number | null>(null);

  const segments = useMemo(() => {
    if (!text) return [];
    const out: ({ type: 'text'; value: string } | { type: 'term'; value: string; entry: ConceptEntry })[] = [];
    const seen = new RegExp(PROSE_TERM_REGEX.source, 'gi');
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = seen.exec(text)) !== null) {
      if (match.index > lastIndex) {
        out.push({ type: 'text', value: text.slice(lastIndex, match.index) });
      }
      const raw = match[0];
      const entry = CONCEPT_MAP.get(raw.toLowerCase());
      if (entry) {
        out.push({ type: 'term', value: raw, entry });
      } else {
        out.push({ type: 'text', value: raw });
      }
      lastIndex = seen.lastIndex;
    }

    if (lastIndex < text.length) {
      out.push({ type: 'text', value: text.slice(lastIndex) });
    }
    return out;
  }, [text]);

  const showFor = (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, entry: ConceptEntry) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      entry,
      x: rect.left + rect.width / 2,
      y: rect.top < 145 ? rect.bottom : rect.top,
      placeBelow: rect.top < 145,
    });
  };

  const hide = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setTooltip(null), 60);
  };

  return (
    <>
      <span className={className}>
        {segments.map((seg, i) => {
          if (seg.type === 'text') return <React.Fragment key={i}>{seg.value}</React.Fragment>;
          const meta = CATEGORY_META[seg.entry.category];
          return (
            <span
              key={i}
              tabIndex={0}
              onMouseEnter={(e) => showFor(e, seg.entry)}
              onMouseLeave={hide}
              onFocus={(e) => showFor(e, seg.entry)}
              onBlur={hide}
              onClick={(e) => {
                e.stopPropagation();
                showFor(e, seg.entry);
              }}
              className={`ll-glossary-term ${meta.textClass}`}
            >
              {seg.value}
            </span>
          );
        })}
      </span>
      <ConceptTooltipCard tooltip={tooltip} />
    </>
  );
}
