import mongoose, { Schema, Document } from 'mongoose';

export interface IAIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  type: 'chat' | 'itinerary';
  itinerary?: any;
  suggestions?: string[];
  powered_by?: 'gemini' | 'smart-engine';
  timestamp: string;
}

export interface IAIConversation extends Document {
  conversation_id: number;
  user_id: number | string;
  title: string;
  pinned: boolean;
  language: 'en' | 'bn';
  messages: IAIChatMessage[];
  last_message: string;
  budget?: number;
  travel_days?: number;
  number_of_travelers?: number;
  created_at: string;
  updated_at: string;
}

const MessageSchema = new Schema<IAIChatMessage>(
  {
    id: { type: String, required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    type: { type: String, enum: ['chat', 'itinerary'], default: 'chat' },
    itinerary: { type: Schema.Types.Mixed, required: false },
    suggestions: { type: [String], default: [] },
    powered_by: { type: String, enum: ['gemini', 'smart-engine'], required: false },
    timestamp: { type: String, required: true }
  },
  { _id: false }
);

const AIConversationSchema = new Schema<IAIConversation>({
  conversation_id: { type: Number, required: true, unique: true },
  user_id: { type: Schema.Types.Mixed, required: true },
  title: { type: String, required: true },
  pinned: { type: Boolean, default: false },
  language: { type: String, enum: ['en', 'bn'], default: 'en' },
  messages: { type: [MessageSchema], default: [] },
  last_message: { type: String, default: '' },
  budget: { type: Number, required: false },
  travel_days: { type: Number, required: false },
  number_of_travelers: { type: Number, required: false },
  created_at: { type: String, required: true },
  updated_at: { type: String, required: true }
});

export default mongoose.models.AIConversation ||
  mongoose.model<IAIConversation>('AIConversation', AIConversationSchema);
