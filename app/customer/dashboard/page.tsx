"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Phone, CheckCircle2, AlertCircle, ArrowUpRight } from "lucide-react"
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { useEffect, useState } from "react"

const CHART_RANGES = [7, 15, 30] as const

interface DashboardData {
  user: {
    name: string
    email: string
    company: string
  }
  plan: {
    planName: string
    callsPerMonth: number
  }
  stats: {
    totalCalls: number
    completedCalls: number
    missedCalls: number
    failedCalls: number
  }
  recentCalls: Array<{
    id: string
    duration: string
    status: string
    date: string
    phoneNumber: string
  }>
  charts: {
    callVolume: Array<{
      day: string
      calls: number
    }>
    accuracy: Array<{
      day: string
      accuracy: number
    }>
  }
  outboundCampaignProgress?: {
    progressPct?: number
    totalContacts?: number
    scheduled?: number
    rescheduled?: number
    completed?: number
    failed?: number
    inProgress?: number
    status?: string
  } | null
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [chartRange, setChartRange] = useState<(typeof CHART_RANGES)[number]>(7)
  const [aiStatus, setAiStatus] = useState<"Online" | "Offline" | "Checking">("Checking")

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined
    let eventSource: EventSource | undefined

    const fetchDashboardData = async () => {
      try {
        const response = await fetch(`/api/dashboard?days=${chartRange}`, { cache: 'no-store' })
        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Dashboard request failed (${response.status}): ${errorText}`)
        }

        const result = await response.json()
        if (result && typeof result === 'object' && result.stats) {
          setData(result)
        } else {
          throw new Error('Dashboard response is missing expected stats payload')
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error)
        setData(null)
      } finally {
        setLoading(false)
      }
    }

    const fetchAiStatus = async () => {
      try {
        const response = await fetch('/api/ai-status', {
          credentials: 'include',
          cache: 'no-store',
        })

        if (response.ok) {
          const data = await response.json()
          setAiStatus(data.status === 'online' ? "Online" : "Offline")
        } else {
          setAiStatus("Offline")
        }
      } catch (error) {
        console.error('Error fetching AI status:', error)
        setAiStatus("Offline")
      }
    }

    const setupAiStatusStream = () => {
      // For now, we'll use polling instead of SSE to avoid CORS issues
      // Could implement SSE proxy endpoint later if needed
    }

    fetchDashboardData()
    fetchAiStatus()
    setupAiStatusStream()

    timer = setInterval(() => {
      fetchDashboardData().catch((error) => {
        console.error('Error refreshing dashboard data:', error)
      })
      fetchAiStatus().catch((error) => {
        console.error('Error refreshing AI status:', error)
      })
    }, 15000)

    return () => {
      if (timer) {
        clearInterval(timer)
      }
      if (eventSource) {
        eventSource.close()
      }
    }
  }, [chartRange])

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  const stats = data?.stats || { totalCalls: 0, completedCalls: 0, missedCalls: 0, failedCalls: 0 }
  const user = data?.user || { name: 'Customer', email: 'customer@example.com', company: 'Demo Company' }
  const plan = data?.plan || { planName: 'Starter', callsPerMonth: 1000 }
  const completionRate = stats.totalCalls > 0 ? Math.round((stats.completedCalls / stats.totalCalls) * 100) : 0
  const callVolumeData = data?.charts?.callVolume || []
  const accuracyData = data?.charts?.accuracy || []
  const campaign = data?.outboundCampaignProgress || null
  const campaignCompleted = Number(campaign?.completed ?? 0) || 0
  const campaignTotal = Number(campaign?.totalContacts ?? 0) || 0
  const campaignProgress = campaignTotal > 0 ? Math.max(0, Math.min(100, Math.round((campaignCompleted / campaignTotal) * 100))) : Math.max(0, Math.min(100, Number(campaign?.progressPct ?? 0) || 0))
  const campaignProgressLabel = campaignTotal > 0 ? `${campaignCompleted} / ${campaignTotal} completed` : `${campaignProgress}% completed`
  const chartRangeLabel = `${chartRange} Days`

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Welcome {user.name}! Here's your performance overview.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "AI Status",
            value: aiStatus,
            icon: <Phone className="w-5 h-5 text-accent" />,
            trend: null,
            color: aiStatus === "Online" ? "text-green-400" : aiStatus === "Offline" ? "text-red-400" : "text-yellow-400",
          },
          {
            label: "Total Calls",
            value: stats.totalCalls.toString(),
            icon: <Phone className="w-5 h-5 text-green-400" />,
            trend: `${completionRate}% completed`,
            color: "text-green-400",
          },
          {
            label: "Completed Calls",
            value: stats.completedCalls.toString(),
            icon: <CheckCircle2 className="w-5 h-5 text-blue-400" />,
            trend: null,
            color: "text-blue-400",
          },
          {
            label: "Missed Calls",
            value: stats.missedCalls.toString(),
            icon: <AlertCircle className="w-5 h-5 text-purple-400" />,
            trend: null,
            color: "text-purple-400",
          },
        ].map((stat, idx) => (
          <Card key={idx} className="bg-card border-border p-6 hover:border-accent/50 transition">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium mb-2">{stat.label}</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">{stat.value}</h3>
                {stat.trend && (
                  <p className={`text-sm flex items-center gap-1 ${stat.color}`}>
                    <ArrowUpRight className="w-3 h-3" />
                    {stat.trend}
                  </p>
                )}
              </div>
              {stat.icon}
            </div>
          </Card>
        ))}
      </div>

      {/* Outbound Campaign Progress */}
      <Card className="bg-card border-border p-6">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h3 className="text-lg font-semibold text-foreground">Outbound Campaign Progress</h3>
          <span className="text-sm font-semibold text-accent">{campaignProgressLabel}</span>
        </div>
        <div className="w-full bg-secondary rounded-full h-3 overflow-hidden border border-border/50" aria-label="Outbound campaign progress">
          <div
            className="bg-accent h-full rounded-full transition-all duration-1000 ease-out"
            style={{ width: `${campaignProgress}%` }}
          />
        </div>
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Call Volume Chart */}
        <Card className="bg-card border-border p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
            <h3 className="text-lg font-semibold text-foreground">Call Volume (Last {chartRangeLabel})</h3>
            <div className="flex items-center gap-2">
              {CHART_RANGES.map((range) => (
                <Button
                  key={range}
                  type="button"
                  variant={chartRange === range ? "default" : "secondary"}
                  className="h-8 px-3 text-xs"
                  onClick={() => setChartRange(range)}
                >
                  {range}D
                </Button>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={callVolumeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="day" stroke="var(--color-muted-foreground)" />
              <YAxis stroke="var(--color-muted-foreground)" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                }}
                cursor={{ stroke: "var(--color-accent)", strokeWidth: 2 }}
              />
              <Line
                type="monotone"
                dataKey="calls"
                stroke="var(--color-accent)"
                strokeWidth={2}
                dot={{ fill: "var(--color-accent)", r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        {/* Accuracy Chart */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-6">Response Accuracy (Last {chartRangeLabel})</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={accuracyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="day" stroke="var(--color-muted-foreground)" />
              <YAxis stroke="var(--color-muted-foreground)" domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                }}
              />
              <Bar dataKey="accuracy" fill="var(--color-accent)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Quick Links & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Quick Links */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">Quick Links</h3>
          <div className="space-y-3">
            <Button asChild className="w-full justify-start bg-secondary text-foreground hover:bg-secondary/80">
              <a href="/customer/ai-config">Configure AI Assistant</a>
            </Button>
            <Button asChild className="w-full justify-start bg-secondary text-foreground hover:bg-secondary/80">
              <a href="/customer/knowledge-base">Update Knowledge Base</a>
            </Button>
            <Button asChild className="w-full justify-start bg-secondary text-foreground hover:bg-secondary/80">
              <a href="/customer/analytics">View Full Analytics</a>
            </Button>
          </div>
        </Card>

        {/* Recent Alerts */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">System Status</h3>
          <div className="space-y-3">
            {[
              {
                icon: <CheckCircle2 className="w-5 h-5 text-green-400" />,
                label: "All systems operational",
                time: "Now",
              },
              {
                icon: <AlertCircle className="w-5 h-5 text-black" />,
                label: "High call volume detected",
                time: "2 min ago",
              },
            ].map((alert, idx) => (
              <div key={idx} className="flex items-start gap-3 p-3 rounded-lg bg-card/50 border border-border/50">
                {alert.icon}
                <div className="flex-1">
                  <p className="text-foreground text-sm font-medium">{alert.label}</p>
                  <p className="text-muted-foreground text-xs">{alert.time}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
