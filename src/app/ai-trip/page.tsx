'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { AITrip, GeneratedItinerary } from '@/types';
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
  Compass,
  Users,
  Wallet,
  RotateCcw,
  History
} from 'lucide-react';

type HistoryGroup = {
  key: string;
  label: string;
  items: AITrip[];
};

function getHistoryTitle(item: AITrip): string {
  if (item.title && item.title.trim()) return item.title.trim();
  if (item.destination_preference && item.destination_preference.trim()) {
    return `${item.destination_preference.trim()} • ${item.travel_days}D`;
  }
  return `Bangladesh Trip • ${item.travel_days}D`;
}

function groupHistoryItems(items: AITrip[], isBn: boolean): HistoryGroup[] {
  const pinned: AITrip[] = [];
  const today: AITrip[] = [];
  const yesterday: AITrip[] = [];
  const last7: AITrip[] = [];
  const older: AITrip[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOf7Days = startOfToday - 7 * 86400000;

  items.forEach((item) => {
    if (item.pinned) {
      pinned.push(item);
      return;
    }
    const ts = item.created_at ? new Date(item.created_at).getTime() : 0;
    if (ts >= startOfToday) {
      today.push(item);
    } else if (ts >= startOfYesterday) {
      yesterday.push(item);
    } else if (ts >= startOf7Days) {
      last7.push(item);
    } else {
      older.push(item);
    }
  });

  const groups: HistoryGroup[] = [];
  if (pinned.length) groups.push({ key: 'pinned', label: isBn ? 'পিন করা' : 'Pinned', items: pinned });
  if (today.length) groups.push({ key: 'today', label: isBn ? 'আজ' : 'Today', items: today });
  if (yesterday.length) groups.push({ key: 'yesterday', label: isBn ? 'গতকাল' : 'Yesterday', items: yesterday });
  if (last7.length) groups.push({ key: 'last7', label: isBn ? 'গত ৭ দিন' : 'Previous 7 Days', items: last7 });
  if (older.length) groups.push({ key: 'older', label: isBn ? 'পুরানো' : 'Older', items: older });
  return groups;
}

function AITripContent() {
  const searchParams = useSearchParams();
  const initialPref = searchParams.get('preference') || '';

  const { language, t } = useLanguage();
  const isBn = language === 'bn';

  // Form states (clean & empty by default unless navigated with ?preference=...)
  const [budget, setBudget] = useState(25000);
  const [days, setDays] = useState(4);
  const [travelers, setTravelers] = useState(2);
  const [preference, setPreference] = useState(initialPref);
  const [interests, setInterests] = useState('');

  // Active thread / generation states
  const [loading, setLoading] = useState(false);
  const [itinerary, setItinerary] = useState<GeneratedItinerary | null>(null);
  const [activeTripId, setActiveTripId] = useState<number | null>(null);
  const [activePromptMeta, setActivePromptMeta] = useState<{
    title: string;
    destination: string;
    interests: string;
    days: number;
    travelers: number;
    budget: number;
    createdAt?: string;
  } | null>(null);

  // History sidebar states
  const [history, setHistory] = useState<AITrip[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  // Action feedback states
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedPlan, setCopiedPlan] = useState(false);

  const PRESET_DESTINATIONS = [
    "Sajek Valley & Khagrachhari",
    "Cox's Bazar & Saint Martin's Island",
    "Sylhet & Tanguar Haor",
    "Sundarbans Mangrove Safari & Bagerhat",
    "Bandarban & Nilgiri Peak",
    "Tetulia & Panchagarh (Kanchenjunga)"
  ];

  useEffect(() => {
    fetch('/api/ai-trip')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data.history)) {
          setHistory(data.history);
        }
      })
      .catch(() => {});
  }, []);

  const filteredHistory = useMemo(() => {
    if (!historySearch.trim()) return history;
    const q = historySearch.toLowerCase();
    return history.filter((item) => {
      const title = getHistoryTitle(item).toLowerCase();
      const pref = (item.destination_preference || '').toLowerCase();
      const intr = (item.interests || '').toLowerCase();
      return title.includes(q) || pref.includes(q) || intr.includes(q);
    });
  }, [history, historySearch]);

  const groupedHistory = useMemo(
    () => groupHistoryItems(filteredHistory, isBn),
    [filteredHistory, isBn]
  );

  const handleNewChat = () => {
    setActiveTripId(null);
    setItinerary(null);
    setActivePromptMeta(null);
    setPreference('');
    setInterests('');
    setSavedSuccess(false);
    setCopiedPlan(false);
    setMobileDrawerOpen(false);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setItinerary(null);
    setSavedSuccess(false);
    setCopiedPlan(false);

    try {
      const res = await fetch('/api/ai-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          budget,
          travel_days: days,
          number_of_travelers: travelers,
          interests,
          destination_preference: preference,
          language
        })
      });

      const data = await res.json();
      if (data.itinerary) {
        setItinerary(data.itinerary);
      }
      if (data.ai_trip) {
        const created: AITrip = data.ai_trip;
        setHistory(prev => {
          const updated = [created, ...prev.filter(i => i.ai_trip_id !== created.ai_trip_id)];
          return updated.sort((a, b) => {
            if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
            return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
          });
        });
        setActiveTripId(created.ai_trip_id);
        setActivePromptMeta({
          title: getHistoryTitle(created),
          destination: created.destination_preference || preference || 'Bangladesh Explorer',
          interests: created.interests,
          days: created.travel_days,
          travelers: created.number_of_travelers || travelers,
          budget: created.budget,
          createdAt: created.created_at
        });
      }
    } catch (err) {
      console.error('AI itinerary error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadHistory = (item: AITrip) => {
    if (typeof item.generated_itinerary === 'object' && item.generated_itinerary) {
      setItinerary(item.generated_itinerary);
      setActiveTripId(item.ai_trip_id);
      setBudget(item.budget);
      setDays(item.travel_days);
      setTravelers(item.number_of_travelers || 2);
      setPreference(item.destination_preference || '');
      setInterests(item.interests || '');
      setActivePromptMeta({
        title: getHistoryTitle(item),
        destination: item.destination_preference || 'Bangladesh Explorer',
        interests: item.interests,
        days: item.travel_days,
        travelers: item.number_of_travelers || 2,
        budget: item.budget,
        createdAt: item.created_at
      });
      setSavedSuccess(false);
      setCopiedPlan(false);
      setMobileDrawerOpen(false);
    }
  };

  const handleTogglePin = async (e: React.MouseEvent, item: AITrip) => {
    e.stopPropagation();
    const nextPinned = !item.pinned;
    setHistory(prev =>
      prev
        .map(h => (h.ai_trip_id === item.ai_trip_id ? { ...h, pinned: nextPinned } : h))
        .sort((a, b) => {
          if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        })
    );
    try {
      await fetch('/api/ai-trip', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_trip_id: item.ai_trip_id, pinned: nextPinned })
      });
    } catch {}
  };

  const startRename = (e: React.MouseEvent, item: AITrip) => {
    e.stopPropagation();
    setEditingId(item.ai_trip_id);
    setEditingTitle(getHistoryTitle(item));
  };

  const commitRename = async (item: AITrip) => {
    const trimmed = editingTitle.trim();
    setEditingId(null);
    if (!trimmed || trimmed === getHistoryTitle(item)) return;

    setHistory(prev =>
      prev.map(h => (h.ai_trip_id === item.ai_trip_id ? { ...h, title: trimmed } : h))
    );
    if (activeTripId === item.ai_trip_id) {
      setActivePromptMeta(prev => (prev ? { ...prev, title: trimmed } : prev));
    }
    try {
      await fetch('/api/ai-trip', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_trip_id: item.ai_trip_id, title: trimmed })
      });
    } catch {}
  };

  const handleDeleteHistory = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setHistory(prev => prev.filter(h => h.ai_trip_id !== id));
    if (activeTripId === id) {
      handleNewChat();
    }
    try {
      await fetch(`/api/ai-trip?ai_trip_id=${id}`, { method: 'DELETE' });
    } catch {}
  };

  const handleClearAllHistory = async () => {
    if (history.length === 0) return;
    if (!confirm(isBn ? 'সব এআই ট্রিপ ইতিহাস মুছে ফেলতে চান?' : 'Clear all saved AI trip history?')) return;
    setHistory([]);
    handleNewChat();
    try {
      await fetch('/api/ai-trip?clear_all=true', { method: 'DELETE' });
    } catch {}
  };

  const handleSaveToTrips = async () => {
    if (!itinerary) return;
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trip_name: `AI Plan: ${itinerary.base_location || preference || 'Bangladesh Trip'} (${days} Days)`,
          start_date: new Date().toISOString().split('T')[0],
          end_date: new Date(Date.now() + days * 86400000).toISOString().split('T')[0],
          budget,
          number_of_travelers: travelers,
          estimated_expenses: {
            accommodation: Math.round(budget * 0.4),
            transport: Math.round(budget * 0.25),
            food: Math.round(budget * 0.2),
            activities: Math.round(budget * 0.15),
            total: budget
          }
        })
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 4000);
      }
    } catch (err) {
      console.error('Save trip error:', err);
    }
  };

  const handleCopySummary = async () => {
    if (!itinerary) return;
    const textLines = [
      `TripNest AI Itinerary: ${itinerary.summary}`,
      `Duration: ${days} Days | Travelers: ${travelers} | Budget: BDT ${budget.toLocaleString()}`,
      '',
      ...itinerary.days.map(
        d => `Day ${d.day} - ${d.title} (Est. BDT ${d.estimated_cost?.toLocaleString()})\n  • ${d.activities.join('\n  • ')}\n  Stay: ${d.stay}\n  Meals: ${d.meals}`
      )
    ];
    try {
      await navigator.clipboard.writeText(textLines.join('\n'));
      setCopiedPlan(true);
      setTimeout(() => setCopiedPlan(false), 2500);
    } catch {}
  };

  // Shared sidebar body (rendered in desktop sticky rail AND mobile drawer)
  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 border-r border-zinc-800/80">
      {/* Sidebar Header */}
      <div className="p-3.5 flex items-center justify-between border-b border-zinc-800/80">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <div>
            <div className="text-xs font-bold tracking-tight text-white">
              {isBn ? 'এআই হিস্ট্রি' : 'Trip History'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {history.length} {isBn ? 'টি সংরক্ষিত' : 'saved plans'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => (isMobile ? setMobileDrawerOpen(false) : setSidebarOpen(false))}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          title={isBn ? 'সাইডবার লুকান' : 'Collapse sidebar'}
        >
          {isMobile ? <X className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* New Trip Button */}
      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg shadow-emerald-950/50 transition-all active:scale-[0.98]"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'নতুন ট্রিপ প্ল্যান' : 'New Trip Plan'}</span>
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/15 font-mono">AI</span>
        </button>

        {/* History Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder={isBn ? 'হিস্ট্রি খুঁজুন...' : 'Search past trips...'}
            className="w-full pl-8 pr-8 py-2 bg-zinc-900 border border-zinc-800 focus:border-emerald-500/60 rounded-xl text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none transition-colors"
          />
          {historySearch && (
            <button
              type="button"
              onClick={() => setHistorySearch('')}
              aria-label="Clear history search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-500 hover:text-zinc-200 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped Thread List */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
        {history.length === 0 ? (
          <div className="px-3 py-10 text-center space-y-2.5">
            <div className="w-10 h-10 mx-auto rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
              <History className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-zinc-400">
              {isBn ? 'এখনো কোনো হিস্ট্রি নেই' : 'No trip history yet'}
            </p>
            <p className="text-[11px] text-zinc-600 leading-relaxed">
              {isBn
                ? 'আপনার প্রতিটি এআই ভ্রমণ পরিকল্পনা এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত থাকবে।'
                : 'Every itinerary you generate will be saved here automatically—just like ChatGPT or Claude.'}
            </p>
          </div>
        ) : groupedHistory.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-zinc-500">
            {isBn ? 'কোনো মিল পাওয়া যায়নি' : 'No matching trips found'}
          </div>
        ) : (
          groupedHistory.map((group) => (
            <div key={group.key} className="space-y-1">
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                {group.key === 'pinned' && <Pin className="w-2.5 h-2.5 text-amber-400" />}
                <span>{group.label}</span>
              </div>

              {group.items.map((item) => {
                const isActive = activeTripId === item.ai_trip_id;
                const isEditing = editingId === item.ai_trip_id;
                const isGemini =
                  typeof item.generated_itinerary === 'object' &&
                  item.generated_itinerary?.powered_by === 'gemini';

                return (
                  <div
                    key={item.ai_trip_id}
                    onClick={() => !isEditing && handleLoadHistory(item)}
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
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          autoFocus
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(item);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="flex-1 min-w-0 px-2 py-1 bg-zinc-950 border border-emerald-500 rounded-lg text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(item)}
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
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                            {item.pinned && (
                              <Pin className="w-3 h-3 text-amber-400 shrink-0 fill-amber-400/20" />
                            )}
                            <span className="truncate">{getHistoryTitle(item)}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                            <span className="flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              {item.travel_days}D
                            </span>
                            <span>•</span>
                            <span className="text-emerald-400/90 font-semibold">
                              ৳{item.budget.toLocaleString()}
                            </span>
                            {isGemini && (
                              <>
                                <span>•</span>
                                <span className="text-amber-400 font-semibold">Gemini</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Quick Hover Actions */}
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleTogglePin(e, item)}
                            title={item.pinned ? 'Unpin' : 'Pin'}
                            className="p-1 rounded-md text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors"
                          >
                            {item.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => startRename(e, item)}
                            title="Rename"
                            className="p-1 rounded-md text-zinc-400 hover:text-sky-400 hover:bg-zinc-800 transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteHistory(e, item.ai_trip_id)}
                            title="Delete"
                            className="p-1 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition-colors"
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

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-zinc-800/80 flex items-center justify-between text-[10px]">
        <div className="flex items-center gap-1.5 text-zinc-400">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>{isBn ? 'TripNest AI সক্রিয়' : 'TripNest AI • Ready'}</span>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={handleClearAllHistory}
            className="text-zinc-500 hover:text-rose-400 font-semibold transition-colors"
          >
            {isBn ? 'সব মুছুন' : 'Clear all'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] flex relative bg-zinc-50 dark:bg-zinc-950/60">
      {/* Desktop Collapsible History Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 sticky top-16 h-[calc(100vh-4rem)] transition-all duration-300 ease-in-out overflow-hidden ${
          sidebarOpen ? 'w-72 xl:w-80' : 'w-0'
        }`}
      >
        <div className="w-72 xl:w-80 h-full">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Slide-over History Drawer */}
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

      {/* Main AI Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Top Bar */}
        <div className="no-print sticky top-16 z-20 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 h-13 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors"
                title={isBn ? 'হিস্ট্রি খুলুন' : 'Show history sidebar'}
              >
                <PanelLeftOpen className="w-4 h-4 text-emerald-600" />
                <span>{isBn ? 'হিস্ট্রি' : 'History'}</span>
                {history.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                    {history.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
            >
              <History className="w-4 h-4 text-emerald-600" />
              <span>{history.length}</span>
            </button>

            <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {activePromptMeta ? activePromptMeta.title : (isBn ? 'নতুন এআই ট্রিপ প্ল্যান' : 'New AI Trip Session')}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {itinerary && (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isBn ? 'নতুন প্ল্যান' : 'New Plan'}</span>
              </button>
            )}
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
              <Sparkles className="w-3 h-3" />
              <span>Gemini & Smart Engine</span>
            </div>
          </div>
        </div>

        {/* Main Content Canvas */}
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 flex-1">
          {/* Welcome Header */}
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
              <Compass className="w-3.5 h-3.5" />
              <span>{isBn ? 'বাংলাদেশের ৬৪ জেলার স্মার্ট প্ল্যানার' : '64-District Smart Travel Planner'}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight">
              {t('ai_planner_title')}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              {t('ai_planner_sub')}
            </p>
          </div>

          {/* Prompt Composer Form */}
          <form
            onSubmit={handleGenerate}
            className="no-print bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-lg space-y-6"
          >
            {/* Destination Search / Input (clean & clearable) */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {isBn ? 'গন্তব্য বা অঞ্চল নির্বাচন করুন' : 'Where do you want to travel? (Any of 64 Districts)'}
              </label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
                <input
                  type="text"
                  value={preference}
                  onChange={(e) => setPreference(e.target.value)}
                  placeholder={isBn ? 'যেকোনো জেলা বা স্থানের নাম লিখুন...' : 'Type any destination or district...'}
                  className="w-full pl-10 pr-10 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {preference && (
                  <button
                    type="button"
                    onClick={() => setPreference('')}
                    aria-label="Clear destination"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {PRESET_DESTINATIONS.map((preset) => (
                  <button
                    type="button"
                    key={preset}
                    onClick={() => setPreference(preset)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all border ${
                      preference === preset
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-emerald-500'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-2 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                    {isBn ? 'বাজেট' : 'Budget'}
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                    ৳{budget.toLocaleString()}
                  </span>
                </label>
                <input
                  type="range"
                  min="5000"
                  max="150000"
                  step="2500"
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>5k</span>
                  <span>75k</span>
                  <span>150k</span>
                </div>
              </div>

              <div className="space-y-2 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-teal-500" />
                    {isBn ? 'সময়কাল' : 'Duration'}
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                    {days} {isBn ? 'দিন' : 'Days'}
                  </span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="14"
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>1 Day</span>
                  <span>7 Days</span>
                  <span>14 Days</span>
                </div>
              </div>

              <div className="space-y-2 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-sky-500" />
                    {t('travelers_label')}
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                    {travelers} {isBn ? 'জন' : 'Persons'}
                  </span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={travelers}
                  onChange={(e) => setTravelers(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Solo</span>
                  <span>Duo</span>
                  <span>Group (10)</span>
                </div>
              </div>
            </div>

            {/* Interests Input (clean & clearable) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {t('interests_label')}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder={t('interests_placeholder')}
                  className="w-full pl-4 pr-10 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {interests && (
                  <button
                    type="button"
                    onClick={() => setInterests('')}
                    aria-label="Clear interests"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-zinc-400 hidden sm:inline">
                {isBn
                  ? 'প্রতিটি পরিকল্পনা বাম পাশের হিস্ট্রিতে সংরক্ষিত হবে।'
                  : 'Plans are auto-saved to your Trip History sidebar.'}
              </span>
              <button
                type="submit"
                disabled={loading}
                className="ml-auto inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-600/25 transition-all hover:scale-[1.02]"
              >
                <Sparkles className={`w-4 h-4 text-amber-300 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? t('generating') : t('generate_btn')}</span>
              </button>
            </div>
          </form>

          {/* Loading Shimmer */}
          {loading && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 space-y-4 animate-pulse">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>{isBn ? 'আপনার ব্যক্তিগতকৃত ভ্রমণ সূচি সাজানো হচ্ছে...' : 'Crafting your personalized day-by-day itinerary...'}</span>
              </div>
              <div className="h-24 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-36 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
                <div className="h-36 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
              </div>
            </div>
          )}

          {/* Conversation-style Active Output */}
          {itinerary && !loading && (
            <div className="space-y-6">
              {/* Echoed User Prompt Bubble */}
              {activePromptMeta && (
                <div className="flex justify-end">
                  <div className="max-w-xl bg-zinc-900 dark:bg-zinc-800 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-xs space-y-1 shadow-md">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      {isBn ? 'আপনার অনুরোধ' : 'Your Trip Prompt'}
                    </div>
                    <p className="leading-relaxed">
                      <strong>{activePromptMeta.destination}</strong> • {activePromptMeta.days} {isBn ? 'দিন' : 'Days'} • {activePromptMeta.travelers} {isBn ? 'জন' : 'Travelers'} • ৳{activePromptMeta.budget.toLocaleString()}
                      {activePromptMeta.interests ? ` • ${activePromptMeta.interests}` : ''}
                    </p>
                  </div>
                </div>
              )}

              {/* AI Result Banner */}
              <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-zinc-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 text-amber-300 rounded-full text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {itinerary.powered_by === 'gemini' ? 'Generated by Gemini AI' : 'TripNest Smart Itinerary'}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-2xl font-bold tracking-tight">{itinerary.summary}</h2>
                  <p className="text-xs text-zinc-300">
                    {days} {isBn ? 'দিন' : 'Days'} • {travelers} {isBn ? 'জন' : 'Travelers'} • BDT {budget.toLocaleString()}
                  </p>
                </div>

                <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveToTrips}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-emerald-900 hover:bg-zinc-100 rounded-xl text-xs font-bold shadow-md transition-colors"
                  >
                    <Bookmark className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{savedSuccess ? t('saved') : t('save_trip')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold border border-white/20 transition-colors"
                  >
                    {copiedPlan ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPlan ? t('copied_msg') : (isBn ? 'কপি' : 'Copy')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold border border-white/20 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t('print_pdf')}</span>
                  </button>
                </div>
              </div>

              {/* Day-by-Day Cards */}
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  {t('itinerary_results')}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {itinerary.days.map((d) => (
                    <div
                      key={d.day}
                      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2">
                          <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 rounded-lg text-xs font-bold">
                            {isBn ? `দিন ${d.day}` : `Day ${d.day}`}
                          </span>
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            Est. BDT {d.estimated_cost?.toLocaleString()}
                          </span>
                        </div>

                        <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                          {d.title}
                        </h4>

                        <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                          {d.activities.map((act, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="text-emerald-500 font-bold">•</span>
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-1.5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-500">
                        <div>
                          <strong>{isBn ? 'থাকা:' : 'Stay:'}</strong> {d.stay}
                        </div>
                        <div>
                          <strong>{isBn ? 'খাবার:' : 'Dining:'}</strong> {d.meals}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Travel Tips */}
              {itinerary.travel_tips && (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/40 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-800 dark:text-amber-400 flex items-center gap-1.5 uppercase tracking-wider">
                    <Info className="w-4 h-4" />
                    <span>{t('travel_tips')}</span>
                  </h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-amber-900 dark:text-amber-300">
                    {itinerary.travel_tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Prompt to share feedback after traveling */}
              <div className="no-print bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                    <MessageSquareHeart className="w-4 h-4 text-emerald-600" />
                    <span>{isBn ? 'এই পরিকল্পনায় ভ্রমণ করেছেন?' : 'Traveled using this TripNest plan?'}</span>
                  </div>
                  <p className="text-[11px] text-emerald-800/80 dark:text-emerald-400/80">
                    {isBn
                      ? 'আপনার মতামত সবার সাথে শেয়ার করুন যাতে অন্য ভ্রমণকারীরা উপকৃত হন।'
                      : 'Share your feedback publicly so every future visitor benefits from your experience.'}
                  </p>
                </div>
                <Link
                  href="/feedback"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 transition-colors"
                >
                  <span>{isBn ? 'মতামত লিখুন' : 'Leave Feedback'} →</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AITripPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-zinc-500">Loading AI trip planner...</div>}>
      <AITripContent />
    </Suspense>
  );
}
