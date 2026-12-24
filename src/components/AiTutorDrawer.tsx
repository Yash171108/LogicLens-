import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Lightbulb, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { askAiTutor, type TutorMode } from '../lib/firebaseAiTutor';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface AiTutorDrawerProps {
  open: boolean;
  onClose: () => void;
  questionTitle?: string;
  questionPrompt?: string;
  activeLens?: string;
  userCode?: string;
  initialPreset?: 'eli10' | 'chat';
}

type QuickModeId = 'explain' | 'dryrun' | 'analogy' | 'hint';

const QUICK_MODES: { id: QuickModeId; label: string; userLabel: string }[] = [
  { id: 'explain', label: 'Explain', userLabel: 'Explain this clearly' },
  { id: 'dryrun', label: 'Dry Run Code', userLabel: 'Walk through a dry run with variable states' },
  { id: 'analogy', label: 'Real-World Analogy', userLabel: 'Give me a real-world analogy' },
  { id: 'hint', label: 'Hint / Step-by-Step', userLabel: 'Give me a step-by-step hint without spoiling it' },
];

const MAX_HISTORY_MESSAGES = 8;

const LENS_LABELS: Record<string, string> = {
  number: 'Number Lens',
  story: 'Story Lens',
  science: 'Science Lens',
  intuitive: 'Intuitive Lens',
  algorithmic: 'Algorithmic Lens',
  codeMemory: 'Code & Memory Lens',
};

// Session-scoped conversation cache keyed by problem title so students keep context while switching views
const threadCache = new Map<string, Message[]>();

export function AiTutorDrawer({
  open,
  onClose,
  questionTitle,
  questionPrompt,
  activeLens,
  userCode,
  initialPreset,
}: AiTutorDrawerProps) {
  const threadKey = questionTitle || '__general__';
  const [messages, setMessages] = useState<Message[]>(() => threadCache.get(threadKey) || []);
  const [input, setInput] = useState('');
  const [selectedMode, setSelectedMode] = useState<QuickModeId | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastRequest, setLastRequest] = useState<{
    mode: TutorMode;
    promptText: string;
    baseHistory: Message[];
  } | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const triggeredPresetKeyRef = useRef<string | null>(null);
  const loadingRef = useRef(false);

  // Switch conversation cleanly when changing problem context
  useEffect(() => {
    setMessages(threadCache.get(threadKey) || []);
    setError('');
    setLastRequest(null);
    setSelectedMode(null);
  }, [threadKey]);

  useEffect(() => {
    threadCache.set(threadKey, messages);
  }, [threadKey, messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Close drawer cleanly on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const ask = async (
    mode: TutorMode,
    promptText: string,
    overrideBaseHistory?: Message[]
  ) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setError('');
    setLoading(true);

    const labelMap: Record<string, string> = {
      explain: 'Explain this clearly',
      dryrun: 'Walk through a dry run with variable states',
      analogy: 'Give me a real-world analogy',
      hint: 'Give me a step-by-step hint without spoiling it',
      eli10: "Explain like I'm 10",
      traps: 'What are the common traps?',
    };

    const userDisplay = promptText.trim() || labelMap[mode] || 'Help me understand this';
    const currentThread = overrideBaseHistory ?? (threadCache.get(threadKey) || []);
    const nextMessages: Message[] = [...currentThread, { role: 'user', text: userDisplay }];

    setLastRequest({ mode, promptText, baseHistory: currentThread });
    setMessages(nextMessages);
    threadCache.set(threadKey, nextMessages);

    try {
      const reply = await askAiTutor({
        mode,
        message: promptText.trim(),
        questionTitle,
        questionPrompt,
        activeLens,
        userCode,
        history: currentThread.slice(-MAX_HISTORY_MESSAGES),
      });
      const completed: Message[] = [...nextMessages, { role: 'assistant', text: reply }];
      setMessages(completed);
      threadCache.set(threadKey, completed);
      setLastRequest(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tutor right now.');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialPreset === 'eli10') {
      const presetKey = `${threadKey}:eli10`;
      if (triggeredPresetKeyRef.current !== presetKey) {
        triggeredPresetKeyRef.current = presetKey;
        void ask('eli10', '', threadCache.get(threadKey) || []);
      }
    }
    if (!open) {
      triggeredPresetKeyRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPreset, threadKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    const modeToUse: TutorMode = selectedMode ?? 'chat';
    setInput('');
    setSelectedMode(null);
    void ask(modeToUse, trimmed);
  };

  const handleQuickAction = (mode: QuickModeId) => {
    if (loading) return;
    const trimmed = input.trim();
    if (trimmed) {
      setInput('');
      setSelectedMode(null);
      void ask(mode, trimmed);
      return;
    }
    setSelectedMode(mode);
    void ask(mode, '');
  };

  const handleCopy = async (idx: number, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedIdx(idx);
        window.setTimeout(() => setCopiedIdx(null), 1500);
      }
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handleClear = () => {
    setMessages([]);
    threadCache.delete(threadKey);
    setError('');
    setLastRequest(null);
    setSelectedMode(null);
  };

  if (!open) return null;

  const lensLabel = activeLens ? LENS_LABELS[activeLens] || activeLens : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end bg-slate-900/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="LogicLens AI Tutor"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full lg:w-[440px] h-[92dvh] max-h-[92dvh] lg:h-[100dvh] lg:max-h-[100dvh] bg-white rounded-t-2xl lg:rounded-none shadow-2xl border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-hidden drawer-up lg:drawer-right"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
              AI Tutor
            </h2>
            {questionTitle ? (
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {questionTitle}
                {lensLabel ? ` · ${lensLabel}` : ''}
                {userCode?.trim() ? ' · Code attached' : ''}
              </p>
            ) : (
              <p className="text-xs text-slate-500 mt-0.5">General algorithms &amp; C help</p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                className="p-2 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                aria-label="Clear conversation"
                title="Clear conversation"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              aria-label="Close AI Tutor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick-Action Mode Bar */}
        <div className="shrink-0 px-4 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap gap-1.5">
          {QUICK_MODES.map((m) => {
            const active = selectedMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={loading}
                aria-pressed={active}
                onClick={() => handleQuickAction(m.id)}
                className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-600 hover:text-emerald-800'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Conversation Area */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
          {messages.length === 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600 leading-relaxed space-y-1.5">
              <p>
                Pick a quick mode above—<strong>Explain</strong>, <strong>Dry Run Code</strong>,{' '}
                <strong>Real-World Analogy</strong>, or <strong>Hint / Step-by-Step</strong>—or ask any question below.
              </p>
              <p className="text-xs text-slate-500">
                Your conversation remembers recent turns while you switch between walkthrough and code.
              </p>
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`group relative max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'ml-auto bg-emerald-700 text-white'
                  : 'mr-auto bg-slate-100 text-slate-900 border border-slate-200 pr-9'
              }`}
            >
              {msg.text}
              {msg.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => void handleCopy(i, msg.text)}
                  aria-label="Copy response"
                  title="Copy response"
                  className="absolute top-2 right-2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                >
                  {copiedIdx === i ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          ))}

          {loading && (
            <div className="mr-auto bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-500">
              Thinking...
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-2">
              <span className="min-w-0">{error}</span>
              {lastRequest && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    void ask(lastRequest.mode, lastRequest.promptText, lastRequest.baseHistory)
                  }
                  className="shrink-0 inline-flex items-center gap-1 font-semibold text-rose-800 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Sticky Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="shrink-0 p-3 border-t border-slate-200 bg-white flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a follow-up question..."
            className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="p-2.5 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer shrink-0"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
