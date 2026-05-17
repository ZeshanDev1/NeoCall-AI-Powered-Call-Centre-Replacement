"use client"

import { Card } from "@/components/ui/card"
import { CheckCircle2, AlertCircle, Activity } from "lucide-react"
import { useEffect, useState, useRef, useMemo } from "react"
import { useAdminLiveMonitor } from "@/hooks/useAdminLiveMonitor"
import { Button } from "@/components/ui/button"
import { Phone, PhoneOff, UserSearch as UserSwitch, Volume2, User, Bot } from "lucide-react"

type MonitoringData = {
  fetchedAt: string
  degraded?: boolean
  kpis: {
    apiStatus: string
    uptimeSeconds: number
    uptimeHuman: string | null
    dbLatencyMs: number | null
    totalCalls: number | null
    completedCalls: number | null
    completionRate: number | null
  }
  latencyMetrics: {
    asr_avg: number | null
    llm_avg: number | null
    tts_avg: number | null
  }
  systemHealth: {
    dbStatus: string
    apiStatus: string
    components: Array<{
      name: string
      status: string
      uptime: string
    }>
    alerts: Array<{
      severity: "high" | "medium" | "low"
      title: string
      description: string
    }>
  }
}

type TranscriptTurn = {
  speaker: string
  text: string
}

function formatDuration(seconds?: number) {
  if (!Number.isFinite(seconds)) return "--:--"
  const total = Number(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

function getTranscriptLines(transcript?: string) {
  if (!transcript) return []
  return transcript
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

function toTurns(transcript?: string): TranscriptTurn[] {
  return getTranscriptLines(transcript).map((line) => {
    const isAi = line.startsWith("AI:")
    const isCaller = line.startsWith("Caller:")
    const speaker = isAi ? "AI" : isCaller ? "Caller" : "System"
    return {
      speaker,
      text: line.replace(/^AI:\s*|^Caller:\s*|^System:\s*/i, "").trim(),
    }
  })
}

function mergeTranscriptTurns(current: TranscriptTurn[], incoming: TranscriptTurn[]) {
  if (incoming.length === 0) {
    return current
  }

  if (current.length === 0) {
    return incoming.slice(-140)
  }

  const key = (turn: TranscriptTurn) => `${turn.speaker.toLowerCase()}::${turn.text}`
  const seen = new Set(current.map(key))
  const merged = [...current]

  for (const turn of incoming) {
    const turnKey = key(turn)
    if (!seen.has(turnKey)) {
      merged.push(turn)
      seen.add(turnKey)
    }
  }

  return merged.slice(-140)
}

function getCallDirection(call: any) {
  const type = String(call.callType || call.direction || "").toLowerCase()
  if (type.includes("out")) return "Outgoing"
  if (type.includes("in")) return "Incoming"
  return call.status?.toLowerCase() === "missed" ? "Incoming" : "Incoming"
}

export default function MonitoringPage() {
  const [data, setData] = useState<MonitoringData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  // Live monitoring
  const { calls, isLoading: liveLoading, error: liveError, lastUpdated, refetch } = useAdminLiveMonitor()
  const [transcriptsByCallId, setTranscriptsByCallId] = useState<Record<string, TranscriptTurn[]>>({})
  const transcriptRefs = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    const load = async () => {
      try {
        setError("")
        const res = await fetch("/api/admin/monitoring", {
          credentials: "include",
          cache: "no-store",
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || "Monitoring data is temporarily unavailable")
        setData(json)
      } catch (err: any) {
        setError(err.message || "Monitoring data is temporarily unavailable")
      } finally {
        setLoading(false)
      }
    }
    load()

    // Fetch data every 30 seconds for real-time updates
    const interval = setInterval(load, 30000)

    return () => clearInterval(interval)
  }, [])

  const getLatencyStatus = (ms: number | null) => {
    if (ms === null) return { status: "-", color: "text-muted-foreground" }
    if (ms < 100) return { status: "excellent", color: "text-green-400" }
    if (ms < 300) return { status: "good", color: "text-blue-400" }
    if (ms < 500) return { status: "acceptable", color: "text-yellow-400" }
    return { status: "poor", color: "text-red-400" }
  }

  const getServiceStatusClass = (status: string) => {
    const normalized = String(status).toLowerCase()
    if (normalized === "operational") return "text-green-400"
    if (normalized === "degraded") return "text-yellow-400"
    if (normalized === "critical" || normalized === "down") return "text-red-400"
    return "text-muted-foreground"
  }

  const valueOrDash = (value: string | number | null | undefined) => {
    if (value === null || value === undefined || value === "") return "-"
    return String(value)
  }

  const uptimeDisplay = data?.kpis.uptimeHuman || (loading ? "-" : `${Math.round((data?.kpis.uptimeSeconds || 0) / 60)}m`)
  const apiOperational = String(data?.kpis.apiStatus || "-").toLowerCase() === "operational"

  // Live monitoring transcript handling
  useEffect(() => {
    setTranscriptsByCallId((prev) => {
      const next: Record<string, TranscriptTurn[]> = { ...prev }

      calls.forEach((call) => {
        const current = prev[call.callId] || []
        const incoming = toTurns(call.transcriptPreview)
        next[call.callId] = mergeTranscriptTurns(current, incoming)
      })

      return next
    })
  }, [calls])

  useEffect(() => {
    calls.forEach((call) => {
      const node = transcriptRefs.current[call.callId]
      if (node) {
        node.scrollTop = node.scrollHeight
      }
    })
  }, [calls, transcriptsByCallId])

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">System Monitoring</h1>
        <p className="text-muted-foreground">Real-time system health and component status</p>
      </div>

      {/* LATENCY METRICS SECTION */}
      <div>
        <h2 className="text-xl font-bold text-foreground mb-4">Service Latency Metrics</h2>

        {error && (
          <Card className="bg-red-500/10 border-red-500/20 p-4 mb-4">
            <p className="text-red-400 text-sm">Live metrics are temporarily unavailable. Showing fallback values.</p>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* ASR Latency */}
          <Card className="bg-card border-border p-6 hover:border-accent/50 transition">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium mb-2">ASR Latency (avg)</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">
                  {loading ? "-" : data?.latencyMetrics.asr_avg ? `${Math.round(data.latencyMetrics.asr_avg)} ms` : "-"}
                </h3>
                <p className="text-sm text-accent">Source: Calling server metrics API</p>
              </div>
              <div className="text-right mt-1">
                <p className={`text-sm font-semibold ${getLatencyStatus(data?.latencyMetrics.asr_avg || null).color}`}>
                  {getLatencyStatus(data?.latencyMetrics.asr_avg || null).status}
                </p>
              </div>
            </div>
          </Card>

          {/* LLM Latency */}
          <Card className="bg-card border-border p-6 hover:border-accent/50 transition">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium mb-2">LLM Latency (avg)</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">
                  {loading ? "-" : data?.latencyMetrics.llm_avg ? `${Math.round(data.latencyMetrics.llm_avg)} ms` : "-"}
                </h3>
                <p className="text-sm text-accent">Source: Calling server metrics API</p>
              </div>
              <div className="text-right mt-1">
                <p className={`text-sm font-semibold ${getLatencyStatus(data?.latencyMetrics.llm_avg || null).color}`}>
                  {getLatencyStatus(data?.latencyMetrics.llm_avg || null).status}
                </p>
              </div>
            </div>
          </Card>

          {/* TTS Latency */}
          <Card className="bg-card border-border p-6 md:col-span-2 lg:col-span-1 hover:border-accent/50 transition">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-muted-foreground text-sm font-medium mb-2">TTS Latency (avg)</p>
                <h3 className="text-2xl font-bold text-foreground mb-1">
                  {loading ? "-" : data?.latencyMetrics.tts_avg ? `${Math.round(data.latencyMetrics.tts_avg)} ms` : "-"}
                </h3>
                <p className="text-sm text-accent">Source: Calling server metrics API</p>
              </div>
              <div className="text-right mt-1">
                <p className={`text-sm font-semibold ${getLatencyStatus(data?.latencyMetrics.tts_avg || null).color}`}>
                  {getLatencyStatus(data?.latencyMetrics.tts_avg || null).status}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Latency Benchmarks */}
        <Card className="bg-card border-border p-6 mt-4">
          <h3 className="text-lg font-semibold text-foreground mb-4">Latency Benchmarks</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-card/50 border border-border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-green-400" />
                <p className="text-sm text-foreground">Excellent</p>
              </div>
              <p className="text-xs text-muted-foreground">&lt; 100ms</p>
            </div>
            <div className="flex items-center justify-between p-3 bg-card/50 border border-border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-blue-400" />
                <p className="text-sm text-foreground">Good</p>
              </div>
              <p className="text-xs text-muted-foreground">100 - 300ms</p>
            </div>
            <div className="flex items-center justify-between p-3 bg-card/50 border border-border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-yellow-400" />
                <p className="text-sm text-foreground">Acceptable</p>
              </div>
              <p className="text-xs text-muted-foreground">300 - 500ms</p>
            </div>
            <div className="flex items-center justify-between p-3 bg-card/50 border border-border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-red-400" />
                <p className="text-sm text-foreground">Poor</p>
              </div>
              <p className="text-xs text-muted-foreground">&gt; 500ms</p>
            </div>
          </div>
        </Card>
      </div>

      {/* System Health */}
      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6">System Health</h2>
        <div className="space-y-3 mb-6">
          {[
            {
              name: "API Gateway",
              status: loading ? "-" : valueOrDash(data?.kpis.apiStatus),
              value: loading ? "-" : valueOrDash(data?.systemHealth.apiStatus),
            },
            {
              name: "Server Uptime",
              status: loading ? "-" : uptimeDisplay,
              value: loading ? "-" : `${Math.round(data?.kpis.uptimeSeconds || 0)} sec`,
            },
            {
              name: "DB Latency",
              status: loading
                ? "-"
                : data?.kpis.dbLatencyMs === null || data?.kpis.dbLatencyMs === undefined
                ? "-"
                : `${Math.round(data.kpis.dbLatencyMs)} ms`,
              value: loading ? "-" : `Status: ${valueOrDash(data?.systemHealth.dbStatus)}`,
            },
            {
              name: "Call Completion",
              status: loading
                ? "-"
                : data?.kpis.completionRate === null || data?.kpis.completionRate === undefined
                ? "-"
                : `${data.kpis.completionRate}%`,
              value: loading
                ? "-"
                : `${valueOrDash(data?.kpis.completedCalls)}/${valueOrDash(data?.kpis.totalCalls)} completed`,
            },
          ].map((row, idx) => (
            <div key={idx} className="flex items-center justify-between p-4 bg-card/50 border border-border rounded-lg">
              <div>
                <p className="text-foreground font-medium">{row.name}</p>
                <p className="text-muted-foreground text-xs">{row.value}</p>
              </div>
              <p className="text-foreground font-semibold">{row.status}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Live Call Monitoring */}
      <Card className="bg-card border-border p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-foreground">Live Call Monitoring</h2>
          <div className="flex items-center gap-3">
            {lastUpdated && <p className="text-xs text-muted-foreground">Updated: {new Date(lastUpdated).toLocaleTimeString()}</p>}
            <Button size="sm" variant="outline" onClick={refetch} className="bg-transparent">
              Refresh
            </Button>
          </div>
        </div>

        {liveLoading ? (
          <div className="text-center py-8">
            <Phone className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-muted-foreground">Loading active calls...</p>
          </div>
        ) : liveError ? (
          <div className="text-center py-8 space-y-2">
            <Phone className="w-12 h-12 text-muted-foreground/50 mx-auto" />
            <p className="text-red-400 text-sm">{liveError}</p>
            <Button size="sm" variant="outline" onClick={refetch} className="bg-transparent">
              Try Again
            </Button>
          </div>
        ) : calls.length === 0 ? (
          <div className="text-center py-8">
            <Phone className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-muted-foreground">No active calls across all businesses</p>
          </div>
        ) : (
          <div className="grid gap-7 lg:grid-cols-2">
            {calls.map((call) => {
              const direction = getCallDirection(call)
              const isIncoming = direction === "Incoming"

              return (
                <Card key={call.callId} className="overflow-hidden rounded-4xl border border-border/80 bg-card shadow-lg shadow-black/5">
                  <div className="bg-linear-to-r from-[#0f172a] to-[#1f2937] px-6 py-5 text-white">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/75 mb-2">{direction} Call</p>
                        {call.businessName ? (
                          <p className="text-[11px] font-medium text-emerald-200 mb-1">Business: {call.businessName}</p>
                        ) : null}
                        <h3 className="text-xl font-semibold truncate">{call.customerName || "Unknown Caller"}</h3>
                        <p className="text-sm text-white/80 mt-1 truncate">{call.customerPhone || "Phone not available"}</p>
                      </div>
                      <div className="text-right">
                        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold ${isIncoming ? "bg-white/20 text-white" : "bg-amber-300/20 text-amber-200"}`}>
                          {isIncoming ? "Incoming" : "Outgoing"}
                        </span>
                        <div className="mt-3 text-xs text-white/70">Duration</div>
                        <div className="mt-1 text-base font-semibold text-white">{formatDuration(call.durationSeconds)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold uppercase text-muted-foreground tracking-[0.16em]">Live transcript</p>
                      <span className="text-xs text-muted-foreground">{(transcriptsByCallId[call.callId] || []).length} messages</span>
                    </div>

                    {(transcriptsByCallId[call.callId] || []).length > 0 ? (
                      <div className="relative rounded-[1.6rem] border border-border/60 bg-[#efeae2] chat-surface p-3 sm:p-4">
                        <div
                          ref={(node) => {
                            transcriptRefs.current[call.callId] = node
                          }}
                          className="chat-scroll space-y-3 max-h-104 overflow-y-auto pr-1"
                        >
                          {(transcriptsByCallId[call.callId] || []).map((turn, lineIndex) => {
                            const speaker = turn.speaker.toLowerCase()
                            const isUser = speaker === "caller" || speaker === "customer" || speaker === "user" || speaker === "human"

                            return (
                              <div key={`${call.callId}-${lineIndex}`} className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}>
                                <div
                                  className={`max-w-[92%] rounded-2xl px-3 py-2.5 sm:max-w-[82%] sm:px-4 sm:py-3 shadow-sm ${
                                    isUser ? "bg-[#dcf8c6] text-slate-900 border border-[#caebaf]" : "border border-white/70 bg-white text-slate-900"
                                  }`}
                                >
                                  <div className="mb-1.5 flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
                                        isUser ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-700"
                                      }`}
                                    >
                                      {isUser ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                                    </span>
                                    <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">{turn.speaker}</p>
                                  </div>
                                  <p className="text-sm leading-6 whitespace-pre-wrap text-slate-900">{turn.text}</p>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                        <div className="pointer-events-none absolute inset-x-4 bottom-3 h-12 rounded-b-2xl bg-linear-to-t from-[#efeae2] to-transparent" />
                      </div>
                    ) : (
                      <div className="rounded-[1.4rem] border border-border/70 bg-card p-6 text-sm text-foreground">Transcript is not available yet.</div>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </Card>

      {/* Active Alerts */}
      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6 flex items-center gap-2">
          <AlertCircle className="w-5 h-5" />
          Active Alerts
        </h2>
        <div className="space-y-3">
          {(data?.systemHealth.alerts || []).length === 0 ? (
            <div className="p-4 bg-card/50 border border-border rounded-lg flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-green-400" />
              <div className="flex-1">
                <p className="text-foreground font-medium text-sm">No active alerts</p>
                <p className="text-muted-foreground text-xs">All monitored services are within thresholds</p>
              </div>
            </div>
          ) : (data?.systemHealth.alerts || []).map((alert, idx) => (
            <div key={idx} className="p-4 bg-card/50 border border-border rounded-lg flex items-center gap-3">
              <div
                className={`w-3 h-3 rounded-full ${
                  alert.severity === "high" ? "bg-red-400" : alert.severity === "medium" ? "bg-yellow-400" : "bg-green-400"
                }`}
              />
              <div className="flex-1">
                <p className="text-foreground font-medium text-sm">{alert.title}</p>
                <p className="text-muted-foreground text-xs">{alert.description}</p>
              </div>
              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${
                alert.severity === "high" ? "bg-red-400/20 text-red-400" : alert.severity === "medium" ? "bg-yellow-400/20 text-yellow-400" : "bg-green-400/20 text-green-400"
              }`}>
                {alert.severity}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Logs */}
      <Card className="bg-card border-border p-8">
        <h2 className="text-2xl font-bold text-foreground mb-6">Recent System Logs</h2>
        <div className="space-y-2 font-mono text-xs text-muted-foreground max-h-96 overflow-y-auto">
          <p>[{loading ? "..." : new Date(data?.fetchedAt || Date.now()).toLocaleString()}] {apiOperational ? "✓" : "⚠"} API gateway {apiOperational ? "operational" : "degraded"}</p>
          <p>[{loading ? "..." : new Date(data?.fetchedAt || Date.now()).toLocaleString()}] ✓ DB status: {valueOrDash(data?.systemHealth.dbStatus)}</p>
          <p>[{loading ? "..." : new Date(data?.fetchedAt || Date.now()).toLocaleString()}] ✓ LLM latency avg: {data?.latencyMetrics.llm_avg ?? "-"} ms</p>
          <p>[{loading ? "..." : new Date(data?.fetchedAt || Date.now()).toLocaleString()}] ✓ ASR latency avg: {data?.latencyMetrics.asr_avg ?? "-"} ms</p>
          <p>[{loading ? "..." : new Date(data?.fetchedAt || Date.now()).toLocaleString()}] ✓ TTS latency avg: {data?.latencyMetrics.tts_avg ?? "-"} ms</p>
        </div>
      </Card>
    </div>
  )
}
