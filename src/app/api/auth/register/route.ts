import { NextRequest, NextResponse } from 'next/server';
import { findUserByEmail, createUser } from '@/lib/dataService';
import { hashPassword, signToken } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { name, email, password } = await request.json();
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanName || !cleanEmail || !password) {
      return NextResponse.json({ error: 'Name, email and password are required' }, { status: 400 });
    }

    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    const existing = await findUserByEmail(cleanEmail);
    if (existing) {
      return NextResponse.json({ error: 'Email already registered' }, { status: 409 });
    }

    const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isOwnerAdmin = Boolean(configuredAdminEmail && cleanEmail === configuredAdminEmail);

    const hashedPassword = await hashPassword(password);
    const newUser = await createUser({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      role: isOwnerAdmin ? 'admin' : 'traveler',
      preferred_language: 'en'
    });

    const token = signToken(newUser);
    const { password: _, ...userWithoutPassword } = newUser;

    const response = NextResponse.json({
      message: 'Registration successful',
      user: userWithoutPassword
    });

    response.cookies.set({
      name: 'ghurbo64_token',
      value: token,
      httpOnly: true,
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
      sameSite: 'lax'
    });

    return response;
  } catch (error) {
    console.error('Register error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
