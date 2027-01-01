'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { Destination, Feedback } from '@/types';
import { Star, Send, CheckCircle2, Sparkles, Users, Calendar, MapPin, AlertCircle } from 'lucide-react';

const TRIP_TYPES: Array<'Solo' | 'Couple' | 'Family' | 'Friends'> = ['Solo', 'Couple', 'Family', 'Friends'];

const RATING_LABELS_EN: Record<number, string> = {
  1: 'Needs improvement',
  2: 'Below expectations',
  3: 'Good trip',
  4: 'Great experience!',
  5: 'Unforgettable journey!'
};

const RATING_LABELS_BN: Record<number, string> = {
  1: 'উন্নতির প্রয়োজন',
  2: 'আশানুরূপ হয়নি',
  3: 'ভালো অভিজ্ঞতা',
  4: 'দারুণ ভ্রমণ!',
  5: 'অসাধারণ অভিজ্ঞতা!'
};

interface FeedbackFormProps {
  destinations?: Destination[];
  onSubmitted?: (feedback: Feedback) => void;
  compact?: boolean;
}

export default function FeedbackForm({ destinations = [], onSubmitted, compact = false }: FeedbackFormProps) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [travelerName, setTravelerName] = useState(user?.name || '');
  const [tripName, setTripName] = useState('');
  const [destinationId, setDestinationId] = useState<string>('');
  const [tripType, setTripType] = useState<'Solo' | 'Couple' | 'Family' | 'Friends'>('Friends');
  const [travelDate, setTravelDate] = useState(new Date().toISOString().split('T')[0]);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user?.name && !travelerName) {
      setTravelerName(user.name);
    }
  }, [user?.name]);

  const handleSelectDestination = (destId: string) => {
    setDestinationId(destId);
    const match = destinations.find(d => String(d.destination_id) === destId);
    if (match) {
      setTripName(isBn && match.destination_name_bn ? match.destination_name_bn : match.destination_name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (rating < 1 || rating > 5) {
      setErrorMsg(
        isBn
          ? 'অনুগ্রহ করে ১ থেকে ৫-এর মধ্যে একটি স্টার রেটিং নির্বাচন করুন।'
          : 'Please select a star rating (1 to 5 stars) before posting.'
      );
      return;
    }

    if (!travelerName.trim() || !tripName.trim() || !comment.trim()) {
      setErrorMsg(
        isBn
          ? 'অনুগ্রহ করে আপনার নাম, ভ্রমণের নাম এবং মতামত লিখুন।'
          : 'Please fill in your name, the trip you followed, and your feedback.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          traveler_name: travelerName.trim(),
          trip_name: tripName.trim(),
          destination_id: destinationId ? Number(destinationId) : undefined,
          trip_type: tripType,
          travel_date: travelDate,
          rating,
          comment: comment.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit feedback.');
      } else {
        const postedRating = data.feedback?.rating ?? rating;
        setSuccessMsg(
          isBn
            ? `ধন্যবাদ! আপনার ${postedRating}★ মতামত এখন সবার জন্য ${postedRating}-স্টার সেকশনে প্রকাশিত হয়েছে।`
            : `Thank you! Your ${postedRating}★ feedback is now live publicly under ${postedRating}★.`
        );
        setTripName('');
        setDestinationId('');
        setRating(0);
        setComment('');
        if (onSubmitted && data.feedback) {
          onSubmitted(data.feedback);
        }
        setTimeout(() => setSuccessMsg(''), 5000);
      }
    } catch {
      setErrorMsg(isBn ? 'নেটওয়ার্ক সমস্যা হয়েছে।' : 'Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeStar = hoverRating || rating;

  return (
    <form
      onSubmit={handleSubmit}
      className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm space-y-5 ${
        compact ? 'p-5' : 'p-6 sm:p-8'
      }`}
    >
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isBn ? 'ভ্রমণকারীর অভিজ্ঞতা' : 'Traveled With Ghurbo64?'}</span>
        </div>
        <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100">
          {isBn ? 'আপনার ভ্রমণের মতামত শেয়ার করুন' : 'Share Your Trip Feedback'}
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {isBn
            ? 'আপনার লেখা মতামত সবার জন্য উন্মুক্তভাবে প্রদর্শিত হবে যাতে অন্য ভ্রমণকারীরা উপকৃত হন।'
            : 'Your honest story goes live immediately so every visitor can learn from your journey.'}
        </p>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Rating Picker */}
      <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
          {isBn ? 'আপনার সামগ্রিক রেটিং' : 'Overall Trip Rating'}
        </span>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1" onMouseLeave={() => setHoverRating(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoverRating(star)}
                onClick={() => { setRating(star); setErrorMsg(''); }}
                className="p-0.5 transition-transform hover:scale-125 focus:outline-none"
                aria-label={`Rate ${star} star`}
              >
                <Star
                  className={`w-6 h-6 transition-colors ${
                    star <= activeStar
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-zinc-300 dark:text-zinc-600'
                  }`}
                />
              </button>
            ))}
          </div>
          <span className={`text-xs font-bold min-w-[140px] ${activeStar > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400'}`}>
            {activeStar > 0
              ? `${activeStar}★ — ${isBn ? RATING_LABELS_BN[activeStar] : RATING_LABELS_EN[activeStar]}`
              : (isBn ? 'স্টার নির্বাচন করুন (১–৫)' : 'Tap to rate (1–5 stars)')}
          </span>
        </div>
      </div>

      {/* Name + Date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            {isBn ? 'আপনার নাম *' : 'Your Name *'}
          </label>
          <input
            type="text"
            value={travelerName}
            onChange={(e) => setTravelerName(e.target.value)}
            placeholder={isBn ? 'আপনার পূর্ণ নাম লিখুন' : 'Enter your name'}
            className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            required
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-emerald-500" />
            <span>{isBn ? 'ভ্রমণের তারিখ' : 'When Did You Travel?'}</span>
          </label>
          <input
            type="date"
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Trip / Destination selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-500" />
            <span>{isBn ? 'কোন ট্রিপ বা স্থানে গিয়েছেন? *' : 'Which Trip Did You Follow? *'}</span>
          </label>
          <input
            type="text"
            value={tripName}
            onChange={(e) => setTripName(e.target.value)}
            placeholder={isBn ? 'ভ্রমণ বা স্থানের নাম লিখুন...' : 'Enter trip or destination name...'}
            className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            required
          />
        </div>

        {destinations.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              {isBn ? 'অথবা তালিকা থেকে বাছুন (ঐচ্ছিক)' : 'Or Pick a Listed Destination (Optional)'}
            </label>
            <select
              value={destinationId}
              onChange={(e) => handleSelectDestination(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">{isBn ? 'দর্শনীয় স্থান নির্বাচন করুন...' : 'Select destination...'}</option>
              {destinations.map((d) => (
                <option key={d.destination_id} value={d.destination_id}>
                  {isBn && d.destination_name_bn ? d.destination_name_bn : d.destination_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Trip Type */}
      <div className="space-y-2">
        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-emerald-500" />
          <span>{isBn ? 'কাদের সাথে ভ্রমণ করেছেন?' : 'Travel Group Type'}</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {TRIP_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTripType(type)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                tripType === type
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-emerald-500'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Comment */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
          {isBn ? 'আপনার অভিজ্ঞতা ও পরামর্শ *' : 'Your Feedback & Tips for Fellow Travelers *'}
        </label>
        <textarea
          rows={compact ? 3 : 4}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={
            isBn
              ? 'ভ্রমণ পরিকল্পনাটি কেমন লেগেছে, বাজেট ঠিক ছিল কিনা, রাস্তাঘাট, খাবার ও হোটেল সম্পর্কে আপনার অভিজ্ঞতা লিখুন...'
              : 'How accurate was the trip plan and budget? Share tips on transport, stays, local food, or safety...'
          }
          className="w-full p-3.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          required
        />
      </div>

      <div className="flex items-center justify-between pt-1 gap-3">
        <span className="text-[11px] text-zinc-400">
          {isBn ? '🌐 এটি সকল ভিজিটরের জন্য দৃশ্যমান হবে' : '🌐 Visible publicly to all visitors'}
        </span>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-emerald-600/20 transition-all hover:scale-[1.02]"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? (isBn ? 'জমা হচ্ছে...' : 'Posting...') : (isBn ? 'মতামত প্রকাশ করুন' : 'Post Public Feedback')}</span>
        </button>
      </div>
    </form>
  );
}
