import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Invoice from '@/lib/models/Invoice'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import {
  FIXED_MONTHLY_PLANS,
  getBillingPlanCatalog,
  getBillingPlanConfig,
  isSubscriptionActive,
  resolveCustomerAccess,
} from '@/lib/subscription'

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const { userId, plan } = resolved
    const invoices = await Invoice.find({ userId }).sort({ date: -1 })

    const availablePlans = await getBillingPlanCatalog()

    return NextResponse.json({
      availablePlans,
      hasActiveSubscription: isSubscriptionActive(plan),
      plan: plan
        ? {
            planName: plan.planName,
            price: plan.price,
            callsPerMonth: plan.callsPerMonth,
            features: plan.features,
            renewalDate: plan.renewalDate,
            status: plan.status,
            paymentMethod: plan.paymentMethod,
            paymentStatus: plan.paymentStatus,
            transferReference: plan.transferReference || null,
          }
        : null,
      invoices: invoices.map((inv) => ({
        id: inv.invoiceNumber,
        date: inv.date.toISOString().split('T')[0],
        amount: `$${inv.amount.toFixed(2)}`,
        status: inv.status.charAt(0).toUpperCase() + inv.status.slice(1),
      })),
    })
  } catch (error) {
    console.error('Error fetching billing data:', error)
    return NextResponse.json({ error: 'Failed to fetch billing data' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const body = await request.json()
    const selectedPlanName = typeof body?.planName === 'string' ? body.planName : ''

    const selectedPlan = await getBillingPlanConfig(selectedPlanName)
    if (!selectedPlan) {
      return NextResponse.json({ error: 'Invalid plan selected' }, { status: 400 })
    }

    const resolved = await resolveCustomerAccess(authResult as AuthPayload)
    if (resolved.error) {
      return resolved.error
    }

    const { userId } = resolved
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY
    const stripePublishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
    if (!stripeSecretKey) {
      return NextResponse.json({ error: 'Stripe is not configured' }, { status: 500 })
    }
    if (!stripePublishableKey) {
      return NextResponse.json({ error: 'Stripe publishable key is missing' }, { status: 500 })
    }

    const paymentIntentBody = new URLSearchParams({
      amount: String(Math.round(selectedPlan.price * 100)),
      currency: 'usd',
      description: `NeoCall ${selectedPlan.planName} monthly subscription`,
      'automatic_payment_methods[enabled]': 'true',
      'metadata[userId]': String(userId),
      'metadata[planName]': selectedPlan.planName,
    })

    if (authResult.email) {
      paymentIntentBody.set('receipt_email', authResult.email)
    }

    const stripeResponse = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: paymentIntentBody.toString(),
      cache: 'no-store',
    })

    const stripePayload = await stripeResponse.json()
    if (!stripeResponse.ok || !stripePayload?.client_secret || !stripePayload?.id) {
      console.error('Stripe PaymentIntent creation failed:', stripePayload)
      return NextResponse.json({ error: 'Failed to create Stripe payment intent' }, { status: 500 })
    }

    return NextResponse.json(
      {
        success: true,
        clientSecret: stripePayload.client_secret,
        paymentIntentId: stripePayload.id,
        publishableKey: stripePublishableKey,
      },
      { status: 200 }
    )
  } catch (error) {
    console.error('Error updating billing data:', error)
    return NextResponse.json({ error: 'Failed to update billing data' }, { status: 500 })
  }
}
