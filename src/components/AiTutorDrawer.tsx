import React, { useEffect, useRef, useState } from 'react';
import { Lightbulb, Send, X } from 'lucide-react';
import { api } from '../lib/api';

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

const QUICK_MODES: { id: 'eli10' | 'analogy' | 'dryrun' | 'traps' | 'hint'; label: string }[] = [
  { id: 'eli10', label: "Explain like I'm 10" },
  { id: 'analogy', label: 'Real-world analogy' },
  { id: 'dryrun', label: 'Dry run' },
  { id: 'traps', label: 'Common traps' },
  { id: 'hint', label: 'Give me a hint' },
];

export function AiTutorDrawer({
  open,
  onClose,
  questionTitle,
  questionPrompt,
  activeLens,
  userCode,
  initialPreset,
}: AiTutorDrawerProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const triggeredPresetRef = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const ask = async (mode: 'eli10' | 'analogy' | 'dryrun' | 'traps' | 'hint' | 'chat', promptText: string) => {
    setError('');
    setLoading(true);
    const labelMap: Record<string, string> = {
      eli10: "Explain like I'm 10",
      analogy: 'Give me a real-world analogy',
      dryrun: 'Walk through a dry run',
      traps: 'What are the common traps?',
      hint: 'Give me a hint',
    };
    const userDisplay = mode === 'chat' ? promptText : labelMap[mode] || promptText;
    const nextHistory = [...messages, { role: 'user' as const, text: userDisplay }];
    setMessages(nextHistory);

    try {
      const res = await api.askTutor({
        mode,
        message: mode === 'chat' ? promptText : '',
        questionTitle,
        questionPrompt,
        activeLens,
        userCode,
        history: messages.slice(-6),
      });
      setMessages([...nextHistory, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tutor right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialPreset === 'eli10' && !triggeredPresetRef.current) {
      triggeredPresetRef.current = true;
      void ask('eli10', '');
    }
    if (!open) {
      triggeredPresetRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPreset]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    void ask('chat', trimmed);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end bg-slate-900/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="LogicLens AI Tutor"
      onClick={onClose}
    >
      {/* Mobile: full-height bottom sheet (92dvh) with proper flex min-h-0 scroll & safe-area padding — NEVER half-hidden! */}
      {/* Desktop: clean 420px right slide-over drawer */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full lg:w-[420px] h-[92dvh] max-h-[92dvh] lg:h-[100dvh] lg:max-h-[100dvh] bg-white rounded-t-2xl lg:rounded-none shadow-2xl border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-hidden drawer-up lg:drawer-right"
      >
        {/* Header (shrink-0 so never pushed off-screen) */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
              AI Tutor
            </h2>
            {questionTitle && (
              <p className="text-xs text-slate-500 truncate mt-0.5">{questionTitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer shrink-0"
            aria-label="Close AI Tutor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Mode Bar (shrink-0, horizontally scrollable on ultra-narrow screens) */}
        <div className="shrink-0 px-4 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap gap-1.5">
          {QUICK_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={loading}
              onClick={() => void ask(m.id, '')}
              className="px-3 py-1.5 text-xs font-medium bg-white text-slate-800 border border-slate-200 rounded-lg hover:border-emerald-600 hover:text-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Scrollable Conversation Area (flex-1 min-h-0 guarantees full visibility inside mobile viewport!) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
          {messages.length === 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600 leading-relaxed">
              Tap <strong>Explain like I&apos;m 10</strong> above for an instant kid-friendly explanation, or ask any question about this flowchart or code below.
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'ml-auto bg-emerald-700 text-white'
                  : 'mr-auto bg-slate-100 text-slate-900 border border-slate-200'
              }`}
            >
              {msg.text}
            </div>
          ))}

          {loading && (
            <div className="mr-auto bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-500">
              Thinking...
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Sticky Input Bar with mobile safe-area inset */}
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
