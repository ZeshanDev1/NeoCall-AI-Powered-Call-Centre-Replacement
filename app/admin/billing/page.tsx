"use client"

import { useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Download, AlertCircle, DollarSign, ReceiptText, Users, Save } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

interface AdminBillingData {
  metrics: {
    monthlyRevenue: number
    outstandingInvoices: number
    outstandingInvoiceCount: number
    activeSubscriptions: number
  }
  charts: {
    revenueByPlan: Array<{
      plan: string
      revenue: number
      subscriptions: number
    }>
  }
  recentInvoices: Array<{
    id: string
    businessName: string
    amount: number
    status: string
    date: string
  }>
  billingPlans: Array<{
    planName: "Basic" | "Pro" | "Enterprise"
    price: number
    callsPerMonth: number
    features: string[]
    enabled: boolean
  }>
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

function formatCurrency(value: number) {
  return currencyFormatter.format(value || 0)
}

export default function BillingPage() {
  const [data, setData] = useState<AdminBillingData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [savingPlan, setSavingPlan] = useState<string | null>(null)
  const [planDrafts, setPlanDrafts] = useState<Record<string, {
    price: string
    callsPerMonth: string
    features: string
    enabled: boolean
  }>>({})

  useEffect(() => {
    const loadBilling = async () => {
      try {
        setError("")
        const response = await fetch("/api/admin/billing", { credentials: "include", cache: "no-store" })
        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || "Failed to load admin billing")
        }

        setData(result)
        const nextDrafts: Record<string, { price: string; callsPerMonth: string; features: string; enabled: boolean }> = {}
        ;(result.billingPlans || []).forEach((plan: any) => {
          nextDrafts[plan.planName] = {
            price: String(plan.price ?? 0),
            callsPerMonth: String(plan.callsPerMonth ?? 0),
            features: (plan.features || []).join("\n"),
            enabled: !!plan.enabled,
          }
        })
        setPlanDrafts(nextDrafts)
      } catch (err: any) {
        setError(err.message || "Failed to load admin billing")
        setData(null)
      } finally {
        setLoading(false)
      }
    }

    loadBilling()
  }, [])

  const metrics = data?.metrics || {
    monthlyRevenue: 0,
    outstandingInvoices: 0,
    outstandingInvoiceCount: 0,
    activeSubscriptions: 0,
  }

  const revenueByPlan = data?.charts?.revenueByPlan || []
  const recentInvoices = data?.recentInvoices || []
  const billingPlans = data?.billingPlans || []
  const totalPlanRevenue = useMemo(() => revenueByPlan.reduce((sum, item) => sum + item.revenue, 0), [revenueByPlan])

  const savePlan = async (planName: string) => {
    try {
      setSavingPlan(planName)
      setError("")

      const draft = planDrafts[planName]
      const res = await fetch("/api/admin/billing", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planName,
          price: Number(draft?.price || 0),
          callsPerMonth: Number(draft?.callsPerMonth || 0),
          features: draft?.features || "",
          enabled: !!draft?.enabled,
        }),
      })

      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || "Failed to update billing plan")
      }

      setData((current) => {
        if (!current) return current
        return {
          ...current,
          billingPlans: current.billingPlans.map((plan) =>
            plan.planName === planName
              ? {
                  ...plan,
                  price: Number(draft?.price || 0),
                  callsPerMonth: Number(draft?.callsPerMonth || 0),
                  features: (draft?.features || "")
                    .split("\n")
                    .map((feature) => feature.trim())
                    .filter(Boolean),
                  enabled: !!draft?.enabled,
                }
              : plan
          ),
        }
      })
    } catch (err: any) {
      setError(err.message || "Failed to update billing plan")
    } finally {
      setSavingPlan(null)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Billing & Revenue</h1>
        <p className="text-muted-foreground">Live billing metrics across all businesses</p>
      </div>

      {error && (
        <Card className="border-destructive/20 bg-destructive/10 p-4">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            label: "Monthly Revenue",
            value: formatCurrency(metrics.monthlyRevenue),
            change: "Paid invoices this month",
            icon: <DollarSign className="h-5 w-5 text-black" />,
          },
          {
            label: "Outstanding Invoices",
            value: formatCurrency(metrics.outstandingInvoices),
            change: `${metrics.outstandingInvoiceCount.toLocaleString()} unpaid invoices`,
            icon: <ReceiptText className="h-5 w-5 text-black" />,
          },
          {
            label: "Active Subscriptions",
            value: metrics.activeSubscriptions.toLocaleString(),
            change: "Currently active plans",
            icon: <Users className="h-5 w-5 text-black" />,
          },
        ].map((stat) => (
          <Card key={stat.label} className="border-border bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-sm font-medium text-muted-foreground">{stat.label}</p>
                <h3 className="mb-1 text-2xl font-bold text-foreground">{stat.value}</h3>
                <p className="text-sm text-muted-foreground">{stat.change}</p>
              </div>
              {stat.icon}
            </div>
          </Card>
        ))}
      </div>

      <Card className="border-border bg-card p-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Revenue by Plan</h3>
            <p className="text-sm text-muted-foreground">Based on active subscriptions</p>
          </div>
          <p className="text-sm text-muted-foreground">Total: {formatCurrency(totalPlanRevenue)}</p>
        </div>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={revenueByPlan}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
            <XAxis dataKey="plan" stroke="var(--color-muted-foreground)" />
            <YAxis stroke="var(--color-muted-foreground)" />
            <Tooltip
              formatter={(value: number, name: string) => [name === "revenue" ? formatCurrency(value) : value, name === "revenue" ? "Revenue" : "Subscriptions"]}
              contentStyle={{
                backgroundColor: "var(--color-card)",
                border: "1px solid var(--color-border)",
                borderRadius: "0.5rem",
              }}
            />
            <Bar dataKey="revenue" fill="var(--color-black, #000000)" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card className="border-border bg-card p-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Editable Billing Plans</h3>
            <p className="text-sm text-muted-foreground">Update plan pricing, call limits, features, and availability</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {loading ? (
            <div className="col-span-full py-12 text-center text-muted-foreground">Loading plans...</div>
          ) : billingPlans.length === 0 ? (
            <div className="col-span-full py-12 text-center text-muted-foreground">No billing plans found.</div>
          ) : (
            billingPlans.map((plan) => {
              const draft = planDrafts[plan.planName] || {
                price: String(plan.price || 0),
                callsPerMonth: String(plan.callsPerMonth || 0),
                features: (plan.features || []).join("\n"),
                enabled: !!plan.enabled,
              }

              return (
                <Card key={plan.planName} className="border-border bg-card p-5 hover:border-accent/50 transition">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">{plan.planName}</p>
                      <h4 className="text-2xl font-bold text-foreground">{formatCurrency(Number(draft.price || 0))}</h4>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={draft.enabled}
                        onChange={(e) =>
                          setPlanDrafts((current) => ({
                            ...current,
                            [plan.planName]: { ...draft, enabled: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 rounded border-border"
                      />
                      Enabled
                    </label>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <Label className="text-foreground">Price</Label>
                      <Input
                        type="number"
                        min={0}
                        value={draft.price}
                        onChange={(e) =>
                          setPlanDrafts((current) => ({
                            ...current,
                            [plan.planName]: { ...draft, price: e.target.value },
                          }))
                        }
                        className="mt-2 bg-input border-border text-foreground"
                      />
                    </div>

                    <div>
                      <Label className="text-foreground">Calls Per Month</Label>
                      <Input
                        type="number"
                        min={0}
                        value={draft.callsPerMonth}
                        onChange={(e) =>
                          setPlanDrafts((current) => ({
                            ...current,
                            [plan.planName]: { ...draft, callsPerMonth: e.target.value },
                          }))
                        }
                        className="mt-2 bg-input border-border text-foreground"
                      />
                    </div>

                    <div>
                      <Label className="text-foreground">Features</Label>
                      <textarea
                        value={draft.features}
                        onChange={(e) =>
                          setPlanDrafts((current) => ({
                            ...current,
                            [plan.planName]: { ...draft, features: e.target.value },
                          }))
                        }
                        rows={5}
                        className="mt-2 w-full rounded-lg border border-border bg-input px-4 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-accent"
                        placeholder={"One feature per line"}
                      />
                    </div>

                    <Button
                      className="w-full gap-2 bg-black text-white hover:bg-black/90"
                      onClick={() => savePlan(plan.planName)}
                      disabled={savingPlan === plan.planName}
                    >
                      <Save className="h-4 w-4" />
                      {savingPlan === plan.planName ? "Saving..." : "Save Plan"}
                    </Button>

                    <div className="flex items-center justify-between rounded-lg border border-border bg-card/50 p-3 text-xs text-muted-foreground">
                      <span>Current quota</span>
                      <span>{Number(draft.callsPerMonth || 0).toLocaleString()} calls</span>
                    </div>
                  </div>
                </Card>
              )
            })
          )}
        </div>
      </Card>

      <Card className="border-border bg-card p-6">
        <h3 className="mb-6 text-lg font-semibold text-foreground">Recent Invoices</h3>
        {loading ? (
          <div className="py-12 text-center text-muted-foreground">Loading billing data...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Invoice</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Business</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Amount</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Date</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {recentInvoices.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-muted-foreground" colSpan={6}>
                      No invoices found yet.
                    </td>
                  </tr>
                ) : (
                  recentInvoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-border transition hover:bg-card/50">
                      <td className="px-4 py-4 font-mono text-foreground">{invoice.id}</td>
                      <td className="px-4 py-4 text-muted-foreground">{invoice.businessName}</td>
                      <td className="px-4 py-4 font-semibold text-foreground">{formatCurrency(invoice.amount)}</td>
                      <td className="px-4 py-4">
                        <span
                          className={`rounded px-2 py-1 text-xs font-medium ${
                            invoice.status === "paid"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : invoice.status === "pending"
                              ? "bg-amber-500/15 text-amber-600"
                              : "bg-red-500/15 text-red-600"
                          }`}
                        >
                          {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-muted-foreground">{invoice.date}</td>
                      <td className="px-4 py-4">
                        <Button size="sm" variant="outline" className="border-border bg-transparent hover:bg-card">
                          <Download className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
