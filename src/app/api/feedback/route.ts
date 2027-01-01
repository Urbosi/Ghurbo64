import { NextRequest, NextResponse } from 'next/server';
import {
  getFeedbacks,
  createFeedback,
  markFeedbackHelpful,
  updateFeedbackStatus,
  deleteFeedback
} from '@/lib/dataService';
import { getAuthUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const includeAll = searchParams.get('includeAll') === 'true';
    const user = await getAuthUser(request);
    const showAll = includeAll && user?.role === 'admin';

    const feedbacks = await getFeedbacks(showAll);
    const approved = feedbacks.filter(f => f.status === 'approved');
    const total = approved.length;
    const avgRating = total > 0
      ? Number((approved.reduce((sum, f) => sum + f.rating, 0) / total).toFixed(1))
      : 0;

    const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    approved.forEach(f => {
      const key = Math.max(1, Math.min(5, Math.round(f.rating)));
      breakdown[key] = (breakdown[key] || 0) + 1;
    });

    const recommendRate = total > 0
      ? Math.round((approved.filter(f => f.rating >= 4).length / total) * 100)
      : 0;

    return NextResponse.json({
      feedbacks,
      stats: {
        total,
        avgRating,
        breakdown,
        recommendRate
      }
    });
  } catch (error) {
    console.error('Fetch feedback error:', error);
    return NextResponse.json({ error: 'Failed to load traveler feedback' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    const body = await request.json();
    const {
      traveler_name,
      trip_name,
      destination_id,
      trip_type,
      travel_date,
      rating,
      comment
    } = body;

    const name = user ? user.name : String(traveler_name || '').trim();
    const trip = String(trip_name || '').trim();
    const text = String(comment || '').trim();
    const numRating = Math.round(Number(rating));

    if (!name || !trip || !text || !numRating) {
      return NextResponse.json(
        { error: 'Name, trip name, rating, and feedback comment are required.' },
        { status: 400 }
      );
    }

    if (numRating < 1 || numRating > 5) {
      return NextResponse.json(
        { error: 'Rating must be between 1 and 5.' },
        { status: 400 }
      );
    }

    const allowedTripTypes = ['Solo', 'Couple', 'Family', 'Friends'];
    const validTripType = allowedTripTypes.includes(trip_type)
      ? (trip_type as 'Solo' | 'Couple' | 'Family' | 'Friends')
      : 'Friends';

    const newFeedback = await createFeedback({
      user_id: user ? user.user_id : `visitor_${Date.now()}`,
      traveler_name: name,
      trip_name: trip,
      destination_id: destination_id ? Number(destination_id) : undefined,
      trip_type: validTripType,
      travel_date: travel_date || new Date().toISOString().split('T')[0],
      rating: numRating,
      comment: text
    });

    return NextResponse.json(
      { feedback: newFeedback, message: `Thank you! Your ${numRating}★ feedback is now live publicly.` },
      { status: 201 }
    );
  } catch (error) {
    console.error('Submit feedback error:', error);
    return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { feedback_id, action, status } = body;

    if (!feedback_id) {
      return NextResponse.json({ error: 'feedback_id is required' }, { status: 400 });
    }

    if (action === 'helpful') {
      const updated = await markFeedbackHelpful(Number(feedback_id));
      if (!updated) {
        return NextResponse.json({ error: 'Feedback not found' }, { status: 404 });
      }
      return NextResponse.json({ feedback: updated });
    }

    const user = await getAuthUser(request);
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized. Admin access required' }, { status: 403 });
    }

    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    await updateFeedbackStatus(Number(feedback_id), status);
    return NextResponse.json({ message: 'Feedback status updated' });
  } catch (error) {
    console.error('Update feedback error:', error);
    return NextResponse.json({ error: 'Failed to update feedback' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized. Admin access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const feedbackId = searchParams.get('feedback_id');
    if (!feedbackId) {
      return NextResponse.json({ error: 'feedback_id is required' }, { status: 400 });
    }

    await deleteFeedback(Number(feedbackId));
    return NextResponse.json({ message: 'Feedback deleted' });
  } catch (error) {
    console.error('Delete feedback error:', error);
    return NextResponse.json({ error: 'Failed to delete feedback' }, { status: 500 });
  }
}
