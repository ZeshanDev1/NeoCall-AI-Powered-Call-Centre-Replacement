import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import Auth from '@/lib/models/Auth'
import { requireAuth, AuthPayload } from '@/lib/authMiddleware'
import mongoose from 'mongoose'
import User from '@/lib/models/User'

export const dynamic = 'force-dynamic'
export const revalidate = 0

async function requireAdmin(auth: AuthPayload) {
  const adminAuth = await Auth.findById(auth.userId).select('role').lean()
  if (!adminAuth || adminAuth.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

function buildEndpoints(baseUrl: string) {
  return [
    `${baseUrl}/api/live/calls`,
  ]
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

function normalizeCall(call: any) {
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

  const transcriptPreview = call?.transcriptPreview || call?.transcript_preview || call?.transcript || undefined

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
    item?.callId ||
    item?.stream_sid ||
    item?.streamSid ||
    item?.call_id ||
    item?.id ||
    item?._id ||
    item?.sessionId ||
    item?.session_id ||
    ''
  )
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

function buildCallsFromSse(events: any[]) {
  const map = new Map<string, any>()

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

    const id = String(extractCallId(event) || '')
    const caller = String(event?.caller_number || event?.customerPhone || event?.customer_phone || event?.from || event?.phone || '')
    const key = id || `live-${caller || Math.random().toString(36).slice(2, 10)}`

    map.set(key, {
      callId: id || key,
      customerName: String(event?.customerName || event?.callerName || 'Live Caller'),
      customerPhone: caller,
      status: String(event?.status || event?.state || event?.event || 'live'),
      startedAt: event?.startedAt || event?.started_at || event?.createdAt || event?.ts,
      durationSeconds: Number.isFinite(Number(event?.durationSeconds ?? event?.duration_seconds ?? event?.duration))
        ? Number(event?.durationSeconds ?? event?.duration_seconds ?? event?.duration)
        : undefined,
      transcriptPreview: String(
        event?.transcriptPreview ||
          event?.transcript_preview ||
          event?.transcript ||
          event?.text ||
          event?.message ||
          ''
      ) || undefined,
    })
  }

  return Array.from(map.values()).filter((call) => {
    const status = String(call.status || '').toLowerCase()
    return !['ended', 'completed', 'closed', 'finished'].includes(status)
  })
}

async function enrichCallsWithBusiness(calls: any[]) {
  if (!calls.length) return calls

  const db = mongoose.connection.db
  if (!db) return calls

  const ids = Array.from(new Set(calls.map((call) => String(call.callId || '')).filter(Boolean)))
  if (!ids.length) return calls

  const callDocs = await db
    .collection('callhistories')
    .find(
      {
        $or: [
          { callId: { $in: ids } },
          { stream_sid: { $in: ids } },
          { streamSid: { $in: ids } },
        ],
      },
      { projection: { _id: 0, callId: 1, stream_sid: 1, streamSid: 1, userId: 1 } }
    )
    .toArray()

  const keyToUserId = new Map<string, string>()
  const userIdSet = new Set<string>()

  for (const doc of callDocs as any[]) {
    const userId = String(doc?.userId || '')
    if (!userId) continue

    userIdSet.add(userId)
    const keys = [String(doc?.callId || ''), String(doc?.stream_sid || ''), String(doc?.streamSid || '')].filter(Boolean)
    for (const key of keys) {
      keyToUserId.set(key, userId)
    }
  }

  if (!userIdSet.size) return calls

  const users = await User.find({ _id: { $in: Array.from(userIdSet) } })
    .select('businessName company name')
    .lean()

  const businessByUserId = new Map<string, { businessId: string; businessName: string }>()
  for (const user of users as any[]) {
    const businessId = String(user?._id || '')
    const businessName = String(user?.businessName || user?.company || user?.name || '').trim()
    if (businessId) {
      businessByUserId.set(businessId, {
        businessId,
        businessName: businessName || 'Unknown Business',
      })
    }
  }

  return calls.map((call) => {
    const ownerId = keyToUserId.get(String(call.callId || ''))
    if (!ownerId) return call

    const business = businessByUserId.get(ownerId)
    if (!business) return call

    return {
      ...call,
      businessId: business.businessId,
      businessName: business.businessName,
    }
  })
}

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    await dbConnect()

    const adminError = await requireAdmin(authResult as AuthPayload)
    if (adminError) {
      return adminError
    }

    const baseUrl = (process.env.AI_URL || process.env.NEXT_PUBLIC_AI_URL || '').replace(/\/$/, '')
    const apiKey = process.env.AI_KEY || process.env.NEXT_PUBLIC_AI_KEY || ''

    if (!baseUrl || !apiKey) {
      return new Response('data: {"error": "Calling server not configured"}\n\n', {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      })
    }

    const endpoints = buildEndpoints(baseUrl)

    let lastPayload = ''
    let lastFetchAt = 0

    const generateEvents = async function* () {
      while (true) {
        try {
          let allCalls: any[] = []
          let hasData = false

          for (const endpoint of endpoints) {
            try {
              const scopedUrl = new URL(endpoint)
              scopedUrl.searchParams.set('x-api-key', apiKey)

              const response = await fetch(scopedUrl.toString(), {
                method: 'GET',
                headers: {
                  'x-api-key': apiKey,
                  'Authorization': `Bearer ${apiKey}`,
                  Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
                },
                cache: 'no-store',
                signal: AbortSignal.timeout(8000),
              })

              if (response.ok) {
                const contentType = response.headers.get('content-type') || ''
                let calls: any[] = []

                if (contentType.includes('application/json')) {
                  const payload = await response.json().catch(() => ({}))
                  calls = toArray(payload).map(normalizeCall)
                } else if (contentType.includes('text/event-stream')) {
                  const snapshot = await readSseSnapshot(response)
                  const events = parseSseEvents(snapshot)
                  calls = buildCallsFromSse(events)
                }

                allCalls = await enrichCallsWithBusiness(calls)
                hasData = true
                break
              }
            } catch (error) {
              continue
            }
          }

          const now = Date.now()
          const payload = JSON.stringify({
            calls: allCalls,
            fetchedAt: new Date(now).toISOString(),
            source: hasData ? 'live' : 'fallback',
          })

          if (payload !== lastPayload || now - lastFetchAt > 30000) {
            yield `data: ${payload}\n\n`
            lastPayload = payload
            lastFetchAt = now
          }
        } catch (error) {
          console.error('Admin live monitoring stream error:', error)
        }

        await new Promise(resolve => setTimeout(resolve, 3000))
      }
    }

    return new Response(generateEvents(), {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'X-Accel-Buffering': 'no',
        'Connection': 'keep-alive',
      },
    })
  } catch (error) {
    console.error('Error setting up admin live monitoring stream:', error)
    return NextResponse.json({ error: 'Failed to setup live monitoring stream' }, { status: 500 })
  }
}