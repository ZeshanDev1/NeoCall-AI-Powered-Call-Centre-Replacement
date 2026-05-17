import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { requireActiveSubscription, resolveCustomerAccess } from '@/lib/subscription'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function normalizePhone(value: string) {
  return (value || '').replace(/\D/g, '')
}

function dayKey(date: Date) {
  return date.toISOString().split('T')[0]
}

function parseEventDate(value: unknown) {
  if (!value) return null
  const date = new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date
}

function normalizeStatus(value: unknown) {
  return String(value || '').toLowerCase().trim()
}

function normalizeResolution(value: unknown) {
  return String(value || '').toLowerCase().trim()
}

function isCompletedStatus(callStatus: string, resolutionStatus: string) {
  if (['completed', 'answered', 'success'].includes(callStatus)) return true
  if (['resolved', 'completed', 'success'].includes(resolutionStatus)) return true
  return false
}

function isResolvedStatus(resolutionStatus: string) {
  return ['resolved', 'completed', 'success'].includes(resolutionStatus)
}

function isFailedStatus(callStatus: string, resolutionStatus: string) {
  if (['failed', 'busy', 'canceled', 'cancelled', 'error'].includes(callStatus)) return true
  if (['failed', 'error', 'dropped'].includes(resolutionStatus)) return true
  return false
}

function normalizeCallerIntent(value: unknown) {
  return String(value || 'general').toLowerCase().trim()
}

function mapIntentCategory(intent: string) {
  if (intent.includes('bill') || intent.includes('payment')) return 'Billing'
  if (intent.includes('tech') || intent.includes('error')) return 'Technical'
  if (intent.includes('support') || intent.includes('help')) return 'Support'
  if (intent.includes('sale') || intent.includes('buy')) return 'Sales'
  return 'General'
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) return resolved.error

    const { userId, hasActiveSubscription } = resolved
    const subscriptionError = requireActiveSubscription(hasActiveSubscription)
    if (subscriptionError) return subscriptionError

    const user = await User.findById(userId).select('neoCallPhoneNumber').lean()
    const businessNumber = normalizePhone(String((user as any)?.neoCallPhoneNumber || ''))

    if (!businessNumber) {
      return NextResponse.json({
        kpis: {
          totalCalls: 0,
          avgDurationSeconds: 0,
          resolutionRate: 0,
          failedCalls: 0,
        },
        statusDistribution: [
          { name: 'Billing', value: 0 },
          { name: 'Technical', value: 0 },
          { name: 'Support', value: 0 },
          { name: 'General', value: 0 },
          { name: 'Sales', value: 0 },
        ],
        resolutionTrend: [],
      })
    }

    const db = mongoose.connection.db
    if (!db) {
      return NextResponse.json({ error: 'Database not ready' }, { status: 500 })
    }

    const rawDocs = await db
      .collection('callhistories')
      .find({ neocall_number: { $exists: true } })
      .project({
        _id: 1,
        neocall_number: 1,
        call_status: 1,
        resolution_status: 1,
        duration_s: 1,
        started_at_iso: 1,
        date: 1,
        timestamp: 1,
        createdAt: 1,
        caller_intent: 1,
      })
      .limit(100000)
      .toArray()

    const now = new Date()
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)
    const sevenDaysAgo = new Date(startOfToday)
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)

    const intentCounts = new Map<string, number>()
    const trendBuckets = new Map<string, { total: number; resolved: number }>()

    let totalCalls = 0
    let totalDuration = 0
    let completedCalls = 0
    let resolvedCalls = 0
    let failedCalls = 0

    for (const doc of rawDocs) {
      const docBusinessNumber = normalizePhone(String((doc as any).neocall_number || ''))
      if (!docBusinessNumber || docBusinessNumber !== businessNumber) {
        continue
      }

      const eventDate =
        parseEventDate((doc as any).started_at_iso) ||
        parseEventDate((doc as any).date) ||
        parseEventDate((doc as any).timestamp) ||
        parseEventDate((doc as any).createdAt)

      if (!eventDate) continue

      const callStatus = normalizeStatus((doc as any).call_status || 'unknown')
      const resolutionStatus = normalizeResolution((doc as any).resolution_status || '')
      const callerIntent = normalizeCallerIntent((doc as any).caller_intent)
      const durationSeconds = Number((doc as any).duration_s ?? 0) || 0

      totalCalls += 1
      totalDuration += Math.max(0, durationSeconds)

      if (isCompletedStatus(callStatus, resolutionStatus)) {
        completedCalls += 1
      }

      if (isResolvedStatus(resolutionStatus)) {
        resolvedCalls += 1
      }

      if (isFailedStatus(callStatus, resolutionStatus)) {
        failedCalls += 1
      }

      const intentCategory = mapIntentCategory(callerIntent)
      intentCounts.set(intentCategory, (intentCounts.get(intentCategory) || 0) + 1)

      if (eventDate >= sevenDaysAgo) {
        const key = dayKey(eventDate)
        const entry = trendBuckets.get(key) || { total: 0, resolved: 0 }
        entry.total += 1
        if (isResolvedStatus(resolutionStatus)) {
          entry.resolved += 1
        }
        trendBuckets.set(key, entry)
      }
    }

    const avgDurationSeconds = totalCalls > 0 ? Math.round(totalDuration / totalCalls) : 0
    const resolutionRate = totalCalls > 0 ? Math.round((resolvedCalls / totalCalls) * 1000) / 10 : 0

    const intentOrder = ['Billing', 'Technical', 'Support', 'General', 'Sales'] as const
    const statusDistribution = intentOrder.map((name) => {
      const count = intentCounts.get(name) || 0
      return {
        name,
        value: totalCalls > 0 ? Math.round((count / totalCalls) * 100) : 0,
      }
    })

    const resolutionTrend = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(sevenDaysAgo)
      date.setDate(sevenDaysAgo.getDate() + index)
      const key = dayKey(date)
      const bucket = trendBuckets.get(key)
      const resolution = bucket && bucket.total > 0 ? Math.round((bucket.resolved / bucket.total) * 100) : 0
      return {
        period: date.toLocaleDateString('en-US', { weekday: 'short' }),
        resolution,
      }
    })

    return NextResponse.json({
      kpis: {
        totalCalls,
        avgDurationSeconds,
        resolutionRate,
        failedCalls,
      },
      statusDistribution,
      resolutionTrend,
    })
  } catch (error) {
    console.error('Error fetching analytics:', error)
    return NextResponse.json({ error: 'Failed to fetch analytics data' }, { status: 500 })
  }
}
