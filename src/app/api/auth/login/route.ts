import { NextRequest, NextResponse } from 'next/server';
import { findUserByEmail, promoteUserToAdmin, recordUserLogin } from '@/lib/dataService';
import { comparePassword, signToken } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    let user = await findUserByEmail(cleanEmail);
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const isMatch = await comparePassword(password, user.password || '');
    if (!isMatch) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // If this verified account matches the owner's ADMIN_EMAIL env var, ensure it has admin role
    const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    if (configuredAdminEmail && cleanEmail === configuredAdminEmail && user.role !== 'admin') {
      const promoted = await promoteUserToAdmin(cleanEmail);
      if (promoted) user = promoted;
    }

    // Track last login timestamp and login count so Admin can see logged-in members
    const updatedUser = await recordUserLogin(cleanEmail);
    if (updatedUser) user = updatedUser;

    const token = signToken(user);
    const { password: _, ...userWithoutPassword } = user;

    const response = NextResponse.json({
      message: 'Login successful',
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
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
