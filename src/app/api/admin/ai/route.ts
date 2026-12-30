import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import {
  getAllUsers,
  getDestinations,
  getDistricts,
  getReviews,
  getFeedbacks
} from '@/lib/dataService';
import { Destination, District, Feedback, Review, User } from '@/types';

interface AdminContext {
  users: User[];
  destinations: Destination[];
  districts: District[];
  reviews: Review[];
  feedbacks: Feedback[];
  memberCount: number;
  signedInCount: number;
  avgDailyCost: number;
  cheapestDestinations: Destination[];
  missingDistricts: District[];
  pendingReviews: Review[];
  lowRatedReviews: Review[];
  pendingFeedbacks: Feedback[];
  avgFeedbackRating: number;
  topCategories: Array<[string, number]>;
}

function buildContext(
  users: User[],
  destinations: Destination[],
  districts: District[],
  reviews: Review[],
  feedbacks: Feedback[]
): AdminContext {
  const memberCount = users.filter((u) => u.role !== 'admin').length;
  const signedInCount = users.filter((u) => Boolean(u.last_login_at)).length;

  const costs = destinations
    .map((d) => Number(d.estimated_cost_per_day) || 0)
    .filter((n) => n > 0);
  const avgDailyCost = costs.length
    ? Math.round(costs.reduce((a, b) => a + b, 0) / costs.length)
    : 2000;

  const cheapestDestinations = [...destinations]
    .filter((d) => Number(d.estimated_cost_per_day) > 0)
    .sort((a, b) => (a.estimated_cost_per_day || 99999) - (b.estimated_cost_per_day || 99999))
    .slice(0, 6);

  const coveredDistrictIds = new Set(destinations.map((d) => Number(d.district_id)));
  const missingDistricts = districts.filter((d) => !coveredDistrictIds.has(Number(d.district_id)));

  const pendingReviews = reviews.filter((r) => r.status === 'pending');
  const lowRatedReviews = reviews.filter((r) => Number(r.rating) <= 3);
  const pendingFeedbacks = feedbacks.filter((f) => f.status === 'pending');

  const avgFeedbackRating = feedbacks.length
    ? Number((feedbacks.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / feedbacks.length).toFixed(1))
    : 0;

  const catCounts = new Map<string, number>();
  destinations.forEach((d) => {
    catCounts.set(d.category, (catCounts.get(d.category) || 0) + 1);
  });
  const topCategories = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]);

  return {
    users,
    destinations,
    districts,
    reviews,
    feedbacks,
    memberCount,
    signedInCount,
    avgDailyCost,
    cheapestDestinations,
    missingDistricts,
    pendingReviews,
    lowRatedReviews,
    pendingFeedbacks,
    avgFeedbackRating,
    topCategories
  };
}

function detectBengali(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function extractBudget(text: string): number {
  const cleaned = text.replace(/,/g, '');
  const match = cleaned.match(/(\d{3,6})\s*(?:taka|bdt|tk|৳)?/i);
  if (match) {
    const val = Number(match[1]);
    if (val >= 500 && val <= 500000) return val;
  }
  return 5000;
}

function generateAdminFallback(message: string, ctx: AdminContext): { reply: string; suggestions: string[] } {
  const lower = message.toLowerCase();
  const isBn = detectBengali(message);

  // 1. Low-budget trip / package arrangement
  if (/(budget|cheap|low|student|cost|taka|bdt|tk|৳|arrange|package|কমে|বাজেট|টাকা|সস্তা|ট্রিপ|প্যাকেজ)/i.test(lower)) {
    const budget = extractBudget(message);
    const picks = ctx.cheapestDestinations.slice(0, 3);
    const transport = Math.round(budget * 0.30);
    const stay = Math.round(budget * 0.30);
    const food = Math.round(budget * 0.25);
    const activities = Math.max(0, budget - transport - stay - food);

    const pickLines = picks.length
      ? picks
          .map(
            (d, idx) =>
              `• **${idx + 1}. ${d.destination_name}** (${d.district_name}) — ~৳${(d.estimated_cost_per_day || 0).toLocaleString()}/day`
          )
          .join('\n')
      : '• **Old Dhaka Heritage Walk** — ~৳800/day\n• **Srimangal Tea Trail** — ~৳1,500/day\n• **Kuakata Sunrise Trip** — ~৳1,800/day';

    const reply = isBn
      ? `**৳${budget.toLocaleString()} লো-বাজেট ট্রিপ আইডিয়া (Ghurbo64 ডেটা অনুযায়ী):**\n\n` +
        `**সেরা সাশ্রয়ী গন্তব্যসমূহ:**\n${pickLines}\n\n` +
        `**প্রস্তাবিত খরচ বিভাজন:**\n` +
        `• যাতায়াত (বাস/ট্রেন + লোকাল): **৳${transport.toLocaleString()}**\n` +
        `• থাকা (বাজেট গেস্টহাউস/শেয়ার্ড রুম): **৳${stay.toLocaleString()}**\n` +
        `• খাবার (লোকাল রেস্তোরাঁ): **৳${food.toLocaleString()}**\n` +
        `• এন্ট্রি/বোট/অতিরিক্ত: **৳${activities.toLocaleString()}**\n\n` +
        `**অ্যাডমিন টিপ:** ৪–৬ জনের **স্টুডেন্ট গ্রুপ প্যাকেজ** করলে শেয়ার্ড রিজার্ভ গাড়ি ও রুমের খরচ আরও ২০–৩০% কমে যাবে!`
      : `**Low-Budget Trip Plan under ৳${budget.toLocaleString()}** *(from your live Ghurbo64 destinations)*:\n\n` +
        `**Best Low-Cost Picks:**\n${pickLines}\n\n` +
        `**Recommended Split (per person):**\n` +
        `• **Transport** (non-AC bus/train + local CNG): **৳${transport.toLocaleString()}**\n` +
        `• **Stay** (shared guesthouse / hostel): **৳${stay.toLocaleString()}**\n` +
        `• **Food** (local eateries & breakfast): **৳${food.toLocaleString()}**\n` +
        `• **Activities & Buffer** (boats/entry tickets): **৳${activities.toLocaleString()}**\n\n` +
        `**Pro Admin Idea:** Bundle this as a **Weekend Student Group Trip (4–6 people)** — splitting local transport & rooms drops the real cost by ~25% and encourages members to invite friends!`;

    return {
      reply,
      suggestions: [
        'Write a Facebook promo post for this budget trip',
        'Arrange a 2-day couple trip under ৳8,000',
        'How to get more university students to register?'
      ]
    };
  }

  // 2. Growth / Getting more users & members
  if (/(grow|user|member|follower|traffic|more|marketing|market|promote|audience|register|signup|বাড়াবো|মেম্বার|ইউজার|প্রমোট|ফলোয়ার)/i.test(lower)) {
    const reply = isBn
      ? `**Ghurbo64-এ আরও বেশি মেম্বার বাড়ানোর ৭টি কার্যকর উপায়**\n` +
        `*(বর্তমান অবস্থা: **${ctx.users.length}** মোট ইউজার, **${ctx.memberCount}** মেম্বার, **${ctx.destinations.length}** ডেস্টিনেশন)*\n\n` +
        `• **১. “₹/৳৫,০০০-এ ট্রিপ” রিলস সিরিজ:** TikTok/Facebook Reels-এ ২০–৩০ সেকেন্ডের বাজেট ব্রেকডাউন দিয়ে বায়োতে **ghurbo64.vercel.app/ai-trip** লিংক দিন।\n` +
        `• **২. ইউনিভার্সিটি ট্রাভেল ক্লাব পার্টনারশিপ:** DU, BUET, SUST, RU, CU ট্রাভেল গ্রুপে ফ্রি AI ট্রিপ প্ল্যানার শেয়ার করুন।\n` +
        `• **৩. ফটোগ্রাফি কনটেস্ট:** “সেরা বাংলাদেশ ভ্রমণ ছবি” প্রতিযোগিতা — অংশগ্রহণের শর্ত শুধু Ghurbo64-এ ফ্রি রেজিস্ট্রেশন ও রিভিউ।\n` +
        `• **৪. ৬৪ জেলা চ্যালেঞ্জ:** প্রতি সপ্তাহে একটি নতুন জেলা ফিচার করুন (এখনো **${ctx.missingDistricts.length}টি জেলায়** নতুন স্পট যোগ করা বাকি!)।\n` +
        `• **৫. শেয়ারেবল ট্রিপ কার্ড:** সদস্যদের AI ইটিনারারি স্ক্রিনশট/লিংক ফেসবুক ট্রাভেল গ্রুপে শেয়ার করতে উৎসাহিত করুন।`
      : `**7 High-Impact Ways to Grow Ghurbo64 Members**\n` +
        `*(Live snapshot: **${ctx.users.length}** total users · **${ctx.memberCount}** members · **${ctx.signedInCount}** signed in · **${ctx.destinations.length}** places)*\n\n` +
        `• **1. Short "Under ৳5,000" Reels/TikToks:** Post 20-second cost breakdowns of Bangladesh spots (e.g., *"Cox's Bazar for ৳4,500?"*) linking straight to \`ghurbo64.vercel.app/ai-trip\`.\n` +
        `• **2. University Travel Clubs:** Share Ghurbo64 inside Dhaka, Chattogram, Sylhet & Rajshahi campus travel groups — students love free AI budget planners.\n` +
        `• **3. Review-to-Feature Spotlight:** Promise members who register and post a photo review a shoutout on the homepage/social page.\n` +
        `• **4. "64 District Challenge" Content:** You still have **${ctx.missingDistricts.length} districts** without a listed destination — ask followers *"Which hidden spot in [District] should we add next?"* to spark comments.\n` +
        `• **5. Bilingual SEO Blog/Posts:** Post simple guides in both **English & Bangla** (e.g., *Sajek tour cost 2026*, *সেন্ট মার্টিন যাওয়ার উপায়*) — low competition on Google.\n` +
        `• **6. WhatsApp / Facebook Group Loops:** Turn every weekend trip into a group link so 1 member brings 4–5 friends to register.\n` +
        `• **7. Member-Only Perks:** Remind guests that only registered members save their **AI trip history**, post verified reviews, and sync favorites.`;

    return {
      reply,
      suggestions: [
        'Write a viral Facebook post in EN & Bangla',
        'Which districts are missing destinations right now?',
        'Suggest a weekend student trip under ৳5,000'
      ]
    };
  }

  // 3. Missing districts / content gap / new place suggestion
  if (/(district|missing|gap|new place|add place|suggest place|spot|cover|জেলা|নতুন স্থান|কোন জেলা|মিসিং)/i.test(lower)) {
    const sampleMissing = ctx.missingDistricts.slice(0, 10);
    const missingText = sampleMissing.length
      ? sampleMissing.map((d) => `• **${d.district_name}** (${d.division})`).join('\n')
      : '• All 64 districts already have at least 1 destination! 🎉';

    const reply = isBn
      ? `**৬৪ জেলা কভারেজ রিপোর্ট (লাইভ):**\n` +
        `• মোট জেলা: **${ctx.districts.length}/64**\n` +
        `• এখনো ডেস্টিনেশন নেই: **${ctx.missingDistricts.length}টি জেলা**\n\n` +
        `**আগে যে জেলাগুলোতে স্পট যোগ করবেন:**\n${missingText}\n\n` +
        `**“Add New Place”-এর জন্য ১টি রেডি আইডিয়া:**\n` +
        `• **নাম (EN):** Nilachal & Chimbuk Viewpoint\n` +
        `• **নাম (BN):** নীলাচল ও চিম্বুক ভিউপয়েন্ট\n` +
        `• **ক্যাটাগরি:** Hills | **দৈনিক বাজেট:** ৳2,200\n` +
        `• **Lat / Lng:** \`22.1674\` / \`92.2121\``
      : `**Live 64-District Coverage Report:**\n` +
        `• Total Destinations: **${ctx.destinations.length}** across **${ctx.districts.length - ctx.missingDistricts.length}/64** districts\n` +
        `• Missing Districts: **${ctx.missingDistricts.length}** districts still have **0** places listed\n\n` +
        `**Priority Missing Districts to Add First:**\n${missingText}\n\n` +
        `**Ready-to-Add Unique Hidden Gem:**\n` +
        `• **Name (EN):** Birishiri Ceramic Hills (Sada Mati Pahar)\n` +
        `• **Name (BN):** বিরিশিরি সাদা মাটির পাহাড়\n` +
        `• **District:** Netrokona | **Category:** Natural | **Daily Cost:** ৳1,800\n` +
        `• **Coordinates:** \`25.1342, 90.6656\`\n` +
        `• **Why add it:** Hugely popular with budget travelers & photographers, very few guides cover real transport costs!`;

    return {
      reply,
      suggestions: [
        'Draft another hidden gem place for Add New Place',
        'Write a Facebook post asking followers for hidden spots',
        'Arrange a low-budget trip under ৳5,000'
      ]
    };
  }

  // 4. Reviews & Feedback insights
  if (/(review|feedback|rating|moderate|sentiment|comment|রিভিউ|ফিডব্যাক|রেটিং)/i.test(lower)) {
    const reply =
      `**Live Reviews & Feedback Insights:**\n\n` +
      `• **Destination Reviews:** **${ctx.reviews.length}** total (**${ctx.pendingReviews.length}** pending · **${ctx.lowRatedReviews.length}** rated ≤ 3★)\n` +
      `• **Public Feedback:** **${ctx.feedbacks.length}** total (**${ctx.pendingFeedbacks.length}** pending · **${ctx.avgFeedbackRating || 'N/A'}★** average)\n\n` +
      `**Actionable Recommendations:**\n` +
      `• ${ctx.pendingReviews.length > 0 || ctx.pendingFeedbacks.length > 0 ? `Review **${ctx.pendingReviews.length + ctx.pendingFeedbacks.length} pending item(s)** to keep trust high.` : 'Great job — zero pending items waiting for moderation!'}\n` +
      `• ${ctx.lowRatedReviews.length > 0 ? `Check the **${ctx.lowRatedReviews.length} review(s) ≤ 3★** for real traveler pain points (hotel prices, transport tips, safety updates).` : 'All reviews are 4★–5★ — screenshot top reviews for social proof on Facebook!'}\n` +
      `• **Quick Reply Template for Positive Reviews:**\n` +
      `  *"Thank you for exploring with Ghurbo64! Your tips help fellow travelers across Bangladesh plan smarter trips. Safe travels!"*`;

    return {
      reply,
      suggestions: [
        'Write a social media post featuring top reviews',
        'How to get more members to post reviews?',
        'Check missing districts and new place ideas'
      ]
    };
  }

  // 5. Social media promo / captions / marketing copy
  if (/(social|facebook|instagram|tiktok|post|caption|promo|campaign|ad|copy|পোস্ট|ক্যাপশন|ফেসবুক|মার্কেটিং)/i.test(lower)) {
    const reply =
      `**Ready-to-Post Social Promo Copy (EN + বাংলা):**\n\n` +
      `**Facebook / Instagram Caption (English):**\n` +
      `Planning a Bangladesh trip on a tight budget? Don't guess your costs! Use **Ghurbo64 AI Trip Planner** to explore **${ctx.destinations.length}+ spots** across **64 districts**, check live weather & maps, and save your own itinerary — 100% free.\n` +
      `👉 Join **${ctx.memberCount}+ members** today: **https://ghurbo64.vercel.app/register**\n` +
      `#Ghurbo64 #BangladeshTravel #BudgetTripBD #Explore64Districts\n\n` +
      `**বাংলা ক্যাপশন:**\n` +
      `বাজেটের মধ্যে বাংলাদেশের ৬৪ জেলা ঘুরতে চান? **Ghurbo64 AI Trip Planner**-এ আপনার বাজেট ও দিন লিখুন — সাথে সাথে পেয়ে যান পূর্ণাঙ্গ ভ্রমণ প্ল্যান, আবহাওয়া ও ম্যাপ!\n` +
      `👉 আজই ফ্রি মেম্বার হোন: **https://ghurbo64.vercel.app/register**\n` +
      `#Ghurbo64 #ঘুরবো৬৪ #বাংলাদেশভ্রমণ #বাজেটট্রিপ\n\n` +
      `**Bonus Reel Hook (first 3 seconds):**\n` +
      `*"Stop overpaying for Cox's Bazar & Sajek — here's a ৳5,000 AI plan!"*`;

    return {
      reply,
      suggestions: [
        'How to get more users with ₹/৳5,000 budget reels?',
        'Suggest a weekend student trip under ৳5,000',
        'Give me another hidden place to add'
      ]
    };
  }

  // 6. Draft a new place / destination entry
  if (/(draft|template|hidden gem|unique|idea|description|ড্রাফট|নতুন জায়গা)/i.test(lower)) {
    const ideas = [
      {
        en: 'Tanguar Haor & Niladri Lake',
        bn: 'টাঙ্গুয়ার হাওর ও নীলাদ্রি লেক',
        dist: 'Sunamganj',
        cat: 'Natural',
        cost: 2400,
        lat: 25.1843,
        lng: 91.2133,
        desc: 'UNESCO Ramsar wetland with crystal-clear turquoise lake views, houseboat stays, and unforgettable sunset reflections in Sunamganj.'
      },
      {
        en: 'Debotakhum Trail',
        bn: 'দেবতাখুম ট্রেইল',
        dist: 'Bandarban',
        cat: 'Adventure',
        cost: 2600,
        lat: 22.1426,
        lng: 92.3401,
        desc: 'Emerald canyon adventure accessed by bamboo raft in Roangchhari — one of Bangladesh’s most thrilling day treks.'
      },
      {
        en: 'Kantajew Terracotta Temple',
        bn: 'কান্তজিউ মন্দির',
        dist: 'Dinajpur',
        cat: 'Historical',
        cost: 1500,
        lat: 25.7925,
        lng: 88.6681,
        desc: '18th-century masterpiece famous for thousands of intricate terracotta plaques depicting epics and Bengal heritage.'
      }
    ];
    const pick = ideas[Math.floor(Date.now() / 1000) % ideas.length];

    return {
      reply:
        `**Ready-to-Paste Destination Draft (for "Add New Place"):**\n\n` +
        `• **Name (EN):** ${pick.en}\n` +
        `• **Name (BN):** ${pick.bn}\n` +
        `• **District:** ${pick.dist}\n` +
        `• **Category:** ${pick.cat}\n` +
        `• **Est. Daily Budget:** ৳${pick.cost.toLocaleString()}\n` +
        `• **Latitude / Longitude:** \`${pick.lat}\` / \`${pick.lng}\`\n` +
        `• **Description:** ${pick.desc}\n\n` +
        `Click the green **+ Add New Place** button at the top of this page to publish it straight to Ghurbo64!`,
      suggestions: [
        'Which districts are missing destinations?',
        'Write a promo post for this new destination',
        'Arrange a low-budget trip under ৳5,000'
      ]
    };
  }

  // Default executive overview
  const topCatText = ctx.topCategories
    .slice(0, 3)
    .map(([c, n]) => `${c} (${n})`)
    .join(', ');

  return {
    reply:
      `**Ghurbo64 Admin AI Copilot — Live Overview**\n\n` +
      `• **Registered Users:** **${ctx.users.length}** (${ctx.memberCount} members · ${ctx.signedInCount} signed in)\n` +
      `• **Destinations:** **${ctx.destinations.length}** · Avg daily cost: **৳${ctx.avgDailyCost.toLocaleString()}**\n` +
      `• **District Coverage:** **${ctx.districts.length - ctx.missingDistricts.length}/64** (**${ctx.missingDistricts.length}** remaining)\n` +
      `• **Reviews & Feedback:** **${ctx.reviews.length}** reviews · **${ctx.feedbacks.length}** feedback (${ctx.avgFeedbackRating || 'N/A'}★ avg)\n` +
      `• **Top Categories:** ${topCatText || 'N/A'}\n\n` +
      `Ask me anything — I can **arrange low-budget trips**, suggest **how to grow more members**, find **missing districts**, write **Facebook/TikTok posts in EN & Bangla**, analyze **reviews**, or **draft new places** ready to publish!`,
    suggestions: [
      'Arrange a low-budget trip under ৳5,000',
      'How can I get more registered members?',
      'Which districts are missing destinations?',
      'Write a Facebook promo post (EN & Bangla)'
    ]
  };
}

async function generateWithGemini(
  message: string,
  history: Array<{ role: string; content: string }>,
  ctx: AdminContext
): Promise<{ reply: string; suggestions: string[] } | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const isBn = detectBengali(message);
  const recentHistory = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Admin' : 'AdminAI'}: ${m.content}`)
    .join('\n');

  const cheapestList = ctx.cheapestDestinations
    .map((d) => `${d.destination_name} (${d.district_name}, ৳${d.estimated_cost_per_day}/day)`)
    .join('; ');

  const missingSample = ctx.missingDistricts
    .slice(0, 12)
    .map((d) => `${d.district_name} (${d.division})`)
    .join(', ');

  const prompt = `You are the private Admin AI Copilot for **Ghurbo64**, a Bangladesh travel platform covering 64 districts (live at https://ghurbo64.vercel.app).
Help the Admin with strategy, growth, low-budget trip planning, marketing copy, review analysis, missing district gaps, and ready-to-publish destination drafts.
${isBn ? 'Reply in natural, clear Bengali (বাংলা).' : 'Reply in clear, practical, energetic English.'}

LIVE GHURBO64 DATA:
- Total Users: ${ctx.users.length} (${ctx.memberCount} members, ${ctx.signedInCount} signed in)
- Total Destinations: ${ctx.destinations.length} (avg daily cost: ৳${ctx.avgDailyCost})
- Covered Districts: ${ctx.districts.length - ctx.missingDistricts.length}/64 (${ctx.missingDistricts.length} missing: ${missingSample || 'none'})
- Cheapest Destinations: ${cheapestList || 'N/A'}
- Reviews: ${ctx.reviews.length} (${ctx.pendingReviews.length} pending, ${ctx.lowRatedReviews.length} rated <= 3 stars)
- Public Feedback: ${ctx.feedbacks.length} (${ctx.avgFeedbackRating}★ average, ${ctx.pendingFeedbacks.length} pending)

Return ONLY valid JSON:
{"reply": "markdown string with **bold** and short bullet points", "suggestions": ["follow-up 1", "follow-up 2", "follow-up 3"]}

Recent conversation:
${recentHistory || '(New chat)'}

Admin message: "${message}"`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.7
          }
        })
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const parsed = JSON.parse(rawText);
    if (typeof parsed?.reply === 'string' && parsed.reply.trim()) {
      return {
        reply: parsed.reply.trim(),
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4) : []
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized. Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const message = String(body?.message || '').trim();
    const history = Array.isArray(body?.history) ? body.history : [];

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const [users, destinations, districts, reviews, feedbacks] = await Promise.all([
      getAllUsers(),
      getDestinations(),
      getDistricts(),
      getReviews(),
      getFeedbacks(true)
    ]);

    const ctx = buildContext(users, destinations, districts, reviews, feedbacks);
    const aiResult = (await generateWithGemini(message, history, ctx)) || generateAdminFallback(message, ctx);

    return NextResponse.json({
      reply: aiResult.reply,
      suggestions: aiResult.suggestions,
      stats: {
        users: ctx.users.length,
        destinations: ctx.destinations.length,
        missingDistricts: ctx.missingDistricts.length,
        reviews: ctx.reviews.length,
        feedbacks: ctx.feedbacks.length
      }
    });
  } catch (error) {
    console.error('Admin AI error:', error);
    return NextResponse.json({ error: 'Admin AI failed to respond' }, { status: 500 });
  }
}
