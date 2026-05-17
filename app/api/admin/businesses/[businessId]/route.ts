import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import Invoice from '@/lib/models/Invoice'
import Plan from '@/lib/models/Plan'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import {
  dayKey,
  formatDuration,
  isLiveCallStatus,
  monthLabel,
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

function normalizeCallStatus(value: unknown) {
  return String(value || '').toLowerCase().trim()
}

async function loadBusinessActivity(businessNumber: string) {
  const db = mongoose.connection.db
  if (!db) {
    return { liveCalls: [], callLogs: [], usageGraph: [] }
  }

  const now = new Date()
  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)
  const graphStart = new Date(todayStart)
  graphStart.setDate(graphStart.getDate() - 29)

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
      turns: 1,
      transcript: 1,
    })
    .limit(100000)
    .toArray()

  const filtered = callDocs
    .map((doc) => {
      const eventDate =
        parseEventDate((doc as any).started_at_iso) ||
        parseEventDate((doc as any).date) ||
        parseEventDate((doc as any).timestamp) ||
        parseEventDate((doc as any).createdAt)

      if (!eventDate) {
        return null
      }

      const normalizedNumber = normalizePhone(String((doc as any).neocall_number || ''))
      if (!normalizedNumber || normalizedNumber !== businessNumber) {
        return null
      }

      const status = normalizeCallStatus((doc as any).call_status || 'unknown')
      const resolution = normalizeCallStatus((doc as any).resolution_status || '')

      let transcript = String((doc as any).transcript || '')
      if (!transcript && Array.isArray((doc as any).turns)) {
        transcript = (doc as any).turns.map((turn: any) => `[${turn.role}] ${turn.text}`).join('\n')
      }

      return {
        id: String((doc as any).callId || (doc as any)._id),
        caller: String((doc as any).caller_number || 'Unknown'),
        receiver: String((doc as any).receiver_number || ''),
        duration: Number((doc as any).duration_s ?? 0) || 0,
        status,
        callType: String((doc as any).call_type || ''),
        resolution,
        date: eventDate,
        transcript,
      }
    })
    .filter((doc): doc is {
      id: string
      caller: string
      receiver: string
      duration: number
      status: string
      callType: string
      resolution: string
      date: Date
      transcript: string
    } => !!doc)
    .sort((a, b) => b.date.getTime() - a.date.getTime())

  const liveCalls = filtered
    .filter((call) => isLiveCallStatus(call.status))
    .slice(0, 5)
    .map((call) => ({
      id: call.id,
      caller: call.caller,
      callType: call.callType || 'Inbound',
      status: call.status,
      durationSeconds: call.duration,
      duration: formatDuration(call.duration),
      date: call.date.toISOString(),
    }))

  const callLogs = filtered.slice(0, 20).map((call) => ({
    id: call.id,
    caller: call.caller,
    receiver: call.receiver,
    callType: call.callType || 'Inbound',
    status: call.status,
    durationSeconds: call.duration,
    duration: formatDuration(call.duration),
    resolution: call.resolution,
    date: call.date.toISOString(),
    transcript: call.transcript,
  }))

  const usageMap = new Map<string, number>()
  for (const call of filtered) {
    if (call.date < graphStart) {
      continue
    }
    const key = dayKey(call.date)
    usageMap.set(key, (usageMap.get(key) || 0) + 1)
  }

  const usageGraph = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(graphStart)
    date.setDate(graphStart.getDate() + index)
    const key = dayKey(date)
    return {
      day: monthLabel(date),
      calls: usageMap.get(key) || 0,
    }
  })

  return { liveCalls, callLogs, usageGraph, totalCalls: filtered.length }
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const { businessId } = await params
    
    const authResult = requireAuth(_request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) {
      return adminError
    }

    const user = await User.findById(businessId).lean()
    if (!user || user.role !== 'business_admin') {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    const authRecord = await Auth.findOne({ role: 'customer', userId: user._id }).select('email').lean()
    const plan = await Plan.findOne({ userId: user._id }).select('planName status price callsPerMonth renewalDate paymentStatus').lean()

    const businessNumber = normalizePhone(String((user as any).neoCallPhoneNumber || (user as any).phone || ''))
    const activity = await loadBusinessActivity(businessNumber)

    const now = new Date()
    const todayStart = new Date(now)
    todayStart.setHours(0, 0, 0, 0)
    const monthStart = new Date(now)
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    const callsToday = activity.callLogs.filter((call) => new Date(call.date) >= todayStart).length
    const callsThisMonth = activity.callLogs.filter((call) => new Date(call.date) >= monthStart).length
    const liveCalls = activity.liveCalls

    const stats = {
      totalCalls: activity.totalCalls || activity.callLogs.length,
      callsToday,
      callsThisMonth,
      activeCalls: liveCalls.length,
      avgDuration: activity.callLogs.length
        ? Math.round(
            activity.callLogs.reduce((sum, call) => sum + (Number((call as any).durationSeconds) || 0), 0) /
              activity.callLogs.length
          )
        : 0,
    }

    return NextResponse.json({
      business: {
        id: user._id.toString(),
        businessName: user.businessName || user.company || user.name || 'Unknown Business',
        owner: user.name || 'Unknown',
        company: user.company || user.businessName || user.name || 'Unknown',
        email: authRecord?.email || user.email || '',
        phone: user.phone || '',
        assignedPhoneNumber: user.neoCallPhoneNumber || '',
        website: user.website || '',
        businessType: user.businessType || '',
        industry: user.industry || '',
        description: user.description || '',
        address: user.address || '',
        approvalStatus: user.approvalStatus || 'not_submitted',
        accountStatus: user.accountStatus || 'active',
        status: user.accountStatus === 'restricted' ? 'suspended' : user.approvalStatus === 'approved' ? 'active' : 'pending',
        planName: plan?.planName || 'Free',
        planGroup: planGroupFromPlan(plan?.planName),
        callsToday,
        callsThisMonth,
        joinedAt: user.createdAt || null,
        updatedAt: user.updatedAt || null,
        restrictionReason: user.restrictionReason || '',
        adminNotice: user.adminNotice || '',
      },
      stats,
      liveCalls,
      callLogs: activity.callLogs,
      usageGraph: activity.usageGraph,
      plan: plan
        ? {
            planName: plan.planName,
            status: plan.status,
            price: plan.price,
            callsPerMonth: plan.callsPerMonth,
            renewalDate: plan.renewalDate || null,
            paymentStatus: plan.paymentStatus,
          }
        : null,
    })
  } catch (error) {
    console.error('Error fetching business detail:', error)
    return NextResponse.json({ error: 'Failed to fetch business detail' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const { businessId } = await params
    
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) {
      return adminError
    }

    const user = await User.findById(businessId)
    if (!user || user.role !== 'business_admin') {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    const body = await request.json()
    const action = typeof body.action === 'string' ? body.action : ''

    if (action === 'approve') {
      const assignedPhoneNumber = typeof body.assignedPhoneNumber === 'string' ? body.assignedPhoneNumber.trim() : ''
      if (!assignedPhoneNumber) {
        return NextResponse.json({ error: 'Assigned phone number is required' }, { status: 400 })
      }

      user.approvalStatus = 'approved'
      user.accountStatus = 'active'
      user.neoCallPhoneNumber = assignedPhoneNumber
      user.approvalReviewedAt = new Date()
      user.approvalReviewedBy = new mongoose.Types.ObjectId(authResult.userId)
    }

    if (action === 'suspend') {
      user.accountStatus = 'restricted'
      user.restrictionReason = typeof body.reason === 'string' ? body.reason.trim() : user.restrictionReason
      user.restrictionUpdatedAt = new Date()
    }

    if (action === 'update-phone') {
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      if (!phone) {
        return NextResponse.json({ error: 'Phone number is required' }, { status: 400 })
      }

      user.neoCallPhoneNumber = phone
      user.updatedAt = new Date()
    }

    if (action === 'update') {
      const fields: Array<keyof typeof body> = []
      const stringFields = ['businessName', 'company', 'name', 'phone', 'website', 'businessType', 'industry', 'description', 'address', 'assignedPhoneNumber'] as const
      stringFields.forEach((field) => {
        if (typeof body[field] === 'string') {
          const value = body[field].trim()
          if (field === 'assignedPhoneNumber') {
            user.neoCallPhoneNumber = value
          } else if (field === 'name') {
            user.name = value
          } else {
            ;(user as any)[field] = value
          }
        }
      })
    }

    await user.save()

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error updating business:', error)
    return NextResponse.json({ error: 'Failed to update business' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const { businessId } = await params
    
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) {
      return adminError
    }

    const user = await User.findById(businessId).lean()
    if (!user || user.role !== 'business_admin') {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    await Promise.all([
      Auth.deleteMany({ userId: user._id }),
      Plan.deleteMany({ userId: user._id }),
      Invoice.deleteMany({ userId: user._id }),
      User.deleteOne({ _id: user._id }),
    ])

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting business:', error)
    return NextResponse.json({ error: 'Failed to delete business' }, { status: 500 })
  }
}
