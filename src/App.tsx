/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { GitBranch, Lightbulb } from 'lucide-react';
import { AdminPage } from './components/AdminPage';
import { AiTutorDrawer } from './components/AiTutorDrawer';
import { AuthGate } from './components/AuthGate';
import { BookmarksView } from './components/BookmarksView';
import { ChaptersView } from './components/ChaptersView';
import { CodeTraceVisualizer } from './components/CodeTraceVisualizer';
import { FlowchartCanvas } from './components/FlowchartCanvas';
import { ProblemWorkspace } from './components/ProblemWorkspace';
import { Sidebar, type AppView } from './components/Sidebar';
import { APP_CONFIG } from './config/appConfig';
import { CHAPTERS, FLOWCHART_DEFAULT_IDS } from './data/chapters';
import { SEED_QUESTIONS } from './data/questions';
import { api, setStoredToken } from './lib/api';
import { applyPalette, getStoredPalette, type PaletteId } from './lib/palettes';
import type { AuthUser, Chapter, FlowchartGraph, Question } from './types';

const DEFAULT_C_SANDBOX_SAMPLE = `#include <stdio.h>

int main() {
    int wallet = 1000;
    int shops[3] = {250, 150, 110};
    int total = 0;

    for (int i = 0; i < 3; i++) {
        total = total + shops[i];
    }

    int balance = wallet - total;
    printf("Total spent: %d\\n", total);
    printf("Balance left: %d\\n", balance);
    return 0;
}
`;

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

function chapterHasFlowchart(chapter: Chapter | null): boolean {
  if (!chapter) return false;
  return typeof chapter.includeFlowchart === 'boolean'
    ? chapter.includeFlowchart
    : FLOWCHART_DEFAULT_IDS.has(chapter.id);
}

export default function App() {
  const [view, setView] = useState<AppView>('chapters');
  const [chapters, setChapters] = useState<Chapter[]>(CHAPTERS);
  const [questions, setQuestions] = useState<Question[]>(SEED_QUESTIONS);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);

  // Standalone Builder & Code Lab states (Code Lab starts blank — no spoon-feeding!)
  const [playgroundCode, setPlaygroundCode] = useState('');
  const [sandboxGraph, setSandboxGraph] = useState<FlowchartGraph>(DEFAULT_BUILDER_GRAPH);

  // Student-selectable color palette (persisted in localStorage)
  const [palette, setPalette] = useState<PaletteId>(() => getStoredPalette());

  useEffect(() => {
    applyPalette(palette);
  }, [palette]);

  // AI Tutor drawer
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorContext, setTutorContext] = useState<{
    questionTitle?: string;
    questionPrompt?: string;
    activeLens?: string;
    userCode?: string;
    presetMode?: 'eli10' | 'chat';
  }>({});

  useEffect(() => {
    api.getBootstrap()
      .then((res) => {
        if (res.chapters?.length) setChapters(res.chapters);
        if (res.questions?.length) setQuestions(res.questions);
        if (res.user) setUser(res.user);
      })
      .catch(() => {
        // Keep defaults ready so user sees Sign In gate immediately
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  const activeQuestion = questions.find((q) => q.id === activeQuestionId) || null;
  const activeChapter = activeQuestion
    ? chapters.find((c) => c.id === activeQuestion.chapterId) || null
    : null;

  const handleNavigate = (next: AppView) => {
    setView(next);
    if (next === 'chapters') {
      setActiveQuestionId(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenQuestion = (q: Question) => {
    setActiveQuestionId(q.id);
    setSelectedChapterId(q.chapterId);
    setView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setStoredToken(null);
    setUser(null);
    setTutorOpen(false);
    setActiveQuestionId(null);
    setSelectedChapterId(null);
    setView('chapters');
  };

  const persistProgress = async (
    questionId: string,
    patch: { solved?: boolean; bookmark?: boolean; code?: string; flowchart?: FlowchartGraph }
  ) => {
    if (!user) return;
    // Optimistically reflect bookmark toggles immediately for snappy feedback
    if (typeof patch.bookmark === 'boolean') {
      setUser((prev) => {
        if (!prev) return prev;
        const nextIds = patch.bookmark
          ? prev.bookmarkedIds.includes(questionId)
            ? prev.bookmarkedIds
            : [...prev.bookmarkedIds, questionId]
          : prev.bookmarkedIds.filter((id) => id !== questionId);
        return { ...prev, bookmarkedIds: nextIds };
      });
    }
    try {
      const res = await api.saveProgress({ questionId, ...patch });
      setUser(res.user);
    } catch {
      // Non-blocking background save
    }
  };

  // Prevent flashing the sign-in screen before checking active session
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--ll-canvas)] text-[var(--ll-text)]">
        <span className="font-display text-lg font-semibold text-slate-600">
          Loading {APP_CONFIG.name}...
        </span>
      </div>
    );
  }

  // Require sign-in before accessing any part of the app
  if (!user) {
    return (
      <AuthGate
        palette={palette}
        onChangePalette={setPalette}
        onSuccess={(signedInUser) => {
          setUser(signedInUser);
          setView(signedInUser.role === 'admin' ? 'admin' : 'chapters');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--ll-canvas)] text-[var(--ll-text)] transition-colors">
      <Sidebar
        view={view}
        user={user}
        totalQuestions={questions.length}
        palette={palette}
        onChangePalette={setPalette}
        onNavigate={handleNavigate}
        onOpenTutor={() => {
          setTutorContext({
            questionTitle: activeQuestion?.shortTitle,
            questionPrompt: activeQuestion?.prompt,
            presetMode: 'chat',
          });
          setTutorOpen(true);
        }}
        onLogout={() => void handleLogout()}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <main className="flex-1">
          {view === 'chapters' && (
            <ChaptersView
              chapters={chapters}
              questions={questions}
              user={user}
              selectedChapterId={selectedChapterId}
              onSelectChapter={(cid) => {
                setSelectedChapterId(cid);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenQuestion={handleOpenQuestion}
              onToggleBookmark={(qid, nextVal) => void persistProgress(qid, { bookmark: nextVal })}
              onOpenBuilder={() => handleNavigate('builder')}
            />
          )}

          {view === 'bookmarks' && (
            <BookmarksView
              chapters={chapters}
              questions={questions}
              bookmarkedIds={user.bookmarkedIds}
              solvedIds={user.solvedIds}
              onToggleBookmark={(qid, nextVal) => void persistProgress(qid, { bookmark: nextVal })}
              onOpenQuestion={handleOpenQuestion}
              onBrowseChapters={() => handleNavigate('chapters')}
            />
          )}

          {view === 'workspace' && activeQuestion && (
            <ProblemWorkspace
              question={activeQuestion}
              chapterTitle={activeChapter?.title || 'Chapter'}
              includeFlowchart={chapterHasFlowchart(activeChapter)}
              isSolved={user.solvedIds.includes(activeQuestion.id)}
              isBookmarked={user.bookmarkedIds.includes(activeQuestion.id)}
              initialCode={user.savedCode[activeQuestion.id]}
              initialFlowchart={user.savedFlowcharts[activeQuestion.id]}
              onBack={() => {
                setActiveQuestionId(null);
                setView('chapters');
              }}
              onToggleBookmark={() =>
                void persistProgress(activeQuestion.id, {
                  bookmark: !user.bookmarkedIds.includes(activeQuestion.id),
                })
              }
              onMarkSolved={() => void persistProgress(activeQuestion.id, { solved: true })}
              onSaveCode={(c) => void persistProgress(activeQuestion.id, { code: c })}
              onSaveFlowchart={(g) => void persistProgress(activeQuestion.id, { flowchart: g })}
              onOpenTutor={(ctx) => {
                setTutorContext({
                  questionTitle: activeQuestion.shortTitle,
                  questionPrompt: activeQuestion.prompt,
                  activeLens: ctx.activeLens,
                  userCode: ctx.userCode,
                  presetMode: ctx.presetMode,
                });
                setTutorOpen(true);
              }}
            />
          )}

          {view === 'builder' && (
            <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
              <div>
                <h1 className="font-display text-3xl font-bold text-slate-900">Flowchart Builder</h1>
                <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                  Drag or add blocks onto the blueprint canvas. Use diamond Decision blocks to wire explicit{' '}
                  <strong>Yes</strong> and <strong>No</strong> branches. Click Delete Mode to remove blocks or connectors in two clicks.
                </p>
              </div>
              <FlowchartCanvas
                graph={sandboxGraph}
                editable
                onChange={setSandboxGraph}
                onLoadReference={() => setSandboxGraph(DEFAULT_BUILDER_GRAPH)}
              />
            </section>
          )}

          {view === 'codelab' && (
            <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="font-display text-3xl font-bold text-slate-900">Code Lab (C)</h1>
                  <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                    Write your own C code and step through every line, variable update, loop condition, and printed output inside memory frames.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setTutorContext({
                      questionTitle: 'C Code Lab Sandbox',
                      userCode: playgroundCode,
                      presetMode: 'chat',
                    });
                    setTutorOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  Ask AI Tutor
                </button>
              </div>
              <CodeTraceVisualizer
                code={playgroundCode}
                onChangeCode={setPlaygroundCode}
                sandboxSample={DEFAULT_C_SANDBOX_SAMPLE}
                logicBlueprint="Practice any C program using #include <stdio.h>, int main(), variables, scanf/printf, if/else, loops, or arrays — then visualize each step in memory."
              />
            </section>
          )}

          {view === 'admin' && (
            <AdminPage
              user={user}
              chapters={chapters}
              questions={questions}
              onRequireAdminAuth={() => setView('chapters')}
              onChaptersChanged={setChapters}
              onQuestionsChanged={setQuestions}
            />
          )}
        </main>

        {/* Quiet minimal footer */}
        <footer className="border-t border-slate-200 bg-white mt-12 py-5 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2 font-display font-semibold text-slate-800">
              <img
                src="/assets/aistudio/file_000000000a0482118f09e77c4bfdf3c2_44eea988.png"
                alt="LogicLens logo"
                className="w-6 h-6 rounded-md object-cover shrink-0"
              />
              <span>{APP_CONFIG.name}</span>
            </span>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button onClick={() => handleNavigate('chapters')} className="hover:text-emerald-700 cursor-pointer">
                Chapters
              </button>
              <button onClick={() => handleNavigate('bookmarks')} className="hover:text-emerald-700 cursor-pointer">
                Bookmarks
              </button>
              <button onClick={() => handleNavigate('builder')} className="hover:text-emerald-700 cursor-pointer">
                Flowchart Builder
              </button>
              <button onClick={() => handleNavigate('codelab')} className="hover:text-emerald-700 cursor-pointer">
                Code Lab
              </button>
            </div>
            <span>© {new Date().getFullYear()} {APP_CONFIG.name}</span>
          </div>
        </footer>
      </div>

      {/* Compact corner quick-access dock (Flowchart Builder + AI Tutor) */}
      {!tutorOpen && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
          {view !== 'builder' && view !== 'workspace' && (
            <button
              onClick={() => handleNavigate('builder')}
              aria-label="Open Flowchart Builder"
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-full shadow-lg hover:bg-emerald-50 transition-colors cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-700" />
              Flowchart
            </button>
          )}
          {view !== 'workspace' && (
            <button
              onClick={() => {
                setTutorContext({ presetMode: 'chat' });
                setTutorOpen(true);
              }}
              aria-label="Open AI Tutor"
              className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-slate-900 rounded-full shadow-lg hover:bg-emerald-800 transition-colors cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              AI Tutor
            </button>
          )}
        </div>
      )}

      <AiTutorDrawer
        open={tutorOpen}
        onClose={() => setTutorOpen(false)}
        questionTitle={tutorContext.questionTitle}
        questionPrompt={tutorContext.questionPrompt}
        activeLens={tutorContext.activeLens}
        userCode={tutorContext.userCode}
        initialPreset={tutorContext.presetMode}
      />
    </div>
  );
}
