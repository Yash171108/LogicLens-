import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { CHAPTERS, FLOWCHART_DEFAULT_IDS } from '../data/chapters';
import { SEED_QUESTIONS } from '../data/questions';
import type { AuthUser, Chapter, FlowchartGraph, Question, StudentRosterItem } from '../types';
import { sortChapters } from './chapterOrder';
import { db, handleFirestoreError, OperationType } from './firebase';

export const BOOTSTRAP_ADMIN_EMAIL = '26l274@psgitech.ac.in';

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
  return cleaned || fallback;
}

function sanitizeRollNo(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 32);
}

function stripUndefinedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map(stripUndefinedDeep);
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) out[k] = stripUndefinedDeep(v);
      }
      return out;
    }
  }
  return value;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return stripUndefinedDeep(obj) as Record<string, unknown>;
}

function computePoints(solvedIds: string[], questions: Question[]): number {
  const byId = new Map(questions.map((q) => [q.id, q.points]));
  return solvedIds.reduce((sum, id) => sum + (byId.get(id) || 0), 0);
}

function formatTimestamp(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export async function checkIsAdminUser(firebaseUser: FirebaseUser): Promise<boolean> {
  if (
    firebaseUser.emailVerified &&
    firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function loadOrCreateUserProfile(
  firebaseUser: FirebaseUser,
  questions: Question[]
): Promise<AuthUser> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const path = `users/${uid}`;

  const isAdmin = await checkIsAdminUser(firebaseUser);
  let profileData: Record<string, unknown> | null = null;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      profileData = snap.data() as Record<string, unknown>;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!profileData) {
    const initialName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Student').slice(0, 80);
    const initialEmail = (firebaseUser.email || '').slice(0, 120);
    const initialRole: 'student' | 'admin' = isAdmin ? 'admin' : 'student';
    const docPayload = {
      uid,
      role: initialRole,
      displayName: initialName,
      email: initialEmail,
      rollNo: initialRole === 'admin' ? '' : '',
      solvedIds: [] as string[],
      bookmarkedIds: [] as string[],
      completedTutorialSteps: [] as string[],
      totalPoints: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastActive: serverTimestamp(),
    };
    try {
      await setDoc(userRef, docPayload);
      profileData = docPayload;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  } else {
    // Sync role upgrade for bootstrap/allowlisted admin if needed & touch lastActive once per session
    const nextRole: 'student' | 'admin' = isAdmin ? 'admin' : (profileData.role === 'admin' ? 'admin' : 'student');
    try {
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
        lastActive: serverTimestamp(),
      };
      if (isAdmin && profileData.role !== 'admin') {
        patch.role = 'admin';
      }
      await updateDoc(userRef, patch);
      profileData = { ...profileData, role: nextRole };
    } catch {
      // Non-fatal session heartbeat update
    }
  }

  // Load saved drafts subcollection (bounded)
  const savedCode: Record<string, string> = {};
  const savedFlowcharts: Record<string, FlowchartGraph> = {};
  try {
    const draftsSnap = await getDocs(query(collection(db, 'users', uid, 'drafts'), limit(150)));
    draftsSnap.forEach((d) => {
      const data = d.data();
      if (typeof data.code === 'string') {
        savedCode[d.id] = data.code;
      }
      if (data.flowchart && Array.isArray(data.flowchart.nodes) && Array.isArray(data.flowchart.edges)) {
        savedFlowcharts[d.id] = data.flowchart as FlowchartGraph;
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/drafts`);
  }

  const solvedIds = Array.isArray(profileData.solvedIds) ? (profileData.solvedIds as string[]) : [];
  const bookmarkedIds = Array.isArray(profileData.bookmarkedIds) ? (profileData.bookmarkedIds as string[]) : [];
  const completedTutorialSteps = Array.isArray(profileData.completedTutorialSteps)
    ? (profileData.completedTutorialSteps as string[])
    : [];

  return {
    id: uid,
    role: isAdmin || profileData.role === 'admin' ? 'admin' : 'student',
    name: String(profileData.displayName || firebaseUser.displayName || 'Student'),
    rollNo: typeof profileData.rollNo === 'string' ? profileData.rollNo : '',
    email: typeof profileData.email === 'string' ? profileData.email : firebaseUser.email || '',
    solvedIds,
    bookmarkedIds,
    completedTutorialSteps,
    savedCode,
    savedFlowcharts,
    totalPoints: computePoints(solvedIds, questions),
  };
}

export async function loadCatalogFromFirestore(): Promise<{
  chapters: Chapter[];
  questions: Question[];
  hasCloudChapters: boolean;
  hasCloudQuestions: boolean;
}> {
  let cloudChapters: Chapter[] = [];
  let cloudQuestions: Question[] = [];

  try {
    const chSnap = await getDocs(query(collection(db, 'chapters'), limit(100)));
    chSnap.forEach((d) => {
      const data = d.data() as Chapter;
      cloudChapters.push({
        ...data,
        id: d.id,
        includeFlowchart:
          typeof data.includeFlowchart === 'boolean'
            ? data.includeFlowchart
            : FLOWCHART_DEFAULT_IDS.has(d.id),
      });
    });
    cloudChapters = sortChapters(cloudChapters);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'chapters');
  }

  try {
    const qSnap = await getDocs(query(collection(db, 'questions'), limit(500)));
    qSnap.forEach((d) => {
      const data = d.data() as Question;
      cloudQuestions.push({ ...data, id: d.id });
    });
    cloudQuestions.sort((a, b) => a.order - b.order);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'questions');
  }

  const hasCloudChapters = cloudChapters.length > 0;
  const hasCloudQuestions = cloudQuestions.length > 0;

  return {
    chapters: hasCloudChapters ? cloudChapters : CHAPTERS,
    questions: hasCloudQuestions ? cloudQuestions : SEED_QUESTIONS,
    hasCloudChapters,
    hasCloudQuestions,
  };
}

export async function saveUserRollNo(uid: string, rollNo: string): Promise<string> {
  const cleaned = sanitizeRollNo(rollNo).toUpperCase();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      rollNo: cleaned,
      updatedAt: serverTimestamp(),
      lastActive: serverTimestamp(),
    });
    return cleaned;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveProgressPatch(
  user: AuthUser,
  questions: Question[],
  patch: {
    questionId?: string;
    solved?: boolean;
    bookmark?: boolean;
    tutorialStepId?: string;
    tutorialStepDone?: boolean;
    code?: string;
    flowchart?: FlowchartGraph;
  }
): Promise<AuthUser> {
  const uid = user.id;
  let nextSolved = user.solvedIds;
  let nextBookmarks = user.bookmarkedIds;
  let nextTutorial = user.completedTutorialSteps || [];
  let nextSavedCode = user.savedCode;
  let nextSavedFlowcharts = user.savedFlowcharts;
  let profileDirty = false;

  if (patch.questionId && patch.solved && !user.solvedIds.includes(patch.questionId)) {
    nextSolved = [...user.solvedIds, patch.questionId].slice(0, 250);
    profileDirty = true;
  }

  if (patch.questionId && typeof patch.bookmark === 'boolean') {
    if (patch.bookmark && !user.bookmarkedIds.includes(patch.questionId)) {
      nextBookmarks = [...user.bookmarkedIds, patch.questionId].slice(0, 250);
      profileDirty = true;
    } else if (!patch.bookmark && user.bookmarkedIds.includes(patch.questionId)) {
      nextBookmarks = user.bookmarkedIds.filter((id) => id !== patch.questionId);
      profileDirty = true;
    }
  }

  if (patch.tutorialStepId && typeof patch.tutorialStepDone === 'boolean') {
    const cur = user.completedTutorialSteps || [];
    if (patch.tutorialStepDone && !cur.includes(patch.tutorialStepId)) {
      nextTutorial = [...cur, patch.tutorialStepId].slice(0, 20);
      profileDirty = true;
    } else if (!patch.tutorialStepDone && cur.includes(patch.tutorialStepId)) {
      nextTutorial = cur.filter((id) => id !== patch.tutorialStepId);
      profileDirty = true;
    }
  }

  const nextPoints = computePoints(nextSolved, questions);

  if (profileDirty) {
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), {
        solvedIds: nextSolved,
        bookmarkedIds: nextBookmarks,
        completedTutorialSteps: nextTutorial,
        totalPoints: nextPoints,
        updatedAt: serverTimestamp(),
        lastActive: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  if (patch.questionId && (typeof patch.code === 'string' || patch.flowchart)) {
    const safeQid = sanitizeId(patch.questionId, 'sandbox');
    const draftPath = `users/${uid}/drafts/${safeQid}`;
    const codeValue = (typeof patch.code === 'string' ? patch.code : user.savedCode[safeQid] || '').slice(0, 20000);
    const flowchartValue = patch.flowchart
      ? {
          nodes: patch.flowchart.nodes.slice(0, 80),
          edges: patch.flowchart.edges.slice(0, 160),
        }
      : user.savedFlowcharts[safeQid];

    const payload: Record<string, unknown> = {
      ownerId: uid,
      questionId: safeQid,
      code: codeValue,
      updatedAt: serverTimestamp(),
    };
    if (flowchartValue) {
      payload.flowchart = flowchartValue;
    }

    try {
      await setDoc(doc(db, 'users', uid, 'drafts', safeQid), payload);
      if (typeof patch.code === 'string') {
        nextSavedCode = { ...user.savedCode, [safeQid]: codeValue };
      }
      if (flowchartValue && patch.flowchart) {
        nextSavedFlowcharts = { ...user.savedFlowcharts, [safeQid]: flowchartValue };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, draftPath);
    }
  }

  return {
    ...user,
    solvedIds: nextSolved,
    bookmarkedIds: nextBookmarks,
    completedTutorialSteps: nextTutorial,
    savedCode: nextSavedCode,
    savedFlowcharts: nextSavedFlowcharts,
    totalPoints: nextPoints,
  };
}

export async function saveChapterToFirestore(chapter: Chapter): Promise<Chapter> {
  const safeId = sanitizeId(chapter.id, 'lesson');
  const docRef = doc(db, 'chapters', safeId);
  const payload = stripUndefined({
    id: safeId,
    number: chapter.number,
    title: chapter.title.trim().slice(0, 120),
    shortDescription: chapter.shortDescription.trim().slice(0, 500),
    topics: chapter.topics.slice(0, 10),
    estimatedTime: chapter.estimatedTime.trim().slice(0, 40) || '45 min',
    includeFlowchart: Boolean(chapter.includeFlowchart),
    isCustom: chapter.isCustom,
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(docRef, payload);
    return { ...chapter, id: safeId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chapters/${safeId}`);
  }
}

export async function saveChaptersBatchToFirestore(chapters: Chapter[]): Promise<void> {
  if (chapters.length === 0) return;
  const CHUNK_SIZE = 450;
  try {
    for (let i = 0; i < chapters.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const chapter of chapters.slice(i, i + CHUNK_SIZE)) {
        const safeId = sanitizeId(chapter.id, 'lesson');
        batch.set(
          doc(db, 'chapters', safeId),
          stripUndefined({
            id: safeId,
            number: chapter.number,
            title: chapter.title.trim().slice(0, 120),
            shortDescription: chapter.shortDescription.trim().slice(0, 500),
            topics: chapter.topics.slice(0, 10),
            estimatedTime: chapter.estimatedTime.trim().slice(0, 40) || '45 min',
            includeFlowchart: Boolean(chapter.includeFlowchart),
            isCustom: chapter.isCustom,
            updatedAt: serverTimestamp(),
          })
        );
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'chapters');
  }
}

export async function deleteChapterFromFirestore(chapterId: string): Promise<void> {
  const safeId = sanitizeId(chapterId);
  try {
    await deleteDoc(doc(db, 'chapters', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chapters/${safeId}`);
  }
}

export async function saveQuestionToFirestore(question: Question): Promise<Question> {
  const safeId = sanitizeId(question.id, `q-${Date.now()}`);
  const docRef = doc(db, 'questions', safeId);
  const payload = stripUndefined({
    id: safeId,
    chapterId: sanitizeId(question.chapterId, 'simple-math'),
    order: question.order,
    shortTitle: question.shortTitle.trim().slice(0, 140),
    prompt: question.prompt.trim().slice(0, 4000),
    subtopic: question.subtopic ? question.subtopic.slice(0, 120) : undefined,
    difficulty: question.difficulty,
    points: Math.max(1, Math.min(500, Number(question.points) || 15)),
    summary: question.summary.trim().slice(0, 500),
    hints: question.hints.slice(0, 20),
    lenses: {
      intuitive: String(question.lenses?.intuitive || '').slice(0, 4000),
      algorithmic: String(question.lenses?.algorithmic || '').slice(0, 4000),
      codeMemory: String(question.lenses?.codeMemory || '').slice(0, 4000),
    },
    sampleInputs: (question.sampleInputs || []).slice(0, 12),
    sampleOutput: String(question.sampleOutput || '').slice(0, 500),
    testCases: (question.testCases || []).slice(0, 20),
    starterPython: String(question.starterPython || '').slice(0, 12000),
    solutionPython: String(question.solutionPython || '').slice(0, 12000),
    solutionC: String(question.solutionC || '').slice(0, 12000),
    flowchart: {
      nodes: (question.flowchart?.nodes || []).slice(0, 80),
      edges: (question.flowchart?.edges || []).slice(0, 160),
    },
    isCustom: question.isCustom,
    source: question.source ? question.source.slice(0, 120) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(docRef, payload);
    return { ...question, id: safeId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `questions/${safeId}`);
  }
}

export async function deleteQuestionFromFirestore(questionId: string): Promise<void> {
  const safeId = sanitizeId(questionId);
  try {
    await deleteDoc(doc(db, 'questions', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `questions/${safeId}`);
  }
}

export async function seedDefaultCatalogToFirestore(
  chapters: Chapter[],
  questions: Question[]
): Promise<void> {
  const items: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];

  for (const c of chapters) {
    const safeId = sanitizeId(c.id, 'lesson');
    items.push({
      ref: doc(db, 'chapters', safeId),
      data: stripUndefined({
        id: safeId,
        number: c.number,
        title: c.title.slice(0, 120),
        shortDescription: c.shortDescription.slice(0, 500),
        topics: c.topics.slice(0, 10),
        estimatedTime: c.estimatedTime.slice(0, 40),
        includeFlowchart: Boolean(c.includeFlowchart ?? FLOWCHART_DEFAULT_IDS.has(c.id)),
        isCustom: c.isCustom,
        updatedAt: serverTimestamp(),
      }),
    });
  }

  for (const q of questions) {
    const safeId = sanitizeId(q.id, `q-${q.order}`);
    items.push({
      ref: doc(db, 'questions', safeId),
      data: stripUndefined({
        id: safeId,
        chapterId: sanitizeId(q.chapterId, 'simple-math'),
        order: q.order,
        shortTitle: q.shortTitle.slice(0, 140),
        prompt: q.prompt.slice(0, 4000),
        subtopic: q.subtopic ? q.subtopic.slice(0, 120) : undefined,
        difficulty: q.difficulty,
        points: Math.max(1, Math.min(500, Number(q.points) || 15)),
        summary: q.summary.slice(0, 500),
        hints: q.hints.slice(0, 20),
        lenses: {
          intuitive: String(q.lenses?.intuitive || '').slice(0, 4000),
          algorithmic: String(q.lenses?.algorithmic || '').slice(0, 4000),
          codeMemory: String(q.lenses?.codeMemory || '').slice(0, 4000),
        },
        sampleInputs: (q.sampleInputs || []).slice(0, 12),
        sampleOutput: String(q.sampleOutput || '').slice(0, 500),
        testCases: (q.testCases || []).slice(0, 20),
        starterPython: String(q.starterPython || '').slice(0, 12000),
        solutionPython: String(q.solutionPython || '').slice(0, 12000),
        solutionC: String(q.solutionC || '').slice(0, 12000),
        flowchart: {
          nodes: (q.flowchart?.nodes || []).slice(0, 80),
          edges: (q.flowchart?.edges || []).slice(0, 160),
        },
        isCustom: q.isCustom,
        source: q.source ? q.source.slice(0, 120) : undefined,
        updatedAt: serverTimestamp(),
      }),
    });
  }

  // Commit in chunks of 400 to respect Firestore batch limit (500)
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(db);
    for (const entry of items.slice(i, i + 400)) {
      batch.set(entry.ref, entry.data);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'chapters/questions batch');
    }
  }
}

export async function fetchStudentsFromFirestore(questions: Question[]): Promise<StudentRosterItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    const students: StudentRosterItem[] = [];
    snap.forEach((d) => {
      const data = d.data();
      if (data.role === 'student') {
        const solvedIds = Array.isArray(data.solvedIds) ? (data.solvedIds as string[]) : [];
        const completedTutorialSteps = Array.isArray(data.completedTutorialSteps)
          ? (data.completedTutorialSteps as string[])
          : [];
        students.push({
          id: d.id,
          name: String(data.displayName || 'Student'),
          rollNo: String(data.rollNo || '—'),
          email: typeof data.email === 'string' ? data.email : undefined,
          solvedCount: solvedIds.length,
          solvedIds,
          completedTutorialSteps,
          totalPoints:
            typeof data.totalPoints === 'number' ? data.totalPoints : computePoints(solvedIds, questions),
          lastActive: formatTimestamp(data.lastActive || data.updatedAt),
        });
      }
    });
    return students.sort((a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}
