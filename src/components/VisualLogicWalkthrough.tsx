import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { highlightCLine } from '../lib/cSyntax';
import { lookupCodeConcept, type ConceptEntry } from '../lib/conceptGlossary';
import {
  buildWalkthroughSteps,
  type LensTile,
  type WalkthroughLens,
} from '../lib/walkthroughEngine';
import type { Question } from '../types';
import { ConceptTooltipCard, GlossaryText } from './GlossaryText';

interface VisualLogicWalkthroughProps {
  question: Question;
  inputValues: Record<string, string>;
  activeLens: WalkthroughLens;
  onChangeLens: (next: WalkthroughLens) => void;
  hideCodeChipByDefault?: boolean;
  onAskTutor?: (lens: WalkthroughLens, presetMode?: 'eli10' | 'chat') => void;
}

const SPEED_OPTIONS = [
  { label: '0.5x', ms: 2200 },
  { label: '1x', ms: 1300 },
  { label: '1.5x', ms: 850 },
  { label: '2x', ms: 550 },
];

function TileCard({ tile, variant }: { tile: LensTile; variant: 'number' | 'story' | 'science' }) {
  const activeRing = tile.active
    ? tile.highlight === 'warm'
      ? 'border-amber-600 bg-amber-50 text-amber-950 scale-[1.04] shadow-sm'
      : tile.highlight === 'cool'
      ? 'border-sky-600 bg-sky-50 text-sky-950 scale-[1.04] shadow-sm'
      : 'border-emerald-700 bg-emerald-50 text-emerald-950 scale-[1.04] shadow-sm'
    : tile.empty
    ? 'border-dashed border-slate-300 bg-white/70 text-slate-500'
    : variant === 'story'
    ? 'border-slate-700/80 bg-white text-slate-900'
    : variant === 'science'
    ? 'border-slate-700/80 bg-white text-slate-900'
    : 'border-slate-300 bg-white text-slate-900';

  return (
    <div
      className={`min-w-[46px] px-2.5 py-2 rounded-lg border text-center transition-all duration-200 flex flex-col items-center justify-center ${activeRing}`}
    >
      <span className="font-mono text-sm sm:text-base font-bold leading-tight tabular-nums whitespace-nowrap">
        {tile.value}
      </span>
      {tile.sub && (
        <span className="text-[10px] font-medium text-slate-500 leading-tight mt-0.5 whitespace-nowrap">
          {tile.sub}
        </span>
      )}
    </div>
  );
}

export function VisualLogicWalkthrough({
  question,
  inputValues,
  activeLens,
  onChangeLens,
  hideCodeChipByDefault = false,
  onAskTutor,
}: VisualLogicWalkthroughProps) {
  const steps = useMemo(
    () => buildWalkthroughSteps(question, inputValues),
    [question, inputValues]
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1300);
  const [showCodeChip, setShowCodeChip] = useState(!hideCodeChipByDefault);
  const [chipTooltip, setChipTooltip] = useState<{
    entry: ConceptEntry;
    x: number;
    y: number;
    placeBelow: boolean;
  } | null>(null);

  // Reset cleanly when switching problem or editing inputs
  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [question.id]);

  useEffect(() => {
    setStepIdx((prev) => Math.min(prev, Math.max(0, steps.length - 1)));
  }, [steps.length]);

  useEffect(() => {
    setShowCodeChip(!hideCodeChipByDefault);
  }, [hideCodeChipByDefault, question.id]);

  // Auto-playback timer
  useEffect(() => {
    if (!playing || steps.length <= 1) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= steps.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [playing, steps.length, speedMs]);

  const current = steps[stepIdx] || steps[0];
  if (!current) return null;

  const visibleTableRows = steps.slice(0, stepIdx + 1).map((s) => s.number.tableRow);

  const lensButtons: { id: WalkthroughLens; label: string }[] = [
    { id: 'number', label: 'Number Lens' },
    { id: 'story', label: 'Story Lens' },
    { id: 'science', label: 'Science Lens' },
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
      {/* Header Row: Title + Subtitle on left, exact 3-Lens Segmented Control on right */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 leading-tight">
            Visual Logic Walkthrough
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Step {stepIdx + 1} of {steps.length} — switch lenses to view the exact same step three ways.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {lensButtons.map((btn) => {
              const isSelected = activeLens === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onChangeLens(btn.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Walkthrough Stage Container */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
        {/* Step Heading + Single-Line C Snippet Chip (respects no-spoon-feeding toggle in Tab 3) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 font-display">
            <GlossaryText text={current.title} />
          </h3>

          <div className="flex items-center gap-2 shrink-0">
            {showCodeChip ? (
              <code
                className="px-3 py-1 rounded-md font-mono text-[11px] sm:text-xs whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--ll-code-chip-bg)',
                  color: 'var(--ll-code-chip-text)',
                }}
              >
                {highlightCLine(current.codeSnippet).map((tok, idx) => {
                  const entry =
                    tok.kind !== 'plain' && tok.kind !== 'comment' && tok.kind !== 'number'
                      ? lookupCodeConcept(tok.text)
                      : null;
                  if (!entry) return <span key={idx}>{tok.text}</span>;
                  return (
                    <span
                      key={idx}
                      className="ll-code-term cursor-help text-amber-200 hover:text-white"
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const placeBelow = rect.top < 150;
                        setChipTooltip({
                          entry,
                          x: rect.left + rect.width / 2,
                          y: placeBelow ? rect.bottom : rect.top,
                          placeBelow,
                        });
                      }}
                      onMouseLeave={() => setChipTooltip(null)}
                    >
                      {tok.text}
                    </span>
                  );
                })}
              </code>
            ) : (
              <button
                type="button"
                onClick={() => setShowCodeChip(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 border border-slate-200 rounded-md bg-white hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3 h-3" />
                Show step line
              </button>
            )}
            {hideCodeChipByDefault && showCodeChip && (
              <button
                type="button"
                onClick={() => setShowCodeChip(false)}
                aria-label="Hide step line"
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* ── LENS 1: NUMBER LENS (Dual Visual Tile Boxes + Live Iteration Table) ── */}
        {activeLens === 'number' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Left Container */}
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-600">
                  {current.number.leftTitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 min-h-[58px]">
                  {current.number.leftTiles.map((tile, i) => (
                    <TileCard key={i} tile={tile} variant="number" />
                  ))}
                </div>
              </div>

              {/* Right Container */}
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-600">
                    {current.number.rightTitle}
                  </p>
                  {current.number.arrow && (
                    <span className="font-mono text-[11px] font-semibold text-emerald-700">
                      {current.number.arrow}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 min-h-[58px]">
                  {current.number.rightTiles.map((tile, i) => (
                    <TileCard key={i} tile={tile} variant="number" />
                  ))}
                </div>
              </div>
            </div>

            {/* Live Iteration Trace Table */}
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                    <tr>
                      {current.number.tableHeaders.map((h, i) => (
                        <th key={i} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleTableRows.map((row, rIdx) => {
                      const isLatest = rIdx === visibleTableRows.length - 1;
                      return (
                        <tr
                          key={rIdx}
                          onClick={() => {
                            setPlaying(false);
                            setStepIdx(rIdx);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isLatest ? 'bg-emerald-50/70 font-semibold text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`py-2 px-3 tabular-nums whitespace-nowrap ${
                                cIdx > 0 ? 'font-mono' : 'font-medium'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── LENS 2: STORY LENS (Warm Tinted Real-World Metaphor Stage) ── */}
        {activeLens === 'story' && (
          <div
            className="rounded-lg border p-4 sm:p-5 space-y-4"
            style={{
              backgroundColor: 'var(--ll-story-bg)',
              borderColor: 'var(--ll-story-border)',
            }}
          >
            <p className="text-xs sm:text-sm font-bold text-slate-900">
              {current.story.heading}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
              <div className="text-center space-y-2">
                <p className="text-[11px] font-semibold text-slate-700">
                  {current.story.leftTitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {current.story.leftTiles.map((tile, i) => (
                    <TileCard key={i} tile={tile} variant="story" />
                  ))}
                </div>
              </div>

              <div className="text-center font-mono text-sm font-bold text-emerald-700 px-2">
                {current.story.arrow}
              </div>

              <div className="text-center space-y-2">
                <p className="text-[11px] font-semibold text-slate-700">
                  {current.story.rightTitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {current.story.rightTiles.map((tile, i) => (
                    <TileCard key={i} tile={tile} variant="story" />
                  ))}
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed pt-1">
              <GlossaryText text={current.story.narration} />
            </p>
          </div>
        )}

        {/* ── LENS 3: SCIENCE LENS (Cool Tinted Physics/Biology/Chemistry Stage) ── */}
        {activeLens === 'science' && (
          <div
            className="rounded-lg border p-4 sm:p-5 space-y-4"
            style={{
              backgroundColor: 'var(--ll-science-bg)',
              borderColor: 'var(--ll-science-border)',
            }}
          >
            <p className="text-xs sm:text-sm font-bold text-slate-900">
              {current.science.heading}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
              <div className="text-center space-y-2">
                <p className="text-[11px] font-semibold text-slate-700">
                  {current.science.leftTitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {current.science.leftTiles.map((tile, i) => (
                    <TileCard key={i} tile={tile} variant="science" />
                  ))}
                </div>
              </div>

              <div className="text-center font-mono text-sm font-bold text-emerald-700 px-2">
                {current.science.arrow}
              </div>

              <div className="text-center space-y-2">
                <p className="text-[11px] font-semibold text-slate-700">
                  {current.science.rightTitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {current.science.rightTiles.map((tile, i) => (
                    <TileCard key={i} tile={tile} variant="science" />
                  ))}
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed pt-1">
              <GlossaryText text={current.science.narration} />
            </p>
          </div>
        )}

        {/* Shared "Why this step?" Reasoning Strip */}
        <div
          className="rounded-lg border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
          style={{
            backgroundColor: 'var(--ll-why-bg)',
            borderColor: 'var(--ll-why-border)',
          }}
        >
          <p className="text-slate-800 leading-relaxed">
            <strong className="text-slate-900 mr-1.5">Why this step?</strong>
            <GlossaryText text={current.why} />
          </p>
          {onAskTutor && (
            <button
              type="button"
              onClick={() => onAskTutor(activeLens, 'eli10')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              Explain simpler
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Playback Footer Bar: Prev · Play · Next · Replay · Scrubber · Speed */}
      <div className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.max(0, i - 1));
            }}
            disabled={stepIdx === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>

          <button
            type="button"
            onClick={() => {
              if (stepIdx >= steps.length - 1) setStepIdx(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.min(steps.length - 1, i + 1));
            }}
            disabled={stepIdx >= steps.length - 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setStepIdx(0);
              setPlaying(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay
          </button>
        </div>

        {/* Interactive Scrubber Slider */}
        <input
          type="range"
          min={0}
          max={Math.max(0, steps.length - 1)}
          value={stepIdx}
          onChange={(e) => {
            setPlaying(false);
            setStepIdx(Number(e.target.value));
          }}
          aria-label="Walkthrough step slider"
          className="flex-1 min-w-[120px] accent-emerald-700 cursor-pointer"
        />

        {/* Speed Selector */}
        <label className="flex items-center gap-1.5 text-xs text-slate-600 shrink-0">
          <span className="font-medium">Speed</span>
          <select
            value={speedMs}
            onChange={(e) => setSpeedMs(Number(e.target.value))}
            aria-label="Walkthrough playback speed"
            className="text-xs font-mono bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800 cursor-pointer"
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.ms}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ConceptTooltipCard tooltip={chipTooltip} />
    </div>
  );
}
