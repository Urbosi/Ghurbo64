'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Destination, Feedback } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import FeedbackForm from '@/components/FeedbackForm';
import {
  MessageSquareHeart,
  Star,
  ThumbsUp,
  Search,
  X,
  CheckCircle2,
  Calendar,
  MapPin,
  Users,
  Sparkles
} from 'lucide-react';

interface FeedbackStats {
  total: number;
  avgRating: number;
  breakdown: Record<number, number>;
  recommendRate: number;
}

export default function FeedbackPage() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [stats, setStats] = useState<FeedbackStats>({
    total: 0,
    avgRating: 0,
    breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    recommendRate: 0
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState<'all' | '5' | '4' | '3' | '2' | '1'>('all');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Solo' | 'Couple' | 'Family' | 'Friends'>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'helpful'>('newest');
  const [likedIds, setLikedIds] = useState<number[]>([]);

  const loadData = async () => {
    try {
      const [fbRes, destRes] = await Promise.all([
        fetch('/api/feedback'),
        fetch('/api/destinations')
      ]);
      const fbData = await fbRes.json();
      const destData = await destRes.json();

      if (fbData.feedbacks) setFeedbacks(fbData.feedbacks);
      if (fbData.stats) setStats(fbData.stats);
      if (destData.destinations) setDestinations(destData.destinations);
    } catch (err) {
      console.error('Feedback page load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    try {
      const stored = localStorage.getItem('ghurbo64_helpful_fb');
      if (stored) setLikedIds(JSON.parse(stored));
    } catch {}
  }, []);

  const handleNewFeedback = (newFb: Feedback) => {
    setFeedbacks(prev => [newFb, ...prev]);
    const starKey = String(Math.round(newFb.rating)) as '5' | '4' | '3' | '2' | '1';
    if (ratingFilter !== 'all' && ratingFilter !== starKey) {
      setRatingFilter(starKey);
    }
    setStats(prev => {
      const total = prev.total + 1;
      const newBreakdown = { ...prev.breakdown };
      newBreakdown[newFb.rating] = (newBreakdown[newFb.rating] || 0) + 1;
      const totalScore = Object.entries(newBreakdown).reduce(
        (sum, [stars, count]) => sum + Number(stars) * count,
        0
      );
      const positive = (newBreakdown[5] || 0) + (newBreakdown[4] || 0);
      return {
        total,
        avgRating: Number((totalScore / total).toFixed(1)),
        breakdown: newBreakdown,
        recommendRate: Math.round((positive / total) * 100)
      };
    });
  };

  const handleHelpful = async (feedbackId: number) => {
    if (likedIds.includes(feedbackId)) return;
    try {
      const res = await fetch('/api/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback_id: feedbackId, action: 'helpful' })
      });
      if (res.ok) {
        const data = await res.json();
        setFeedbacks(prev =>
          prev.map(f =>
            f.feedback_id === feedbackId
              ? { ...f, helpful_count: data.feedback?.helpful_count ?? (f.helpful_count + 1) }
              : f
          )
        );
        const nextLiked = [...likedIds, feedbackId];
        setLikedIds(nextLiked);
        try {
          localStorage.setItem('ghurbo64_helpful_fb', JSON.stringify(nextLiked));
        } catch {}
      }
    } catch {}
  };

  const filteredFeedbacks = useMemo(() => {
    return feedbacks
      .filter((fb) => {
        if (ratingFilter !== 'all' && Math.round(fb.rating) !== Number(ratingFilter)) return false;
        if (typeFilter !== 'All' && fb.trip_type !== typeFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const match =
            fb.traveler_name.toLowerCase().includes(q) ||
            fb.trip_name.toLowerCase().includes(q) ||
            fb.comment.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'highest') return b.rating - a.rating;
        if (sortBy === 'helpful') return (b.helpful_count || 0) - (a.helpful_count || 0);
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [feedbacks, ratingFilter, typeFilter, search, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 pb-20">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-teal-900 to-zinc-950 text-white p-7 sm:p-10 shadow-xl">
        <div className="absolute -top-12 -right-12 w-72 h-72 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
          <div className="lg:col-span-3 space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
              <MessageSquareHeart className="w-3.5 h-3.5" />
              <span>{isBn ? 'লাইভ ভ্রমণকারী কমিউনিটি' : 'Live Public Traveler Stories'}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              {isBn ? 'ভ্রমণকারীদের মতামত ও অভিজ্ঞতা' : 'Traveler Feedback & Stories'}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-xl leading-relaxed">
              {isBn
                ? 'Ghurbo64-এর পরিকল্পনা অনুযায়ী যাঁরা ভ্রমণ করেছেন, তাঁদের বাস্তব অভিজ্ঞতা এখানে সবার জন্য উন্মুক্ত। আপনার ভ্রমণের মতামতও শেয়ার করুন!'
                : 'Read real, dynamic feedback from travelers who explored Bangladesh using Ghurbo64 plans. Every review is instantly visible to all visitors—share yours below!'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{stats.recommendRate}% {isBn ? 'সুপারিশ করেন' : 'would recommend'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>{stats.total} {isBn ? 'টি প্রকাশিত মতামত' : 'public stories'}</span>
              </span>
            </div>
          </div>

          {/* Live Rating Breakdown Card */}
          <div className="lg:col-span-2 bg-white/10 border border-white/15 backdrop-blur-md rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-4xl font-black text-amber-400 leading-none">
                  {stats.avgRating || '0.0'}
                </div>
                <div className="flex items-center gap-0.5 mt-1.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= Math.round(stats.avgRating)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-white/30'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="text-right text-xs text-zinc-300">
                <div className="font-bold text-white">{stats.total}</div>
                <div>{isBn ? 'মোট মতামত' : 'Total Feedbacks'}</div>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              {[5, 4, 3, 2, 1].map((stars) => {
                const count = stats.breakdown[stars] || 0;
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                const starKey = String(stars) as '5' | '4' | '3' | '2' | '1';
                const active = ratingFilter === starKey;
                return (
                  <button
                    key={stars}
                    type="button"
                    onClick={() => setRatingFilter(active ? 'all' : starKey)}
                    className={`w-full flex items-center gap-2 text-[11px] rounded-lg px-1.5 py-0.5 transition-colors ${
                      active ? 'bg-amber-400/25 ring-1 ring-amber-400/60' : 'hover:bg-white/10'
                    }`}
                    title={`Filter ${stars}-star public feedback`}
                  >
                    <span className="w-5 text-zinc-200 font-semibold text-left">{stars}★</span>
                    <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-right text-zinc-200 font-medium">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Grid: Form + Dynamic Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Submit Feedback Form */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <FeedbackForm destinations={destinations} onSubmitted={handleNewFeedback} />
        </div>

        {/* Right: Dynamic Public Feedback Feed */}
        <div className="lg:col-span-7 space-y-5">
          {/* Filter / Search Toolbar */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isBn ? 'ভ্রমণ, নাম বা মতামত খুঁজুন...' : 'Search feedback by trip, name, or keyword...'}
                  className="w-full pl-10 pr-9 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-200/60 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'highest' | 'helpful')}
                className="px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="newest">{isBn ? 'সর্বশেষ আগে' : 'Sort: Newest First'}</option>
                <option value="highest">{isBn ? 'সেরা রেটিং' : 'Sort: Highest Rated'}</option>
                <option value="helpful">{isBn ? 'সবচেয়ে সহায়ক' : 'Sort: Most Helpful'}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex flex-wrap gap-1.5">
                {(['all', '5', '4', '3', '2', '1'] as const).map((r) => {
                  const count = r === 'all' ? stats.total : (stats.breakdown[Number(r)] || 0);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRatingFilter(r)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        ratingFilter === r
                          ? 'bg-amber-500 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {r === 'all' ? (isBn ? `সব (${count})` : `All Stars (${count})`) : `${r}★ (${count})`}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['All', 'Solo', 'Couple', 'Family', 'Friends'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTypeFilter(type)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      typeFilter === type
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Feedback Cards */}
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-36 rounded-2xl bg-zinc-200/60 dark:bg-zinc-800/60 animate-pulse" />
              ))}
            </div>
          ) : filteredFeedbacks.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center space-y-2">
              <MessageSquareHeart className="w-8 h-8 mx-auto text-zinc-400" />
              <div className="text-sm font-bold text-zinc-700 dark:text-zinc-200">
                {isBn ? 'কোনো মতামত পাওয়া যায়নি' : 'No feedback matches your filter'}
              </div>
              <p className="text-xs text-zinc-400">
                {isBn ? 'ফিল্টার পরিবর্তন করুন অথবা প্রথম মতামত লিখুন।' : 'Try clearing your filters or be the first traveler to share feedback!'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredFeedbacks.map((fb) => {
                const isLiked = likedIds.includes(fb.feedback_id);
                return (
                  <article
                    key={fb.feedback_id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 rounded-2xl p-5 shadow-sm transition-all space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
                          {(fb.traveler_name || 'T')[0].toUpperCase()}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                              {fb.traveler_name}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              {isBn ? 'ভ্রমণকারী' : 'Traveled'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-zinc-400 mt-0.5">
                            {fb.travel_date && (
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {fb.travel_date}
                              </span>
                            )}
                            {fb.trip_type && (
                              <span className="flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {fb.trip_type}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= fb.rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-300 dark:text-zinc-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                          {fb.rating}★
                        </span>
                      </div>
                    </div>

                    <div>
                      {fb.destination_id ? (
                        <Link
                          href={`/destinations/${fb.destination_id}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-xs font-semibold transition-colors"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>{fb.trip_name}</span>
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                          <MapPin className="w-3 h-3" />
                          <span>{fb.trip_name}</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      &ldquo;{fb.comment}&rdquo;
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <span className="text-[11px] text-zinc-400">
                        {new Date(fb.created_at).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleHelpful(fb.feedback_id)}
                        disabled={isLiked}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                          isLiked
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                            : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 hover:text-emerald-600'
                        }`}
                      >
                        <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-emerald-500' : ''}`} />
                        <span>{isBn ? 'সহায়ক' : 'Helpful'} ({fb.helpful_count || 0})</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
