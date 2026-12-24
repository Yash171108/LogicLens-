import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Users } from 'lucide-react';
import { api } from '../lib/api';
import { sortChapters } from '../lib/chapterOrder';
import { fetchStudentsFromFirestore } from '../lib/firestoreStore';
import type { AuthUser, Chapter, Question, StudentRosterItem } from '../types';

interface AdminChaptersProgressProps {
  user: AuthUser;
  chapters: Chapter[];
  questions: Question[];
}

export function AdminChaptersProgress({ user, chapters, questions }: AdminChaptersProgressProps) {
  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(null);

  const loadRoster = async () => {
    setLoading(true);
    setError('');
    try {
      const merged = new Map<string, StudentRosterItem>();

      if (user.authProvider === 'firebase') {
        const cloudStudents = await fetchStudentsFromFirestore(questions);
        cloudStudents.forEach((s) => merged.set(s.id, s));
      }

      const credRes = await api.getStudents().catch(() => ({ students: [] as StudentRosterItem[] }));
      credRes.students.forEach((s) => {
        if (!merged.has(s.id)) {
          merged.set(s.id, {
            ...s,
            solvedIds: Array.isArray(s.solvedIds) ? s.solvedIds : [],
            completedTutorialSteps: Array.isArray(s.completedTutorialSteps)
              ? s.completedTutorialSteps
              : [],
          });
        }
      });

      setStudents(
        Array.from(merged.values()).sort(
          (a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name)
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student progress.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions.length, user.id, user.authProvider]);

  const chapterStats = useMemo(() => {
    return sortChapters(chapters).map((chapter) => {
      const isTutorial = chapter.id === 'getting-started';
      const chapterQuestions = questions.filter((q) => q.chapterId === chapter.id);
      const qIds = new Set(chapterQuestions.map((q) => q.id));
      const totalItems = isTutorial ? 5 : chapterQuestions.length;

      const perStudent = students.map((student) => {
        const doneCount = isTutorial
          ? (student.completedTutorialSteps || []).length
          : (student.solvedIds || []).filter((id) => qIds.has(id)).length;
        const clampedDone = Math.min(doneCount, totalItems);
        const pct = totalItems > 0 ? Math.round((clampedDone / totalItems) * 100) : 0;
        return {
          student,
          doneCount: clampedDone,
          totalItems,
          pct,
        };
      });

      const startedCount = perStudent.filter((p) => p.doneCount > 0).length;
      const completedCount = perStudent.filter((p) => totalItems > 0 && p.doneCount >= totalItems).length;
      const avgPct =
        perStudent.length > 0
          ? Math.round(perStudent.reduce((sum, p) => sum + p.pct, 0) / perStudent.length)
          : 0;

      return {
        chapter,
        isTutorial,
        totalItems,
        startedCount,
        completedCount,
        avgPct,
        perStudent: perStudent.sort((a, b) => b.pct - a.pct || a.student.name.localeCompare(b.student.name)),
      };
    });
  }, [chapters, questions, students]);

  const totalStudents = students.length;
  const overallAvgPct =
    chapterStats.length > 0
      ? Math.round(chapterStats.reduce((sum, c) => sum + c.avgPct, 0) / chapterStats.length)
      : 0;
  const activeTodayCount = students.filter((s) => {
    const dt = new Date(s.lastActive).getTime();
    return Date.now() - dt < 24 * 60 * 60 * 1000;
  }).length;

  return (
    <section className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-emerald-700 mb-1">Faculty Analytics</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Student Progress by Chapter
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Monitor how far students have progressed across each chapter. Click any chapter row to inspect individual student completion.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRoster()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Top KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
          <p className="font-display text-3xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {totalStudents}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Avg. Chapter Completion</p>
          <p className="font-display text-3xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">
            {overallAvgPct}%
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active in Last 24h</p>
          <p className="font-display text-3xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {activeTodayCount}
          </p>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
          {error}
        </div>
      )}

      {!loading && students.length === 0 && !error && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Users className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="font-display text-lg font-bold text-slate-900">No student accounts yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Once students sign in with Google and start solving problems, their chapter-by-chapter progress will appear here automatically.
          </p>
        </div>
      )}

      {/* Chapter Progress Cards */}
      <div className="space-y-3">
        {chapterStats.map(({ chapter, isTutorial, totalItems, startedCount, completedCount, avgPct, perStudent }) => {
          const isOpen = expandedChapterId === chapter.id;
          return (
            <div
              key={chapter.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden transition-colors hover:border-slate-300"
            >
              <button
                type="button"
                onClick={() => setExpandedChapterId(isOpen ? null : chapter.id)}
                className="w-full text-left p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-emerald-700">
                      Chapter {chapter.number}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{isTutorial ? '5 tutorial steps' : `${totalItems} problems`}</span>
                    <span aria-hidden="true">·</span>
                    <span>{startedCount}/{totalStudents} started</span>
                    <span aria-hidden="true">·</span>
                    <span>{completedCount}/{totalStudents} finished</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900">{chapter.title}</h2>
                </div>

                <div className="flex items-center gap-4 md:w-72 shrink-0">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-slate-500">Class Average</span>
                      <span className="font-semibold text-emerald-700">{avgPct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-300"
                        style={{ width: `${avgPct}%` }}
                      />
                    </div>
                  </div>

                  <span className="p-1.5 text-slate-500 rounded-md hover:bg-slate-100 shrink-0">
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-200 bg-slate-50/50 overflow-x-auto">
                  {perStudent.length === 0 ? (
                    <p className="p-5 text-xs text-slate-500 text-center">No students to display yet.</p>
                  ) : (
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="py-2.5 px-5 font-semibold">Student</th>
                          <th className="py-2.5 px-4 font-semibold">Roll No.</th>
                          <th className="py-2.5 px-4 font-semibold">
                            {isTutorial ? 'Steps Completed' : 'Problems Solved'}
                          </th>
                          <th className="py-2.5 px-4 font-semibold w-44">Completion</th>
                          <th className="py-2.5 px-5 font-semibold text-right">Last Active</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {perStudent.map(({ student, doneCount, totalItems: total, pct }) => (
                          <tr key={student.id}>
                            <td className="py-3 px-5 font-medium text-slate-900">
                              <div>{student.name}</div>
                              {student.email && (
                                <div className="text-[11px] text-slate-400">{student.email}</div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700">
                              {student.rollNo || '—'}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                              {doneCount}/{total}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-600"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono tabular-nums text-xs text-emerald-700 font-semibold w-9 text-right">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-5 text-right text-xs text-slate-500 whitespace-nowrap">
                              {new Date(student.lastActive).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
