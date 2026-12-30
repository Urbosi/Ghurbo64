import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  user_id: number;
  name: string;
  email: string;
  password?: string;
  role: 'traveler' | 'admin';
  preferred_language: 'en' | 'bn';
  created_at: Date;
  last_login_at?: Date | null;
  login_count?: number;
}

const UserSchema = new Schema<IUser>({
  user_id: { type: Number, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['traveler', 'admin'], default: 'traveler' },
  preferred_language: { type: String, enum: ['en', 'bn'], default: 'en' },
  created_at: { type: Date, default: Date.now },
  last_login_at: { type: Date, default: null },
  login_count: { type: Number, default: 0 }
});

export default mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
