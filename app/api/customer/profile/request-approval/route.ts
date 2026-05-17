import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import Auth from '@/lib/models/Auth'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    const auth = authResult as AuthPayload

    await dbConnect()

    const billingAccess = await resolveCustomerAccess(auth)
    if (billingAccess.error) {
      return billingAccess.error
    }

    const subscriptionError = requireActiveSubscription(
      billingAccess.hasActiveSubscription,
      'Complete payment first by selecting a plan in Billing before requesting admin approval.'
    )
    if (subscriptionError) {
      return subscriptionError
    }

    const authRecord = await Auth.findById(auth.userId).select('role userId').lean()
    if (!authRecord || authRecord.role !== 'customer') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const user = await User.findById(authRecord.userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (!user.profileCompleted) {
      return NextResponse.json(
        { error: 'Complete your business profile before requesting approval' },
        { status: 400 }
      )
    }

    if (user.approvalStatus === 'pending') {
      return NextResponse.json(
        { error: 'Approval request is already pending' },
        { status: 400 }
      )
    }

    if (user.approvalStatus === 'approved') {
      return NextResponse.json(
        { error: 'Profile is already approved' },
        { status: 400 }
      )
    }

    user.approvalStatus = 'pending'
    user.approvalRequestedAt = new Date()
    user.approvalReviewedAt = undefined
    user.approvalReviewedBy = undefined
    user.approvalNote = undefined

    await user.save()

    return NextResponse.json({
      success: true,
      approvalStatus: user.approvalStatus,
      message: 'Approval request sent to admin',
    })
  } catch (error) {
    console.error('Error requesting profile approval:', error)
    return NextResponse.json(
      { error: 'Failed to request approval' },
      { status: 500 }
    )
  }
}
