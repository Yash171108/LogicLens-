import { APP_CONFIG } from '../config/appConfig';
import { storage } from '../config/storage';
import type {
  AuthUser,
  Chapter,
  ExtractedQuestionDraft,
  FlowchartGraph,
  Question,
  StudentRosterItem,
} from '../types';
import { auth } from './firebase';

export function getStoredToken(): string | null {
  return storage.get(APP_CONFIG.storageKeys.authToken);
}

export function setStoredToken(token: string | null) {
  if (token) storage.set(APP_CONFIG.storageKeys.authToken, token);
  else storage.remove(APP_CONFIG.storageKeys.authToken);
}

function buildUrl(path: string): string {
  return APP_CONFIG.apiBaseUrl ? `${APP_CONFIG.apiBaseUrl}${path}` : path;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  // Prefer Firebase ID token when signed in with Google; otherwise send signed credential token
  const currentUser = auth.currentUser;
  if (currentUser) {
    const idToken = await currentUser.getIdToken();
    headers['Authorization'] = `Bearer ${idToken}`;
  } else {
    const credToken = getStoredToken();
    if (credToken) {
      headers['Authorization'] = `Bearer ${credToken}`;
    }
  }

  const res = await fetch(buildUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getBootstrap: () =>
    request<{ chapters: Chapter[]; questions: Question[]; user: AuthUser | null }>('/api/bootstrap'),

  login: (payload: { mode: 'student' | 'admin'; identifier: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerStudent: (payload: { name: string; rollNo: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  saveProgress: (payload: {
    questionId?: string;
    solved?: boolean;
    bookmark?: boolean;
    tutorialStepId?: string;
    tutorialStepDone?: boolean;
    rollNo?: string;
    code?: string;
    flowchart?: FlowchartGraph;
  }) =>
    request<{ user: AuthUser }>('/api/progress', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createChapter: (payload: {
    number?: number;
    title: string;
    shortDescription: string;
    topics: string[];
    estimatedTime: string;
    includeFlowchart: boolean;
  }) =>
    request<{ chapter: Chapter; chapters?: Chapter[] }>('/api/admin/chapters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateChapter: (id: string, payload: Partial<Omit<Chapter, 'id'>>) =>
    request<{ chapter: Chapter; chapters?: Chapter[] }>(`/api/admin/chapters/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteChapter: (id: string) =>
    request<{ ok: boolean; chapters?: Chapter[] }>(`/api/admin/chapters/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createQuestion: (q: Omit<Question, 'id'> & { id?: string }) =>
    request<{ question: Question }>('/api/admin/questions', {
      method: 'POST',
      body: JSON.stringify(q),
    }),

  updateQuestion: (id: string, q: Partial<Question>) =>
    request<{ question: Question }>(`/api/admin/questions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(q),
    }),

  deleteQuestion: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/questions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getStudents: () => request<{ students: StudentRosterItem[] }>('/api/admin/students'),

  uploadPdfQuestions: (payload: {
    fileName: string;
    base64Data: string;
    targetChapterId: string;
    chapterIds?: string[];
  }) =>
    request<{ extracted: ExtractedQuestionDraft[] }>('/api/admin/upload-pdf', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  askTutor: (payload: {
    mode: 'explain' | 'dryrun' | 'analogy' | 'hint' | 'eli10' | 'traps' | 'chat';
    message: string;
    questionTitle?: string;
    questionPrompt?: string;
    activeLens?: string;
    userCode?: string;
    history?: { role: 'user' | 'assistant'; text: string }[];
  }) =>
    request<{
      success?: boolean;
      reply?: string;
      answer?: string;
      provider?: string;
      mode?: string;
      model?: string;
    }>('/api/ai/tutor', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
