"use client"

import { Card } from "@/components/ui/card"
import { useEffect, useState } from "react"
import { AlertCircle, TrendingUp, Activity, PhoneOff, Phone } from "lucide-react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts"

type PerformanceMetrics = {
  callQuality: {
    successRate: number
    failureRate: number
    retryRate: number
    answerRate: number
  }
  usageGrowth: {
    callsTrend: Array<{ date: string; calls: number }>
    peakHours: Array<{ hour: string; calls: number }>
  }
  campaignPerformance: {
    totalCampaigns: number
    activeCampaigns: number
    completedCampaigns: number
    totalLeads: number
    completedLeads: number
    failedLeads: number
    scheduledLeads: number
    successRate: number
  }
}

const COLORS = ["#10b981", "#ef4444", "#f59e0b", "#3b82f6"]

export default function PerformancePage() {
  const [data, setData] = useState<PerformanceMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const load = async () => {
      try {
        setError("")
        const res = await fetch("/api/admin/performance", {
          credentials: "include",
          cache: "no-store",
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || "Failed to load performance metrics")
        setData(json)
      } catch (err: any) {
        setError(err.message || "Failed to load performance metrics")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Performance Dashboard</h1>
          <p className="text-muted-foreground">System performance and business analytics</p>
        </div>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Loading metrics...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Performance Dashboard</h1>
          <p className="text-muted-foreground">System performance and business analytics</p>
        </div>
        <Card className="bg-destructive/10 border-destructive/20 p-4">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        </Card>
      </div>
    )
  }

  const quality = data?.callQuality
  const growth = data?.usageGrowth
  const campaign = data?.campaignPerformance

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Performance Dashboard</h1>
        <p className="text-muted-foreground">System performance and business analytics</p>
      </div>

      {/* CALL QUALITY METRICS - 4 Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Success Rate",
            value: quality?.successRate || 0,
            unit: "%",
            icon: <TrendingUp className="w-5 h-5 text-green-400" />,
            color: "text-green-400",
          },
          {
            label: "Failure Rate",
            value: quality?.failureRate || 0,
            unit: "%",
            icon: <PhoneOff className="w-5 h-5 text-red-400" />,
            color: "text-red-400",
          },
          {
            label: "Retry Rate",
            value: quality?.retryRate || 0,
            unit: "%",
            icon: <Activity className="w-5 h-5 text-yellow-400" />,
            color: "text-yellow-400",
          },
          {
            label: "Answer Rate",
            value: quality?.answerRate || 0,
            unit: "%",
            icon: <Phone className="w-5 h-5 text-blue-400" />,
            color: "text-blue-400",
          },
        ].map((stat, idx) => (
          <Card key={idx} className="bg-card border-border p-6 hover:border-accent/50 transition">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium mb-2">{stat.label}</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">
                  {stat.value}
                  <span className="text-lg ml-1">{stat.unit}</span>
                </h3>
              </div>
              {stat.icon}
            </div>
          </Card>
        ))}
      </div>

      {/* USAGE GROWTH - Peak Hours & Call Volume Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Peak Hours */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-6">Peak Hours (Last 7 Days)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={growth?.peakHours || []}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="hour" stroke="var(--color-muted-foreground)" tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-muted-foreground)" tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                }}
                itemStyle={{ color: "var(--color-foreground)" }}
              />
              <Bar dataKey="calls" fill="var(--color-accent)" radius={[8, 8, 0, 0]}>
                {(growth?.peakHours || []).map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Call Volume Trend */}
        <Card className="lg:col-span-2 bg-card border-border p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-accent/5 rounded-full blur-3xl -mr-20 -mt-20"></div>
          <h3 className="text-lg font-semibold text-foreground mb-6 relative z-10">Call Volume Trend (30 Days)</h3>
          <ResponsiveContainer width="100%" height={280} className="relative z-10">
            <AreaChart data={growth?.callsTrend || []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorCalls" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="date" stroke="var(--color-muted-foreground)" tickLine={false} axisLine={false} dy={10} />
              <YAxis stroke="var(--color-muted-foreground)" tickLine={false} axisLine={false} dx={-10} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                }}
                itemStyle={{ color: "var(--color-foreground)" }}
              />
              <Area
                type="monotone"
                dataKey="calls"
                stroke="var(--color-accent)"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorCalls)"
                activeDot={{ r: 6, fill: "var(--color-accent)", stroke: "var(--color-background)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* CAMPAIGN PERFORMANCE - Cards */}
      <div>
        <h2 className="text-xl font-bold text-foreground mb-4">Campaign Performance</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "Total Campaigns",
              value: campaign?.totalCampaigns.toLocaleString() || "0",
              icon: <Activity className="w-5 h-5 text-accent" />,
              change: `${campaign?.activeCampaigns || 0} active`,
            },
            {
              label: "Completed Campaigns",
              value: campaign?.completedCampaigns.toLocaleString() || "0",
              icon: <TrendingUp className="w-5 h-5 text-green-400" />,
              change: `${campaign?.successRate || 0}% success rate`,
            },
            {
              label: "Total Leads",
              value: campaign?.totalLeads.toLocaleString() || "0",
              icon: <Phone className="w-5 h-5 text-blue-400" />,
              change: `${campaign?.completedLeads || 0} completed`,
            },
            {
              label: "Failed Leads",
              value: campaign?.failedLeads.toLocaleString() || "0",
              icon: <PhoneOff className="w-5 h-5 text-red-400" />,
              change: `${campaign?.scheduledLeads || 0} scheduled`,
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
      </div>

      {/* Campaign Leads Summary */}
      <Card className="bg-card border-border p-6">
        <h3 className="text-lg font-semibold text-foreground mb-6">Leads Summary</h3>
        <div className="space-y-4">
          {[
            {
              label: "Completed Leads",
              value: campaign?.completedLeads || 0,
              total: campaign?.totalLeads || 1,
              color: "bg-green-400",
            },
            {
              label: "Failed Leads",
              value: campaign?.failedLeads || 0,
              total: campaign?.totalLeads || 1,
              color: "bg-red-400",
            },
            {
              label: "Scheduled Leads",
              value: campaign?.scheduledLeads || 0,
              total: campaign?.totalLeads || 1,
              color: "bg-yellow-400",
            },
          ].map((lead) => {
            const percentage = lead.total > 0 ? Math.round((lead.value / lead.total) * 100) : 0
            return (
              <div key={lead.label} className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-foreground">{lead.label}</p>
                  <span className="text-sm font-semibold text-foreground">
                    {lead.value} ({percentage}%)
                  </span>
                </div>
                <div className="w-full bg-card/50 border border-border rounded-full h-2">
                  <div className={`${lead.color} h-full rounded-full`} style={{ width: `${percentage}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
