/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Lightbulb } from 'lucide-react';
import { AdminChaptersProgress } from './components/AdminChaptersProgress';
import { AdminPage } from './components/AdminPage';
import { AiTutorDrawer } from './components/AiTutorDrawer';
import { AuthGate } from './components/AuthGate';
import { BookmarksView } from './components/BookmarksView';
import { ChaptersView } from './components/ChaptersView';
import { CodeTraceVisualizer } from './components/CodeTraceVisualizer';
import { FlowchartBuilderPage } from './components/FlowchartBuilderPage';
import { ProblemWorkspace } from './components/ProblemWorkspace';
import { Sidebar, type AppView } from './components/Sidebar';
import { APP_CONFIG } from './config/appConfig';
import { CHAPTERS } from './data/chapters';
import { SEED_QUESTIONS } from './data/questions';
import { api, setStoredToken } from './lib/api';
import { sortChapters } from './lib/chapterOrder';
import { auth, testConnection } from './lib/firebase';
import {
  loadCatalogFromFirestore,
  loadOrCreateUserProfile,
  saveProgressPatch,
  saveUserRollNo,
} from './lib/firestoreStore';
import { applyPalette, getStoredPalette, type PaletteId } from './lib/palettes';
import type { AuthUser, Chapter, FlowchartGraph, Question } from './types';

const GOOGLE_INTENT_KEY = 'll_google_intent';

function readGoogleIntent(): 'student' | 'admin' | null {
  try {
    const val = window.sessionStorage.getItem(GOOGLE_INTENT_KEY);
    return val === 'student' || val === 'admin' ? val : null;
  } catch {
    return null;
  }
}

function writeGoogleIntent(intent: 'student' | 'admin' | null) {
  try {
    if (intent) window.sessionStorage.setItem(GOOGLE_INTENT_KEY, intent);
    else window.sessionStorage.removeItem(GOOGLE_INTENT_KEY);
  } catch {
    // ignore storage errors
  }
}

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

export default function App() {
  const [view, setView] = useState<AppView>('chapters');
  const [chapters, setChapters] = useState<Chapter[]>(CHAPTERS);
  const [questions, setQuestions] = useState<Question[]>(SEED_QUESTIONS);
  const [hasCloudCatalog, setHasCloudCatalog] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);

  // Code Lab sandbox starts blank
  const [playgroundCode, setPlaygroundCode] = useState('');

  // Student-selectable color palette (persisted in localStorage)
  const [palette, setPalette] = useState<PaletteId>(() => getStoredPalette());

  useEffect(() => {
    applyPalette(palette);
  }, [palette]);

  // AI Tutor drawer (students only)
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorContext, setTutorContext] = useState<{
    questionTitle?: string;
    questionPrompt?: string;
    activeLens?: string;
    userCode?: string;
    presetMode?: 'eli10' | 'chat';
  }>({});
  const workspaceCtxRef = useRef<{ activeLens: string; userCode: string }>({
    activeLens: 'number',
    userCode: '',
  });
  const handleWorkspaceContextChange = useCallback(
    (ctx: { activeLens: string; userCode: string }) => {
      workspaceCtxRef.current = ctx;
    },
    []
  );

  // Hybrid Auth Readiness Gate: Firebase Google Sign-In + server-side Roll No./Admin credentials
  useEffect(() => {
    void testConnection();
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;

      if (firebaseUser) {
        setStoredToken(null);
        const intent = readGoogleIntent();
        try {
          const catalog = await loadCatalogFromFirestore();
          if (!active) return;
          setChapters(catalog.chapters);
          setQuestions(catalog.questions);
          setHasCloudCatalog(catalog.hasCloudChapters && catalog.hasCloudQuestions);

          const profile = await loadOrCreateUserProfile(firebaseUser, catalog.questions);
          if (!active) return;

          if (intent === 'admin' && profile.role !== 'admin') {
            writeGoogleIntent(null);
            setAuthError(
              'This Google account does not have faculty admin access. Use Student sign-in or contact your administrator.'
            );
            await signOut(auth).catch(() => {});
            setUser(null);
            return;
          }

          const effectiveRole = intent === 'student' ? 'student' : profile.role;
          writeGoogleIntent(null);
          setAuthError('');
          setUser({
            ...profile,
            role: effectiveRole,
            authProvider: 'firebase',
          });
          setView(effectiveRole === 'admin' ? 'admin' : 'chapters');
        } catch (err) {
          console.error('Failed to hydrate Firebase session:', err);
          let message = 'Unable to finish Google Sign-In. Please try again.';
          if (err instanceof Error && err.message) {
            try {
              const parsed = JSON.parse(err.message) as { error?: string; path?: string };
              message = parsed.error
                ? `Account setup failed (${parsed.path || 'database'}): ${parsed.error}`
                : err.message;
            } catch {
              message = err.message;
            }
          }
          writeGoogleIntent(null);
          if (active) {
            setAuthError(message);
            await signOut(auth).catch(() => {});
            setUser(null);
          }
        } finally {
          if (active) setAuthChecked(true);
        }
        return;
      }

      // No Firebase user: check for an active Roll No./Admin credential session
      try {
        const res = await api.getBootstrap();
        if (!active) return;
        if (res.chapters?.length) setChapters(sortChapters(res.chapters));
        if (res.questions?.length) setQuestions(res.questions);
        if (res.user) {
          setHasCloudCatalog(true);
          setUser({ ...res.user, authProvider: 'credentials' });
          setView(res.user.role === 'admin' ? 'admin' : 'chapters');
        } else {
          setUser(null);
        }
      } catch (err) {
        console.error('Failed to restore credential session:', err);
        if (active) setUser(null);
      } finally {
        if (active) setAuthChecked(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const isAdmin = user?.role === 'admin';
  const activeQuestion = questions.find((q) => q.id === activeQuestionId) || null;
  const activeChapter = activeQuestion
    ? chapters.find((c) => c.id === activeQuestion.chapterId) || null
    : null;

  const handleNavigate = (next: AppView) => {
    if (isAdmin && next !== 'chapters' && next !== 'admin') {
      return;
    }
    setView(next);
    if (next === 'chapters') {
      setActiveQuestionId(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenQuestion = (q: Question) => {
    if (isAdmin) return;
    setActiveQuestionId(q.id);
    setSelectedChapterId(q.chapterId);
    setView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    writeGoogleIntent(null);
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    await api.logout().catch(() => {});
    setStoredToken(null);
    setUser(null);
    setTutorOpen(false);
    setActiveQuestionId(null);
    setSelectedChapterId(null);
    setView('chapters');
  };

  const persistProgress = async (patch: {
    questionId?: string;
    solved?: boolean;
    bookmark?: boolean;
    tutorialStepId?: string;
    tutorialStepDone?: boolean;
    code?: string;
    flowchart?: FlowchartGraph;
  }) => {
    if (!user) return;
    // Optimistically reflect bookmark & tutorial step toggles immediately
    if (patch.questionId && typeof patch.bookmark === 'boolean') {
      setUser((prev) => {
        if (!prev) return prev;
        const nextIds = patch.bookmark
          ? prev.bookmarkedIds.includes(patch.questionId!)
            ? prev.bookmarkedIds
            : [...prev.bookmarkedIds, patch.questionId!]
          : prev.bookmarkedIds.filter((id) => id !== patch.questionId);
        return { ...prev, bookmarkedIds: nextIds };
      });
    }
    if (patch.tutorialStepId && typeof patch.tutorialStepDone === 'boolean') {
      setUser((prev) => {
        if (!prev) return prev;
        const cur = prev.completedTutorialSteps || [];
        const nextSteps = patch.tutorialStepDone
          ? cur.includes(patch.tutorialStepId!)
            ? cur
            : [...cur, patch.tutorialStepId!]
          : cur.filter((id) => id !== patch.tutorialStepId);
        return { ...prev, completedTutorialSteps: nextSteps };
      });
    }
    try {
      if (user.authProvider === 'credentials') {
        const res = await api.saveProgress(patch);
        setUser({ ...res.user, authProvider: 'credentials' });
      } else {
        const updated = await saveProgressPatch(user, questions, patch);
        setUser({ ...updated, authProvider: 'firebase' });
      }
    } catch (err) {
      console.error('Background progress save failed:', err);
    }
  };

  const handleUpdateRollNo = async (rollNo: string) => {
    if (!user) return;
    try {
      if (user.authProvider === 'credentials') {
        const res = await api.saveProgress({ rollNo });
        setUser({ ...res.user, authProvider: 'credentials' });
      } else {
        const cleaned = await saveUserRollNo(user.id, rollNo);
        setUser((prev) => (prev ? { ...prev, rollNo: cleaned } : prev));
      }
    } catch (err) {
      console.error('Failed to update roll number:', err);
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--ll-canvas)] text-[var(--ll-text)]">
        <span className="font-display text-lg font-semibold text-slate-600">
          Loading {APP_CONFIG.name}...
        </span>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        palette={palette}
        onChangePalette={setPalette}
        externalError={authError}
        onClearExternalError={() => setAuthError('')}
        onPrepareGoogleIntent={(intent) => {
          setAuthError('');
          writeGoogleIntent(intent);
        }}
        onCredentialSuccess={(credUser) => {
          writeGoogleIntent(null);
          setAuthError('');
          const nextUser: AuthUser = { ...credUser, authProvider: 'credentials' };
          setUser(nextUser);
          setHasCloudCatalog(true);
          setView(nextUser.role === 'admin' ? 'admin' : 'chapters');
          void api
            .getBootstrap()
            .then((res) => {
              if (res.chapters?.length) setChapters(sortChapters(res.chapters));
              if (res.questions?.length) setQuestions(res.questions);
            })
            .catch(() => {});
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
          if (isAdmin) return;
          if (view === 'workspace' && activeQuestion) {
            setTutorContext({
              questionTitle: activeQuestion.shortTitle,
              questionPrompt: activeQuestion.prompt,
              activeLens: workspaceCtxRef.current.activeLens,
              userCode: workspaceCtxRef.current.userCode,
              presetMode: 'chat',
            });
          } else if (view === 'codelab') {
            setTutorContext({
              questionTitle: 'C Code Lab Sandbox',
              userCode: playgroundCode,
              presetMode: 'chat',
            });
          } else if (view === 'chapters' && selectedChapterId) {
            const ch = chapters.find((c) => c.id === selectedChapterId);
            setTutorContext({
              questionTitle: ch ? `Chapter ${ch.number}: ${ch.title}` : undefined,
              questionPrompt: ch?.shortDescription,
              presetMode: 'chat',
            });
          } else {
            setTutorContext({ presetMode: 'chat' });
          }
          setTutorOpen(true);
        }}
        onUpdateRollNo={isAdmin ? undefined : (roll) => void handleUpdateRollNo(roll)}
        onLogout={() => void handleLogout()}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <main className="flex-1">
          {/* Admin Chapters page shows per-chapter student progress analytics */}
          {view === 'chapters' && isAdmin && (
            <AdminChaptersProgress user={user} chapters={chapters} questions={questions} />
          )}

          {view === 'chapters' && !isAdmin && (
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
              onToggleBookmark={(qid, nextVal) =>
                void persistProgress({ questionId: qid, bookmark: nextVal })
              }
              onToggleTutorialStep={(stepId, done) =>
                void persistProgress({ tutorialStepId: stepId, tutorialStepDone: done })
              }
              onOpenBuilder={() => handleNavigate('builder')}
              onOpenCodeLab={() => handleNavigate('codelab')}
              onOpenBookmarks={() => handleNavigate('bookmarks')}
              onOpenTutor={() => {
                setTutorContext({ presetMode: 'chat' });
                setTutorOpen(true);
              }}
            />
          )}

          {view === 'bookmarks' && !isAdmin && (
            <BookmarksView
              chapters={chapters}
              questions={questions}
              bookmarkedIds={user.bookmarkedIds}
              solvedIds={user.solvedIds}
              onToggleBookmark={(qid, nextVal) =>
                void persistProgress({ questionId: qid, bookmark: nextVal })
              }
              onOpenQuestion={handleOpenQuestion}
              onBrowseChapters={() => handleNavigate('chapters')}
            />
          )}

          {view === 'workspace' && !isAdmin && activeQuestion && (
            <ProblemWorkspace
              question={activeQuestion}
              chapterTitle={activeChapter?.title || 'Chapter'}
              isSolved={user.solvedIds.includes(activeQuestion.id)}
              isBookmarked={user.bookmarkedIds.includes(activeQuestion.id)}
              initialCode={user.savedCode[activeQuestion.id]}
              onBack={() => {
                setActiveQuestionId(null);
                setView('chapters');
              }}
              onToggleBookmark={() =>
                void persistProgress({
                  questionId: activeQuestion.id,
                  bookmark: !user.bookmarkedIds.includes(activeQuestion.id),
                })
              }
              onMarkSolved={() =>
                void persistProgress({ questionId: activeQuestion.id, solved: true })
              }
              onSaveCode={(c) => void persistProgress({ questionId: activeQuestion.id, code: c })}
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
              onContextChange={handleWorkspaceContextChange}
            />
          )}

          {view === 'builder' && !isAdmin && (
            <FlowchartBuilderPage
              chapters={chapters}
              questions={questions}
              savedFlowcharts={user.savedFlowcharts}
              onSaveFlowchart={(targetId, g) =>
                void persistProgress({ questionId: targetId, flowchart: g })
              }
              onAskTutor={(q) => {
                setTutorContext(
                  q
                    ? {
                        questionTitle: `Flowchart: ${q.shortTitle}`,
                        questionPrompt: q.prompt,
                        activeLens: 'algorithmic',
                        presetMode: 'chat',
                      }
                    : { presetMode: 'chat' }
                );
                setTutorOpen(true);
              }}
            />
          )}

          {view === 'codelab' && !isAdmin && (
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
              hasCloudCatalog={hasCloudCatalog}
              onRequireAdminAuth={() => setView('chapters')}
              onChaptersChanged={setChapters}
              onQuestionsChanged={setQuestions}
              onCatalogSynced={() => setHasCloudCatalog(true)}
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
              {isAdmin ? (
                <button onClick={() => handleNavigate('admin')} className="hover:text-emerald-700 cursor-pointer">
                  Admin Console
                </button>
              ) : (
                <>
                  <button onClick={() => handleNavigate('bookmarks')} className="hover:text-emerald-700 cursor-pointer">
                    Bookmarks
                  </button>
                  <button onClick={() => handleNavigate('builder')} className="hover:text-emerald-700 cursor-pointer">
                    Flowchart Builder
                  </button>
                  <button onClick={() => handleNavigate('codelab')} className="hover:text-emerald-700 cursor-pointer">
                    Code Lab
                  </button>
                </>
              )}
            </div>
            <span>© {new Date().getFullYear()} {APP_CONFIG.name}</span>
          </div>
        </footer>
      </div>

      {/* Bottom-right corner quick-access: AI Tutor ONLY (and hidden for Admin accounts) */}
      {!isAdmin && !tutorOpen && view !== 'workspace' && (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            onClick={() => {
              if (view === 'codelab') {
                setTutorContext({
                  questionTitle: 'C Code Lab Sandbox',
                  userCode: playgroundCode,
                  presetMode: 'chat',
                });
              } else if (view === 'chapters' && selectedChapterId) {
                const ch = chapters.find((c) => c.id === selectedChapterId);
                setTutorContext({
                  questionTitle: ch ? `Chapter ${ch.number}: ${ch.title}` : undefined,
                  questionPrompt: ch?.shortDescription,
                  presetMode: 'chat',
                });
              } else {
                setTutorContext({ presetMode: 'chat' });
              }
              setTutorOpen(true);
            }}
            aria-label="Open AI Tutor"
            className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-slate-900 rounded-full shadow-lg hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
            AI Tutor
          </button>
        </div>
      )}

      {!isAdmin && (
        <AiTutorDrawer
          open={tutorOpen}
          onClose={() => setTutorOpen(false)}
          questionTitle={tutorContext.questionTitle}
          questionPrompt={tutorContext.questionPrompt}
          activeLens={tutorContext.activeLens}
          userCode={tutorContext.userCode}
          initialPreset={tutorContext.presetMode}
        />
      )}
    </div>
  );
}
