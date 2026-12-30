'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { AIConversation, AIChatMessage, GeneratedItinerary } from '@/types';
import {
  Sparkles,
  CheckCircle2,
  Bookmark,
  Info,
  Printer,
  Clock,
  Plus,
  Search,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  Check,
  Copy,
  MessageSquareHeart,
  MessageSquare,
  Compass,
  Users,
  Wallet,
  Send,
  SlidersHorizontal
} from 'lucide-react';

type ConvGroup = {
  key: string;
  label: string;
  items: AIConversation[];
};

function getClientGreeting(isBn: boolean): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return isBn ? 'সুপ্রভাত।' : 'Good morning.';
  if (h >= 12 && h < 17) return isBn ? 'শুভ অপরাহ্ন।' : 'Good afternoon.';
  if (h >= 17 && h < 21) return isBn ? 'শুভ সন্ধ্যা।' : 'Good evening.';
  return isBn ? 'শুভ রাত্রি ও স্বাগতম।' : 'Good evening and welcome.';
}

function groupConversations(items: AIConversation[], isBn: boolean): ConvGroup[] {
  const pinned: AIConversation[] = [];
  const today: AIConversation[] = [];
  const yesterday: AIConversation[] = [];
  const last7: AIConversation[] = [];
  const older: AIConversation[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOf7Days = startOfToday - 7 * 86400000;

  items.forEach((item) => {
    if (item.pinned) {
      pinned.push(item);
      return;
    }
    const ts = new Date(item.updated_at || item.created_at).getTime() || 0;
    if (ts >= startOfToday) today.push(item);
    else if (ts >= startOfYesterday) yesterday.push(item);
    else if (ts >= startOf7Days) last7.push(item);
    else older.push(item);
  });

  const groups: ConvGroup[] = [];
  if (pinned.length) groups.push({ key: 'pinned', label: isBn ? 'পিন করা' : 'Pinned', items: pinned });
  if (today.length) groups.push({ key: 'today', label: isBn ? 'আজ' : 'Today', items: today });
  if (yesterday.length) groups.push({ key: 'yesterday', label: isBn ? 'গতকাল' : 'Yesterday', items: yesterday });
  if (last7.length) groups.push({ key: 'last7', label: isBn ? 'গত ৭ দিন' : 'Previous 7 Days', items: last7 });
  if (older.length) groups.push({ key: 'older', label: isBn ? 'পুরানো' : 'Older', items: older });
  return groups;
}

/** Safely renders simple **bold** and *italic* text without dangerouslySetInnerHTML */
function renderFormattedLine(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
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
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const isBullet = /^[•\-]\s+/.test(line.trim());
        if (isBullet) {
          const clean = line.trim().replace(/^[•\-]\s+/, '');
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-500 font-bold mt-0.5">•</span>
              <span>{renderFormattedLine(clean)}</span>
            </div>
          );
        }
        return <p key={i}>{renderFormattedLine(line)}</p>;
      })}
    </div>
  );
}

function AITripContent() {
  const searchParams = useSearchParams();
  const initialPref = searchParams.get('preference') || '';

  const { language, t } = useLanguage();
  const { user, loading: authLoading, isAdmin } = useAuth();
  const isBn = language === 'bn';

  // Only signed-up / logged-in members persist history across page refreshes
  const memberStorageKey = user?.email
    ? `ghurbo64_ai_history_${user.email.toLowerCase()}`
    : null;

  // Chat state
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);

  // Welcome greeting (hydration-safe)
  const [greetingText, setGreetingText] = useState('');

  // Sidebar & UI state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  // Optional Structured Trip Builder drawer (starts clean/empty unless ?preference=)
  const [showBuilder, setShowBuilder] = useState(Boolean(initialPref));
  const [budget, setBudget] = useState(25000);
  const [days, setDays] = useState(4);
  const [travelers, setTravelers] = useState(2);
  const [preference, setPreference] = useState(initialPref);
  const [interests, setInterests] = useState('');

  // Action feedback states
  const [savedMsgId, setSavedMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const PRESET_DESTINATIONS = [
    "Sajek Valley & Khagrachhari",
    "Cox's Bazar & Saint Martin's Island",
    "Sylhet & Tanguar Haor",
    "Sundarbans Mangrove Safari & Bagerhat",
    "Bandarban & Nilgiri Peak",
    "Tetulia & Panchagarh (Kanchenjunga)"
  ];

  const STARTER_PROMPTS = isAdmin
    ? isBn
      ? [
          '৳৫,০০০-এর মধ্যে লো-বাজেট ট্রিপ সাজাও',
          'Ghurbo64-এ কীভাবে আরও মেম্বার বাড়াবো?',
          'কোন জেলাগুলোতে এখনো স্পট নেই?',
          'রিভিউ ও ফিডব্যাক বিশ্লেষণ করো',
          'ফেসবুক প্রোমো পোস্ট লেখো (EN ও বাংলা)',
          'নতুন একটি হিডেন জেম স্পটের ড্রাফট দাও'
        ]
      : [
          'Arrange a low-budget trip under ৳5,000',
          'How can I get more registered members?',
          'Which districts are missing destinations?',
          'Analyze our reviews & feedback',
          'Write a Facebook promo post (EN & Bangla)',
          'Draft a unique hidden gem place to add'
        ]
    : isBn
    ? [
        'হাই! আজকে কোথায় ঘুরতে যাওয়া যায়?',
        '১০,০০০ টাকার মধ্যে বাজেট ট্রিপ দেখাও',
        'কক্সবাজারে ৩ দিনের প্ল্যান তৈরি করো',
        'বাংলাদেশের সেরা সমুদ্র সৈকত কোনটি?'
      ]
    : [
        'Hi! Where should I go with Ghurbo64?',
        'Best budget trips under ৳10,000',
        "Plan a 3-day Cox's Bazar trip for 2",
        'Best season to visit Sajek Valley?'
      ];

  useEffect(() => {
    setGreetingText(getClientGreeting(isBn));
  }, [isBn]);

  const persistMemberHistory = (nextList: AIConversation[]) => {
    if (!memberStorageKey) return;
    try {
      localStorage.setItem(memberStorageKey, JSON.stringify(nextList));
    } catch {}
  };

  useEffect(() => {
    if (authLoading) return;

    // Random guest visitor: always start with clean, non-persisted session history
    if (!user || !memberStorageKey) {
      setConversations([]);
      return;
    }

    // Signed-in member: load saved history immediately from localStorage, then merge with server DB
    let localList: AIConversation[] = [];
    try {
      const raw = localStorage.getItem(memberStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) localList = parsed;
      }
    } catch {}

    if (localList.length > 0) {
      setConversations(localList);
    }

    fetch('/api/ai-trip')
      .then((res) => res.json())
      .then((data) => {
        const serverList: AIConversation[] = Array.isArray(data.conversations) ? data.conversations : [];
        const map = new Map<number, AIConversation>();
        [...localList, ...serverList].forEach((conv) => {
          const prev = map.get(conv.conversation_id);
          if (!prev) {
            map.set(conv.conversation_id, conv);
          } else {
            const prevTime = new Date(prev.updated_at || prev.created_at).getTime() || 0;
            const nextTime = new Date(conv.updated_at || conv.created_at).getTime() || 0;
            const winner = nextTime >= prevTime ? conv : prev;
            const loser = winner === conv ? prev : conv;
            // Keep whichever copy has more messages if timestamps are close
            const mergedMsgs =
              (winner.messages?.length || 0) >= (loser.messages?.length || 0)
                ? winner.messages
                : loser.messages;
            map.set(conv.conversation_id, { ...winner, messages: mergedMsgs });
          }
        });
        const merged = Array.from(map.values()).sort((a, b) => {
          if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
          return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
        });
        setConversations(merged);
        persistMemberHistory(merged);
      })
      .catch(() => {
        if (localList.length > 0) setConversations(localList);
      });
  }, [authLoading, user?.email, memberStorageKey]);

  // Only scroll the INNER chat message container (never the whole window), and only after user sends a message
  useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    if (!sending) {
      shouldAutoScrollRef.current = false;
    }
  }, [messages.length, sending]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversation_id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const filteredConversations = useMemo(() => {
    if (!historySearch.trim()) return conversations;
    const q = historySearch.toLowerCase();
    return conversations.filter((c) => {
      const inTitle = (c.title || '').toLowerCase().includes(q);
      const inLast = (c.last_message || '').toLowerCase().includes(q);
      const inMsgs = c.messages?.some((m) => m.content.toLowerCase().includes(q));
      return inTitle || inLast || inMsgs;
    });
  }, [conversations, historySearch]);

  const groupedConversations = useMemo(
    () => groupConversations(filteredConversations, isBn),
    [filteredConversations, isBn]
  );

  const upsertConversation = (conv: AIConversation) => {
    setConversations((prev) => {
      const next = [conv, ...prev.filter((c) => c.conversation_id !== conv.conversation_id)].sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
        return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
      });
      persistMemberHistory(next);
      return next;
    });
  };

  const handleNewChat = () => {
    shouldAutoScrollRef.current = false;
    setActiveConvId(null);
    setMessages([]);
    setInputText('');
    setPreference('');
    setInterests('');
    setShowBuilder(false);
    setMobileDrawerOpen(false);
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60);
  };

  const handleSelectConversation = (conv: AIConversation) => {
    shouldAutoScrollRef.current = false;
    setActiveConvId(conv.conversation_id);
    setMessages(conv.messages || []);
    setShowBuilder(false);
    setMobileDrawerOpen(false);
    requestAnimationFrame(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
  };

  const sendChatMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const tempUserMsg: AIChatMessage = {
      id: `temp_${Date.now()}`,
      role: 'user',
      content: trimmed,
      type: 'chat',
      timestamp: new Date().toISOString()
    };

    shouldAutoScrollRef.current = true;
    setMessages((prev) => [...prev, tempUserMsg]);
    setInputText('');
    setSending(true);

    try {
      const isAdminQuery =
        isAdmin &&
        /(member|grow|more user|follower|marketing|promote|missing district|district gap|review|feedback|sentiment|promo|facebook|tiktok|instagram|caption|draft|hidden gem|add new place|low[- ]budget|৳\s*5,?000|5000|overview|মেম্বার|ইউজার|কোন জেলা|রিভিউ|ফিডব্যাক|ফেসবুক|প্রোমো|ড্রাফট|হিডেন|লো-বাজেট)/i.test(
          trimmed
        );

      if (isAdminQuery) {
        const res = await fetch('/api/admin/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: messages.map((m) => ({ role: m.role, content: m.content }))
          })
        });
        const data = await res.json();
        if (res.ok && data.reply) {
          const assistantMsg: AIChatMessage = {
            id: `adm_${Date.now()}`,
            role: 'assistant',
            content: data.reply,
            type: 'chat',
            suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
            timestamp: new Date().toISOString()
          };
          setMessages((prev) => [...prev, assistantMsg]);
          return;
        }
      }

      const res = await fetch('/api/ai-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          message: trimmed,
          conversation_id: activeConvId || undefined,
          language,
          local_hour: new Date().getHours(),
          budget,
          travel_days: days,
          number_of_travelers: travelers
        })
      });

      const data = await res.json();
      if (data.conversation && data.user_message && data.assistant_message) {
        const existingSaved = activeConvId
          ? conversations.find((c) => c.conversation_id === activeConvId)
          : null;
        const priorMsgs = existingSaved?.messages || messages.filter((m) => !m.id.startsWith('temp_'));
        const mergedMessages =
          (data.conversation.messages?.length || 0) >= priorMsgs.length + 2
            ? data.conversation.messages
            : [...priorMsgs, data.user_message, data.assistant_message];

        const mergedConv: AIConversation = {
          ...data.conversation,
          title: existingSaved?.title || data.conversation.title,
          pinned: existingSaved?.pinned ?? data.conversation.pinned,
          messages: mergedMessages
        };

        setActiveConvId(mergedConv.conversation_id);
        setMessages(mergedMessages);
        upsertConversation(mergedConv);
      } else if (data.conversation) {
        setActiveConvId(data.conversation.conversation_id);
        setMessages(data.conversation.messages || []);
        upsertConversation(data.conversation);
      } else if (data.assistant_message) {
        setMessages((prev) => [...prev, data.assistant_message]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: isBn
            ? 'দুঃখিত, সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Sorry, something went wrong connecting to Ghurbo64 AI. Please try again.',
          type: 'chat',
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendChatMessage(inputText);
  };

  const handleBuilderGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;

    const dest = preference.trim() || (isBn ? 'বাংলাদেশ ভ্রমণ' : 'Bangladesh Explorer');
    const previewMsg: AIChatMessage = {
      id: `temp_${Date.now()}`,
      role: 'user',
      content: isBn
        ? `${dest} — ${days} দিন, ${travelers} জন, বাজেট ৳${budget.toLocaleString()}`
        : `Plan a ${days}-day trip to ${dest} for ${travelers} traveler${travelers > 1 ? 's' : ''} with budget BDT ${budget.toLocaleString()}`,
      type: 'chat',
      timestamp: new Date().toISOString()
    };

    shouldAutoScrollRef.current = true;
    setMessages((prev) => [...prev, previewMsg]);
    setShowBuilder(false);
    setSending(true);

    try {
      const res = await fetch('/api/ai-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'itinerary',
          conversation_id: activeConvId || undefined,
          budget,
          travel_days: days,
          number_of_travelers: travelers,
          interests,
          destination_preference: preference,
          language,
          local_hour: new Date().getHours()
        })
      });

      const data = await res.json();
      if (data.conversation && data.user_message && data.assistant_message) {
        const existingSaved = activeConvId
          ? conversations.find((c) => c.conversation_id === activeConvId)
          : null;
        const priorMsgs = existingSaved?.messages || messages.filter((m) => !m.id.startsWith('temp_'));
        const mergedMessages =
          (data.conversation.messages?.length || 0) >= priorMsgs.length + 2
            ? data.conversation.messages
            : [...priorMsgs, data.user_message, data.assistant_message];
        const mergedConv: AIConversation = {
          ...data.conversation,
          title: existingSaved?.title || data.conversation.title,
          pinned: existingSaved?.pinned ?? data.conversation.pinned,
          messages: mergedMessages
        };
        setActiveConvId(mergedConv.conversation_id);
        setMessages(mergedMessages);
        upsertConversation(mergedConv);
      } else if (data.conversation) {
        setActiveConvId(data.conversation.conversation_id);
        setMessages(data.conversation.messages || []);
        upsertConversation(data.conversation);
      }
    } catch {
      // ignore
    } finally {
      setSending(false);
    }
  };

  const handleTogglePin = async (e: React.MouseEvent, conv: AIConversation) => {
    e.stopPropagation();
    const nextPinned = !conv.pinned;
    setConversations((prev) => {
      const next = prev
        .map((c) => (c.conversation_id === conv.conversation_id ? { ...c, pinned: nextPinned } : c))
        .sort((a, b) => {
          if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
          return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
        });
      persistMemberHistory(next);
      return next;
    });
    if (user) {
      try {
        await fetch('/api/ai-trip', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversation_id: conv.conversation_id, pinned: nextPinned })
        });
      } catch {}
    }
  };

  const startRename = (e: React.MouseEvent, conv: AIConversation) => {
    e.stopPropagation();
    setEditingId(conv.conversation_id);
    setEditingTitle(conv.title);
  };

  const commitRename = async (conv: AIConversation) => {
    const trimmed = editingTitle.trim();
    setEditingId(null);
    if (!trimmed || trimmed === conv.title) return;

    setConversations((prev) => {
      const next = prev.map((c) => (c.conversation_id === conv.conversation_id ? { ...c, title: trimmed } : c));
      persistMemberHistory(next);
      return next;
    });
    if (user) {
      try {
        await fetch('/api/ai-trip', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversation_id: conv.conversation_id, title: trimmed })
        });
      } catch {}
    }
  };

  const handleDeleteConv = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setConversations((prev) => {
      const next = prev.filter((c) => c.conversation_id !== id);
      persistMemberHistory(next);
      return next;
    });
    if (activeConvId === id) {
      handleNewChat();
    }
    if (user) {
      try {
        await fetch(`/api/ai-trip?conversation_id=${id}`, { method: 'DELETE' });
      } catch {}
    }
  };

  const handleClearAll = async () => {
    if (conversations.length === 0) return;
    if (!confirm(isBn ? 'সব চ্যাট ইতিহাস মুছে ফেলতে চান?' : 'Clear all saved AI chat history?')) return;
    setConversations([]);
    persistMemberHistory([]);
    handleNewChat();
    if (user) {
      try {
        await fetch('/api/ai-trip?clear_all=true', { method: 'DELETE' });
      } catch {}
    }
  };

  const handleSaveItineraryToTrips = async (msgId: string, itinerary: GeneratedItinerary) => {
    try {
      const numDays = itinerary.days?.length || days;
      const numBudget = itinerary.total_estimated_budget || budget;
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trip_name: `AI Plan: ${itinerary.base_location || 'Bangladesh Trip'} (${numDays} Days)`,
          start_date: new Date().toISOString().split('T')[0],
          end_date: new Date(Date.now() + numDays * 86400000).toISOString().split('T')[0],
          budget: numBudget,
          number_of_travelers: travelers,
          estimated_expenses: {
            accommodation: Math.round(numBudget * 0.4),
            transport: Math.round(numBudget * 0.25),
            food: Math.round(numBudget * 0.2),
            activities: Math.round(numBudget * 0.15),
            total: numBudget
          }
        })
      });
      if (res.ok) {
        setSavedMsgId(msgId);
        setTimeout(() => setSavedMsgId(null), 3500);
      }
    } catch {}
  };

  const handleCopyItinerary = async (msgId: string, itinerary: GeneratedItinerary) => {
    const lines = [
      `Ghurbo64 AI Itinerary: ${itinerary.summary}`,
      '',
      ...itinerary.days.map(
        (d) =>
          `Day ${d.day} - ${d.title} (Est. BDT ${d.estimated_cost?.toLocaleString()})\n  • ${d.activities.join('\n  • ')}\n  Stay: ${d.stay}\n  Meals: ${d.meals}`
      )
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 2500);
    } catch {}
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 border-r border-zinc-800/80">
      {/* Header */}
      <div className="p-3.5 flex items-center justify-between border-b border-zinc-800/80">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">
              {isBn ? 'চ্যাট হিস্ট্রি' : 'Chat History'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {conversations.length} {isBn ? 'টি কথোপকথন' : 'conversations'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => (isMobile ? setMobileDrawerOpen(false) : setSidebarOpen(false))}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          title="Collapse sidebar"
        >
          {isMobile ? <X className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* New Chat + Search */}
      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-950/50 transition-all active:scale-[0.98]"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'নতুন চ্যাট' : 'New Chat'}</span>
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/15 font-mono">AI</span>
        </button>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder=""
            aria-label="Search chats"
            className="w-full pl-8 pr-8 py-2 bg-zinc-900 border border-zinc-800 focus:border-emerald-500/50 rounded-xl text-xs text-zinc-200 focus:outline-none transition-colors"
          />
          {historySearch && (
            <button
              type="button"
              onClick={() => setHistorySearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-500 hover:text-zinc-200 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped Chats */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
        {conversations.length === 0 ? (
          <div className="px-3 py-10 text-center space-y-2.5">
            <div className="w-10 h-10 mx-auto rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
              <MessageSquare className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-zinc-400">
              {isBn ? 'এখনো কোনো চ্যাট নেই' : 'No conversations yet'}
            </p>
            <p className="text-[11px] text-zinc-600 leading-relaxed">
              {isBn
                ? '“হাই” লিখে শুরু করুন অথবা যেকোনো ভ্রমণ প্রশ্ন করুন — প্রতিটি চ্যাট এখানে সঠিকভাবে সংরক্ষিত থাকবে।'
                : 'Say "hi" or ask any travel question — every chat is saved here with its real title & messages.'}
            </p>
          </div>
        ) : groupedConversations.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-zinc-500">
            {isBn ? 'কোনো মিল পাওয়া যায়নি' : 'No matching chats'}
          </div>
        ) : (
          groupedConversations.map((group) => (
            <div key={group.key} className="space-y-1">
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                {group.key === 'pinned' && <Pin className="w-2.5 h-2.5 text-amber-400" />}
                <span>{group.label}</span>
              </div>

              {group.items.map((conv) => {
                const isActive = activeConvId === conv.conversation_id;
                const isEditing = editingId === conv.conversation_id;
                const hasItinerary = conv.messages?.some((m) => m.type === 'itinerary');

                return (
                  <div
                    key={conv.conversation_id}
                    onClick={() => !isEditing && handleSelectConversation(conv)}
                    className={`group relative rounded-xl px-2.5 py-2 cursor-pointer transition-all border ${
                      isActive
                        ? 'bg-emerald-500/12 border-emerald-500/40 text-white'
                        : 'border-transparent text-zinc-300 hover:bg-zinc-900 hover:border-zinc-800'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-emerald-400" />
                    )}

                    {isEditing ? (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          autoFocus
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(conv);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="flex-1 min-w-0 px-2 py-1 bg-zinc-950 border border-emerald-500 rounded-lg text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(conv)}
                          className="p-1 text-emerald-400 hover:bg-zinc-800 rounded"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1 text-zinc-500 hover:bg-zinc-800 rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                            {conv.pinned ? (
                              <Pin className="w-3 h-3 text-amber-400 shrink-0 fill-amber-400/20" />
                            ) : hasItinerary ? (
                              <Compass className="w-3 h-3 text-emerald-400 shrink-0" />
                            ) : (
                              <MessageSquare className="w-3 h-3 text-zinc-500 shrink-0" />
                            )}
                            <span className="truncate">{conv.title}</span>
                          </div>
                          {conv.last_message && (
                            <div className="text-[10px] text-zinc-500 truncate pl-4">
                              {conv.last_message}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleTogglePin(e, conv)}
                            title={conv.pinned ? 'Unpin' : 'Pin'}
                            className="p-1 rounded-md text-zinc-400 hover:text-amber-400 hover:bg-zinc-800"
                          >
                            {conv.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => startRename(e, conv)}
                            title="Rename"
                            className="p-1 rounded-md text-zinc-400 hover:text-sky-400 hover:bg-zinc-800"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteConv(e, conv.conversation_id)}
                            title="Delete"
                            className="p-1 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-zinc-800"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-zinc-800/80 flex items-center justify-between gap-2 text-[10px]">
        {user ? (
          <div className="flex items-center gap-1.5 text-emerald-400/90 truncate">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate">{isBn ? 'অ্যাকাউন্টে সংরক্ষিত' : 'Saved to your account'}</span>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center gap-1.5 text-zinc-400 hover:text-emerald-400 transition-colors truncate"
          >
            <span className="w-2 h-2 rounded-full bg-zinc-500 shrink-0" />
            <span className="truncate">{isBn ? 'সংরক্ষণ করতে লগইন করুন' : 'Guest • Sign in to save'}</span>
          </Link>
        )}
        {conversations.length > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="text-zinc-500 hover:text-rose-400 font-semibold transition-colors shrink-0"
          >
            {isBn ? 'সব মুছুন' : 'Clear all'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100vh-4rem)] flex relative bg-zinc-50 dark:bg-zinc-950/70 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 h-full transition-all duration-300 ease-in-out overflow-hidden ${
          sidebarOpen ? 'w-72 xl:w-80' : 'w-0'
        }`}
      >
        <div className="w-72 xl:w-80 h-full">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Conversational Workspace */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Top Bar */}
        <div className="no-print shrink-0 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
              >
                <PanelLeftOpen className="w-4 h-4 text-emerald-600" />
                <span>{isBn ? 'হিস্ট্রি' : 'History'}</span>
                {conversations.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                    {conversations.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>{conversations.length}</span>
            </button>

            <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {activeConversation ? activeConversation.title : (isBn ? 'Ghurbo64 AI চ্যাট' : 'Ghurbo64 AI Assistant')}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBuilder((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                showBuilder
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:border-emerald-500'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isBn ? 'ট্রিপ বিল্ডার' : 'Trip Builder'}</span>
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'নতুন' : 'New'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Chat Messages Area */}
        <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Empty Welcome View */}
            {messages.length === 0 && !sending && (
              <div className="pt-8 sm:pt-14 pb-6 text-center space-y-6">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-xl shadow-emerald-600/25">
                  <Sparkles className="w-7 h-7" />
                </div>
                <div className="space-y-2.5 animate-soft-fade">
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                    <span>{greetingText || 'Welcome.'}</span>
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight">
                    {isAdmin
                      ? isBn
                        ? 'Ghurbo64 অ্যাডমিন AI অ্যাসিস্ট্যান্ট'
                        : 'Ghurbo64 Admin AI Assistant'
                      : isBn
                      ? 'Ghurbo64-এ আপনাকে শান্ত স্বাগতম'
                      : 'Where would you like to wander with Ghurbo64?'}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                    {isAdmin
                      ? isBn
                        ? 'লো-বাজেট ট্রিপ সাজান, মেম্বার বাড়ানোর কৌশল জানুন, মিসিং জেলা খুঁজুন ও প্রোমো পোস্ট তৈরি করুন।'
                        : 'Plan low-budget trips, grow registered members, spot missing districts, analyze reviews, and draft promo posts using live data.'
                      : isBn
                      ? 'তাড়াহুড়ো নেই—আপনার পছন্দের জায়গা, বাজেট বা ভ্রমণ পরিকল্পনা নিয়ে নিচে লিখুন।'
                      : 'Take your time — explore ideas across 64 districts of Bangladesh at your own pace.'}
                  </p>
                </div>

                {/* Starter Prompts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto text-left pt-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendChatMessage(prompt)}
                      className="group p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 shadow-sm hover:shadow-md transition-all flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                        {prompt}
                      </span>
                      <Send className="w-3.5 h-3.5 text-zinc-300 group-hover:text-emerald-500 shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Message Thread */}
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex gap-3 animate-soft-fade ${isUser ? 'justify-end' : 'justify-start'}`}>
                  {!isUser && (
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
                      <Sparkles className="w-4 h-4" />
                    </div>
                  )}

                  <div className={`min-w-0 space-y-3 ${isUser ? 'max-w-[82%] sm:max-w-[70%]' : 'flex-1 max-w-[92%]'}`}>
                    {isUser ? (
                      <div className="bg-zinc-900 dark:bg-emerald-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs sm:text-sm shadow-sm whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl rounded-tl-sm px-4 py-3.5 shadow-sm space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              Ghurbo64 AI
                            </span>
                            {msg.powered_by && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-semibold">
                                {msg.powered_by === 'gemini' ? 'Gemini AI' : 'Smart Engine'}
                              </span>
                            )}
                          </div>
                          <FormattedMessage content={msg.content} />
                        </div>

                        {/* Inline Structured Itinerary Card (ONLY when user asked for a plan!) */}
                        {msg.type === 'itinerary' && msg.itinerary && (
                          <div className="space-y-4">
                            <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-zinc-900 text-white rounded-2xl p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-1">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-amber-500/20 text-amber-300 rounded-full text-[10px] font-bold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{msg.itinerary.days.length} {isBn ? 'দিনের সূচি' : 'Day Itinerary'}</span>
                                </div>
                                <h3 className="text-sm sm:text-base font-bold">{msg.itinerary.summary}</h3>
                              </div>

                              <div className="no-print flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleSaveItineraryToTrips(msg.id, msg.itinerary!)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white text-emerald-900 hover:bg-zinc-100 rounded-xl text-[11px] font-bold"
                                >
                                  <Bookmark className="w-3 h-3 text-emerald-600" />
                                  <span>{savedMsgId === msg.id ? t('saved') : (isBn ? 'সংরক্ষণ' : 'Save')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyItinerary(msg.id, msg.itinerary!)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[11px] font-bold border border-white/20"
                                >
                                  {copiedMsgId === msg.id ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedMsgId === msg.id ? t('copied_msg') : (isBn ? 'কপি' : 'Copy')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => window.print()}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[11px] font-bold border border-white/20"
                                >
                                  <Printer className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {msg.itinerary.days.map((d) => (
                                <div
                                  key={d.day}
                                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm space-y-2.5 flex flex-col justify-between"
                                >
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-1.5">
                                      <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 rounded-lg text-[11px] font-bold">
                                        {isBn ? `দিন ${d.day}` : `Day ${d.day}`}
                                      </span>
                                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                        Est. ৳{d.estimated_cost?.toLocaleString()}
                                      </span>
                                    </div>
                                    <h4 className="font-bold text-xs text-zinc-900 dark:text-zinc-100">
                                      {d.title}
                                    </h4>
                                    <ul className="space-y-1 text-[11px] text-zinc-600 dark:text-zinc-300">
                                      {d.activities.map((act, idx) => (
                                        <li key={idx} className="flex items-start gap-1.5">
                                          <span className="text-emerald-500 font-bold">•</span>
                                          <span>{act}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                  <div className="space-y-1 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px] text-zinc-500">
                                    <div><strong>{isBn ? 'থাকা:' : 'Stay:'}</strong> {d.stay}</div>
                                    <div><strong>{isBn ? 'খাবার:' : 'Dining:'}</strong> {d.meals}</div>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {msg.itinerary.travel_tips && (
                              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-800/40 rounded-2xl p-4 space-y-2">
                                <div className="text-[11px] font-bold text-amber-800 dark:text-amber-400 flex items-center gap-1.5 uppercase tracking-wider">
                                  <Info className="w-3.5 h-3.5" />
                                  <span>{t('travel_tips')}</span>
                                </div>
                                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-amber-900 dark:text-amber-300">
                                  {msg.itinerary.travel_tips.map((tip, i) => (
                                    <li key={i} className="flex items-start gap-1.5">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                      <span>{tip}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <div className="no-print flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-[11px]">
                              <span className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
                                <MessageSquareHeart className="w-3.5 h-3.5 text-emerald-600" />
                                {isBn ? 'এই প্ল্যানে ভ্রমণ শেষে মতামত শেয়ার করুন!' : 'Traveled this plan? Share feedback with everyone!'}
                              </span>
                              <Link href="/feedback" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0">
                                {isBn ? 'মতামত দিন' : 'Leave Feedback'} →
                              </Link>
                            </div>
                          </div>
                        )}

                        {/* Follow-up Suggestion Chips */}
                        {msg.suggestions && msg.suggestions.length > 0 && (
                          <div className="no-print flex flex-wrap gap-1.5">
                            {msg.suggestions.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                onClick={() => sendChatMessage(sug)}
                                className="px-2.5 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 transition-colors"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {sending && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shrink-0">
                  <Sparkles className="w-4 h-4 animate-spin" />
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl rounded-tl-sm px-4 py-3 text-xs text-zinc-500 flex items-center gap-2">
                  <span>{isBn ? 'Ghurbo64 AI চিন্তা করছে...' : 'Ghurbo64 AI is thinking...'}</span>
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" />
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:300ms]" />
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Optional Expandable Structured Trip Builder */}
        {showBuilder && (
          <div className="no-print shrink-0 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 sm:px-6 py-4 shadow-xl">
            <form onSubmit={handleBuilderGenerate} className="max-w-3xl mx-auto space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isBn ? 'কাস্টম ট্রিপ বিল্ডার' : 'Structured Trip Builder'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowBuilder(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={preference}
                  onChange={(e) => setPreference(e.target.value)}
                  placeholder=""
                  aria-label="Destination"
                  className="w-full pl-3.5 pr-9 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                {preference && (
                  <button
                    type="button"
                    onClick={() => setPreference('')}
                    aria-label="Clear destination"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PRESET_DESTINATIONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPreference(preset)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                      preference === preset
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex justify-between">
                    <span className="flex items-center gap-1"><Wallet className="w-3 h-3 text-emerald-500" />Budget</span>
                    <span className="text-emerald-600">৳{budget.toLocaleString()}</span>
                  </label>
                  <input type="range" min="5000" max="150000" step="2500" value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full accent-emerald-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex justify-between">
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3 text-teal-500" />Days</span>
                    <span className="text-emerald-600">{days}D</span>
                  </label>
                  <input type="range" min="1" max="14" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full accent-emerald-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex justify-between">
                    <span className="flex items-center gap-1"><Users className="w-3 h-3 text-sky-500" />Travelers</span>
                    <span className="text-emerald-600">{travelers}</span>
                  </label>
                  <input type="range" min="1" max="10" value={travelers} onChange={(e) => setTravelers(Number(e.target.value))} className="w-full accent-emerald-600" />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    placeholder=""
                    aria-label="Interests"
                    className="w-full pl-3.5 pr-8 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  {interests && (
                    <button type="button" onClick={() => setInterests('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={sending}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shrink-0"
                >
                  {isBn ? 'প্ল্যান তৈরি করুন' : 'Generate Plan'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Sticky Bottom Chat Composer (Blank, calm & eye-soothing) */}
        <div className="no-print shrink-0 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm px-4 sm:px-6 py-4">
          <form onSubmit={handleChatSubmit} className="max-w-3xl mx-auto">
            <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/90 dark:border-zinc-700/80 focus-within:border-emerald-400/80 focus-within:ring-2 focus-within:ring-emerald-500/15 rounded-2xl px-4 py-2 transition-all shadow-sm">
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder=""
                aria-label="Message Ghurbo64 AI"
                className="flex-1 bg-transparent text-xs sm:text-sm text-zinc-800 dark:text-zinc-100 focus:outline-none py-1.5"
              />
              {inputText && (
                <button
                  type="button"
                  onClick={() => setInputText('')}
                  aria-label="Clear message"
                  className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-full transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Send message"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-600/90 hover:bg-emerald-600 disabled:opacity-35 text-white transition-all active:scale-95 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function AITripPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-zinc-500">Loading Ghurbo64 AI...</div>}>
      <AITripContent />
    </Suspense>
  );
}
