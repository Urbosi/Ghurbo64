import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server';
import { User } from '../types';
import { findUserByEmail } from './dataService';

const JWT_SECRET = process.env.JWT_SECRET || 'ghurbo64_bangladesh_secret_key_2026';

export async function hashPassword(plain: string): Promise<string> {
  return await bcrypt.hash(plain, 10);
}

export async function comparePassword(plain: string, hashed: string): Promise<boolean> {
  if (!plain || !hashed) return false;
  try {
    return await bcrypt.compare(plain, hashed);
  } catch {
    return false;
  }
}

export function signToken(user: Partial<User>): string {
  return jwt.sign(
    {
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      role: user.role,
      preferred_language: user.preferred_language || 'en'
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token: string): any {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export async function getAuthUser(request: NextRequest): Promise<User | null> {
  const token = request.cookies.get('ghurbo64_token')?.value ||
                request.headers.get('authorization')?.replace('Bearer ', '');

  if (!token) return null;

  const decoded = verifyToken(token);
  if (!decoded || !decoded.email) return null;

  const user = await findUserByEmail(decoded.email);
  if (user) return user;

  // Serverless fallback when running without MongoDB: preserve verified signed-in session across instances
  return {
    user_id: decoded.user_id,
    name: decoded.name || decoded.email.split('@')[0],
    email: decoded.email,
    role: decoded.role || 'traveler',
    preferred_language: decoded.preferred_language || 'en'
  };
}
