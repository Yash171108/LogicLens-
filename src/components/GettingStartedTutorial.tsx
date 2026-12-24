import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Circle,
  Code2,
  GitBranch,
  Lightbulb,
  Play,
  Sparkles,
} from 'lucide-react';

export const TUTORIAL_STEP_IDS = [
  'walkthrough',
  'flowchart',
  'codelab',
  'bookmarks',
  'tutor',
] as const;

interface GettingStartedTutorialProps {
  totalChapters: number;
  completedStepIds: string[];
  onToggleStep: (stepId: string, done: boolean) => void;
  onBack: () => void;
  onStartChapterTwo: () => void;
  onOpenBuilder: () => void;
  onOpenCodeLab: () => void;
  onOpenBookmarks: () => void;
  onOpenTutor: () => void;
}

type DemoLens = 'number' | 'story' | 'science';

const DEMO_LENSES: Record<DemoLens, { title: string; badge: string; body: string; note: string }> = {
  number: {
    title: 'Number Lens',
    badge: 'Digits & Math',
    body: 'n = 1234 → n % 10 gives 4 (last digit). Then n / 10 drops the 4 and leaves 123.',
    note: 'Best when you want to see exact arithmetic and iteration tables.',
  },
  story: {
    title: 'Story Lens',
    badge: 'Everyday Analogy',
    body: 'Imagine peeling stickers off the right end of a train one by one and placing them in a new box in reverse order.',
    note: 'Best when a formula feels confusing and you want a simple picture.',
  },
  science: {
    title: 'Science Lens',
    badge: 'Physical Model',
    body: 'Like a shift register transferring one bit pulse per clock tick into a reversed output buffer.',
    note: 'Best when you want to connect code logic to physics, chemistry, or biology systems.',
  },
};

export function GettingStartedTutorial({
  totalChapters,
  completedStepIds,
  onToggleStep,
  onBack,
  onStartChapterTwo,
  onOpenBuilder,
  onOpenCodeLab,
  onOpenBookmarks,
  onOpenTutor,
}: GettingStartedTutorialProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [demoLens, setDemoLens] = useState<DemoLens>('number');
  const [demoStep, setDemoStep] = useState(1);

  const completedSet = new Set(completedStepIds);
  const completedCount = TUTORIAL_STEP_IDS.filter((id) => completedSet.has(id)).length;
  const pct = Math.round((completedCount / TUTORIAL_STEP_IDS.length) * 100);

  const stepsMeta = [
    { id: 'walkthrough', number: 1, title: 'Visual Walkthrough', short: '3-Lens Replay', icon: Play },
    { id: 'flowchart', number: 2, title: 'Flowchart Builder', short: 'Dedicated Canvas', icon: GitBranch },
    { id: 'codelab', number: 3, title: 'Code & Trace', short: 'Live Memory Frames', icon: Code2 },
    { id: 'bookmarks', number: 4, title: 'Bookmarks & Progress', short: 'Cloud Revision Queue', icon: Bookmark },
    { id: 'tutor', number: 5, title: 'AI Tutor', short: 'Hints & ELI10', icon: Lightbulb },
  ] as const;

  const activeStep = stepsMeta[activeIndex];
  const isStepDone = completedSet.has(activeStep.id);

  const handleMarkAndNext = () => {
    if (!isStepDone) onToggleStep(activeStep.id, true);
    if (activeIndex < stepsMeta.length - 1) {
      setActiveIndex(activeIndex + 1);
    }
  };

  return (
    <section className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Top breadcrumb */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-700 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        All {totalChapters} Chapters
      </button>

      {/* Editorial Tutorial Hero */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <Sparkles className="w-3.5 h-3.5" />
            Interactive Platform Guide · 5 Quick Lessons
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Welcome to LogicLens
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            New here? Follow this short interactive walkthrough to learn how to use every tool on the site before diving into your first problem chapter. Your checklist saves automatically to the cloud.
          </p>
        </div>

        <div className="lg:w-64 shrink-0 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-600 font-medium">Tutorial Progress</span>
            <span className="text-emerald-700 font-semibold">
              {completedCount}/{TUTORIAL_STEP_IDS.length} ({pct}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            {completedCount === TUTORIAL_STEP_IDS.length
              ? 'All set! Jump into Chapter 2 to solve your first problem.'
              : 'Estimated time: ~5 minutes'}
          </p>
        </div>
      </div>

      {/* Main Two-Column Tutorial Layout (Docs / Interactive Guide style) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Step Navigator */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Guide Outline
          </p>
          {stepsMeta.map((step, idx) => {
            const Icon = step.icon;
            const active = idx === activeIndex;
            const done = completedSet.has(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`w-full text-left px-3 py-3 rounded-lg flex items-center gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'border border-transparent hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span className="shrink-0">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Circle className={`w-4 h-4 ${active ? 'text-emerald-600' : 'text-slate-300'}`} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold truncate">
                    {step.number}. {step.title}
                  </span>
                  <span className="block text-[11px] text-slate-500 truncate">{step.short}</span>
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`} />
              </button>
            );
          })}
        </aside>

        {/* Right Interactive Lesson Card */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <p className="text-xs font-mono font-semibold text-emerald-700">
                Lesson {activeStep.number} of {stepsMeta.length}
              </p>
              <h2 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
                {activeStep.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onToggleStep(activeStep.id, !isStepDone)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                isStepDone
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isStepDone ? 'Completed' : 'Mark Complete'}
            </button>
          </div>

          {/* ── Step 1: Visual Walkthrough Interactive Sandbox ── */}
          {activeStep.id === 'walkthrough' && (
            <div className="space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">
                Every problem page opens with two focused tabs: <strong>1. Visual Walkthrough</strong> and <strong>2. Code &amp; Trace</strong>. In Visual Walkthrough, switch between three explanation lenses and step through how your inputs transform.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">Try switching lenses below:</span>
                  <div className="inline-flex gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                    {(['number', 'story', 'science'] as DemoLens[]).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setDemoLens(l)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                          demoLens === l ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <strong className="text-slate-900">{DEMO_LENSES[demoLens].title}</strong>
                    <span className="font-mono text-emerald-700">{DEMO_LENSES[demoLens].badge}</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{DEMO_LENSES[demoLens].body}</p>
                  <p className="text-xs text-slate-500 pt-1">{DEMO_LENSES[demoLens].note}</p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs font-mono text-slate-600">
                    Playback Step {demoStep} of 3:{' '}
                    <strong className="text-slate-900">
                      {demoStep === 1 ? 'Read input' : demoStep === 2 ? 'Process formula' : 'Print output'}
                    </strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDemoStep((s) => Math.max(1, s - 1))}
                      className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemoStep((s) => Math.min(3, s + 1))}
                      className="px-2.5 py-1 text-xs font-medium bg-emerald-700 text-white rounded cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                Tip: Edit the <strong>Test Inputs</strong> bar above any walkthrough to recompute every step immediately with your own numbers.
              </p>
            </div>
          )}

          {/* ── Step 2: Flowchart Builder ── */}
          {activeStep.id === 'flowchart' && (
            <div className="space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">
                The <strong>Flowchart Builder</strong> now has its own dedicated page in the sidebar so your problem-solving screen stays clean and distraction-free. Pick any problem from the dropdown to draft its flowchart, compare with the reference diagram, and auto-save to the cloud.
              </p>

              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { shape: 'Oval', name: 'Start / Stop', use: 'Marks where the algorithm begins and ends.' },
                  { shape: 'Parallelogram', name: 'Input / Output', use: 'Reads inputs (scanf) or displays results (printf).' },
                  { shape: 'Rectangle', name: 'Process', use: 'Calculations and variable updates like sum = a + b.' },
                  { shape: 'Diamond', name: 'Decision', use: 'Yes/No conditions that split into two labeled arrows.' },
                ].map((item) => (
                  <div key={item.name} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="text-[11px] font-mono font-semibold text-emerald-700">{item.shape}</span>
                    <p className="text-sm font-bold text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.use}</p>
                  </div>
                ))}
              </div>

              <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-5">
                <li>Drag blocks anywhere on the blueprint canvas; the grid expands automatically downward.</li>
                <li>Use <strong>Delete Mode</strong> to remove a block or connector in two clicks.</li>
                <li>Use <strong>Undo / Redo</strong> freely, or click <strong>Load Reference Flowchart</strong> to study the model solution.</li>
              </ul>

              <button
                type="button"
                onClick={onOpenBuilder}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                Open Flowchart Builder
              </button>
            </div>
          )}

          {/* ── Step 3: Code & Trace ── */}
          {activeStep.id === 'codelab' && (
            <div className="space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">
                Write real C code inside <strong>2. Code &amp; Trace</strong> (on every problem) or practice freely inside the <strong>Code Lab</strong> page. Instead of guessing why a bug happened, step through every line and watch memory boxes update live.
              </p>

              <div className="bg-slate-900 text-slate-100 rounded-xl p-4 font-mono text-xs leading-relaxed overflow-x-auto">
                <div><span className="text-sky-300">#include</span> &lt;stdio.h&gt;</div>
                <div className="mt-1"><span className="text-purple-300">int</span> main() {'{'}</div>
                <div className="pl-4"><span className="text-purple-300">int</span> n;</div>
                <div className="pl-4"><span className="text-amber-300">scanf</span>(<span className="text-emerald-300">&quot;%d&quot;</span>, &amp;n);</div>
                <div className="pl-4"><span className="text-purple-300">if</span> (n % 2 == 0) <span className="text-amber-300">printf</span>(<span className="text-emerald-300">&quot;Even&quot;</span>);</div>
                <div className="pl-4"><span className="text-purple-300">else</span> <span className="text-amber-300">printf</span>(<span className="text-emerald-300">&quot;Odd&quot;</span>);</div>
                <div className="pl-4"><span className="text-purple-300">return</span> 0;</div>
                <div>{'}'}</div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <strong className="block text-slate-900 mb-1">Auto-Indent &amp; Format</strong>
                  <span className="text-slate-600">Press Enter after <code>{'{'}</code> or use Tab and Format to keep code readable.</span>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <strong className="block text-slate-900 mb-1">Sample &amp; Custom Input</strong>
                  <span className="text-slate-600">Click visible test cases or type your own values to verify edge cases.</span>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <strong className="block text-slate-900 mb-1">Friendly Error Tips</strong>
                  <span className="text-slate-600">Missing semicolons or mismatched brackets are explained in plain English.</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenCodeLab}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                Try Code Lab
              </button>
            </div>
          )}

          {/* ── Step 4: Bookmarks & Progress ── */}
          {activeStep.id === 'bookmarks' && (
            <div className="space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">
                Every solved problem, point earned, saved C draft, flowchart, and bookmarked challenge is synced automatically to your account.
              </p>

              <div className="space-y-3 text-sm">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <Bookmark className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <strong className="block text-slate-900">Build a Revision Queue</strong>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Tap Save / Bookmark on any tricky challenge to collect it in your Bookmarks page for quick exam revision.
                    </p>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <strong className="block text-slate-900">Add Your Roll Number</strong>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Use &ldquo;Add Roll&rdquo; in the bottom-left profile card so your faculty instructor can track your chapter mastery accurately.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenBookmarks}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                View My Bookmarks
              </button>
            </div>
          )}

          {/* ── Step 5: AI Tutor ── */}
          {activeStep.id === 'tutor' && (
            <div className="space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">
                Whenever you get stuck, tap the <strong>AI Tutor</strong> button in the bottom-right corner or inside the sidebar. It reads the problem you are viewing so you can ask targeted follow-ups without spoiling the full solution right away.
              </p>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                {[
                  { label: 'Explain', desc: 'Clear, structured answer to your question in plain language.' },
                  { label: 'Dry Run Code', desc: 'Step-by-step execution trace showing variable states.' },
                  { label: 'Real-World Analogy', desc: 'Maps each variable and step to physical everyday objects.' },
                  { label: 'Hint / Step-by-Step', desc: 'Guides your next step without spoiling the full solution.' },
                ].map((m) => (
                  <div key={m.label} className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200">
                    <strong className="block text-amber-950 mb-0.5">{m.label}</strong>
                    <span className="text-amber-900/80">{m.desc}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenTutor}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-amber-100 border border-amber-300 hover:bg-amber-200 rounded-lg cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-700" />
                Open AI Tutor
              </button>
            </div>
          )}

          {/* Bottom Navigation Bar */}
          <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Previous Lesson
            </button>

            {activeIndex < stepsMeta.length - 1 ? (
              <button
                type="button"
                onClick={handleMarkAndNext}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {isStepDone ? 'Next Lesson' : 'Complete & Continue'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!isStepDone) onToggleStep(activeStep.id, true);
                  onStartChapterTwo();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Start Chapter 2: Simple Math Logic
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
