import { NextRequest, NextResponse } from 'next/server'
import mongoose from 'mongoose'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import CallHistory from '@/lib/models/CallHistory'
import OutboundCampaign from '@/lib/models/OutboundCampaign'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { resolveCustomerAccess } from '@/lib/subscription'

export const dynamic = 'force-dynamic'
export const revalidate = 0
const OUTBOUND_PROGRESS_COLLECTIONS = [
  'outboundcampaignprogress',
  'outbound_campaign_progress',
  'OutboundCampaignProgress',
]

function toNumber(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeOutboundProgress(progress: any) {
  if (!progress) return null

  return {
    id: String(progress._id || ''),
    status: String(progress.status || 'unknown'),
    progressPct: toNumber(progress.progress_pct),
    totalContacts: toNumber(progress.total_contacts),
    scheduled: toNumber(progress.scheduled),
    rescheduled: toNumber(progress.rescheduled),
    completed: toNumber(progress.completed),
    failed: toNumber(progress.failed),
    inProgress: toNumber(progress.in_progress),
    startedAt: progress.started_at || null,
    endedAt: progress.ended_at || null,
    businessNumber: progress.businessNumber || null,
  }
}

function normalizeCampaignProgress(campaign: any) {
  if (!campaign) return null

  const leads = Array.isArray(campaign.leads) ? campaign.leads : []
  const totalContacts = leads.length
  const completed = leads.filter((lead: any) => String(lead?.status || '').toLowerCase() === 'completed').length
  const failed = leads.filter((lead: any) => String(lead?.status || '').toLowerCase() === 'failed').length
  const scheduled = leads.filter((lead: any) => String(lead?.status || '').toLowerCase() === 'scheduled').length
  const rescheduled = leads.filter((lead: any) => String(lead?.status || '').toLowerCase() === 'rescheduled').length
  const inProgress = leads.filter((lead: any) => ['scheduled', 'rescheduled'].includes(String(lead?.status || '').toLowerCase())).length
  const progressPct = totalContacts > 0 ? Math.round((completed / totalContacts) * 100) : 0

  return {
    id: String(campaign._id || ''),
    status: String(campaign.campaignStatus || 'stop'),
    progressPct,
    totalContacts,
    scheduled,
    rescheduled,
    completed,
    failed,
    inProgress,
    startedAt: campaign.createdAt || null,
    endedAt: campaign.updatedAt || null,
    businessNumber: campaign.businessNumber || null,
  }
}

function normalizeLegacyCampaignProgress(campaign: any) {
  if (!campaign) return null

  const contacts = Array.isArray(campaign.contacts) ? campaign.contacts : []
  const totalContacts = Number(campaign.total_contacts ?? contacts.length) || contacts.length
  const completed = contacts.filter((contact: any) => String(contact?.status || contact?.call_status || '').toLowerCase() === 'completed').length
  const failed = contacts.filter((contact: any) => String(contact?.status || contact?.call_status || '').toLowerCase() === 'failed').length
  const scheduled = contacts.filter((contact: any) => String(contact?.status || contact?.call_status || '').toLowerCase() === 'scheduled').length
  const rescheduled = contacts.filter((contact: any) => String(contact?.status || contact?.call_status || '').toLowerCase() === 'rescheduled').length
  const inProgress = contacts.filter((contact: any) => String(contact?.status || contact?.call_status || '').toLowerCase() === 'in_progress').length
  const progressPct = totalContacts > 0 ? Math.round((completed / totalContacts) * 100) : 0

  return {
    id: String(campaign._id || ''),
    status: String(campaign.status || 'unknown'),
    progressPct,
    totalContacts,
    scheduled,
    rescheduled,
    completed,
    failed,
    inProgress,
    startedAt: campaign.started_at || null,
    endedAt: campaign.ended_at || null,
    businessNumber: campaign.businessNumber || null,
  }
}

function normalizePhone(value: string) {
  return (value || '').replace(/\D/g, '')
}

function dayKey(date: Date) {
  return date.toISOString().split('T')[0]
}

function normalizeStatus(value: unknown) {
  return String(value || '').toLowerCase().trim()
}

function normalizeResolution(value: unknown) {
  return String(value || '').toLowerCase().trim()
}

function normalizeCallRecord(doc: any) {
  const eventDate =
    parseEventDate(doc.date) ||
    parseEventDate(doc.started_at_iso) ||
    parseEventDate(doc.timestamp) ||
    parseEventDate(doc.createdAt)

  if (!eventDate) {
    return null
  }

  return {
    id: String(doc.callId || doc._id || ''),
    caller: String(doc.caller_number || doc.phoneNumber || doc.caller || 'Unknown'),
    duration: Number(doc.duration_s ?? doc.duration ?? 0) || 0,
    status: normalizeStatus(doc.call_status || doc.status || 'unknown'),
    resolution: normalizeResolution(doc.resolution_status || ''),
    date: eventDate,
  }
}

function isCompletedStatus(callStatus: string, resolutionStatus: string) {
  if (['completed', 'answered', 'success'].includes(callStatus)) return true
  if (['resolved', 'completed', 'success'].includes(resolutionStatus)) return true
  return false
}

function isMissedStatus(callStatus: string) {
  return ['missed', 'no-answer', 'no_answer', 'no answer', 'unanswered', 'not_answered'].includes(callStatus)
}

function isFailedStatus(callStatus: string, resolutionStatus: string) {
  if (['failed', 'busy', 'canceled', 'cancelled', 'error'].includes(callStatus)) return true
  if (['failed', 'error', 'dropped'].includes(resolutionStatus)) return true
  return false
}

type DashboardCall = {
  id: string
  caller: string
  duration: number
  status: string
  resolution: string
  date: Date
}

function parseEventDate(value: unknown) {
  if (!value) return null
  const date = new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    const requestedDays = Number(request.nextUrl.searchParams.get('days') || 7)
    const chartDays = [7, 15, 30].includes(requestedDays) ? requestedDays : 7

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const { userId, plan } = resolved

    const db = mongoose.connection.db || (mongoose.connection as any)
    if (!db) {
      return NextResponse.json({ error: 'Database connection not ready' }, { status: 500 })
    }

    const user = await User.findById(userId).lean()
    const businessNumber = normalizePhone(String((user as any)?.neoCallPhoneNumber || ''))

    async function loadOutboundCampaignProgress() {
      const legacyCampaigns = await db
        .collection('outboundcampaigns')
        .find({ userId: { $in: [String(userId), userId] } })
        .sort({ started_at: -1, updatedAt: -1, _id: -1 })
        .limit(1)
        .toArray()

      if (legacyCampaigns.length > 0) {
        const legacyProgress = normalizeLegacyCampaignProgress(legacyCampaigns[0])
        if (legacyProgress) {
          return legacyProgress
        }
      }

      const latestCampaign = await OutboundCampaign.find({ userId })
        .sort({ createdAt: -1, updatedAt: -1, _id: -1 })
        .limit(1)
        .lean()

      if (latestCampaign.length > 0) {
        const normalizedCampaignProgress = normalizeCampaignProgress(latestCampaign[0])
        if (normalizedCampaignProgress) {
          return normalizedCampaignProgress
        }
      }

      for (const collectionName of OUTBOUND_PROGRESS_COLLECTIONS) {
        const progress = await db
          .collection(collectionName)
          .find({ userId: String(userId) })
          .sort({ started_at: -1, createdAt: -1, _id: -1 })
          .limit(1)
          .toArray()

        if (progress.length > 0) {
          return normalizeOutboundProgress(progress[0])
        }
      }

      return null
    }

    const outboundCampaignProgress = await loadOutboundCampaignProgress()

    if (!businessNumber) {
      return NextResponse.json({
        user: user || {
          name: 'Customer',
          email: 'customer@example.com',
          company: 'Demo Company',
        },
        plan: plan || {
          planName: 'Basic',
          callsPerMonth: 0,
        },
        stats: {
          totalCalls: 0,
          completedCalls: 0,
          missedCalls: 0,
          failedCalls: 0,
        },
        recentCalls: [],
        charts: {
          callVolume: [],
          accuracy: [],
        },
        outboundCampaignProgress,
      })
    }

    const now = new Date()
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)
    const chartStartDate = new Date(startOfToday)
    chartStartDate.setDate(chartStartDate.getDate() - (chartDays - 1))

    const [modelCalls, rawCalls] = await Promise.all([
      CallHistory.find({ userId })
        .select('callId duration status date phoneNumber createdAt updatedAt')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      db
        .collection('callhistories')
        .find({ neocall_number: { $exists: true } })
        .project({
          _id: 1,
          callId: 1,
          caller_number: 1,
          duration_s: 1,
          call_status: 1,
          resolution_status: 1,
          neocall_number: 1,
          started_at_iso: 1,
          createdAt: 1,
          date: 1,
          timestamp: 1,
        })
        .limit(100000)
        .toArray(),
    ])

    const combined = new Map<string, DashboardCall>()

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

    const docs = Array.from(combined.values()).sort((a, b) => b.date.getTime() - a.date.getTime())

    let totalCalls = 0
    let completedCalls = 0
    let missedCalls = 0
    let failedCalls = 0

    const volumeMap = new Map<string, number>()
    const accuracyMap = new Map<string, { resolved: number; failed: number }>()

    for (const doc of docs) {
      const status = normalizeStatus(doc.status)
      const resolution = normalizeResolution(doc.resolution)

      totalCalls += 1
      if (isCompletedStatus(status, resolution)) completedCalls += 1
      if (isMissedStatus(status)) missedCalls += 1
      if (isFailedStatus(status, resolution)) failedCalls += 1

      if (doc.date >= chartStartDate) {
        const key = dayKey(doc.date)
        volumeMap.set(key, (volumeMap.get(key) || 0) + 1)

        if (!isMissedStatus(status)) {
          const accuracyEntry = accuracyMap.get(key) || { resolved: 0, failed: 0 }
          if (isCompletedStatus(status, resolution)) accuracyEntry.resolved += 1
          if (isFailedStatus(status, resolution)) accuracyEntry.failed += 1
          accuracyMap.set(key, accuracyEntry)
        }
      }
    }

    const recentCalls = docs.slice(0, 5).map((call) => ({
      id: call.id,
      duration: `${Math.max(0, Number(call.duration) || 0)}s`,
      status: call.status || 'unknown',
      date: new Date(call.date).toISOString().split('T')[0],
      phoneNumber: call.caller || 'Unknown',
    }))

    const callVolume = Array.from({ length: chartDays }, (_, index) => {
      const date = new Date(chartStartDate)
      date.setDate(chartStartDate.getDate() + index)
      const key = dayKey(date)
      const label =
        chartDays === 7
          ? date.toLocaleDateString('en-US', { weekday: 'short' })
          : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      return {
        day: label,
        calls: volumeMap.get(key) || 0,
      }
    })

    const accuracy = Array.from({ length: chartDays }, (_, index) => {
      const date = new Date(chartStartDate)
      date.setDate(chartStartDate.getDate() + index)
      const key = dayKey(date)
      const entry = accuracyMap.get(key)
      const denominator = entry ? entry.resolved + entry.failed : 0
      const accuracyValue = denominator > 0 ? Math.round((entry!.resolved / denominator) * 100) : 0
      const label =
        chartDays === 7
          ? date.toLocaleDateString('en-US', { weekday: 'short' })
          : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      return {
        day: label,
        accuracy: accuracyValue,
      }
    })

    return NextResponse.json({
      user: user || {
        name: 'Customer',
        email: 'customer@example.com',
        company: 'Demo Company',
      },
      plan: plan || {
        planName: 'Basic',
        callsPerMonth: 0,
      },
      stats: {
        totalCalls,
        completedCalls,
        missedCalls,
        failedCalls: Math.max(failedCalls, totalCalls - completedCalls - missedCalls),
      },
      recentCalls,
      charts: {
        callVolume,
        accuracy,
      },
      outboundCampaignProgress,
    })
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    return NextResponse.json({ error: 'Failed to fetch dashboard data' }, { status: 500 })
  }
}
