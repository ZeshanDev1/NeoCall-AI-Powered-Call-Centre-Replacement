import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import Plan from '@/lib/models/Plan'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import {
  businessStatusFromUser,
  dayKey,
  monthKey,
  normalizePhone,
  parseEventDate,
  planGroupFromPlan,
} from '@/lib/admin-businesses'

export const dynamic = 'force-dynamic'
export const revalidate = 0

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

    const users = await User.find({ role: 'business_admin' })
      .sort({ createdAt: -1 })
      .lean()

    const userIds = users.map((user: any) => user._id)
    const authRecords = await Auth.find({
      role: 'customer',
      userId: { $in: userIds },
    })
      .select('email userId')
      .lean()

    const plans = await Plan.find({ userId: { $in: userIds } })
      .select('userId planName status price')
      .lean()

    const emailByUserId = new Map<string, string>()
    authRecords.forEach((record: any) => {
      emailByUserId.set(record.userId.toString(), record.email)
    })

    const planByUserId = new Map<string, any>()
    plans.forEach((plan: any) => {
      if (!planByUserId.has(plan.userId.toString())) {
        planByUserId.set(plan.userId.toString(), plan)
      }
    })

    const businessNumberByUserId = new Map<string, string>()
    const businessIdByNumber = new Map<string, string>()

    users.forEach((user: any) => {
      const number = normalizePhone(String(user.neoCallPhoneNumber || user.phone || ''))
      if (number) {
        businessNumberByUserId.set(user._id.toString(), number)
        businessIdByNumber.set(number, user._id.toString())
      }
    })

    const now = new Date()
    const todayStart = new Date(now)
    todayStart.setHours(0, 0, 0, 0)
    const monthStart = new Date(now)
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    const statsByUser = new Map<string, { today: number; month: number; total: number }>()
    let totalCallsToday = 0

    const db = mongoose.connection.db
    if (db) {
      const callDocs = await db
        .collection('callhistories')
        .find({ neocall_number: { $exists: true } })
        .project({
          _id: 1,
          callId: 1,
          caller_number: 1,
          receiver_number: 1,
          duration_s: 1,
          call_status: 1,
          call_type: 1,
          resolution_status: 1,
          neocall_number: 1,
          started_at_iso: 1,
          createdAt: 1,
          date: 1,
          timestamp: 1,
        })
        .limit(100000)
        .toArray()

      for (const doc of callDocs) {
        const eventDate =
          parseEventDate((doc as any).started_at_iso) ||
          parseEventDate((doc as any).date) ||
          parseEventDate((doc as any).timestamp) ||
          parseEventDate((doc as any).createdAt)

        if (!eventDate) {
          continue
        }

        if (eventDate >= todayStart) {
          totalCallsToday += 1
        }

        const businessNumber = normalizePhone(String((doc as any).neocall_number || ''))
        const userId = businessIdByNumber.get(businessNumber)
        if (!userId) {
          continue
        }

        const existing = statsByUser.get(userId) || { today: 0, month: 0, total: 0 }
        existing.total += 1
        if (eventDate >= monthStart) {
          existing.month += 1
        }
        if (eventDate >= todayStart) {
          existing.today += 1
        }
        statsByUser.set(userId, existing)
      }
    }

    const businesses = users.map((user: any) => {
      const userId = user._id.toString()
      const plan = planByUserId.get(userId)
      const stats = statsByUser.get(userId) || { today: 0, month: 0, total: 0 }
      const status = businessStatusFromUser(user)

      return {
        id: userId,
        businessName: user.businessName || user.company || user.name || 'Unknown Business',
        owner: user.name || 'Unknown',
        company: user.company || user.businessName || user.name || 'Unknown',
        email: emailByUserId.get(userId) || user.email || '',
        phone: user.phone || '',
        assignedPhoneNumber: user.neoCallPhoneNumber || '',
        website: user.website || '',
        businessType: user.businessType || '',
        industry: user.industry || '',
        description: user.description || '',
        address: user.address || '',
        approvalStatus: user.approvalStatus || 'not_submitted',
        accountStatus: user.accountStatus || 'active',
        status,
        planName: plan?.planName || 'Free',
        planGroup: planGroupFromPlan(plan?.planName),
        callsToday: stats.today,
        callsThisMonth: stats.month,
        totalCalls: stats.total,
        joinedAt: user.createdAt || null,
        updatedAt: user.updatedAt || null,
      }
    })

    return NextResponse.json({
      metrics: {
        totalBusinesses: businesses.length,
        activeBusinesses: businesses.filter((business: any) => business.status === 'active').length,
        suspendedBusinesses: businesses.filter((business: any) => business.status === 'suspended').length,
        totalCallsToday,
      },
      businesses,
    })
  } catch (error) {
    console.error('Error fetching admin businesses:', error)
    return NextResponse.json({ error: 'Failed to fetch businesses' }, { status: 500 })
  }
}
