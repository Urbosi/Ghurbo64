import mongoose, { Schema, Document } from 'mongoose';

export interface IFeedback extends Document {
  feedback_id: number;
  user_id: number | string;
  traveler_name: string;
  trip_name: string;
  destination_id?: number;
  trip_type?: 'Solo' | 'Couple' | 'Family' | 'Friends';
  travel_date?: string;
  rating: number;
  comment: string;
  helpful_count: number;
  created_at: string;
  status: 'pending' | 'approved' | 'rejected';
}

const FeedbackSchema = new Schema<IFeedback>({
  feedback_id: { type: Number, required: true, unique: true },
  user_id: { type: Schema.Types.Mixed, required: true },
  traveler_name: { type: String, required: true, trim: true },
  trip_name: { type: String, required: true, trim: true },
  destination_id: { type: Number, required: false },
  trip_type: { type: String, enum: ['Solo', 'Couple', 'Family', 'Friends'], default: 'Friends' },
  travel_date: { type: String, default: '' },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, trim: true },
  helpful_count: { type: Number, default: 0 },
  created_at: { type: String, required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' }
});

export default mongoose.models.Feedback || mongoose.model<IFeedback>('Feedback', FeedbackSchema);
