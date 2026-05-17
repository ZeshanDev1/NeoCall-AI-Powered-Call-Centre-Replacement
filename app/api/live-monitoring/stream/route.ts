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
  transcriptLines: string[]
  updatedAtMs: number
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

function toEventData(block: string) {
  const lines = block.split(/\r?\n/)
  const data = lines
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.replace(/^data:\s?/, ''))
    .join('\n')
    .trim()

  if (!data || data === '[DONE]') return null

  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}

function pushTranscriptLine(lines: string[], role: string, text: string) {
  const cleanText = String(text || '').trim()
  if (!cleanText) return lines
  const cleanRole = role === 'assistant' ? 'AI' : role === 'user' ? 'Caller' : 'System'
  const next = [...lines, `${cleanRole}: ${cleanText}`]
  return next.slice(-8)
}

function toLiveCalls(sessions: Map<string, SessionState>, businessNumber: string): LiveCall[] {
  const now = Date.now()
  const result: LiveCall[] = []

  for (const session of sessions.values()) {
    if (!phonesMatch(String(session.neocallNumber || ''), businessNumber)) continue

    const startedAt = session.startedAt || new Date(session.updatedAtMs).toISOString()
    const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000))

    result.push({
      callId: session.streamSid,
      customerName: 'Live Caller',
      customerPhone: session.callerNumber || '',
      status: 'live',
      startedAt,
      durationSeconds: elapsed,
      transcriptPreview: session.transcriptLines.join('\n') || 'Live conversation in progress...',
    })
  }

  return result.sort((a, b) => {
    const ta = a.startedAt ? new Date(a.startedAt).getTime() : 0
    const tb = b.startedAt ? new Date(b.startedAt).getTime() : 0
    return tb - ta
  })
}

async function lookupBusinessNumberBySid(streamSid: string): Promise<string> {
  const db = mongoose.connection.db
  if (!db || !streamSid) return ''

  const doc = await db.collection('callhistories').findOne(
    {
      $or: [{ callId: streamSid }, { stream_sid: streamSid }, { streamSid: streamSid }],
    },
    {
      projection: { _id: 0, neocall_number: 1 },
    }
  )

  return String((doc as any)?.neocall_number || '')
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
      return NextResponse.json({ error: 'Business phone number is not configured for this account' }, { status: 400 })
    }

    const baseUrl = process.env.AI_URL || process.env.NEXT_PUBLIC_AI_URL
    const apiKey = process.env.AI_KEY || process.env.NEXT_PUBLIC_AI_KEY
    if (!baseUrl || !apiKey) {
      return NextResponse.json({ error: 'Calling server is not configured' }, { status: 500 })
    }

    const upstreamUrl = `${baseUrl.replace(/\/$/, '')}/api/live/calls?x-api-key=${encodeURIComponent(apiKey)}`
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/event-stream',
      },
      cache: 'no-store',
    })

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: `Failed to connect live stream (${upstream.status})` }, { status: 502 })
    }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder()
      const reader = upstream.body!.getReader()
      const sessions = new Map<string, SessionState>()
      const sidToBusiness = new Map<string, string>()
      let buffer = ''
      let closed = false

      const close = () => {
        if (closed) return
        closed = true
        try {
          reader.cancel()
        } catch {}
        try {
          controller.close()
        } catch {}
      }

      const emitSnapshot = () => {
        const calls = toLiveCalls(sessions, businessNumber)
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ calls, fetchedAt: new Date().toISOString() })}\n\n`)
        )
      }

      const keepAliveInterval = setInterval(() => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`))
        } catch {
          close()
        }
      }, 15000)

      const cleanupInterval = setInterval(() => {
        const now = Date.now()
        for (const [sid, session] of sessions.entries()) {
          if (now - session.updatedAtMs > 2 * 60 * 1000) {
            sessions.delete(sid)
          }
        }
      }, 20000)

      if (request.signal && typeof request.signal.addEventListener === 'function') {
        request.signal.addEventListener('abort', () => {
          clearInterval(keepAliveInterval)
          clearInterval(cleanupInterval)
          close()
        })
      }

      emitSnapshot()

      const processEvent = async (event: any) => {
        const type = String(event?.event || '').toLowerCase()
        if (!type || type === 'heartbeat') return

        const streamSid = String(event?.stream_sid || event?.streamSid || event?.callId || event?.call_id || '')
        if (!streamSid) return

        if (type === 'call_start') {
          const neocallNumber = String(event?.neocall_number || '')
          sidToBusiness.set(streamSid, neocallNumber)

          if (!phonesMatch(neocallNumber, businessNumber)) {
            sessions.delete(streamSid)
            return
          }

          sessions.set(streamSid, {
            streamSid,
            neocallNumber,
            callerNumber: String(event?.caller_number || ''),
            startedAt: event?.ts || new Date().toISOString(),
            transcriptLines: [],
            updatedAtMs: Date.now(),
          })
          emitSnapshot()
          return
        }

        if (type === 'turn') {
          let candidateBusiness = sidToBusiness.get(streamSid) || ''
          if (!candidateBusiness) {
            candidateBusiness = await lookupBusinessNumberBySid(streamSid)
            if (candidateBusiness) sidToBusiness.set(streamSid, candidateBusiness)
          }

          if (!phonesMatch(candidateBusiness, businessNumber)) {
            return
          }

          const existing = sessions.get(streamSid)
          const startedAt = existing?.startedAt || event?.ts || new Date().toISOString()
          const transcriptLines = pushTranscriptLine(
            existing?.transcriptLines || [],
            String(event?.role || ''),
            String(event?.text || '')
          )

          sessions.set(streamSid, {
            streamSid,
            neocallNumber: candidateBusiness,
            callerNumber: existing?.callerNumber || '',
            startedAt,
            transcriptLines,
            updatedAtMs: Date.now(),
          })
          emitSnapshot()
          return
        }

        if (type === 'call_end') {
          if (sessions.has(streamSid)) {
            sessions.delete(streamSid)
            emitSnapshot()
          }
        }
      }

      const pump = async () => {
        try {
          while (!closed) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += new TextDecoder().decode(value, { stream: true })

            let idx = buffer.indexOf('\n\n')
            while (idx >= 0) {
              const block = buffer.slice(0, idx)
              buffer = buffer.slice(idx + 2)
              const event = toEventData(block)
              if (event) {
                await processEvent(event)
              }
              idx = buffer.indexOf('\n\n')
            }
          }
        } catch {
        } finally {
          clearInterval(keepAliveInterval)
          clearInterval(cleanupInterval)
          close()
        }
      }

      void pump()
    },
  })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (error: any) {
    console.error('Live monitoring stream error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to start live monitoring stream' },
      { status: 500 }
    )
  }
}
