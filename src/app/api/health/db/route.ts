import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import UserModel from '@/models/User';

export const dynamic = 'force-dynamic';

export async function GET() {
  const hasMongoEnv = Boolean(process.env.MONGODB_URI);
  const { isConnected, error } = await connectToDatabase();

  let userCount: number | null = null;
  if (isConnected) {
    try {
      userCount = await UserModel.countDocuments();
    } catch {
      userCount = null;
    }
  }

  return NextResponse.json({
    hasMongoEnv,
    isConnected,
    userCount,
    error: isConnected ? null : error || 'Not connected',
  });
}
