"use client"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Search, Download, Phone, Clock, CheckCircle, XCircle, AlertCircle, User, Bot, ArrowDownLeft, ArrowUpRight, PhoneOff, NotebookText, Tags, Link2 } from "lucide-react"
import { useState, useEffect } from "react"

function isCompletedStatus(callStatus: string, resolutionStatus: string) {
  const status = String(callStatus || '').toLowerCase().trim()
  const res = String(resolutionStatus || '').toLowerCase().trim()
  if (['completed', 'answered', 'success'].includes(status)) return true
  if (['resolved', 'completed', 'success'].includes(res)) return true
  return false
}

function isMissedStatus(callStatus: string) {
  const status = String(callStatus || '').toLowerCase().trim()
  return ['missed', 'no-answer', 'no_answer', 'no answer', 'unanswered', 'not_answered'].includes(status)
}

function isFailedStatus(callStatus: string, resolutionStatus: string) {
  const status = String(callStatus || '').toLowerCase().trim()
  const res = String(resolutionStatus || '').toLowerCase().trim()
  if (['failed', 'busy', 'canceled', 'cancelled', 'error'].includes(status)) return true
  if (['failed', 'error', 'dropped'].includes(res)) return true
  return false
}

function isInbound(callType: string) {
  const type = String(callType || '').toLowerCase().trim()
  return type.includes('in') || type === 'incoming' || !type.includes('out')
}

function isOutbound(callType: string) {
  const type = String(callType || '').toLowerCase().trim()
  return type.includes('out') || type === 'outgoing'
}

interface CallData {
  id: string
  duration: string
  status: string
  resolution: string
  date: string
  phoneNumber: string
  callType?: string
}

interface CallTurn {
  speaker: string
  text: string
  timestamp?: string
}

interface CallDetails {
  id: string
  phoneNumber: string
  receiverNumber?: string
  status: string
  callType?: string
  callerIntent?: string
  resolution?: string
  notes?: string
  tags?: string[]
  recordingUrl?: string
  durationSeconds: number
  date: string
  totalTurns: number
  conversation: CallTurn[]
}

export default function CallHistoryPage() {
  const [search, setSearch] = useState("")
  const [calls, setCalls] = useState<CallData[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCall, setSelectedCall] = useState<CallData | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [callDetails, setCallDetails] = useState<CallDetails | null>(null)
  const [filterType, setFilterType] = useState<string>('total')

  useEffect(() => {
    const fetchCallHistory = async () => {
      try {
        const response = await fetch('/api/call-history?limit=1000', { cache: 'no-store' })
        if (!response.ok) {
          const errorText = await response.text()
          throw new Error(`Call history request failed (${response.status}): ${errorText}`)
        }

        const result = await response.json()
        const normalized = Array.isArray(result)
          ? result.map((item) => ({
              id: String(item?.id || ''),
              duration: String(item?.duration || '0s'),
              status: String(item?.status || 'unknown'),
              resolution: String(item?.resolution || ''),
              date: String(item?.date || ''),
              phoneNumber: String(item?.phoneNumber || item?.caller || 'Unknown'),
              callType: String(item?.callType || ''),
            }))
          : []

        setCalls(normalized)
      } catch (error) {
        console.error('Error fetching call history:', error)
        setCalls([])
      } finally {
        setLoading(false)
      }
    }

    fetchCallHistory()
  }, [])

  const fetchCallDetails = async (callId: string) => {
    setDetailsLoading(true)
    setDetailsError(null)
    setCallDetails(null)

    try {
      const response = await fetch(`/api/call-history/${encodeURIComponent(callId)}`, {
        cache: 'no-store',
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Call details request failed (${response.status}): ${errorText}`)
      }

      const result = await response.json()
      setCallDetails({
        id: String(result?.id || callId),
        phoneNumber: String(result?.phoneNumber || 'Unknown'),
        receiverNumber: String(result?.receiverNumber || ''),
        status: String(result?.status || 'unknown'),
        callType: String(result?.callType || ''),
        callerIntent: String(result?.callerIntent || ''),
        resolution: String(result?.resolution || ''),
        notes: String(result?.notes || ''),
        tags: Array.isArray(result?.tags) ? result.tags.map((tag: unknown) => String(tag)).filter(Boolean) : [],
        recordingUrl: String(result?.recordingUrl || ''),
        durationSeconds: Number(result?.durationSeconds ?? 0) || 0,
        date: String(result?.date || ''),
        totalTurns: Number(result?.totalTurns ?? 0) || 0,
        conversation: Array.isArray(result?.conversation)
          ? result.conversation.map((turn: any) => ({
              speaker: String(turn?.speaker || 'System'),
              text: String(turn?.text || ''),
              timestamp: turn?.timestamp ? String(turn.timestamp) : undefined,
            }))
          : [],
      })
    } catch (error) {
      console.error('Error fetching call details:', error)
      setDetailsError('Failed to fetch call details')
    } finally {
      setDetailsLoading(false)
    }
  }

  const filteredBySearch = calls.filter(
    (call) =>
      call.phoneNumber.toLowerCase().includes(search.toLowerCase()) ||
      call.id.toLowerCase().includes(search.toLowerCase())
  )

  const filteredCalls = filteredBySearch.filter((call) => {
    if (filterType === 'total') return true
    if (filterType === 'completed') return isCompletedStatus(call.status, call.resolution)
    if (filterType === 'missed') return isMissedStatus(call.status)
    if (filterType === 'failed') return isFailedStatus(call.status, call.resolution)
    if (filterType === 'inbound') return isInbound(call.callType || '')
    if (filterType === 'outbound') return isOutbound(call.callType || '')
    return true
  })

  const getStatusColor = (status: string, resolution: string) => {
    if (isCompletedStatus(status, resolution)) return 'bg-green-400/20 text-green-400'
    if (isMissedStatus(status)) return 'bg-red-400/20 text-red-400'
    if (isFailedStatus(status, resolution)) return 'bg-orange-400/20 text-orange-400'
    return 'bg-gray-400/20 text-gray-400'
  }

  const getStatusLabel = (status: string, resolution: string) => {
    if (isCompletedStatus(status, resolution)) return 'completed'
    if (isMissedStatus(status)) return 'missed'
    if (isFailedStatus(status, resolution)) return 'failed'
    return status
  }

  // Calculate actual stats for display.
  const stats = {
    total: calls.length,
    completed: calls.filter((c) => isCompletedStatus(c.status, c.resolution)).length,
    missed: calls.filter((c) => isMissedStatus(c.status)).length,
    failed: calls.filter((c) => isFailedStatus(c.status, c.resolution)).length,
    inbound: calls.filter((c) => isInbound(c.callType || '')).length,
    outbound: calls.filter((c) => isOutbound(c.callType || '')).length,
  }

  const getStatusIcon = (status: string, resolution: string) => {
    if (isCompletedStatus(status, resolution)) return <CheckCircle className="w-4 h-4 text-green-400" />
    if (isMissedStatus(status)) return <XCircle className="w-4 h-4 text-red-400" />
    if (isFailedStatus(status, resolution)) return <AlertCircle className="w-4 h-4 text-orange-400" />
    return <Phone className="w-4 h-4 text-blue-400" />
  }

  const formatRowDateTime = (value: string) => {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) {
      return value
    }

    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  }

  const formatCallMetaDate = (value: string) => {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) {
      return { dateLabel: value || 'N/A', timeLabel: 'N/A' }
    }

    return {
      dateLabel: date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      }),
      timeLabel: date.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
    }
  }

  const formatDuration = (durationSeconds: number) => {
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      return 'N/A'
    }

    const minutes = Math.floor(durationSeconds / 60)
    const seconds = durationSeconds - minutes * 60
    const secondLabel = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(2)

    return `${minutes}m ${secondLabel}s`
  }

  const getDirectionMeta = (callType?: string, status?: string) => {
    const type = String(callType || '').toLowerCase()
    const normalizedStatus = String(status || '').toLowerCase()

    if (normalizedStatus === 'missed') {
      return {
        label: 'Missed',
        icon: <PhoneOff className="w-4 h-4" />,
        tone: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
      }
    }

    if (type.includes('out')) {
      return {
        label: 'Outgoing',
        icon: <ArrowUpRight className="w-4 h-4" />,
        tone: 'text-white bg-black border-black',
      }
    }

    return {
      label: 'Incoming',
      icon: <ArrowDownLeft className="w-4 h-4" />,
      tone: 'text-foreground bg-card border-border',
    }
  }

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-4xl font-bold bg-linear-to-r from-accent to-accent/50 bg-clip-text text-transparent">Call History</h1>
          <p className="text-muted-foreground mt-2">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 lg:space-y-8">
      <div>
        <h1 className="text-3xl lg:text-4xl font-bold bg-linear-to-r from-accent to-accent/50 bg-clip-text text-transparent">Call History</h1>
        <p className="text-muted-foreground mt-2">Review and analyze all your call interactions</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard active={filterType === 'total'} onClick={() => setFilterType('total')} label="Total Calls" value={stats.total.toString()} icon={<Phone className="w-5 h-5" />} />
        <StatCard active={filterType === 'completed'} onClick={() => setFilterType('completed')} label="Completed" value={stats.completed.toString()} icon={<CheckCircle className="w-5 h-5 text-green-400" />} />
        <StatCard active={filterType === 'missed'} onClick={() => setFilterType('missed')} label="Missed" value={stats.missed.toString()} icon={<XCircle className="w-5 h-5 text-red-400" />} />
        <StatCard active={filterType === 'failed'} onClick={() => setFilterType('failed')} label="Failed" value={stats.failed.toString()} icon={<AlertCircle className="w-5 h-5 text-orange-400" />} />
        <StatCard active={filterType === 'inbound'} onClick={() => setFilterType('inbound')} label="Inbound" value={stats.inbound.toString()} icon={<ArrowDownLeft className="w-5 h-5 text-blue-400" />} />
        <StatCard active={filterType === 'outbound'} onClick={() => setFilterType('outbound')} label="Outbound" value={stats.outbound.toString()} icon={<ArrowUpRight className="w-5 h-5 text-purple-400" />} />
      </div>


      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-accent/50" />
          <Input
            placeholder="Search by phone number or call ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-12 bg-card border-accent/20 text-foreground placeholder:text-muted-foreground focus:border-accent/50 transition"
          />
        </div>
        <Button className="bg-black text-white hover:bg-black/90 gap-2 w-full sm:w-auto">
          <Download className="w-4 h-4" />
          Export CSV
        </Button>
      </div>

      <div className="space-y-3">
        {filteredCalls.length > 0 ? (
          filteredCalls.map((call) => (
            <Card key={call.id} className="bg-card/50 border-accent/10 hover:border-accent/30 hover:bg-card/70 p-4 transition group">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className="shrink-0 w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center">
                    {getStatusIcon(call.status, call.resolution)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{call.phoneNumber}</p>
                    <p className="text-xs text-muted-foreground font-mono truncate" title={call.id}>{call.id}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[minmax(220px,1fr)_128px_auto] gap-4 sm:gap-6 items-start sm:items-center w-full lg:w-auto">
                  <div className="text-left min-w-0 sm:pr-1">
                    <p className="text-xs sm:text-sm font-medium text-foreground truncate" title={call.date}>
                      {formatRowDateTime(call.date)}
                    </p>
                  </div>
                  <div className="text-left min-w-0">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold capitalize inline-flex items-center justify-center gap-1 min-w-[104px] ${getStatusColor(call.status, call.resolution)}`}>
                      <span className="w-2 h-2 rounded-full bg-current"></span>
                      {getStatusLabel(call.status, call.resolution)}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    className="bg-accent/20 text-accent hover:bg-accent/30 gap-2 group-hover:bg-accent/40 transition w-full sm:w-auto sm:justify-self-start"
                    onClick={() => {
                      setSelectedCall(call)
                      setDetailsOpen(true)
                      fetchCallDetails(call.id)
                    }}
                  >
                    Details
                  </Button>
                </div>
              </div>
            </Card>
          ))
        ) : (
          <Card className="bg-card/50 border-accent/10 p-12 text-center">
            <Phone className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">No calls found matching your search</p>
          </Card>
        )}
      </div>

      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <SheetContent
          side="right"
          overlayClassName="bg-black/30 backdrop-blur-[1px]"
            className="w-full sm:max-w-[440px] lg:max-w-[500px] p-0 border-l border-border/60 bg-linear-to-b from-card/95 to-card/90 backdrop-blur-md"
        >
          {(() => {
            const detailsStatus = callDetails?.status || selectedCall?.status || 'unknown'
            const directionMeta = getDirectionMeta(callDetails?.callType || selectedCall?.callType, detailsStatus)
            const dateMeta = formatCallMetaDate(callDetails?.date || selectedCall?.date || '')

            return (
              <div className="flex h-full min-h-0 flex-col">
                <SheetHeader className="sticky top-0 z-10 border-b border-border/60 bg-card/92 backdrop-blur-md px-5 py-4 pr-12">
                  <SheetTitle className="text-lg font-semibold text-foreground truncate">
                    {selectedCall?.phoneNumber || 'Unknown Caller'}
                  </SheetTitle>
                  <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium ${directionMeta.tone}`}>
                      {directionMeta.icon}
                      {directionMeta.label}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${getStatusColor(detailsStatus, callDetails?.resolution || '')}`}>
                      {getStatusIcon(detailsStatus, callDetails?.resolution || '')}
                      {getStatusLabel(detailsStatus, callDetails?.resolution || '')}
                    </span>
                  </SheetDescription>
                </SheetHeader>

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                  <Card className="border-border/70 bg-card p-4 shadow-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Date</p>
                        <p className="mt-1 text-base font-semibold text-foreground">{dateMeta.dateLabel}</p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Time</p>
                        <p className="mt-1 text-base font-semibold text-foreground">{dateMeta.timeLabel}</p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Duration</p>
                        <p className="mt-1 text-base font-semibold text-foreground">{formatDuration(callDetails?.durationSeconds || 0)}</p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Direction</p>
                        <p className="mt-1 text-base font-semibold text-foreground">{directionMeta.label}</p>
                      </div>
                    </div>
                  </Card>

                  {callDetails?.callerIntent ? (
                    <Card className="border-border/70 bg-card p-4 shadow-sm">
                      <div className="flex items-center gap-2 mb-2">
                        <NotebookText className="w-4 h-4 text-accent" />
                        <p className="text-sm font-semibold text-foreground">Notes</p>
                      </div>
                      <p className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground leading-relaxed">
                        {callDetails.callerIntent}
                      </p>
                    </Card>
                  ) : null}

                  {Array.isArray(callDetails?.tags) && callDetails.tags.length > 0 ? (
                    <Card className="border-border/60 bg-card/65 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Tags className="w-4 h-4 text-accent" />
                        <p className="text-sm font-semibold text-foreground">Tags</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {callDetails.tags.map((tag) => (
                          <span key={tag} className="rounded-full border border-accent/25 bg-accent/12 px-2.5 py-1 text-xs font-medium text-accent-foreground/90">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </Card>
                  ) : null}

                  {callDetails?.recordingUrl ? (
                    <Card className="border-border/60 bg-card/65 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Link2 className="w-4 h-4 text-accent" />
                        <p className="text-sm font-semibold text-foreground">Recording</p>
                      </div>
                      <a
                        href={callDetails.recordingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm text-accent hover:underline break-all"
                      >
                        Open call recording
                      </a>
                    </Card>
                  ) : null}

                  <Card className="border-border/60 bg-card/80 p-4 sm:p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">Transcript</p>
                      {callDetails?.totalTurns ? (
                        <span className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
                          {callDetails.totalTurns} messages
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-3 rounded-2xl border border-border/70 bg-linear-to-b from-background to-card p-3 sm:p-4">
                      {detailsLoading ? (
                        <p className="text-sm text-muted-foreground text-center py-8">Loading call details...</p>
                      ) : detailsError ? (
                        <p className="text-sm text-red-400 text-center py-8">{detailsError}</p>
                      ) : callDetails?.conversation?.length ? (
                        callDetails.conversation.map((turn, index) => {
                          const speaker = turn.speaker.toLowerCase()
                          const isUser = speaker === 'user' || speaker === 'customer' || speaker === 'caller' || speaker === 'human'

                          return (
                            <div
                              key={`${turn.speaker}-${index}`}
                              className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
                            >
                              <div
                                className={`max-w-[92%] rounded-2xl px-3 py-2.5 sm:max-w-[88%] sm:px-4 sm:py-3.5 shadow-sm ${
                                  isUser
                                    ? 'bg-black text-white border border-black'
                                    : 'border border-border bg-white text-foreground'
                                }`}
                              >
                                <div className="mb-1.5 flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
                                      isUser ? 'bg-white/15 text-white' : 'bg-accent/10 text-foreground'
                                    }`}
                                  >
                                    {isUser ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                                  </span>
                                  <p className={`text-[11px] uppercase tracking-wider font-semibold ${isUser ? 'text-white/90' : 'text-muted-foreground'}`}>
                                    {turn.speaker}
                                  </p>
                                  {turn.timestamp ? (
                                    <p className={`text-[11px] sm:ml-auto break-all ${isUser ? 'text-white/80' : 'text-muted-foreground'}`}>
                                      {turn.timestamp}
                                    </p>
                                  ) : null}
                                </div>
                                <p className={`text-sm leading-6 whitespace-pre-wrap ${isUser ? 'text-white' : 'text-foreground'}`}>
                                  {turn.text}
                                </p>
                              </div>
                            </div>
                          )
                        })
                      ) : (
                        <p className="text-sm text-muted-foreground text-center py-8">No transcript available for this call.</p>
                      )}
                    </div>
                  </Card>
                </div>
              </div>
            )
          })()}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function StatCard({ label, value, icon, active, onClick }: { label: string; value: string; icon: React.ReactNode, active?: boolean, onClick?: () => void }) {
  return (
    <Card 
      onClick={onClick}
      className={`p-4 hover:border-accent/40 transition cursor-pointer ${active ? 'bg-accent/10 border-accent/60' : 'bg-card/50 border-accent/20'}`}
    >
      <div className="flex items-start justify-between mb-2">
        <p className={`text-xs font-medium ${active ? 'text-accent' : 'text-muted-foreground'}`}>{label}</p>
        <div className={active ? 'text-accent' : 'text-accent/60'}>{icon}</div>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
    </Card>
  )
}
