import { INITIAL_DESTINATIONS } from '@/data/destinationsData';
import { BANGLADESH_DISTRICTS } from '@/data/bangladeshDistricts';
import { Destination, District, GeneratedItinerary, Language } from '@/types';

export interface ChatEngineResult {
  type: 'chat' | 'itinerary';
  reply: string;
  suggestions: string[];
  intent: string;
  extractedParams?: {
    destination: string;
    days: number;
    budget: number;
    travelers: number;
    interests: string;
  };
}

export function getGreetingByHour(hour: number, isBn: boolean): string {
  if (hour >= 5 && hour < 12) return isBn ? 'সুপ্রভাত!' : 'Good morning!';
  if (hour >= 12 && hour < 17) return isBn ? 'শুভ অপরাহ্ন!' : 'Good afternoon!';
  if (hour >= 17 && hour < 21) return isBn ? 'শুভ সন্ধ্যা!' : 'Good evening!';
  return isBn ? 'হ্যালো!' : 'Hello!';
}

export function getBangladeshHour(clientHour?: number): number {
  if (typeof clientHour === 'number' && clientHour >= 0 && clientHour <= 23) {
    return Math.floor(clientHour);
  }
  const now = new Date();
  return (now.getUTCHours() + 6) % 24;
}

export function detectLanguage(text: string, fallback: Language): Language {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[a-zA-Z]/.test(text)) return 'en';
  return fallback;
}

export function deriveConversationTitle(
  text: string,
  options?: { isItinerary?: boolean; destination?: string; days?: number }
): string {
  if (options?.isItinerary && options.destination) {
    const d = options.days ? ` • ${options.days}D` : '';
    const cleanDest = options.destination.trim().slice(0, 34);
    return `${cleanDest}${d}`;
  }
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return capitalized.length > 42 ? `${capitalized.slice(0, 39)}...` : capitalized;
}

function findMatchingDestination(lower: string): Destination | undefined {
  return INITIAL_DESTINATIONS.find((d) => {
    const enName = d.destination_name.toLowerCase();
    const firstWord = enName.split(/[\s,&-]+/)[0];
    const dist = (d.district_name || '').toLowerCase();
    const bnName = d.destination_name_bn || '';
    return (
      lower.includes(enName) ||
      (firstWord.length >= 4 && lower.includes(firstWord)) ||
      (dist.length >= 4 && lower.includes(dist)) ||
      (bnName && bnName.split(/\s+/).some((w) => w.length >= 3 && lower.includes(w)))
    );
  });
}

function findMatchingDistrict(lower: string): District | undefined {
  return BANGLADESH_DISTRICTS.find((d) => {
    const en = d.district_name.toLowerCase();
    const bn = d.district_name_bn || '';
    return (
      (en.length >= 4 && lower.includes(en)) ||
      (bn && bn.length >= 2 && lower.includes(bn))
    );
  });
}

function extractNumericParams(text: string): {
  days?: number;
  budget?: number;
  travelers?: number;
} {
  const lower = text.toLowerCase();
  const result: { days?: number; budget?: number; travelers?: number } = {};

  const dayMatch = lower.match(/(\d{1,2})\s*(?:day|days|d\b|দিন|দিনের)/i);
  if (dayMatch) {
    result.days = Math.max(1, Math.min(14, Number(dayMatch[1])));
  }

  const kMatch = lower.match(/(?:budget|under|with|৳|bdt|tk)?\s*(\d{1,3})\s*k\b/i);
  const fullBudgetMatch = lower.match(/(?:budget|under|with|৳|bdt|tk)\s*(\d[\d,]{3,6})/i);
  if (fullBudgetMatch) {
    result.budget = Number(fullBudgetMatch[1].replace(/,/g, ''));
  } else if (kMatch && Number(kMatch[1]) >= 2) {
    result.budget = Number(kMatch[1]) * 1000;
  }

  if (/\bsolo\b|alone|একাই/.test(lower)) {
    result.travelers = 1;
  } else if (/\bcouple\b|honeymoon|two of us|দুজনে|কাপল/.test(lower)) {
    result.travelers = 2;
  } else {
    const peopleMatch = lower.match(/(\d{1,2})\s*(?:people|persons|travelers|friends|member|members|জন)/i);
    if (peopleMatch) {
      result.travelers = Math.max(1, Math.min(20, Number(peopleMatch[1])));
    }
  }

  return result;
}

export function generateSmartItinerary(params: {
  budget: number;
  days: number;
  travelers: number;
  interests: string;
  preference: string;
  language: Language;
}): GeneratedItinerary {
  const { budget, days, travelers, interests, preference, language } = params;
  const dailyBudget = Math.round(budget / days);
  const pref = preference.toLowerCase();
  const isBn = language === 'bn';

  let template: {
    base: string;
    stay: string;
    meals: string;
    activities: string[][];
  };

  if (pref.includes('sajek') || pref.includes('khagrachhari')) {
    template = isBn
      ? {
          base: 'সাজেক ভ্যালি ও খাগড়াছড়ি',
          stay: 'মেঘকাব্য / রুইলুই পাড়া ইকো কটেজ',
          meals: 'পাহাড়ি চালের ভাত, বাঁশ চিকেন, পাহাড়ি কমলা ও বারবিকিউ ডিনার',
          activities: [
            ['খাগড়াছড়ি থেকে চান্দের গাড়িতে আর্মি এসকর্টে সাজেক যাত্রা', 'কটেজে চেক-ইন এবং রুইলুই পাড়া ভ্রমণ', 'হেলিপ্যাড থেকে মেঘের ভেলায় সূর্যাস্ত উপভোগ'],
            ['কংলাক পাড়া থেকে ভোরে সূর্যোদয় ও মেঘের সমুদ্র দর্শন', 'লুসাই হেরিটেজ ভিলেজ ভ্রমণ', 'সন্ধ্যায় ক্যাম্পফায়ার ও বারবিকিউ'],
            ['আলুটিলা রহস্যময় গুহা ও রিছাং ঝর্ণায় স্নান', 'খাগড়াছড়ি জেলা সদরে দুপুরের খাবার', 'ঢাকার উদ্দেশ্যে ফিরতি যাত্রা']
          ]
        }
      : {
          base: 'Sajek Valley & Khagrachhari',
          stay: 'Resort RungRang or Megh Kabbo Eco Cottage in Ruilui Para',
          meals: 'Jhum rice, Bamboo Chicken, fresh hill oranges, and evening hilltop BBQ.',
          activities: [
            ['Morning Chander Gari (4WD) escort from Dighinala to Sajek', 'Check-in at valley-view eco cottage', 'Sunset view from Ruilui Para Helipad'],
            ['Sunrise above the sea of clouds from Konglak Para peak', 'Explore Lusai heritage village', 'Bonfire and local barbecue dinner'],
            ['Visit Alutila Mysterious Cave with bamboo torches', 'Cool dip at Risang Waterfall', 'Return journey via Khagrachhari town']
          ]
        };
  } else if (pref.includes('bandarban') || pref.includes('nilgiri') || pref.includes('nafakhum')) {
    template = isBn
      ? {
          base: 'বান্দরবান, নীলগিরি ও নাফাখুম',
          stay: 'সাইরু / নীলগিরি হিল রিসোর্ট বা থানচি ইকো লজ',
          meals: 'মারমা মুন্ডি, জুমের সবজি, পাহাড়ি মুরগি ও তাজা পেঁপে',
          activities: [
            ['বান্দরবান শহরে পৌঁছে মেঘলা ও নীলাচল দর্শন', 'স্বর্ণ মন্দির (বুদ্ধ ধাতু জাদি) পরিদর্শন', 'সন্ধ্যায় স্থানীয় মার্কেটে ভ্রমণ'],
            ['নীলগিরি ও চিম্বুক পাহাড়ে মেঘের ভেলায় সকাল', 'থানচির উদ্দেশ্যে পাহাড়ি আঁকাবাঁকা পথে যাত্রা', 'সাঙ্গু নদীতে নৌভ্রমণ'],
            ['রেমাক্রি হয়ে নাফাখুম জলপ্রপাতে ট্রেকিং', 'স্বচ্ছ পাহাড়ি জলে স্নান ও ফটোগ্রাফি', 'বান্দরবান ফিরে রাতের কোচে যাত্রা']
          ]
        }
      : {
          base: 'Bandarban, Nilgiri & Thanchi',
          stay: 'Nilgiri Hill Resort / Hillside Eco Lodge',
          meals: 'Authentic Marma Mundi noodles, Jhum vegetables, and hill-style chicken curry.',
          activities: [
            ['Explore Nilachal clouds viewpoint & Meghla Tourist Complex', 'Visit Golden Temple (Buddha Dhatu Jadi)', 'Evening stroll at Bandarban local craft market'],
            ['Early morning scenic drive to Chimbuk & Nilgiri peak', 'Descend to Thanchi along winding mountain roads', 'Engine boat cruise up the emerald Sangu River'],
            ['Guided trek from Remakri to majestic Nafakhum Waterfall', 'River swimming & nature photography', 'Return to Bandarban town for overnight coach']
          ]
        };
  } else if (pref.includes('cox') || pref.includes('martin') || pref.includes('beach') || pref.includes('kuakata')) {
    template = isBn
      ? {
          base: 'কক্সবাজার ও সেন্ট মার্টিন প্রবাল দ্বীপ',
          stay: 'মেরিন ড্রাইভ সী-ভিউ রিসোর্ট ও সেন্ট মার্টিন বিচ কটেজ',
          meals: 'রূপচাঁদা মাছ ভাজা, সামুদ্রিক কাঁকড়া, বার্মিজ আচার ও তাজা ডাব',
          activities: [
            ['কক্সবাজার পৌঁছে লাবণী ও সুগন্ধা সৈকতে বিচ ওয়াচিং', 'সৈকত মার্কেটে সামুদ্রিক মাছ ভাজা ডিনার', 'সমুদ্রতীরে রাতের হাঁটাহাঁটি'],
            ['৮০ কিমি মেরিন ড্রাইভ ধরে ইনানী ও হিমছড়ি ঝর্ণা ভ্রমণ', 'পাটুয়ারটেক পাথুরে সৈকতে সূর্যাস্ত', 'রাতের বিশ্রাম'],
            ['টেকনাফ থেকে জাহাজে সেন্ট মার্টিন প্রবাল দ্বীপে যাত্রা', 'ছেঁড়া দ্বীপে প্রবাল ও নীল জলরাশি উপভোগ', 'নারকেল বাগানের মাঝে সাইক্লিং ও বিচ বারবিকিউ']
          ]
        }
      : {
          base: "Cox's Bazar, Marine Drive & Saint Martin's",
          stay: 'Marine Drive Sea-View Resort & Coral Beach Eco-Cottage',
          meals: 'Crispy Rupchanda Fry, grilled red snapper BBQ, fresh green coconut, and Burmese pickles.',
          activities: [
            ['Morning arrival & check-in near Kolatoli', 'Afternoon swim at Laboni Point beach', 'Fresh seafood dinner at Sugandha Beach market'],
            ['Scenic open-jeep drive along 80km Marine Drive', 'Explore coral boulders at Inani & Patuartek Beach', 'Himchari hill climb for sunset panorama'],
            ["Cruise ship voyage to Saint Martin's Coral Island", 'Boat trip to Chera Dwip & snorkeling', 'Beachfront seafood BBQ under starry skies']
          ]
        };
  } else if (pref.includes('haor') || pref.includes('sylhet') || pref.includes('sreemangal') || pref.includes('ratargul')) {
    template = isBn
      ? {
          base: 'সিলেট ও টাঙ্গুয়ার হাওর',
          stay: 'টাঙ্গুয়ার হাওর বিলাসবহুল হাউসবোট / সিলেট ইকো রিসোর্ট',
          meals: 'হাওরের তাজা বোয়াল-চিতল মাছ, সাতকরা মাংস ও হাঁসের মাংস ভোজ',
          activities: [
            ['তাহিরপুর ঘাট থেকে লাক্সারি হাউসবোটে যাত্রা', 'টাঙ্গুয়ার হাওরের স্বচ্ছ জলে নৌভ্রমণ ও ওয়াচটাওয়ার দর্শন', 'যাদুকাটা নদী ও বারিক্কা টিলায় সূর্যাস্ত'],
            ['শিমুল বাগান ও লাকমাছড়া ঝর্ণা ভ্রমণ', 'হাউসবোটে স্থানীয় হাঁসের মাংস ও হাওরের মাছ ভোজ', 'রাতের আকাশ ও জ্যোৎস্না উপভোগ'],
            ['রাতারগুল সোয়াম্প ফরেস্ট ও জাফলং ভ্রমণ', 'স্থানীয় চা-বাগান ও ঐতিহ্যবাহী বাজার দর্শন', 'ঢাকার উদ্দেশ্যে ফিরতি যাত্রা']
          ]
        }
      : {
          base: 'Sylhet & Tanguar Haor',
          stay: 'Luxury Wooden Houseboat on Tanguar Haor / Sylhet Eco Resort',
          meals: 'Fresh haor fish (Boal/Chital), Shatkora beef curry, and traditional duck roast.',
          activities: [
            ['Board traditional wooden houseboat at Tahirpur', 'Cruise across Tanguar Haor wetland sanctuary', 'Swim in crystal-clear Jadukata River below Barikka Tila'],
            ['Visit Shimul Bagan & Lakmachhara stream', 'Cruise Ratargul Freshwater Swamp Forest by country boat', 'Sunset photography along emerald hills'],
            ['Explore Jaflong stone river & Khasia village', 'Taste authentic local Sylheti cuisine', 'Evening train/bus return journey']
          ]
        };
  } else if (pref.includes('tetulia') || pref.includes('panchagarh') || pref.includes('rangpur') || pref.includes('dinajpur') || pref.includes('bogura')) {
    template = isBn
      ? {
          base: 'উত্তরবঙ্গ ঐতিহ্য ও তেঁতুলিয়া কাঞ্চনজঙ্ঘা',
          stay: 'তেঁতুলিয়া ডাকবাংলো / দিনাজপুর পর্যটন মোটেল',
          meals: 'বগুড়ার শাহী দই, কাটারিভোগ চালের খিচুড়ি ও তেঁতুলিয়ার অর্গানিক চা',
          activities: [
            ['ভোরের আলোয় তেঁতুলিয়া থেকে হিমালয়ের কাঞ্চনজঙ্ঘা দর্শন', 'বাংলাবান্ধা জিরো পয়েন্ট ও সমতলের চা বাগান', 'মহানন্দা নদীর তীরে বিকেল'],
            ['দিনাজপুরের কান্তজিউ পোড়ামাটির মন্দির পরিদর্শন', 'রামসাগর জাতীয় উদ্যানে ভ্রমণ', 'ঐতিহাসিক তাজহাট রাজবাড়ি'],
            ['প্রাচীন পুণ্ড্রনগরী মহাস্থানগড় ও জাদুঘর ভ্রমণ', 'বগুড়ার আসল দই ও মিষ্টি স্বাদ গ্রহণ', 'ঢাকায় ফিরতি যাত্রা']
          ]
        }
      : {
          base: 'North Bengal Heritage & Tetulia Kanchenjunga',
          stay: 'Tetulia Eco Lodge / Dinajpur Parjatan Motel',
          meals: 'Bogura Shahi Doi, Kataribhog rice khichuri, and organic Tetulia green tea.',
          activities: [
            ['Dawn viewing of Mount Kanchenjunga from Tetulia', 'Walk through flatland organic tea estates & BanglaBandha Zero Point', 'Sunset along Mahananda Riverbank'],
            ['Admire terracotta reliefs at 18th-century Kantajew Temple', 'Picnic & walk at Ramsagar National Park', 'Explore Tajhat Palace Museum in Rangpur'],
            ['Tour 3rd-century BC Mahasthangarh citadel & museum in Bogura', 'Taste authentic Bogura Doi', 'Evening return journey']
          ]
        };
  } else if (pref.includes('sundarban') || pref.includes('bagerhat') || pref.includes('khulna')) {
    template = isBn
      ? {
          base: 'সুন্দরবন ও বাগেরহাট ঐতিহ্য',
          stay: 'সুন্দরবন ট্যুরিস্ট ক্রুজ ভেসেল / ইকো রিসোর্ট',
          meals: 'চুইঝাল মাংস, গলদা চিংড়ি, সুন্দরবনের খাঁটি মধু ও ভুনা খিচুড়ি',
          activities: [
            ['খুলনা/মোংলা ঘাট থেকে ফরেস্ট ক্রুজারে যাত্রা', 'করমজল বন্যপ্রাণী কেন্দ্র ও ম্যানগ্রোভ ট্রেইল', 'নিরিবিলি খালের ভেতর দিয়ে নৌকা ভ্রমণ'],
            ['কটকা অভয়ারণ্যে ওয়াচটাওয়ার থেকে চিত্রা হরিণ ও প্রকৃতি দর্শন', 'জামতলা সমুদ্র সৈকতে হাঁটা', 'ক্রুজ ডেকে রাতের খাবার'],
            ['ইউনেস্কো বিশ্ব ঐতিহ্য বাগেরহাটের ষাট গম্বুজ মসজিদ পরিদর্শন', 'খান জাহান আলীর মাজার ও দীঘি দেখা', 'পদ্মা সেতু হয়ে ঢাকায় প্রত্যাবর্তন']
          ]
        }
      : {
          base: 'Sundarbans & Bagerhat Heritage',
          stay: 'Forest Tourist Cruise Vessel / Royal Eco-Camp',
          meals: 'Khulna Chui Jhal curry, fresh Golda prawn, wild Sundarbans honey, and deck BBQ.',
          activities: [
            ['Board forest cruiser from Khulna/Mongla port', 'Silent cruise through narrow mangrove creeks', 'Spot spotted deer and crocodiles at Karamjol'],
            ['Watchtower wildlife trek at Kotka Sanctuary', 'Walk Jamtola secluded mangrove beach', 'Traditional dinner under stars on cruise deck'],
            ['Visit 15th-century UNESCO Sixty Dome Mosque in Bagerhat', 'Explore Khan Jahan Ali shrine', 'Return via Padma Bridge']
          ]
        };
  } else {
    const cleanBase = preference.trim() || (isBn ? 'বাংলাদেশ ভ্রমণ' : 'Bangladesh Explorer');
    const matchedDest = findMatchingDestination(pref);
    const matchedDist = findMatchingDistrict(pref);
    const label = matchedDest
      ? (isBn ? matchedDest.destination_name_bn : matchedDest.destination_name)
      : matchedDist
      ? (isBn ? matchedDist.district_name_bn : `${matchedDist.district_name} District`)
      : cleanBase;
    const foods = matchedDest?.local_food?.join(', ') || (isBn ? 'স্থানীয় ঐতিহ্যবাহী খাবার ও মৌসুমি ফল' : 'Authentic local regional dishes and seasonal specialties');
    const transport = matchedDest?.how_to_get_there?.[0]?.route || (isBn ? 'বাস/ট্রেনে প্রধান কেন্দ্র পর্যন্ত যাত্রা' : 'Intercity bus or train to the main hub');

    template = isBn
      ? {
          base: label,
          stay: `${label}-এর স্থানীয় ইকো রিসোর্ট বা মানসম্মত হোটেল`,
          meals: foods,
          activities: [
            [`যাত্রা ও পৌঁছে চেক-ইন (${transport})`, `${label}-এর প্রধান দর্শনীয় স্থান ভ্রমণ`, 'স্থানীয় বাজারে সান্ধ্যকালীন ভ্রমণ ও খাবার'],
            ['সকালে জনপ্রিয় প্রকৃতি ও ঐতিহ্যবাহী স্পট পরিদর্শন', 'ফটোগ্রাফি ও স্থানীয় সংস্কৃতি উপভোগ', 'প্রশান্তিময় বিকেল ও স্থানীয় খাবার'],
            ['সকালের শান্ত পরিবেশে শেষ মুহূর্তের ঘোরাঘুরি', 'স্থানীয় স্মারক কেনাকাটা', 'ফিরতি যাত্রার প্রস্তুতি ও প্রত্যাবর্তন']
          ]
        }
      : {
          base: label,
          stay: `Boutique Hotel or Eco-Resort near ${label}`,
          meals: foods,
          activities: [
            [`Travel & check-in (${transport})`, `Explore top highlights around ${label}`, 'Evening walk & authentic local dinner'],
            [`Morning sightseeing & scenic viewpoints in ${label}`, 'Immerse in local heritage, markets, and photography', 'Relaxing sunset & regional dining'],
            ['Early morning exploration of nearby hidden gems', 'Pick up local crafts or specialties', 'Comfortable return journey home']
          ]
        };
  }

  const dayPlans = [];
  for (let i = 1; i <= days; i++) {
    const actIndex = (i - 1) % template.activities.length;
    dayPlans.push({
      day: i,
      title: isBn ? `দিন ${i}: ${template.base} অন্বেষণ` : `Day ${i}: Exploring ${template.base}`,
      activities: template.activities[actIndex],
      meals: template.meals,
      stay: template.stay,
      estimated_cost: dailyBudget
    });
  }

  return {
    summary: isBn
      ? `${travelers} জন ভ্রমণকারীর জন্য ${template.base}-এ ${days} দিনের বিশেষ ভ্রমণ সূচি (বাজেট: ৳${budget.toLocaleString()})। আগ্রহ: ${interests}`
      : `Tailored ${days}-Day Itinerary for ${template.base} (${travelers} traveler${travelers > 1 ? 's' : ''}) within BDT ${budget.toLocaleString()}. Focus: ${interests}.`,
    total_estimated_budget: budget,
    base_location: template.base,
    powered_by: 'smart-engine',
    days: dayPlans,
    travel_tips: isBn
      ? [
          'পার্বত্য চট্টগ্রাম ও সীমান্তবর্তী এলাকায় ভ্রমণের জন্য মূল জাতীয় পরিচয়পত্র (NID) বা পাসপোর্ট সাথে রাখুন।',
          'শীতকাল ও সরকারি ছুটির দিনে (নভেম্বর–মার্চ) চান্দের গাড়ি, হাউসবোট ও রিসোর্ট আগে থেকে বুকিং করুন।',
          'হাওর ও দুর্গম পাহাড়ি এলাকায় এটিএম সুবিধা সীমিত, তাই পর্যাপ্ত নগদ টাকা সাথে রাখুন।',
          'স্থানীয় সংস্কৃতি ও প্রকৃতির প্রতি শ্রদ্ধাশীল থাকুন এবং কোথাও প্লাস্টিক বর্জ্য ফেলবেন না।'
        ]
      : [
          'Carry valid National ID (NID) or Passport for Hill Tracts and border security checkposts.',
          'Book Chander Gari (4WD jeeps), houseboats, and resorts ahead during peak season (Nov–Mar).',
          'Keep sufficient cash in BDT; ATM coverage is limited in remote haor and hill areas.',
          'Respect indigenous cultures and keep nature sanctuaries plastic-free.'
        ]
  };
}

export function processChatMessage(
  rawMessage: string,
  options: { language: Language; localHour?: number; defaultBudget?: number; defaultDays?: number; defaultTravelers?: number }
): ChatEngineResult {
  const message = rawMessage.trim();
  const lower = message.toLowerCase();
  const lang = detectLanguage(message, options.language);
  const isBn = lang === 'bn';
  const hour = getBangladeshHour(options.localHour);
  const greeting = getGreetingByHour(hour, isBn);

  // 1. GREETINGS (hi, hello, hey, salam, good morning, etc.)
  const isGreetingOnly = /^(hi+|hello+|hey+|helo+|hlo|yo|hola|greetings|good\s*(morning|afternoon|evening|day)|assalamu?\s*alaikum|salam|wsalam|হাই|হ্যালো|হেলো|সালাম|আসসালামু\s*আলাইকুম|সুপ্রভাত|শুভ\s*(অপরাহ্ন|সন্ধ্যা))[\s!.?,]*$/i.test(lower);
  const startsWithGreetingShort =
    message.split(/\s+/).length <= 3 &&
    /\b(hi|hello|hey|salam|morning|afternoon|evening)\b|হাই|হ্যালো|সালাম/i.test(lower) &&
    !/(plan|trip|tour|beach|hill|food|cost|budget|go to|visit)/i.test(lower);

  if (isGreetingOnly || startsWithGreetingShort) {
    return {
      type: 'chat',
      intent: 'greeting',
      reply: isBn
        ? `${greeting} 👋 আমি **TripNest AI**, আপনার বাংলাদেশের ৬৪ জেলার স্মার্ট ভ্রমণ সঙ্গী!\n\nআজকে আপনি **TripNest**-এর সাথে কোথায় ঘুরতে যেতে চান? আপনি আমাকে কোনো জেলার তথ্য জিজ্ঞেস করতে পারেন, বাজেট পরামর্শ চাইতে পারেন, অথবা সরাসরি একটি পূর্ণাঙ্গ ভ্রমণ পরিকল্পনা তৈরি করতে বলতে পারেন।`
        : `${greeting} 👋 Welcome to **TripNest AI** — your personal travel companion for all 64 districts of Bangladesh!\n\nWhere would you like to go with TripNest today? You can chat with me about destinations, budgets, food, best seasons, transport, or ask me to build a complete day-by-day itinerary.`,
      suggestions: isBn
        ? ['সেরা সমুদ্র সৈকত কোনটি?', '১০,০০০ টাকার মধ্যে বাজেট ট্রিপ', 'সাজেক ভ্যালি ৩ দিনের প্ল্যান', 'তুমি কী কী করতে পারো?']
        : ['Plan a 3-day Sajek trip', 'Best beaches in Bangladesh', 'Budget trips under ৳10,000', 'What can you help me with?']
    };
  }

  // 2. HOW ARE YOU
  if (/(how\s*(are|r)\s*(you|u)|what'?s\s*up|how'?s\s*it\s*going|kemon\s*acho|কেমন\s*আছ)/i.test(lower)) {
    return {
      type: 'chat',
      intent: 'smalltalk_how',
      reply: isBn
        ? `আমি দারুণ আছি, ধন্যবাদ! 😊 আপনার পরবর্তী ভ্রমণের পরিকল্পনা করতে পুরোপুরি প্রস্তুত।\n\nআপনার কেমন লাগছে? আপনি কি পাহাড়, সমুদ্র সৈকত নাকি ঐতিহাসিক কোনো জায়গা ঘুরতে পছন্দ করেন?`
        : `I'm doing great and ready to explore Bangladesh with you! 😊 Thanks for asking.\n\nHow are you doing today? Tell me what kind of vibe you're craving — misty hills, sandy beaches, wetlands, or heritage sites — and I'll find the perfect spot!`,
      suggestions: isBn
        ? ['পাহাড়ি গন্তব্য দেখাও', 'সমুদ্র সৈকত সাজেশন দাও', 'ঐতিহাসিক স্থানসমূহ']
        : ['Recommend hill destinations', 'Top historical places', 'Plan a weekend getaway']
    };
  }

  // 3. IDENTITY / CAPABILITIES / HELP
  if (/(who\s*(are|r)\s*(you|u)|what\s*can\s*you\s*do|what\s*do\s*you\s*do|help\b|about\s*tripnest|ki\s*korte\s*paro|তুমি\s*কে|কী\s*করতে\s*পারো|সাহায্য)/i.test(lower)) {
    return {
      type: 'chat',
      intent: 'help',
      reply: isBn
        ? `আমি **TripNest AI** — বাংলাদেশের ৬৪ জেলা ভ্রমণের জন্য তৈরি স্মার্ট সহকারী। আমি যা যা করতে পারি:\n\n• যেকোনো জেলা বা দর্শনীয় স্থানের **বিস্তারিত তথ্য, যাতায়াত, খাবার ও সেরা সময়** বলা\n• আপনার বাজেট অনুযায়ী **সেরা ও সাশ্রয়ী গন্তব্য** সাজেস্ট করা\n• **দিনভিত্তিক পূর্ণাঙ্গ ভ্রমণ সূচি (Itinerary)** তৈরি করা (যেমন: *"কক্সবাজারে ৩ দিনের প্ল্যান"*)\n• প্রতিটি চ্যাট বাম পাশের **হিস্ট্রি সাইডবারে** সংরক্ষণ করে রাখা\n\nবলুন, আজকে কীভাবে সাহায্য করব?`
        : `I'm **TripNest AI**, your Bangladesh travel assistant covering all 64 districts! Here's what I can do for you:\n\n• **Chat & Q&A**: Ask about any destination, food, transport route, safety tips, or best season to visit\n• **Smart Discovery**: Find top beaches, hills, haors, heritage sites, or low-budget gems\n• **Full Trip Plans**: Ask *"Plan a 3-day Cox's Bazar trip for 2 under ৳20,000"* and I'll generate a day-by-day itinerary with stays, meals & costs\n• **Real Chat History**: Every conversation stays neatly organized in your sidebar (pin, rename, search, delete)\n\nWhat would you like to explore first?`,
      suggestions: isBn
        ? ['কক্সবাজার সম্পর্কে বলো', 'বাজেট ট্রিপ সাজেশন', 'সাজেক ৩ দিনের প্ল্যান তৈরি করো']
        : ["Tell me about Cox's Bazar", 'Best season for Tanguar Haor', "Plan a 4-day Bandarban trip"]
    };
  }

  // 4. THANKS
  if (/(thank|thanks|thx|shukriya|dhonnobad|ধন্যবাদ|দারুণ|অসাধারণ|awesome|love\s*it)/i.test(lower) && message.split(/\s+/).length <= 8) {
    return {
      type: 'chat',
      intent: 'thanks',
      reply: isBn
        ? `আপনাকে অনেক ধন্যবাদ! 😊 TripNest-এর সাথে ভ্রমণের পরিকল্পনা করতে পেরে ভালো লাগছে।\n\nআরও কোনো প্রশ্ন থাকলে বা নতুন কোনো গন্তব্যের পরিকল্পনা করতে চাইলে নিঃসংকোচে বলুন। আর ভ্রমণ শেষে আমাদের **Feedback** পেজে আপনার অভিজ্ঞতা শেয়ার করতে ভুলবেন না!`
        : `You're very welcome! 😊 Happy to help you plan your journey across Bangladesh.\n\nIs there anything else you'd like to ask — maybe local food, packing tips, or another destination? And once you travel, feel free to share your story on our **Feedback** page!`,
      suggestions: isBn
        ? ['প্যাকিং টিপস দাও', 'আরেকটি ট্রিপ প্ল্যান করো', 'বাজেট গাইড দেখাও']
        : ['Give me packing tips', 'Plan another destination', 'Show best budget spots']
    };
  }

  // 5. GOODBYE
  if (/^(bye|goodbye|see\s*you|good\s*night|gn|allah\s*hafez|বিদায়|আল্লাহ\s*হাফেজ)[\s!.?,]*$/i.test(lower)) {
    return {
      type: 'chat',
      intent: 'goodbye',
      reply: isBn
        ? `বিদায়! আপনার পরবর্তী ভ্রমণ নিরাপদ ও আনন্দদায়ক হোক। 🌿 যখনই নতুন কোনো ভ্রমণ পরিকল্পনা করতে ইচ্ছে করবে, আমি এখানেই থাকব!`
        : `Goodbye and safe travels! 🌿 Your chat history will be waiting right here whenever you're ready to plan your next Bangladesh adventure with TripNest.`,
      suggestions: isBn
        ? ['নতুন গন্তব্য খুঁজো', 'সেরা দর্শনীয় স্থান']
        : ['Explore top spots', 'Plan a weekend trip']
    };
  }

  // Detect matched destination / district & whether user explicitly wants a full itinerary
  const matchedDest = findMatchingDestination(lower);
  const matchedDist = findMatchingDistrict(lower);
  const numericParams = extractNumericParams(message);
  const wantsItinerary = /\b(plan|itinerary|tour|schedule|trip\s+to|day\s+trip|\d+\s*-?\s*days?)\b|পরিকল্পনা|প্ল্যান|ট্যুর|সূচি|দিনের\s*ভ্রমণ/i.test(lower);

  // 6. FULL ITINERARY GENERATION (ONLY when user actually asks to plan a trip!)
  if (wantsItinerary) {
    const destLabel = matchedDest
      ? matchedDest.destination_name
      : matchedDist
      ? matchedDist.district_name
      : message
          .replace(/\b(plan|make|create|give|me|a|an|for|my|trip|tour|itinerary|schedule|to|in|days?|people|persons|friends|budget|under|with|bdt|tk|please)\b/gi, ' ')
          .replace(/৳?\s*\d[\d,]*k?/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim() || (isBn ? 'বাংলাদেশ ভ্রমণ' : 'Bangladesh Explorer');

    const days = numericParams.days || options.defaultDays || 3;
    const travelers = numericParams.travelers || options.defaultTravelers || 2;
    const budget = numericParams.budget || options.defaultBudget || Math.max(8000, days * travelers * 3500);

    return {
      type: 'itinerary',
      intent: 'plan_itinerary',
      reply: isBn
        ? `অবশ্যই! আমি আপনার জন্য **${destLabel}**-এ **${days} দিনের** একটি পূর্ণাঙ্গ ভ্রমণ পরিকল্পনা তৈরি করেছি (${travelers} জন, আনুমানিক বাজেট ৳${budget.toLocaleString()})। নিচে বিস্তারিত দেখুন 👇`
        : `Awesome choice! Here's your customized **${days}-day ${destLabel}** itinerary for **${travelers} traveler${travelers > 1 ? 's' : ''}** with an estimated budget of **BDT ${budget.toLocaleString()}** 👇`,
      suggestions: isBn
        ? [`${destLabel}-এর খাবার সম্পর্কে বলো`, `${destLabel} যাওয়ার সেরা সময় কখন?`, 'নিরাপত্তা ও প্যাকিং টিপস দাও']
        : [`What food should I try in ${destLabel}?`, `Best time to visit ${destLabel}?`, 'What should I pack for this trip?'],
      extractedParams: {
        destination: destLabel,
        days,
        budget,
        travelers,
        interests: 'Nature, Local Culture & Food'
      }
    };
  }

  // 7. BUDGET / LOW-COST QUESTIONS
  if (/(budget|cheap|low\s*cost|affordable|under\s*\d|how\s*much|cost|বাজেট|কম\s*খরচ|সস্তা|খরচ\s*কত)/i.test(lower)) {
    const cheapest = [...INITIAL_DESTINATIONS]
      .filter((d) => typeof d.estimated_cost_per_day === 'number')
      .sort((a, b) => (a.estimated_cost_per_day || 0) - (b.estimated_cost_per_day || 0))
      .slice(0, 4);

    const listText = cheapest
      .map(
        (d) =>
          `• **${isBn ? d.destination_name_bn : d.destination_name}** (${d.district_name}) — ~৳${d.estimated_cost_per_day?.toLocaleString()}/day`
      )
      .join('\n');

    return {
      type: 'chat',
      intent: 'budget_qa',
      reply: isBn
        ? `বাংলাদেশে কম বাজেটে ঘোরার জন্য সেরা কয়েকটি গন্তব্য:\n\n${listText}\n\nটিপস: শেয়ার্ড লোকাল ট্রান্সপোর্ট (বাস/ট্রেন), অফ-পিক সময় ও গ্রুপ ট্রাভেল করলে খরচ ৩০–৪০% কমে যায়। আপনি কত টাকা বাজেটে কয় দিনের প্ল্যান করতে চান বলুন?`
        : `Here are some of the **best budget-friendly destinations** in Bangladesh right now:\n\n${listText}\n\n**Money-saving tip:** Travel by intercity train/bus, go in a group of 3–4, and book stays ahead during peak season (Nov–Mar). Want me to build a custom plan around your exact budget?`,
      suggestions: isBn
        ? ['সাজেক ভ্যালি ২ দিনের বাজেট প্ল্যান', 'কক্সবাজারে খরচ কত হতে পারে?', 'সেরা ঐতিহাসিক স্থান দেখাও']
        : ['Plan a 2-day budget trip under ৳8,000', "How to travel cheap to Cox's Bazar?", 'Best places for friends group']
    };
  }

  // 8. BEST TIME / WEATHER / SEASON QUESTIONS
  if (/(best\s*time|when\s*(should|to)\s*(visit|go)|season|weather|winter|monsoon|summer|rain|কখন\s*যাব|সেরা\s*সময়|আবহাওয়া|শীতকাল|বর্ষাকাল)/i.test(lower)) {
    if (matchedDest) {
      return {
        type: 'chat',
        intent: 'season_dest',
        reply: isBn
          ? `**${matchedDest.destination_name_bn}** ভ্রমণের সেরা সময়: **${matchedDest.best_season_bn || matchedDest.best_season || 'নভেম্বর – মার্চ'}**।\n\nআনুমানিক দৈনিক খরচ: **৳${matchedDest.estimated_cost_per_day?.toLocaleString() || '২,৫০০'}**। আমি কি এই স্থানের জন্য একটি দিনভিত্তিক ভ্রমণ পরিকল্পনা তৈরি করব?`
          : `The best time to visit **${matchedDest.destination_name}** is **${matchedDest.best_season || 'November to March'}**.\n\nAverage daily budget is around **BDT ${matchedDest.estimated_cost_per_day?.toLocaleString() || '2,500'}/person**. Would you like me to create a day-by-day itinerary for it?`,
        suggestions: isBn
          ? [`${matchedDest.district_name} ৩ দিনের প্ল্যান`, `${matchedDest.district_name}-এ কী কী খাবার বিখ্যাত?`]
          : [`Plan a 3-day ${matchedDest.district_name} trip`, `How to get to ${matchedDest.district_name}?`]
      };
    }

    return {
      type: 'chat',
      intent: 'season_general',
      reply: isBn
        ? `ঋতু অনুযায়ী বাংলাদেশের সেরা ভ্রমণ সময়:\n\n• **শীতকাল (নভেম্বর–ফেব্রুয়ারি):** কক্সবাজার, সেন্ট মার্টিন, সুন্দরবন, তেঁতুলিয়া (কাঞ্চনজঙ্ঘা) ও ঐতিহাসিক স্থানের জন্য সেরা।\n• **বর্ষাকাল (জুন–সেপ্টেম্বর):** টাঙ্গুয়ার হাওর, রাতারগুল, সাজেক ভ্যালির মেঘ ও বান্দরবানের ঝর্ণার জন্য অসাধারণ।\n• **বসন্ত (ফেব্রুয়ারি–মার্চ):** শিমুল বাগান ও প্রাকৃতিক উদ্যান ভ্রমণের উপযুক্ত সময়।\n\nআপনি কোন মাসে ঘুরতে যেতে চান?`
        : `Here's the best season guide for Bangladesh:\n\n• **Winter (Nov–Feb):** Ideal for **Cox's Bazar**, **Saint Martin's**, **Sundarbans**, **Tetulia (Kanchenjunga)** & heritage sites.\n• **Monsoon (Jun–Sep):** Magical for **Tanguar Haor** houseboats, **Ratargul**, **Sajek cloud views** & **Bandarban waterfalls**.\n• **Spring (Feb–Mar):** Gorgeous blooms at **Shimul Bagan** and comfortable trekking weather.\n\nWhich month are you planning to travel?`,
      suggestions: isBn
        ? ['শীতকালীন ট্রিপ প্ল্যান করো', 'বর্ষায় টাঙ্গুয়ার হাওর প্ল্যান']
        : ['Plan a winter trip to Cox\'s Bazar', 'Plan a monsoon Tanguar Haor trip']
    };
  }

  // 9. FOOD QUESTIONS
  if (/(food|eat|dish|cuisine|famous\s*for|meal|restaurant|snack|খাবার|খাওয়া|বিখ্যাত\s*খাবার)/i.test(lower)) {
    if (matchedDest && matchedDest.local_food?.length) {
      const foods = isBn && matchedDest.local_food_bn?.length
        ? matchedDest.local_food_bn.join(', ')
        : matchedDest.local_food.join(', ');
      return {
        type: 'chat',
        intent: 'food_dest',
        reply: isBn
          ? `**${matchedDest.destination_name_bn}** ভ্রমণে যে খাবারগুলো মিস করা একদমই উচিত নয়:\n\n🍽️ ${foods}\n\nআপনি কি যাতায়াত বা পূর্ণাঙ্গ প্ল্যান জানতে চান?`
          : `Must-try local specialties in **${matchedDest.destination_name}**:\n\n🍽️ ${foods}\n\nWant me to plan a full trip there including stays & transport?`,
        suggestions: isBn
          ? [`${matchedDest.district_name} ৩ দিনের প্ল্যান`, `${matchedDest.district_name} কিভাবে যাবো?`]
          : [`Plan a 3-day ${matchedDest.district_name} trip`, `How to get to ${matchedDest.district_name}?`]
      };
    }

    return {
      type: 'chat',
      intent: 'food_general',
      reply: isBn
        ? `বাংলাদেশের অঞ্চলভিত্তিক বিখ্যাত খাবার:\n\n• **পার্বত্য চট্টগ্রাম:** বাঁশ চিকেন, জুম ভাত ও মারমা মুন্ডি\n• **কক্সবাজার ও উপকূল:** রূপচাঁদা ভাজা, লইট্টা ফ্রাই ও সামুদ্রিক বারবিকিউ\n• **সিলেট:** সাতকরা গরুর মাংস ও হাওরের তাজা মাছ\n• **খুলনা ও সুন্দরবন:** চুইঝাল মাংস ও গলদা চিংড়ি\n• **বগুড়া ও উত্তরবঙ্গ:** শাহী দই ও কাটারিভোগ চালের খিচুড়ি\n\nকোন জেলার খাবার সম্পর্কে বিস্তারিত জানতে চান?`
        : `Bangladesh is a foodie's paradise! Regional highlights:\n\n• **Hill Tracts (Sajek/Bandarban):** Bamboo chicken, Jhum rice & Marma Mundi\n• **Cox's Bazar & Coast:** Crispy Rupchanda fry, Loitta fry & beach seafood BBQ\n• **Sylhet:** Shatkora beef curry & fresh haor fish\n• **Khulna:** Chui Jhal mutton/beef & giant Golda prawn\n• **Bogura & North:** Authentic Bogura Shahi Doi & Kataribhog khichuri\n\nWhich destination's food are you curious about?`,
      suggestions: isBn
        ? ['কক্সবাজারের খাবার', 'বান্দরবানের খাবার', 'বগুড়ার ঐতিহ্য ও খাবার']
        : ['Plan a food & culture trip', 'Best beaches with seafood']
    };
  }

  // 10. TRANSPORT / HOW TO GO QUESTIONS
  if (/(how\s*to\s*(go|get|reach)|transport|bus|train|flight|launch|route|যাতায়াত|কিভাবে\s*যাব|বাস|ট্রেন|ফ্লাইট)/i.test(lower)) {
    if (matchedDest && matchedDest.how_to_get_there?.length) {
      const routes = matchedDest.how_to_get_there
        .map((r) => `• **${r.mode}:** ${isBn && r.route_bn ? r.route_bn : r.route} (${r.duration}, ${r.estimated_fare})`)
        .join('\n');
      return {
        type: 'chat',
        intent: 'transport_dest',
        reply: isBn
          ? `**${matchedDest.destination_name_bn}** যাওয়ার উপায়:\n\n${routes}\n\nআপনি কি এই রুটে একটি পূর্ণাঙ্গ ভ্রমণ সূচি তৈরি করতে চান?`
          : `Here's how to reach **${matchedDest.destination_name}**:\n\n${routes}\n\nWould you like me to build a day-by-day plan with budget breakdown?`,
        suggestions: isBn
          ? [`${matchedDest.district_name} ৩ দিনের প্ল্যান`, `${matchedDest.district_name}-এর সেরা সময়`]
          : [`Plan a 3-day ${matchedDest.district_name} trip`, `Best time to visit ${matchedDest.district_name}?`]
      };
    }

    return {
      type: 'chat',
      intent: 'transport_general',
      reply: isBn
        ? `আপনি কোন গন্তব্যে যেতে চান তা বলুন — আমি ঢাকা বা আপনার শহর থেকে **বাস, ট্রেন, ফ্লাইট, লঞ্চ বা চান্দের গাড়ির** রুট, সময় এবং আনুমানিক ভাড়া জানিয়ে দেব! 🚌🚂✈️`
        : `Tell me which destination you're heading to, and I'll share the exact **bus, train, flight, launch, or Chander Gari** routes, travel duration, and estimated fares! 🚌🚂✈️`,
      suggestions: isBn
        ? ['সাজেক কিভাবে যাবো?', 'কক্সবাজার যাওয়ার উপায়', 'সুন্দরবন যাওয়ার রুট']
        : ['How to get to Sajek Valley?', "How to get to Cox's Bazar?", 'How to reach Sundarbans?']
    };
  }

  // 11. SAFETY / PACKING / SOLO / FAMILY / TIPS
  if (/(safe|safety|solo|packing|pack|nid|passport|tips|family|couple|honeymoon|নিরাপত্তা|প্যাকিং|পরিবার|টিপস|কাপল)/i.test(lower)) {
    return {
      type: 'chat',
      intent: 'tips_qa',
      reply: isBn
        ? `বাংলাদেশ ভ্রমণের গুরুত্বপূর্ণ টিপস ও প্রস্তুতি:\n\n• **পরিচয়পত্র:** পার্বত্য চট্টগ্রাম (সাজেক, বান্দরবান) ও সীমান্ত এলাকার জন্য মূল **NID/পাসপোর্ট** সাথে রাখুন।\n• **নগদ টাকা:** হাওর ও দুর্গম পাহাড়ি এলাকায় এটিএম সীমিত—পর্যাপ্ত নগদ BDT রাখুন।\n• **জরুরি সহায়তা:** ট্যুরিস্ট পুলিশ হটলাইন ও TripNest-এর প্রতিটি স্পট পেজে স্থানীয় জরুরি নম্বর দেওয়া আছে।\n• **প্যাকিং:** পাওয়ার ব্যাংক, প্রাথমিক ওষুধ, সানস্ক্রিন/রেইনকোট ও পরিবেশবান্ধব ব্যাগ নিন।\n\nআপনি কি পরিবারের সাথে, কাপল নাকি বন্ধুদের সাথে ভ্রমণ করছেন?`
        : `Smart Bangladesh travel tips & checklist:\n\n• **ID Checkpoints:** Always carry your original **NID or Passport** for Hill Tracts (Sajek, Bandarban) and border spots.\n• **Cash Ready:** Remote haors and mountains have limited ATMs — keep sufficient BDT cash.\n• **Packing Essentials:** Power bank, oral saline/first-aid, weather-appropriate shoes, sunscreen, and a rain pouch during monsoon.\n• **Safety:** Respect local customs, avoid hiking after dusk without a local guide, and check each destination's Tourist Police contact on TripNest.\n\nAre you traveling solo, as a couple, with family, or with friends?`,
      suggestions: isBn
        ? ['বন্ধুদের সাথে ৩ দিনের ট্রিপ', 'ফ্যামিলি ট্রিপ সাজেশন দাও']
        : ['Best family destinations', 'Romantic couple trip ideas', 'Top solo travel spots']
    };
  }

  // 12. CATEGORY DISCOVERY (beaches, hills, haors, historical, waterfalls, suggestions)
  const categoryMap: Array<{ regex: RegExp; category: Destination['category']; labelEn: string; labelBn: string }> = [
    { regex: /\b(beach|sea|ocean|island|coral|coastal)\b|সমুদ্র|সৈকত|দ্বীপ/i, category: 'Beach', labelEn: 'Beach & Island', labelBn: 'সমুদ্র সৈকত ও দ্বীপ' },
    { regex: /\b(hill|mountain|cloud|peak|trek|valley)\b|পাহাড়|মেঘ|উপত্যকা/i, category: 'Hills', labelEn: 'Hills & Cloud Peaks', labelBn: 'পাহাড় ও মেঘের রাজ্য' },
    { regex: /\b(haor|swamp|lake|river|waterfall|nature)\b|হাওর|ঝর্ণা|প্রকৃতি|নদী/i, category: 'Natural', labelEn: 'Nature, Haor & Waterfalls', labelBn: 'প্রকৃতি, হাওর ও ঝর্ণা' },
    { regex: /\b(history|historical|heritage|ancient|palace|archaeolog|museum|unesco)\b|ঐতিহাসিক|পুরাকীর্তি|রাজবাড়ি/i, category: 'Historical', labelEn: 'Historical Heritage', labelBn: 'ঐতিহাসিক নিদর্শন' },
    { regex: /\b(adventure|safari|forest|mangrove|wildlife|tiger|boat)\b|অ্যাডভেঞ্চার|বন|সুন্দরবন|সাফারি/i, category: 'Adventure', labelEn: 'Adventure & Wildlife', labelBn: 'অ্যাডভেঞ্চার ও বন্যপ্রাণী' },
    { regex: /\b(religious|mosque|temple|shrine|spiritual)\b|মসজিদ|মন্দির|ধর্মীয়/i, category: 'Religious', labelEn: 'Religious & Spiritual', labelBn: 'ধর্মীয় ও আধ্যাত্মিক' },
    { regex: /\b(culture|cultural|tribal|market|festival)\b|সংস্কৃতি|ঐতিহ্য/i, category: 'Cultural', labelEn: 'Cultural Gems', labelBn: 'সাংস্কৃতিক স্থান' }
  ];

  const matchedCat = categoryMap.find((c) => c.regex.test(lower));
  if (matchedCat || /(suggest|recommend|best\s*place|top\s*place|where\s*(should|can)\s*i\s*go|ঘুরতে\s*যাব|কোথায়\s*যাব|সেরা\s*জায়গা)/i.test(lower)) {
    const spots = matchedCat
      ? INITIAL_DESTINATIONS.filter((d) => d.category === matchedCat.category).slice(0, 4)
      : [...INITIAL_DESTINATIONS].sort((a, b) => b.avg_rating - a.avg_rating).slice(0, 4);

    const formatted = spots
      .map(
        (s) =>
          `• **${isBn ? s.destination_name_bn : s.destination_name}** (${s.district_name}) — ⭐ ${s.avg_rating} • ~৳${s.estimated_cost_per_day?.toLocaleString()}/day`
      )
      .join('\n');

    const titleLabel = matchedCat
      ? isBn ? matchedCat.labelBn : matchedCat.labelEn
      : isBn ? 'বাংলাদেশের শীর্ষ দর্শনীয় স্থান' : 'Top-Rated Destinations in Bangladesh';

    return {
      type: 'chat',
      intent: 'discovery',
      reply: isBn
        ? `**${titleLabel}**-এর জন্য আমার সেরা সাজেশন:\n\n${formatted}\n\nএর মধ্যে কোন জায়গাটি আপনার সবচেয়ে পছন্দ হয়েছে? চাইলে আমি এখনই তার একটি পূর্ণাঙ্গ ভ্রমণ পরিকল্পনা বানিয়ে দেব!`
        : `Here are my top picks for **${titleLabel}**:\n\n${formatted}\n\nWhich one catches your eye? Tell me your days and budget and I'll craft a full itinerary for it!`,
      suggestions: spots.slice(0, 3).map((s) =>
        isBn ? `${s.district_name} ৩ দিনের প্ল্যান` : `Plan a 3-day ${s.district_name} trip`
      )
    };
  }

  // 13. SPECIFIC DESTINATION OR DISTRICT INFO (without planning keywords)
  if (matchedDest) {
    const foodText = matchedDest.local_food?.length
      ? matchedDest.local_food.slice(0, 3).join(', ')
      : '';
    return {
      type: 'chat',
      intent: 'destination_info',
      reply: isBn
        ? `**${matchedDest.destination_name_bn}** (${matchedDest.district_name}) — ${matchedDest.description_bn}\n\n• **ক্যাটাগরি:** ${matchedDest.category}\n• **রেটিং:** ⭐ ${matchedDest.avg_rating}/5\n• **সেরা সময়:** ${matchedDest.best_season_bn || matchedDest.best_season || 'নভেম্বর–মার্চ'}\n• **দৈনিক আনুমানিক খরচ:** ৳${matchedDest.estimated_cost_per_day?.toLocaleString() || '২,৫০০'}\n\nআপনি কি এখানে একটি পূর্ণাঙ্গ ভ্রমণ পরিকল্পনা তৈরি করতে চান?`
        : `**${matchedDest.destination_name}** (${matchedDest.district_name})\n\n${matchedDest.description}\n\n• **Category:** ${matchedDest.category} • ⭐ ${matchedDest.avg_rating}/5\n• **Best Time:** ${matchedDest.best_season || 'November – March'}\n• **Est. Cost/Day:** BDT ${matchedDest.estimated_cost_per_day?.toLocaleString() || '2,500'}${foodText ? `\n• **Must-Try Food:** ${foodText}` : ''}\n\nWould you like me to build a day-by-day itinerary or share transport routes?`,
      suggestions: isBn
        ? [`${matchedDest.district_name} ৩ দিনের প্ল্যান`, `${matchedDest.district_name} কিভাবে যাবো?`, `${matchedDest.district_name}-এর খাবার`]
        : [`Plan a 3-day ${matchedDest.district_name} trip`, `How to get to ${matchedDest.district_name}?`, `What food to try in ${matchedDest.district_name}?`]
    };
  }

  if (matchedDist) {
    return {
      type: 'chat',
      intent: 'district_info',
      reply: isBn
        ? `**${matchedDist.district_name_bn}** (${matchedDist.division_bn} বিভাগ)\n\n${matchedDist.description_bn || matchedDist.description}\n\nআপনি কি **${matchedDist.district_name_bn}** ভ্রমণের জন্য একটি পূর্ণাঙ্গ দিনভিত্তিক প্ল্যান তৈরি করতে চান?`
        : `**${matchedDist.district_name}** (${matchedDist.division} Division)\n\n${matchedDist.description}\n\nWould you like me to generate a custom itinerary for **${matchedDist.district_name}**? Just tell me how many days and your budget!`,
      suggestions: isBn
        ? [`${matchedDist.district_name} ২ দিনের প্ল্যান`, `${matchedDist.district_name} ৩ দিনের বাজেট ট্রিপ`]
        : [`Plan a 2-day ${matchedDist.district_name} trip`, `Plan a 3-day ${matchedDist.district_name} budget trip`]
    };
  }

  // 14. POLITE CONVERSATIONAL FALLBACK (NEVER dumps a fake Sundarbans itinerary!)
  return {
    type: 'chat',
    intent: 'clarify',
    reply: isBn
      ? `আপনি লিখেছেন: *"${message}"* 😊\n\nআমি TripNest-এর বাংলাদেশ ভ্রমণ সহকারী — আপনাকে কীভাবে সাহায্য করতে পারি? যেমন আপনি জানতে পারেন **কোনো জেলার তথ্য, বাজেট ট্রিপ, সেরা সময়, স্থানীয় খাবার, যাতায়াত রুট**, অথবা বলতে পারেন *"কক্সবাজারে ৩ দিনের প্ল্যান তৈরি করো"*।`
      : `Got your message: *"${message}"* 😊\n\nI want to give you the most helpful answer! Are you looking for info on a **specific Bangladesh district**, **budget/food/season advice**, or would you like me to **plan a multi-day itinerary**? Tell me where you'd like to go with TripNest!`,
    suggestions: isBn
      ? ['সেরা দর্শনীয় স্থান দেখাও', 'কম বাজেটের ট্রিপ সাজেশন', 'কক্সবাজার ৩ দিনের প্ল্যান']
      : ['Recommend top places to visit', 'Best budget trips in Bangladesh', 'Plan a 3-day Sajek trip']
  };
}
