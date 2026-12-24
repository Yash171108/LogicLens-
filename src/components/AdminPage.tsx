import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  FileUp,
  Pencil,
  Plus,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { FLOWCHART_DEFAULT_IDS } from '../data/chapters';
import { api } from '../lib/api';
import {
  clampChapterNumber,
  normalizeChapters,
  placeChapterAtNumber,
  sortChapters,
} from '../lib/chapterOrder';
import {
  deleteChapterFromFirestore,
  deleteQuestionFromFirestore,
  fetchStudentsFromFirestore,
  saveChaptersBatchToFirestore,
  saveQuestionToFirestore,
  seedDefaultCatalogToFirestore,
} from '../lib/firestoreStore';
import type {
  AuthUser,
  Chapter,
  Difficulty,
  ExtractedQuestionDraft,
  Question,
  StudentRosterItem,
} from '../types';

interface AdminPageProps {
  user: AuthUser | null;
  chapters: Chapter[];
  questions: Question[];
  hasCloudCatalog?: boolean;
  onRequireAdminAuth: () => void;
  onChaptersChanged: (next: Chapter[]) => void;
  onQuestionsChanged: (next: Question[]) => void;
  onCatalogSynced?: () => void;
}

export function AdminPage({
  user,
  chapters,
  questions,
  hasCloudCatalog = true,
  onRequireAdminAuth,
  onChaptersChanged,
  onQuestionsChanged,
  onCatalogSynced,
}: AdminPageProps) {
  const [subTab, setSubTab] = useState<'questions' | 'lessons' | 'pdf' | 'students'>('questions');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [editing, setEditing] = useState<Question | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [syncingCatalog, setSyncingCatalog] = useState(false);

  // Lesson / chapter editor state
  const [lessonModal, setLessonModal] = useState<{
    mode: 'create' | 'edit';
    id?: string;
    number: number;
    title: string;
    shortDescription: string;
    topicsText: string;
    estimatedTime: string;
    includeFlowchart: boolean;
  } | null>(null);
  const [lessonDeleteConfirmId, setLessonDeleteConfirmId] = useState<string | null>(null);

  const orderedChapters = useMemo(() => sortChapters(chapters), [chapters]);

  // PDF extraction state
  const [pdfChapterId, setPdfChapterId] = useState(orderedChapters[0]?.id || 'simple-math');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfFileName, setPdfFileName] = useState('');
  const [extracted, setExtracted] = useState<ExtractedQuestionDraft[]>([]);

  // Student roster
  const [students, setStudents] = useState<StudentRosterItem[]>([]);

  useEffect(() => {
    if (user?.role === 'admin' && subTab === 'students') {
      const loadRoster = async () => {
        const merged = new Map<string, StudentRosterItem>();
        if (user.authProvider === 'firebase') {
          const cloud = await fetchStudentsFromFirestore(questions).catch(() => [] as StudentRosterItem[]);
          cloud.forEach((s) => merged.set(s.id, s));
        }
        const cred = await api.getStudents().catch(() => ({ students: [] as StudentRosterItem[] }));
        cred.students.forEach((s) => {
          if (!merged.has(s.id)) merged.set(s.id, s);
        });
        setStudents(
          Array.from(merged.values()).sort(
            (a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name)
          )
        );
      };
      void loadRoster();
    }
  }, [user, subTab, questions]);

  if (!user || user.role !== 'admin') {
    return (
      <section className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-slate-900">Admin Console</h1>
        <p className="text-sm text-slate-600">
          Sign in with an administrator account to edit questions, upload PDF question sheets, or inspect student progress.
        </p>
        <button
          onClick={onRequireAdminAuth}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          Back to Home
        </button>
      </section>
    );
  }

  const isFirebase = user.authProvider === 'firebase';
  const visibleQuestions =
    chapterFilter === 'all' ? questions : questions.filter((q) => q.chapterId === chapterFilter);

  const handleSyncCatalog = async () => {
    setSyncingCatalog(true);
    setStatusMsg(null);
    try {
      await seedDefaultCatalogToFirestore(chapters, questions);
      onCatalogSynced?.();
      setStatusMsg({
        kind: 'ok',
        text: `Synced ${chapters.length} chapters and ${questions.length} questions to Firebase Firestore.`,
      });
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Sync failed.' });
    } finally {
      setSyncingCatalog(false);
    }
  };

  const openCreateForm = () => {
    setIsNew(true);
    setEditing({
      id: '',
      chapterId: chapterFilter === 'all' ? (chapters[0]?.id || 'simple-math') : chapterFilter,
      order: questions.length + 1,
      shortTitle: '',
      prompt: '',
      difficulty: 'Easy',
      points: 15,
      summary: '',
      hints: [''],
      lenses: { intuitive: '', algorithmic: '', codeMemory: '' },
      sampleInputs: [],
      sampleOutput: '',
      testCases: [],
      starterPython: '# Write your solution here\n',
      solutionPython: '# Solution\n',
      solutionC: '// C solution\n',
      flowchart: {
        nodes: [
          { id: 'n1', shape: 'start', label: 'Start', x: 240, y: 40 },
          { id: 'n2', shape: 'io', label: 'Read input', x: 240, y: 145 },
          { id: 'n3', shape: 'process', label: 'Process', x: 240, y: 250 },
          { id: 'n4', shape: 'io', label: 'Print output', x: 240, y: 355 },
          { id: 'n5', shape: 'end', label: 'Stop', x: 240, y: 460 },
        ],
        edges: [
          { id: 'e1', from: 'n1', to: 'n2', branch: 'default' },
          { id: 'e2', from: 'n2', to: 'n3', branch: 'default' },
          { id: 'e3', from: 'n3', to: 'n4', branch: 'default' },
          { id: 'e4', from: 'n4', to: 'n5', branch: 'default' },
        ],
      },
    });
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setStatusMsg(null);
    try {
      if (isNew) {
        const chapterCount = questions.filter((q) => q.chapterId === editing.chapterId).length;
        const newQ: Question = {
          ...editing,
          id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          order: chapterCount + 1,
          hints: editing.hints.filter((h) => h.trim().length > 0),
          isCustom: true,
          source: 'Admin',
        };
        const saved = isFirebase
          ? await saveQuestionToFirestore(newQ)
          : (await api.createQuestion(newQ)).question;
        onQuestionsChanged([...questions, saved]);
        setStatusMsg({
          kind: 'ok',
          text: `Added "${saved.shortTitle}"${isFirebase ? ' to Firestore' : ''}.`,
        });
      } else {
        const updatedPayload: Question = {
          ...editing,
          hints: editing.hints.filter((h) => h.trim().length > 0),
        };
        const saved = isFirebase
          ? await saveQuestionToFirestore(updatedPayload)
          : (await api.updateQuestion(editing.id, updatedPayload)).question;
        onQuestionsChanged(questions.map((q) => (q.id === saved.id ? saved : q)));
        setStatusMsg({ kind: 'ok', text: `Saved changes to "${saved.shortTitle}".` });
      }
      setEditing(null);
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (isFirebase) {
        await deleteQuestionFromFirestore(id);
      } else {
        await api.deleteQuestion(id);
      }
      onQuestionsChanged(questions.filter((q) => q.id !== id));
      setDeleteConfirmId(null);
      setStatusMsg({ kind: 'ok', text: isFirebase ? 'Question removed from Firestore.' : 'Question removed.' });
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonModal) return;
    setStatusMsg(null);
    const topics = lessonModal.topicsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      if (lessonModal.mode === 'create') {
        const baseSlug =
          lessonModal.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 32) || 'lesson';
        let id = baseSlug;
        let suffix = 2;
        while (chapters.some((c) => c.id === id)) {
          id = `${baseSlug}-${suffix++}`;
        }
        const desiredNumber = clampChapterNumber(
          lessonModal.number,
          orderedChapters.length + 1,
          orderedChapters.length + 1
        );
        const chapterPayload = {
          number: desiredNumber,
          title: lessonModal.title,
          shortDescription: lessonModal.shortDescription || `Practice problems for ${lessonModal.title}.`,
          topics: topics.length > 0 ? topics : [lessonModal.title],
          estimatedTime: lessonModal.estimatedTime || '45 min',
          includeFlowchart: lessonModal.includeFlowchart,
        };
        if (isFirebase) {
          const placed = placeChapterAtNumber(
            orderedChapters,
            { id, ...chapterPayload, isCustom: true },
            desiredNumber
          );
          await saveChaptersBatchToFirestore(placed.changed);
          onChaptersChanged(placed.chapters);
          setPdfChapterId(placed.chapter.id);
          setStatusMsg({
            kind: 'ok',
            text: `Created Chapter ${placed.chapter.number}: "${placed.chapter.title}".`,
          });
        } else {
          const res = await api.createChapter(chapterPayload);
          const nextChapters = res.chapters
            ? sortChapters(res.chapters)
            : placeChapterAtNumber(orderedChapters, res.chapter, res.chapter.number).chapters;
          onChaptersChanged(nextChapters);
          setPdfChapterId(res.chapter.id);
          setStatusMsg({
            kind: 'ok',
            text: `Created Chapter ${res.chapter.number}: "${res.chapter.title}".`,
          });
        }
      } else if (lessonModal.id) {
        const existing = chapters.find((c) => c.id === lessonModal.id);
        if (!existing) return;
        const desiredNumber = clampChapterNumber(
          lessonModal.number,
          existing.number,
          Math.max(1, orderedChapters.length)
        );
        const patch = {
          number: desiredNumber,
          title: lessonModal.title,
          shortDescription: lessonModal.shortDescription,
          topics: topics.length > 0 ? topics : existing.topics,
          estimatedTime: lessonModal.estimatedTime || '45 min',
          includeFlowchart: lessonModal.includeFlowchart,
        };
        if (isFirebase) {
          const placed = placeChapterAtNumber(
            orderedChapters,
            { ...existing, ...patch },
            desiredNumber
          );
          await saveChaptersBatchToFirestore(placed.changed);
          onChaptersChanged(placed.chapters);
          setStatusMsg({
            kind: 'ok',
            text: `Updated Chapter ${placed.chapter.number}: "${placed.chapter.title}".`,
          });
        } else {
          const res = await api.updateChapter(existing.id, patch);
          const nextChapters = res.chapters
            ? sortChapters(res.chapters)
            : placeChapterAtNumber(orderedChapters, res.chapter, res.chapter.number).chapters;
          onChaptersChanged(nextChapters);
          setStatusMsg({
            kind: 'ok',
            text: `Updated Chapter ${res.chapter.number}: "${res.chapter.title}".`,
          });
        }
      }
      setLessonModal(null);
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Could not save lesson.' });
    }
  };

  const handleDeleteLesson = async (id: string) => {
    setStatusMsg(null);
    const assignedCount = questions.filter((q) => q.chapterId === id).length;
    if (assignedCount > 0) {
      setLessonDeleteConfirmId(null);
      setStatusMsg({
        kind: 'err',
        text: `Cannot delete this lesson while it contains ${assignedCount} question${assignedCount === 1 ? '' : 's'}. Move or delete them first.`,
      });
      return;
    }
    try {
      let next: Chapter[];
      if (isFirebase) {
        await deleteChapterFromFirestore(id);
        const renumbered = normalizeChapters(orderedChapters.filter((c) => c.id !== id));
        if (renumbered.changed.length > 0) {
          await saveChaptersBatchToFirestore(renumbered.changed);
        }
        next = renumbered.chapters;
      } else {
        const res = await api.deleteChapter(id);
        next = res.chapters
          ? sortChapters(res.chapters)
          : normalizeChapters(orderedChapters.filter((c) => c.id !== id)).chapters;
      }
      onChaptersChanged(next);
      if (chapterFilter === id) setChapterFilter('all');
      if (pdfChapterId === id && next[0]) setPdfChapterId(next[0].id);
      setLessonDeleteConfirmId(null);
      setStatusMsg({ kind: 'ok', text: 'Lesson removed and chapter numbers realigned.' });
    } catch (err) {
      setLessonDeleteConfirmId(null);
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Could not delete lesson.' });
    }
  };

  const handlePdfSelect = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setStatusMsg({ kind: 'err', text: 'Please select a PDF file.' });
      return;
    }
    setPdfFileName(file.name);
    setPdfLoading(true);
    setStatusMsg(null);
    setExtracted([]);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Data = String(reader.result || '');
        const res = await api.uploadPdfQuestions({
          fileName: file.name,
          base64Data,
          targetChapterId: pdfChapterId,
          chapterIds: chapters.map((c) => c.id),
        });
        setExtracted(res.extracted);
        if (res.extracted.length === 0) {
          setStatusMsg({ kind: 'err', text: 'No structured questions were detected in that PDF.' });
        } else {
          setStatusMsg({ kind: 'ok', text: `Extracted ${res.extracted.length} questions from ${file.name}. Review and import below.` });
        }
      } catch (err) {
        setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'PDF upload failed.' });
      } finally {
        setPdfLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImportSelected = async () => {
    const picks = extracted.filter((q) => q.selected);
    if (picks.length === 0) return;
    setPdfLoading(true);
    try {
      const added: Question[] = [];
      for (const item of picks) {
        const newQ: Question = {
          id: `pdf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          chapterId: item.chapterId || pdfChapterId,
          order: questions.length + added.length + 1,
          shortTitle: item.shortTitle,
          prompt: item.prompt,
          difficulty: item.difficulty,
          points: item.difficulty === 'Hard' ? 25 : item.difficulty === 'Medium' ? 15 : 10,
          summary: item.summary,
          hints: item.hints,
          lenses: item.lenses,
          sampleInputs: [],
          sampleOutput: item.sampleOutput,
          testCases: [],
          starterPython: item.solutionPython,
          solutionPython: item.solutionPython,
          solutionC: item.solutionC,
          flowchart: {
            nodes: [
              { id: 'n1', shape: 'start', label: 'Start', x: 240, y: 40 },
              { id: 'n2', shape: 'io', label: 'Read input', x: 240, y: 145 },
              { id: 'n3', shape: 'process', label: item.shortTitle.slice(0, 20), x: 240, y: 250 },
              { id: 'n4', shape: 'io', label: 'Print output', x: 240, y: 355 },
              { id: 'n5', shape: 'end', label: 'Stop', x: 240, y: 460 },
            ],
            edges: [
              { id: 'e1', from: 'n1', to: 'n2', branch: 'default' },
              { id: 'e2', from: 'n2', to: 'n3', branch: 'default' },
              { id: 'e3', from: 'n3', to: 'n4', branch: 'default' },
              { id: 'e4', from: 'n4', to: 'n5', branch: 'default' },
            ],
          },
          isCustom: true,
          source: `PDF: ${pdfFileName}`,
        };
        const saved = isFirebase
          ? await saveQuestionToFirestore(newQ)
          : (await api.createQuestion(newQ)).question;
        added.push(saved);
      }
      onQuestionsChanged([...questions, ...added]);
      setExtracted([]);
      setSubTab('questions');
      setStatusMsg({
        kind: 'ok',
        text: `Imported ${added.length} questions${isFirebase ? ' to Firestore' : ''}.`,
      });
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Import failed.' });
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">Admin Console</h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage course questions, organize lessons, extract question banks from PDF, and inspect the student roster.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            onClick={() => setSubTab('questions')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              subTab === 'questions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Questions ({questions.length})
          </button>
          <button
            onClick={() => setSubTab('lessons')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              subTab === 'lessons' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Lessons ({chapters.length})
          </button>
          <button
            onClick={() => setSubTab('pdf')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              subTab === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            Upload PDF
          </button>
          <button
            onClick={() => setSubTab('students')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              subTab === 'students' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Students
          </button>
        </div>
      </div>

      {!hasCloudCatalog && isFirebase && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-950 space-y-0.5">
            <p className="font-semibold">Cloud curriculum not synced yet</p>
            <p className="text-amber-800">
              Currently displaying bundled default chapters and problems. Click once to push all {chapters.length} chapters and {questions.length} questions into Firebase Firestore.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingCatalog}
            onClick={() => void handleSyncCatalog()}
            className="shrink-0 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {syncingCatalog ? 'Syncing to Firebase...' : 'Sync Default Catalog'}
          </button>
        </div>
      )}

      {statusMsg && (
        <div
          className={`mb-5 px-4 py-2.5 rounded-lg text-xs font-medium border ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* ── Manage & Edit Questions ── */}
      {subTab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="all">All {chapters.length} Chapters</option>
              {orderedChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Chapter {c.number}: {c.title}
                </option>
              ))}
            </select>

            <button
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Question
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Short Title</th>
                  <th className="py-3 px-4 font-semibold">Chapter</th>
                  <th className="py-3 px-4 font-semibold">Difficulty</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleQuestions.map((q) => {
                  const ch = chapters.find((c) => c.id === q.chapterId);
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{q.shortTitle}</div>
                        <div className="text-xs text-slate-500 truncate max-w-md">{q.summary}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {ch ? `Ch ${ch.number}: ${ch.title}` : q.chapterId}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            q.difficulty === 'Easy'
                              ? 'text-emerald-700'
                              : q.difficulty === 'Medium'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }
                        >
                          {q.difficulty} · {q.points} pts
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {deleteConfirmId === q.id ? (
                          <div className="inline-flex items-center gap-2 text-xs">
                            <button
                              onClick={() => void handleDelete(q.id)}
                              className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(null)}
                              className="text-slate-600 underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => { setIsNew(false); setEditing({ ...q, hints: [...q.hints], lenses: { ...q.lenses } }); }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md hover:bg-white cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(q.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Delete question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Manage & Create Lessons / Chapters ── */}
      {subTab === 'lessons' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Create new chapters/lessons and choose whether each includes the Flowchart Builder.
            </p>
            <button
              onClick={() =>
                setLessonModal({
                  mode: 'create',
                  number: orderedChapters.length + 1,
                  title: '',
                  shortDescription: '',
                  topicsText: '',
                  estimatedTime: '45 min',
                  includeFlowchart: false,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create New Lesson
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold text-center w-16">Ch #</th>
                  <th className="py-3 px-4 font-semibold">Lesson</th>
                  <th className="py-3 px-4 font-semibold">Mode</th>
                  <th className="py-3 px-4 font-semibold">Questions</th>
                  <th className="py-3 px-4 font-semibold">Est. Time</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orderedChapters.map((c) => {
                  const count = questions.filter((q) => q.chapterId === c.id).length;
                  const hasFlowchart = c.includeFlowchart ?? FLOWCHART_DEFAULT_IDS.has(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-center font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        {c.number}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.title}</div>
                        <div className="text-xs text-slate-500 max-w-md truncate">{c.shortDescription}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {hasFlowchart ? 'Algorithm + Flowchart' : 'Algorithm only'}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700">{count}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">{c.estimatedTime}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {lessonDeleteConfirmId === c.id ? (
                          <div className="inline-flex items-center gap-2 text-xs">
                            <button
                              onClick={() => void handleDeleteLesson(c.id)}
                              className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              onClick={() => setLessonDeleteConfirmId(null)}
                              className="text-slate-600 underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() =>
                                setLessonModal({
                                  mode: 'edit',
                                  id: c.id,
                                  number: c.number,
                                  title: c.title,
                                  shortDescription: c.shortDescription,
                                  topicsText: c.topics.join(', '),
                                  estimatedTime: c.estimatedTime,
                                  includeFlowchart: hasFlowchart,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md hover:bg-white cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              onClick={() => setLessonDeleteConfirmId(c.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Delete lesson"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Upload PDF & Extract Questions with Gemini ── */}
      {subTab === 'pdf' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Upload Questions as PDF</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Upload any question sheet PDF. The app extracts short titles, hints, 3-lens explanations, and solutions for you to review before importing.
                </p>
              </div>
              <select
                value={pdfChapterId}
                onChange={(e) => setPdfChapterId(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                {orderedChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Target: Ch {c.number} ({c.title})
                  </option>
                ))}
              </select>
            </div>

            <label className="block border-2 border-dashed border-slate-300 hover:border-emerald-600 rounded-xl p-10 text-center transition-colors cursor-pointer bg-slate-50/60">
              <FileUp className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
              <span className="block text-sm font-semibold text-slate-900">
                {pdfLoading ? 'Reading PDF and extracting questions...' : 'Click to choose a PDF file'}
              </span>
              <span className="block text-xs text-slate-500 mt-1">
                PDF documents up to 10 MB supported
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={pdfLoading}
                onChange={(e) => handlePdfSelect(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          {extracted.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Review Extracted Questions ({extracted.filter((x) => x.selected).length} selected)
                </h3>
                <button
                  onClick={() => void handleImportSelected()}
                  disabled={pdfLoading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Import Selected into Chapter
                </button>
              </div>

              <div className="space-y-3">
                {extracted.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-3"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExtracted((prev) =>
                          prev.map((q, i) => (i === idx ? { ...q, selected: !q.selected } : q))
                        )
                      }
                      className="mt-0.5 text-emerald-700 cursor-pointer shrink-0"
                    >
                      {item.selected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-slate-400" />}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-sm text-slate-900">{item.shortTitle}</span>
                        <span>· {item.difficulty}</span>
                        <span>· {item.chapterId}</span>
                      </div>
                      <p className="text-xs text-slate-700">{item.prompt}</p>
                      <p className="text-[11px] text-slate-500">Intuitive lens: {item.lenses.intuitive}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Student Progress Roster ── */}
      {subTab === 'students' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Roll Number</th>
                <th className="py-3 px-4 font-semibold">Student Name</th>
                <th className="py-3 px-4 font-semibold">Solved</th>
                <th className="py-3 px-4 font-semibold">Total Points</th>
                <th className="py-3 px-4 font-semibold">Last Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">{s.rollNo}</td>
                  <td className="py-3 px-4 text-slate-800">{s.name}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-emerald-700 font-medium">
                    {s.solvedCount}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{s.totalPoints}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {new Date(s.lastActive).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit / Create Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveQuestion}
            className="w-full max-w-2xl max-h-[90dvh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {isNew ? 'Create New Question' : `Edit: ${editing.shortTitle}`}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Short Question Name</label>
                  <input
                    required
                    value={editing.shortTitle}
                    onChange={(e) => setEditing({ ...editing, shortTitle: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Chapter</label>
                  <select
                    value={editing.chapterId}
                    onChange={(e) => setEditing({ ...editing, chapterId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {orderedChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        Chapter {c.number}: {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={editing.difficulty}
                    onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as Difficulty })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Points</label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={editing.points}
                    onChange={(e) => setEditing({ ...editing, points: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Question Statement</label>
                <textarea
                  required
                  rows={2}
                  value={editing.prompt}
                  onChange={(e) => setEditing({ ...editing, prompt: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">One-Line Summary</label>
                <input
                  value={editing.summary}
                  onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700">3-Lens Explanations</p>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Lens 1 — Intuitive (ELI10 / Analogy)</label>
                  <textarea
                    rows={2}
                    value={editing.lenses.intuitive}
                    onChange={(e) => setEditing({ ...editing, lenses: { ...editing.lenses, intuitive: e.target.value } })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Lens 2 — Algorithmic Steps</label>
                  <textarea
                    rows={2}
                    value={editing.lenses.algorithmic}
                    onChange={(e) => setEditing({ ...editing, lenses: { ...editing.lenses, algorithmic: e.target.value } })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Lens 3 — Code &amp; Memory Notes</label>
                  <textarea
                    rows={2}
                    value={editing.lenses.codeMemory}
                    onChange={(e) => setEditing({ ...editing, lenses: { ...editing.lenses, codeMemory: e.target.value } })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hints (one per line)</label>
                <textarea
                  rows={3}
                  value={editing.hints.join('\n')}
                  onChange={(e) => setEditing({ ...editing, hints: e.target.value.split('\n') })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Python Solution</label>
                <textarea
                  rows={4}
                  value={editing.solutionPython}
                  onChange={(e) => setEditing({ ...editing, solutionPython: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {isNew ? 'Create Question' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Lesson Modal */}
      {lessonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveLesson}
            className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {lessonModal.mode === 'create' ? 'Create New Lesson' : 'Edit Lesson'}
              </h2>
              <button
                type="button"
                onClick={() => setLessonModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Chapter #
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={
                      lessonModal.mode === 'create'
                        ? orderedChapters.length + 1
                        : Math.max(1, orderedChapters.length)
                    }
                    value={lessonModal.number}
                    onChange={(e) => {
                      const maxNum =
                        lessonModal.mode === 'create'
                          ? orderedChapters.length + 1
                          : Math.max(1, orderedChapters.length);
                      const nextNum = e.target.value === '' ? 1 : Number(e.target.value);
                      setLessonModal({
                        ...lessonModal,
                        number: clampChapterNumber(nextNum, 1, maxNum),
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums text-center"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lesson Title</label>
                  <input
                    required
                    value={lessonModal.title}
                    onChange={(e) => setLessonModal({ ...lessonModal, title: e.target.value })}
                    placeholder="e.g. Arrays & Strings"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 -mt-2">
                Chapters stay numbered sequentially (1–
                {lessonModal.mode === 'create'
                  ? orderedChapters.length + 1
                  : Math.max(1, orderedChapters.length)}
                ). Changing the number shifts surrounding chapters automatically.
              </p>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={lessonModal.shortDescription}
                  onChange={(e) => setLessonModal({ ...lessonModal, shortDescription: e.target.value })}
                  placeholder="What students will learn in this lesson..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Topics (comma-separated)
                  </label>
                  <input
                    value={lessonModal.topicsText}
                    onChange={(e) => setLessonModal({ ...lessonModal, topicsText: e.target.value })}
                    placeholder="Traversal, Indexing, Search"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estimated Time</label>
                  <input
                    value={lessonModal.estimatedTime}
                    onChange={(e) => setLessonModal({ ...lessonModal, estimatedTime: e.target.value })}
                    placeholder="45 min"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lessonModal.includeFlowchart}
                  onChange={(e) => setLessonModal({ ...lessonModal, includeFlowchart: e.target.checked })}
                  className="mt-0.5 accent-emerald-700"
                />
                <span>
                  <span className="block text-xs font-semibold text-slate-800">
                    Include Flowchart Builder tab
                  </span>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    Leave unchecked for algorithm &amp; C logic-only chapters (recommended after Looping Problems).
                  </span>
                </span>
              </label>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLessonModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {lessonModal.mode === 'create' ? 'Create Lesson' : 'Save Lesson'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
