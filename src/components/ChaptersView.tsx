import { useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, CheckCircle2, ChevronRight, Search } from 'lucide-react';
import { FLOWCHART_DEFAULT_IDS } from '../data/chapters';
import type { AuthUser, Chapter, Difficulty, Question } from '../types';

interface ChaptersViewProps {
  chapters: Chapter[];
  questions: Question[];
  user: AuthUser;
  selectedChapterId: string | null;
  onSelectChapter: (chapterId: string | null) => void;
  onOpenQuestion: (question: Question) => void;
  onToggleBookmark: (questionId: string, nextValue: boolean) => void;
  onOpenBuilder: () => void;
}

export function ChaptersView({
  chapters,
  questions,
  user,
  selectedChapterId,
  onSelectChapter,
  onOpenQuestion,
  onToggleBookmark,
  onOpenBuilder,
}: ChaptersViewProps) {
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | Difficulty>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const solvedSet = useMemo(() => new Set(user.solvedIds || []), [user]);
  const bookmarkedSet = useMemo(() => new Set(user.bookmarkedIds || []), [user]);

  const activeChapter = chapters.find((c) => c.id === selectedChapterId) || null;

  const chapterQuestions = useMemo(() => {
    if (!selectedChapterId) return [];
    return questions
      .filter((q) => q.chapterId === selectedChapterId)
      .filter((q) => (difficultyFilter === 'All' ? true : q.difficulty === difficultyFilter))
      .filter((q) => {
        if (!searchQuery.trim()) return true;
        const s = searchQuery.toLowerCase();
        return (
          q.shortTitle.toLowerCase().includes(s) ||
          q.summary.toLowerCase().includes(s) ||
          (q.subtopic || '').toLowerCase().includes(s)
        );
      })
      .sort((a, b) => a.order - b.order);
  }, [questions, selectedChapterId, difficultyFilter, searchQuery]);

  // ── Inside a Chapter: Vertical Stacked HackerRank-style Question List ──
  if (activeChapter) {
    const allInChapter = questions.filter((q) => q.chapterId === activeChapter.id);
    const solvedInChapter = allInChapter.filter((q) => solvedSet.has(q.id)).length;

    return (
      <section className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <button
          onClick={() => {
            onSelectChapter(null);
            setDifficultyFilter('All');
            setSearchQuery('');
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-700 mb-6 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          All {chapters.length} Chapters
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1">
              Chapter {activeChapter.number} of {chapters.length} · {allInChapter.length} questions ·{' '}
              {(activeChapter.includeFlowchart ?? FLOWCHART_DEFAULT_IDS.has(activeChapter.id))
                ? 'Algorithm + Flowchart'
                : 'Algorithm & C Logic'}{' '}
              · {activeChapter.estimatedTime}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              {activeChapter.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-2 max-w-2xl">
              {activeChapter.shortDescription}
            </p>
          </div>
          {user && (
            <div className="text-sm font-mono tabular-nums text-emerald-700 font-medium shrink-0">
              {solvedInChapter}/{allInChapter.length} solved
            </div>
          )}
        </div>

        {/* Search & Interactive Difficulty Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setDifficultyFilter(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  difficultyFilter === lvl
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Stacked vertical list (1 below the other, HackerRank style per DT_project_changes PDF) */}
        <div className="space-y-4">
          {chapterQuestions.map((q, idx) => {
            const isSolved = solvedSet.has(q.id);
            const isBookmarked = bookmarkedSet.has(q.id);
            const isPrimary = !isSolved && idx === 0;
            return (
              <article
                key={q.id}
                className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <button
                        onClick={() => onOpenQuestion(q)}
                        className="text-left font-display text-xl sm:text-2xl font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-emerald-600 hover:text-emerald-800 transition-colors cursor-pointer"
                      >
                        {q.order}. {q.shortTitle}
                      </button>

                    {/* Clean unboxed inline metadata with separators */}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span
                        className={`font-medium ${
                          q.difficulty === 'Easy'
                            ? 'text-emerald-700'
                            : q.difficulty === 'Medium'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {q.difficulty}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{q.subtopic || activeChapter.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Max Score: {q.points}</span>
                      {isSolved && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Solved
                          </span>
                        </>
                      )}
                    </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(q.id, !isBookmarked)}
                      aria-label={isBookmarked ? `Remove bookmark for ${q.shortTitle}` : `Bookmark ${q.shortTitle}`}
                      title={isBookmarked ? 'Remove bookmark' : 'Bookmark for later practice'}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors shrink-0 cursor-pointer ${
                        isBookmarked
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      <span className="hidden sm:inline">{isBookmarked ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">{q.summary}</p>

                  <div className="pt-2">
                    <button
                      onClick={() => onOpenQuestion(q)}
                      className={`w-full py-2.5 px-5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                        isPrimary
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : isSolved
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-white text-slate-900 border border-slate-300 hover:border-emerald-600 hover:text-emerald-800'
                      }`}
                    >
                      {isSolved ? 'Review Challenge' : 'Solve Challenge'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {chapterQuestions.length === 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              No questions match your filter. Try clearing the search box.
            </div>
          )}
        </div>
      </section>
    );
  }

  // ── Top-level Chapters Directory (ALL 6 Chapters listed cleanly) ──
  const totalSolved = questions.filter((q) => solvedSet.has(q.id)).length;

  return (
    <section className="w-full py-8 sm:py-12">
      {/* Editorial Hero Split */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 items-stretch mb-12">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium text-emerald-700 mb-3">
            Unit 1 · Problem Solving, Operators & Control Flow
          </p>
          <h1
            className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]"
            style={{ textWrap: 'balance' }}
          >
            See how logic moves, then build and trace it yourself.
          </h1>
          <p className="text-base text-slate-600 mt-4 max-w-xl leading-relaxed">
            Work through {chapters.length} structured chapters with the 3-lens Visual Logic Walkthrough,
            flowchart building through looping problems, bookmarks for revision, and step-by-step C memory tracing.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => chapters[0] && onSelectChapter(chapters[0].id)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              Start Chapter 1
            </button>
            <button
              onClick={onOpenBuilder}
              className="px-5 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors cursor-pointer"
            >
              Open Flowchart Builder
            </button>
          </div>
          {user && (
            <p className="mt-5 text-xs font-mono tabular-nums text-slate-500">
              Signed in as {user.name} · {totalSolved}/{questions.length} challenges solved · {user.totalPoints} pts
            </p>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="h-56 sm:h-64 lg:h-full min-h-[240px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src="/src/assets/images/hero_logic_blueprint_1797765140306.jpg"
              alt="Geometric flowchart diagram illustration with connected oval, rectangle, parallelogram, and diamond nodes"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* All 6 Chapters — Full-Width Edge-to-Edge Vertical Stack */}
      <div className="w-full px-4 sm:px-6 lg:px-10 flex items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">Chapters</h2>
          <p className="text-sm text-slate-500 mt-1">
            Select any chapter to view all practice problems stacked in order.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
          {chapters.length} chapters · {questions.length} problems
        </span>
      </div>

      <div className="w-full flex flex-col divide-y divide-slate-200 border-b border-slate-200 bg-white">
        {chapters.map((chapter) => {
          const list = questions.filter((q) => q.chapterId === chapter.id);
          const solved = list.filter((q) => solvedSet.has(q.id)).length;
          const pct = list.length > 0 ? Math.round((solved / list.length) * 100) : 0;
          const hasFlowchart = chapter.includeFlowchart ?? FLOWCHART_DEFAULT_IDS.has(chapter.id);

          return (
            <button
              key={chapter.id}
              onClick={() => onSelectChapter(chapter.id)}
              className="group w-full text-left bg-white px-4 sm:px-6 lg:px-10 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:bg-emerald-50/40 cursor-pointer"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mb-1">
                  <span className="font-mono tabular-nums font-semibold text-emerald-700">
                    Chapter {chapter.number}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{list.length} questions</span>
                  <span aria-hidden="true">·</span>
                  <span>{hasFlowchart ? 'Algorithm + Flowchart' : 'Algorithm only'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{chapter.estimatedTime}</span>
                  <span aria-hidden="true">·</span>
                  <span>{chapter.topics.slice(0, 3).join(', ')}</span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 group-hover:text-emerald-800 transition-colors">
                  {chapter.title}
                </h3>

                <p className="text-sm text-slate-600 mt-1 leading-relaxed max-w-4xl">
                  {chapter.shortDescription}
                </p>
              </div>

              <div className="sm:w-52 shrink-0 flex flex-col sm:items-end gap-2.5">
                {user && (
                  <div className="w-full space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                      <span>Progress</span>
                      <span className="text-emerald-700 font-semibold">
                        {solved}/{list.length} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
                <span className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 group-hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap">
                  Open Chapter
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
