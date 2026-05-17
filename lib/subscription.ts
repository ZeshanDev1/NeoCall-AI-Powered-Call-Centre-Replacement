import { Types } from 'mongoose'
import { NextResponse } from 'next/server'
import Auth from '@/lib/models/Auth'
import Plan from '@/lib/models/Plan'
import BillingConfig from '@/lib/models/BillingConfig'
import { AuthPayload } from '@/lib/authMiddleware'

export type FixedPlanName = 'Basic' | 'Pro' | 'Enterprise'

export interface FixedPlanConfig {
  planName: FixedPlanName
  price: number
  callsPerMonth: number
  features: string[]
}

export const FIXED_MONTHLY_PLANS: FixedPlanConfig[] = [
  {
    planName: 'Basic',
    price: 99,
    callsPerMonth: 1000,
    features: ['Email support', 'Single business line'],
  },
  {
    planName: 'Pro',
    price: 299,
    callsPerMonth: 5000,
    features: ['Priority support', 'Advanced analytics'],
  },
  {
    planName: 'Enterprise',
    price: 999,
    callsPerMonth: 25000,
    features: ['Dedicated support', 'Custom integrations'],
  },
]

export function getPlanConfig(planName: string): FixedPlanConfig | null {
  return FIXED_MONTHLY_PLANS.find((plan) => plan.planName === planName) || null
}

export async function getBillingPlanCatalog(): Promise<FixedPlanConfig[]> {
  try {
    const config = await BillingConfig.findOne({ key: 'global' }).lean()
    if (!config?.plans || config.plans.length === 0) {
      return FIXED_MONTHLY_PLANS
    }

    const catalogMap = new Map(
      (config.plans as Array<FixedPlanConfig & { enabled?: boolean }>).map((plan) => [plan.planName, plan])
    )

    return FIXED_MONTHLY_PLANS.map((fallbackPlan) => {
      const stored = catalogMap.get(fallbackPlan.planName)
      return {
        planName: fallbackPlan.planName,
        price: stored?.price ?? fallbackPlan.price,
        callsPerMonth: stored?.callsPerMonth ?? fallbackPlan.callsPerMonth,
        features: stored?.features?.length ? stored.features : fallbackPlan.features,
      }
    })
  } catch {
    return FIXED_MONTHLY_PLANS
  }
}

export async function getBillingPlanConfig(planName: string): Promise<FixedPlanConfig | null> {
  const catalog = await getBillingPlanCatalog()
  return catalog.find((plan) => plan.planName === planName) || null
}

export function buildNextRenewalDate(fromDate?: Date) {
  const base = fromDate ? new Date(fromDate) : new Date()
  return new Date(base.getFullYear(), base.getMonth() + 1, base.getDate())
}

export function isSubscriptionActive(plan: {
  status?: string
  renewalDate?: Date | string | null
} | null) {
  if (!plan || plan.status !== 'active' || !plan.renewalDate) {
    return false
  }

  const renewalDate = new Date(plan.renewalDate)
  return renewalDate.getTime() >= Date.now()
}

export async function resolveCustomerAccess(auth: AuthPayload) {
  const authRecord = await Auth.findById(auth.userId).select('role userId').lean()
  if (!authRecord || authRecord.role !== 'customer') {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }

  const userObjectId = new Types.ObjectId(authRecord.userId)
  const plan = await Plan.findOne({ userId: userObjectId })

  let hasActiveSubscription = isSubscriptionActive(plan)
  if (plan && !hasActiveSubscription && plan.status !== 'expired') {
    plan.status = 'expired'
    await plan.save()
  }

  if (plan?.status === 'expired') {
    hasActiveSubscription = false
  }

  return {
    authRecord,
    userId: userObjectId,
    plan,
    hasActiveSubscription,
  }
}

export function requireActiveSubscription(
  hasActiveSubscription: boolean,
  message = 'Active subscription required. Please select or renew a plan in Billing.'
) {
  if (hasActiveSubscription) {
    return null
  }

  return NextResponse.json(
    {
      error: message,
      requiresSubscription: true,
    },
    { status: 402 }
  )
}
