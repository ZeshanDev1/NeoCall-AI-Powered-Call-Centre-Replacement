import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import CallHistory from '@/lib/models/CallHistory'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'

function normalizePhone(value: string) {
  return (value || '').replace(/\D/g, '')
}

function parseEventDate(value: unknown) {
  if (!value) return null
  const date = new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date
}

function normalizeStatus(value: unknown) {
  return String(value || 'unknown').toLowerCase().trim()
}

function normalizeResolution(value: unknown) {
  return String(value || '').toLowerCase().trim()
}

function normalizeCallRecord(doc: any) {
  const eventDate =
    parseEventDate(doc.started_at_iso) ||
    parseEventDate(doc.date) ||
    parseEventDate(doc.timestamp) ||
    parseEventDate(doc.createdAt)

  if (!eventDate) {
    return null
  }

  return {
    id: String(doc.callId || doc._id || ''),
    caller: String(doc.caller_number || doc.phoneNumber || doc.caller || 'Unknown'),
    receiver: String(doc.receiver_number || doc.receiver || ''),
    duration: Number(doc.duration_s ?? doc.duration ?? 0) || 0,
    status: normalizeStatus(doc.call_status || doc.status || 'unknown'),
    callType: String(doc.call_type || doc.callType || ''),
    callerIntent: String(doc.caller_intent || doc.callerIntent || ''),
    resolution: normalizeResolution(doc.resolution_status || ''),
    date: eventDate,
    totalTurns: Number(doc?.metrics?.total_turns ?? doc.totalTurns ?? 0) || 0,
  }
}

export async function GET(request: NextRequest) {
  try {
    // 1️⃣ Auth check
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    // 2️⃣ Subscription check
    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) return resolved.error

    const { userId, hasActiveSubscription } = resolved
    const subscriptionError = requireActiveSubscription(hasActiveSubscription)
    if (subscriptionError) return subscriptionError

    // 3️⃣ Get business number of logged-in user
    const user = await User.findById(userId)
      .select('neoCallPhoneNumber')
      .lean()

    const businessNumber = normalizePhone(
      String((user as any)?.neoCallPhoneNumber || '')
    )

    if (!businessNumber) {
      return NextResponse.json(
        { error: 'Business number not found' },
        { status: 400 }
      )
    }

    const limit = parseInt(
      request.nextUrl.searchParams.get('limit') || '20'
    )

    const db = mongoose.connection.db
    if (!db) {
      return NextResponse.json(
        { error: 'Database not ready' },
        { status: 500 }
      )
    }

    const [modelCalls, rawCalls] = await Promise.all([
      CallHistory.find({ userId })
        .select('callId duration status date phoneNumber transcript createdAt updatedAt')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      db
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
          caller_intent: 1,
          resolution_status: 1,
          neocall_number: 1,
          started_at_iso: 1,
          createdAt: 1,
          date: 1,
          timestamp: 1,
          metrics: 1,
        })
        .limit(100000)
        .toArray(),
    ])

    const combined = new Map<string, ReturnType<typeof normalizeCallRecord>>()

    for (const doc of modelCalls) {
      const normalized = normalizeCallRecord({
        ...doc,
        caller_number: doc.phoneNumber,
        call_status: doc.status,
      })

      if (normalized?.id && !combined.has(normalized.id)) {
        combined.set(normalized.id, normalized)
      }
    }

    for (const doc of rawCalls) {
      const docBusinessNumber = normalizePhone(String((doc as any).neocall_number || ''))
      if (!docBusinessNumber || docBusinessNumber !== businessNumber) {
        continue
      }

      const normalized = normalizeCallRecord(doc)
      if (normalized?.id && !combined.has(normalized.id)) {
        combined.set(normalized.id, normalized)
      }
    }

    const normalized = Array.from(combined.values()).sort((a, b) => (b?.date?.getTime() ?? 0) - (a?.date?.getTime() ?? 0))

    const calls = normalized.slice(0, limit)

    // 5️⃣ Format Response
    const formatted = calls.map((call: any) => ({
      id: call.id,
      caller: call.caller,
      phoneNumber: call.caller,
      receiverNumber: call.receiver || '',
      duration: `${Math.round(call.duration || 0)}s`,
      status: call.status,
      callType: call.callType || '',
      callerIntent: call.callerIntent || '',
      resolution: call.resolution,
      totalTurns: call.totalTurns || 0,
      date: new Date(call.date).toISOString(),
    }))

    return NextResponse.json(formatted)

  } catch (error) {
    console.error('Error fetching call history:', error)
    return NextResponse.json(
      { error: 'Failed to fetch call history' },
      { status: 500 }
    )
  }
}