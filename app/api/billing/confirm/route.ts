import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Plan from '@/lib/models/Plan'
import Invoice from '@/lib/models/Invoice'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import { buildNextRenewalDate, getBillingPlanConfig, resolveCustomerAccess } from '@/lib/subscription'

export async function POST(request: NextRequest) {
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

    const { userId, plan: currentPlan } = resolved

    const body = await request.json()
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
    const paymentIntentId = typeof body?.paymentIntentId === 'string' ? body.paymentIntentId.trim() : ''

    if (!sessionId && !paymentIntentId) {
      return NextResponse.json({ error: 'sessionId or paymentIntentId is required' }, { status: 400 })
    }

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY
    if (!stripeSecretKey) {
      return NextResponse.json({ error: 'Stripe is not configured' }, { status: 500 })
    }

    let selectedPlan = null as Awaited<ReturnType<typeof getBillingPlanConfig>>
    let invoiceNumber = ''

    if (paymentIntentId) {
      const intentResponse = await fetch(`https://api.stripe.com/v1/payment_intents/${paymentIntentId}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
        cache: 'no-store',
      })

      const paymentIntent = await intentResponse.json()
      if (!intentResponse.ok) {
        console.error('Stripe PaymentIntent fetch failed:', paymentIntent)
        return NextResponse.json({ error: 'Failed to verify Stripe payment' }, { status: 500 })
      }

      if (paymentIntent?.status !== 'succeeded') {
        return NextResponse.json({ error: 'Payment not completed' }, { status: 400 })
      }

      const metadataPlan = typeof paymentIntent?.metadata?.planName === 'string' ? paymentIntent.metadata.planName : ''
      selectedPlan = await getBillingPlanConfig(metadataPlan)
      invoiceNumber = `INV-${paymentIntentId}`
    } else {
      const stripeResponse = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
        cache: 'no-store',
      })

      const session = await stripeResponse.json()
      if (!stripeResponse.ok) {
        console.error('Stripe session fetch failed:', session)
        return NextResponse.json({ error: 'Failed to verify Stripe payment' }, { status: 500 })
      }

      if (session?.payment_status !== 'paid') {
        return NextResponse.json({ error: 'Payment not completed' }, { status: 400 })
      }

      const metadataPlan = typeof session?.metadata?.planName === 'string' ? session.metadata.planName : ''
      selectedPlan = await getBillingPlanConfig(metadataPlan)
      invoiceNumber = `INV-${sessionId}`
    }

    const existingInvoice = await Invoice.findOne({ userId, invoiceNumber }).lean()
    if (existingInvoice) {
      return NextResponse.json({
        success: true,
        message: 'Payment already confirmed.',
      })
    }

    if (!selectedPlan) {
      return NextResponse.json({ error: 'Invalid plan metadata from Stripe payment' }, { status: 400 })
    }

    const nextRenewalDate = currentPlan && currentPlan.renewalDate && currentPlan.renewalDate > new Date()
      ? buildNextRenewalDate(currentPlan.renewalDate)
      : buildNextRenewalDate()

    const plan = await Plan.findOneAndUpdate(
      { userId },
      {
        planName: selectedPlan.planName,
        price: selectedPlan.price,
        callsPerMonth: selectedPlan.callsPerMonth,
        features: selectedPlan.features,
        renewalDate: nextRenewalDate,
        status: 'active',
        paymentMethod: 'stripe',
        paymentStatus: 'verified',
      },
      { upsert: true, new: true }
    )

    await Invoice.create({
      userId,
      invoiceNumber,
      amount: selectedPlan.price,
      status: 'paid',
      date: new Date(),
    })

    return NextResponse.json({
      success: true,
      message: 'Payment verified and subscription activated.',
      plan,
    })
  } catch (error) {
    console.error('Error confirming Stripe checkout:', error)
    return NextResponse.json({ error: 'Failed to confirm checkout' }, { status: 500 })
  }
}
