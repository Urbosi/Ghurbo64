import { connectToDatabase } from './mongodb';
import DistrictModel from '../models/District';
import DestinationModel from '../models/Destination';
import UserModel from '../models/User';
import ReviewModel from '../models/Review';
import FavoriteModel from '../models/Favorite';
import TripModel from '../models/Trip';
import AITripModel from '../models/AITrip';
import AIConversationModel from '../models/AIConversation';
import FeedbackModel from '../models/Feedback';
import { readLocalStore, writeLocalStore } from './localStore';

import { BANGLADESH_DISTRICTS } from '../data/bangladeshDistricts';
import { INITIAL_DESTINATIONS } from '../data/destinationsData';
import { INITIAL_USERS, INITIAL_REVIEWS, INITIAL_FAVORITES, INITIAL_TRIPS, INITIAL_FEEDBACKS } from '../data/mockData';
import { District, Destination, User, Review, Favorite, Trip, AITrip, AIConversation, AIChatMessage, Feedback } from '../types';

// In-memory + local JSON fallback stores (allows the app to persist immediately even without MongoDB running)
const _persisted = readLocalStore();

declare global {
  // eslint-disable-next-line no-var
  var __ghurbo64MemUsers: User[] | undefined;
}

function getSyncedMemUsers(): User[] {
  const fromDisk = readLocalStore().users;
  if (Array.isArray(fromDisk) && fromDisk.length > 0) {
    global.__ghurbo64MemUsers = fromDisk;
    return fromDisk;
  }
  if (!global.__ghurbo64MemUsers) {
    global.__ghurbo64MemUsers = Array.isArray(_persisted.users) && _persisted.users.length > 0
      ? _persisted.users
      : [...INITIAL_USERS];
  }
  return global.__ghurbo64MemUsers;
}

let memDistricts: District[] = [...BANGLADESH_DISTRICTS];
let memDestinations: Destination[] = [...INITIAL_DESTINATIONS];
let memUsers: User[] = getSyncedMemUsers();
let memReviews: Review[] = [...INITIAL_REVIEWS];
let memFavorites: Favorite[] = [...INITIAL_FAVORITES];
let memTrips: Trip[] = [...INITIAL_TRIPS];
let memAITrips: AITrip[] = Array.isArray(_persisted.aiTrips) ? _persisted.aiTrips : [];
let memAIConversations: AIConversation[] = Array.isArray(_persisted.aiConversations) ? _persisted.aiConversations : [];
let memFeedbacks: Feedback[] = Array.isArray(_persisted.feedbacks) && _persisted.feedbacks.length > 0
  ? _persisted.feedbacks
  : [...INITIAL_FEEDBACKS];

let hasSeededMongo = false;

export async function ensureDataSeeded() {
  const { isConnected } = await connectToDatabase();
  if (!isConnected || hasSeededMongo) return;

  try {
    const districtCount = await DistrictModel.countDocuments();
    if (districtCount === 0) {
      await DistrictModel.insertMany(BANGLADESH_DISTRICTS);
      console.log('Seeded 64 Bangladesh districts into MongoDB.');
    }

    const destinationCount = await DestinationModel.countDocuments();
    if (destinationCount === 0) {
      await DestinationModel.insertMany(INITIAL_DESTINATIONS);
      console.log('Seeded initial destinations into MongoDB.');
    } else {
      // Idempotently ensure new Religious and Adventure & Safari destinations (126+) exist and Kantajir Mandir (115) is categorized as Religious
      const existingIds = new Set(
        (await DestinationModel.find({}, { destination_id: 1 }).lean()).map((d: any) => Number(d.destination_id))
      );
      const missingNew = INITIAL_DESTINATIONS.filter(
        (d) => d.destination_id >= 126 && !existingIds.has(Number(d.destination_id))
      );
      if (missingNew.length > 0) {
        try {
          await DestinationModel.insertMany(missingNew, { ordered: false });
          console.log(`Added ${missingNew.length} new destinations into MongoDB.`);
        } catch {
          // Ignore duplicate key races across concurrent cold-start requests
        }
      }
      await DestinationModel.updateOne(
        { destination_id: 115 },
        {
          $set: {
            category: 'Religious',
            destination_name: 'Kantajew Terracotta Temple (Kantajir Mandir)',
            destination_name_bn: 'কান্তজিউ মন্দির (কান্তজীর মন্দির)'
          }
        }
      );
      // Sync unique authentic local images (/images/*) for all seeded destinations
      const imageBulkOps = INITIAL_DESTINATIONS.filter((d) => d.image.startsWith('/images/')).map((d) => ({
        updateOne: {
          filter: { destination_id: d.destination_id, image: { $ne: d.image } },
          update: { $set: { image: d.image } }
        }
      }));
      if (imageBulkOps.length > 0) {
        await DestinationModel.bulkWrite(imageBulkOps, { ordered: false });
      }
    }

    const userCount = await UserModel.countDocuments();
    if (userCount === 0) {
      await UserModel.insertMany(INITIAL_USERS);
      console.log('Seeded default admin and traveler users into MongoDB.');
    }

    const reviewCount = await ReviewModel.countDocuments();
    if (reviewCount === 0) {
      await ReviewModel.insertMany(INITIAL_REVIEWS);
    }

    const feedbackCount = await FeedbackModel.countDocuments();
    if (feedbackCount === 0) {
      await FeedbackModel.insertMany(INITIAL_FEEDBACKS);
    }

    hasSeededMongo = true;
  } catch (err) {
    console.error('Seeding MongoDB error (falling back to memory):', err);
  }
}

// =================== DISTRICTS ===================
export async function getDistricts(): Promise<District[]> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await ensureDataSeeded();
      const docs = await DistrictModel.find().lean();
      if (docs.length > 0) return docs as unknown as District[];
    } catch {
      // fallback
    }
  }
  return memDistricts;
}

export async function getDistrictById(id: number): Promise<District | null> {
  const districts = await getDistricts();
  return districts.find(d => d.district_id === id) || null;
}

// =================== DESTINATIONS ===================
export async function getDestinations(filters?: {
  district_id?: number;
  category?: string;
  search?: string;
  division?: string;
}): Promise<Destination[]> {
  const { isConnected } = await connectToDatabase();
  let list = memDestinations;

  if (isConnected) {
    try {
      await ensureDataSeeded();
      const docs = await DestinationModel.find().lean();
      if (docs.length > 0) list = docs as unknown as Destination[];
    } catch {
      // fallback
    }
  }

  return list.filter(dest => {
    if (filters?.district_id && dest.district_id !== Number(filters.district_id)) {
      return false;
    }
    if (filters?.category && filters.category !== 'All' && dest.category !== filters.category) {
      return false;
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      const match =
        dest.destination_name.toLowerCase().includes(q) ||
        (dest.destination_name_bn && dest.destination_name_bn.includes(q)) ||
        (dest.district_name && dest.district_name.toLowerCase().includes(q)) ||
        dest.description.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });
}

export async function getDestinationById(id: number): Promise<Destination | null> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await DestinationModel.findOne({ destination_id: id }).lean();
      if (doc) return doc as unknown as Destination;
    } catch {
      // fallback
    }
  }
  return memDestinations.find(d => d.destination_id === id) || null;
}

export async function createDestination(destData: Partial<Destination>): Promise<Destination> {
  const newId = Date.now();
  const newDest: Destination = {
    destination_id: newId,
    district_id: Number(destData.district_id) || 1,
    district_name: destData.district_name || 'Dhaka',
    destination_name: destData.destination_name || 'New Destination',
    destination_name_bn: destData.destination_name_bn || '',
    category: (destData.category as any) || 'Natural',
    description: destData.description || '',
    description_bn: destData.description_bn || '',
    location: destData.location || '',
    image: destData.image || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80',
    lat: Number(destData.lat) || 23.8103,
    lng: Number(destData.lng) || 90.4125,
    avg_rating: 5.0,
    rating_count: 1,
    estimated_cost_per_day: Number(destData.estimated_cost_per_day) || 2500
  };

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await DestinationModel.create(newDest);
      return doc.toObject() as Destination;
    } catch {
      // fallback
    }
  }

  memDestinations.unshift(newDest);
  return newDest;
}

export async function deleteDestination(id: number): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await DestinationModel.deleteOne({ destination_id: id });
    } catch {}
  }
  memDestinations = memDestinations.filter(d => d.destination_id !== id);
  return true;
}

// =================== USERS & AUTH ===================
export async function findUserByEmail(email: string): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await ensureDataSeeded();
      const doc = await UserModel.findOne({ email: normalizedEmail }).lean();
      if (doc) return doc as unknown as User;
    } catch {}
  }

  memUsers = getSyncedMemUsers();
  return memUsers.find(u => u.email.trim().toLowerCase() === normalizedEmail) || null;
}

export async function createUser(userData: {
  name: string;
  email: string;
  password?: string;
  role?: 'traveler' | 'admin';
  preferred_language?: 'en' | 'bn';
}): Promise<User> {
  const normalizedEmail = userData.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const newUser: User = {
    user_id: Date.now(),
    name: userData.name.trim(),
    email: normalizedEmail,
    password: userData.password,
    role: userData.role || 'traveler',
    preferred_language: userData.preferred_language || 'en',
    created_at: nowIso,
    last_login_at: nowIso,
    login_count: 1
  };

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await ensureDataSeeded();
      const doc = await UserModel.create(newUser);
      return doc.toObject() as User;
    } catch (err) {
      console.error('MongoDB createUser failed:', err instanceof Error ? err.message : err);
    }
  }

  memUsers = getSyncedMemUsers();
  memUsers = [...memUsers.filter(u => u.email.trim().toLowerCase() !== normalizedEmail), newUser];
  global.__ghurbo64MemUsers = memUsers;
  writeLocalStore({ users: memUsers });
  return newUser;
}

export async function getAllUsers(): Promise<User[]> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await ensureDataSeeded();
      const docs = await UserModel.find()
        .select('-password')
        .sort({ last_login_at: -1, created_at: -1 })
        .lean();
      if (docs.length > 0) return docs as unknown as User[];
    } catch {}
  }

  memUsers = getSyncedMemUsers();
  return [...memUsers]
    .sort((a, b) => {
      const tA = new Date(a.last_login_at || a.created_at || 0).getTime() || 0;
      const tB = new Date(b.last_login_at || b.created_at || 0).getTime() || 0;
      return tB - tA;
    })
    .map(({ password, ...rest }) => rest as User);
}

export async function recordUserLogin(email: string): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  const now = new Date();

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await UserModel.findOneAndUpdate(
        { email: normalizedEmail },
        { $set: { last_login_at: now }, $inc: { login_count: 1 } },
        { new: true }
      ).lean();
      if (doc) return doc as unknown as User;
    } catch (err) {
      console.error('MongoDB recordUserLogin failed:', err instanceof Error ? err.message : err);
    }
  }

  memUsers = getSyncedMemUsers();
  const idx = memUsers.findIndex(u => u.email.trim().toLowerCase() === normalizedEmail);
  if (idx >= 0) {
    memUsers[idx] = {
      ...memUsers[idx],
      last_login_at: now.toISOString(),
      login_count: (memUsers[idx].login_count || 0) + 1
    };
    global.__ghurbo64MemUsers = memUsers;
    writeLocalStore({ users: memUsers });
    return memUsers[idx];
  }
  return null;
}

export async function deleteUser(userId: number): Promise<boolean> {
  const numId = Number(userId);
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await UserModel.deleteOne({ user_id: numId });
    } catch (err) {
      console.error('MongoDB deleteUser failed:', err instanceof Error ? err.message : err);
    }
  }

  memUsers = getSyncedMemUsers().filter(u => Number(u.user_id) !== numId);
  global.__ghurbo64MemUsers = memUsers;
  writeLocalStore({ users: memUsers });
  return true;
}

export async function promoteUserToAdmin(email: string): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await UserModel.findOneAndUpdate(
        { email: normalizedEmail },
        { $set: { role: 'admin' } },
        { new: true }
      ).lean();
      if (doc) return doc as unknown as User;
    } catch (err) {
      console.error('MongoDB promoteUserToAdmin failed:', err instanceof Error ? err.message : err);
    }
  }

  memUsers = getSyncedMemUsers();
  const idx = memUsers.findIndex(u => u.email.trim().toLowerCase() === normalizedEmail);
  if (idx >= 0) {
    memUsers[idx] = { ...memUsers[idx], role: 'admin' };
    global.__ghurbo64MemUsers = memUsers;
    writeLocalStore({ users: memUsers });
    return memUsers[idx];
  }
  return null;
}

// =================== REVIEWS ===================
export async function getReviews(destinationId?: number): Promise<Review[]> {
  const { isConnected } = await connectToDatabase();
  let list = memReviews;

  if (isConnected) {
    try {
      const query = destinationId ? { destination_id: destinationId } : {};
      const docs = await ReviewModel.find(query).lean();
      if (docs.length > 0) list = docs as unknown as Review[];
    } catch {}
  }

  if (destinationId) {
    return list.filter(r => r.destination_id === Number(destinationId));
  }
  return list;
}

export async function createReview(reviewData: {
  user_id: number | string;
  user_name?: string;
  destination_id: number;
  destination_name?: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const newReview: Review = {
    review_id: Date.now(),
    user_id: reviewData.user_id,
    user_name: reviewData.user_name || 'Traveler',
    destination_id: Number(reviewData.destination_id),
    destination_name: reviewData.destination_name || '',
    rating: Number(reviewData.rating),
    comment: reviewData.comment,
    review_date: new Date().toISOString().split('T')[0],
    status: 'approved'
  };

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await ReviewModel.create(newReview);
      return doc.toObject() as Review;
    } catch {}
  }

  memReviews.unshift(newReview);
  const dest = memDestinations.find(d => d.destination_id === newReview.destination_id);
  if (dest) {
    const newCount = dest.rating_count + 1;
    dest.avg_rating = Number((((dest.avg_rating * dest.rating_count) + newReview.rating) / newCount).toFixed(1));
    dest.rating_count = newCount;
  }
  return newReview;
}

export async function updateReviewStatus(reviewId: number, status: 'pending' | 'approved' | 'rejected'): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await ReviewModel.updateOne({ review_id: reviewId }, { $set: { status } });
    } catch {}
  }
  const found = memReviews.find(r => r.review_id === reviewId);
  if (found) found.status = status;
  return true;
}

// =================== FAVORITES ===================
export async function getFavorites(userId: number | string): Promise<Destination[]> {
  const { isConnected } = await connectToDatabase();
  let userFavs = memFavorites.filter(f => String(f.user_id) === String(userId));

  if (isConnected) {
    try {
      const docs = await FavoriteModel.find({ user_id: userId }).lean();
      if (docs.length > 0) userFavs = docs as unknown as Favorite[];
    } catch {}
  }

  const destIds = userFavs.map(f => f.destination_id);
  const allDestinations = await getDestinations();
  return allDestinations.filter(d => destIds.includes(d.destination_id));
}

export async function toggleFavorite(userId: number | string, destinationId: number): Promise<{ isFavorited: boolean }> {
  const numDestId = Number(destinationId);
  const existsIndex = memFavorites.findIndex(f => String(f.user_id) === String(userId) && f.destination_id === numDestId);

  const { isConnected } = await connectToDatabase();

  if (existsIndex >= 0) {
    memFavorites.splice(existsIndex, 1);
    if (isConnected) {
      try {
        await FavoriteModel.deleteOne({ user_id: userId, destination_id: numDestId });
      } catch {}
    }
    return { isFavorited: false };
  } else {
    const newFav: Favorite = {
      favorite_id: Date.now(),
      user_id: userId,
      destination_id: numDestId,
      created_at: new Date().toISOString()
    };
    memFavorites.push(newFav);
    if (isConnected) {
      try {
        await FavoriteModel.create(newFav);
      } catch {}
    }
    return { isFavorited: true };
  }
}

// =================== TRIPS ===================
export async function getTrips(userId?: number | string): Promise<Trip[]> {
  const { isConnected } = await connectToDatabase();
  let list = memTrips;

  if (isConnected) {
    try {
      const query = userId ? { user_id: userId } : {};
      const docs = await TripModel.find(query).lean();
      if (docs.length > 0) list = docs as unknown as Trip[];
    } catch {}
  }

  if (userId) {
    return list.filter(t => String(t.user_id) === String(userId));
  }
  return list;
}

export async function createTrip(tripData: Partial<Trip>): Promise<Trip> {
  const newTrip: Trip = {
    trip_id: Date.now(),
    user_id: tripData.user_id || 2,
    trip_name: tripData.trip_name || 'My Bangladesh Vacation',
    start_date: tripData.start_date || new Date().toISOString().split('T')[0],
    end_date: tripData.end_date || new Date().toISOString().split('T')[0],
    budget: Number(tripData.budget) || 10000,
    number_of_travelers: Number(tripData.number_of_travelers) || 1,
    destinations: tripData.destinations || [],
    packing_checklist: tripData.packing_checklist || [],
    estimated_expenses: tripData.estimated_expenses || {
      accommodation: 4000,
      transport: 3000,
      food: 2000,
      activities: 1000,
      total: 10000
    },
    created_at: new Date().toISOString()
  };

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await TripModel.create(newTrip);
      return doc.toObject() as Trip;
    } catch {}
  }

  memTrips.unshift(newTrip);
  return newTrip;
}

export async function updateTrip(tripId: number, updates: Partial<Trip>): Promise<Trip | null> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await TripModel.findOneAndUpdate(
        { trip_id: tripId },
        { $set: updates },
        { new: true }
      ).lean();
      if (doc) return doc as unknown as Trip;
    } catch {}
  }

  const idx = memTrips.findIndex(t => t.trip_id === tripId);
  if (idx >= 0) {
    memTrips[idx] = { ...memTrips[idx], ...updates };
    return memTrips[idx];
  }
  return null;
}

export async function deleteTrip(tripId: number): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await TripModel.deleteOne({ trip_id: tripId });
    } catch {}
  }
  memTrips = memTrips.filter(t => t.trip_id !== tripId);
  return true;
}

// =================== AI TRIPS ===================
export async function getAITrips(userId?: number | string): Promise<AITrip[]> {
  const { isConnected } = await connectToDatabase();
  let list = memAITrips;

  if (isConnected) {
    try {
      const query = userId ? { user_id: userId } : {};
      const docs = await AITripModel.find(query).sort({ pinned: -1, created_at: -1 }).lean();
      if (docs.length > 0) list = docs as unknown as AITrip[];
    } catch {}
  }

  const filtered = userId
    ? list.filter(t => String(t.user_id) === String(userId))
    : list;

  return [...filtered].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tB - tA;
  });
}

export async function saveAITrip(data: Partial<AITrip>): Promise<AITrip> {
  const record: AITrip = {
    ai_trip_id: Date.now(),
    user_id: data.user_id || 'guest',
    title: data.title || data.destination_preference || 'Custom Trip Plan',
    pinned: Boolean(data.pinned),
    budget: Number(data.budget) || 15000,
    travel_days: Number(data.travel_days) || 3,
    number_of_travelers: Number(data.number_of_travelers) || 2,
    interests: data.interests || 'Nature and Culture',
    destination_preference: data.destination_preference || '',
    language: data.language || 'en',
    generated_itinerary: data.generated_itinerary || '',
    created_at: new Date().toISOString()
  };

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await AITripModel.create(record);
      return doc.toObject() as AITrip;
    } catch {}
  }

  memAITrips.unshift(record);
  writeLocalStore({ aiTrips: memAITrips });
  return record;
}

export async function updateAITrip(
  aiTripId: number,
  updates: Partial<Pick<AITrip, 'title' | 'pinned'>>
): Promise<AITrip | null> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await AITripModel.findOneAndUpdate(
        { ai_trip_id: aiTripId },
        { $set: updates },
        { new: true }
      ).lean();
      if (doc) return doc as unknown as AITrip;
    } catch {}
  }

  const idx = memAITrips.findIndex(t => t.ai_trip_id === aiTripId);
  if (idx >= 0) {
    memAITrips[idx] = { ...memAITrips[idx], ...updates };
    writeLocalStore({ aiTrips: memAITrips });
    return memAITrips[idx];
  }
  return null;
}

export async function deleteAITrip(aiTripId: number): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await AITripModel.deleteOne({ ai_trip_id: aiTripId });
    } catch {}
  }
  memAITrips = memAITrips.filter(t => t.ai_trip_id !== aiTripId);
  writeLocalStore({ aiTrips: memAITrips });
  return true;
}

export async function clearAITrips(userId?: number | string): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      if (userId) {
        await AITripModel.deleteMany({ user_id: userId });
      } else {
        await AITripModel.deleteMany({});
      }
    } catch {}
  }
  memAITrips = userId
    ? memAITrips.filter(t => String(t.user_id) !== String(userId))
    : [];
  writeLocalStore({ aiTrips: memAITrips });
  return true;
}

// =================== AI CHAT CONVERSATIONS ===================
export async function getAIConversations(userId?: number | string): Promise<AIConversation[]> {
  const { isConnected } = await connectToDatabase();
  let list = memAIConversations;

  if (isConnected) {
    try {
      const query = userId ? { user_id: userId } : {};
      const docs = await AIConversationModel.find(query).lean();
      if (docs.length > 0) list = docs as unknown as AIConversation[];
    } catch {}
  }

  const filtered = userId
    ? list.filter(c => String(c.user_id) === String(userId))
    : list;

  return [...filtered].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    const tA = new Date(a.updated_at || a.created_at).getTime() || 0;
    const tB = new Date(b.updated_at || b.created_at).getTime() || 0;
    return tB - tA;
  });
}

export async function getAIConversationById(conversationId: number): Promise<AIConversation | null> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await AIConversationModel.findOne({ conversation_id: conversationId }).lean();
      if (doc) return doc as unknown as AIConversation;
    } catch {}
  }
  return memAIConversations.find(c => c.conversation_id === conversationId) || null;
}

export async function saveAIConversationMessages(params: {
  conversation_id?: number;
  user_id: number | string;
  title?: string;
  language?: 'en' | 'bn';
  newMessages: AIChatMessage[];
  budget?: number;
  travel_days?: number;
  number_of_travelers?: number;
}): Promise<AIConversation> {
  const now = new Date().toISOString();
  const lastAssistant = [...params.newMessages].reverse().find(m => m.role === 'assistant');
  const lastPreview = (lastAssistant?.content || params.newMessages[params.newMessages.length - 1]?.content || '')
    .replace(/\*\*/g, '')
    .replace(/\n+/g, ' ')
    .trim()
    .slice(0, 90);

  const { isConnected } = await connectToDatabase();

  if (params.conversation_id) {
    const existing = await getAIConversationById(params.conversation_id);
    if (existing) {
      const mergedMessages = [...(existing.messages || []), ...params.newMessages];
      const updates: Partial<AIConversation> = {
        messages: mergedMessages,
        last_message: lastPreview,
        updated_at: now
      };
      if (params.budget) updates.budget = params.budget;
      if (params.travel_days) updates.travel_days = params.travel_days;
      if (params.number_of_travelers) updates.number_of_travelers = params.number_of_travelers;

      if (isConnected) {
        try {
          const doc = await AIConversationModel.findOneAndUpdate(
            { conversation_id: params.conversation_id },
            { $set: updates },
            { new: true }
          ).lean();
          if (doc) return doc as unknown as AIConversation;
        } catch {}
      }

      const idx = memAIConversations.findIndex(c => c.conversation_id === params.conversation_id);
      if (idx >= 0) {
        memAIConversations[idx] = { ...memAIConversations[idx], ...updates };
        writeLocalStore({ aiConversations: memAIConversations });
        return memAIConversations[idx];
      }
    }
  }

  const record: AIConversation = {
    conversation_id: params.conversation_id || Date.now(),
    user_id: params.user_id || 'guest',
    title: params.title || 'New Chat',
    pinned: false,
    language: params.language || 'en',
    messages: params.newMessages,
    last_message: lastPreview,
    budget: params.budget,
    travel_days: params.travel_days,
    number_of_travelers: params.number_of_travelers,
    created_at: now,
    updated_at: now
  };

  if (isConnected) {
    try {
      const doc = await AIConversationModel.create(record);
      return doc.toObject() as AIConversation;
    } catch {}
  }

  memAIConversations.unshift(record);
  writeLocalStore({ aiConversations: memAIConversations });
  return record;
}

export async function updateAIConversation(
  conversationId: number,
  updates: Partial<Pick<AIConversation, 'title' | 'pinned'>>
): Promise<AIConversation | null> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await AIConversationModel.findOneAndUpdate(
        { conversation_id: conversationId },
        { $set: { ...updates, updated_at: new Date().toISOString() } },
        { new: true }
      ).lean();
      if (doc) return doc as unknown as AIConversation;
    } catch {}
  }

  const idx = memAIConversations.findIndex(c => c.conversation_id === conversationId);
  if (idx >= 0) {
    memAIConversations[idx] = {
      ...memAIConversations[idx],
      ...updates,
      updated_at: new Date().toISOString()
    };
    writeLocalStore({ aiConversations: memAIConversations });
    return memAIConversations[idx];
  }
  return null;
}

export async function deleteAIConversation(conversationId: number): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await AIConversationModel.deleteOne({ conversation_id: conversationId });
    } catch {}
  }
  memAIConversations = memAIConversations.filter(c => c.conversation_id !== conversationId);
  writeLocalStore({ aiConversations: memAIConversations });
  return true;
}

export async function clearAIConversations(userId?: number | string): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      if (userId) {
        await AIConversationModel.deleteMany({ user_id: userId });
      } else {
        await AIConversationModel.deleteMany({});
      }
    } catch {}
  }
  memAIConversations = userId
    ? memAIConversations.filter(c => String(c.user_id) !== String(userId))
    : [];
  writeLocalStore({ aiConversations: memAIConversations });
  return true;
}

// =================== TRAVELER FEEDBACK ===================
export async function getFeedbacks(includeAll = false): Promise<Feedback[]> {
  const { isConnected } = await connectToDatabase();
  let list = memFeedbacks;

  if (isConnected) {
    try {
      await ensureDataSeeded();
      const query = includeAll ? {} : { status: 'approved' };
      const docs = await FeedbackModel.find(query).lean();
      if (docs.length > 0) list = docs as unknown as Feedback[];
    } catch {}
  }

  const filtered = includeAll ? list : list.filter(f => f.status === 'approved');
  return [...filtered].sort((a, b) => {
    const tA = new Date(a.created_at).getTime() || 0;
    const tB = new Date(b.created_at).getTime() || 0;
    return tB - tA;
  });
}

export async function createFeedback(data: {
  user_id: number | string;
  traveler_name: string;
  trip_name: string;
  destination_id?: number;
  trip_type?: 'Solo' | 'Couple' | 'Family' | 'Friends';
  travel_date?: string;
  rating: number;
  comment: string;
}): Promise<Feedback> {
  const newFeedback: Feedback = {
    feedback_id: Date.now(),
    user_id: data.user_id,
    traveler_name: data.traveler_name.trim() || 'Traveler',
    trip_name: data.trip_name.trim() || 'Ghurbo64 Bangladesh Trip',
    destination_id: data.destination_id ? Number(data.destination_id) : undefined,
    trip_type: data.trip_type || 'Friends',
    travel_date: data.travel_date || new Date().toISOString().split('T')[0],
    rating: Math.max(1, Math.min(5, Math.round(Number(data.rating) || 5))),
    comment: data.comment.trim(),
    helpful_count: 0,
    created_at: new Date().toISOString(),
    status: 'approved'
  };

  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await FeedbackModel.create(newFeedback);
      return doc.toObject() as Feedback;
    } catch {}
  }

  memFeedbacks.unshift(newFeedback);
  writeLocalStore({ feedbacks: memFeedbacks });
  return newFeedback;
}

export async function markFeedbackHelpful(feedbackId: number): Promise<Feedback | null> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      const doc = await FeedbackModel.findOneAndUpdate(
        { feedback_id: feedbackId },
        { $inc: { helpful_count: 1 } },
        { new: true }
      ).lean();
      if (doc) return doc as unknown as Feedback;
    } catch {}
  }

  const found = memFeedbacks.find(f => f.feedback_id === feedbackId);
  if (found) {
    found.helpful_count = (found.helpful_count || 0) + 1;
    writeLocalStore({ feedbacks: memFeedbacks });
    return found;
  }
  return null;
}

export async function updateFeedbackStatus(
  feedbackId: number,
  status: 'pending' | 'approved' | 'rejected'
): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await FeedbackModel.updateOne({ feedback_id: feedbackId }, { $set: { status } });
    } catch {}
  }
  const found = memFeedbacks.find(f => f.feedback_id === feedbackId);
  if (found) {
    found.status = status;
    writeLocalStore({ feedbacks: memFeedbacks });
  }
  return true;
}

export async function deleteFeedback(feedbackId: number): Promise<boolean> {
  const { isConnected } = await connectToDatabase();
  if (isConnected) {
    try {
      await FeedbackModel.deleteOne({ feedback_id: feedbackId });
    } catch {}
  }
  memFeedbacks = memFeedbacks.filter(f => f.feedback_id !== feedbackId);
  writeLocalStore({ feedbacks: memFeedbacks });
  return true;
}
