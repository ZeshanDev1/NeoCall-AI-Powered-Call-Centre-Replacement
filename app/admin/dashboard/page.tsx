"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { BarChart3, Users, AlertCircle, DollarSign, Activity } from "lucide-react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import { useEffect, useMemo, useState } from "react"

interface AdminDashboardData {
  metrics: {
    totalBusinesses: number
    approvedBusinesses: number
    activeSubscriptions: number
    totalCallsToday: number
    monthlyRevenue: number
  }
  charts: {
    monthlyRevenueTrend: Array<{
      month: string
      revenue: number
    }>
    planDistribution: Array<{
      name: string
      value: number
      color: string
    }>
  }
  topBusinesses: Array<{
    id: string
    businessName: string
    planName: string
    calls: number
    revenue: number
    approvalStatus: string
  }>
}

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

function formatCurrency(value: number) {
  return currencyFormatter.format(value || 0)
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setError("")
        const response = await fetch("/api/admin/dashboard", { credentials: "include", cache: "no-store" })
        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || "Failed to load admin dashboard")
        }

        setData(result)
      } catch (err: any) {
        setError(err.message || "Failed to load admin dashboard")
        setData(null)
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [])

  const metrics = data?.metrics || {
    totalBusinesses: 0,
    approvedBusinesses: 0,
    activeSubscriptions: 0,
    totalCallsToday: 0,
    monthlyRevenue: 0,
  }

  const revenueTrend = data?.charts?.monthlyRevenueTrend || []
  const planDistribution = data?.charts?.planDistribution || []
  const topBusinesses = data?.topBusinesses || []
  const totalPlanCount = useMemo(
    () => planDistribution.reduce((sum, item) => sum + item.value, 0),
    [planDistribution]
  )

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Admin Dashboard</h1>
        <p className="text-muted-foreground">System-wide performance and business metrics</p>
      </div>

      {error && (
        <Card className="bg-destructive/10 border-destructive/20 p-4">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Total Businesses Registered",
            value: metrics.totalBusinesses.toLocaleString(),
            icon: <Users className="w-5 h-5 text-accent" />,
            change: `${metrics.approvedBusinesses.toLocaleString()} approved`,
          },
          {
            label: "Total Calls Today",
            value: metrics.totalCallsToday.toLocaleString(),
            icon: <Activity className="w-5 h-5 text-green-400" />,
            change: "All businesses",
          },
          {
            label: "Monthly Revenue",
            value: formatCurrency(metrics.monthlyRevenue),
            icon: <DollarSign className="w-5 h-5 text-blue-400" />,
            change: "Paid invoices this month",
          },
          {
            label: "Active Subscriptions",
            value: metrics.activeSubscriptions.toLocaleString(),
            icon: <BarChart3 className="w-5 h-5 text-purple-400" />,
            change: "Current live plans",
          },
        ].map((stat, idx) => (
          <Card key={idx} className="bg-card border-border p-6 hover:border-accent/50 transition">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium mb-2">{stat.label}</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">{stat.value}</h3>
                <p className="text-sm text-accent">{stat.change}</p>
              </div>
              {stat.icon}
            </div>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Chart */}
        <Card className="lg:col-span-2 bg-card border-border p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-accent/5 rounded-full blur-3xl -mr-20 -mt-20"></div>
          <h3 className="text-lg font-semibold text-foreground mb-6 relative z-10">Monthly Revenue Trend</h3>
          <ResponsiveContainer width="100%" height={300} className="relative z-10">
            <AreaChart data={revenueTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="month" stroke="var(--color-muted-foreground)" tickLine={false} axisLine={false} dy={10} />
              <YAxis stroke="var(--color-muted-foreground)" tickLine={false} axisLine={false} dx={-10} tickFormatter={(value) => `$${value}`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                  boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
                }}
                itemStyle={{ color: "var(--color-foreground)" }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="var(--color-accent)"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorRevenue)"
                activeDot={{ r: 6, fill: "var(--color-accent)", stroke: "var(--color-background)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Subscription Distribution */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-6">Plan Distribution</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={planDistribution}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
              >
                {planDistribution.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number, name: string) => [`${value} businesses`, name]}
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-4 space-y-2">
            {planDistribution.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{item.name}</span>
                <span className="font-semibold text-foreground">
                  {item.value.toLocaleString()} {totalPlanCount ? `(${Math.round((item.value / totalPlanCount) * 100)}%)` : ''}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Top Businesses Table */}
      <Card className="bg-card border-border p-6">
        <h3 className="text-lg font-semibold text-foreground mb-6">Top Performing Businesses</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Business Name</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Plan</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Calls (Month)</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Revenue (Month)</th>
                <th className="text-left py-3 px-4 font-medium text-muted-foreground">Status</th>
              </tr>
            </thead>
            <tbody>
              {topBusinesses.length === 0 ? (
                <tr>
                  <td className="py-6 px-4 text-muted-foreground" colSpan={5}>
                    No business activity recorded for this month yet.
                  </td>
                </tr>
              ) : (
                topBusinesses.map((business) => (
                  <tr key={business.id} className="border-b border-border hover:bg-card/50 transition">
                    <td className="py-4 px-4 text-foreground font-medium">{business.businessName}</td>
                    <td className="py-4 px-4 text-muted-foreground">{business.planName}</td>
                    <td className="py-4 px-4 text-muted-foreground">{business.calls.toLocaleString()}</td>
                    <td className="py-4 px-4 text-foreground font-semibold">{formatCurrency(business.revenue)}</td>
                    <td className="py-4 px-4 text-muted-foreground capitalize">{business.approvalStatus.replaceAll('_', ' ')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Operational Insights */}
      <Card className="bg-card border-border p-6">
        <h3 className="text-lg font-semibold text-foreground mb-4">Operational Insights</h3>
        <div className="space-y-3">
          {[
            {
              severity: "info",
              msg: `${metrics.totalBusinesses.toLocaleString()} businesses are registered in the platform`,
              action: "View Businesses",
            },
            {
              severity: "info",
              msg: `${metrics.totalCallsToday.toLocaleString()} calls have been logged today`,
              action: "View Analytics",
            },
            {
              severity: "info",
              msg: topBusinesses[0]
                ? `${topBusinesses[0].businessName} leads this month with ${topBusinesses[0].calls.toLocaleString()} calls`
                : "No top performer yet for this month",
              action: "View Details",
            },
          ].map((alert, idx) => (
            <div key={idx} className="flex items-center justify-between p-4 rounded-lg bg-card/50 border border-border">
              <div className="flex items-center gap-3">
                <AlertCircle
                  className={`w-5 h-5 ${alert.severity === "warning" ? "text-black" : "text-blue-400"}`}
                />
                <span className="text-foreground">{alert.msg}</span>
              </div>
              <Button size="sm" variant="outline" className="border-border hover:bg-card bg-transparent">
                {alert.action}
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
