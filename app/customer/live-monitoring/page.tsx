"use client"

import { Card } from "@/components/ui/card"
import { useLiveMonitor } from "@/hooks/useLiveMonitor"
import { Button } from "@/components/ui/button"
import { Phone, PhoneOff, UserSearch as UserSwitch, Volume2, User, Bot } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"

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

type TranscriptTurn = {
  speaker: string
  text: string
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

export default function LiveMonitoringPage() {
  const { calls, isLoading, error, lastUpdated, refetch } = useLiveMonitor()
  const [transcriptsByCallId, setTranscriptsByCallId] = useState<Record<string, TranscriptTurn[]>>({})
  const transcriptRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const getCallDirection = (call: any) => {
    const type = String(call.callType || call.direction || "").toLowerCase()
    if (type.includes("out")) return "Outgoing"
    if (type.includes("in")) return "Incoming"
    return call.status?.toLowerCase() === "missed" ? "Incoming" : "Incoming"
  }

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
        <h1 className="text-3xl font-bold text-foreground">Live Monitoring</h1>
        <p className="text-muted-foreground">Monitor and manage active calls in real-time</p>
      </div>

      <Card className="bg-card border-border p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-foreground">Active Calls</h2>
          <div className="flex items-center gap-3">
            {lastUpdated && <p className="text-xs text-muted-foreground">Updated: {new Date(lastUpdated).toLocaleTimeString()}</p>}
            <Button size="sm" variant="outline" onClick={refetch} className="bg-transparent">
              Refresh
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-8">
            <Phone className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-muted-foreground">Loading active calls...</p>
          </div>
        ) : error ? (
          <div className="text-center py-8 space-y-2">
            <Phone className="w-12 h-12 text-muted-foreground/50 mx-auto" />
            <p className="text-red-400 text-sm">{error}</p>
            <Button size="sm" variant="outline" onClick={refetch} className="bg-transparent">
              Try Again
            </Button>
          </div>
        ) : calls.length === 0 ? (
          <div className="text-center py-8">
            <Phone className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
            <p className="text-muted-foreground">No active calls at the moment</p>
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
    </div>
  )
}
