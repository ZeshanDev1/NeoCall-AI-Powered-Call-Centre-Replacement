import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import Invoice from '@/lib/models/Invoice'
import Plan from '@/lib/models/Plan'
import BillingConfig from '@/lib/models/BillingConfig'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { FIXED_MONTHLY_PLANS } from '@/lib/subscription'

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

function currency(value: number) {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
}

async function requireAdmin(auth: AuthPayload) {
  const adminAuth = await Auth.findById(auth.userId).select('role').lean()
  if (!adminAuth || adminAuth.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

type AdminBillingPlan = {
  planName: 'Basic' | 'Pro' | 'Enterprise'
  price: number
  callsPerMonth: number
  features: string[]
  enabled: boolean
}

function normalizeFeatures(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean)
  }

  if (typeof value === 'string') {
    return value
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean)
  }

  return []
}

async function getBillingConfigDoc(updatedBy?: string) {
  let config = await BillingConfig.findOne({ key: 'global' })
  if (!config) {
    config = await BillingConfig.create({
      key: 'global',
      plans: FIXED_MONTHLY_PLANS.map((plan) => ({
        ...plan,
        enabled: true,
      })),
      updatedBy: updatedBy || undefined,
    })
  }
  return config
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

    const now = new Date()
    const monthStart = startOfMonth(now)
    const todayStart = startOfDay(now)

    const [monthlyRevenueAgg, outstandingAgg, activeSubscriptions, revenueByPlanAgg, recentInvoices, billingConfig] = await Promise.all([
      Invoice.aggregate<{ total: number }>([
        { $match: { status: 'paid', date: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Invoice.aggregate<{ total: number; count: number }>([
        { $match: { status: { $in: ['pending', 'failed'] } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Plan.countDocuments({ status: 'active' }),
      Plan.aggregate<{ _id: string; revenue: number; subscriptions: number }>([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$planName',
            revenue: { $sum: '$price' },
            subscriptions: { $sum: 1 },
          },
        },
        { $sort: { revenue: -1 } },
      ]),
      Invoice.find({ date: { $gte: todayStart } })
        .sort({ date: -1 })
        .limit(8)
        .populate({ path: 'userId', select: 'businessName company name email' })
        .lean(),
      getBillingConfigDoc((authResult as AuthPayload).userId),
    ])

    const planOrder = ['Basic', 'Pro', 'Enterprise'] as const
    const planMap = new Map<string, { revenue: number; subscriptions: number }>()
    revenueByPlanAgg.forEach((entry) => {
      planMap.set(entry._id, {
        revenue: entry.revenue || 0,
        subscriptions: entry.subscriptions || 0,
      })
    })

    const revenueByPlan = planOrder.map((planName) => ({
      plan: planName,
      revenue: planMap.get(planName)?.revenue || 0,
      subscriptions: planMap.get(planName)?.subscriptions || 0,
    }))

    return NextResponse.json({
      metrics: {
        monthlyRevenue: monthlyRevenueAgg[0]?.total || 0,
        outstandingInvoices: outstandingAgg[0]?.total || 0,
        outstandingInvoiceCount: outstandingAgg[0]?.count || 0,
        activeSubscriptions,
      },
      charts: {
        revenueByPlan,
      },
      recentInvoices: recentInvoices.map((invoice: any) => ({
        id: invoice.invoiceNumber,
        businessName: invoice.userId?.businessName || invoice.userId?.company || invoice.userId?.name || invoice.userId?.email || 'Unknown Business',
        amount: invoice.amount || 0,
        status: invoice.status,
        date: invoice.date ? new Date(invoice.date).toISOString().split('T')[0] : '',
      })),
      billingPlans: (billingConfig?.plans || FIXED_MONTHLY_PLANS).map((plan: AdminBillingPlan) => ({
        planName: plan.planName,
        price: plan.price,
        callsPerMonth: plan.callsPerMonth,
        features: plan.features,
        enabled: plan.enabled ?? true,
      })),
    })
  } catch (error) {
    console.error('Error fetching admin billing data:', error)
    return NextResponse.json({ error: 'Failed to fetch admin billing data' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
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

    const body = await request.json()
    const planName = String(body?.planName || '').trim() as AdminBillingPlan['planName']
    const price = Number(body?.price)
    const callsPerMonth = Number(body?.callsPerMonth)
    const features = normalizeFeatures(body?.features)
    const enabled = body?.enabled === undefined ? true : !!body.enabled

    if (!['Basic', 'Pro', 'Enterprise'].includes(planName)) {
      return NextResponse.json({ error: 'Invalid plan name' }, { status: 400 })
    }

    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json({ error: 'Plan price must be a valid positive number' }, { status: 400 })
    }

    if (!Number.isFinite(callsPerMonth) || callsPerMonth < 0) {
      return NextResponse.json({ error: 'Calls per month must be a valid positive number' }, { status: 400 })
    }

    const config = await getBillingConfigDoc((authResult as AuthPayload).userId)
    const existingIndex = (config.plans || []).findIndex((plan: any) => plan.planName === planName)
    const planPayload = { planName, price, callsPerMonth, features, enabled }

    if (existingIndex >= 0) {
      config.plans[existingIndex] = planPayload as any
    } else {
      config.plans.push(planPayload as any)
    }

    config.updatedBy = (authResult as AuthPayload).userId as any
    await config.save()

    return NextResponse.json({
      message: 'Billing plan updated successfully',
      plan: planPayload,
    })
  } catch (error) {
    console.error('Error updating billing plan:', error)
    return NextResponse.json({ error: 'Failed to update billing plan' }, { status: 500 })
  }
}