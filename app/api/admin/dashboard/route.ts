import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import User from '@/lib/models/User'
import Plan from '@/lib/models/Plan'
import Invoice from '@/lib/models/Invoice'
import mongoose from 'mongoose'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function startOfDay(date: Date) {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

function startOfMonth(date: Date) {
  const next = new Date(date)
  next.setDate(1)
  next.setHours(0, 0, 0, 0)
  return next
}

function addMonths(date: Date, months: number) {
  const next = new Date(date)
  next.setMonth(next.getMonth() + months)
  return next
}

function monthKey(date: Date) {
  return date.toISOString().slice(0, 7)
}

function monthLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
}

function currency(value: number) {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

async function requireAdmin(auth: AuthPayload) {
  const adminAuth = await Auth.findById(auth.userId).select('role').lean()
  if (!adminAuth || adminAuth.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

const PLAN_COLORS = {
  Basic: 'var(--color-chart-1)',
  Pro: 'var(--color-chart-2)',
  Enterprise: 'var(--color-chart-3)',
} as const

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

    const now = new Date()
    const todayStart = startOfDay(now)
    const monthStart = startOfMonth(now)
    const trendStart = addMonths(monthStart, -5)

    const [totalBusinesses, approvedBusinesses, activeSubscriptions, totalCallsToday, monthlyRevenueAgg, revenueTrendAgg, planDistributionAgg, topBusinessCalls, topBusinessRevenue] = await Promise.all([
      User.countDocuments({ role: 'business_admin' }),
      User.countDocuments({ role: 'business_admin', approvalStatus: 'approved' }),
      Plan.countDocuments({ status: 'active' }),
      (mongoose.connection.db || mongoose.connection).collection('callhistories').countDocuments({
        $or: [
          { started_at_iso: { $regex: new RegExp('^' + now.toISOString().split('T')[0]) } },
          { date: { $gte: todayStart } }
        ]
      }),
      Invoice.aggregate<{ total: number }>([
        { $match: { status: 'paid', date: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Invoice.aggregate<{ _id: string; revenue: number }>([
        { $match: { status: 'paid', date: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
            revenue: { $sum: '$amount' },
          },
        },
      ]),
      Plan.aggregate<{ _id: string; value: number }>([
        { $match: { status: 'active' } },
        { $group: { _id: '$planName', value: { $sum: 1 } } },
      ]),
      ((mongoose.connection.db || mongoose.connection) as any).collection('callhistories').aggregate<{ _id: string; calls: number }>([
        { $match: { started_at_iso: { $gte: monthStart.toISOString() } } },
        { $group: { _id: '$neocall_number', calls: { $sum: 1 } } },
        { $sort: { calls: -1 } },
        { $limit: 5 },
      ]).toArray(),
      Invoice.aggregate<{ _id: string; revenue: number }>([
        { $match: { status: 'paid', date: { $gte: monthStart } } },
        { $group: { _id: '$userId', revenue: { $sum: '$amount' } } },
      ]),
    ])

    const monthlyRevenue = monthlyRevenueAgg[0]?.total || 0

    const trendMap = new Map<string, number>()
    revenueTrendAgg.forEach((entry) => {
      trendMap.set(entry._id, entry.revenue || 0)
    })

    const monthlyRevenueTrend = Array.from({ length: 6 }, (_, index) => {
      const monthDate = addMonths(trendStart, index)
      const key = monthKey(monthDate)
      return {
        month: monthLabel(monthDate),
        revenue: trendMap.get(key) || 0,
      }
    })

    const planCountMap = new Map<string, number>()
    planDistributionAgg.forEach((entry) => {
      planCountMap.set(entry._id, entry.value || 0)
    })

    const planDistribution = (['Basic', 'Pro', 'Enterprise'] as const).map((planName) => ({
      name: planName,
      value: planCountMap.get(planName) || 0,
      color: PLAN_COLORS[planName],
    }))

    const allAdmins = await User.find({ role: 'business_admin' })
      .select('name company businessName approvalStatus neoCallPhoneNumber _id')
      .lean();

    const userByPhoneMap = new Map<string, any>();
    const userByIdMap = new Map<string, any>();
    allAdmins.forEach((user: any) => {
      userByIdMap.set(user._id.toString(), user);
      if (user.neoCallPhoneNumber) {
        userByPhoneMap.set(user.neoCallPhoneNumber.replace(/\\D/g, ''), user);
      }
    });

    const businessIds = Array.from(userByIdMap.keys());
    const businessPlans = businessIds.length
      ? await Plan.find({ userId: { $in: businessIds } })
          .select('userId planName status price')
          .lean()
      : [];

    const planMap = new Map<string, any>()
    businessPlans.forEach((plan: any) => {
      planMap.set(plan.userId.toString(), plan)
    })

    const revenueMap = new Map<string, number>()
    topBusinessRevenue.forEach((entry) => {
      revenueMap.set(entry._id.toString(), entry.revenue || 0)
    })

    const topBusinessesRaw = topBusinessCalls.map((entry) => {
      const phoneRaw = entry._id ? entry._id.replace(/\\D/g, '') : '';
      const user = userByPhoneMap.get(phoneRaw);
      if (!user) return null;

      const userIdStr = user._id.toString();
      const plan = planMap.get(userIdStr);
      const businessName = user?.businessName || user?.company || user?.name || 'Unknown Business'

      return {
        id: userIdStr,
        businessName,
        planName: plan?.planName || 'No plan',
        calls: entry.calls || 0,
        revenue: revenueMap.get(userIdStr) || 0,
        approvalStatus: user?.approvalStatus || 'not_submitted',
      }
    }).filter(Boolean);

    // Limit to 5 valid top businesses
    const topBusinesses = topBusinessesRaw.slice(0, 5);

    return NextResponse.json({
      metrics: {
        totalBusinesses,
        approvedBusinesses,
        activeSubscriptions,
        totalCallsToday,
        monthlyRevenue,
      },
      charts: {
        monthlyRevenueTrend,
        planDistribution,
      },
      topBusinesses,
    })
  } catch (error) {
    console.error('Error fetching admin dashboard data:', error)
    return NextResponse.json({ error: 'Failed to fetch admin dashboard data' }, { status: 500 })
  }
}