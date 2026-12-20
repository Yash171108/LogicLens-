import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { CHAPTERS, FLOWCHART_DEFAULT_IDS } from './src/data/chapters.ts';
import { SEED_QUESTIONS } from './src/data/questions.ts';
import { GETTING_STARTED_QUESTIONS } from './src/data/questionsGettingStarted.ts';
import type { AuthUser, Chapter, FlowchartGraph, Question } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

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
        savedCode: {},
        savedFlowcharts: {},
        lastActive: new Date().toISOString(),
      },
    ],
    chapters: CHAPTERS.map((c) => ({ ...c, includeFlowchart: c.includeFlowchart ?? FLOWCHART_DEFAULT_IDS.has(c.id) })),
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
    const accounts = parsed.accounts.map((a) => ({
      ...a,
      bookmarkedIds: Array.isArray(a.bookmarkedIds) ? a.bookmarkedIds : [],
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

    // Ensure Getting Started is always present as Chapter 1 when migrating older stores
    let questions = parsed.questions;
    if (!chapters.some((c) => c.id === 'getting-started')) {
      const gsChapter = CHAPTERS.find((c) => c.id === 'getting-started')!;
      chapters = [
        { ...gsChapter },
        ...chapters.map((c, idx) => ({ ...c, number: idx + 2 })),
      ];
    }
    const existingIds = new Set(questions.map((q) => q.id));
    const missingGs = GETTING_STARTED_QUESTIONS.filter((q) => !existingIds.has(q.id));
    if (missingGs.length > 0) {
      questions = [...missingGs, ...questions];
    }

    return { accounts, chapters, questions };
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
    name: acc.name,
    rollNo: acc.rollNo,
    email: acc.email,
    solvedIds: acc.solvedIds,
    bookmarkedIds: Array.isArray(acc.bookmarkedIds) ? acc.bookmarkedIds : [],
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

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const account = getAuthenticatedAccount(req);
  if (!account) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  (req as Request & { account?: StoredAccount }).account = account;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const account = getAuthenticatedAccount(req);
  if (!account || account.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  (req as Request & { account?: StoredAccount }).account = account;
  next();
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '14mb' }));

// Bootstrap catalog + optional active user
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
    res.status(401).json({ error: mode === 'student' ? 'Invalid roll number or password.' : 'Invalid admin credentials.' });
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

// Register new student account
app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const rollNo = String(req.body?.rollNo || '').trim().toUpperCase();
  const password = String(req.body?.password || '');

  if (name.length < 2 || rollNo.length < 3 || password.length < 4) {
    res.status(400).json({ error: 'Enter a valid name, roll number (min 3 chars), and password (min 4 chars).' });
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

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('ll_session', { sameSite: 'none', secure: true });
  res.json({ ok: true });
});

// Save student progress (solved state, draft code, flowchart)
app.post('/api/progress', requireAuth, (req, res) => {
  const account = (req as Request & { account: StoredAccount }).account;
  const questionId = String(req.body?.questionId || '');
  if (!questionId) {
    res.status(400).json({ error: 'Missing questionId.' });
    return;
  }

  if (req.body?.solved && !account.solvedIds.includes(questionId)) {
    account.solvedIds.push(questionId);
  }
  if (typeof req.body?.bookmark === 'boolean') {
    if (!Array.isArray(account.bookmarkedIds)) account.bookmarkedIds = [];
    if (req.body.bookmark) {
      if (!account.bookmarkedIds.includes(questionId)) account.bookmarkedIds.push(questionId);
    } else {
      account.bookmarkedIds = account.bookmarkedIds.filter((id) => id !== questionId);
    }
  }
  if (typeof req.body?.code === 'string') {
    account.savedCode[questionId] = req.body.code.slice(0, 20000);
  }
  if (req.body?.flowchart && Array.isArray(req.body.flowchart.nodes) && Array.isArray(req.body.flowchart.edges)) {
    account.savedFlowcharts[questionId] = req.body.flowchart;
  }
  account.lastActive = new Date().toISOString();
  persistStore();

  res.json({ user: toPublicUser(account) });
});

// Admin: Create lesson / chapter
app.post('/api/admin/chapters', requireAdmin, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const shortDescription = String(body.shortDescription || '').trim();
  const estimatedTime = String(body.estimatedTime || '45 min').trim() || '45 min';
  const includeFlowchart = Boolean(body.includeFlowchart);
  const rawTopics = Array.isArray(body.topics)
    ? body.topics.map(String)
    : String(body.topics || '')
        .split(',')
        .map((t) => t.trim());
  const topics = rawTopics.filter(Boolean).slice(0, 8);

  if (title.length < 2) {
    res.status(400).json({ error: 'Lesson title must be at least 2 characters.' });
    return;
  }

  const baseSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'lesson';
  let id = baseSlug;
  let suffix = 2;
  while (store.chapters.some((c) => c.id === id)) {
    id = `${baseSlug}-${suffix++}`;
  }

  const maxNumber = store.chapters.reduce((m, c) => Math.max(m, c.number), 0);
  const chapter: Chapter = {
    id,
    number: maxNumber + 1,
    title,
    shortDescription: shortDescription || `Practice problems and walkthroughs for ${title}.`,
    topics: topics.length > 0 ? topics : [title],
    estimatedTime,
    includeFlowchart,
    isCustom: true,
  };

  store.chapters.push(chapter);
  persistStore();
  res.status(201).json({ chapter });
});

// Admin: Edit lesson / chapter
app.put('/api/admin/chapters/:id', requireAdmin, (req, res) => {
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
      body.shortDescription !== undefined ? String(body.shortDescription).trim() : existing.shortDescription,
    estimatedTime:
      body.estimatedTime !== undefined ? String(body.estimatedTime).trim() || existing.estimatedTime : existing.estimatedTime,
    topics: rawTopics.length > 0 ? rawTopics.slice(0, 8) : existing.topics,
    includeFlowchart:
      typeof body.includeFlowchart === 'boolean' ? body.includeFlowchart : existing.includeFlowchart,
  };

  store.chapters[idx] = updated;
  persistStore();
  res.json({ chapter: updated });
});

// Admin: Delete lesson / chapter
app.delete('/api/admin/chapters/:id', requireAdmin, (req, res) => {
  const idx = store.chapters.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lesson not found.' });
    return;
  }
  const assignedCount = store.questions.filter((q) => q.chapterId === req.params.id).length;
  if (assignedCount > 0) {
    res.status(400).json({
      error: `Cannot delete this lesson while it contains ${assignedCount} question${assignedCount === 1 ? '' : 's'}. Move or delete them first.`,
    });
    return;
  }
  store.chapters.splice(idx, 1);
  persistStore();
  res.json({ ok: true });
});

// Admin: Create question
app.post('/api/admin/questions', requireAdmin, (req, res) => {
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
    hints: Array.isArray(body.hints) ? body.hints.map(String) : ['Break the problem into input, process, and output.'],
    lenses: {
      intuitive: String(body.lenses?.intuitive || 'Think through what goes in and what comes out.'),
      algorithmic: String(body.lenses?.algorithmic || '1. Read input\n2. Compute result\n3. Print output'),
      codeMemory: String(body.lenses?.codeMemory || 'Store inputs in clearly named variables before transforming them.'),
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

// Admin: Edit question
app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
  const id = req.params.id;
  const idx = store.questions.findIndex((q) => q.id === id);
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
    difficulty: ['Easy', 'Medium', 'Hard'].includes(body.difficulty) ? body.difficulty : existing.difficulty,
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
    solutionPython: body.solutionPython !== undefined ? String(body.solutionPython) : existing.solutionPython,
    solutionC: body.solutionC !== undefined ? String(body.solutionC) : existing.solutionC,
  };
  store.questions[idx] = updated;
  persistStore();
  res.json({ question: updated });
});

// Admin: Delete question
app.delete('/api/admin/questions/:id', requireAdmin, (req, res) => {
  const idx = store.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  store.questions.splice(idx, 1);
  persistStore();
  res.json({ ok: true });
});

// Admin: Student roster & progress
app.get('/api/admin/students', requireAdmin, (_req, res) => {
  const students = store.accounts
    .filter((a) => a.role === 'student')
    .map((a) => ({
      id: a.id,
      name: a.name,
      rollNo: a.rollNo || '',
      solvedCount: a.solvedIds.length,
      totalPoints: computePoints(a.solvedIds),
      lastActive: a.lastActive,
    }));
  res.json({ students });
});

// Admin: Extract questions from uploaded PDF via Gemini multimodal Interactions API
app.post('/api/admin/upload-pdf', requireAdmin, async (req, res) => {
  const base64Data = String(req.body?.base64Data || '').trim();
  const targetChapterId = String(req.body?.targetChapterId || 'simple-math').trim();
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
          text: `Extract up to 12 programming / flowchart / problem-solving questions from this PDF document. For each question, produce a concise HackerRank-style shortTitle (3-5 words), full prompt, difficulty (Easy, Medium, or Hard), one-line summary, 2-3 hints, a 3-lens explanation (intuitive: ELI10 everyday analogy; algorithmic: step-by-step pseudocode; codeMemory: types/memory/edge cases), a clean runnable solutionPython, a solutionC snippet, and sampleOutput. Set chapterId to "${targetChapterId}" unless the question clearly belongs to one of: ${store.chapters.map((c) => c.id).join(', ')}.`,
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
            required: ['shortTitle', 'prompt', 'difficulty', 'chapterId', 'summary', 'hints', 'lenses', 'solutionPython', 'solutionC', 'sampleOutput'],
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
          difficulty: (['Easy', 'Medium', 'Hard'].includes(item.difficulty) ? item.difficulty : 'Medium') as 'Easy' | 'Medium' | 'Hard',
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

// AI Tutor Assistant ("Explain like I'm 10", analogy, dry-run, traps, hint, chat)
app.post('/api/ai/tutor', requireAuth, async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { mode = 'chat', message = '', questionTitle = '', questionPrompt = '', activeLens = '', userCode = '', history = [] } = req.body || {};

  const modeInstructions: Record<string, string> = {
    eli10: 'Explain this concept like I am 10 years old! Use super clear everyday words, a fun short analogy (apples, boxes, doors, games), and zero heavy jargon.',
    analogy: 'Give a crisp real-world analogy mapping every variable/step of this problem to physical objects.',
    dryrun: 'Walk through a short concrete dry run with small numbers showing how variables change step-by-step in a neat mini table.',
    traps: 'List the top 3 sneaky beginner mistakes or edge cases (like integer division, missing braces, off-by-one, or = vs ==) for this question.',
    hint: 'Give only ONE helpful guiding hint so the student can solve it themselves without spoiling the full solution.',
    chat: 'Answer the student’s question clearly, warmly, and concisely.',
  };

  const lensGuide: Record<string, string> = {
    number: 'Number Lens (focus on digits, place values, math operations, and iteration trace table)',
    story: 'Story Lens (focus on vivid everyday analogies like elevator queues, coins, juice glasses, or checkpoints)',
    science: 'Science Lens (focus on biology, physics, or chemistry analogies like DNA strands, voltage switches, or beaker transfers)',
    intuitive: 'Story / Intuitive Lens (focus on everyday analogies and zero jargon)',
    algorithmic: 'Algorithmic Lens (focus on numbered pseudocode steps and dry-run tracing)',
    codeMemory: 'Code & Memory Lens (focus on C data types, stack memory, and pitfalls)',
  };

  const contextBlock = [
    questionTitle ? `Current Problem: ${questionTitle}` : '',
    questionPrompt ? `Problem Statement: ${questionPrompt}` : '',
    activeLens ? `Active Study Lens: ${lensGuide[activeLens] || activeLens}` : '',
    userCode ? `Student Code:\n${String(userCode).slice(0, 1200)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const priorTranscript = Array.isArray(history)
    ? history
        .slice(-6)
        .map((h: { role: string; text: string }) => `${h.role === 'user' ? 'Student' : 'Tutor'}: ${h.text}`)
        .join('\n')
    : '';

  const userPrompt = `${contextBlock ? contextBlock + '\n\n' : ''}${priorTranscript ? priorTranscript + '\n\n' : ''}Task: ${modeInstructions[mode] || modeInstructions.chat}${message ? `\nStudent asks: ${message}` : ''}`;

  try {
    const interaction = await getAiClient().interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a friendly, clear programming tutor inside LogicLens. Keep explanations short, structured, and encouraging (under 220 words unless asked for more). Use plain text with clean line breaks and bullet points. Never mention internal tools or external visualizer brand names.',
      input: userPrompt,
      store: false,
      generation_config: { thinking_level: 'low' },
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Empty response received from tutor model.' });
      return;
    }
    res.json({ reply });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Mount Vite dev middleware in development or static dist in production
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
