import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { isSubscriptionActive, resolveCustomerAccess } from '@/lib/subscription'

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const { plan } = resolved
    const hasActiveSubscription = isSubscriptionActive(plan)

    return NextResponse.json({
      hasActiveSubscription,
      requiresSubscription: !hasActiveSubscription,
      plan: plan
        ? {
            planName: plan.planName,
            status: plan.status,
            renewalDate: plan.renewalDate,
          }
        : null,
    })
  } catch (error) {
    console.error('Error fetching billing status:', error)
    return NextResponse.json({ error: 'Failed to fetch billing status' }, { status: 500 })
  }
}
