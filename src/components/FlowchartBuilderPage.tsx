import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FileCode2, Lightbulb } from 'lucide-react';
import type { Chapter, FlowchartGraph, Question } from '../types';
import { FlowchartCanvas } from './FlowchartCanvas';
import { GlossaryText } from './GlossaryText';

const DEFAULT_BUILDER_GRAPH: FlowchartGraph = {
  nodes: [
    { id: 'b1', shape: 'start', label: 'Start', x: 250, y: 40 },
    { id: 'b2', shape: 'io', label: 'Read n', x: 250, y: 145 },
    { id: 'b3', shape: 'decision', label: 'n % 2 == 0 ?', x: 250, y: 250 },
    { id: 'b4', shape: 'io', label: 'Print "Even"', x: 76, y: 392 },
    { id: 'b5', shape: 'io', label: 'Print "Odd"', x: 424, y: 392 },
    { id: 'b6', shape: 'end', label: 'Stop', x: 250, y: 504 },
  ],
  edges: [
    { id: 'be1', from: 'b1', to: 'b2', branch: 'default' },
    { id: 'be2', from: 'b2', to: 'b3', branch: 'default' },
    { id: 'be3', from: 'b3', to: 'b4', branch: 'yes', label: 'Yes' },
    { id: 'be4', from: 'b3', to: 'b5', branch: 'no', label: 'No' },
    { id: 'be5', from: 'b4', to: 'b6', branch: 'default' },
    { id: 'be6', from: 'b5', to: 'b6', branch: 'default' },
  ],
};

function makeStarterForQuestion(): FlowchartGraph {
  return {
    nodes: [
      { id: 'u1', shape: 'start', label: 'Start', x: 250, y: 40 },
      { id: 'u2', shape: 'io', label: 'Read input', x: 250, y: 148 },
      { id: 'u3', shape: 'process', label: 'Compute logic', x: 250, y: 256 },
    ],
    edges: [
      { id: 'ue1', from: 'u1', to: 'u2', branch: 'default' },
      { id: 'ue2', from: 'u2', to: 'u3', branch: 'default' },
    ],
  };
}

interface FlowchartBuilderPageProps {
  chapters: Chapter[];
  questions: Question[];
  savedFlowcharts: Record<string, FlowchartGraph>;
  onSaveFlowchart: (targetId: string, graph: FlowchartGraph) => void;
  onAskTutor?: (question: Question | null) => void;
}

export function FlowchartBuilderPage({
  chapters,
  questions,
  savedFlowcharts,
  onSaveFlowchart,
  onAskTutor,
}: FlowchartBuilderPageProps) {
  const [selectedId, setSelectedId] = useState<string>('sandbox');
  const [graph, setGraph] = useState<FlowchartGraph>(
    () => savedFlowcharts['sandbox'] || DEFAULT_BUILDER_GRAPH
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  const practiceQuestions = useMemo(
    () => questions.filter((q) => q.chapterId !== 'getting-started'),
    [questions]
  );

  const selectedQuestion = useMemo(
    () => practiceQuestions.find((q) => q.id === selectedId) || null,
    [practiceQuestions, selectedId]
  );

  const groupedByChapter = useMemo(() => {
    return chapters
      .filter((c) => c.id !== 'getting-started')
      .map((c) => ({
        chapter: c,
        items: practiceQuestions
          .filter((q) => q.chapterId === c.id)
          .sort((a, b) => a.order - b.order),
      }))
      .filter((g) => g.items.length > 0);
  }, [chapters, practiceQuestions]);

  // Load saved graph when switching target problem or freeform sandbox
  useEffect(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (selectedId === 'sandbox') {
      setGraph(savedFlowcharts['sandbox'] || DEFAULT_BUILDER_GRAPH);
    } else if (savedFlowcharts[selectedId]) {
      setGraph(savedFlowcharts[selectedId]);
    } else {
      setGraph(makeStarterForQuestion());
    }
    setSavedNotice(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleGraphChange = (next: FlowchartGraph) => {
    setGraph(next);
    setSavedNotice(false);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    // Debounced write (>=1.2s) to keep Firestore write quota clean
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      onSaveFlowchart(selectedId, next);
      setSavedNotice(true);
    }, 1200);
  };

  const handleLoadReference = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const refGraph = selectedQuestion
      ? (JSON.parse(JSON.stringify(selectedQuestion.flowchart)) as FlowchartGraph)
      : DEFAULT_BUILDER_GRAPH;
    setGraph(refGraph);
    onSaveFlowchart(selectedId, refGraph);
    setSavedNotice(true);
  };

  return (
    <section className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">Flowchart Builder</h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Build flowcharts on a dedicated canvas for any assigned problem or freeform practice. Drag blocks, connect{' '}
            <strong>Yes</strong>/<strong>No</strong> diamond branches, use Undo/Redo, and two-click Delete Mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
            <FileCode2 className="w-4 h-4 text-emerald-700" />
            <span className="sr-only">Choose a problem</span>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg max-w-xs sm:max-w-sm"
            >
              <option value="sandbox">Freeform Sandbox (Blank Practice)</option>
              {groupedByChapter.map(({ chapter, items }) => (
                <optgroup key={chapter.id} label={`Ch ${chapter.number}: ${chapter.title}`}>
                  {items.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.order}. {q.shortTitle}
                      {savedFlowcharts[q.id] ? ' (Saved)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg">
              <Check className="w-3.5 h-3.5" />
              Saved to cloud
            </span>
          )}
        </div>
      </div>

      {selectedQuestion && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <span className="font-semibold text-emerald-700">{selectedQuestion.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{selectedQuestion.points} pts</span>
              {selectedQuestion.sampleOutput && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Sample Output: <strong className="font-mono text-slate-800">{selectedQuestion.sampleOutput}</strong>
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              {selectedQuestion.shortTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              <GlossaryText text={selectedQuestion.prompt} />
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadReference}
              className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Load Reference Flowchart
            </button>
            {onAskTutor && (
              <button
                type="button"
                onClick={() => onAskTutor(selectedQuestion)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Ask AI Tutor
              </button>
            )}
          </div>
        </div>
      )}

      <FlowchartCanvas
        graph={graph}
        editable
        onChange={handleGraphChange}
        onLoadReference={handleLoadReference}
      />
    </section>
  );
}
