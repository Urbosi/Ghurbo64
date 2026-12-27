import { NextRequest, NextResponse } from 'next/server';
import {
  getAIConversations,
  getAIConversationById,
  saveAIConversationMessages,
  updateAIConversation,
  deleteAIConversation,
  clearAIConversations,
  getAITrips
} from '@/lib/dataService';
import { getAuthUser } from '@/lib/auth';
import {
  processChatMessage,
  generateSmartItinerary,
  deriveConversationTitle,
  detectLanguage,
  getBangladeshHour,
  getGreetingByHour
} from '@/lib/aiChatEngine';
import { AIChatMessage, GeneratedItinerary, Language } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    const { searchParams } = new URL(request.url);
    const convId = searchParams.get('conversation_id');

    if (convId) {
      const conversation = await getAIConversationById(Number(convId));
      if (!conversation) {
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
      }
      return NextResponse.json({ conversation });
    }

    const conversations = await getAIConversations(user ? user.user_id : undefined);
    const legacyHistory = await getAITrips(user ? user.user_id : undefined);

    return NextResponse.json({ conversations, history: legacyHistory });
  } catch (error) {
    console.error('Fetch AI conversations error:', error);
    return NextResponse.json({ error: 'Failed to fetch AI chat history' }, { status: 500 });
  }
}

async function generateChatWithGemini(params: {
  message: string;
  history: AIChatMessage[];
  language: Language;
  localHour?: number;
}): Promise<{ reply: string; suggestions: string[] } | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const isBn = params.language === 'bn';
  const greeting = getGreetingByHour(getBangladeshHour(params.localHour), isBn);
  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = `You are TripNest AI, a friendly, smart conversational travel assistant for Bangladesh covering all 64 districts.
The current local greeting time is "${greeting}".
${isBn ? 'Reply in natural Bengali (বাংলা).' : 'Reply in clear, friendly English.'}
RULES:
- Respond naturally to what the user actually said! If they say "hi", "hello", or greet you, greet them warmly using "${greeting}" and ask where they would like to go with TripNest. NEVER dump a travel itinerary for a greeting or general question!
- Answer questions about Bangladesh destinations, budget, food, seasons, transport, or safety directly and concisely.
- Use clean Markdown bolding (**like this**) and short bullet points when helpful.
- Return ONLY valid JSON with shape: {"reply": "string", "suggestions": ["short follow-up 1", "short follow-up 2", "short follow-up 3"]}.

Recent conversation:
${recentHistory || '(New conversation)'}

User message: "${params.message}"`;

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

async function generateItineraryWithGemini(params: {
  budget: number;
  days: number;
  travelers: number;
  interests: string;
  preference: string;
  language: Language;
}): Promise<GeneratedItinerary | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const langInstruction =
    params.language === 'bn'
      ? 'Write all text values in natural Bengali (বাংলা).'
      : 'Write all text values in clear, engaging English.';

  const prompt = `You are TripNest AI, an expert Bangladesh travel planner covering all 64 districts.
Create a realistic ${params.days}-day Bangladesh travel itinerary for ${params.travelers} traveler(s) with a total budget of BDT ${params.budget} focusing on "${params.preference}" and interests: "${params.interests}".
${langInstruction}
Include real Bangladesh transport modes (bus/train/flight/Chander Gari/launch), authentic local dishes, realistic stays, and practical local tips (e.g., NID requirements, seasonal advice).
Return ONLY valid JSON matching this exact schema:
{
  "summary": "string",
  "total_estimated_budget": number,
  "base_location": "string",
  "days": [
    {
      "day": 1,
      "title": "string",
      "activities": ["string", "string", "string"],
      "meals": "string",
      "stay": "string",
      "estimated_cost": number
    }
  ],
  "travel_tips": ["string", "string", "string", "string"]
}`;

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
    if (Array.isArray(parsed?.days) && parsed.days.length > 0) {
      return { ...parsed, powered_by: 'gemini' };
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    const body = await request.json();
    const {
      mode = 'chat',
      message,
      conversation_id,
      budget,
      travel_days,
      number_of_travelers,
      interests,
      destination_preference,
      language,
      local_hour
    } = body;

    const baseLang: Language = language === 'bn' ? 'bn' : 'en';
    const userId = user ? user.user_id : 'guest';
    const existingConv = conversation_id
      ? await getAIConversationById(Number(conversation_id))
      : null;

    const now = new Date().toISOString();

    // MODE 1: Structured Itinerary Builder form
    if (mode === 'itinerary') {
      const days = Math.max(1, Math.min(14, Number(travel_days) || 3));
      const numBudget = Math.max(1000, Number(budget) || 15000);
      const travelers = Math.max(1, Number(number_of_travelers) || 2);
      const preference = (typeof destination_preference === 'string' && destination_preference.trim())
        ? destination_preference.trim()
        : (baseLang === 'bn' ? 'বাংলাদেশ ভ্রমণ পরিকল্পনা' : 'Bangladesh Explorer');
      const userInterests = (typeof interests === 'string' && interests.trim())
        ? interests.trim()
        : (baseLang === 'bn' ? 'প্রকৃতি, সংস্কৃতি ও খাবার' : 'Nature, Local Culture & Food');
      const lang = detectLanguage(preference, baseLang);
      const isBn = lang === 'bn';

      const geminiItinerary = await generateItineraryWithGemini({
        budget: numBudget,
        days,
        travelers,
        interests: userInterests,
        preference,
        language: lang
      });

      const itinerary =
        geminiItinerary ||
        generateSmartItinerary({
          budget: numBudget,
          days,
          travelers,
          interests: userInterests,
          preference,
          language: lang
        });

      const userText = isBn
        ? `${preference} — ${days} দিন, ${travelers} জন, বাজেট ৳${numBudget.toLocaleString()}${interests ? ` (${interests})` : ''}`
        : `Plan a ${days}-day trip to ${preference} for ${travelers} traveler${travelers > 1 ? 's' : ''} with budget BDT ${numBudget.toLocaleString()}${interests ? ` (${interests})` : ''}`;

      const assistantText = isBn
        ? `আপনার জন্য **${itinerary.base_location || preference}**-এর **${days} দিনের** পূর্ণাঙ্গ ভ্রমণ পরিকল্পনা তৈরি করেছি 👇`
        : `Here's your customized **${days}-day ${itinerary.base_location || preference}** itinerary for **${travelers} traveler${travelers > 1 ? 's' : ''}** 👇`;

      const userMsg: AIChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: userText,
        type: 'chat',
        timestamp: now
      };

      const assistantMsg: AIChatMessage = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        content: assistantText,
        type: 'itinerary',
        itinerary,
        powered_by: itinerary.powered_by || 'smart-engine',
        suggestions: isBn
          ? [`${preference}-এর খাবার সম্পর্কে বলো`, `${preference} যাওয়ার সেরা সময় কখন?`, 'নিরাপত্তা ও প্যাকিং টিপস দাও']
          : [`What food should I try in ${preference}?`, `Best time to visit ${preference}?`, 'What should I pack?'],
        timestamp: new Date(Date.now() + 10).toISOString()
      };

      const conv = await saveAIConversationMessages({
        conversation_id: existingConv?.conversation_id,
        user_id: userId,
        title: existingConv?.title || deriveConversationTitle(userText, {
          isItinerary: true,
          destination: itinerary.base_location || preference,
          days
        }),
        language: lang,
        newMessages: [userMsg, assistantMsg],
        budget: numBudget,
        travel_days: days,
        number_of_travelers: travelers
      });

      return NextResponse.json({
        conversation: conv,
        user_message: userMsg,
        assistant_message: assistantMsg,
        itinerary
      });
    }

    // MODE 2: Natural Conversational Chat (handles greetings, Q&A, follow-ups, AND itinerary requests!)
    const rawText = typeof message === 'string' && message.trim()
      ? message.trim()
      : typeof destination_preference === 'string'
      ? destination_preference.trim()
      : '';

    if (!rawText) {
      return NextResponse.json({ error: 'Please type a message first.' }, { status: 400 });
    }

    const lang = detectLanguage(rawText, baseLang);
    const engineResult = processChatMessage(rawText, {
      language: lang,
      localHour: typeof local_hour === 'number' ? local_hour : undefined,
      defaultBudget: Number(budget) || undefined,
      defaultDays: Number(travel_days) || undefined,
      defaultTravelers: Number(number_of_travelers) || undefined
    });

    const userMsg: AIChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: rawText,
      type: 'chat',
      timestamp: now
    };

    let assistantMsg: AIChatMessage;
    let convTitle: string;

    if (engineResult.type === 'itinerary' && engineResult.extractedParams) {
      const p = engineResult.extractedParams;
      const geminiItinerary = await generateItineraryWithGemini({
        budget: p.budget,
        days: p.days,
        travelers: p.travelers,
        interests: p.interests,
        preference: p.destination,
        language: lang
      });

      const itinerary =
        geminiItinerary ||
        generateSmartItinerary({
          budget: p.budget,
          days: p.days,
          travelers: p.travelers,
          interests: p.interests,
          preference: p.destination,
          language: lang
        });

      convTitle = deriveConversationTitle(rawText, {
        isItinerary: true,
        destination: itinerary.base_location || p.destination,
        days: p.days
      });

      assistantMsg = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        content: engineResult.reply,
        type: 'itinerary',
        itinerary,
        powered_by: itinerary.powered_by || 'smart-engine',
        suggestions: engineResult.suggestions,
        timestamp: new Date(Date.now() + 10).toISOString()
      };
    } else {
      // Keep title faithful to what the user ACTUALLY typed (e.g. "Hi", "Best beaches in Bangladesh")!
      convTitle = deriveConversationTitle(rawText);

      // For greetings, always use our crisp time-of-day TripNest greeting; for other Q&A, optionally upgrade with Gemini
      const geminiChat =
        engineResult.intent === 'greeting'
          ? null
          : await generateChatWithGemini({
              message: rawText,
              history: existingConv?.messages || [],
              language: lang,
              localHour: typeof local_hour === 'number' ? local_hour : undefined
            });

      assistantMsg = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        content: geminiChat?.reply || engineResult.reply,
        type: 'chat',
        powered_by: geminiChat ? 'gemini' : 'smart-engine',
        suggestions: geminiChat?.suggestions?.length ? geminiChat.suggestions : engineResult.suggestions,
        timestamp: new Date(Date.now() + 10).toISOString()
      };
    }

    const conv = await saveAIConversationMessages({
      conversation_id: existingConv?.conversation_id,
      user_id: userId,
      title: existingConv?.title || convTitle,
      language: lang,
      newMessages: [userMsg, assistantMsg],
      budget: engineResult.extractedParams?.budget,
      travel_days: engineResult.extractedParams?.days,
      number_of_travelers: engineResult.extractedParams?.travelers
    });

    return NextResponse.json({
      conversation: conv,
      user_message: userMsg,
      assistant_message: assistantMsg,
      itinerary: assistantMsg.itinerary || null
    });
  } catch (error) {
    console.error('AI Trip Chat error:', error);
    return NextResponse.json({ error: 'Failed to process your message' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const id = body.conversation_id || body.ai_trip_id;
    const { title, pinned } = body;

    if (!id) {
      return NextResponse.json({ error: 'conversation_id is required' }, { status: 400 });
    }

    const updates: { title?: string; pinned?: boolean } = {};
    if (typeof title === 'string' && title.trim()) {
      updates.title = title.trim();
    }
    if (typeof pinned === 'boolean') {
      updates.pinned = pinned;
    }

    const updated = await updateAIConversation(Number(id), updates);
    if (!updated) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ conversation: updated });
  } catch (error) {
    console.error('Update AI conversation error:', error);
    return NextResponse.json({ error: 'Failed to update conversation' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    const { searchParams } = new URL(request.url);
    const clearAll = searchParams.get('clear_all') === 'true';
    const convId = searchParams.get('conversation_id') || searchParams.get('ai_trip_id');

    if (clearAll) {
      await clearAIConversations(user ? user.user_id : undefined);
      return NextResponse.json({ message: 'Chat history cleared' });
    }

    if (!convId) {
      return NextResponse.json({ error: 'conversation_id is required' }, { status: 400 });
    }

    await deleteAIConversation(Number(convId));
    return NextResponse.json({ message: 'Conversation deleted' });
  } catch (error) {
    console.error('Delete AI conversation error:', error);
    return NextResponse.json({ error: 'Failed to delete conversation' }, { status: 500 });
  }
}
