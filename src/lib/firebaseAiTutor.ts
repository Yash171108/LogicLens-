import { api } from './api';

export type TutorMode = 'explain' | 'dryrun' | 'analogy' | 'hint' | 'eli10' | 'traps' | 'chat';

export interface TutorRequest {
  mode: TutorMode;
  message: string;
  questionTitle?: string;
  questionPrompt?: string;
  activeLens?: string;
  userCode?: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
}

/**
 * AI Tutor entrypoint:
 * Routes every request strictly through the authenticated server-side
 * `/api/ai/tutor` endpoint, which forwards to the Cloudflare Workers AI backend.
 */
export async function askAiTutor(req: TutorRequest): Promise<string> {
  const res = await api.askTutor(req);
  const text =
    typeof res.answer === 'string' && res.answer.trim()
      ? res.answer.trim()
      : typeof res.reply === 'string' && res.reply.trim()
      ? res.reply.trim()
      : '';
  if (!text) {
    throw new Error('The AI Tutor returned an empty response. Please try again.');
  }
  return text;
}
