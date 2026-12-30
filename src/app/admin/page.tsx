'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { Destination, District, Review, User, Feedback } from '@/types';
import {
  ShieldAlert,
  MapPin,
  MessageSquare,
  MessageSquareHeart,
  Users,
  Plus,
  Trash2,
  Check,
  X,
  Star,
  Lock,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import AdminAICopilot from '@/components/AdminAICopilot';

export default function AdminPage() {
  const { user: currentUser, loading: authLoading, isAdmin } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'destinations' | 'reviews' | 'feedback' | 'users' | 'ai'>('users');
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [refreshingUsers, setRefreshingUsers] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const openSection = (tab: 'destinations' | 'reviews' | 'feedback' | 'users' | 'ai') => {
    setActiveTab(tab);
    requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleRefreshUsers = async () => {
    setRefreshingUsers(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await res.json();
      if (data.users) setUsers(data.users);
    } catch (err) {
      console.error('Refresh users error:', err);
    } finally {
      setRefreshingUsers(false);
    }
  };

  // New Destination Form modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDestName, setNewDestName] = useState('');
  const [newDestNameBn, setNewDestNameBn] = useState('');
  const [newDistrictId, setNewDistrictId] = useState(1);
  const [newCategory, setNewCategory] = useState<'Natural' | 'Historical' | 'Beach' | 'Hills' | 'Cultural' | 'Adventure' | 'Religious'>('Natural');
  const [newDesc, setNewDesc] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newImage, setNewImage] = useState('');
  const [newLat, setNewLat] = useState(23.8103);
  const [newLng, setNewLng] = useState(90.4125);
  const [newDailyCost, setNewDailyCost] = useState(2500);
  const [creatingDest, setCreatingDest] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    async function loadAdminData() {
      try {
        const [destRes, distRes, revRes, fbRes, usersRes] = await Promise.all([
          fetch('/api/destinations'),
          fetch('/api/districts'),
          fetch('/api/reviews'),
          fetch('/api/feedback?includeAll=true', { cache: 'no-store' }),
          fetch('/api/admin/users', { cache: 'no-store' })
        ]);

        const destData = await destRes.json();
        const distData = await distRes.json();
        const revData = await revRes.json();
        const fbData = await fbRes.json();
        const usersData = await usersRes.json();

        if (destData.destinations) setDestinations(destData.destinations);
        if (distData.districts) setDistricts(distData.districts);
        if (revData.reviews) setReviews(revData.reviews);
        if (fbData.feedbacks) setFeedbacks(fbData.feedbacks);
        if (usersData.users) setUsers(usersData.users);
      } catch (err) {
        console.error('Admin load error:', err);
      }
    }
    loadAdminData();
  }, [isAdmin]);

  const handleDeleteDestination = async (id: number) => {
    if (!confirm('Are you sure you want to delete this destination?')) return;
    try {
      const res = await fetch(`/api/destinations/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setDestinations(destinations.filter(d => d.destination_id !== id));
      }
    } catch (err) {
      console.error('Delete destination error:', err);
    }
  };

  const handleUpdateReviewStatus = async (reviewId: number, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ review_id: reviewId, status })
      });
      if (res.ok) {
        setReviews(reviews.map(r => r.review_id === reviewId ? { ...r, status } : r));
      }
    } catch (err) {
      console.error('Update review error:', err);
    }
  };

  const handleUpdateFeedbackStatus = async (feedbackId: number, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch('/api/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback_id: feedbackId, status })
      });
      if (res.ok) {
        setFeedbacks(feedbacks.map(f => f.feedback_id === feedbackId ? { ...f, status } : f));
      }
    } catch (err) {
      console.error('Update feedback error:', err);
    }
  };

  const handleDeleteFeedback = async (feedbackId: number) => {
    if (!confirm('Delete this feedback permanently?')) return;
    try {
      const res = await fetch(`/api/feedback?feedback_id=${feedbackId}`, { method: 'DELETE' });
      if (res.ok) {
        setFeedbacks(feedbacks.filter(f => f.feedback_id !== feedbackId));
      }
    } catch (err) {
      console.error('Delete feedback error:', err);
    }
  };

  const handleDeleteUser = async (member: User) => {
    if (!confirm(`Remove member "${member.name}" (${member.email})? They will no longer be able to log in.`)) return;
    try {
      const res = await fetch(`/api/admin/users?user_id=${member.user_id}`, { method: 'DELETE' });
      if (res.ok) {
        setUsers(users.filter(u => u.user_id !== member.user_id));
      }
    } catch (err) {
      console.error('Delete user error:', err);
    }
  };

  const handleCreateDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingDest(true);
    try {
      const districtObj = districts.find(d => d.district_id === Number(newDistrictId));
      const res = await fetch('/api/destinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination_name: newDestName,
          destination_name_bn: newDestNameBn,
          district_id: Number(newDistrictId),
          district_name: districtObj?.district_name || 'Dhaka',
          category: newCategory,
          description: newDesc,
          description_bn: newDesc,
          location: newLocation,
          image: newImage || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80',
          lat: Number(newLat),
          lng: Number(newLng),
          estimated_cost_per_day: Number(newDailyCost)
        })
      });

      const data = await res.json();
      if (res.ok && data.destination) {
        setDestinations([data.destination, ...destinations]);
        setShowAddModal(false);
        setActiveTab('destinations');
        setNewDestName('');
        setNewDestNameBn('');
        setNewDesc('');
        setNewLocation('');
      }
    } catch (err) {
      console.error('Create dest error:', err);
    } finally {
      setCreatingDest(false);
    }
  };

  if (authLoading) {
    return <div className="p-16 text-center text-xs text-zinc-500">Verifying administrator permissions...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center">
          <Lock className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-100">
          {t('admin_locked_title')}
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          {t('admin_locked_desc')}
        </p>
        <Link
          href="/admin/login"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
        >
          Admin Login
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-bold mb-2">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Administrator Control Hub</span>
          </div>
          <h1 className="text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
            {t('admin_panel')}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t('admin_sub')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Place</span>
        </button>
      </div>

      {/* KPI Quick-Action Cards (click any card to open that section) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <button
          type="button"
          onClick={() => openSection('users')}
          className={`text-left bg-white dark:bg-zinc-900 border-2 p-4 rounded-2xl shadow-sm transition-all cursor-pointer ${
            activeTab === 'users'
              ? 'border-purple-500 ring-2 ring-purple-500/20'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-purple-400'
          }`}
        >
          <div className="text-xs font-medium text-zinc-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-purple-500" />
            <span>Registered People</span>
          </div>
          <div className="text-2xl font-black text-purple-500 mt-1">
            {users.length}
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            {users.filter(u => Boolean(u.last_login_at)).length} signed in • Click to view
          </div>
        </button>

        <button
          type="button"
          onClick={() => openSection('destinations')}
          className={`text-left bg-white dark:bg-zinc-900 border-2 p-4 rounded-2xl shadow-sm transition-all cursor-pointer ${
            activeTab === 'destinations'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-emerald-400'
          }`}
        >
          <div className="text-xs font-medium text-zinc-500 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-500" />
            <span>Destinations</span>
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {destinations.length}
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            {districts.length}/64 districts • Click to view
          </div>
        </button>

        <button
          type="button"
          onClick={() => openSection('reviews')}
          className={`text-left bg-white dark:bg-zinc-900 border-2 p-4 rounded-2xl shadow-sm transition-all cursor-pointer ${
            activeTab === 'reviews'
              ? 'border-amber-500 ring-2 ring-amber-500/20'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-amber-400'
          }`}
        >
          <div className="text-xs font-medium text-zinc-500 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-amber-500" />
            <span>Traveler Reviews</span>
          </div>
          <div className="text-2xl font-black text-amber-500 mt-1">
            {reviews.length}
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            Click to view &amp; moderate
          </div>
        </button>

        <button
          type="button"
          onClick={() => openSection('feedback')}
          className={`text-left bg-white dark:bg-zinc-900 border-2 p-4 rounded-2xl shadow-sm transition-all cursor-pointer ${
            activeTab === 'feedback'
              ? 'border-teal-500 ring-2 ring-teal-500/20'
              : 'border-zinc-200 dark:border-zinc-800 hover:border-teal-400'
          }`}
        >
          <div className="text-xs font-medium text-zinc-500 flex items-center gap-1.5">
            <MessageSquareHeart className="w-3.5 h-3.5 text-teal-500" />
            <span>Feedback</span>
          </div>
          <div className="text-2xl font-black text-teal-500 mt-1">
            {feedbacks.length}
          </div>
          <div className="text-[10px] text-zinc-400 mt-0.5">
            Click to view feedback
          </div>
        </button>

        <button
          type="button"
          onClick={() => openSection('ai')}
          className={`text-left border-2 p-4 rounded-2xl shadow-sm transition-all cursor-pointer flex flex-col justify-between ${
            activeTab === 'ai'
              ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 ring-2 ring-indigo-500/20'
              : 'bg-gradient-to-br from-indigo-50/70 to-emerald-50/50 dark:from-indigo-950/30 dark:to-emerald-950/20 border-indigo-200 dark:border-indigo-800/70 hover:border-indigo-400'
          }`}
        >
          <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Admin AI</span>
          </div>
          <div className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 mt-2">
            Trips, growth &amp; insights
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="text-left bg-emerald-50 dark:bg-emerald-950/30 border-2 border-dashed border-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 p-4 rounded-2xl shadow-sm transition-all cursor-pointer flex flex-col justify-between"
        >
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            <span>Add New Place</span>
          </div>
          <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-2">
            Publish a new destination to Ghurbo64
          </div>
        </button>
      </div>

      {/* Admin Tabs */}
      <div ref={contentRef} className="scroll-mt-20 flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2 overflow-x-auto">
        <button
          onClick={() => openSection('users')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'users'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Registered People ({users.length})</span>
        </button>

        <button
          onClick={() => openSection('destinations')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'destinations'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Destinations ({destinations.length})</span>
        </button>

        <button
          onClick={() => openSection('reviews')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'reviews'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Reviews ({reviews.length})</span>
        </button>

        <button
          onClick={() => openSection('feedback')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'feedback'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
          }`}
        >
          <MessageSquareHeart className="w-3.5 h-3.5" />
          <span>Feedback ({feedbacks.length})</span>
        </button>

        <button
          onClick={() => openSection('ai')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'ai'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-950/50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Admin AI</span>
        </button>
      </div>

      {/* TAB 1: Destinations Table */}
      {activeTab === 'destinations' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/80 text-zinc-500 font-semibold border-b border-zinc-200 dark:border-zinc-700">
                <tr>
                  <th className="p-3.5">Destination</th>
                  <th className="p-3.5">District</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Coordinates</th>
                  <th className="p-3.5">Daily Budget</th>
                  <th className="p-3.5">Rating</th>
                  <th className="p-3.5 text-right">{t('action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {destinations.map((d) => (
                  <tr key={d.destination_id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/50">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={d.image}
                          alt={d.destination_name}
                          className="w-10 h-10 rounded-lg object-cover"
                        />
                        <div>
                          <div className="font-bold text-zinc-900 dark:text-zinc-100">{d.destination_name}</div>
                          <div className="text-[10px] text-zinc-400">{d.location}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 text-zinc-700 dark:text-zinc-300 font-medium">
                      {d.district_name}
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 font-semibold text-[10px]">
                        {d.category}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-zinc-500">
                      {d.lat.toFixed(2)}°, {d.lng.toFixed(2)}°
                    </td>
                    <td className="p-3.5 font-semibold text-zinc-900 dark:text-zinc-100">
                      BDT {d.estimated_cost_per_day}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-1 font-bold text-amber-500">
                        <Star className="w-3.5 h-3.5 fill-amber-500" />
                        <span>{d.avg_rating}</span>
                      </div>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={() => handleDeleteDestination(d.destination_id)}
                        className="p-1.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title={t('delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Review Moderation */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          {reviews.length === 0 ? (
            <div className="text-center py-12 text-zinc-400 text-xs">
              No reviews to moderate at this moment.
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.review_id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100">{rev.user_name}</span>
                    <span className="text-[10px] text-zinc-400">• on {rev.destination_name}</span>
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-amber-500" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">{rev.comment}</p>
                  <div className="text-[10px] text-zinc-400">Date: {rev.review_date}</div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      rev.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                        : rev.status === 'rejected'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                    }`}
                  >
                    {rev.status}
                  </span>
                  <button
                    onClick={() => handleUpdateReviewStatus(rev.review_id, 'approved')}
                    className="p-1.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors"
                    title={t('approve')}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleUpdateReviewStatus(rev.review_id, 'rejected')}
                    className="p-1.5 bg-rose-50 dark:bg-rose-950 text-rose-600 rounded-lg hover:bg-rose-100 transition-colors"
                    title={t('reject')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2.5: Public Traveler Feedback Moderation */}
      {activeTab === 'feedback' && (
        <div className="space-y-4">
          {feedbacks.length === 0 ? (
            <div className="text-center py-12 text-zinc-400 text-xs">
              No traveler feedback submitted yet.
            </div>
          ) : (
            feedbacks.map((fb) => (
              <div
                key={fb.feedback_id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100">{fb.traveler_name}</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">• {fb.trip_name}</span>
                    {fb.trip_type && (
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-500">
                        {fb.trip_type}
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: fb.rating }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-amber-500" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">{fb.comment}</p>
                  <div className="text-[10px] text-zinc-400">
                    Traveled: {fb.travel_date || 'N/A'} • Helpful votes: {fb.helpful_count || 0}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      fb.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                        : fb.status === 'rejected'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                    }`}
                  >
                    {fb.status}
                  </span>
                  <button
                    onClick={() => handleUpdateFeedbackStatus(fb.feedback_id, 'approved')}
                    className="p-1.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors"
                    title={t('approve')}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleUpdateFeedbackStatus(fb.feedback_id, 'rejected')}
                    className="p-1.5 bg-rose-50 dark:bg-rose-950 text-rose-600 rounded-lg hover:bg-rose-100 transition-colors"
                    title={t('reject')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteFeedback(fb.feedback_id)}
                    className="p-1.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    title={t('delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: Members / Followers */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Registered Members &amp; Followers ({users.length})
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Everyone who registers becomes a Member; last login updates automatically each time they sign in.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search name or email..."
                className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-44 sm:w-52"
              />
              <button
                type="button"
                onClick={handleRefreshUsers}
                disabled={refreshingUsers}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingUsers ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/80 text-zinc-500 font-semibold border-b border-zinc-200 dark:border-zinc-700">
                <tr>
                  <th className="p-3.5">Member</th>
                  <th className="p-3.5">Email</th>
                  <th className="p-3.5">Role</th>
                  <th className="p-3.5">Last Login</th>
                  <th className="p-3.5 text-center">Logins</th>
                  <th className="p-3.5">Joined</th>
                  <th className="p-3.5 text-right">{t('action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {users
                  .filter((u) => {
                    const q = memberSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (u.name || '').toLowerCase().includes(q) ||
                      (u.email || '').toLowerCase().includes(q)
                    );
                  })
                  .map((u) => {
                  const isSelf = currentUser && Number(u.user_id) === Number(currentUser.user_id);
                  return (
                    <tr key={u.user_id}>
                      <td className="p-3.5 font-bold text-zinc-900 dark:text-zinc-100">
                        {u.name}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-zinc-500">{u.email}</td>
                      <td className="p-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          u.role === 'admin'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                        }`}>
                          {u.role === 'admin' ? 'Admin' : 'Member'}
                        </span>
                      </td>
                      <td className="p-3.5 text-zinc-500 whitespace-nowrap">
                        {u.last_login_at
                          ? new Date(u.last_login_at).toLocaleString()
                          : 'Not yet'}
                      </td>
                      <td className="p-3.5 text-center font-semibold text-zinc-700 dark:text-zinc-300">
                        {u.login_count ?? 0}
                      </td>
                      <td className="p-3.5 text-zinc-400 whitespace-nowrap">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : 'Active'}
                      </td>
                      <td className="p-3.5 text-right">
                        {!isSelf && (
                          <button
                            onClick={() => handleDeleteUser(u)}
                            className="p-1.5 text-zinc-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            title={t('delete')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Admin AI Copilot */}
      {activeTab === 'ai' && <AdminAICopilot />}

      {/* Modal: Add Destination */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                <span>{t('add_destination')}</span>
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDestination} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300">Destination Name (English)</label>
                <input
                  type="text"
                  value={newDestName}
                  onChange={(e) => setNewDestName(e.target.value)}
                  placeholder="e.g., Kaptai Lake & Subalong Waterfall"
                  className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300">Destination Name (Bangla)</label>
                <input
                  type="text"
                  value={newDestNameBn}
                  onChange={(e) => setNewDestNameBn(e.target.value)}
                  placeholder="উদা: কাপ্তাই হ্রদ ও শুভলং ঝর্ণা"
                  className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">District (from 64)</label>
                  <select
                    value={newDistrictId}
                    onChange={(e) => setNewDistrictId(Number(e.target.value))}
                    className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  >
                    {districts.map((dist) => (
                      <option key={dist.district_id} value={dist.district_id}>
                        {dist.district_name} ({dist.division})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  >
                    <option value="Natural">Natural</option>
                    <option value="Historical">Historical</option>
                    <option value="Beach">Beach</option>
                    <option value="Hills">Hills</option>
                    <option value="Cultural">Cultural</option>
                    <option value="Adventure">Adventure</option>
                    <option value="Religious">Religious</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300">Location Specifics</label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="e.g. Ruilui Para, Baghaichhari"
                  className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newLat}
                    onChange={(e) => setNewLat(Number(e.target.value))}
                    className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newLng}
                    onChange={(e) => setNewLng(Number(e.target.value))}
                    className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">Est. Daily (BDT)</label>
                  <input
                    type="number"
                    value={newDailyCost}
                    onChange={(e) => setNewDailyCost(Number(e.target.value))}
                    className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300">Cover Image URL</label>
                <input
                  type="text"
                  value={newImage}
                  onChange={(e) => setNewImage(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300">Description</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Detailed overview for travelers..."
                  className="w-full px-3 py-2 mt-1 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingDest}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold"
                >
                  {creatingDest ? 'Publishing...' : 'Publish Destination'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
