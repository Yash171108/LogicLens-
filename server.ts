import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { CHAPTERS, FLOWCHART_DEFAULT_IDS } from './src/data/chapters.ts';
import { GETTING_STARTED_QUESTIONS } from './src/data/questionsGettingStarted.ts';
import { SEED_QUESTIONS } from './src/data/questions.ts';
import { normalizeChapters, placeChapterAtNumber } from './src/lib/chapterOrder.ts';
import type { AuthUser, Chapter, FlowchartGraph, Question } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const FIREBASE_PROJECT_ID = 'gen-lang-client-0786961639';
const BOOTSTRAP_ADMIN_EMAIL = '26l274@psgitech.ac.in';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const DEFAULT_CLOUDFLARE_WORKER_URL = 'https://logiclens-ai.26l274.workers.dev/';
const CLOUDFLARE_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const WORKER_TIMEOUT_MS = 25000;

function getCloudflareWorkerUrl(): string {
  const configured = (process.env.CLOUDFLARE_AI_WORKER_URL || DEFAULT_CLOUDFLARE_WORKER_URL).trim();
  const parsed = new URL(configured);
  if (parsed.protocol !== 'https:') {
    throw new Error('Cloudflare Worker URL must use https://');
  }
  return parsed.toString();
}

let aiClient: GoogleGenAI | null = null;
let aiClientKey: string | undefined;
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!aiClient || aiClientKey !== apiKey) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    aiClientKey = apiKey;
  }
  return aiClient;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const upper = raw.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('API KEY NOT VALID')) {
    return {
      status: 400,
      message: 'Your Gemini API key appears invalid. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (
    upper.includes('FREE TIER IS NOT AVAILABLE') ||
    upper.includes('PROJECT-UNAVAILABLE')
  ) {
    return {
      status: 403,
      message:
        'The Gemini API free tier is not available for this project. Enable billing at https://aistudio.google.com/billing or attach a different GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Try again shortly or select a billing-enabled key in Settings > Secrets.',
    };
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 502,
      message: 'The configured Gemini model was not found. Please try again later.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to reach Gemini right now.',
  };
}

// ── Local Credential Store (Roll Number + Password & Admin Email + Password) ──
interface StoredAccount {
  id: string;
  role: 'student' | 'admin';
  name: string;
  rollNo?: string;
  email?: string;
  salt: string;
  passwordHash: string;
  solvedIds: string[];
  bookmarkedIds: string[];
  completedTutorialSteps: string[];
  savedCode: Record<string, string>;
  savedFlowcharts: Record<string, FlowchartGraph>;
  lastActive: string;
}

interface StoreShape {
  accounts: StoredAccount[];
  chapters: Chapter[];
  questions: Question[];
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function createInitialStore(): StoreShape {
  const sSalt = crypto.randomBytes(16).toString('hex');
  const aSalt = crypto.randomBytes(16).toString('hex');
  const s2Salt = crypto.randomBytes(16).toString('hex');

  return {
    accounts: [
      {
        id: 'stu-26l201',
        role: 'student',
        name: 'Aarav Kumar',
        rollNo: '26L201',
        salt: sSalt,
        passwordHash: hashPassword('student123', sSalt),
        solvedIds: ['sm-1', 'sm-3', 'cd-1'],
        bookmarkedIds: ['lp-12'],
        completedTutorialSteps: ['walkthrough', 'flowchart', 'codelab'],
        savedCode: {},
        savedFlowcharts: {},
        lastActive: new Date().toISOString(),
      },
      {
        id: 'stu-26l274',
        role: 'student',
        name: 'Priya Nair',
        rollNo: '26L274',
        salt: s2Salt,
        passwordHash: hashPassword('student123', s2Salt),
        solvedIds: ['sm-1', 'sm-2', 'sm-3', 'sm-4', 'cd-7', 'lp-5'],
        bookmarkedIds: ['lp-12', 'lp-13'],
        completedTutorialSteps: ['walkthrough', 'flowchart', 'codelab', 'bookmarks', 'tutor'],
        savedCode: {},
        savedFlowcharts: {},
        lastActive: new Date().toISOString(),
      },
      {
        id: 'adm-01',
        role: 'admin',
        name: 'Faculty Admin',
        email: 'admin@logiclens.edu',
        salt: aSalt,
        passwordHash: hashPassword('admin123', aSalt),
        solvedIds: [],
        bookmarkedIds: [],
        completedTutorialSteps: [],
        savedCode: {},
        savedFlowcharts: {},
        lastActive: new Date().toISOString(),
      },
    ],
    chapters: CHAPTERS.map((c) => ({
      ...c,
      includeFlowchart: c.includeFlowchart ?? FLOWCHART_DEFAULT_IDS.has(c.id),
    })),
    questions: SEED_QUESTIONS,
  };
}

function loadStore(): StoreShape {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.questions)) {
      throw new Error('Malformed store');
    }
    const accounts: StoredAccount[] = parsed.accounts.map((a) => ({
      ...a,
      bookmarkedIds: Array.isArray(a.bookmarkedIds) ? a.bookmarkedIds : [],
      completedTutorialSteps: Array.isArray(a.completedTutorialSteps) ? a.completedTutorialSteps : [],
    }));
    let chapters: Chapter[] =
      Array.isArray(parsed.chapters) && parsed.chapters.length > 0
        ? parsed.chapters.map((c) => ({
            ...c,
            includeFlowchart:
              typeof c.includeFlowchart === 'boolean'
                ? c.includeFlowchart
                : FLOWCHART_DEFAULT_IDS.has(c.id),
          }))
        : CHAPTERS.map((c) => ({ ...c }));

    let questions = parsed.questions;
    if (!chapters.some((c) => c.id === 'getting-started')) {
      const gsChapter = CHAPTERS.find((c) => c.id === 'getting-started')!;
      chapters = [{ ...gsChapter }, ...chapters.map((c, idx) => ({ ...c, number: idx + 2 }))];
    }
    const existingIds = new Set(questions.map((q) => q.id));
    const missingGs = GETTING_STARTED_QUESTIONS.filter((q) => !existingIds.has(q.id));
    if (missingGs.length > 0) {
      questions = [...missingGs, ...questions];
    }

    const normalizedChapters = normalizeChapters(chapters).chapters;
    return { accounts, chapters: normalizedChapters, questions };
  } catch {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

let store: StoreShape = loadStore();

function persistStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function computePoints(solvedIds: string[]): number {
  const byId = new Map(store.questions.map((q) => [q.id, q.points]));
  return solvedIds.reduce((sum, id) => sum + (byId.get(id) || 0), 0);
}

function toPublicUser(acc: StoredAccount): AuthUser {
  return {
    id: acc.id,
    role: acc.role,
    authProvider: 'credentials',
    name: acc.name,
    rollNo: acc.rollNo,
    email: acc.email,
    solvedIds: acc.solvedIds,
    bookmarkedIds: Array.isArray(acc.bookmarkedIds) ? acc.bookmarkedIds : [],
    completedTutorialSteps: Array.isArray(acc.completedTutorialSteps) ? acc.completedTutorialSteps : [],
    savedCode: acc.savedCode,
    savedFlowcharts: acc.savedFlowcharts,
    totalPoints: computePoints(acc.solvedIds),
  };
}

function signToken(accountId: string, role: 'student' | 'admin'): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: accountId, role, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { sub: string; role: 'student' | 'admin' } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!parsed.sub || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return { sub: parsed.sub, role: parsed.role };
  } catch {
    return null;
  }
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)ll_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getAuthenticatedAccount(req: Request): StoredAccount | null {
  const token = extractToken(req);
  if (!token) return null;
  const claims = verifyToken(token);
  if (!claims) return null;
  return store.accounts.find((a) => a.id === claims.sub) || null;
}

// ── Firebase ID Token Verification ──
interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

let cachedCerts: { keys: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.keys;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error('Failed to fetch Firebase signing certificates.');
  const keys = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = { keys, expiresAt: Date.now() + ttlMs };
  return keys;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await fetchGoogleCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const signedData = Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8');
    const signature = Buffer.from(sigB64, 'base64url');
    const ok = crypto.verify('RSA-SHA256', signedData, certPem, signature);
    if (!ok) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;

    return {
      uid: payload.sub,
      email: String(payload.email || ''),
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

function requireCredentialAuth(req: Request, res: Response, next: NextFunction) {
  const account = getAuthenticatedAccount(req);
  if (!account) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  (req as Request & { account?: StoredAccount }).account = account;
  next();
}

function requireCredentialAdmin(req: Request, res: Response, next: NextFunction) {
  const account = getAuthenticatedAccount(req);
  if (!account || account.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  (req as Request & { account?: StoredAccount }).account = account;
  next();
}

async function requireAnyAuth(req: Request, res: Response, next: NextFunction) {
  const account = getAuthenticatedAccount(req);
  if (account) {
    (req as Request & { account?: StoredAccount }).account = account;
    next();
    return;
  }
  const token = extractToken(req);
  if (token) {
    const firebaseUser = await verifyFirebaseIdToken(token);
    if (firebaseUser) {
      (req as Request & { firebaseUser?: VerifiedFirebaseUser }).firebaseUser = firebaseUser;
      next();
      return;
    }
  }
  res.status(401).json({ error: 'Please sign in to continue.' });
}

async function requireAnyAdmin(req: Request, res: Response, next: NextFunction) {
  const account = getAuthenticatedAccount(req);
  if (account && account.role === 'admin') {
    (req as Request & { account?: StoredAccount }).account = account;
    next();
    return;
  }
  const token = extractToken(req);
  if (token) {
    const firebaseUser = await verifyFirebaseIdToken(token);
    if (
      firebaseUser &&
      firebaseUser.emailVerified &&
      firebaseUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
    ) {
      (req as Request & { firebaseUser?: VerifiedFirebaseUser }).firebaseUser = firebaseUser;
      next();
      return;
    }
  }
  res.status(403).json({ error: 'Admin access required.' });
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '14mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    database: 'firebase-firestore+credentials',
    aiProvider: 'cloudflare-workers-ai',
    aiModel: CLOUDFLARE_AI_MODEL,
    aiConfigured: true,
    pdfAiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// Bootstrap catalog + optional credential user
app.get('/api/bootstrap', (req, res) => {
  const account = getAuthenticatedAccount(req);
  res.json({
    chapters: store.chapters,
    questions: store.questions,
    user: account ? toPublicUser(account) : null,
  });
});

// Login (Student Roll No. OR Admin Email/ID)
app.post('/api/auth/login', (req, res) => {
  const mode = req.body?.mode === 'admin' ? 'admin' : 'student';
  const identifier = String(req.body?.identifier || '').trim();
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    res.status(400).json({ error: 'Please enter both identifier and password.' });
    return;
  }

  const normalized = identifier.toLowerCase();
  const account = store.accounts.find((a) => {
    if (a.role !== mode) return false;
    if (mode === 'student') return (a.rollNo || '').toLowerCase() === normalized;
    return (a.email || '').toLowerCase() === normalized || normalized === 'admin';
  });

  if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
    res.status(401).json({
      error: mode === 'student' ? 'Invalid roll number or password.' : 'Invalid admin credentials.',
    });
    return;
  }

  account.lastActive = new Date().toISOString();
  persistStore();

  const token = signToken(account.id, account.role);
  res.cookie('ll_session', token, {
    httpOnly: true,
    sameSite: 'none',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({ token, user: toPublicUser(account) });
});

// Register new student account (Roll Number + Password)
app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const rollNo = String(req.body?.rollNo || '').trim().toUpperCase();
  const password = String(req.body?.password || '');

  if (name.length < 2 || rollNo.length < 3 || password.length < 4) {
    res.status(400).json({
      error: 'Enter a valid name, roll number (min 3 chars), and password (min 4 chars).',
    });
    return;
  }

  const exists = store.accounts.some(
    (a) => a.role === 'student' && (a.rollNo || '').toUpperCase() === rollNo
  );
  if (exists) {
    res.status(409).json({ error: 'An account with this roll number already exists.' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const account: StoredAccount = {
    id: `stu-${crypto.randomUUID().slice(0, 8)}`,
    role: 'student',
    name,
    rollNo,
    salt,
    passwordHash: hashPassword(password, salt),
    solvedIds: [],
    bookmarkedIds: [],
    completedTutorialSteps: [],
    savedCode: {},
    savedFlowcharts: {},
    lastActive: new Date().toISOString(),
  };
  store.accounts.push(account);
  persistStore();

  const token = signToken(account.id, account.role);
  res.cookie('ll_session', token, {
    httpOnly: true,
    sameSite: 'none',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.status(201).json({ token, user: toPublicUser(account) });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ll_session', {
    httpOnly: true,
    sameSite: 'none',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
  });
  res.json({ ok: true });
});

// Save student progress for credential-based sessions
app.post('/api/progress', requireCredentialAuth, (req, res) => {
  const account = (req as Request & { account: StoredAccount }).account;
  const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';

  if (questionId && req.body?.solved && !account.solvedIds.includes(questionId)) {
    account.solvedIds.push(questionId);
  }
  if (questionId && typeof req.body?.bookmark === 'boolean') {
    if (!Array.isArray(account.bookmarkedIds)) account.bookmarkedIds = [];
    if (req.body.bookmark) {
      if (!account.bookmarkedIds.includes(questionId)) account.bookmarkedIds.push(questionId);
    } else {
      account.bookmarkedIds = account.bookmarkedIds.filter((id) => id !== questionId);
    }
  }
  if (typeof req.body?.tutorialStepId === 'string' && typeof req.body?.tutorialStepDone === 'boolean') {
    if (!Array.isArray(account.completedTutorialSteps)) account.completedTutorialSteps = [];
    const stepId = req.body.tutorialStepId;
    if (req.body.tutorialStepDone) {
      if (!account.completedTutorialSteps.includes(stepId)) account.completedTutorialSteps.push(stepId);
    } else {
      account.completedTutorialSteps = account.completedTutorialSteps.filter((id) => id !== stepId);
    }
  }
  if (typeof req.body?.rollNo === 'string' && req.body.rollNo.trim()) {
    account.rollNo = req.body.rollNo.trim().toUpperCase().slice(0, 32);
  }
  if (questionId && typeof req.body?.code === 'string') {
    account.savedCode[questionId] = req.body.code.slice(0, 20000);
  }
  if (
    questionId &&
    req.body?.flowchart &&
    Array.isArray(req.body.flowchart.nodes) &&
    Array.isArray(req.body.flowchart.edges)
  ) {
    account.savedFlowcharts[questionId] = req.body.flowchart;
  }
  account.lastActive = new Date().toISOString();
  persistStore();

  res.json({ user: toPublicUser(account) });
});

// Admin: Create / Update / Delete Chapters (credential admin sessions)
app.post('/api/admin/chapters', requireCredentialAdmin, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const shortDescription = String(body.shortDescription || '').trim();
  const estimatedTime = String(body.estimatedTime || '45 min').trim() || '45 min';
  const includeFlowchart = Boolean(body.includeFlowchart);
  const topics = (
    Array.isArray(body.topics)
      ? body.topics.map(String)
      : String(body.topics || '')
          .split(',')
          .map((t) => t.trim())
  )
    .filter(Boolean)
    .slice(0, 8);

  if (title.length < 2) {
    res.status(400).json({ error: 'Lesson title must be at least 2 characters.' });
    return;
  }
  const baseSlug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'lesson';
  let id = baseSlug;
  let suffix = 2;
  while (store.chapters.some((c) => c.id === id)) id = `${baseSlug}-${suffix++}`;
  const maxPos = store.chapters.length + 1;
  const requestedNum =
    body.number !== undefined && body.number !== '' ? Number(body.number) : maxPos;
  const draft: Chapter = {
    id,
    number: maxPos,
    title,
    shortDescription: shortDescription || `Practice problems and walkthroughs for ${title}.`,
    topics: topics.length > 0 ? topics : [title],
    estimatedTime,
    includeFlowchart,
    isCustom: true,
  };
  const { chapter, chapters } = placeChapterAtNumber(store.chapters, draft, requestedNum);
  store.chapters = chapters;
  persistStore();
  res.status(201).json({ chapter, chapters: store.chapters });
});

app.put('/api/admin/chapters/:id', requireCredentialAdmin, (req, res) => {
  const idx = store.chapters.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lesson not found.' });
    return;
  }
  const existing = store.chapters[idx];
  const body = req.body || {};
  const nextTitle = body.title !== undefined ? String(body.title).trim() : existing.title;
  if (nextTitle.length < 2) {
    res.status(400).json({ error: 'Lesson title must be at least 2 characters.' });
    return;
  }
  const rawTopics =
    body.topics === undefined
      ? existing.topics
      : Array.isArray(body.topics)
      ? body.topics.map(String).filter(Boolean)
      : String(body.topics)
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
  const updated: Chapter = {
    ...existing,
    title: nextTitle,
    shortDescription:
      body.shortDescription !== undefined
        ? String(body.shortDescription).trim()
        : existing.shortDescription,
    estimatedTime:
      body.estimatedTime !== undefined
        ? String(body.estimatedTime).trim() || existing.estimatedTime
        : existing.estimatedTime,
    topics: rawTopics.length > 0 ? rawTopics.slice(0, 8) : existing.topics,
    includeFlowchart:
      typeof body.includeFlowchart === 'boolean' ? body.includeFlowchart : existing.includeFlowchart,
  };
  const requestedNum =
    body.number !== undefined && body.number !== '' ? Number(body.number) : existing.number;
  const { chapter: saved, chapters } = placeChapterAtNumber(store.chapters, updated, requestedNum);
  store.chapters = chapters;
  persistStore();
  res.json({ chapter: saved, chapters: store.chapters });
});

app.delete('/api/admin/chapters/:id', requireCredentialAdmin, (req, res) => {
  const idx = store.chapters.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lesson not found.' });
    return;
  }
  const assignedCount = store.questions.filter((q) => q.chapterId === req.params.id).length;
  if (assignedCount > 0) {
    res.status(400).json({
      error: `Cannot delete this lesson while it contains ${assignedCount} question${
        assignedCount === 1 ? '' : 's'
      }. Move or delete them first.`,
    });
    return;
  }
  store.chapters.splice(idx, 1);
  store.chapters = normalizeChapters(store.chapters).chapters;
  persistStore();
  res.json({ ok: true, chapters: store.chapters });
});

// Admin: Create / Update / Delete Questions
app.post('/api/admin/questions', requireCredentialAdmin, (req, res) => {
  const body = req.body || {};
  const shortTitle = String(body.shortTitle || '').trim();
  const prompt = String(body.prompt || '').trim();
  const chapterId = String(body.chapterId || 'simple-math').trim();
  if (!shortTitle || !prompt) {
    res.status(400).json({ error: 'Short title and question prompt are required.' });
    return;
  }
  const chapterCount = store.questions.filter((q) => q.chapterId === chapterId).length;
  const newQ: Question = {
    id: body.id && typeof body.id === 'string' ? body.id : `q-${crypto.randomUUID().slice(0, 8)}`,
    chapterId,
    order: chapterCount + 1,
    shortTitle,
    prompt,
    subtopic: body.subtopic ? String(body.subtopic) : undefined,
    difficulty: ['Easy', 'Medium', 'Hard'].includes(body.difficulty) ? body.difficulty : 'Easy',
    points: Number(body.points) > 0 ? Number(body.points) : 15,
    summary: String(body.summary || prompt.slice(0, 120)),
    hints: Array.isArray(body.hints)
      ? body.hints.map(String)
      : ['Break the problem into input, process, and output.'],
    lenses: {
      intuitive: String(body.lenses?.intuitive || 'Think through what goes in and what comes out.'),
      algorithmic: String(body.lenses?.algorithmic || '1. Read input\n2. Compute result\n3. Print output'),
      codeMemory: String(body.lenses?.codeMemory || 'Store inputs in clearly named variables.'),
    },
    sampleInputs: Array.isArray(body.sampleInputs) ? body.sampleInputs : [],
    sampleOutput: String(body.sampleOutput || ''),
    testCases: Array.isArray(body.testCases) ? body.testCases : [],
    starterPython: String(body.starterPython || '# Write your solution here\n'),
    solutionPython: String(body.solutionPython || '# Solution\n'),
    solutionC: String(body.solutionC || '// C solution\n'),
    flowchart:
      body.flowchart && Array.isArray(body.flowchart.nodes) && body.flowchart.nodes.length > 0
        ? body.flowchart
        : {
            nodes: [
              { id: 'n1', shape: 'start', label: 'Start', x: 240, y: 40 },
              { id: 'n2', shape: 'io', label: 'Read input', x: 240, y: 145 },
              { id: 'n3', shape: 'process', label: shortTitle.slice(0, 22), x: 240, y: 250 },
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
    source: body.source ? String(body.source) : 'Admin',
  };
  store.questions.push(newQ);
  persistStore();
  res.status(201).json({ question: newQ });
});

app.put('/api/admin/questions/:id', requireCredentialAdmin, (req, res) => {
  const idx = store.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  const existing = store.questions[idx];
  const body = req.body || {};
  const updated: Question = {
    ...existing,
    shortTitle: body.shortTitle !== undefined ? String(body.shortTitle).trim() : existing.shortTitle,
    prompt: body.prompt !== undefined ? String(body.prompt).trim() : existing.prompt,
    summary: body.summary !== undefined ? String(body.summary).trim() : existing.summary,
    chapterId: body.chapterId !== undefined ? String(body.chapterId) : existing.chapterId,
    difficulty: ['Easy', 'Medium', 'Hard'].includes(body.difficulty)
      ? body.difficulty
      : existing.difficulty,
    points: body.points !== undefined && Number(body.points) > 0 ? Number(body.points) : existing.points,
    hints: Array.isArray(body.hints) ? body.hints.map(String) : existing.hints,
    lenses: body.lenses
      ? {
          intuitive: String(body.lenses.intuitive ?? existing.lenses.intuitive),
          algorithmic: String(body.lenses.algorithmic ?? existing.lenses.algorithmic),
          codeMemory: String(body.lenses.codeMemory ?? existing.lenses.codeMemory),
        }
      : existing.lenses,
    sampleOutput: body.sampleOutput !== undefined ? String(body.sampleOutput) : existing.sampleOutput,
    starterPython: body.starterPython !== undefined ? String(body.starterPython) : existing.starterPython,
    solutionPython:
      body.solutionPython !== undefined ? String(body.solutionPython) : existing.solutionPython,
    solutionC: body.solutionC !== undefined ? String(body.solutionC) : existing.solutionC,
  };
  store.questions[idx] = updated;
  persistStore();
  res.json({ question: updated });
});

app.delete('/api/admin/questions/:id', requireCredentialAdmin, (req, res) => {
  const idx = store.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  store.questions.splice(idx, 1);
  persistStore();
  res.json({ ok: true });
});

// Admin: Student roster & chapter progress (works for both Credential Admin and Firebase Admin)
app.get('/api/admin/students', requireAnyAdmin, (_req, res) => {
  const students = store.accounts
    .filter((a) => a.role === 'student')
    .map((a) => ({
      id: a.id,
      name: a.name,
      rollNo: a.rollNo || '',
      solvedCount: a.solvedIds.length,
      solvedIds: a.solvedIds,
      completedTutorialSteps: Array.isArray(a.completedTutorialSteps)
        ? a.completedTutorialSteps
        : [],
      totalPoints: computePoints(a.solvedIds),
      lastActive: a.lastActive,
    }));
  res.json({ students });
});

// Admin: Extract questions from uploaded PDF via Gemini multimodal Interactions API
app.post('/api/admin/upload-pdf', requireAnyAdmin, async (req, res) => {
  const base64Data = String(req.body?.base64Data || '').trim();
  const targetChapterId = String(req.body?.targetChapterId || 'simple-math').trim();
  const chapterIds =
    Array.isArray(req.body?.chapterIds) && req.body.chapterIds.length > 0
      ? req.body.chapterIds.map(String)
      : store.chapters.map((c) => c.id);

  if (!base64Data) {
    res.status(400).json({ error: 'No PDF data received.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const interaction = await getAiClient().interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: cleanBase64,
        },
        {
          type: 'text',
          text: `Extract up to 12 programming / flowchart / problem-solving questions from this PDF document. For each question, produce a concise HackerRank-style shortTitle (3-5 words), full prompt, difficulty (Easy, Medium, or Hard), one-line summary, 2-3 hints, a 3-lens explanation (intuitive: ELI10 everyday analogy; algorithmic: step-by-step pseudocode; codeMemory: types/memory/edge cases), a clean runnable solutionPython, a solutionC snippet, and sampleOutput. Set chapterId to "${targetChapterId}" unless the question clearly belongs to one of: ${chapterIds.join(', ')}.`,
        },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              shortTitle: { type: 'string' },
              prompt: { type: 'string' },
              difficulty: { type: 'string' },
              chapterId: { type: 'string' },
              summary: { type: 'string' },
              hints: { type: 'array', items: { type: 'string' } },
              lenses: {
                type: 'object',
                properties: {
                  intuitive: { type: 'string' },
                  algorithmic: { type: 'string' },
                  codeMemory: { type: 'string' },
                },
                required: ['intuitive', 'algorithmic', 'codeMemory'],
              },
              solutionPython: { type: 'string' },
              solutionC: { type: 'string' },
              sampleOutput: { type: 'string' },
            },
            required: [
              'shortTitle',
              'prompt',
              'difficulty',
              'chapterId',
              'summary',
              'hints',
              'lenses',
              'solutionPython',
              'solutionC',
              'sampleOutput',
            ],
          },
        },
      },
    });

    const raw = (interaction.output_text || '[]').trim();
    const parsed = JSON.parse(raw);
    const extracted = Array.isArray(parsed)
      ? parsed.map((item) => ({
          shortTitle: String(item.shortTitle || 'Imported Question'),
          prompt: String(item.prompt || ''),
          difficulty: (['Easy', 'Medium', 'Hard'].includes(item.difficulty) ? item.difficulty : 'Medium') as
            | 'Easy'
            | 'Medium'
            | 'Hard',
          chapterId: String(item.chapterId || targetChapterId),
          summary: String(item.summary || ''),
          hints: Array.isArray(item.hints) ? item.hints.map(String) : [],
          lenses: {
            intuitive: String(item.lenses?.intuitive || ''),
            algorithmic: String(item.lenses?.algorithmic || ''),
            codeMemory: String(item.lenses?.codeMemory || ''),
          },
          solutionPython: String(item.solutionPython || ''),
          solutionC: String(item.solutionC || ''),
          sampleOutput: String(item.sampleOutput || ''),
          selected: true,
        }))
      : [];

    res.json({ extracted });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: `Could not extract questions from PDF: ${message}` });
  }
});

// AI Tutor Assistant — routed strictly server-side through Cloudflare Workers AI
type WorkerTutorMode = 'explain' | 'dryrun' | 'analogy' | 'hint';

const TUTOR_DEFAULT_QUESTIONS: Record<string, string> = {
  explain: 'Explain this problem clearly and concisely.',
  dryrun: 'Walk through a step-by-step dry run with small concrete values showing variable states.',
  analogy: 'Give a simple real-world analogy for this problem and its variables.',
  hint: 'Give one helpful guiding hint without revealing the full solution.',
  eli10: 'Explain this concept simply like I am 10 years old, using everyday words and zero jargon.',
  traps: 'List the top 3 common beginner mistakes or edge cases for this problem.',
  chat: 'Help me understand this programming problem.',
};

const TUTOR_WORKER_MODE_MAP: Record<string, WorkerTutorMode> = {
  explain: 'explain',
  dryrun: 'dryrun',
  analogy: 'analogy',
  hint: 'hint',
  eli10: 'analogy',
  traps: 'explain',
  chat: 'explain',
};

const TUTOR_LENS_GUIDE: Record<string, string> = {
  number: 'Number Lens (digits, place values, math operations, iteration trace table)',
  story: 'Story Lens (vivid everyday analogies like queues, coins, containers, or checkpoints)',
  science: 'Science Lens (physics, biology, or chemistry analogies like circuits, switches, or transfers)',
  intuitive: 'Story / Intuitive Lens (everyday analogies, zero jargon)',
  algorithmic: 'Algorithmic Lens (numbered pseudocode steps and dry-run tracing)',
  codeMemory: 'Code & Memory Lens (C data types, stack memory, and edge cases)',
};

const MAX_TUTOR_HISTORY = 8;
const MAX_MESSAGE_CHARS = 2000;
const MAX_CODE_CHARS = 6000;

function extractCandidatePartsText(candidates: unknown): string {
  if (!Array.isArray(candidates) || !candidates[0] || typeof candidates[0] !== 'object') {
    return '';
  }
  const first = candidates[0] as Record<string, unknown>;
  const content = first.content && typeof first.content === 'object'
    ? (first.content as Record<string, unknown>)
    : null;
  const parts = content && Array.isArray(content.parts) ? content.parts : [];
  return parts
    .filter(
      (p): p is { text: string; thought?: boolean } =>
        Boolean(p) &&
        typeof p === 'object' &&
        (p as { thought?: unknown }).thought !== true &&
        typeof (p as { text?: unknown }).text === 'string'
    )
    .map((p) => p.text)
    .join('')
    .trim();
}

function extractFinishReason(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const c0 = Array.isArray(obj.candidates) && obj.candidates[0] && typeof obj.candidates[0] === 'object'
    ? (obj.candidates[0] as Record<string, unknown>)
    : null;
  if (c0 && typeof c0.finishReason === 'string') return c0.finishReason;
  const ch0 = Array.isArray(obj.choices) && obj.choices[0] && typeof obj.choices[0] === 'object'
    ? (obj.choices[0] as Record<string, unknown>)
    : null;
  if (ch0 && typeof ch0.finish_reason === 'string') return ch0.finish_reason;
  const resObj = obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  if (resObj) return extractFinishReason(resObj);
  if (typeof obj.finishReason === 'string') return obj.finishReason;
  return null;
}

function extractWorkerReply(payload: unknown): string | null {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (!payload || typeof payload !== 'object') return null;

  const obj = payload as Record<string, unknown>;
  const resObj = obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;

  const candidates: unknown[] = [
    obj.answer,
    obj.reply,
    extractCandidatePartsText(obj.candidates),
    resObj ? extractCandidatePartsText(resObj.candidates) : '',
    Array.isArray(obj.choices) && obj.choices[0] && typeof obj.choices[0] === 'object'
      ? ((obj.choices[0] as Record<string, unknown>).message as Record<string, unknown> | undefined)
          ?.content
      : undefined,
    resObj &&
    Array.isArray(resObj.choices) &&
    resObj.choices[0] &&
    typeof resObj.choices[0] === 'object'
      ? ((resObj.choices[0] as Record<string, unknown>).message as Record<string, unknown> | undefined)
          ?.content
      : undefined,
    obj.response,
    resObj?.response,
    resObj?.reply,
    obj.output,
    obj.text,
    obj.message,
    obj.data && typeof obj.data === 'object'
      ? (obj.data as Record<string, unknown>).response
      : undefined,
  ];

  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

function classifyWorkerError(
  status: number,
  rawMessage: string,
  details = ''
): { status: number; message: string } {
  const combined = `${rawMessage} ${details}`.toLowerCase();
  if (
    combined.includes('2021') ||
    combined.includes('unified billing credits') ||
    combined.includes('insufficient credits') ||
    combined.includes('billing credits')
  ) {
    return {
      status: 402,
      message:
        'Cloudflare AI Gateway reports insufficient unified billing credits for this provider model. Add credits in the Cloudflare AI Gateway dashboard or switch the Worker to a native @cf/* Workers AI model.',
    };
  }
  if (
    status === 429 ||
    combined.includes('quota') ||
    combined.includes('rate limit') ||
    combined.includes('neurons') ||
    combined.includes('limit exceeded') ||
    combined.includes('exhausted')
  ) {
    return {
      status: 429,
      message:
        'The AI Tutor usage limit or quota has been reached. Please try again later.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: details || rawMessage || 'Invalid request sent to the AI Tutor.',
    };
  }
  if (status === 503 || status === 502 || status === 504) {
    return {
      status,
      message: rawMessage || details || 'The AI Tutor is temporarily unavailable. Please try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: rawMessage || details || 'Unable to reach the AI Tutor right now. Please try again.',
  };
}

async function callCloudflareWorker(
  workerUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: unknown; rawText: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), WORKER_TIMEOUT_MS);
  try {
    const response = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const rawText = await response.text();
    let data: unknown = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data, rawText };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handleTutorRequest(req: Request, res: Response) {
  // For cookie-authenticated POST calls without a Bearer header, verify same-origin host
  if (!req.headers.authorization && req.headers.origin) {
    try {
      const originHost = new URL(String(req.headers.origin)).host;
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
      if (expectedHost && originHost !== expectedHost) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  let workerUrl: string;
  try {
    workerUrl = getCloudflareWorkerUrl();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'AI Tutor endpoint configuration is invalid.',
    });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rawMode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'chat';
  const normalizedMode = Object.prototype.hasOwnProperty.call(TUTOR_WORKER_MODE_MAP, rawMode)
    ? rawMode
    : 'chat';
  const workerMode: WorkerTutorMode = TUTOR_WORKER_MODE_MAP[normalizedMode];

  const message =
    typeof body.message === 'string' ? body.message.trim().slice(0, MAX_MESSAGE_CHARS) : '';
  const questionTitle =
    typeof body.questionTitle === 'string' ? body.questionTitle.trim().slice(0, 160) : '';
  const questionPrompt =
    typeof body.questionPrompt === 'string' ? body.questionPrompt.trim().slice(0, 1500) : '';
  const activeLens =
    typeof body.activeLens === 'string' ? body.activeLens.trim().slice(0, 40) : '';
  const userCode =
    typeof body.userCode === 'string' ? body.userCode.slice(0, MAX_CODE_CHARS) : '';

  const rawHistory: unknown[] = Array.isArray(body.messages)
    ? body.messages
    : Array.isArray(body.history)
    ? body.history
    : [];
  const sanitizedHistory: { role: 'user' | 'assistant'; content: string }[] = rawHistory
    .filter((item): item is { role: 'user' | 'assistant'; content?: string; text?: string } => {
      if (!item || typeof item !== 'object') return false;
      const role = (item as { role?: unknown }).role;
      if (role !== 'user' && role !== 'assistant') return false;
      const txt =
        typeof (item as { content?: unknown }).content === 'string'
          ? (item as { content: string }).content
          : typeof (item as { text?: unknown }).text === 'string'
          ? (item as { text: string }).text
          : '';
      return txt.trim().length > 0;
    })
    .slice(-MAX_TUTOR_HISTORY)
    .map((item) => ({
      role: item.role,
      content: (typeof item.content === 'string' ? item.content : item.text || '')
        .trim()
        .slice(0, MAX_MESSAGE_CHARS),
    }));

  const contextLines = [
    questionTitle ? `Current Problem: ${questionTitle}` : '',
    questionPrompt ? `Problem Statement: ${questionPrompt}` : '',
    activeLens ? `Active Study Lens: ${TUTOR_LENS_GUIDE[activeLens] || activeLens}` : '',
    userCode.trim() ? `Student Code:\n\`\`\`\n${userCode}\n\`\`\`` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const modeTaskPrefix =
    normalizedMode === 'eli10'
      ? TUTOR_DEFAULT_QUESTIONS.eli10
      : normalizedMode === 'traps'
      ? TUTOR_DEFAULT_QUESTIONS.traps
      : '';

  const currentQuestion = [
    modeTaskPrefix,
    message ||
      (typeof body.question === 'string' ? body.question.trim().slice(0, MAX_MESSAGE_CHARS) : '') ||
      (!modeTaskPrefix ? TUTOR_DEFAULT_QUESTIONS[normalizedMode] : ''),
  ]
    .filter(Boolean)
    .join('\n');

  const composedQuestion = [
    contextLines ? `[Study Context]\n${contextLines}` : '',
    currentQuestion,
  ]
    .filter(Boolean)
    .join('\n\n');

  const workerPayload = {
    question: composedQuestion,
    mode: workerMode,
    messages: sanitizedHistory,
  };

  const startedAt = Date.now();
  try {
    let result;
    try {
      result = await callCloudflareWorker(workerUrl, workerPayload);
    } catch (networkErr) {
      // One short retry only for transient network disconnects (not timeouts or HTTP 503 JSON)
      if (networkErr instanceof Error && networkErr.name === 'AbortError') {
        throw networkErr;
      }
      console.warn('[AI Tutor] Network error reaching Cloudflare Worker, retrying once:', {
        mode: workerMode,
        error: networkErr instanceof Error ? networkErr.message : String(networkErr),
      });
      await new Promise((r) => setTimeout(r, 350));
      result = await callCloudflareWorker(workerUrl, workerPayload);
    }

    const elapsedMs = Date.now() - startedAt;
    const parsedObj =
      result.data && typeof result.data === 'object'
        ? (result.data as Record<string, unknown>)
        : null;
    const responseKeys = parsedObj ? Object.keys(parsedObj).slice(0, 12) : [];
    const finishReason = extractFinishReason(result.data);
    const responseModel =
      parsedObj && typeof parsedObj.model === 'string'
        ? parsedObj.model
        : CLOUDFLARE_AI_MODEL;

    if (!result.ok || parsedObj?.success === false) {
      const workerErr =
        parsedObj && typeof parsedObj.error === 'string' ? parsedObj.error.trim() : '';
      const workerDetails =
        parsedObj && typeof parsedObj.details === 'string' ? parsedObj.details.trim() : '';
      const mapped = classifyWorkerError(result.status, workerErr, workerDetails);
      console.error('[AI Tutor] Cloudflare Worker error response:', {
        modelId: responseModel,
        mode: workerMode,
        priorMessages: sanitizedHistory.length,
        status: result.status,
        elapsedMs,
        responseStructure: responseKeys,
        finishReason,
        extracted: false,
        error: workerErr || 'Non-OK response without error message',
        ...(workerDetails ? { details: workerDetails } : {}),
      });
      res.status(mapped.status).json({ error: mapped.message });
      return;
    }

    const reply = extractWorkerReply(result.data);
    if (!reply) {
      console.error('[AI Tutor] Cloudflare Worker returned empty or unrecognized payload:', {
        modelId: responseModel,
        mode: workerMode,
        priorMessages: sanitizedHistory.length,
        status: result.status,
        elapsedMs,
        responseStructure: responseKeys,
        finishReason,
        extracted: false,
        isJson: parsedObj !== null,
      });
      res.status(502).json({
        error: 'The AI Tutor returned an unexpected or empty response. Please try again.',
      });
      return;
    }

    console.info('[AI Tutor] Cloudflare Worker reply extracted:', {
      modelId: responseModel,
      mode: workerMode,
      priorMessages: sanitizedHistory.length,
      status: result.status,
      elapsedMs,
      responseStructure: responseKeys,
      finishReason,
      extracted: true,
      replyLength: reply.length,
    });

    res.json({
      success: true,
      reply,
      answer: reply,
      provider: 'cloudflare',
      mode: parsedObj && typeof parsedObj.mode === 'string' ? parsedObj.mode : workerMode,
      model: responseModel,
    });
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    if (err instanceof Error && err.name === 'AbortError') {
      console.error('[AI Tutor] Cloudflare Worker request timed out:', {
        modelId: CLOUDFLARE_AI_MODEL,
        mode: workerMode,
        priorMessages: sanitizedHistory.length,
        elapsedMs,
        extracted: false,
      });
      res.status(504).json({
        error: 'The AI Tutor request timed out. Please try again.',
      });
      return;
    }
    console.error('[AI Tutor] Failed to reach Cloudflare Worker:', {
      modelId: CLOUDFLARE_AI_MODEL,
      mode: workerMode,
      priorMessages: sanitizedHistory.length,
      elapsedMs,
      extracted: false,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(502).json({
      error: 'Could not connect to the AI Tutor service. Please check your connection and try again.',
    });
  }
}

app.post('/api/ai/tutor', requireAnyAuth, handleTutorRequest);
app.post('/api/tutor', requireAnyAuth, handleTutorRequest);

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LogicLens server listening on http://localhost:${PORT}`);
  });
}

startServer();
