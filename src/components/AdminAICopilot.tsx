'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Copy,
  Check,
  RotateCcw,
  TrendingUp,
  Wallet,
  MapPin,
  MessageSquare,
  Megaphone,
  Compass
} from 'lucide-react';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestions?: string[];
}

const QUICK_ACTIONS = [
  {
    label: 'Low-budget trip (৳5,000)',
    prompt: 'Arrange a low-budget trip under ৳5,000 using our cheapest destinations',
    icon: Wallet
  },
  {
    label: 'How to get more members',
    prompt: 'How can I grow and get more registered members on Ghurbo64?',
    icon: TrendingUp
  },
  {
    label: 'Missing districts & new spots',
    prompt: 'Which districts are missing destinations and suggest a new place to add?',
    icon: MapPin
  },
  {
    label: 'Review & feedback insights',
    prompt: 'Analyze our live reviews and feedback and tell me what to improve',
    icon: MessageSquare
  },
  {
    label: 'Social promo post (EN & BN)',
    prompt: 'Write a ready-to-post Facebook & TikTok promo caption in English and Bangla',
    icon: Megaphone
  },
  {
    label: 'Draft a hidden gem place',
    prompt: 'Draft a unique hidden gem destination ready to paste into Add New Place',
    icon: Compass
  }
];

function renderBoldLine(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-zinc-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="px-1 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-700 text-[11px] font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedReply({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const trimmed = line.trim();
        if (/^[•\-]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-500 font-bold mt-0.5">•</span>
              <span>{renderBoldLine(trimmed.replace(/^[•\-]\s+/, ''))}</span>
            </div>
          );
        }
        return <p key={i}>{renderBoldLine(line)}</p>;
      })}
    </div>
  );
}

const WELCOME_MESSAGE: ChatMsg = {
  id: 'welcome',
  role: 'assistant',
  content:
    '**Welcome to Ghurbo64 Admin AI Copilot!**\n\nI can read your **live database stats** (members, destinations, 64 districts, reviews & feedback) to help you:\n• Arrange **low-budget trip packages** from your cheapest spots\n• Plan how to **get more registered members & followers**\n• Find **missing districts** and draft **new hidden gem places**\n• Analyze **reviews & feedback** and write **EN / বাংলা promo posts**',
  suggestions: [
    'Give me a live overview of Ghurbo64',
    'Arrange a low-budget trip under ৳5,000',
    'How can I get more registered members?'
  ]
};

export default function AdminAICopilot() {
  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const hasSentRef = useRef(false);

  // Scroll only inside the chat box — align to top of assistant replies so long answers are readable from line 1
  useEffect(() => {
    if (!hasSentRef.current) return;
    const container = scrollRef.current;
    if (!container) return;
    const last = messages[messages.length - 1];
    if (!last) return;

    if (sending || last.role === 'user') {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      return;
    }

    const el = msgRefs.current[last.id];
    if (el) {
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      container.scrollTo({
        top: Math.max(0, container.scrollTop + (eRect.top - cRect.top) - 12),
        behavior: 'smooth'
      });
    }
  }, [messages, sending]);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;
    hasSentRef.current = true;

    const userMsg: ChatMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: clean
    };

    const nextHistory = [...messages.filter((m) => m.id !== 'welcome'), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/admin/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content }))
        })
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            content: `Could not reach Admin AI: ${data.error || 'Unknown error'}. Please try again.`
          }
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : []
        }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: 'Network error while reaching Admin AI. Please try again.'
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/\*\*/g, ''));
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleReset = () => {
    hasSentRef.current = false;
    setMessages([WELCOME_MESSAGE]);
    setInput('');
    if (scrollRef.current) scrollRef.current.scrollTo({ top: 0 });
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-50/80 via-emerald-50/60 to-white dark:from-indigo-950/30 dark:via-emerald-950/20 dark:to-zinc-900">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-emerald-500 text-white flex items-center justify-center shadow-md">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-zinc-100">
              Admin AI Copilot
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Live-data strategy, low-budget trips, member growth &amp; marketing (EN / বাংলা)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Quick Action Buttons */}
      <div className="p-3.5 sm:px-5 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap gap-2 bg-zinc-50/50 dark:bg-zinc-900/50">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              disabled={sending}
              onClick={() => sendPrompt(action.prompt)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-400 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 transition-all disabled:opacity-50"
            >
              <Icon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{action.label}</span>
            </button>
          );
        })}
      </div>

      {/* Chat Area */}
      <div
        ref={scrollRef}
        className="h-[420px] overflow-y-auto p-4 sm:p-5 space-y-4 bg-zinc-50/40 dark:bg-zinc-950/30"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            ref={(el) => {
              msgRefs.current[msg.id] = el;
            }}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                msg.role === 'user'
                  ? 'bg-emerald-600 text-white rounded-br-sm shadow-sm'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-bl-sm shadow-sm'
              }`}
            >
              <FormattedReply content={msg.content} />

              {msg.role === 'assistant' && msg.id !== 'welcome' && (
                <div className="mt-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-emerald-600 transition-colors"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span className="text-emerald-500">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {msg.role === 'assistant' && msg.suggestions && msg.suggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 max-w-[90%]">
                {msg.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={sending}
                    onClick={() => sendPrompt(s)}
                    className="px-2.5 py-1 rounded-full bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60 hover:border-indigo-400 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 transition-colors disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-start">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl rounded-bl-sm px-4 py-3 text-xs text-zinc-500 flex items-center gap-2 shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500 animate-spin" />
              <span>Analyzing live Ghurbo64 data...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="p-3.5 sm:p-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2.5 bg-white dark:bg-zinc-900"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder="Ask Admin AI (e.g., arrange a ৳4,000 trip or how to get more users)..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}
