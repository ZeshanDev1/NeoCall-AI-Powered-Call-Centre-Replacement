import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/authMiddleware'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'
import { resolveCustomerAccess } from '@/lib/subscription'
import mongoose from 'mongoose'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type LiveCall = {
  callId: string
  customerName: string
  customerPhone: string
  status: string
  startedAt?: string
  durationSeconds?: number
  transcriptPreview?: string
}

type SessionState = {
  streamSid: string
  neocallNumber?: string
  callerNumber?: string
  startedAt?: string
  durationSeconds?: number
  transcriptPreview?: string
  status: 'live' | 'ended'
  updatedAtMs: number
}

const ACTIVE_SESSIONS = new Map<string, SessionState>()
const ACTIVE_TTL_MS = 2 * 60 * 1000

function buildEndpoints(baseUrl: string) {
  return [
    `${baseUrl}/api/live/calls`,
  ]
}

function normalizePhone(value: unknown) {
  return String(value || '').replace(/\D/g, '')
}

function phonesMatch(a: string, b: string) {
  const na = normalizePhone(a)
  const nb = normalizePhone(b)
  if (!na || !nb) return false
  if (na === nb) return true
  return na.length >= 10 && nb.length >= 10 && na.slice(-10) === nb.slice(-10)
}

function toArray(payload: any): any[] {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.calls)) return payload.calls
  if (Array.isArray(payload?.activeCalls)) return payload.activeCalls
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.calls)) return payload.data.calls
  if (Array.isArray(payload?.result)) return payload.result
  if (Array.isArray(payload?.result?.calls)) return payload.result.calls
  return []
}

function normalizeCall(call: any): LiveCall {
  const callId =
    String(
      call?.callId ||
        call?.stream_sid ||
        call?.streamSid ||
        call?.call_id ||
        call?.id ||
        call?._id ||
        call?.sessionId ||
        call?.session_id ||
        ''
    ) || `call-${Math.random().toString(36).slice(2, 10)}`

  const customerName =
    call?.customerName ||
    call?.customer_name ||
    call?.callerName ||
    call?.caller_name ||
    call?.name ||
    'Unknown Caller'

  const customerPhone =
    call?.customerPhone ||
    call?.customer_phone ||
    call?.callerPhone ||
    call?.caller_phone ||
    call?.phone ||
    call?.from ||
    ''

  const status = String(call?.status || call?.state || 'live')
  const startedAt = call?.startedAt || call?.started_at || call?.createdAt || call?.startTime || undefined

  const durationRaw =
    call?.durationSeconds || call?.duration_seconds || call?.duration || call?.elapsedSeconds || call?.elapsed
  const durationSeconds = Number.isFinite(Number(durationRaw)) ? Number(durationRaw) : undefined

  const transcriptPreview =
    call?.transcriptPreview ||
    call?.transcript_preview ||
    call?.lastTranscript ||
    call?.last_message ||
    call?.message ||
    call?.text ||
    undefined

  return {
    callId,
    customerName,
    customerPhone,
    status,
    startedAt,
    durationSeconds,
    transcriptPreview,
  }
}

function extractCallId(item: any) {
  return (
    item?.stream_sid ||
    item?.streamSid ||
    item?.callId ||
    item?.call_id ||
    item?.id ||
    item?._id ||
    item?.sessionId ||
    item?.session_id ||
    item?.conversationId ||
    item?.conversation_id ||
    ''
  )
}

function extractBusinessNumbers(item: any): string[] {
  const candidates = [
    item?.neocall_number,
    item?.neoCallPhoneNumber,
    item?.businessNumber,
    item?.business_number,
    item?.businessPhone,
    item?.business_phone,
    item?.to,
    item?.toNumber,
    item?.to_number,
    item?.dialedNumber,
    item?.dialed_number,
    item?.metadata?.neocall_number,
    item?.metadata?.businessNumber,
    item?.meta?.neocall_number,
    item?.meta?.businessNumber,
  ]
  return candidates.map((value) => String(value || '')).filter(Boolean)
}

function extractCaller(item: any) {
  return (
    item?.caller_number ||
    item?.customerPhone ||
    item?.customer_phone ||
    item?.from ||
    item?.fromNumber ||
    item?.from_number ||
    item?.phone ||
    ''
  )
}

function extractTranscript(item: any) {
  return (
    item?.transcriptPreview ||
    item?.transcript_preview ||
    item?.transcript ||
    item?.text ||
    item?.message ||
    item?.content ||
    item?.turn?.text ||
    ''
  )
}

function extractNeocallNumber(item: any) {
  return (
    item?.neocall_number ||
    item?.neoCallPhoneNumber ||
    item?.businessNumber ||
    item?.business_number ||
    ''
  )
}

function upsertSessionFromEvent(event: any) {
  const eventType = String(event?.event || '').toLowerCase()
  const sid = String(extractCallId(event) || '')
  if (!sid || eventType === 'heartbeat') return

  const now = Date.now()
  const existing = ACTIVE_SESSIONS.get(sid)

  if (eventType === 'call_start') {
    ACTIVE_SESSIONS.set(sid, {
      streamSid: sid,
      neocallNumber: String(extractNeocallNumber(event) || existing?.neocallNumber || ''),
      callerNumber: String(extractCaller(event) || existing?.callerNumber || ''),
      startedAt: event?.ts || event?.startedAt || event?.started_at || existing?.startedAt || new Date().toISOString(),
      durationSeconds: Number.isFinite(Number(event?.duration_s)) ? Number(event?.duration_s) : existing?.durationSeconds,
      transcriptPreview: String(extractTranscript(event) || existing?.transcriptPreview || ''),
      status: 'live',
      updatedAtMs: now,
    })
    return
  }

  if (eventType === 'turn') {
    ACTIVE_SESSIONS.set(sid, {
      streamSid: sid,
      neocallNumber: String(extractNeocallNumber(event) || existing?.neocallNumber || ''),
      callerNumber: String(extractCaller(event) || existing?.callerNumber || ''),
      startedAt: existing?.startedAt || event?.ts || event?.startedAt || event?.started_at,
      durationSeconds:
        Number.isFinite(Number(event?.duration_s ?? event?.durationSeconds))
          ? Number(event?.duration_s ?? event?.durationSeconds)
          : existing?.durationSeconds,
      transcriptPreview: String(extractTranscript(event) || existing?.transcriptPreview || ''),
      status: 'live',
      updatedAtMs: now,
    })
    return
  }

  if (eventType === 'call_end') {
    if (!existing) return
    ACTIVE_SESSIONS.set(sid, {
      ...existing,
      durationSeconds: Number.isFinite(Number(event?.duration_s)) ? Number(event?.duration_s) : existing.durationSeconds,
      status: 'ended',
      updatedAtMs: now,
    })
  }
}

function cleanupSessionCache() {
  const now = Date.now()
  for (const [sid, session] of ACTIVE_SESSIONS.entries()) {
    const isStale = now - session.updatedAtMs > ACTIVE_TTL_MS
    if (isStale || session.status === 'ended') {
      ACTIVE_SESSIONS.delete(sid)
    }
  }
}

function activeSessionsForBusiness(businessNumber: string): LiveCall[] {
  cleanupSessionCache()

  const now = Date.now()
  const result: LiveCall[] = []

  for (const session of ACTIVE_SESSIONS.values()) {
    if (session.status !== 'live') continue
    if (!phonesMatch(String(session.neocallNumber || ''), businessNumber)) continue

    const elapsed = session.startedAt
      ? Math.max(0, Math.floor((now - new Date(session.startedAt).getTime()) / 1000))
      : session.durationSeconds

    result.push({
      callId: session.streamSid,
      customerName: 'Live Caller',
      customerPhone: session.callerNumber || '',
      status: 'live',
      startedAt: session.startedAt,
      durationSeconds: elapsed,
      transcriptPreview: session.transcriptPreview || 'Live conversation in progress...',
    })
  }

  return result.sort((a, b) => {
    const ta = a.startedAt ? new Date(a.startedAt).getTime() : 0
    const tb = b.startedAt ? new Date(b.startedAt).getTime() : 0
    return tb - ta
  })
}

function extractStatus(item: any) {
  return String(item?.status || item?.state || item?.event || 'live')
}

function parseSseEvents(text: string): any[] {
  const chunks = text.split(/\r?\n\r?\n/)
  const events: any[] = []

  for (const chunk of chunks) {
    const lines = chunk.split(/\r?\n/)
    const dataLines = lines.filter((line) => line.startsWith('data:')).map((line) => line.replace(/^data:\s?/, ''))
    if (!dataLines.length) continue

    const dataText = dataLines.join('\n').trim()
    if (!dataText || dataText === '[DONE]') continue

    try {
      events.push(JSON.parse(dataText))
    } catch {
      events.push({ text: dataText, event: 'message' })
    }
  }

  return events
}

async function readSseSnapshot(response: Response, maxMs = 1200) {
  if (!response.body) return ''

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const started = Date.now()
  let text = ''

  try {
    while (Date.now() - started < maxMs) {
      const chunk = await Promise.race([
        reader.read(),
        new Promise<{ value?: Uint8Array; done: boolean }>((resolve) =>
          setTimeout(() => resolve({ done: true }), 900)
        ),
      ])

      const { value, done } = chunk
      if (done) break
      text += decoder.decode(value, { stream: true })
      if (text.includes('\n\n')) break
    }
  } finally {
    try {
      reader.releaseLock()
    } catch {}
  }

  return text
}

function buildCallsFromSse(events: any[], businessNumber: string): LiveCall[] {
  const map = new Map<string, LiveCall>()

  for (const event of events) {
    const eventType = String(event?.event || '').toLowerCase()
    if (eventType === 'heartbeat') continue

    if (Array.isArray(event?.calls)) {
      for (const call of event.calls) {
        const normalized = normalizeCall(call)
        map.set(normalized.callId, normalized)
      }
      continue
    }

    const callId = String(extractCallId(event) || '')
    const caller = String(extractCaller(event) || 'Unknown')
    const status = extractStatus(event)
    const transcriptPreview = String(extractTranscript(event) || '')

    if (!callId && !caller) continue

    const mapKey = callId || `live-${normalizePhone(caller) || Math.random().toString(36).slice(2, 10)}`
    const existing = map.get(mapKey)

    map.set(mapKey, {
      callId: callId || mapKey,
      customerName: existing?.customerName || event?.customerName || event?.callerName || 'Live Caller',
      customerPhone: caller || existing?.customerPhone || '',
      status: status || existing?.status || 'live',
      startedAt: event?.startedAt || event?.started_at || existing?.startedAt,
      durationSeconds:
        Number.isFinite(Number(event?.durationSeconds ?? event?.duration_seconds ?? event?.duration))
          ? Number(event?.durationSeconds ?? event?.duration_seconds ?? event?.duration)
          : existing?.durationSeconds,
      transcriptPreview: transcriptPreview || existing?.transcriptPreview,
    })
  }

  return Array.from(map.values()).filter((call) => {
    const status = String(call.status || '').toLowerCase()
    return !['ended', 'completed', 'closed', 'finished'].includes(status)
  })
}

async function resolveBusinessCallIds(rawItems: any[], businessNumber: string): Promise<Set<string>> {
  const allowed = new Set<string>()
  const ids = new Set<string>()

  for (const item of rawItems) {
    for (const candidate of extractBusinessNumbers(item)) {
      if (phonesMatch(candidate, businessNumber)) {
        const id = String(extractCallId(item) || '')
        if (id) allowed.add(id)
      }
    }

    const id = String(extractCallId(item) || '')
    if (id) ids.add(id)
  }

  if (!ids.size) {
    return allowed
  }

  const db = mongoose.connection.db
  if (!db) {
    return allowed
  }

  const idList = Array.from(ids)
  const callDocs = await db
    .collection('callhistories')
    .find(
      {
        $or: [
          { callId: { $in: idList } },
          { stream_sid: { $in: idList } },
          { streamSid: { $in: idList } },
        ],
      },
      {
        projection: {
          _id: 0,
          callId: 1,
          stream_sid: 1,
          streamSid: 1,
          neocall_number: 1,
        },
      }
    )
    .toArray()

  for (const doc of callDocs) {
    if (!phonesMatch(String((doc as any)?.neocall_number || ''), businessNumber)) {
      continue
    }

    const docIds = [
      String((doc as any)?.callId || ''),
      String((doc as any)?.stream_sid || ''),
      String((doc as any)?.streamSid || ''),
    ].filter(Boolean)

    for (const id of docIds) {
      allowed.add(id)
    }
  }

  return allowed
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()
    const resolved = await resolveCustomerAccess(authResult)
    if (resolved.error) {
      return resolved.error
    }

    const user = await User.findById(resolved.userId).select('neoCallPhoneNumber').lean()
    const businessNumber = normalizePhone((user as any)?.neoCallPhoneNumber || '')
    if (!businessNumber) {
      return NextResponse.json({
        calls: [],
        count: 0,
        fetchedAt: new Date().toISOString(),
        warning: 'Business phone number is not configured for this account',
      })
    }

    const baseUrl = process.env.AI_URL || process.env.NEXT_PUBLIC_AI_URL
    const apiKey = process.env.AI_KEY || process.env.NEXT_PUBLIC_AI_KEY

    if (!baseUrl || !apiKey) {
      return NextResponse.json({ error: 'Calling server is not configured' }, { status: 500 })
    }

    const cleanedBaseUrl = baseUrl.replace(/\/$/, '')
    const endpoints = buildEndpoints(cleanedBaseUrl)

    let lastError = ''
    for (const endpoint of endpoints) {
      try {
        const requestUrl = new URL(endpoint)
        requestUrl.searchParams.set('x-api-key', apiKey)

        const response = await fetch(requestUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'text/event-stream, application/json, text/plain;q=0.9, */*;q=0.8',
          },
          cache: 'no-store',
        })

        if (!response.ok) {
          if (response.status === 404) {
            return NextResponse.json({
              calls: [],
              count: 0,
              source: endpoint,
              fetchedAt: new Date().toISOString(),
              message: 'No call going yet',
            })
          }

          lastError = `Live monitoring endpoint failed (${response.status}) at ${endpoint}`
          continue
        }

        const contentType = response.headers.get('content-type') || ''
        let calls: LiveCall[] = []

        if (contentType.includes('application/json')) {
          const payload = await response.json()
          const raw = toArray(payload)
          const allowedIds = await resolveBusinessCallIds(raw, businessNumber)

          calls = raw
            .filter((call) => {
              const directMatch = extractBusinessNumbers(call).some((candidate) => phonesMatch(candidate, businessNumber))
              const id = String(extractCallId(call) || '')
              const byId = !!id && allowedIds.has(id)
              return directMatch || byId
            })
            .map(normalizeCall)
            .filter((call) => !['ended', 'completed', 'closed', 'finished'].includes(String(call.status).toLowerCase()))
        } else if (contentType.includes('text/event-stream')) {
          const snapshot = await readSseSnapshot(response)
          const events = parseSseEvents(snapshot)

          for (const event of events) {
            upsertSessionFromEvent(event)
          }

          const cacheCalls = activeSessionsForBusiness(businessNumber)
          if (cacheCalls.length > 0) {
            calls = cacheCalls
          } else {
            const rawCalls = buildCallsFromSse(events, businessNumber)
            const allowedIds = await resolveBusinessCallIds(rawCalls, businessNumber)
            calls = rawCalls.filter((call) => {
              const id = String(call.callId || '')
              const directMatch = extractBusinessNumbers(call).some((candidate) => phonesMatch(candidate, businessNumber))
              return directMatch || (!!id && allowedIds.has(id))
            })
          }
        } else {
          const text = await response.text()
          lastError = `Unexpected content type from ${endpoint}: ${contentType || 'unknown'} (${text.slice(0, 120)})`
          continue
        }

        return NextResponse.json({
          calls,
          count: calls.length,
          source: endpoint,
          fetchedAt: new Date().toISOString(),
        })
      } catch (endpointError: any) {
        lastError = endpointError?.message || `Failed to reach ${endpoint}`
      }
    }

    if (lastError.includes('endpoint failed (404)')) {
      return NextResponse.json({
        calls: [],
        count: 0,
        fetchedAt: new Date().toISOString(),
        message: 'No call going yet',
      })
    }

    return NextResponse.json({ error: lastError || 'No live monitoring endpoint returned data' }, { status: 502 })
  } catch (error) {
    console.error('Error fetching live monitoring data:', error)
    return NextResponse.json({ error: 'Failed to fetch live monitoring data' }, { status: 500 })
  }
}
