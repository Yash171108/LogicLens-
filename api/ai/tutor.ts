import crypto from 'crypto';

const FIREBASE_PROJECT_ID = 'gen-lang-client-0786961639';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_CLOUDFLARE_WORKER_URL = 'https://logiclens-ai.26l274.workers.dev/';
const CLOUDFLARE_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const WORKER_TIMEOUT_MS = 25000;
const MAX_TUTOR_HISTORY = 8;
const MAX_MESSAGE_CHARS = 2000;
const MAX_CODE_CHARS = 6000;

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

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => {
    json: (body: unknown) => void;
    end: () => void;
  };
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

async function verifyFirebaseIdToken(token: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return false;

    const certs = await fetchGoogleCerts();
    const certPem = certs[header.kid];
    if (!certPem) return false;

    const signedData = Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8');
    const signature = Buffer.from(sigB64, 'base64url');
    if (!crypto.verify('RSA-SHA256', signedData, certPem, signature)) return false;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return false;
    if (payload.aud !== FIREBASE_PROJECT_ID) return false;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) return false;
    return true;
  } catch {
    return false;
  }
}

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  const val = headers?.[key] ?? headers?.[key.toLowerCase()];
  return Array.isArray(val) ? val[0] || '' : val || '';
}

function getCloudflareWorkerUrl(): string {
  const configured = (process.env.CLOUDFLARE_AI_WORKER_URL || DEFAULT_CLOUDFLARE_WORKER_URL).trim();
  const parsed = new URL(configured);
  if (parsed.protocol !== 'https:') {
    throw new Error('Cloudflare Worker URL must use https://');
  }
  return parsed.toString();
}

function extractCandidatePartsText(candidates: unknown): string {
  if (!Array.isArray(candidates) || !candidates[0] || typeof candidates[0] !== 'object') {
    return '';
  }
  const first = candidates[0] as Record<string, unknown>;
  const content =
    first.content && typeof first.content === 'object'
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
      ? ((obj.choices[0] as Record<string, unknown>).message as Record<string, unknown> | undefined)?.content
      : undefined,
    resObj && Array.isArray(resObj.choices) && resObj.choices[0] && typeof resObj.choices[0] === 'object'
      ? ((resObj.choices[0] as Record<string, unknown>).message as Record<string, unknown> | undefined)?.content
      : undefined,
    obj.response,
    resObj?.response,
    resObj?.reply,
    obj.output,
    obj.text,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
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
      message: 'The AI Tutor usage limit or quota has been reached. Please try again later.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: details || rawMessage || 'Invalid request sent to the AI Tutor.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: rawMessage || details || 'The AI Tutor is temporarily unavailable. Please try again.',
  };
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const authHeader = getHeader(req.headers, 'authorization');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to use the AI Tutor.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  const valid = await verifyFirebaseIdToken(idToken);
  if (!valid) {
    res.status(401).json({ error: 'Your sign-in session expired. Please sign in again.' });
    return;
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

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), WORKER_TIMEOUT_MS);

  try {
    const response = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        question: composedQuestion,
        mode: workerMode,
        messages: sanitizedHistory,
      }),
      signal: controller.signal,
    });
    const rawText = await response.text();
    let parsedObj: Record<string, unknown> | null = null;
    try {
      const parsed = rawText ? JSON.parse(rawText) : null;
      if (parsed && typeof parsed === 'object') parsedObj = parsed as Record<string, unknown>;
    } catch {
      parsedObj = null;
    }

    if (!response.ok || parsedObj?.success === false) {
      const workerErr =
        parsedObj && typeof parsedObj.error === 'string' ? parsedObj.error.trim() : '';
      const workerDetails =
        parsedObj && typeof parsedObj.details === 'string' ? parsedObj.details.trim() : '';
      const mapped = classifyWorkerError(response.status, workerErr, workerDetails);
      res.status(mapped.status).json({ error: mapped.message });
      return;
    }

    const reply = extractWorkerReply(parsedObj ?? rawText);
    if (!reply) {
      res.status(502).json({
        error: 'The AI Tutor returned an unexpected or empty response. Please try again.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      reply,
      answer: reply,
      provider: 'cloudflare',
      mode: parsedObj && typeof parsedObj.mode === 'string' ? parsedObj.mode : workerMode,
      model: parsedObj && typeof parsedObj.model === 'string' ? parsedObj.model : CLOUDFLARE_AI_MODEL,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      res.status(504).json({ error: 'The AI Tutor request timed out. Please try again.' });
      return;
    }
    res.status(502).json({
      error: 'Could not connect to the AI Tutor service. Please check your connection and try again.',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
