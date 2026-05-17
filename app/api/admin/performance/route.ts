import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import mongoose from 'mongoose'
import Auth from '@/lib/models/Auth'
import CallHistory from '@/lib/models/CallHistory'
import OutboundCampaign from '@/lib/models/OutboundCampaign'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'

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
    if (authResult instanceof NextResponse) return authResult

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) return adminError

    const now = new Date()
    const sevenDaysAgo = new Date(now)
    sevenDaysAgo.setDate(now.getDate() - 7)
    const thirtyDaysAgo = new Date(now)
    thirtyDaysAgo.setDate(now.getDate() - 29)

    // Normalize status/date across both schema variants:
    // - current model fields: status, date
    // - ingestion fields from call logs: call_status, started_at_iso, started_at
    const normalizedBaseProjection = {
      statusNormalized: {
        $toLower: {
          $trim: {
            input: {
              $ifNull: ['$call_status', { $ifNull: ['$status', ''] }],
            },
          },
        },
      },
      dateNormalized: {
        $ifNull: [
          '$date',
          {
            $ifNull: [
              {
                $dateFromString: {
                  dateString: '$started_at_iso',
                  onError: null,
                  onNull: null,
                },
              },
              {
                $cond: [
                  {
                    $and: [{ $ne: ['$started_at', null] }, { $ne: ['$started_at', ''] }],
                  },
                  { $toDate: { $multiply: [{ $toDouble: '$started_at' }, 1000] } },
                  null,
                ],
              },
            ],
          },
        ],
      },
    }

    // ===== CALL QUALITY METRICS =====
    const qualityStats = await CallHistory.aggregate([
      { $project: normalizedBaseProjection },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          successRateAvg: {
            $avg: {
              $cond: [{ $eq: ['$statusNormalized', 'completed'] }, 1, 0],
            },
          },
          failureRateAvg: {
            $avg: {
              $cond: [{ $eq: ['$statusNormalized', 'failed'] }, 1, 0],
            },
          },
          retryRateAvg: {
            $avg: {
              $cond: [
                {
                  $in: [
                    '$statusNormalized',
                    ['missed', 'no-answer', 'no_answer', 'unanswered', 'busy'],
                  ],
                },
                1,
                0,
              ],
            },
          },
          answerRateAvg: {
            $avg: {
              $cond: [
                {
                  $not: [
                    {
                      $in: [
                        '$statusNormalized',
                        ['missed', 'no-answer', 'no_answer', 'unanswered', 'busy'],
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ])

    const overallQuality = qualityStats[0] || {
      total: 0,
      successRateAvg: 0,
      failureRateAvg: 0,
      retryRateAvg: 0,
      answerRateAvg: 0,
    }

    const avgToPct = (value: number | null | undefined) => Math.round((Number(value || 0) * 100 + Number.EPSILON) * 100) / 100

    const successRate = avgToPct(overallQuality.successRateAvg)
    const failureRate = avgToPct(overallQuality.failureRateAvg)
    const retryRate = avgToPct(overallQuality.retryRateAvg)
    const answerRate = avgToPct(overallQuality.answerRateAvg)

    // ===== USAGE GROWTH METRICS - 30 DAY CALL VOLUME TREND =====
    const dailyCallsData = await CallHistory.aggregate([
      { $project: normalizedBaseProjection },
      { $match: { dateNormalized: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$dateNormalized' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ])

    const callsByDate = new Map<string, number>(
      dailyCallsData.map((d) => [String(d._id), Number(d.count || 0)])
    )
    const callsTrend: Array<{ date: string; calls: number }> = []

    for (let i = 0; i < 30; i += 1) {
      const d = new Date(thirtyDaysAgo)
      d.setDate(thirtyDaysAgo.getDate() + i)
      const key = d.toISOString().slice(0, 10)
      callsTrend.push({ date: key, calls: callsByDate.get(key) || 0 })
    }

    // Peak hours calculation (last 7 days)
    const peakHours = await CallHistory.aggregate([
      { $project: normalizedBaseProjection },
      { $match: { dateNormalized: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $hour: '$dateNormalized' },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 3 },
    ])

    const peakHoursFormatted = peakHours
      .map((h) => ({
        hour: `${String(h._id).padStart(2, '0')}:00`,
        calls: h.count,
      }))
      .sort((a, b) => parseInt(a.hour) - parseInt(b.hour))

    // ===== CAMPAIGN PERFORMANCE - FROM OUTBOUNDCAMPAIGNFILES + LEGACY OUTBOUNDCAMPAIGNS =====
    const fileCampaignStats = await OutboundCampaign.aggregate([
      {
        $group: {
          _id: null,
          totalCampaigns: { $sum: 1 },
          completedCampaigns: { $sum: { $cond: [{ $eq: ['$campaignStatus', 'complete'] }, 1, 0] } },
          activeCampaigns: { $sum: { $cond: [{ $eq: ['$campaignStatus', 'start'] }, 1, 0] } },
          totalLeads: { $sum: { $size: '$leads' } },
        },
      },
    ])

    const fileCampaigns = fileCampaignStats[0] || {
      totalCampaigns: 0,
      completedCampaigns: 0,
      activeCampaigns: 0,
      totalLeads: 0,
    }

    // Lead stats from outboundcampaignfiles
    const fileLeadStats = await OutboundCampaign.aggregate([
      { $unwind: '$leads' },
      {
        $group: {
          _id: '$leads.status',
          count: { $sum: 1 },
        },
      },
    ])

    const leadStatusMap: any = {}
    fileLeadStats.forEach((stat: any) => {
      leadStatusMap[stat._id] = stat.count
    })

    // Legacy collection stats: outboundcampaigns
    const db = mongoose.connection.db
    let legacyTotals = {
      totalCampaigns: 0,
      completedCampaigns: 0,
      activeCampaigns: 0,
      completedLeads: 0,
      failedLeads: 0,
      scheduledLeads: 0,
    }

    if (db) {
      const legacyAggregate = await db
        .collection('outboundcampaigns')
        .aggregate([
          {
            $project: {
              isComplete: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$status', 'complete'] },
                      { $eq: ['$campaign_status', 'complete'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
              isActive: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$status', 'start'] },
                      { $eq: ['$campaign_status', 'start'] },
                      { $eq: ['$status', 'running'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
              completedContacts: {
                $size: {
                  $filter: {
                    input: { $ifNull: ['$contacts', []] },
                    as: 'contact',
                    cond: {
                      $eq: [
                        {
                          $ifNull: ['$$contact.status', '$$contact.call_status'],
                        },
                        'completed',
                      ],
                    },
                  },
                },
              },
              failedContacts: {
                $size: {
                  $filter: {
                    input: { $ifNull: ['$contacts', []] },
                    as: 'contact',
                    cond: {
                      $eq: [
                        {
                          $ifNull: ['$$contact.status', '$$contact.call_status'],
                        },
                        'failed',
                      ],
                    },
                  },
                },
              },
              scheduledContacts: {
                $size: {
                  $filter: {
                    input: { $ifNull: ['$contacts', []] },
                    as: 'contact',
                    cond: {
                      $eq: [
                        {
                          $ifNull: ['$$contact.status', '$$contact.call_status'],
                        },
                        'scheduled',
                      ],
                    },
                  },
                },
              },
            },
          },
          {
            $group: {
              _id: null,
              totalCampaigns: { $sum: 1 },
              completedCampaigns: { $sum: '$isComplete' },
              activeCampaigns: { $sum: '$isActive' },
              completedLeads: { $sum: '$completedContacts' },
              failedLeads: { $sum: '$failedContacts' },
              scheduledLeads: { $sum: '$scheduledContacts' },
            },
          },
        ])
        .toArray()

      legacyTotals = legacyAggregate[0] || legacyTotals
    }

    const completedLeads = (leadStatusMap['completed'] || 0) + legacyTotals.completedLeads
    const failedLeads = (leadStatusMap['failed'] || 0) + legacyTotals.failedLeads
    const scheduledLeads = (leadStatusMap['scheduled'] || 0) + legacyTotals.scheduledLeads
    const totalLeads = completedLeads + failedLeads + scheduledLeads
    const campaignSuccessRate = totalLeads > 0 ? Math.round((completedLeads / totalLeads) * 100) : 0

    // Latency metrics (used by Monitoring page)
    const latencyOverallAgg = await CallHistory.aggregate([
      {
        $group: {
          _id: null,
          asr_avg: { $avg: '$metrics.asr_latency_avg' },
          llm_avg: { $avg: '$metrics.llm_latency_avg' },
          tts_avg: { $avg: '$metrics.tts_latency_avg' },
        },
      },
    ])

    const latencyRecentAgg = await CallHistory.aggregate([
      { $match: { date: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: null,
          asr_avg: { $avg: '$metrics.asr_latency_avg' },
          llm_avg: { $avg: '$metrics.llm_latency_avg' },
          tts_avg: { $avg: '$metrics.tts_latency_avg' },
        },
      },
    ])

    const latencyOverall = latencyOverallAgg[0] || {
      asr_avg: null,
      llm_avg: null,
      tts_avg: null,
    }

    const latencyRecent7Days = latencyRecentAgg[0] || {
      asr_avg: null,
      llm_avg: null,
      tts_avg: null,
    }

    return NextResponse.json({
      callQuality: {
        successRate,
        failureRate,
        retryRate,
        answerRate,
      },
      usageGrowth: {
        callsTrend,
        peakHours: peakHoursFormatted,
      },
      campaignPerformance: {
        totalCampaigns: fileCampaigns.totalCampaigns + legacyTotals.totalCampaigns,
        activeCampaigns: fileCampaigns.activeCampaigns + legacyTotals.activeCampaigns,
        completedCampaigns: fileCampaigns.completedCampaigns + legacyTotals.completedCampaigns,
        totalLeads,
        completedLeads,
        failedLeads,
        scheduledLeads,
        successRate: campaignSuccessRate,
      },
      latencyMetrics: {
        overall: latencyOverall,
        recent7Days: latencyRecent7Days,
      },
    })
  } catch (error) {
    console.error('Error computing performance metrics:', error)
    return NextResponse.json({ error: 'Failed to compute performance metrics' }, { status: 500 })
  }
}
