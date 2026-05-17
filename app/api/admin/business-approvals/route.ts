import { NextRequest, NextResponse } from 'next/server'
import { Types } from 'mongoose'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'

async function requireAdmin(auth: AuthPayload) {
  const adminAuth = await Auth.findById(auth.userId).select('role').lean()
  if (!adminAuth || adminAuth.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) {
      return adminError
    }

    const users = await User.find({ profileCompleted: true, role: 'business_admin' })
      .sort({ approvalRequestedAt: -1, updatedAt: -1 })
      .lean()

    const userIds = users.map((user: any) => user._id)
    const authRecords = await Auth.find({
      role: 'customer',
      userId: { $in: userIds },
    })
      .select('email userId')
      .lean()

    const emailByUserId = new Map<string, string>()
    authRecords.forEach((record: any) => {
      emailByUserId.set(record.userId.toString(), record.email)
    })

    return NextResponse.json({
      businesses: users.map((user: any) => ({
        id: user._id.toString(),
        businessName: user.businessName || user.company || user.name || 'Unknown',
        businessType: user.businessType || '',
        industry: user.industry || '',
        description: user.description || '',
        website: user.website || '',
        phone: user.phone || '',
        address: user.address || '',
        email: emailByUserId.get(user._id.toString()) || user.email || '',
        profileCompleted: !!user.profileCompleted,
        approvalStatus: user.approvalStatus || 'not_submitted',
        approvalRequestedAt: user.approvalRequestedAt || null,
        approvalReviewedAt: user.approvalReviewedAt || null,
        approvalNote: user.approvalNote || '',
        neoCallPhoneNumber: user.neoCallPhoneNumber || '',
        accountStatus: user.accountStatus || 'active',
        restrictionReason: user.restrictionReason || '',
        restrictionUpdatedAt: user.restrictionUpdatedAt || null,
        adminNotice: user.adminNotice || '',
        adminNoticeUpdatedAt: user.adminNoticeUpdatedAt || null,
        phoneUpdatedAt: user.phoneUpdatedAt || null,
      })),
    })
  } catch (error) {
    console.error('Error fetching business approvals:', error)
    return NextResponse.json(
      { error: 'Failed to fetch business approvals' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    const auth = authResult as AuthPayload

    await dbConnect()

    const adminError = await requireAdmin(auth)
    if (adminError) {
      return adminError
    }

    const body = await request.json()
    const userId = typeof body.userId === 'string' ? body.userId : ''
    const action = typeof body.action === 'string' ? body.action : ''
    const note = typeof body.note === 'string' ? body.note.trim() : ''
    const notice = typeof body.notice === 'string' ? body.notice.trim() : ''
    const neoCallPhoneNumber =
      typeof body.neoCallPhoneNumber === 'string' ? body.neoCallPhoneNumber.trim() : ''
    const phoneNumber = typeof body.phone === 'string' ? body.phone.trim() : ''

    if (!Types.ObjectId.isValid(userId)) {
      return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 })
    }

    if (action !== 'approve' && action !== 'reject' && action !== 'restrict' && action !== 'unrestrict' && action !== 'notice' && action !== 'update-phone') {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }

    if (action === 'approve' && !neoCallPhoneNumber) {
      return NextResponse.json(
        { error: 'NeoCall phone number is required before approval' },
        { status: 400 }
      )
    }

    if (action === 'restrict' && !note) {
      return NextResponse.json({ error: 'Restriction reason is required' }, { status: 400 })
    }

    if (action === 'notice' && !notice) {
      return NextResponse.json({ error: 'Notice text is required' }, { status: 400 })
    }

    if (action === 'update-phone' && !phoneNumber) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 })
    }

    const user = await User.findById(userId)
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    if (action === 'approve') {
      user.approvalStatus = 'approved'
      user.approvalReviewedAt = new Date()
      user.approvalReviewedBy = new Types.ObjectId(auth.userId)
      user.approvalNote = note || undefined
      user.neoCallPhoneNumber = neoCallPhoneNumber
      user.accountStatus = 'active'
      user.restrictionReason = undefined
      user.restrictionUpdatedAt = undefined
    } else if (action === 'reject') {
      user.approvalStatus = 'rejected'
      user.approvalReviewedAt = new Date()
      user.approvalReviewedBy = new Types.ObjectId(auth.userId)
      user.approvalNote = note || undefined
      user.neoCallPhoneNumber = undefined
    } else if (action === 'restrict') {
      user.accountStatus = 'restricted'
      user.restrictionReason = note
      user.restrictionUpdatedAt = new Date()
    } else if (action === 'unrestrict') {
      user.accountStatus = 'active'
      user.restrictionReason = undefined
      user.restrictionUpdatedAt = new Date()
    } else if (action === 'notice') {
      user.adminNotice = notice
      user.adminNoticeUpdatedAt = new Date()
    } else if (action === 'update-phone') {
      user.phone = phoneNumber
      user.phoneUpdatedAt = new Date()
    }

    await user.save()

    return NextResponse.json({
      success: true,
      approvalStatus: user.approvalStatus,
      accountStatus: user.accountStatus || 'active',
      restrictionReason: user.restrictionReason || '',
      adminNotice: user.adminNotice || '',
      phone: user.phone || '',
      neoCallPhoneNumber: user.neoCallPhoneNumber || '',
      message:
        action === 'approve'
          ? 'Business approved successfully'
          : action === 'reject'
          ? 'Business rejected'
          : action === 'restrict'
          ? 'Business restricted'
          : action === 'unrestrict'
          ? 'Business unrestricted'
          : action === 'notice'
          ? 'Notice sent successfully'
          : 'Phone number updated successfully',
    })
  } catch (error) {
    console.error('Error updating business approval:', error)
    return NextResponse.json(
      { error: 'Failed to update approval status' },
      { status: 500 }
    )
  }
}
