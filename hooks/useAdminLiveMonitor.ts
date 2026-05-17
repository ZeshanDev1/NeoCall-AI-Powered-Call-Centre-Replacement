import { useCallback, useEffect, useRef, useState } from "react"

export type AdminLiveCall = {
  callId: string
  customerName: string
  customerPhone: string
  status: string
  startedAt?: string
  durationSeconds?: number
  transcriptPreview?: string
  businessName?: string
  businessId?: string
}

export function useAdminLiveMonitor() {
  const [calls, setCalls] = useState<AdminLiveCall[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const lastStreamEventAtRef = useRef<number>(0)
  const lastSeenByCallIdRef = useRef<Record<string, number>>({})

  const mergeCalls = useCallback((prevCalls: AdminLiveCall[], nextCalls: AdminLiveCall[]) => {
    const now = Date.now()
    const streamIsFresh = now - lastStreamEventAtRef.current < 15000
    const prevMap = new Map(prevCalls.map((call) => [call.callId, call]))
    const nextIds = new Set(nextCalls.map((call) => call.callId))

    nextCalls.forEach((call) => {
      lastSeenByCallIdRef.current[call.callId] = now
    })

    const merged = nextCalls.map((call) => {
      const prev = prevMap.get(call.callId)
      return {
        ...prev,
        ...call,
        transcriptPreview: call.transcriptPreview || prev?.transcriptPreview,
      }
    })

    if (!streamIsFresh) {
      return merged
    }

    const stickyRecentCalls = prevCalls.filter((call) => {
      if (nextIds.has(call.callId)) return false

      const status = String(call.status || '').toLowerCase()
      if (['ended', 'completed', 'closed', 'finished'].includes(status)) return false

      const lastSeenAt = lastSeenByCallIdRef.current[call.callId] || now
      return now - lastSeenAt < 20000
    })

    return [...merged, ...stickyRecentCalls]
  }, [])

  const fetchCalls = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/live-monitoring", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.error || "Failed to fetch admin live monitoring data")
      }

      const nextCalls = Array.isArray(data?.calls) ? data.calls : []
      const now = Date.now()
      const streamIsFresh = now - lastStreamEventAtRef.current < 15000

      setCalls((prev) => {
        if (streamIsFresh && nextCalls.length === 0 && prev.length > 0) {
          return prev
        }
        return mergeCalls(prev, nextCalls)
      })
      setError(null)
      setLastUpdated(data?.fetchedAt || new Date().toISOString())
    } catch (err: any) {
      setError(err?.message || "Failed to fetch admin live monitoring data")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCalls()

    const eventSource = new EventSource("/api/admin/live-monitoring/stream")

    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data || "{}")
        if (!Array.isArray(payload?.calls)) return

        lastStreamEventAtRef.current = Date.now()
        setCalls((prev) => mergeCalls(prev, payload.calls))
        setLastUpdated(payload?.fetchedAt || new Date().toISOString())
        setError(null)
        setIsLoading(false)
      } catch {
      }
    }

    eventSource.onerror = () => {
      setError((prev) => prev || "Live stream disconnected. Reconnecting...")
    }

    const fallbackInterval = setInterval(fetchCalls, 12000)

    return () => {
      clearInterval(fallbackInterval)
      eventSource.close()
    }
  }, [fetchCalls])

  return {
    calls,
    isLoading,
    error,
    lastUpdated,
    refetch: fetchCalls,
  }
}