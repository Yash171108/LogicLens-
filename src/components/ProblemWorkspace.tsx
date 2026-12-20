import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Code2,
  GitBranch,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  Play,
} from 'lucide-react';
import type { WalkthroughLens } from '../lib/walkthroughEngine';
import type { FlowchartGraph, Question } from '../types';
import { CodeTraceVisualizer } from './CodeTraceVisualizer';
import { FlowchartCanvas } from './FlowchartCanvas';
import { GlossaryText } from './GlossaryText';
import { VisualLogicWalkthrough } from './VisualLogicWalkthrough';

type WorkspaceTab = 'walkthrough' | 'build' | 'code';

interface ProblemWorkspaceProps {
  question: Question;
  chapterTitle: string;
  includeFlowchart: boolean;
  isSolved: boolean;
  isBookmarked: boolean;
  initialCode?: string;
  initialFlowchart?: FlowchartGraph;
  onBack: () => void;
  onToggleBookmark: () => void;
  onMarkSolved: () => void;
  onSaveCode: (code: string) => void;
  onSaveFlowchart: (graph: FlowchartGraph) => void;
  onOpenTutor: (context: { activeLens: string; userCode: string; presetMode?: 'eli10' | 'chat' }) => void;
}

export function ProblemWorkspace({
  question,
  chapterTitle,
  includeFlowchart,
  isSolved,
  isBookmarked,
  initialCode,
  initialFlowchart,
  onBack,
  onToggleBookmark,
  onMarkSolved,
  onSaveCode,
  onSaveFlowchart,
  onOpenTutor,
}: ProblemWorkspaceProps) {
  const [tab, setTab] = useState<WorkspaceTab>('walkthrough');
  const [lens, setLens] = useState<WalkthroughLens>('number');
  const [showHints, setShowHints] = useState(false);

  // User editable C code starts BLANK (no spoon-feeding!) unless student saved their own draft
  const [code, setCode] = useState(initialCode ?? '');
  const [builderGraph, setBuilderGraph] = useState<FlowchartGraph>(
    initialFlowchart ?? {
      nodes: [
        { id: 'u1', shape: 'start', label: 'Start', x: 240, y: 40 },
        { id: 'u2', shape: 'io', label: 'Read input', x: 240, y: 148 },
        { id: 'u3', shape: 'decision', label: 'Condition ?', x: 240, y: 256 },
      ],
      edges: [
        { id: 'ue1', from: 'u1', to: 'u2', branch: 'default' },
        { id: 'ue2', from: 'u2', to: 'u3', branch: 'default' },
      ],
    }
  );

  const [inputValues, setInputValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    question.sampleInputs.forEach((inp) => {
      out[inp.name] = inp.defaultValue;
    });
    return out;
  });

  // Reset cleanly when switching question
  useEffect(() => {
    setCode(initialCode ?? '');
    const out: Record<string, string> = {};
    question.sampleInputs.forEach((inp) => {
      out[inp.name] = inp.defaultValue;
    });
    setInputValues(out);
    setShowHints(false);
    if (!includeFlowchart) {
      setTab((prev) => (prev === 'build' ? 'walkthrough' : prev));
    }
  }, [question.id, initialCode, question.sampleInputs, includeFlowchart]);

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
      {/* Top Breadcrumb + Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {chapterTitle}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleBookmark}
            aria-pressed={isBookmarked}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              isBookmarked
                ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            {isBookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          <button
            onClick={() => onOpenTutor({ activeLens: lens, userCode: code, presetMode: 'eli10' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Explain like I&apos;m 10
          </button>

          <button
            onClick={() => onOpenTutor({ activeLens: lens, userCode: code, presetMode: 'chat' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            AI Tutor
          </button>
        </div>
      </div>

      {/* Problem Heading */}
      <div className="py-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-1.5">
          <span>{chapterTitle}</span>
          <span aria-hidden="true">·</span>
          <span
            className={`font-medium ${
              question.difficulty === 'Easy'
                ? 'text-emerald-700'
                : question.difficulty === 'Medium'
                ? 'text-amber-700'
                : 'text-rose-700'
            }`}
          >
            {question.difficulty}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{question.points} pts</span>
          <span aria-hidden="true">·</span>
          <span>{includeFlowchart ? 'Algorithm + Flowchart' : 'Algorithm & C Logic'}</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Solved
              </span>
            </>
          )}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          {question.shortTitle}
        </h1>
        <p className="text-sm sm:text-base text-slate-700 mt-1.5 whitespace-pre-line leading-relaxed max-w-4xl">
          <GlossaryText text={question.prompt} />
        </p>
      </div>

      {/* Workspace Mode Tabs (Flowchart Builder tab only shown for Ch 1–3 or lessons with includeFlowchart enabled) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            onClick={() => setTab('walkthrough')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'walkthrough' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            1. Visual Walkthrough
          </button>

          <button
            onClick={() => setTab('build')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'build' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            2. Build Flowchart
          </button>

          <button
            onClick={() => setTab('code')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'code' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            3. Code & Trace
          </button>
        </div>

        <button
          onClick={() => setShowHints((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          {showHints ? 'Hide Hints' : `Official Hints (${question.hints.length})`}
        </button>
      </div>

      {/* Expandable Hints Strip */}
      {showHints && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
          <p className="text-xs font-semibold text-amber-900">Step-by-Step Hints</p>
          {question.hints.map((h, i) => (
            <p key={i} className="text-xs sm:text-sm text-amber-950">
              {i + 1}. <GlossaryText text={h} />
            </p>
          ))}
        </div>
      )}

      {/* ── TAB 1: Single Animation — Visual Logic Walkthrough (Number / Story / Science) ── */}
      {tab === 'walkthrough' && (
        <div className="space-y-4">
          {question.sampleInputs.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="pb-1.5">
                  <p className="text-xs font-semibold text-slate-800">Test Inputs</p>
                  <p className="text-[11px] text-slate-500">Change values to update the walkthrough live</p>
                </div>
                {question.sampleInputs.map((inp) => (
                  <label key={inp.name} className="block w-32 sm:w-36">
                    <span className="block text-[11px] text-slate-500 mb-0.5 truncate">{inp.label}</span>
                    <input
                      type="text"
                      value={inputValues[inp.name] ?? ''}
                      onChange={(e) =>
                        setInputValues((prev) => ({ ...prev, [inp.name]: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </label>
                ))}
              </div>
              {question.sampleOutput && (
                <p className="text-xs font-mono text-slate-500 sm:text-right shrink-0">
                  Sample output: <strong className="text-slate-800">{question.sampleOutput}</strong>
                </p>
              )}
            </div>
          )}

          <VisualLogicWalkthrough
            question={question}
            inputValues={inputValues}
            activeLens={lens}
            onChangeLens={setLens}
            onAskTutor={(targetLens, presetMode) =>
              onOpenTutor({ activeLens: targetLens, userCode: code, presetMode })
            }
          />

          {/* Compact Algorithm steps summary for chapters without Flowchart Builder */}
          {!includeFlowchart && question.lenses.algorithmic && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">Algorithm Blueprint</p>
                <button
                  type="button"
                  onClick={() => setTab('build')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  Open Flowchart Builder
                </button>
              </div>
              <pre className="text-xs sm:text-sm font-mono text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-lg border border-slate-200 p-4">
                <GlossaryText text={question.lenses.algorithmic} />
              </pre>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: Flowchart Builder (accessible from any problem!) ── */}
      {tab === 'build' && (
        <FlowchartCanvas
          graph={builderGraph}
          editable
          onChange={(next) => {
            setBuilderGraph(next);
            onSaveFlowchart(next);
          }}
          onLoadReference={() => {
            setBuilderGraph(JSON.parse(JSON.stringify(question.flowchart)));
            onSaveFlowchart(question.flowchart);
          }}
        />
      )}

      {/* ── Code & Trace Tab (Clean space to write C code + visible sample test cases + custom input + step-by-step memory visualizer) ── */}
      {tab === 'code' && (
        <CodeTraceVisualizer
          code={code}
          onChangeCode={setCode}
          sampleInputs={question.sampleInputs}
          inputValues={inputValues}
          onChangeInput={(name, val) => setInputValues((prev) => ({ ...prev, [name]: val }))}
          logicBlueprint={question.lenses.algorithmic}
          expectedFormat={question.sampleOutput}
          testCases={question.testCases}
          onSolved={onMarkSolved}
          onSaveDraft={onSaveCode}
        />
      )}
    </section>
  );
}
