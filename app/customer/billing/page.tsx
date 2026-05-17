"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  Gauge,
  Lock,
  Sparkles,
  Wallet,
} from "lucide-react"
import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { CardElement, Elements, useElements, useStripe } from "@stripe/react-stripe-js"
import { loadStripe, StripeCardElementOptions } from "@stripe/stripe-js"
import { useTheme } from "next-themes"

type PlanName = "Basic" | "Pro" | "Enterprise"

interface BillingData {
  availablePlans: Array<{
    planName: PlanName
    price: number
    callsPerMonth: number
    features: string[]
  }>
  hasActiveSubscription: boolean
  plan: {
    planName: string
    price: number
    callsPerMonth: number
    features: string[]
    renewalDate: string
    status: "active" | "expired"
    paymentStatus: "pending_verification" | "verified"
    paymentMethod?: "bank_transfer" | "stripe"
  } | null
  invoices: Array<{
    id: string
    date: string
    amount: string
    status: string
  }>
}

interface DashboardUsageData {
  stats?: {
    totalCalls?: number
  }
}

interface PaymentFormProps {
  clientSecret: string
  elementOptions: StripeCardElementOptions
  selectedPlanLabel: string
  selectedPlanPrice: number
  onSuccess: (paymentIntentId: string) => Promise<void>
  onCancel: () => void
  onError: (message: string) => void
}

function getCardElementOptions(isDark: boolean): StripeCardElementOptions {
  return {
    style: {
      base: {
        color: isDark ? "#f8fafc" : "#111827",
        fontSize: "16px",
        fontSmoothing: "antialiased",
        iconColor: isDark ? "#f8fafc" : "#111827",
        "::placeholder": {
          color: isDark ? "#94a3b8" : "#6b7280",
        },
      },
      invalid: {
        color: "#ef4444",
        iconColor: "#ef4444",
      },
    },
  }
}

function PaymentForm({
  clientSecret,
  elementOptions,
  selectedPlanLabel,
  selectedPlanPrice,
  onSuccess,
  onCancel,
  onError,
}: PaymentFormProps) {
  const stripe = useStripe()
  const elements = useElements()
  const [processing, setProcessing] = useState(false)

  const handlePayNow = async () => {
    if (!stripe || !elements) {
      onError("Stripe is still loading. Please wait a second.")
      return
    }

    const card = elements.getElement(CardElement)
    if (!card) {
      onError("Card input is not ready")
      return
    }

    setProcessing(true)
    onError("")

    try {
      const result = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card,
        },
      })

      if (result.error) {
        onError(result.error.message || "Payment failed")
        return
      }

      const intentId = result.paymentIntent?.id || ""
      const status = result.paymentIntent?.status || ""
      if (status !== "succeeded" || !intentId) {
        onError("Payment was not completed")
        return
      }

      await onSuccess(intentId)
    } catch (err: any) {
      onError(err?.message || "Payment failed")
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-3xl border border-border/70 bg-background/80 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-foreground">Card details</p>
            <p className="text-xs text-muted-foreground">Encrypted and processed by Stripe.</p>
          </div>
          <Badge variant="outline" className="gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
            <Lock className="h-3.5 w-3.5" />
            Secure
          </Badge>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card/70 p-3 shadow-inner">
          <CardElement options={elementOptions} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 text-sm">
          <span className="text-muted-foreground">Selected plan</span>
          <span className="font-medium text-foreground">{selectedPlanLabel} · ${selectedPlanPrice}/month</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={handlePayNow} disabled={processing || !stripe} className="gap-2 rounded-full bg-foreground px-5 text-background hover:bg-foreground/90">
          <CreditCard className="h-4 w-4" />
          {processing ? "Processing..." : "Pay now"}
        </Button>
        <Button onClick={onCancel} variant="outline" className="rounded-full bg-transparent" disabled={processing}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

const fallbackPlans: BillingData["availablePlans"] = [
  {
    planName: "Basic",
    price: 99,
    callsPerMonth: 1000,
    features: ["Email support", "Single business line", "Starter analytics"],
  },
  {
    planName: "Pro",
    price: 299,
    callsPerMonth: 5000,
    features: ["Priority support", "Advanced analytics", "Automation workflows"],
  },
  {
    planName: "Enterprise",
    price: 999,
    callsPerMonth: 25000,
    features: ["Dedicated support", "Custom integrations", "SLA coverage"],
  },
]

const planMeta: Record<PlanName, { icon: typeof Wallet; tone: string; label: string }> = {
  Basic: { icon: Wallet, tone: "bg-sky-500/10 text-sky-600", label: "Essential" },
  Pro: { icon: Sparkles, tone: "bg-violet-500/10 text-violet-600", label: "Growth" },
  Enterprise: { icon: Gauge, tone: "bg-emerald-500/10 text-emerald-600", label: "Scale" },
}

function BillingPageContent() {
  const searchParams = useSearchParams()
  const [data, setData] = useState<BillingData | null>(null)
  const [usageData, setUsageData] = useState<DashboardUsageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [selectedPlan, setSelectedPlan] = useState<PlanName>("Basic")
  const [clientSecret, setClientSecret] = useState("")
  const [stripePromise, setStripePromise] = useState<ReturnType<typeof loadStripe> | null>(null)
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null)
  const { theme } = useTheme()
  const isDark = theme === "dark"

  const loadBillingData = async () => {
    try {
      const response = await fetch("/api/billing", { credentials: "include" })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to fetch billing data")
      }

      setData(result)
      if (result?.plan?.planName === "Basic" || result?.plan?.planName === "Pro" || result?.plan?.planName === "Enterprise") {
        setSelectedPlan(result.plan.planName)
      }

      try {
        const dashboardResponse = await fetch("/api/dashboard", { cache: "no-store", credentials: "include" })
        if (dashboardResponse.ok) {
          const dashboardResult = await dashboardResponse.json()
          setUsageData(dashboardResult)
        } else {
          setUsageData(null)
        }
      } catch {
        setUsageData(null)
      }
    } catch (err: any) {
      setError(err.message || "Error fetching billing data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBillingData()
  }, [])

  useEffect(() => {
    if (searchParams.get("required") === "1") {
      setMessage("A subscription is required to access dashboard, knowledge upload, and calling features.")
    }
  }, [searchParams])

  useEffect(() => {
    const checkoutStatus = searchParams.get("checkout")
    if (checkoutStatus === "cancelled") {
      setMessage("Stripe checkout was cancelled.")
    }
  }, [searchParams])

  const handleCreatePaymentIntent = async () => {
    setError("")
    setMessage("")
    setSaving(true)

    try {
      const response = await fetch("/api/billing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          planName: selectedPlan,
        }),
      })

      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error || "Failed to update plan")
      }

      if (!result.clientSecret || !result.publishableKey) {
        throw new Error("Stripe payment setup failed")
      }

      setClientSecret(result.clientSecret)
      setStripePromise(loadStripe(result.publishableKey))
      setMessage("Payment form is ready. Enter your card details to continue.")
    } catch (err: any) {
      setError(err.message || "Failed to update plan")
    } finally {
      setSaving(false)
    }
  }

  const handlePaymentSuccess = async (paymentIntentId: string) => {
    const response = await fetch("/api/billing/confirm", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ paymentIntentId }),
    })

    const result = await response.json()
    if (!response.ok) {
      throw new Error(result.error || "Failed to confirm payment")
    }

    setMessage("Payment successful. Your subscription is now active.")
    setClientSecret("")
    await loadBillingData()
  }

  const handleDownloadInvoice = async (invoiceId: string) => {
    try {
      setDownloadingInvoiceId(invoiceId)
      setError("")

      const response = await fetch(`/api/billing/invoices/${encodeURIComponent(invoiceId)}`, {
        method: "GET",
        credentials: "include",
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result?.error || "Failed to download invoice")
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `${invoiceId}.pdf`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setError(err?.message || "Failed to download invoice")
    } finally {
      setDownloadingInvoiceId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="rounded-4xl border border-border/60 bg-card/80 p-8 shadow-sm">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Billing & Subscription</h1>
          <p className="mt-2 text-muted-foreground">Loading your billing dashboard...</p>
        </div>
      </div>
    )
  }

  const plans = data?.availablePlans || fallbackPlans
  const plan = data?.plan
  const invoices = data?.invoices || []
  const currentPlanName = plan?.planName === "Basic" || plan?.planName === "Pro" || plan?.planName === "Enterprise" ? plan.planName : null
  const selectedPlanData = plans.find((item) => item.planName === selectedPlan) || plans[0]
  const usageLimit = plan?.callsPerMonth || selectedPlanData?.callsPerMonth || 0
  const usedCalls = usageData?.stats?.totalCalls || 0
  const usagePercent = usageLimit > 0 ? Math.min(100, Math.round((usedCalls / usageLimit) * 100)) : 0
  const isExpired = plan?.status === "expired" || (!!plan?.renewalDate && new Date(plan.renewalDate) < new Date())
  const paymentMethodLabel = plan?.paymentMethod === "stripe" ? "Stripe" : plan?.paymentMethod === "bank_transfer" ? "Bank transfer" : "Not set"
  const paymentStatusLabel = plan?.paymentStatus === "verified" ? "Verified" : "Pending verification"

  return (
    <div className="space-y-8 pb-10">
      {message && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 shadow-sm">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p className="text-sm text-emerald-700 dark:text-emerald-400">{message}</p>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 shadow-sm">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
          <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
        </div>
      )}

      <Card className="rounded-[1.75rem] border-border/70 bg-card/90 p-6 shadow-sm md:p-8">
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Current plan</p>
                <h2 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">{currentPlanName || "No plan selected"}</h2>
              </div>
              {currentPlanName && (
                <Badge className={`rounded-full px-3 py-1.5 text-xs font-medium ${planMeta[currentPlanName].tone}`}>
                  {planMeta[currentPlanName].label}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Badge
                variant={data?.hasActiveSubscription ? "default" : "destructive"}
                className="gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
              >
                {data?.hasActiveSubscription ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                {data?.hasActiveSubscription ? "Active" : "Inactive"}
              </Badge>
              {plan?.renewalDate && (
                <Badge variant="outline" className="rounded-full px-3 py-1 text-xs font-medium">
                  Renews {new Date(plan.renewalDate).toLocaleDateString()}
                </Badge>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-border/70 pt-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Usage this month</p>
                <p className="mt-1 text-lg font-semibold text-foreground">
                  {usedCalls.toLocaleString()} / {usageLimit.toLocaleString()} calls
                </p>
              </div>
              <Badge variant="outline" className="rounded-full px-3 py-1 text-xs font-medium">
                {usagePercent}%
              </Badge>
            </div>
            <Progress value={usagePercent} className="h-2.5 rounded-full" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{usedCalls.toLocaleString()} used</span>
              <span>{Math.max(usageLimit - usedCalls, 0).toLocaleString()} remaining</span>
            </div>
          </div>
        </div>
      </Card>

      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">Pricing plans</h2>
          <p className="mt-1 text-sm text-muted-foreground">Choose the plan that fits your call volume.</p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {plans.map((item) => {
            const selected = selectedPlan === item.planName
            const meta = planMeta[item.planName]
            const Icon = meta.icon
            return (
              <Card
                key={item.planName}
                className={`relative overflow-hidden rounded-[1.75rem] border p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                  selected ? "border-accent/40 bg-accent/5" : "border-border/70 bg-card/90"
                }`}
              >
                {item.planName === "Pro" && (
                  <Badge className="absolute right-5 top-5 rounded-full bg-foreground px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-background">
                    Most Popular
                  </Badge>
                )}

                <div className="space-y-5">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${meta.tone}`}>
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-semibold text-foreground">{item.planName}</h3>
                      {currentPlanName === item.planName && (
                        <Badge variant="outline" className="rounded-full px-2.5 py-1 text-[11px] font-medium">
                          Current plan
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-end gap-1">
                      <span className="text-4xl font-semibold tracking-tight text-foreground">${item.price}</span>
                      <span className="pb-1 text-sm text-muted-foreground">/month</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{item.callsPerMonth.toLocaleString()} calls included each month</p>
                  </div>

                  <ul className="space-y-3 text-sm text-foreground">
                    {item.features.slice(0, 3).map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                        <span className="text-muted-foreground">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    type="button"
                    onClick={() => setSelectedPlan(item.planName)}
                    variant={selected ? "secondary" : "default"}
                    className="w-full rounded-full"
                  >
                    {selected ? "Selected plan" : `Choose ${item.planName}`}
                    <ArrowRight className="h-4 w-4" />
                  </Button>

                  {selected && !clientSecret && (
                    <Button
                      onClick={handleCreatePaymentIntent}
                      disabled={saving}
                      className="w-full rounded-full bg-foreground text-background hover:bg-foreground/90"
                    >
                      <CreditCard className="h-4 w-4" />
                      {saving ? "Preparing..." : "Continue to payment"}
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      </section>

      {clientSecret && stripePromise && (
        <Card className="rounded-[1.75rem] border-border/70 bg-card/90 p-6 shadow-sm md:p-8">
          <h2 className="mb-6 text-2xl font-semibold tracking-tight text-foreground">Complete payment</h2>
          <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: isDark ? "night" : "stripe" } }}>
            <PaymentForm
              clientSecret={clientSecret}
              elementOptions={getCardElementOptions(isDark)}
              selectedPlanLabel={selectedPlanData.planName}
              selectedPlanPrice={selectedPlanData.price}
              onSuccess={handlePaymentSuccess}
              onCancel={() => setClientSecret("")}
              onError={(msg) => setError(msg)}
            />
          </Elements>
        </Card>
      )}

      <Card className="rounded-[1.75rem] border-border/70 bg-card/90 p-6 shadow-sm md:p-8">
        <h2 className="mb-6 text-2xl font-semibold tracking-tight text-foreground">Invoice history</h2>

        {invoices.length > 0 ? (
          <div className="space-y-2.5">
            {invoices.map((invoice) => {
              const status = invoice.status.toLowerCase()
              return (
                <div key={invoice.id} className="flex items-center justify-between rounded-xl border border-border/60 bg-background/50 px-4 py-3 transition hover:bg-background/80">
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                    <p className="font-mono text-sm font-medium text-foreground">{invoice.id}</p>
                    <p className="text-xs text-muted-foreground">{invoice.date}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="font-medium text-foreground">{invoice.amount}</p>
                    <Badge
                      variant="outline"
                      className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                        status === "paid"
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600"
                          : status === "pending"
                          ? "border-black bg-black text-white"
                          : "border-rose-500/20 bg-rose-500/10 text-rose-600"
                      }`}
                    >
                      {invoice.status}
                    </Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 rounded-full p-0"
                      onClick={() => handleDownloadInvoice(invoice.id)}
                      disabled={downloadingInvoiceId === invoice.id}
                      title="Download invoice"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border/60 bg-background/50 p-6 text-center">
            <p className="text-sm font-medium text-foreground">No invoices yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Invoices will appear here after your first payment.</p>
          </div>
        )}
      </Card>
    </div>
  )
}

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="min-h-[50vh]" />}>
      <BillingPageContent />
    </Suspense>
  )
}
