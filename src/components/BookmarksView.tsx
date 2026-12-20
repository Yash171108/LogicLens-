import { Bookmark, CheckCircle2, ArrowRight } from 'lucide-react';
import type { Chapter, Question } from '../types';
import { GlossaryText } from './GlossaryText';

interface BookmarksViewProps {
  chapters: Chapter[];
  questions: Question[];
  bookmarkedIds: string[];
  solvedIds: string[];
  onToggleBookmark: (questionId: string, nextValue: boolean) => void;
  onOpenQuestion: (question: Question) => void;
  onBrowseChapters: () => void;
}

export function BookmarksView({
  chapters,
  questions,
  bookmarkedIds,
  solvedIds,
  onToggleBookmark,
  onOpenQuestion,
  onBrowseChapters,
}: BookmarksViewProps) {
  const solvedSet = new Set(solvedIds);
  const bookmarkedSet = new Set(bookmarkedIds);
  const chapterById = new Map(chapters.map((c) => [c.id, c]));

  const savedQuestions = questions.filter((q) => bookmarkedSet.has(q.id));

  return (
    <section className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="pb-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Bookmarked Questions
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1.5">
            Return anytime to revisit tricky logic, practice again, or trace your C solution.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
          {savedQuestions.length} saved
        </span>
      </div>

      {savedQuestions.length === 0 ? (
        <div className="mt-8 bg-white rounded-xl border border-slate-200 p-10 sm:p-12 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Bookmark className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-slate-900">No bookmarks yet</h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Tap the Bookmark button on any question card or inside the problem workspace to build your personal revision queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseChapters}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
          >
            Browse Chapters
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {savedQuestions.map((q) => {
            const chapter = chapterById.get(q.chapterId);
            const isSolved = solvedSet.has(q.id);
            return (
              <article
                key={q.id}
                className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenQuestion(q)}
                      className="text-left font-display text-xl font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-emerald-600 hover:text-emerald-800 transition-colors cursor-pointer"
                    >
                      {q.shortTitle}
                    </button>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      {chapter && (
                        <>
                          <span>
                            Ch {chapter.number}: {chapter.title}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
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
                    onClick={() => onToggleBookmark(q.id, false)}
                    aria-label={`Remove ${q.shortTitle} from bookmarks`}
                    title="Remove bookmark"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 shrink-0 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5 fill-current" />
                    <span className="hidden sm:inline">Saved</span>
                  </button>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed mt-3">
                  <GlossaryText text={q.summary} />
                </p>

                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenQuestion(q)}
                    className={`w-full py-2.5 px-5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                      isSolved
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-emerald-700 text-white hover:bg-emerald-800'
                    }`}
                  >
                    {isSolved ? 'Practice Again' : 'Solve Challenge'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
