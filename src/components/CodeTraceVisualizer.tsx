import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eraser,
  Pencil,
  Play,
  Terminal,
  XCircle,
} from 'lucide-react';
import { C_SYNTAX_STYLE, formatCCode, highlightCLine } from '../lib/cSyntax';
import { lookupCodeConcept, type ConceptEntry } from '../lib/conceptGlossary';
import { traceCCode } from '../lib/cTracer';
import type { ExecutionFrame, TestCase } from '../types';
import { ConceptTooltipCard, GlossaryText } from './GlossaryText';

interface SampleInputDef {
  name: string;
  label: string;
  defaultValue: string;
}

interface CodeTraceVisualizerProps {
  code: string;
  onChangeCode: (next: string) => void;
  sampleInputs?: SampleInputDef[];
  inputValues?: Record<string, string>;
  onChangeInput?: (name: string, val: string) => void;
  logicBlueprint?: string;
  expectedFormat?: string;
  testCases?: TestCase[];
  onSolved?: () => void;
  onSaveDraft?: (code: string) => void;
  sandboxSample?: string;
}

interface TestResult {
  label: string;
  inputSummary: string;
  expectedOutput: string;
  actualOutput: string;
  passed: boolean;
}

function parseCustomInputString(raw: string): (string | number)[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  return trimmed
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((tok) => {
      const n = Number(tok);
      return Number.isNaN(n) ? tok : n;
    });
}

function renderHighlightedLine(
  lineText: string,
  lineIdx: number,
  hoveredPos: { line: number; colStart: number; colEnd: number } | null,
  onHoverToken?: (e: React.MouseEvent<HTMLElement>, entry: ConceptEntry) => void,
  onLeaveToken?: () => void
) {
  if (!lineText) return ' ';
  const tokens = highlightCLine(lineText);
  let col = 0;
  return tokens.map((tok, i) => {
    const start = col;
    const end = col + tok.text.length;
    col = end;
    const entry = tok.kind !== 'plain' && tok.kind !== 'comment' && tok.kind !== 'number'
      ? lookupCodeConcept(tok.text)
      : null;
    const isActive =
      hoveredPos !== null &&
      hoveredPos.line === lineIdx &&
      hoveredPos.colStart === start &&
      hoveredPos.colEnd === end;

    const className = [
      C_SYNTAX_STYLE[tok.kind],
      entry ? 'll-code-term' : '',
      entry && onHoverToken ? 'cursor-help' : '',
      isActive ? 'll-code-term-active' : '',
    ]
      .filter(Boolean)
      .join(' ');

    if (entry && onHoverToken) {
      return (
        <span
          key={i}
          className={className}
          onMouseEnter={(e) => onHoverToken(e, entry)}
          onMouseLeave={onLeaveToken}
          onClick={(e) => {
            e.stopPropagation();
            onHoverToken(e, entry);
          }}
        >
          {tok.text}
        </span>
      );
    }

    return (
      <span key={i} className={className}>
        {tok.text}
      </span>
    );
  });
}

function measureMonoCharWidth(el: HTMLElement): number {
  const style = window.getComputedStyle(el);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return 7.8;
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return ctx.measureText('MMMMMMMMMM').width / 10 || 7.8;
}

export function CodeTraceVisualizer({
  code,
  onChangeCode,
  sampleInputs = [],
  inputValues = {},
  onChangeInput,
  logicBlueprint,
  expectedFormat,
  testCases = [],
  onSolved,
  onSaveDraft,
  sandboxSample,
}: CodeTraceVisualizerProps) {
  const [frames, setFrames] = useState<ExecutionFrame[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [mode, setMode] = useState<'edit' | 'trace'>('edit');
  const [verdict, setVerdict] = useState<{ passed: boolean; message: string } | null>(null);
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [customInputText, setCustomInputText] = useState('');
  const [activeInputLabel, setActiveInputLabel] = useState('Default input');
  const [activeTestIdx, setActiveTestIdx] = useState<number | null>(null);
  const [editorHover, setEditorHover] = useState<{
    entry: ConceptEntry;
    x: number;
    y: number;
    placeBelow: boolean;
    line: number;
    colStart: number;
    colEnd: number;
  } | null>(null);
  const [traceTooltip, setTraceTooltip] = useState<{
    entry: ConceptEntry;
    x: number;
    y: number;
    placeBelow: boolean;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const traceCardRef = useRef<HTMLDivElement | null>(null);
  const codeScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const charWidthRef = useRef<number | null>(null);

  const codeLines = useMemo(() => (code || '').split('\n'), [code]);
  const currentFrame = frames[stepIdx] || null;

  const defaultInputs = useMemo(
    () =>
      sampleInputs.map((inp) => {
        const raw = inputValues[inp.name] ?? inp.defaultValue;
        const n = Number(raw);
        return Number.isNaN(n) ? raw : n;
      }),
    [sampleInputs, inputValues]
  );

  // Sync custom input box default display with sample input values when empty
  useEffect(() => {
    if (sampleInputs.length > 0 && customInputText === '') {
      setCustomInputText(sampleInputs.map((s) => s.defaultValue).join(' '));
    }
  }, [sampleInputs, customInputText]);

  // Auto-scroll active line inside the trace code pane (without scrolling the outer page!)
  useEffect(() => {
    if (mode !== 'trace' || !activeLineRef.current || !codeScrollRef.current) return;
    const container = codeScrollRef.current;
    const el = activeLineRef.current;
    const top = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [mode, stepIdx]);

  // Keyboard shortcuts when tracing (Left/Right arrow to step without moving mouse)
  useEffect(() => {
    if (mode !== 'trace') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStepIdx((i) => Math.min(Math.max(0, frames.length - 1), i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, frames.length]);

  const scrollTraceIntoView = () => {
    window.requestAnimationFrame(() => {
      traceCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const runTraceWithInputs = (inputs: (string | number)[], label: string, tcIdx: number | null = null) => {
    const result = traceCCode(code, inputs);
    setFrames(result.frames);
    // If there is an error right away, jump straight to the error step so student sees it immediately
    const errFrameIdx = result.frames.findIndex((f) => f.event === 'error');
    setStepIdx(errFrameIdx !== -1 ? errFrameIdx : 0);
    setMode('trace');
    setActiveInputLabel(label);
    setActiveTestIdx(tcIdx);
    setVerdict(
      result.error
        ? { passed: false, message: result.error }
        : null
    );
    if (code.trim()) onSaveDraft?.(code);
    scrollTraceIntoView();
  };

  const handleRunCustomInput = () => {
    const parsed = parseCustomInputString(customInputText);
    runTraceWithInputs(
      parsed.length > 0 ? parsed : defaultInputs,
      parsed.length > 0 ? `Custom input: ${customInputText.trim()}` : 'Default input',
      null
    );
  };

  const handleRunTestCase = (tc: TestCase, idx: number) => {
    setCustomInputText(tc.inputs.join(' '));
    runTraceWithInputs(tc.inputs, `${tc.label} (${tc.inputSummary})`, idx);
  };

  const checkAllTestCases = () => {
    const baseInputs = customInputText.trim()
      ? parseCustomInputString(customInputText)
      : defaultInputs;
    const result = traceCCode(code, baseInputs);
    setFrames(result.frames);
    setStepIdx(Math.max(0, result.frames.length - 1));
    setMode('trace');
    setActiveInputLabel(
      customInputText.trim() ? `Custom input: ${customInputText.trim()}` : 'Default input'
    );
    if (code.trim()) onSaveDraft?.(code);
    scrollTraceIntoView();

    if (result.error) {
      setTestResults([]);
      setVerdict({ passed: false, message: result.error });
      return;
    }

    if (testCases.length === 0) {
      const joined = result.output.join('\n').trim();
      setTestResults([]);
      if (!joined) {
        setVerdict({
          passed: false,
          message: 'Your program ran without errors, but it did not print anything yet. Add a printf(...) line to show your answer.',
        });
      } else {
        setVerdict({ passed: true, message: 'Your C program ran cleanly!' });
        onSolved?.();
      }
      return;
    }

    const results: TestResult[] = testCases.map((tc) => {
      const r = traceCCode(code, tc.inputs);
      const actual = r.error ? `Error: ${r.error}` : r.output.join('\n').trim();
      const expected = tc.expectedOutput.trim();
      const normA = actual.toLowerCase().replace(/\s+/g, '');
      const normE = expected.toLowerCase().replace(/\s+/g, '');
      const passed =
        !r.error &&
        actual.length > 0 &&
        (actual.toLowerCase().includes(expected.toLowerCase()) ||
          expected.toLowerCase().includes(actual.toLowerCase()) ||
          normA === normE);
      return {
        label: tc.label,
        inputSummary: tc.inputSummary,
        expectedOutput: expected,
        actualOutput: actual || '(no output)',
        passed,
      };
    });

    setTestResults(results);
    const passedCount = results.filter((x) => x.passed).length;
    if (passedCount === results.length) {
      setVerdict({
        passed: true,
        message: `All ${results.length} sample test cases passed!`,
      });
      onSolved?.();
    } else {
      setVerdict({
        passed: false,
        message: `${passedCount} of ${results.length} sample test cases passed. Click any test case below to step through it.`,
      });
    }
  };

  // Sync textarea scroll with syntax-highlight layer and line-number gutter
  const handleEditorScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
    setEditorHover(null);
  };

  // Hit-test the token under the cursor inside the transparent textarea so keywords show rich hover tooltips
  const handleEditorMouseMove = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (!code) {
      if (editorHover) setEditorHover(null);
      return;
    }
    if (!charWidthRef.current) {
      charWidthRef.current = measureMonoCharWidth(ta);
    }
    const rect = ta.getBoundingClientRect();
    const padX = 14; // px-3.5
    const padY = 12; // py-3
    const lineHeight = 24; // leading-6
    const relX = e.clientX - rect.left + ta.scrollLeft - padX;
    const relY = e.clientY - rect.top + ta.scrollTop - padY;

    if (relX < 0 || relY < 0) {
      if (editorHover) setEditorHover(null);
      return;
    }

    const lineIdx = Math.floor(relY / lineHeight);
    if (lineIdx < 0 || lineIdx >= codeLines.length) {
      if (editorHover) setEditorHover(null);
      return;
    }

    const colIdx = Math.floor(relX / charWidthRef.current);
    const lineText = codeLines[lineIdx];
    const tokens = highlightCLine(lineText);
    let col = 0;
    for (const tok of tokens) {
      const start = col;
      const end = col + tok.text.length;
      col = end;
      if (colIdx >= start && colIdx < end) {
        const entry =
          tok.kind !== 'plain' && tok.kind !== 'comment' && tok.kind !== 'number'
            ? lookupCodeConcept(tok.text)
            : null;
        if (!entry) {
          if (editorHover) setEditorHover(null);
          return;
        }
        if (
          editorHover &&
          editorHover.line === lineIdx &&
          editorHover.colStart === start &&
          editorHover.colEnd === end
        ) {
          return;
        }
        const tokenCenterX =
          rect.left + padX + ((start + end) / 2) * charWidthRef.current - ta.scrollLeft;
        const tokenTopY = rect.top + padY + lineIdx * lineHeight - ta.scrollTop;
        const placeBelow = tokenTopY < 150;
        setEditorHover({
          entry,
          x: tokenCenterX,
          y: placeBelow ? tokenTopY + lineHeight : tokenTopY,
          placeBelow,
          line: lineIdx,
          colStart: start,
          colEnd: end,
        });
        return;
      }
    }
    if (editorHover) setEditorHover(null);
  };

  const handleTraceTokenHover = (e: React.MouseEvent<HTMLElement>, entry: ConceptEntry) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const placeBelow = rect.top < 150;
    setTraceTooltip({
      entry,
      x: rect.left + rect.width / 2,
      y: placeBelow ? rect.bottom : rect.top,
      placeBelow,
    });
  };

  // Real Tab / Shift+Tab / Enter auto-indent / closing brace outdent
  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const { selectionStart, selectionEnd, value } = ta;

    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        // Outdent current line or selection by up to 4 spaces
        const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
        const line = value.slice(lineStart, selectionEnd);
        const spaces = line.match(/^ {1,4}/)?.[0].length || 0;
        if (spaces > 0) {
          const next = value.slice(0, lineStart) + value.slice(lineStart + spaces);
          onChangeCode(next);
          window.requestAnimationFrame(() => {
            ta.selectionStart = Math.max(lineStart, selectionStart - spaces);
            ta.selectionEnd = Math.max(lineStart, selectionEnd - spaces);
          });
        }
      } else {
        const next = value.slice(0, selectionStart) + '    ' + value.slice(selectionEnd);
        onChangeCode(next);
        window.requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = selectionStart + 4;
        });
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
      const currentLine = value.slice(lineStart, selectionStart);
      const baseIndent = currentLine.match(/^\s*/)?.[0] || '';
      const trimmedRight = currentLine.trimEnd();
      const extraIndent = trimmedRight.endsWith('{') ? '    ' : '';
      const afterChar = value[selectionStart] || '';

      if (trimmedRight.endsWith('{') && afterChar === '}') {
        const insertion = `\n${baseIndent}    \n${baseIndent}`;
        const next = value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
        onChangeCode(next);
        const caret = selectionStart + 1 + baseIndent.length + 4;
        window.requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = caret;
        });
      } else {
        const insertion = `\n${baseIndent}${extraIndent}`;
        const next = value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
        onChangeCode(next);
        const caret = selectionStart + insertion.length;
        window.requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = caret;
        });
      }
      return;
    }

    if (e.key === '}') {
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
      const beforeCursor = value.slice(lineStart, selectionStart);
      if (/^ {4,}$/.test(beforeCursor)) {
        e.preventDefault();
        const next = value.slice(0, selectionStart - 4) + '}' + value.slice(selectionEnd);
        onChangeCode(next);
        window.requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = selectionStart - 3;
        });
      }
    }
  };

  const handleFormat = () => {
    if (!code.trim()) return;
    onChangeCode(formatCCode(code));
  };

  return (
    <div className="space-y-3" ref={traceCardRef}>
      {/* Compact toolbar — always clear mode switch between Write C Code & Step-by-Step Visualizer */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'edit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            Write C Code
          </button>
          <button
            type="button"
            onClick={handleRunCustomInput}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'trace' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            Step-by-Step Trace
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'edit' && (
            <button
              type="button"
              onClick={handleFormat}
              disabled={!code.trim()}
              title="Auto-indent your C code"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <AlignLeft className="w-3.5 h-3.5" />
              Format
            </button>
          )}
          {sandboxSample && (
            <button
              type="button"
              onClick={() => {
                onChangeCode(sandboxSample);
                setVerdict(null);
                setTestResults([]);
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Load Sandbox Example
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onChangeCode('');
              setFrames([]);
              setVerdict(null);
              setTestResults([]);
              setMode('edit');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Clear
          </button>
          <button
            type="button"
            onClick={handleRunCustomInput}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Visualize Execution
          </button>
          <button
            type="button"
            onClick={checkAllTestCases}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Run Test Cases
          </button>
        </div>
      </div>

      {/* Simple-word verdict banner */}
      {verdict && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-medium border flex items-start gap-2 ${
            verdict.passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {verdict.passed ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
          )}
          <span className="leading-relaxed">{verdict.message}</span>
        </div>
      )}

      {/* ── MODE 1: WRITE C CODE (Syntax colors + Tab/Enter indentation + Sample Test Cases + Custom Input) ── */}
      {mode === 'edit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Syntax-Highlighted C Editor */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold">Write Your Code (C Language)</span>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                <span className="text-[10px] font-sans font-medium text-slate-500 hidden sm:inline">
                  Hover underlined words:
                </span>
                <GlossaryText text="int" className="text-[11px] font-mono" />
                <GlossaryText text="if" className="text-[11px] font-mono" />
                <GlossaryText text="for" className="text-[11px] font-mono" />
                <GlossaryText text="printf" className="text-[11px] font-mono" />
                <GlossaryText text="scanf" className="text-[11px] font-mono" />
                <span className={C_SYNTAX_STYLE.string}>&quot;text&quot;</span>
                <span className={C_SYNTAX_STYLE.number}>123</span>
              </div>
            </div>

            <div className="relative flex h-[360px] bg-[var(--ll-surface)] font-mono text-[13px] leading-6 overflow-hidden">
              {/* Line number gutter */}
              <div
                ref={gutterRef}
                aria-hidden="true"
                className="w-11 shrink-0 py-3 pr-2.5 text-right text-[12px] leading-6 text-slate-400 bg-slate-50 border-r border-slate-200 select-none overflow-hidden tabular-nums"
              >
                {codeLines.map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>

              {/* Layered Syntax Highlight Mirror + Transparent Editable Textarea */}
              <div className="relative flex-1 min-w-0 h-full overflow-hidden bg-[var(--ll-surface)]">
                <pre
                  ref={highlightRef}
                  aria-hidden="true"
                  className="absolute inset-0 m-0 py-3 px-3.5 font-mono text-[13px] leading-6 whitespace-pre overflow-auto pointer-events-none select-none z-0"
                >
                  {code ? (
                    codeLines.map((lineText, idx) => (
                      <div key={idx}>{renderHighlightedLine(lineText, idx, editorHover)}</div>
                    ))
                  ) : (
                    <span className="text-slate-400 font-sans text-xs leading-6">
                      Write your C program here (press Tab or Enter to indent, or hover highlighted keywords)...
                    </span>
                  )}
                </pre>

                <textarea
                  ref={textareaRef}
                  value={code}
                  onChange={(e) => {
                    onChangeCode(e.target.value);
                    setEditorHover(null);
                  }}
                  onScroll={handleEditorScroll}
                  onKeyDown={handleEditorKeyDown}
                  onMouseMove={handleEditorMouseMove}
                  onMouseLeave={() => setEditorHover(null)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  aria-label="C language code editor"
                  className="ll-code-textarea absolute inset-0 z-10 w-full h-full py-3 px-3.5 font-mono text-[13px] leading-6 whitespace-pre overflow-auto bg-transparent text-transparent selection:bg-emerald-500/25 focus:outline-none resize-none"
                />
              </div>
            </div>

            <div className="px-4 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span>Tab indents · Hover underlined keywords/operators for instant tips</span>
              <span className="font-mono tabular-nums">{codeLines.length} lines · main.c</span>
            </div>
          </div>

          {/* Right Panel: Logic Reminder + Visible Sample Test Cases (NO hidden tests) + Custom Input */}
          <div className="lg:col-span-4 space-y-3">
            {logicBlueprint && (
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold text-slate-700 mb-1.5">Algorithmic Logic</p>
                <p className="text-xs font-mono text-slate-700 whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto">
                  <GlossaryText text={logicBlueprint} />
                </p>
              </div>
            )}

            {/* Custom Input Box */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-700">Custom Input (for scanf)</p>
                <p className="text-[11px] text-slate-500">Enter values separated by spaces</p>
              </div>

              {sampleInputs.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {sampleInputs.map((inp) => (
                    <label key={inp.name} className="block flex-1 min-w-[90px]">
                      <span className="block text-[10px] text-slate-500 mb-0.5 truncate">{inp.label}</span>
                      <input
                        type="text"
                        value={inputValues[inp.name] ?? inp.defaultValue}
                        onChange={(e) => {
                          onChangeInput?.(inp.name, e.target.value);
                          const nextVals = sampleInputs.map((s) =>
                            s.name === inp.name ? e.target.value : (inputValues[s.name] ?? s.defaultValue)
                          );
                          setCustomInputText(nextVals.join(' '));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customInputText}
                  onChange={(e) => setCustomInputText(e.target.value)}
                  placeholder="e.g. 12 5"
                  aria-label="Custom stdin input"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
                />
                <button
                  type="button"
                  onClick={handleRunCustomInput}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
                >
                  Trace Input
                </button>
              </div>
            </div>

            {/* ALL Sample Test Cases — Transparent & Visible (No Hidden Test Cases!) */}
            {(testCases.length > 0 || expectedFormat) && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  Sample Test Cases ({testCases.length || 1})
                </p>

                {testCases.length > 0 ? (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                    {testCases.map((tc, idx) => {
                      const res = testResults[idx];
                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 truncate">
                              {tc.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRunTestCase(tc, idx)}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              Trace
                            </button>
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 space-y-0.5">
                            <div>Input: <strong className="text-slate-800">{tc.inputSummary}</strong></div>
                            <div>Expected: <strong className="text-slate-800">{tc.expectedOutput}</strong></div>
                            {res && (
                              <div className={`flex items-center gap-1 pt-0.5 font-sans font-medium ${res.passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                                {res.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                                {res.passed ? 'Passed' : `Got: ${res.actualOutput}`}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <pre className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 whitespace-pre-wrap">
                    Expected: {expectedFormat}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODE 2: VIEWPORT-FITTED STEP-BY-STEP VISUALIZER (Controls + Code + Memory + stdout visible together!) ── */}
      {mode === 'trace' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col lg:h-[calc(100dvh-116px)] lg:min-h-[460px] lg:max-h-[760px]">
          {/* Sticky top controls bar — no scrolling up & down to step! */}
          <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Edit
              </button>

              <span className="hidden sm:inline text-[11px] font-mono text-slate-500 pl-1">
                {activeInputLabel}
              </span>
            </div>

            {frames.length > 0 && (
              <div className="flex items-center gap-1.5 flex-1 sm:flex-initial justify-end">
                <button
                  type="button"
                  onClick={() => setStepIdx(0)}
                  disabled={stepIdx === 0}
                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 disabled:opacity-40 cursor-pointer"
                  title="First step"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  disabled={stepIdx === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  title="Previous step (Left arrow)"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(frames.length - 1, i + 1))}
                  disabled={stepIdx >= frames.length - 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                  title="Next step (Right arrow)"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setStepIdx(frames.length - 1)}
                  disabled={stepIdx >= frames.length - 1}
                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 disabled:opacity-40 cursor-pointer"
                  title="Last step"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={Math.max(0, frames.length - 1)}
                  value={stepIdx}
                  onChange={(e) => setStepIdx(Number(e.target.value))}
                  aria-label="Execution step slider"
                  className="hidden md:block w-28 lg:w-36 accent-emerald-700 mx-1"
                />

                <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap pl-1">
                  {stepIdx + 1}/{frames.length}
                </span>
              </div>
            )}
          </div>

          {/* 2-Column Split — fits viewport height cleanly with internal scrolling only */}
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0">
            {/* Left: Syntax-Highlighted C Code Execution Pointer */}
            <div className="lg:col-span-7 flex flex-col min-h-[240px] lg:min-h-0 lg:border-r border-b lg:border-b-0 border-slate-200">
              <div className="px-4 py-1.5 bg-white border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
                <span className="font-semibold text-slate-700">Step-by-Step C Execution</span>
                <span className="font-mono tabular-nums">
                  {currentFrame ? `Line ${currentFrame.line}` : 'main.c'} · use ← → keys
                </span>
              </div>

              <div
                ref={codeScrollRef}
                className="flex-1 overflow-auto py-2 font-mono text-[13px] leading-6 bg-white"
              >
                {code.trim().length === 0 ? (
                  <div className="p-8 text-xs text-slate-400 text-center">
                    Editor is blank. Click <strong>Edit</strong> to write your C code.
                  </div>
                ) : (
                  codeLines.map((lineText, idx) => {
                    const ln = idx + 1;
                    const isCurrent = currentFrame?.line === ln;
                    const isError = isCurrent && currentFrame?.event === 'error';
                    const isPrev = currentFrame?.prevLine === ln && !isCurrent;
                    return (
                      <div
                        key={ln}
                        ref={isCurrent ? activeLineRef : undefined}
                        className={`flex items-center px-3 min-h-[26px] transition-colors ${
                          isError
                            ? 'bg-rose-50 font-medium'
                            : isCurrent
                            ? 'bg-emerald-50 font-medium'
                            : isPrev
                            ? 'bg-amber-50/70'
                            : ''
                        }`}
                      >
                        <span className="w-5 shrink-0 text-center font-bold select-none">
                          {isError ? (
                            <span className="text-rose-600">!</span>
                          ) : isCurrent ? (
                            <span className="text-emerald-700">→</span>
                          ) : isPrev ? (
                            <span className="text-amber-600">·</span>
                          ) : (
                            ''
                          )}
                        </span>
                        <span className="w-7 shrink-0 text-right pr-2.5 text-[11px] text-slate-400 tabular-nums select-none">
                          {ln}
                        </span>
                        <pre className="whitespace-pre font-mono">
                          {renderHighlightedLine(
                            lineText,
                            idx,
                            null,
                            handleTraceTokenHover,
                            () => setTraceTooltip(null)
                          )}
                        </pre>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Current Step + Memory Boxes + stdout stacked tightly inside viewport */}
            <div className="lg:col-span-5 flex flex-col min-h-0 p-3.5 gap-3 bg-slate-50/60 overflow-y-auto">
              {/* Current Step / Friendly Error */}
              <div
                className={`rounded-xl border p-3.5 shrink-0 ${
                  currentFrame?.event === 'error'
                    ? 'bg-rose-50 border-rose-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                <p
                  className={`text-[11px] font-semibold mb-1 ${
                    currentFrame?.event === 'error' ? 'text-rose-700' : 'text-slate-500'
                  }`}
                >
                  {currentFrame?.event === 'error' ? 'Simple Error Explanation' : 'What Happens at This Step'}
                </p>
                {currentFrame ? (
                  <p
                    className={`text-xs sm:text-sm leading-relaxed ${
                      currentFrame.event === 'error' ? 'text-rose-800 font-medium' : 'text-slate-800'
                    }`}
                  >
                    <GlossaryText text={currentFrame.explanation} />
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Press Next or Prev (or use ← → keys) to watch every line and variable update.
                  </p>
                )}
              </div>

              {/* Stack Frame & Memory Boxes */}
              <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex-1 min-h-[120px] flex flex-col overflow-hidden">
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <p className="text-xs font-semibold text-slate-700">Memory (Variables)</p>
                  <span className="text-[11px] font-mono text-slate-400">main()</span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                  {currentFrame && currentFrame.variables.length > 0 ? (
                    currentFrame.variables.map((v) => (
                      <div
                        key={`${v.name}-${currentFrame.step}`}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3 py-2 rounded-lg border ${
                          v.changed
                            ? 'border-emerald-300 bg-emerald-50/70 var-flash'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <GlossaryText text={v.type} className="text-[11px] font-mono" />
                          <span className="font-mono text-xs font-semibold text-slate-900">{v.name}</span>
                          {v.changed && (
                            <span className="text-[10px] font-semibold text-emerald-700">changed</span>
                          )}
                        </div>

                        {v.isList && v.listItems ? (
                          <div className="flex flex-wrap gap-1">
                            {v.listItems.map((item, idx) => (
                              <div
                                key={idx}
                                className="border border-slate-300 bg-white rounded px-2 py-0.5 text-center"
                              >
                                <div className="text-[9px] text-slate-400 font-mono leading-none">
                                  [{idx}]
                                </div>
                                <div className="text-xs font-mono font-medium text-slate-900">
                                  {item}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {v.value}
                          </span>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                      No variables created yet at this step.
                    </div>
                  )}
                </div>
              </div>

              {/* Console Output */}
              <div className="bg-slate-900 rounded-xl p-3.5 text-slate-100 shrink-0 max-h-36 overflow-y-auto">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1.5">
                  <Terminal className="w-3.5 h-3.5" />
                  Printed Output (stdout)
                </div>
                {currentFrame && currentFrame.output.length > 0 ? (
                  <pre className="font-mono text-xs leading-5 text-emerald-300 whitespace-pre-wrap">
                    {currentFrame.output.join('\n')}
                  </pre>
                ) : (
                  <p className="font-mono text-xs text-slate-500">Nothing printed yet.</p>
                )}
              </div>

              {/* Quick sample test case switcher inside trace view */}
              {testCases.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 pr-1">Switch case:</span>
                  {testCases.map((tc, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleRunTestCase(tc, idx)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
                        activeTestIdx === idx
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {tc.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <ConceptTooltipCard tooltip={editorHover} />
      <ConceptTooltipCard tooltip={traceTooltip} />
    </div>
  );
}
