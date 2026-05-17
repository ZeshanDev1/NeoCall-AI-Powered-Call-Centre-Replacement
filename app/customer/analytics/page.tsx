"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Download } from "lucide-react"
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { useEffect, useState } from "react"

interface AnalyticsData {
  kpis: {
    totalCalls: number
    avgDurationSeconds: number
    resolutionRate: number
    failedCalls: number
  }
  statusDistribution: Array<{
    name: string
    value: number
  }>
  resolutionTrend: Array<{
    period: string
    resolution: number
  }>
}

const chartColors = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)"]

function formatDuration(seconds: number) {
  const safe = Math.max(0, seconds || 0)
  const minutes = Math.floor(safe / 60)
  const remainingSeconds = safe % 60
  return `${minutes}m ${remainingSeconds}s`
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const response = await fetch('/api/analytics', { cache: 'no-store' })
        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Analytics request failed (${response.status}): ${errorText}`)
        }

        const result = await response.json()
        if (result && typeof result === 'object' && result.kpis) {
          setData(result)
        } else {
          setData(null)
        }
      } catch (error) {
        console.error('Error fetching analytics:', error)
        setData(null)
      } finally {
        setLoading(false)
      }
    }

    fetchAnalytics()
  }, [])

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Analytics & Reports</h1>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  const kpis = data?.kpis || { totalCalls: 0, avgDurationSeconds: 0, resolutionRate: 0, failedCalls: 0 }
  const intentData = (data?.statusDistribution || []).map((item, index) => ({
    ...item,
    color: chartColors[index % chartColors.length],
  }))
  const resolutionData = data?.resolutionTrend || []

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Analytics & Reports</h1>
          <p className="text-muted-foreground">Detailed insights into your call center performance</p>
        </div>
        <Button className="bg-black text-white hover:bg-black/90 gap-2">
          <Download className="w-4 h-4" />
          Export PDF
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: "Total Calls", value: kpis.totalCalls.toString() },
          { label: "Avg Duration", value: formatDuration(kpis.avgDurationSeconds) },
          { label: "Resolution Rate", value: `${kpis.resolutionRate}%` },
          { label: "Failed Calls", value: kpis.failedCalls.toString() },
        ].map((stat, idx) => (
          <Card key={idx} className="bg-card border-border p-6">
            <p className="text-muted-foreground text-sm font-medium mb-2">{stat.label}</p>
            <h3 className="text-2xl font-bold text-foreground">{stat.value}</h3>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Intent Distribution */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-6">Call Status Distribution</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={intentData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
              >
                {intentData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-4 space-y-2">
            {intentData.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{item.name}</span>
                <span className="font-semibold text-foreground">{item.value}%</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Resolution Rate Trend */}
        <Card className="bg-card border-border p-6">
          <h3 className="text-lg font-semibold text-foreground mb-6">Resolution Rate Trend</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={resolutionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="period" stroke="var(--color-muted-foreground)" />
              <YAxis stroke="var(--color-muted-foreground)" domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--color-card)",
                  border: `1px solid var(--color-border)`,
                  borderRadius: "0.5rem",
                }}
              />
              <Bar dataKey="resolution" fill="var(--color-accent)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  )
}
